//! Locking and opening whole files and folders. A result appears under its final name only once it is complete and checked.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::mpsc::{channel, sync_channel, Receiver, SyncSender};
use std::sync::OnceLock;
use std::thread;

use age::Recipient;
use zeroize::Zeroizing;

use crate::header;
use crate::locked::Locked;
use crate::payload::{self, open_all, seal_all, write_all_at, Key, NONCE, PIECE, TAG};
use crate::{Error, For, Openers, WORK};

#[derive(Default)]
pub struct Progress {
    pub done: AtomicU64,
    pub total: AtomicU64,
    /// Set it to stop the work. Nothing stays on the disk.
    pub stop: AtomicBool,
}

pub struct Opened {
    pub path: PathBuf,
    pub post_quantum: bool,
}

/// Where the unfinished files of this program are noted, one small file for each.
static NOTES: OnceLock<PathBuf> = OnceLock::new();

/// Deletes what an earlier job left behind because the power went out or the system killed it, then notes the new ones in `folder`.
/// A file that another window is still writing is locked by the system, and stays. Returns how many were deleted.
pub fn clean_up(folder: &Path) -> io::Result<usize> {
    fs::create_dir_all(folder)?;
    let mut deleted = 0;
    for note in fs::read_dir(folder)?.flatten().map(|entry| entry.path()) {
        let Ok(text) = fs::read_to_string(&note) else { continue };
        let left = Path::new(&text);
        if is_draft(left) && left.symlink_metadata().is_ok_and(|about| about.is_file()) {
            // On Windows a file cannot be deleted while this holds it, so the lock is only a question.
            if !OpenOptions::new().write(true).open(left).is_ok_and(|file| file.try_lock().is_ok()) || fs::remove_file(left).is_err() {
                continue;
            }
            deleted += 1;
        }
        let _ = fs::remove_file(note);
    }
    let _ = NOTES.set(folder.to_path_buf());
    Ok(deleted)
}

