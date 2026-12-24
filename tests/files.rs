//! What must hold for every file: it comes back identical, and nothing wrong ever reaches the disk.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering::Relaxed;

use qufla::{fingerprint, lock, needs_password, open, Error, ExposeSecret, For, Key, Openers, Progress};

/// A folder that deletes itself.
struct Dir(PathBuf);
impl Dir {
    fn new(name: &str) -> Dir {
        let path = std::env::temp_dir().join(format!("qufla-{name}-{}", std::process::id()));
        fs::create_dir_all(&path).unwrap();
        Dir(path)
    }
    fn file(&self, name: &str, bytes: &[u8]) -> PathBuf {
        fs::write(self.0.join(name), bytes).unwrap();
        self.0.join(name)
    }
    fn names(&self) -> Vec<String> {
        let mut names: Vec<_> = fs::read_dir(&self.0).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        names.sort();
        names
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn noise(len: usize, seed: u64) -> Vec<u8> {
    let mut x = seed | 1;
    (0..len)
        .map(|_| {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            x as u8
        })
        .collect()
}

fn mine(key: &Key) -> (For, Openers) {
    (For::Locks(vec![key.lock()]), Openers::keys(key.secret().expose_secret()).unwrap())
}

fn go(path: &Path, whom: &For) -> Result<PathBuf, Error> {
    lock(&[path.to_path_buf()], whom, &Progress::default())
}

#[test]
fn every_size_around_a_piece_comes_back_identical() {
    let dir = Dir::new("sizes");
    let (whom, openers) = mine(&Key::new());
    let piece = 64 * 1024;
    for size in [0, 1, 15, 16, piece - 1, piece, piece + 1, 16 * piece - 1, 16 * piece, 16 * piece + 1, 40 * piece + 7] {
        let bytes = noise(size, size as u64);
        let path = dir.file("a.bin", &bytes);
        let locked = go(&path, &whom).unwrap();
        assert!(matches!(open(&locked, &openers, &Progress::default()), Err(Error::Exists(_))), "an existing file must never be replaced");
        fs::remove_file(&path).unwrap();
        let progress = Progress::default();
        let opened = open(&locked, &openers, &progress).unwrap();
        assert!(opened.post_quantum);
        assert_eq!(fs::read(&opened.path).unwrap(), bytes, "{size} bytes");
        assert_eq!((progress.done.load(Relaxed), progress.total.load(Relaxed)), (size as u64, size as u64));
        fs::remove_file(&locked).unwrap();
    }
}

#[test]
fn one_changed_byte_anywhere_is_noticed_and_nothing_is_written() {
    let dir = Dir::new("tamper");
    let (whom, openers) = mine(&Key::new());
    let path = dir.file("a.bin", &noise(200_000, 3));
    let locked = go(&path, &whom).unwrap();
    fs::remove_file(&path).unwrap();
    let good = fs::read(&locked).unwrap();
    let places = noise(8 * 1500, 9);
    let everywhere = places.chunks(8).map(|c| u64::from_le_bytes(c.try_into().unwrap()) as usize % good.len());
    for (n, at) in (0..2400).chain(everywhere).enumerate() {
        let mut bad = good.clone();
        bad[at.min(good.len() - 1)] ^= 1 << (n % 8);
        fs::write(&locked, &bad).unwrap();
        assert!(open(&locked, &openers, &Progress::default()).is_err(), "byte {at} was changed and nobody noticed");
        assert_eq!(dir.names(), ["a.bin.age"]);
    }
    // Cut short, made longer, or with two pieces swapped.
    let piece = 64 * 1024 + 16;
    let start = good.len() - (200_000 + 4 * 16);
    let mut swapped = good.clone();
    swapped[start..start + 2 * piece].rotate_left(piece);
    let cuts = [0, 10, start, start + piece, start + 2 * piece, good.len() - 1].map(|n| good[..n].to_vec());
    for bad in cuts.into_iter().chain([[&good[..], b"x"].concat(), [&good[..], &good[start..]].concat(), swapped]) {
        fs::write(&locked, &bad).unwrap();
        assert!(open(&locked, &openers, &Progress::default()).is_err());
        assert_eq!(dir.names(), ["a.bin.age"]);
    }
    fs::write(&locked, &good).unwrap();
    assert!(open(&locked, &openers, &Progress::default()).is_ok());
}

#[test]
fn passwords_and_keys_open_only_their_own_files() {
    let dir = Dir::new("who");
    let path = dir.file("a.txt", b"hello");
    let locked = go(&path, &For::Password("right".to_string().into())).unwrap();
    fs::remove_file(&path).unwrap();
    assert!(needs_password(&locked).unwrap());
    assert!(matches!(open(&locked, &Openers::password("wrong".to_string().into()), &Progress::default()), Err(Error::WrongPassword)));
    assert!(matches!(open(&locked, &mine(&Key::new()).1, &Progress::default()), Err(Error::WrongKey)));
    assert_eq!(dir.names(), ["a.txt.age"]);
    open(&locked, &Openers::password("right".to_string().into()), &Progress::default()).unwrap();

    let path = dir.file("b.txt", b"hello");
    let (one, two) = (Key::new(), Key::new());
    let locked = go(&path, &For::Locks(vec![one.lock(), two.lock()])).unwrap();
    assert!(!needs_password(&locked).unwrap());
    for key in [&one, &two] {
        fs::remove_file(&path).unwrap();
        open(&locked, &mine(key).1, &Progress::default()).unwrap();
    }
    fs::remove_file(&path).unwrap();
    assert!(matches!(open(&locked, &mine(&Key::new()).1, &Progress::default()), Err(Error::WrongKey)));
}

#[test]
fn ordinary_files_are_not_taken_for_locked_ones() {
    let dir = Dir::new("plain");
    for (name, bytes) in [("empty", &b""[..]), ("one line", b"no line break"), ("zeros", &[0; 3_000_000]), ("text", b"a\nb\n"), ("almost", b"age-encryption.org/v2\n")] {
        assert!(matches!(needs_password(&dir.file(name, bytes)), Err(Error::NotLocked)), "{name}");
    }
}

#[test]
fn a_key_comes_back_from_its_backup() {
    let key = Key::new();
    let backup = key.backup("ten words").unwrap();
    assert!(matches!(Key::from_backup(&backup, "other words"), Err(Error::WrongPassword)));
    assert_eq!(Key::from_backup(&backup, "ten words").unwrap().lock().to_string(), key.lock().to_string());
}

#[test]
fn a_file_has_its_own_fingerprint() {
    let dir = Dir::new("print");
    let (whom, _) = mine(&Key::new());
    let a = go(&dir.file("a", b"same"), &whom).unwrap();
    let b = go(&dir.file("b", b"same"), &whom).unwrap();
    assert_ne!(fingerprint(&a).unwrap(), fingerprint(&b).unwrap());
    let moved = dir.0.join("renamed.age");
    let before = fingerprint(&a).unwrap();
    fs::rename(&a, &moved).unwrap();
    assert_eq!(before, fingerprint(&moved).unwrap());
}

#[test]
fn folders_and_several_items_become_one_zip() {
    let dir = Dir::new("folder");
    let (whom, openers) = mine(&Key::new());
    let photos = dir.0.join("photos");
    fs::create_dir_all(photos.join("été/empty")).unwrap();
    fs::write(photos.join("été/a.jpg"), noise(300_000, 1)).unwrap();
    fs::write(photos.join("b.jpg"), noise(10, 2)).unwrap();
    let note = dir.file("note.txt", b"note");
    let locked = lock(&[photos.clone(), note], &whom, &Progress::default()).unwrap();
    assert_eq!(locked.file_name().unwrap(), "2 items.zip.age");
    let opened = open(&locked, &openers, &Progress::default()).unwrap().path;
    let mut zip = zip::ZipArchive::new(fs::File::open(opened).unwrap()).unwrap();
    let mut names: Vec<_> = zip.file_names().map(|name| name.unwrap().into_owned()).collect();
    names.sort();
    assert_eq!(names, ["note.txt", "photos/", "photos/b.jpg", "photos/été/", "photos/été/a.jpg", "photos/été/empty/"]);
    let mut out = Vec::new();
    std::io::copy(&mut zip.by_name("photos/été/a.jpg").unwrap(), &mut out).unwrap();
    assert_eq!(out, noise(300_000, 1));
    assert_eq!(go(&photos, &whom).unwrap().file_name().unwrap(), "photos.zip.age");
}

#[cfg(unix)]
#[test]
fn links_are_refused_and_files_stay_private() {
    use std::os::unix::fs::{symlink, PermissionsExt};
    let dir = Dir::new("links");
    let (whom, _) = mine(&Key::new());
    fs::create_dir(dir.0.join("in")).unwrap();
    symlink("/etc/passwd", dir.0.join("in/link")).unwrap();
    assert!(matches!(go(&dir.0.join("in"), &whom), Err(Error::Link(_))));
    assert_eq!(dir.names(), ["in"]);
    let locked = go(&dir.file("a", b"a"), &whom).unwrap();
    assert_eq!(fs::metadata(locked).unwrap().permissions().mode() & 0o777, 0o600);
}

#[test]
fn stop_leaves_nothing_behind() {
    let dir = Dir::new("stop");
    let (whom, _) = mine(&Key::new());
    fs::create_dir(dir.0.join("in")).unwrap();
    fs::write(dir.0.join("in/a"), noise(3_000_000, 5)).unwrap();
    fs::create_dir(dir.0.join("small")).unwrap();
    fs::write(dir.0.join("small/a"), b"a").unwrap();
    let path = dir.file("a.bin", &noise(3_000_000, 5));
    for item in [path, dir.0.join("in"), dir.0.join("small")] {
        let progress = Progress::default();
        progress.stop.store(true, Relaxed);
        assert!(matches!(lock(&[item], &whom, &progress), Err(Error::Stopped)));
        assert_eq!(dir.names(), ["a.bin", "in", "small"]);
    }
}

#[cfg(unix)]
#[test]
fn ctrl_c_leaves_nothing_behind() {
    use std::process::{Command, Stdio};
    let dir = Dir::new("ctrl-c");
    let film = dir.0.join("film.mov");
    fs::File::create(&film).unwrap().set_len(4 << 30).unwrap(); // empty, so it takes no room on the disk
    for signal in ["-INT", "-TERM"] {
        let link = Key::new().lock().link();
        let mut job = Command::new(env!("CARGO_BIN_EXE_qufla")).arg("lock").arg(&film).args(["--to", &link]).stderr(Stdio::null()).spawn().unwrap();
        while dir.names().len() < 2 {
            assert!(job.try_wait().unwrap().is_none(), "the job ended before it was stopped");
        }
        Command::new("kill").args([signal, &job.id().to_string()]).status().unwrap();
        assert_eq!(job.wait().unwrap().code(), Some(1));
        assert_eq!(dir.names(), ["film.mov"]);
    }
}

#[cfg(target_os = "macos")]
#[test]
fn the_internet_mark_of_macos_survives() {
    let dir = Dir::new("mark");
    let (whom, openers) = mine(&Key::new());
    let path = dir.file("a.command", b"echo hi");
    let locked = go(&path, &whom).unwrap();
    fs::remove_file(&path).unwrap();
    let mark = b"0081;00000000;Safari;";
    xattr::set(&locked, "com.apple.quarantine", mark).unwrap();
    let opened = open(&locked, &openers, &Progress::default()).unwrap().path;
    assert!(xattr::get(opened, "com.apple.quarantine").unwrap().unwrap().starts_with(b"0081"));
}
