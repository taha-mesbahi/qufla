//! Locking and opening whole files and folders. A result appears under its final name only once it is complete and checked.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::thread;

use age::Recipient;
use zeroize::Zeroize;

use crate::header::{self, Header, MAX_HEADER};
use crate::payload::{self, open_all, plain_len, seal_all, Key, ReadAt, NONCE, PIECE, TAG};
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

/// A file that deletes itself unless it is kept.
struct Draft {
    file: File,
    path: PathBuf,
    kept: bool,
}

impl Draft {
    fn beside(target: &Path) -> io::Result<Draft> {
        let mut id = [0; 8];
        header::random(&mut id);
        let name = format!(".qufla-{:016x}.part", u64::from_le_bytes(id));
        let path = target.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new(".")).join(name);
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        Ok(Draft { file: options.open(&path)?, path, kept: false })
    }

    /// Gives the file its final name. Never replaces a file that is already there.
    fn keep(mut self, target: &Path) -> Result<(), Error> {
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
    }
}

fn exists(path: &Path) -> Error {
    Error::Exists(path.display().to_string())
}

fn free(path: PathBuf) -> Result<PathBuf, Error> {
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

fn start(whom: &For) -> Result<(Vec<u8>, Key), Error> {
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
        let mut out = SealWriter::new(&draft.file, key, progress);
        // The stop can be noticed while files are read, or only at the end if they all fit in the buffer.
        zip_all(&paths, &mut out).and_then(|()| Ok(out.finish()?)).map_err(|error| if progress.stop.load(Relaxed) { Error::Stopped } else { error })?;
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
    let file = File::open(path)?;
    let mut first = beginning(&file)?;
    let unarmored;
    let (from, size): (&dyn ReadAt, u64) = if is_text(&first) {
        unarmored = Bytes(unarmor(&fs::read(path)?).map_err(|_| Error::Header)?);
        first = unarmored.0[..unarmored.0.len().min(MAX_HEADER)].to_vec();
        (&unarmored, unarmored.0.len() as u64)
    } else {
        (&file, file.metadata()?.len())
    };

    let head = Header::read(&first)?;
    let file_key = head.open(&openers.0)?;
    let mut nonce = [0; NONCE];
    from.read_exact_at(&mut nonce, head.len as u64).map_err(|_| Error::Header)?;
    let begin = (head.len + NONCE) as u64;
    let plain = plain_len(size - begin).ok_or(Error::Tampered)?;
    progress.total.store(plain, Relaxed);

    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let target = free(match name.strip_suffix(".age") {
        Some(name) if !name.is_empty() => path.with_file_name(name),
        _ => with_suffix(path, ".opened"),
    })?;
    let draft = Draft::beside(&target)?;
    draft.file.set_len(plain)?;
    open_all(&Key::new(&file_key, &nonce), from, begin, size - begin, &draft.file, progress)?;
    keep_quarantine(path, &draft.path)?;
    draft.keep(&target)?;
    Ok(Opened { path: target, post_quantum: head.post_quantum() })
}

struct Bytes(Vec<u8>);
impl ReadAt for Bytes {
    fn read_exact_at(&self, out: &mut [u8], at: u64) -> io::Result<()> {
        self.0[..].read_exact_at(out, at)
    }
}

/// Seals a stream whose length is not known in advance.
struct SealWriter<'a> {
    out: &'a File,
    key: Key,
    buffer: Vec<u8>,
    filled: usize,
    index: u64,
    progress: &'a Progress,
    /// After a failure, what still arrives is thrown away and `finish` fails.
    failed: bool,
}

impl<'a> SealWriter<'a> {
    fn new(out: &'a File, key: Key, progress: &'a Progress) -> Self {
        let pieces = thread::available_parallelism().map_or(1, |n| n.get()) * 16;
        SealWriter { out, key, buffer: vec![0; pieces * (PIECE + TAG)], filled: 0, index: 0, progress, failed: false }
    }

