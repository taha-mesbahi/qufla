use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::Arc;
use std::time::{Duration, Instant};
use std::{env, fs, io, thread};

use qufla::{lock, needs_password, open, words, Error, ExposeSecret, For, Key, Lock, Openers, Progress, SecretString};

const HELP: &str = "\
qufla lock FILE...          lock files or folders with a new password
qufla lock FILE --to LINK   lock it so that only the owner of that lock can open it
qufla open FILE.age         open it, with a password or with your key
qufla key                   make your key, and show the link people use to send you files

  --to LINK             a lock link, a lock, or a file that contains one. Repeat it for several people
  --own-password        choose the password yourself
  --password-file FILE  read the password from a file
  --key FILE            use this key file (default ~/.config/qufla/key.txt)

The original file is never changed or deleted. Locked files also open with age, on any system.
";

fn main() -> ExitCode {
    match run(env::args_os().skip(1).map(|a| a.to_string_lossy().into_owned()).collect()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}

fn run(args: Vec<String>) -> Result<(), String> {
    let mut plain = Vec::new();
    let (mut to, mut own, mut password_file, mut key_file) = (Vec::new(), false, None, None);
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        let mut value = || args.next().ok_or(format!("{arg} needs a value"));
        match arg.as_str() {
            "--to" => to.push(value()?),
            "--password-file" => password_file = Some(PathBuf::from(value()?)),
            "--key" => key_file = Some(PathBuf::from(value()?)),
            "--own-password" => own = true,
            "--help" | "-h" => {
                print!("{HELP}");
                return Ok(());
            }
            "--version" | "-V" => {
                println!("qufla {}", env!("CARGO_PKG_VERSION"));
                return Ok(());
            }
            _ if arg.starts_with("--") => return Err(format!("Unknown option: {arg}\n\n{HELP}")),
            _ => plain.push(arg),
        }
    }
    let key_file = key_file.or_else(|| home().map(|home| home.join(".config/qufla/key.txt"))).ok_or("No home folder. Use --key FILE.")?;
    let typed = |prompt: &str| -> Result<String, String> {
        match &password_file {
            Some(file) => fs::read_to_string(file).map(|text| text.trim_end_matches(['\r', '\n']).to_string()).map_err(|e| format!("{}: {e}", file.display())),
            None => rpassword::prompt_password(prompt).map_err(|e| e.to_string()),
        }
    };

    match plain.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        ["lock", ref files @ ..] if !files.is_empty() => {
            let files: Vec<PathBuf> = files.iter().map(PathBuf::from).collect();
            let mut made = None;
            let whom = if !to.is_empty() {
                let locks = to.iter().map(|text| read_lock(text)).collect::<Result<Vec<_>, _>>()?;
                for lock in &locks {
                    eprintln!("Locking for: {}", lock.words());
                }
                For::Locks(locks)
            } else if own || password_file.is_some() {
                let password = typed("Password: ")?;
                if words::strength(&password) == words::Strength::TooWeak {
                    return Err("This password is too easy to guess. Use a longer one, or let Qufla choose it.".into());
                }
                if password_file.is_none() && typed("Again: ")? != password {
                    return Err("The two passwords are different.".into());
                }
                For::Password(password.into())
            } else {
                let password = words::password();
                made = Some(password.clone());
                For::Password(SecretString::from(password.to_string()))
            };
            let done = watch(|progress| lock(&files, &whom, progress))?;
            println!("{}", done.display());
            if let Some(password) = made {
                eprintln!("\nPassword: {}\n\nSend it another way than the file. Without it, nobody can open the file, not even you.", *password);
            }
            Ok(())
        }
        ["open", file] => {
            let path = Path::new(file);
            let openers = if needs_password(path).map_err(|e| format!("{file}: {e}"))? {
                Openers::password(typed("Password: ")?.into())
            } else {
                let text = fs::read_to_string(&key_file).map_err(|e| format!("This file needs your key. {}: {e}", key_file.display()))?;
                Openers::keys(&text).map_err(|e| e.to_string())?
            };
            let done = watch(|progress| open(path, &openers, progress))?;
            println!("{}", done.path.display());
            if !done.post_quantum {
                eprintln!("Note: this file was locked with an older kind of key, which a future quantum computer could break.");
            }
            Ok(())
        }
        ["key"] => {
            let key = match fs::read_to_string(&key_file) {
                Ok(text) => text.lines().find_map(|line| line.strip_prefix("# lock: ")).and_then(|lock| lock.parse::<Lock>().ok()).ok_or("This key file does not name its lock.")?,
                Err(error) if error.kind() == io::ErrorKind::NotFound => {
                    let key = Key::new();
                    save_key(&key_file, &key).map_err(|e| format!("{}: {e}", key_file.display()))?;
                    eprintln!("Your key is in {}\nKeep a copy somewhere safe. Never send it to anyone.\n", key_file.display());
                    key.lock()
                }
                Err(error) => return Err(format!("{}: {error}", key_file.display())),
            };
            eprintln!("Your check words: {}\n\nPeople who open this link can lock files that only you can open:\n", key.words());
            println!("{}", key.link());
            Ok(())
        }
        [] => {
            print!("{HELP}");
            Ok(())
        }
        _ => Err(HELP.into()),
    }
}

fn home() -> Option<PathBuf> {
    env::var_os("HOME").or_else(|| env::var_os("USERPROFILE")).map(PathBuf::from)
}

fn read_lock(text: &str) -> Result<Lock, String> {
    text.parse::<Lock>().or_else(|error| match fs::read_to_string(text) {
        Ok(inside) => inside.lines().map(|l| l.trim_start_matches("# lock: ").trim()).find(|l| l.contains("age1pq1")).ok_or(error)?.parse(),
        Err(_) => Err(error),
    }).map_err(|e: Error| e.to_string())
}

fn save_key(path: &Path, key: &Key) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let text = zeroize::Zeroizing::new(format!("# lock: {}\n{}\n", key.lock(), key.secret().expose_secret()));
    io::Write::write_all(&mut options.open(path)?, text.as_bytes())
}

/// Shows progress for long jobs. Ctrl+C stops them, and the unfinished file is deleted.
fn watch<T>(work: impl FnOnce(&Progress) -> Result<T, Error>) -> Result<T, String> {
    let progress = Arc::new(Progress::default());
    let asked = progress.clone();
    ctrlc::set_handler(move || asked.stop.store(true, Relaxed)).map_err(|e| e.to_string())?;
    let finished = AtomicBool::new(false);
    let result = thread::scope(|scope| {
        if io::IsTerminal::is_terminal(&io::stderr()) {
            scope.spawn(|| {
                let begin = Instant::now();
                while !finished.load(Relaxed) {
                    thread::sleep(Duration::from_millis(50));
                    let (done, total) = (progress.done.load(Relaxed), progress.total.load(Relaxed));
                    if done > 0 && begin.elapsed() > Duration::from_millis(500) {
                        match total {
                            0 => eprint!("\r{:.1} GB ", done as f64 / 1e9),
                            _ => eprint!("\r{:>3}% ", done * 100 / total),
                        }
                    }
                }
                eprint!("\r        \r");
            });
        }
        let result = work(&progress);
        finished.store(true, Relaxed);
        result
    });
    result.map_err(|error| error.to_string())
}