/// Only a name that Qufla gives can be deleted, whatever a note says.
fn is_draft(path: &Path) -> bool {
    let id = path.file_name().and_then(|name| name.to_str()).and_then(|name| name.strip_prefix(".qufla-")?.strip_suffix(".part"));
    id.is_some_and(|id| id.len() == 16 && id.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// A file that deletes itself unless it is kept.
pub(crate) struct Draft {
    pub file: File,
    pub path: PathBuf,
    note: Option<PathBuf>,
    kept: bool,
}

impl Draft {
    pub fn beside(target: &Path) -> io::Result<Draft> {
        let mut id = [0; 8];
        header::random(&mut id);
        let name = format!(".qufla-{:016x}.part", u64::from_le_bytes(id));
        let path = target.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new(".")).join(&name);
        let note = NOTES.get().and_then(|folder| {
            let note = folder.join(&name[1..name.len() - 5]);
            let whole = std::path::absolute(&path).ok()?;
            fs::write(&note, whole.to_str()?).ok()?;
            Some(note)
        });
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        let file = options.open(&path)?;
        // Tells another window that this one is alive. Some network disks cannot, and work without.
        let _ = file.try_lock();
        Ok(Draft { file, path, note, kept: false })
    }

    /// Gives the file its final name. Never replaces a file that is already there.
    pub fn keep(mut self, target: &Path) -> Result<(), Error> {
        self.file.sync_all()?;
        // `rename` would silently replace a file created in the meantime, `hard_link` refuses.
        match fs::hard_link(&self.path, target) {
            Ok(()) => return Ok(()), // the draft's own name is removed on drop
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => return Err(exists(target)),
            Err(_) if target.symlink_metadata().is_ok() => return Err(exists(target)),
            Err(_) => fs::rename(&self.path, target)?, // some disks, such as exFAT, have no links
        }
        self.kept = true;
        Ok(())
    }
}
impl Drop for Draft {
    fn drop(&mut self) {
        if !self.kept {
            let _ = fs::remove_file(&self.path);
        }
        if let Some(note) = &self.note {
            let _ = fs::remove_file(note);
        }
    }
}

fn exists(path: &Path) -> Error {
    Error::Exists(path.display().to_string())
}

pub(crate) fn free(path: PathBuf) -> Result<PathBuf, Error> {
    match path.symlink_metadata() {
        Ok(_) => Err(exists(&path)),
        Err(_) => Ok(path),
    }
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    path.with_file_name(name)
}

pub(crate) fn start(whom: &For) -> Result<(Vec<u8>, Key), Error> {
    let file_key = header::new_file_key();
    let mut stanzas = Vec::new();
    let mut add = |recipient: &dyn Recipient| -> Result<(), Error> {
        stanzas.extend(recipient.wrap_file_key(&file_key).map_err(|_| Error::BadLock)?.0);
        Ok(())
    };
    match whom {
        For::Password(password) => {
            let mut recipient = age::scrypt::Recipient::new(password.clone());
            recipient.set_work_factor(WORK);
            add(&recipient)?;
        }
        For::Locks(locks) => locks.iter().try_for_each(|lock| add(&lock.0))?,
    }
    let mut nonce = [0; NONCE];
    header::random(&mut nonce);
    let mut head = header::write(&stanzas, &file_key);
    head.extend_from_slice(&nonce);
    Ok((head, Key::new(&file_key, &nonce)))
}

/// Locks one file as it is, or a folder or several items as one zip. The originals stay where they are.
pub fn lock(paths: &[PathBuf], whom: &For, progress: &Progress) -> Result<PathBuf, Error> {
    // "photos/" and "." have no file name of their own.
    let paths = paths.iter().map(|path| if path.is_dir() { fs::canonicalize(path) } else { Ok(path.clone()) }).collect::<Result<Vec<_>, _>>()?;
    let path = paths.first().ok_or(Error::Nothing)?;
    let zipped = paths.len() > 1 || path.is_dir();
    let target = free(match paths.len() {
        1 => with_suffix(path, if zipped { ".zip.age" } else { ".age" }),
        n => path.with_file_name(format!("{n} items.zip.age")),
    })?;
    let (head, key) = start(whom)?;
    let draft = Draft::beside(&target)?;
    (&draft.file).write_all(&head)?;
    if zipped {
        progress.total.store(measure(&paths)?.1, Relaxed);
        // The stop can be noticed while files are read, or only at the end if they all fit in the buffer.
        seal_stream(&key, &draft.file, head.len() as u64, progress, |out| zip_all(&paths, out)).map_err(|error| if progress.stop.load(Relaxed) { Error::Stopped } else { error })?;
    } else {
        let from = File::open(path)?;
        let before = from.metadata()?;
        progress.total.store(before.len(), Relaxed);
        draft.file.set_len(head.len() as u64 + payload::sealed_len(before.len()))?;
        seal_all(&key, &from, before.len(), &draft.file, head.len() as u64, progress).map_err(|error| match error {
            Error::Io(e) if e.kind() == io::ErrorKind::UnexpectedEof => Error::Changed,
            other => other,
        })?;
        let after = from.metadata()?;
        if after.len() != before.len() || after.modified().ok() != before.modified().ok() {
            return Err(Error::Changed);
        }
    }
    draft.keep(&target)?;
    Ok(target)
}

/// Opens a locked file next to it. If anything is wrong with the file, nothing is left on the disk.
pub fn open(path: &Path, openers: &Openers, progress: &Progress) -> Result<Opened, Error> {
    let locked = Locked::file(path)?;
    let (key, begin) = locked.key(openers)?;
    let plain = locked.plain_len(begin)?;
    progress.total.store(plain, Relaxed);
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let target = free(match name.strip_suffix(".age") {
        Some(name) if !name.is_empty() => path.with_file_name(name),
        _ => with_suffix(path, ".opened"),
    })?;
    let draft = Draft::beside(&target)?;
    draft.file.set_len(plain)?;
    open_all(&key, &locked.from, begin, locked.size - begin, &draft.file, progress)?;
    keep_quarantine(path, &draft.path)?;
    draft.keep(&target)?;
    Ok(Opened { path: target, post_quantum: locked.post_quantum() })
}

/// Seals a stream whose length is not known in advance. While one buffer is filled, the other is sealed on every core and written.
fn seal_stream(key: &Key, to: &File, start: u64, progress: &Progress, fill: impl FnOnce(&mut Feeder) -> Result<(), Error>) -> Result<(), Error> {
    let cores = thread::available_parallelism().map_or(1, |n| n.get());
    let (full, to_seal) = sync_channel::<Batch>(1);
    let (sealed, empty) = channel();
    let buffer = || Zeroizing::new(vec![0; cores * 16 * (PIECE + TAG)]);
    let _ = sealed.send(buffer());
    thread::scope(|scope| {
        let sealing = scope.spawn(move || -> io::Result<()> {
            let (mut index, mut at) = (0, start);
            for Batch { mut buffer, filled, last } in to_seal {
                if progress.stop.load(Relaxed) {
                    return Err(io::Error::other("stopped"));
                }
                let count = filled.div_ceil(PIECE).max(last as usize);
                let size = filled + count * TAG;
                let share = count.div_ceil(cores).max(1);
                thread::scope(|scope| {
                    let mut parts = buffer[..size].chunks_mut(share * (PIECE + TAG)).enumerate().map(|(s, part)| {
                        move || {
                            for (p, piece) in part.chunks_mut(PIECE + TAG).enumerate() {
                                let i = s * share + p;
                                key.seal(index + i as u64, last && i + 1 == count, piece, piece.len() - TAG);
                            }
                        }
                    });
                    let mine = parts.next();
                    parts.for_each(|part| drop(scope.spawn(part)));
                    mine.into_iter().for_each(|mut part| part());
                });
                write_all_at(to, &buffer[..size], at)?;
                progress.done.fetch_add(filled as u64, Relaxed);
                index += count as u64;
                at += size as u64;
                let _ = sealed.send(buffer);
            }
            Ok(())
        });
        let mut feeder = Feeder { buffer: buffer(), filled: 0, full, empty };
        let fed = fill(&mut feeder).and_then(|()| Ok(feeder.pass(true)?));
        drop(feeder);
        // What went wrong while sealing explains why nothing more could be passed on.
        sealing.join().expect("sealing does not panic")?;
        fed
    })
}

/// Each piece already sits where its sealed form goes.
struct Batch {
    buffer: Zeroizing<Vec<u8>>,
    filled: usize,
    last: bool,
}

struct Feeder {
    buffer: Zeroizing<Vec<u8>>,
    filled: usize,
    full: SyncSender<Batch>,
    empty: Receiver<Zeroizing<Vec<u8>>>,
}

impl Feeder {
    fn pass(&mut self, last: bool) -> io::Result<()> {
        let over = |_| io::ErrorKind::BrokenPipe;
        let next = if last { Zeroizing::default() } else { self.empty.recv().map_err(|_| io::ErrorKind::BrokenPipe)? };
        let buffer = std::mem::replace(&mut self.buffer, next);
        self.full.send(Batch { buffer, filled: self.filled, last }).map_err(over)?;
        self.filled = 0;
        Ok(())
    }
}
impl Write for Feeder {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        // A full buffer waits for more data, because the last piece needs its own mark.
        if self.filled == self.buffer.len() / (PIECE + TAG) * PIECE && !data.is_empty() {
            self.pass(false)?;
        }
        let (piece, offset) = (self.filled / PIECE, self.filled % PIECE);
        let n = data.len().min(PIECE - offset);
        let at = piece * (PIECE + TAG) + offset;
        self.buffer[at..at + n].copy_from_slice(&data[..n]);
        self.filled += n;
        Ok(n)
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// Visits every file and folder, top first. Links are refused: one could point outside the folder.
fn walk(roots: &[PathBuf], mut visit: impl FnMut(&Path, &Path, bool) -> Result<(), Error>) -> Result<(), Error> {
    let mut todo = Vec::new();
    for root in roots.iter().rev() {
        todo.push((root.clone(), PathBuf::from(root.file_name().unwrap_or_default())));
    }
    while let Some((path, name)) = todo.pop() {
        let kind = path.symlink_metadata()?.file_type();
        if !kind.is_dir() && !kind.is_file() {
            return Err(Error::Link(path.display().to_string()));
        }
        visit(&path, &name, kind.is_dir())?;
        if kind.is_dir() {
            let mut inside = fs::read_dir(&path)?.map(|entry| entry.map(|e| e.file_name())).collect::<Result<Vec<_>, _>>()?;
            inside.sort_by(|a, b| b.cmp(a));
            todo.extend(inside.into_iter().map(|n| (path.join(&n), name.join(&n))));
        }
    }
    Ok(())
}

/// Number of files and their size in bytes.
pub fn measure(paths: &[PathBuf]) -> Result<(u64, u64), Error> {
    let (mut files, mut bytes) = (0, 0);
    walk(paths, |path, _, folder| {
        if !folder {
            files += 1;
            bytes += path.metadata()?.len();
        }
        Ok(())
    })?;
    Ok((files, bytes))
}

fn zip_all(paths: &[PathBuf], out: &mut impl Write) -> Result<(), Error> {
    let options = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored).large_file(true);
    let mut zip = zip::ZipWriter::new_stream(out);
    walk(paths, |path, name, folder| {
        let text = name.iter().map(|part| part.to_string_lossy()).collect::<Vec<_>>().join("/");
        if folder {
            zip.add_directory(text, options).map_err(io::Error::from)?;
        } else {
            zip.start_file(text, options).map_err(io::Error::from)?;
            io::copy(&mut io::BufReader::with_capacity(PIECE, File::open(path)?), &mut zip)?;
        }
        Ok(())
    })?;
    zip.finish().map_err(io::Error::from)?;
    Ok(())
}

/// macOS marks what comes from the internet, and checks it before it runs. A file that was locked must not lose that mark.
#[cfg(target_os = "macos")]
pub(crate) fn keep_quarantine(from: &Path, to: &Path) -> io::Result<()> {
    const MARK: &str = "com.apple.quarantine";
    match xattr::get(from, MARK) {
        Ok(Some(mark)) => xattr::set(to, MARK, &mark),
        _ => Ok(()),
    }
}
#[cfg(not(target_os = "macos"))]
pub(crate) fn keep_quarantine(_: &Path, _: &Path) -> io::Result<()> {
    Ok(())
}
