use std::sync::Mutex;

use zeroize::Zeroizing;

/// Remembers the last secret it copied, to erase that one and nothing else.
#[derive(Default)]
pub struct Clipboard(Mutex<Inside>);

#[derive(Default)]
struct Inside {
    // Kept alive, because on Linux the program that copied a text must be there to give it.
    board: Option<arboard::Clipboard>,
    secret: Option<Zeroizing<String>>,
}

impl Clipboard {
    pub fn put(&self, text: String, secret: bool) -> Result<(), String> {
        let mut inside = self.0.lock().unwrap();
        if inside.board.is_none() {
            inside.board = Some(arboard::Clipboard::new().map_err(|error| error.to_string())?);
        }
        inside.secret = secret.then(|| Zeroizing::new(text.clone()));
        #[allow(unused_mut)]
        let mut set = inside.board.as_mut().expect("just made").set();
        if secret {
            #[cfg(target_os = "macos")]
            use arboard::SetExtApple as _;
            #[cfg(target_os = "linux")]
            use arboard::SetExtLinux as _;
            #[cfg(target_os = "windows")]
            use arboard::SetExtWindows as _;
            #[cfg(not(target_os = "windows"))]
            {
                set = set.exclude_from_history();
            }
            #[cfg(target_os = "windows")]
            {
                set = set.exclude_from_history().exclude_from_cloud();
            }
        }
        set.text(text).map_err(|error| error.to_string())
    }

    /// Erases the secret, unless something else was copied since.
    pub fn clear(&self) {
        let mut inside = self.0.lock().unwrap();
        let Some(secret) = inside.secret.take() else { return };
        if let Some(board) = inside.board.as_mut() {
            if board.get_text().is_ok_and(|now| now == *secret) {
                let _ = board.clear();
            }
        }
    }
}
