//! What only this Mac can open, after Touch ID: the second factor, and the person's own key. See swift/enclave.swift.

use zeroize::Zeroizing;

#[cfg(all(feature = "fake-enclave", target_os = "macos"))]
compile_error!("fake-enclave only exists to test the interface on Linux");

#[cfg(target_os = "macos")]
mod system {
    use std::ffi::{c_char, CString};
    use zeroize::Zeroizing;

    extern "C" {
        fn qufla_enclave_available() -> bool;
        fn qufla_enclave_seal(secret: *const u8, count: isize, out: *mut u8, room: isize) -> isize;
        fn qufla_enclave_open(sealed: *const u8, count: isize, reason: *const c_char, out: *mut u8, fresh: *mut u8, fresh_count: *mut isize, room: isize) -> isize;
    }

    /// Several keys, or a post-quantum envelope, take a few thousand bytes.
    const ROOM: usize = 64 * 1024;

    pub fn available() -> bool {
        unsafe { qufla_enclave_available() }
    }

    pub fn seal(secret: &[u8]) -> Result<Vec<u8>, String> {
        let mut out = vec![0; ROOM];
        let written = unsafe { qufla_enclave_seal(secret.as_ptr(), secret.len() as isize, out.as_mut_ptr(), out.len() as isize) };
        out.truncate(usize::try_from(written).map_err(|_| "The Secure Enclave refused to make a key.")?);
        Ok(out)
    }

    /// The secret, and its new form if this Mac can now protect it better than before.
    pub fn open(sealed: &[u8], reason: &str) -> Result<super::Opened, String> {
        let reason = CString::new(reason).map_err(|error| error.to_string())?;
        let mut out = Zeroizing::new(vec![0; ROOM]);
        let (mut fresh, mut size) = (vec![0; ROOM], 0);
        let written = unsafe { qufla_enclave_open(sealed.as_ptr(), sealed.len() as isize, reason.as_ptr(), out.as_mut_ptr(), fresh.as_mut_ptr(), &mut size, out.len() as isize) };
        out.truncate(usize::try_from(written).map_err(|_| match written {
            -2 => "Touch ID did not confirm that it is you.",
            -3 => "A newer version of Qufla sealed this. Update Qufla, or use your recovery words or your backup.",
            _ => "The Secure Enclave of this Mac cannot open this any more. Use your recovery words or your backup.",
        })?);
        fresh.truncate(usize::try_from(size).unwrap_or(0));
        Ok((out, Some(fresh).filter(|fresh| !fresh.is_empty())))
    }
}

/// A secret, and what to keep from now on instead of what was read, if there is something better.
type Opened = (Zeroizing<Vec<u8>>, Option<Vec<u8>>);

#[cfg(all(not(target_os = "macos"), not(feature = "fake-enclave")))]
mod system {
    const MISSING: &str = "This computer has no Secure Enclave.";
    pub fn available() -> bool {
        false
    }
    pub fn seal(_: &[u8]) -> Result<Vec<u8>, String> {
        Err(MISSING.into())
    }
    pub fn open(_: &[u8], _: &str) -> Result<super::Opened, String> {
        Err(MISSING.into())
    }
}

/// Protects nothing. It lets the interface be tested on a machine without the chip.
#[cfg(all(not(target_os = "macos"), feature = "fake-enclave"))]
mod system {
    use zeroize::Zeroizing;

    pub fn available() -> bool {
        true
    }
    pub fn seal(secret: &[u8]) -> Result<Vec<u8>, String> {
        Ok(secret.to_vec())
    }
    pub fn open(sealed: &[u8], _: &str) -> Result<super::Opened, String> {
        Ok((Zeroizing::new(sealed.to_vec()), None))
    }
}

pub use system::available;

/// Something that only Touch ID on this Mac can read back. The Keychain holds it, the chip seals it.
#[derive(Clone, Copy)]
pub struct Guarded(&'static str);

/// Ten recovery words, the second factor of the files a person keeps.
pub const FACTOR: Guarded = Guarded("second factor");
/// The person's own keys, one per line, the current one first.
pub const KEYS: Guarded = Guarded("key");

const MARK: &str = "enclave:";

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

impl Guarded {
    pub fn exists(self) -> Result<bool, String> {
        Ok(crate::vault::read(self.0)?.is_some())
    }

    /// Without the chip, the secret is only as safe as the system's own safe.
    pub fn keep(self, secret: &str) -> Result<(), String> {
        if !available() {
            return crate::vault::write(self.0, secret);
        }
        crate::vault::write(self.0, &format!("{MARK}{}", hex(&system::seal(secret.as_bytes())?)))
    }

    /// Asks for Touch ID if the chip holds the secret. macOS writes "Qufla is trying to" before the reason.
    pub fn read(self, reason: &str) -> Result<Option<Zeroizing<String>>, String> {
        let Some(saved) = crate::vault::read(self.0)? else { return Ok(None) };
        let Some(sealed) = saved.strip_prefix(MARK) else { return Ok(Some(saved)) };
        let bytes: Option<Vec<u8>> = (0..sealed.len() / 2).map(|i| u8::from_str_radix(sealed.get(2 * i..2 * i + 2)?, 16).ok()).collect();
        let (secret, fresh) = system::open(&bytes.ok_or("What the Keychain holds is damaged.")?, reason)?;
        // The new form was opened once before it came here. If the Keychain refuses it, the old one is still there, and still works.
        if let Some(fresh) = fresh {
            let _ = crate::vault::write(self.0, &format!("{MARK}{}", hex(&fresh)));
        }
        std::str::from_utf8(&secret).map(|text| Some(Zeroizing::new(text.to_string()))).map_err(|error| error.to_string())
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::system;

    /// Needs a person and a finger: `cargo test -p qufla-app -- --ignored`
    #[test]
    #[ignore]
    fn touch_id_gives_the_secret_back() {
        let sealed = system::seal(b"ten words").unwrap();
        assert!(!sealed.windows(9).any(|part| part == b"ten words"));
        let (secret, fresh) = system::open(&sealed, "test Qufla").unwrap();
        assert_eq!(secret.as_slice(), b"ten words");
        assert!(fresh.is_none(), "what was just sealed is already as good as this Mac can do");
        let mut bad = sealed;
        let end = bad.len() - 12;
        bad[end] = if bad[end] == b'A' { b'B' } else { b'A' };
        assert!(system::open(&bad, "test Qufla with a damaged secret").is_err());
    }

    /// The same code with keys that need no finger: `cargo test -p qufla-app --features enclave-test -- --nocapture`
    #[cfg(feature = "enclave-test")]
    #[test]
    fn both_envelopes_open_and_old_secrets_get_the_second_one() {
        extern "C" {
            fn qufla_enclave_selftest() -> isize;
        }
        match unsafe { qufla_enclave_selftest() } {
            0 => println!("The Secure Enclave made and opened both envelopes."),
            1 => println!("NOT CHECKED: this machine has no Secure Enclave."),
            2 => println!("NOT CHECKED: this machine only makes the inside envelope."),
            step => panic!("check {step} failed, see enclaveSelftest in swift/enclave.swift"),
        }
    }
}