    fn capacity(&self) -> usize {
        self.buffer.len() / (PIECE + TAG) * PIECE
    }

    /// Seals what is in the buffer. Each piece already sits where its sealed form goes.
    fn flush_pieces(&mut self, last: bool) -> io::Result<()> {
        self.failed |= self.progress.stop.load(Relaxed);
        if self.failed {
            return Err(io::Error::other("stopped"));
        }
        let count = self.filled.div_ceil(PIECE).max(last as usize);
        let (key, filled, index) = (&self.key, self.filled, self.index);
        let size = filled + count * TAG;
        let share = count.div_ceil(thread::available_parallelism().map_or(1, |n| n.get())).max(1);
        thread::scope(|scope| {
            for (s, part) in self.buffer[..size].chunks_mut(share * (PIECE + TAG)).enumerate() {
                scope.spawn(move || {
                    for (p, piece) in part.chunks_mut(PIECE + TAG).enumerate() {
                        let i = s * share + p;
                        key.seal(index + i as u64, last && i + 1 == count, piece, piece.len() - TAG);
                    }
                });
            }
        });
        self.out.write_all(&self.buffer[..size]).inspect_err(|_| self.failed = true)?;
        self.progress.done.fetch_add(filled as u64, Relaxed);
        self.index += count as u64;
        self.filled = 0;
        Ok(())
    }

    fn finish(mut self) -> io::Result<()> {
        self.flush_pieces(true)
    }
}
impl Write for SealWriter<'_> {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        if self.failed {
            return Ok(data.len());
        }
        // A full buffer waits for more data, because the last piece needs its own mark.
        if self.filled == self.capacity() && !data.is_empty() {
            self.flush_pieces(false)?;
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
impl Drop for SealWriter<'_> {
    fn drop(&mut self) {
        self.buffer.zeroize();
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

fn beginning(file: &File) -> io::Result<Vec<u8>> {
    let mut first = Vec::new();
    Read::take(file, MAX_HEADER as u64).read_to_end(&mut first)?;
    Ok(first)
}

/// True for an age file written as text, for example to paste it in an email.
fn is_text(first: &[u8]) -> bool {
    first.trim_ascii_start().starts_with(b"-----BEGIN AGE")
}

fn unarmor(text: &[u8]) -> io::Result<Vec<u8>> {
    let mut bytes = Vec::new();
    age::armor::ArmoredReader::new(text.trim_ascii_start()).read_to_end(&mut bytes)?;
    Ok(bytes)
}

fn header_of(path: &Path) -> Result<(Header, Vec<u8>), Error> {
    let mut first = beginning(&File::open(path)?)?;
    if is_text(&first) {
        first = unarmor(&fs::read(path)?).map_err(|_| Error::Header)?;
    }
    let head = Header::read(&first)?;
    first.truncate(head.len);
    Ok((head, first))
}

/// macOS marks what comes from the internet, and checks it before it runs. A file that was locked must not lose that mark.
#[cfg(target_os = "macos")]
fn keep_quarantine(from: &Path, to: &Path) -> io::Result<()> {
    const MARK: &str = "com.apple.quarantine";
    match xattr::get(from, MARK) {
        Ok(Some(mark)) => xattr::set(to, MARK, &mark),
        _ => Ok(()),
    }
}
#[cfg(not(target_os = "macos"))]
fn keep_quarantine(_: &Path, _: &Path) -> io::Result<()> {
    Ok(())
}

/// A name for this exact locked file, taken from its start. It lets an app find what it saved about the file.
pub fn fingerprint(path: &Path) -> Result<String, Error> {
    let hash = ring::digest::digest(&ring::digest::SHA256, &header_of(path)?.1);
    Ok(hash.as_ref()[..16].iter().map(|b| format!("{b:02x}")).collect())
}

/// True if the file asks for a password, false if it asks for a key.
pub fn needs_password(path: &Path) -> Result<bool, Error> {
    Ok(header_of(path)?.0.has_password())
}
