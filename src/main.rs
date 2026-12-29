use std::path::{Path, PathBuf};
use std::io::IsTerminal;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::Arc;
use std::time::{Duration, Instant};
use std::{env, fs, io, thread};

use qufla::{clean_up, find_locked, lock, lock_text, note_link, open, words, Error, ExposeSecret, For, Key, Lock, Locked, Look, Openers, Progress, SecretString};
use zeroize::Zeroizing;

const HELP: &str = "\
qufla lock FILE...          lock files or folders with a new password
qufla lock FILE --to LINK   lock it so that only the owner of that lock can open it
qufla open FILE.age         open it, with a password or with your key
qufla show FILE.age         read a locked text, or list a locked folder, without writing anything to the disk
qufla show FILE.age NAME    read one file of a locked folder, for example to pass it to another program
qufla note                  lock a short text into a link that opens in any browser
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

    // Who can open what is locked now, and the password if Qufla made it.
    let choose = || -> Result<(For, Option<Zeroizing<String>>), String> {
        if !to.is_empty() {
            let locks = to.iter().map(|text| read_lock(text)).collect::<Result<Vec<_>, _>>()?;
            for lock in &locks {
                eprintln!("Locking for: {}", lock.words());
            }
            return Ok((For::Locks(locks), None));
        }
        if own || password_file.is_some() {
            let password = typed("Password: ")?;
            if words::strength(&password) == words::Strength::TooWeak {
                return Err("This password is too easy to guess. Use a longer one, or let Qufla choose it.".into());
            }
            if password_file.is_none() && typed("Again: ")? != password {
                return Err("The two passwords are different.".into());
            }
            return Ok((For::Password(password.into()), None));
        }
        let password = words::password();
        Ok((For::Password(SecretString::from(password.to_string())), Some(password)))
    };
    let tell = |made: Option<Zeroizing<String>>, what: &str| {
        if let Some(password) = made {
            eprintln!("\nPassword: {}\n\nSend it another way than the {what}. Without it, nobody can open the {what}, not even you.", *password);
        }
    };
    let openers = |locked: &Locked| -> Result<Openers, String> {
        if locked.needs_password() {
            return Ok(Openers::password(typed("Password: ")?.into()));
        }
        let text = fs::read_to_string(&key_file).map(Zeroizing::new).map_err(|e| format!("This file needs your key. {}: {e}", key_file.display()))?;
        Openers::keys(&text).map_err(|e| e.to_string())
    };
    if let Some(home) = home() {
        let _ = clean_up(&home.join(".config/qufla/unfinished"));
    }

    match plain.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        ["lock", ref files @ ..] if !files.is_empty() => {
            let files: Vec<PathBuf> = files.iter().map(PathBuf::from).collect();
            let (whom, made) = choose()?;
            let done = watch(|progress| lock(&files, &whom, progress))?;
            println!("{}", done.display());
            tell(made, "file");
            Ok(())
        }
        ["note"] => {
            if io::stdin().is_terminal() {
                eprintln!("Type your note, then press {}.\n", if cfg!(windows) { "Ctrl+Z and Return" } else { "Ctrl+D" });
            }
            let text = Zeroizing::new(io::read_to_string(io::stdin()).map_err(|e| e.to_string())?);
            let text = text.trim_end_matches(['\r', '\n']);
            if text.is_empty() {
                return Err(Error::Nothing.to_string());
            }
            let (whom, made) = choose()?;
            let link = note_link(&lock_text(text, &whom).map_err(|e| e.to_string())?);
            println!("{}", link.ok_or("This note is too long for a link. Save it in a file, and lock the file.")?);
            tell(made, "link");
            Ok(())
        }
        ["open", file] => {
            let path = Path::new(file);
            let openers = openers(&Locked::file(path).map_err(|e| format!("{file}: {e}"))?)?;
            let done = watch(|progress| open(path, &openers, progress))?;
            println!("{}", done.path.display());
            if !done.post_quantum {
                eprintln!("Note: this file was locked with an older kind of key, which a future quantum computer could break.");
            }
            Ok(())
        }
        ["show", what, ref rest @ ..] if rest.len() < 2 => {
            let locked = find_locked(what).map_or_else(|| Locked::file(Path::new(what)), Locked::bytes).map_err(|e| format!("{what}: {e}"))?;
            let openers = openers(&locked)?;
            let name = what.strip_suffix(".age").unwrap_or("");
            show(locked, &openers, name, rest.first().copied())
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

/// Prints what is inside. Only a terminal needs protection: a hostile text could send it commands.
fn show(locked: Locked, openers: &Openers, name: &str, wanted: Option<&str>) -> Result<(), String> {
    let screen = io::stdout().is_terminal();
    let print = |look: Look| match look {
        Look::Text(text) if screen => {
            println!("{}", Zeroizing::new(text.chars().map(|c| if c.is_control() && c != '\n' && c != '\t' { '\u{fffd}' } else { c }).collect::<String>()).trim_end());
            Ok(())
        }
        _ => Err("This is not a text. Use \"qufla open\", or send it to a file or a program: qufla show FILE.age > FILE".to_string()),
    };
    let inside = locked.look(openers).map_err(|e| e.to_string())?;
    if !name.to_lowercase().ends_with(".zip") {
        return match (wanted, screen) {
            (Some(_), _) => Err("Only a locked folder has files with names.".into()),
            (None, true) => print(inside.show(name).map_err(|e| e.to_string())?),
            (None, false) => inside.copy_to(&mut io::stdout()).map_err(|e| e.to_string()),
        };
    }
    let Look::Folder(mut folder) = inside.show(name).map_err(|e| e.to_string())? else { return Err("This zip cannot be read. Use \"qufla open\".".into()) };
    let Some(wanted) = wanted else {
        for item in &folder.items {
            println!("{:>14}  {}", item.bytes, item.name.replace(|c: char| c.is_control(), "\u{fffd}"));
        }
        return Ok(());
    };
    let n = folder.items.iter().position(|item| item.name == wanted).ok_or(format!("There is no {wanted} in this folder."))?;
    if screen { print(folder.show(n).map_err(|e| e.to_string())?) } else { folder.copy_to(n, &mut io::stdout()).map_err(|e| e.to_string()) }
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
    let text = Zeroizing::new(format!("# lock: {}\n{}\n", key.lock(), key.secret().expose_secret()));
    io::Write::write_all(&mut options.open(path)?, text.as_bytes())
}

/// Shows progress for long jobs. Ctrl+C stops them, and the unfinished file is deleted.
fn watch<T>(work: impl FnOnce(&Progress) -> Result<T, Error>) -> Result<T, String> {
    let progress = Arc::new(Progress::default());
    let asked = progress.clone();
    ctrlc::set_handler(move || asked.stop.store(true, Relaxed)).map_err(|e| e.to_string())?;
    let finished = AtomicBool::new(false);
    let result = thread::scope(|scope| {
        if io::stderr().is_terminal() {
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
