//! Qufla locks files in the open [age](https://age-encryption.org) format, on every processor core.

mod files;
mod header;
mod locked;
pub mod payload;
pub mod words;

use std::fmt;
use std::io;
use std::str::FromStr;

pub use age::secrecy::{ExposeSecret, SecretString};
pub use files::{clean_up, lock, measure, open, Opened, Progress};
pub use locked::{can_show, find_locked, lock_text, note_link, Folder, Inside, Item, Locked, Look};

/// Where a lock link points. The part after `#` never reaches the server.
pub const SITE: &str = "https://taha-mesbahi.github.io/qufla/";
/// scrypt cost for passwords: 2^18, about one second and 256 MB. The same as age.
const WORK: u8 = 18;
const MAX_WORK: u8 = 22;

#[derive(Debug)]
pub enum Error {
    NotLocked,
    Header,
    Tampered,
    WrongPassword,
    WrongKey,
    TooMuchWork,
    Changed,
    BadLock,
    BadKey,
    Exists(String),
    Link(String),
    Nothing,
    Stopped,
    Io(io::Error),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Error::NotLocked => write!(f, "This is not a locked file."),
            Error::Header => write!(f, "The start of this file is damaged. Nothing was written."),
            Error::Tampered => write!(f, "This file was changed or cut short after it was locked. Nothing was written."),
            Error::WrongPassword => write!(f, "Wrong password."),
            Error::WrongKey => write!(f, "This file was locked for someone else. Your key does not open it."),
            Error::TooMuchWork => write!(f, "This file asks for an unreasonable amount of work. It may be an attack."),
            Error::Changed => write!(f, "The file changed while it was being locked. Try again."),
            Error::BadLock => write!(f, "This is not a valid post-quantum lock. A lock starts with age1pq1."),
            Error::BadKey => write!(f, "This is not a valid key file."),
            Error::Exists(name) => write!(f, "{name} already exists. Move it or rename it first."),
            Error::Link(name) => write!(f, "{name} is a link or a special file. Remove it from the folder first."),
            Error::Nothing => write!(f, "There is nothing to lock."),
            Error::Stopped => write!(f, "Stopped. Nothing was written."),
            Error::Io(error) => write!(f, "{error}"),
        }
    }
}
impl std::error::Error for Error {}
impl From<io::Error> for Error {
    fn from(error: io::Error) -> Error {
        Error::Io(error)
    }
}

/// Who can open the file.
pub enum For {
    Password(SecretString),
    Locks(Vec<Lock>),
}

/// A public lock: anyone can close it, only its key opens it.
#[derive(Clone)]
pub struct Lock(age::pq::Recipient, String);

impl FromStr for Lock {
    type Err = Error;
    /// Accepts a lock or a link that contains one.
    fn from_str(text: &str) -> Result<Lock, Error> {
        let lock = text.trim().rsplit(['#', '=']).next().unwrap_or_default();
        Ok(Lock(lock.parse().map_err(|_| Error::BadLock)?, lock.to_string()))
    }
}
impl fmt::Display for Lock {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str(&self.1)
    }
}
impl Lock {
    pub fn link(&self) -> String {
        format!("{SITE}#{}", self.1)
    }
    pub fn words(&self) -> String {
        words::check(&self.1)
    }
}

/// The secret that opens a lock.
pub struct Key(age::pq::Identity);

impl Key {
    pub fn new() -> Key {
        Key(age::pq::Identity::generate())
    }
    pub fn lock(&self) -> Lock {
        let lock = self.0.to_public();
        let text = lock.to_string();
        Lock(lock, text)
    }
    pub fn secret(&self) -> SecretString {
        self.0.to_string()
    }

    /// The key as a small locked file, to keep somewhere safe. `qufla open` and `age` read it too.
    pub fn backup(&self, password: &str) -> Result<Vec<u8>, Error> {
        let mut recipient = age::scrypt::Recipient::new(password.to_string().into());
        recipient.set_work_factor(WORK);
        let text = zeroize::Zeroizing::new(format!("# lock: {}\n{}\n", self.lock(), self.secret().expose_secret()));
        age::encrypt(&recipient, text.as_bytes()).map_err(|_| Error::BadKey)
    }

    pub fn from_backup(bytes: &[u8], password: &str) -> Result<Key, Error> {
        let mut identity = age::scrypt::Identity::new(password.to_string().into());
        identity.set_max_work_factor(MAX_WORK);
        let text = zeroize::Zeroizing::new(age::decrypt(&identity, bytes).map_err(|_| Error::WrongPassword)?);
        std::str::from_utf8(&text).map_err(|_| Error::BadKey)?.parse()
    }
}
impl FromStr for Key {
    type Err = Error;
    /// Reads the first key of a key file.
    fn from_str(text: &str) -> Result<Key, Error> {
        let line = text.lines().map(str::trim).find(|line| line.starts_with("AGE-SECRET-KEY-PQ-")).ok_or(Error::BadKey)?;
        Ok(Key(line.parse().map_err(|_| Error::BadKey)?))
    }
}
impl Default for Key {
    fn default() -> Key {
        Key::new()
    }
}

/// Everything that may open a file.
pub struct Openers(Vec<Box<dyn age::Identity>>);

impl Openers {
    pub fn password(password: SecretString) -> Openers {
        let mut identity = age::scrypt::Identity::new(password);
        identity.set_max_work_factor(MAX_WORK);
        Openers(vec![Box::new(identity)])
    }

    /// Reads the text of a key file, from Qufla or from age-keygen. Older X25519 keys can still open files.
    pub fn keys(text: &str) -> Result<Openers, Error> {
        let mut all: Vec<Box<dyn age::Identity>> = Vec::new();
        for line in text.lines().map(str::trim).filter(|line| !line.is_empty() && !line.starts_with('#')) {
            if let Ok(key) = line.parse::<age::pq::Identity>() {
                all.push(Box::new(key));
            } else {
                all.push(Box::new(line.parse::<age::x25519::Identity>().map_err(|_| Error::BadKey)?));
            }
        }
        if all.is_empty() {
            return Err(Error::BadKey);
        }
        Ok(Openers(all))
    }
}
