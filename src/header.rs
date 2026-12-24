//! The text at the start of an age file: who can open it, and a seal over that list.
//! Format: <https://c2sp.org/age>. Key wrapping itself is done by the `age` crate.

use age_core::format::{FileKey, Stanza, FILE_KEY_BYTES};
use age_core::secrecy::ExposeSecret;
use base64::{engine::general_purpose::STANDARD_NO_PAD as B64, Engine};
use ring::{hkdf, hmac};

use crate::Error;

const VERSION: &[u8] = b"age-encryption.org/v1";
/// Far above any real header (a post-quantum recipient takes about 1.6 kB). Stops a hostile file from filling the memory.
pub const MAX_HEADER: usize = 1 << 20;

pub struct Header {
    pub stanzas: Vec<Stanza>,
    mac: Vec<u8>,
    /// Bytes covered by the seal: everything up to and including `---`.
    sealed: Vec<u8>,
    /// Where the payload starts.
    pub len: usize,
}

struct Len(usize);
impl hkdf::KeyType for Len {
    fn len(&self) -> usize {
        self.0
    }
}

pub fn derive(file_key: &FileKey, salt: &[u8], info: &[u8]) -> [u8; 32] {
    let mut out = [0; 32];
    hkdf::Salt::new(hkdf::HKDF_SHA256, salt)
        .extract(file_key.expose_secret())
        .expand(&[info], Len(32))
        .and_then(|okm| okm.fill(&mut out))
        .expect("32 bytes is a valid HKDF-SHA256 length");
    out
}

fn mac_key(file_key: &FileKey) -> hmac::Key {
    hmac::Key::new(hmac::HMAC_SHA256, &derive(file_key, &[], b"header"))
}

pub fn write(stanzas: &[Stanza], file_key: &FileKey) -> Vec<u8> {
    let mut out = [VERSION, b"\n"].concat();
    for stanza in stanzas {
        out.extend_from_slice(b"-> ");
        out.extend_from_slice(stanza.tag.as_bytes());
        for arg in &stanza.args {
            out.push(b' ');
            out.extend_from_slice(arg.as_bytes());
        }
        out.push(b'\n');
        let body = B64.encode(&stanza.body);
        // The last line is always shorter than 64 characters, even if that makes it empty.
        for line in body.as_bytes().chunks(64) {
            out.extend_from_slice(line);
            out.push(b'\n');
        }
        if body.len() % 64 == 0 {
            out.push(b'\n');
        }
    }
    out.extend_from_slice(b"---");
    let mac = hmac::sign(&mac_key(file_key), &out);
    out.push(b' ');
    out.extend_from_slice(B64.encode(mac).as_bytes());
    out.push(b'\n');
    out
}

impl Header {
    /// Reads a header strictly: one file has exactly one valid spelling.
    pub fn read(bytes: &[u8]) -> Result<Header, Error> {
        let mut at = VERSION.len() + 1;
        if !bytes.starts_with(VERSION) || bytes.get(VERSION.len()) != Some(&b'\n') {
            return Err(Error::NotLocked);
        }
        let mut line = || -> Result<(usize, &[u8]), Error> {
            let start = at;
            let end = bytes[start..].iter().position(|&b| b == b'\n').ok_or(Error::Header)?;
            at = start + end + 1;
            Ok((start, &bytes[start..start + end]))
        };
        let mut stanzas = Vec::new();
        loop {
            let (start, text) = line()?;
            if let Some(mac) = text.strip_prefix(b"--- ") {
                let mac = B64.decode(mac).map_err(|_| Error::Header)?;
                if stanzas.is_empty() || mac.len() != 32 {
                    return Err(Error::Header);
                }
                // A password must stand alone, or one recipient could pass a file off as coming from another.
                if stanzas.len() > 1 && stanzas.iter().any(|s: &Stanza| s.tag == "scrypt") {
                    return Err(Error::Header);
                }
                return Ok(Header { stanzas, mac, sealed: bytes[..start + 3].to_vec(), len: at });
            }
            let words = text.strip_prefix(b"-> ").ok_or(Error::Header)?;
            let mut words = words.split(|&b| b == b' ').map(|word| {
                let printable = !word.is_empty() && word.iter().all(|b| (33..=126).contains(b));
                printable.then(|| String::from_utf8_lossy(word).into_owned()).ok_or(Error::Header)
            });
            let tag = words.next().ok_or(Error::Header)??;
            let args = words.collect::<Result<_, _>>()?;
            let mut body = Vec::new();
            loop {
                let (_, text) = line()?;
                if text.len() > 64 {
                    return Err(Error::Header);
                }
                body.extend_from_slice(text);
                if text.len() < 64 {
                    break;
                }
            }
            stanzas.push(Stanza { tag, args, body: B64.decode(body).map_err(|_| Error::Header)? });
        }
    }

    /// Finds the file key, then checks the seal before the key is used for anything.
    pub fn open(&self, identities: &[Box<dyn age::Identity>]) -> Result<FileKey, Error> {
        for identity in identities {
            match identity.unwrap_stanzas(&self.stanzas) {
                None => continue,
                Some(Ok(key)) => {
                    hmac::verify(&mac_key(&key), &self.sealed, &self.mac).map_err(|_| Error::Tampered)?;
                    return Ok(key);
                }
                Some(Err(age::DecryptError::ExcessiveWork { .. })) => return Err(Error::TooMuchWork),
                Some(Err(age::DecryptError::KeyDecryptionFailed | age::DecryptError::DecryptionFailed)) if self.has_password() => return Err(Error::WrongPassword),
                Some(Err(age::DecryptError::NoMatchingKeys)) => continue,
                Some(Err(_)) => return Err(Error::Header),
            }
        }
        Err(Error::WrongKey)
    }

    pub fn has_password(&self) -> bool {
        self.stanzas.iter().any(|s| s.tag == "scrypt")
    }

    /// True if a future quantum computer could not open the file from what is written in it.
    pub fn post_quantum(&self) -> bool {
        self.stanzas.iter().all(|s| s.tag == "scrypt" || s.tag.starts_with("mlkem768"))
    }
}

pub fn new_file_key() -> FileKey {
    FileKey::init_with_mut(|key: &mut [u8; FILE_KEY_BYTES]| random(key))
}

pub fn random(out: &mut [u8]) {
    getrandom::fill(out).expect("the system has no secure source of randomness");
}
