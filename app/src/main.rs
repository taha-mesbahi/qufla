//! The Qufla window. The interface only shows things and asks: files, keys and saved secrets stay on this side,
//! so nothing that runs in the interface can name a file to open or read what is saved.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod clipboard;
mod enclave;
mod vault;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::time::Instant;

use enclave::{FACTOR, KEYS};
use qufla::{fingerprint, lock, measure, needs_password, open, words, Error, ExposeSecret, For, Key, Lock, Openers, Progress};
use serde::Serialize;
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, RunEvent, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
struct App {
    chosen: Mutex<Vec<PathBuf>>,
    made: Mutex<Option<PathBuf>>,
    progress: Mutex<Arc<Progress>>,
    /// Held while a file is written.
    writing: Mutex<()>,
    clipboard: clipboard::Clipboard,
    /// A file can arrive before the interface listens, when a double click starts the app.
    ready: AtomicBool,
    early: Mutex<Option<Vec<PathBuf>>>,
}

/// What the interface learns about the chosen items.
#[derive(Serialize, Clone)]
struct Chosen {
    name: String,
    items: usize,
    files: u64,
    bytes: u64,
    folder: bool,
    /// "password" or "key" for a locked file.
    asks: Option<&'static str>,
    hint: Option<String>,
    saved: bool,
    /// Locked here with a second factor.
    factor: bool,
}

#[derive(Serialize)]
struct Done {
    name: String,
    bytes: u64,
    seconds: f64,
    /// Something that did not go as asked, although the file is fine.
    note: Option<String>,
}

type Answer<T> = Result<T, String>;

fn text(error: impl ToString) -> String {
    error.to_string()
}

fn name_of(path: &Path) -> String {
    path.file_name().unwrap_or_default().to_string_lossy().into_owned()
}

impl App {
    fn choose(&self, paths: Vec<PathBuf>) -> Answer<Chosen> {
        let first = paths.first().ok_or(Error::Nothing).map_err(text)?;
        let (files, bytes) = measure(&paths).map_err(text)?;
        let mut chosen = Chosen { name: name_of(first), items: paths.len(), files, bytes, folder: first.is_dir(), asks: None, hint: None, saved: false, factor: false };
        if paths.len() == 1 && first.is_file() {
            match needs_password(first) {
                Ok(password) => {
                    chosen.asks = Some(if password { "password" } else { "key" });
                    if password {
                        let id = fingerprint(first).map_err(text)?;
                        chosen.hint = vault::read(&format!("hint {id}")).unwrap_or(None).map(|hint| hint.to_string());
                        chosen.saved = vault::read(&format!("password {id}")).unwrap_or(None).is_some();
                        chosen.factor = vault::read(&format!("factor {id}")).unwrap_or(None).is_some();
                    }
                }
                Err(Error::NotLocked) => {}
                Err(error) => return Err(text(error)),
            }
        }
        *self.chosen.lock().unwrap() = paths;
        Ok(chosen)
    }

    /// Runs one job at a time, and shows its progress.
    fn work<T>(&self, job: impl FnOnce(&Progress) -> Result<T, Error>) -> Answer<T> {
        let _writing = self.writing.lock().unwrap();
        let fresh = Arc::new(Progress::default());
        *self.progress.lock().unwrap() = fresh.clone();
        job(&fresh).map_err(text)
    }

