//! Secrets live in the system's own safe: the Keychain on macOS, Credential Manager on Windows, the Secret Service on Linux.
//! Nothing secret is ever written to a file of ours.

use keyring::Entry;
use zeroize::Zeroizing;

#[cfg(target_os = "macos")]
pub const NAME: &str = "Keychain";
#[cfg(target_os = "windows")]
pub const NAME: &str = "Credential Manager";
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub const NAME: &str = "system keyring";

fn entry(name: &str) -> Result<Entry, String> {
    Entry::new("Qufla", name).map_err(|error| error.to_string())
}

pub fn read(name: &str) -> Result<Option<Zeroizing<String>>, String> {
    match entry(name)?.get_password() {
        Ok(secret) => Ok(Some(Zeroizing::new(secret))),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(format!("The {NAME} did not answer: {error}")),
    }
}

pub fn write(name: &str, secret: &str) -> Result<(), String> {
    entry(name)?.set_password(secret).map_err(|error| format!("The {NAME} did not answer: {error}"))
}
