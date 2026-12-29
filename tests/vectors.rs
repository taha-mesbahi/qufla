//! The official age test suite (<https://c2sp.org/CCTV/age>): valid files, and files with one precise thing wrong.

use std::collections::BTreeMap;
use std::io::Read;
use std::{env, fs, process};

use qufla::{open, Error, Locked, Openers, Progress};
use ring::digest::{digest, SHA256};

#[test]
fn official_age_test_suite() {
    let dir = env::temp_dir().join(format!("qufla-vectors-{}", process::id()));
    fs::create_dir_all(&dir).unwrap();
    let (mut seen, mut wrong) = (BTreeMap::new(), Vec::new());
    for entry in fs::read_dir("tests/vectors").unwrap() {
        let entry = entry.unwrap();
        let name = entry.file_name().into_string().unwrap();
        let bytes = fs::read(entry.path()).unwrap();
        let end = bytes.windows(2).position(|w| w == b"\n\n").unwrap();
        let info: Vec<(&str, &str)> = std::str::from_utf8(&bytes[..end]).unwrap().lines().map(|l| l.split_once(": ").unwrap()).collect();
        let get = |key: &str| info.iter().filter(|(k, _)| *k == key).map(|(_, v)| *v).collect::<Vec<_>>();
        let mut body = bytes[end + 2..].to_vec();
        if get("compressed") == ["zlib"] {
            let mut out = Vec::new();
            flate2::read::ZlibDecoder::new(&body[..]).read_to_end(&mut out).unwrap();
            body = out;
        }
        let openers = match get("passphrase").first() {
            Some(password) => Openers::password(password.to_string().into()),
            None if get("identity").is_empty() => Openers::password("none".to_string().into()),
            None => Openers::keys(&get("identity").join("\n")).unwrap(),
        };

        let (locked, plain) = (dir.join(format!("{name}.age")), dir.join(&name));
        fs::write(&locked, body).unwrap();
        let result = open(&locked, &openers, &Progress::default());
        let expect = get("expect")[0];
        *seen.entry(expect.to_string()).or_insert(0) += 1;
        let good = match (&result, expect) {
            (Ok(_), "success") => {
                let hash: String = digest(&SHA256, &fs::read(&plain).unwrap()).as_ref().iter().map(|b| format!("{b:02x}")).collect();
                get("payload") == [hash]
            }
            (Err(Error::WrongKey | Error::WrongPassword), "no match") => true,
            (Err(Error::Tampered), "HMAC failure" | "payload failure") => true,
            (Err(Error::Header | Error::NotLocked | Error::TooMuchWork), "header failure") => true,
            (Err(Error::Header | Error::NotLocked), "armor failure") => true,
            _ => false,
        };
        // Looking inside, in memory, must accept and refuse the same files.
        let inside = Locked::file(&locked).and_then(|locked| {
            let mut out = Vec::new();
            locked.look(&openers)?.read_to_end(&mut out)?;
            Ok(out)
        });
        let good = good && inside.ok() == result.is_ok().then(|| fs::read(&plain).unwrap());
        // Whatever is wrong with a file, nothing of it may reach the disk.
        if !good || (result.is_err() && plain.exists()) {
            wrong.push(format!("{name}: expected {expect}, got {:?}", result.map(|r| r.path)));
        }
    }
    let left: Vec<_> = fs::read_dir(&dir).unwrap().map(|e| e.unwrap().file_name()).filter(|n| n.to_string_lossy().ends_with(".part")).collect();
    fs::remove_dir_all(&dir).unwrap();
    println!("{seen:?}");
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    assert!(left.is_empty(), "drafts left behind: {left:?}");
    assert_eq!(seen.values().sum::<i32>(), 147);
}