    /// Stops the job before the app closes, and waits until its unfinished file is deleted. No other job can start.
    fn close(&self) {
        loop {
            self.progress.lock().unwrap().stop.store(true, Relaxed);
            if let Ok(writing) = self.writing.try_lock() {
                return std::mem::forget(writing);
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
    }

    fn finish(&self, made: PathBuf, begin: Instant, bytes: u64, note: Option<String>) -> Done {
        let done = Done { name: name_of(&made), bytes, seconds: begin.elapsed().as_secs_f64(), note };
        *self.made.lock().unwrap() = Some(made);
        done
    }

    fn lock_for(&self, whom: For) -> Answer<(Done, PathBuf)> {
        let paths = self.chosen.lock().unwrap().clone();
        let begin = Instant::now();
        let (made, bytes) = self.work(|progress| Ok((lock(&paths, &whom, progress)?, progress.done.load(Relaxed))))?;
        Ok((self.finish(made.clone(), begin, bytes, None), made))
    }
}

/// Shows files that arrived by drop, by dialog or by a double click in the Finder.
fn arrive(app: &AppHandle, paths: Vec<PathBuf>) {
    let state = app.state::<App>();
    if !state.ready.load(Relaxed) {
        *state.early.lock().unwrap() = Some(paths);
        return;
    }
    let _ = match state.choose(paths) {
        Ok(chosen) => app.emit("chosen", chosen),
        Err(message) => app.emit("trouble", message),
    };
}

#[tauri::command(async)]
fn pick(app: AppHandle, folder: bool) {
    let dialog = app.dialog().file();
    let picked = if folder { dialog.blocking_pick_folders() } else { dialog.blocking_pick_files() };
    let paths: Vec<PathBuf> = picked.unwrap_or_default().into_iter().filter_map(|path| path.into_path().ok()).collect();
    if !paths.is_empty() {
        arrive(&app, paths);
    }
}

#[tauri::command]
fn suggest() -> String {
    words::password().to_string()
}

#[derive(Serialize)]
struct Rating {
    strength: u8,
    given_away: bool,
}

#[tauri::command]
fn rate(password: String, hint: String) -> Rating {
    Rating { strength: words::strength(&password) as u8, given_away: words::gives_away(&hint, &password) }
}

/// The six words that two people compare to know that a lock was not swapped on the way.
#[tauri::command]
fn check(link: String) -> Answer<String> {
    link.parse::<Lock>().map(|lock| lock.words()).map_err(text)
}

/// Two factors make one age password: what the person knows, a space, then the ten words that the chip keeps.
/// Both are needed, the format stays standard, and the words alone replace a lost Mac.
fn both(password: &str, words: &str) -> zeroize::Zeroizing<String> {
    zeroize::Zeroizing::new(format!("{password} {words}"))
}

#[derive(Serialize)]
struct Factor {
    available: bool,
    ready: bool,
}

#[tauri::command(async)]
fn factor() -> Answer<Factor> {
    Ok(Factor { available: enclave::available(), ready: FACTOR.exists()? })
}

/// Keeps the ten recovery words that the person has just written down, or typed back from an earlier Mac.
#[tauri::command(async)]
fn set_up_factor(words: String) -> Answer<()> {
    if FACTOR.exists()? {
        return Err("The second factor is already set up on this Mac.".into());
    }
    FACTOR.keep(&words::tidy(&words).ok_or("These are not ten recovery words. Check the spelling.")?)
}

#[tauri::command(async)]
fn lock_with_password(app: State<App>, password: String, hint: String, remember: bool, factor: bool) -> Answer<Done> {
    let password = zeroize::Zeroizing::new(password);
    let hint = hint.trim();
    if words::strength(&password) == words::Strength::TooWeak {
        return Err("This password is too easy to guess.".into());
    }
    if words::gives_away(hint, &password) {
        return Err("The hint gives the password away.".into());
    }
    let whole = if factor { both(&password, &FACTOR.read("lock this file")?.ok_or("Set up the second factor first.")?) } else { password.clone() };
    let (mut done, made) = app.lock_for(For::Password(whole.to_string().into()))?;
    let save = || -> Answer<()> {
        let id = fingerprint(&made).map_err(text)?;
        if !hint.is_empty() {
            vault::write(&format!("hint {id}"), hint)?;
        }
        if remember {
            vault::write(&format!("password {id}"), &password)?;
        }
        if factor {
            vault::write(&format!("factor {id}"), "yes")?;
        }
        Ok(())
    };
    if let Err(error) = save() {
        done.note = Some(format!("The file is locked, but the hint and the password could not be saved: {error}"));
    }
    Ok(done)
}

#[tauri::command(async)]
fn lock_for_someone(app: State<App>, link: String) -> Answer<Done> {
    let lock = link.parse().map_err(text)?;
    Ok(app.lock_for(For::Locks(vec![lock]))?.0)
}

#[tauri::command(async)]
fn lock_for_me(app: State<App>) -> Answer<Done> {
    Ok(app.lock_for(For::Locks(vec![own_lock()?]))?.0)
}

#[tauri::command(async)]
fn unlock(app: State<App>, password: Option<String>) -> Answer<Done> {
    let path = app.chosen.lock().unwrap().first().cloned().ok_or("Choose a file first.")?;
    let openers = if needs_password(&path).map_err(text)? {
        let id = fingerprint(&path).map_err(text)?;
        let password = match password {
            Some(password) => zeroize::Zeroizing::new(password),
            None => vault::read(&format!("password {id}"))?.ok_or("No password is saved for this file.")?,
        };
        // Someone who adds the recovery words needs no chip.
        let factor = vault::read(&format!("factor {id}"))?.is_some() && !words::ends_with_words(&password);
        let whole = if factor { both(&password, &FACTOR.read("open this file")?.ok_or("The second factor is not set up here any more. Add your recovery words after the password, with a space.")?) } else { password };
        Openers::password(whole.to_string().into())
    } else {
        Openers::keys(&KEYS.read("open this file with your key")?.ok_or_else(|| text(Error::WrongKey))?).map_err(text)?
    };
    let begin = Instant::now();
    let (opened, bytes) = app.work(|progress| Ok((open(&path, &openers, progress)?, progress.done.load(Relaxed))))?;
    let note = (!opened.post_quantum).then(|| "This file was locked with an older kind of key, which a future quantum computer could break.".to_string());
    Ok(app.finish(opened.path, begin, bytes, note))
}

#[tauri::command]
fn progress(app: State<App>) -> (u64, u64) {
    let progress = app.progress.lock().unwrap();
    (progress.done.load(Relaxed), progress.total.load(Relaxed))
}

#[tauri::command]
fn stop(app: State<App>) {
    app.progress.lock().unwrap().stop.store(true, Relaxed);
}

#[tauri::command(async)]
fn reveal(app: State<App>) -> Answer<()> {
    let made = app.made.lock().unwrap().clone().ok_or("There is no file to show.")?;
    tauri_plugin_opener::reveal_item_in_dir(made).map_err(text)
}

/// A secret stays out of clipboard histories and is erased after a minute.
#[tauri::command(async)]
fn copy(app: AppHandle, text: String, secret: bool) -> Answer<()> {
    app.state::<App>().clipboard.put(text, secret)?;
    if secret {
        std::thread::sleep(std::time::Duration::from_secs(60));
        app.state::<App>().clipboard.clear();
    }
    Ok(())
}

/// The lock is public, so showing it or locking for oneself never asks for Touch ID.
fn own_lock() -> Answer<Lock> {
    if let Some(lock) = vault::read("lock")? {
        return lock.parse().map_err(text);
    }
    let key = match KEYS.read("find the lock of your key")? {
        Some(keys) => keys.parse().map_err(text)?,
        None => {
            let key = Key::new();
            KEYS.keep(key.secret().expose_secret())?;
            key
        }
    };
    vault::write("lock", &key.lock().to_string())?;
    Ok(key.lock())
}

#[derive(Serialize)]
struct Mine {
    link: String,
    words: String,
}

#[tauri::command(async)]
fn my_key() -> Answer<Mine> {
    let lock = own_lock()?;
    Ok(Mine { link: lock.link(), words: lock.words() })
}

/// Saves the key as a locked file and returns its new password, or nothing if the person cancelled.
#[tauri::command(async)]
fn back_up(app: AppHandle) -> Answer<Option<String>> {
    let key: Key = KEYS.read("save a backup of your key")?.ok_or("There is no key yet.")?.parse().map_err(text)?;
    let Some(path) = app.dialog().file().set_file_name("qufla-key.txt.age").blocking_save_file() else { return Ok(None) };
    let password = words::password();
    fs::write(path.into_path().map_err(text)?, key.backup(&password).map_err(text)?).map_err(text)?;
    Ok(Some(password.to_string()))
}

#[tauri::command(async)]
fn restore(app: AppHandle, password: String) -> Answer<bool> {
    let Some(path) = app.dialog().file().blocking_pick_file() else { return Ok(false) };
    let bytes = zeroize::Zeroizing::new(fs::read(path.into_path().map_err(text)?).map_err(text)?);
    let key = Key::from_backup(&bytes, &password).map_err(text)?;
    let mut keys = zeroize::Zeroizing::new(key.secret().expose_secret().to_string());
    for old in KEYS.read("add this key to yours")?.iter().flat_map(|old| old.lines()).filter(|old| *old != key.secret().expose_secret()) {
        keys.push('\n');
        keys.push_str(old);
    }
    KEYS.keep(&keys)?;
    vault::write("lock", &key.lock().to_string())?;
    Ok(true)
}

/// Only these pages can be opened, whatever the interface asks.
#[tauri::command(async)]
fn visit(page: &str) -> Answer<()> {
    let url = match page {
        "author" => "https://github.com/taha-mesbahi",
        "code" => "https://github.com/taha-mesbahi/qufla",
        "format" => "https://age-encryption.org",
        _ => return Err("Unknown page".into()),
    };
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(text)
}

#[derive(Serialize)]
struct About {
    version: &'static str,
    /// The name that people know for the place where secrets are saved.
    vault: &'static str,
    system: &'static str,
}

/// The interface calls this once it listens.
#[tauri::command(async)]
fn listening(app: AppHandle) {
    app.state::<App>().ready.store(true, Relaxed);
    let early = app.state::<App>().early.lock().unwrap().take();
    if let Some(paths) = early {
        arrive(&app, paths);
    }
}

#[tauri::command]
fn about() -> About {
    About { version: env!("CARGO_PKG_VERSION"), vault: vault::NAME, system: std::env::consts::OS }
}

fn main() {
    // A crash must not write the memory, and the passwords in it, to the disk.
    #[cfg(unix)]
    let _ = rlimit::setrlimit(rlimit::Resource::CORE, 0, 0);

    // Windows and Linux name a double-clicked file on the command line. macOS sends an event, below.
    let named: Vec<PathBuf> = std::env::args_os().skip(1).map(PathBuf::from).filter(|path| path.exists()).collect();
    let state = App { early: Mutex::new((!named.is_empty()).then_some(named)), ..App::default() };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            pick, suggest, rate, check, factor, set_up_factor, lock_with_password, lock_for_someone, lock_for_me, unlock, progress, stop, reveal, copy, my_key, back_up, restore, visit, about, listening
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(event) = event {
                let _ = match event {
                    DragDropEvent::Enter { .. } => window.emit("over", true),
                    DragDropEvent::Leave => window.emit("over", false),
                    DragDropEvent::Drop { paths, .. } => {
                        let (app, paths) = (window.app_handle().clone(), paths.clone());
                        std::thread::spawn(move || arrive(&app, paths));
                        window.emit("over", false)
                    }
                    _ => Ok(()),
                };
            }
        })
        .build(tauri::generate_context!())
        .expect("the window could not open")
        .run(|app, event| match event {
            RunEvent::Exit => {
                app.state::<App>().close();
                app.state::<App>().clipboard.clear();
            }
            #[cfg(target_os = "macos")]
            RunEvent::Opened { urls } => {
                let paths: Vec<PathBuf> = urls.iter().filter_map(|url| url.to_file_path().ok()).collect();
                if !paths.is_empty() {
                    arrive(app, paths);
                }
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closing_the_app_leaves_no_unfinished_file() {
        let dir = std::env::temp_dir().join(format!("qufla-close-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let names = || fs::read_dir(&dir).unwrap().map(|entry| name_of(&entry.unwrap().path())).collect::<Vec<_>>();
        let film = dir.join("film.mov");
        fs::File::create(&film).unwrap().set_len(4 << 30).unwrap(); // empty, so it takes no room on the disk

        let app = App { chosen: Mutex::new(vec![film]), ..App::default() };
        std::thread::scope(|scope| {
            let job = scope.spawn(|| app.lock_for(For::Locks(vec![Key::new().lock()])).err());
            while names().len() < 2 {
                assert!(!job.is_finished(), "the job ended before the app closed");
            }
            app.close();
            assert_eq!(names(), ["film.mov"]);
            assert_eq!(job.join().unwrap(), Some(text(Error::Stopped)));
        });
        fs::remove_dir_all(dir).unwrap();
    }
}
