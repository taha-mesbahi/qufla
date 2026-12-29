//! Something locked, from a file or from a text: what it asks for, and what is inside, shown from memory only.

use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::Ordering::Relaxed;

use base64::{engine::general_purpose::URL_SAFE_NO_PAD as LINK, Engine};
use zeroize::Zeroizing;

use crate::files::{free, start, Draft, Progress};
use crate::header::{Header, MAX_HEADER};
use crate::payload::{pieces, plain_len, Key, ReadAt, NONCE, PIECE, TAG};
use crate::{Error, For, Openers, SITE};

const NOTE: &str = "#note=";
/// Some chat apps cut longer links, or do not make them clickable.
pub const LONGEST_LINK: usize = 4000;
/// More than that is not read on a screen, and would only fill the memory.
const LONGEST_TEXT: u64 = 2 << 20;
const LARGEST_PICTURE: u64 = 64 << 20;

pub(crate) enum Source {
    File(File),
    Bytes(Vec<u8>),
}
impl ReadAt for Source {
    fn read_exact_at(&self, out: &mut [u8], at: u64) -> io::Result<()> {
        match self {
            Source::File(file) => file.read_exact_at(out, at),
            Source::Bytes(bytes) => bytes[..].read_exact_at(out, at),
        }
    }
}

pub struct Locked {
    pub(crate) from: Source,
    pub(crate) size: u64,
    head: Header,
    /// The header as it is written.
    first: Vec<u8>,
}

impl Locked {
    pub fn file(path: &Path) -> Result<Locked, Error> {
        let file = File::open(path)?;
        let mut first = Vec::new();
        Read::take(&file, MAX_HEADER as u64).read_to_end(&mut first)?;
        // An age file written as text, for example to paste it in an email.
        if first.trim_ascii_start().starts_with(b"-----BEGIN AGE") {
            let mut bytes = Vec::new();
            age::armor::ArmoredReader::new(std::fs::read(path)?.trim_ascii_start()).read_to_end(&mut bytes).map_err(|_| Error::Header)?;
            return Locked::bytes(bytes);
        }
        let size = file.metadata()?.len();
        Locked::new(Source::File(file), size, first)
    }

    pub fn bytes(bytes: Vec<u8>) -> Result<Locked, Error> {
        let first = bytes[..bytes.len().min(MAX_HEADER)].to_vec();
        let size = bytes.len() as u64;
        Locked::new(Source::Bytes(bytes), size, first)
    }

    fn new(from: Source, size: u64, mut first: Vec<u8>) -> Result<Locked, Error> {
        let head = Header::read(&first)?;
        first.truncate(head.len);
        Ok(Locked { from, size, head, first })
    }

    /// True if it asks for a password, false if it asks for a key.
    pub fn needs_password(&self) -> bool {
        self.head.has_password()
    }

    /// True if a future quantum computer could not open it from what is written in it.
    pub fn post_quantum(&self) -> bool {
        self.head.post_quantum()
    }

    /// A name for this exact locked file, taken from its start. It lets an app find what it saved about the file.
    pub fn fingerprint(&self) -> String {
        let hash = ring::digest::digest(&ring::digest::SHA256, &self.first);
        hash.as_ref()[..16].iter().map(|b| format!("{b:02x}")).collect()
    }

    /// The key of the contents, and where they start.
    pub(crate) fn key(&self, openers: &Openers) -> Result<(Key, u64), Error> {
        let file_key = self.head.open(&openers.0)?;
        let mut nonce = [0; NONCE];
        self.from.read_exact_at(&mut nonce, self.head.len as u64).map_err(|_| Error::Header)?;
        Ok((Key::new(&file_key, &nonce), (self.head.len + NONCE) as u64))
    }

    pub(crate) fn plain_len(&self, begin: u64) -> Result<u64, Error> {
        self.size.checked_sub(begin).and_then(plain_len).ok_or(Error::Tampered)
    }

    /// Opens it in memory. Nothing is written to the disk.
    pub fn look(self, openers: &Openers) -> Result<Inside, Error> {
        let (key, begin) = self.key(openers)?;
        let plain = self.plain_len(begin)?;
        let mut inside = Inside { from: self.from, key, begin, plain, at: 0, ready: None, piece: Zeroizing::default() };
        // The last piece carries a mark. Reading it first proves that nothing was cut off.
        inside.load(pieces(plain) - 1)?;
        Ok(inside)
    }
}

/// Locks a short text in memory. The result is an ordinary age file.
pub fn lock_text(text: &str, whom: &For) -> Result<Vec<u8>, Error> {
    let (mut out, key) = start(whom)?;
    let count = pieces(text.len() as u64);
    for index in 0..count {
        let begin = index as usize * PIECE;
        let part = &text.as_bytes()[begin..text.len().min(begin + PIECE)];
        let at = out.len();
        out.extend_from_slice(part);
        out.extend_from_slice(&[0; TAG]);
        key.seal(index, index + 1 == count, &mut out[at..], part.len());
    }
    Ok(out)
}

/// A link that carries a whole locked note after `#`, a part that browsers never send to the site. `None` if it would be too long.
pub fn note_link(locked: &[u8]) -> Option<String> {
    let link = format!("{SITE}{NOTE}{}", LINK.encode(locked));
    (link.len() <= LONGEST_LINK).then_some(link)
}

/// Finds a note link or an age file written as text, even in the middle of a message. `None` if there is none.
pub fn find_locked(text: &str) -> Option<Vec<u8>> {
    if let Some((_, rest)) = text.split_once(NOTE) {
        let end = rest.find(|c: char| !c.is_ascii_alphanumeric() && c != '-' && c != '_').unwrap_or(rest.len());
        return LINK.decode(&rest[..end]).ok();
    }
    let (_, rest) = text.split_once("-----BEGIN AGE ENCRYPTED FILE-----")?;
    let (body, _) = rest.split_once("-----END AGE ENCRYPTED FILE-----")?;
    // A mail program may have moved the line breaks.
    let body: String = body.chars().filter(|c| !c.is_whitespace()).collect();
    base64::engine::general_purpose::STANDARD.decode(body).ok()
}

/// The contents of something locked. Pieces are opened one by one, when they are needed, and only in memory.
pub struct Inside {
    from: Source,
    key: Key,
    begin: u64,
    plain: u64,
    at: u64,
    ready: Option<u64>,
    piece: Zeroizing<Vec<u8>>,
}

impl Inside {
    fn load(&mut self, index: u64) -> Result<(), Error> {
        if self.ready == Some(index) {
            return Ok(());
        }
        self.ready = None;
        let start = index * PIECE as u64;
        let len = (self.plain - start).min(PIECE as u64) as usize;
        self.piece.resize(PIECE + TAG, 0);
        self.from.read_exact_at(&mut self.piece[..len + TAG], self.begin + index * (PIECE + TAG) as u64)?;
        self.key.open(index, index + 1 == pieces(self.plain), &mut self.piece[..len + TAG])?;
        self.ready = Some(index);
        Ok(())
    }
}
impl Read for Inside {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        if self.at >= self.plain {
            return Ok(0);
        }
        self.load(self.at / PIECE as u64).map_err(io::Error::other)?;
        let offset = (self.at % PIECE as u64) as usize;
        let n = out.len().min(PIECE - offset).min((self.plain - self.at) as usize);
        out[..n].copy_from_slice(&self.piece[offset..offset + n]);
        self.at += n as u64;
        Ok(n)
    }
}
impl Seek for Inside {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let at = match to {
            SeekFrom::Start(n) => Some(n),
            SeekFrom::End(n) => self.plain.checked_add_signed(n),
            SeekFrom::Current(n) => self.at.checked_add_signed(n),
        };
        self.at = at.ok_or(io::ErrorKind::InvalidInput)?;
        Ok(self.at)
    }
}

/// What can be shown on a screen.
pub enum Look {
    Text(Zeroizing<String>),
    /// The kind of picture, and its bytes.
    Picture(&'static str, Zeroizing<Vec<u8>>),
    Folder(Box<Folder>),
    /// Too large, or a kind of file that needs its own program.
    Other,
}

/// True if a file with this name can probably be shown, so that nobody types a password for nothing.
pub fn can_show(name: &str) -> bool {
    const KINDS: &str = " zip png jpg jpeg gif webp txt text md markdown csv tsv log json xml yaml yml toml ini conf cfg env html css js ts py rs go java c h cpp sh sql key pem pub crt asc age ";
    match name.rsplit_once('.') {
        Some((start, end)) if !start.is_empty() => KINDS.contains(&format!(" {} ", end.to_lowercase())),
        _ => true,
    }
}

impl Inside {
    pub fn show(mut self, name: &str) -> Result<Look, Error> {
        if name.to_lowercase().ends_with(".zip") {
            return match zip::ZipArchive::new(self) {
                Ok(zip) => Ok(Look::Folder(Box::new(Folder::new(zip)?))),
                Err(_) => Ok(Look::Other),
            };
        }
        let size = self.plain;
        see(&mut self, size)
    }

    /// Everything, for a program that reads it from us.
    pub fn copy_to(mut self, out: &mut dyn io::Write) -> Result<(), Error> {
        io::copy(&mut self, out).map(drop).map_err(honest)
    }
}

/// The contents decide what a file is, not its name.
fn see(from: &mut dyn Read, size: u64) -> Result<Look, Error> {
    let mut bytes = Zeroizing::new(Vec::with_capacity(size.min(LONGEST_TEXT) as usize + 1));
    from.take(12).read_to_end(&mut bytes).map_err(honest)?;
    let kind = match &bytes[..] {
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xff, 0xd8, 0xff, ..] => Some("image/jpeg"),
        [b'G', b'I', b'F', b'8', ..] => Some("image/gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P'] => Some("image/webp"),
        _ => None,
    };
    let most = if kind.is_some() { LARGEST_PICTURE } else { LONGEST_TEXT };
    // The size comes from the file, which may lie, so the reading has its own limit.
    if size > most {
        return Ok(Look::Other);
    }
    // Room for everything at once: a buffer that grows would leave copies behind.
    let have = bytes.len();
    bytes.reserve_exact((size as usize + 1).saturating_sub(have));
    from.take(most).read_to_end(&mut bytes).map_err(honest)?;
    if let Some(kind) = kind {
        return Ok(Look::Picture(kind, bytes));
    }
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&bytes);
    match std::str::from_utf8(bytes) {
        Ok(text) if !text.contains('\0') => Ok(Look::Text(Zeroizing::new(text.to_string()))),
        _ => Ok(Look::Other),
    }
}

/// Gives back the error of the lock that a reader wrapped.
fn honest(error: io::Error) -> Error {
    match error.downcast::<Error>() {
        Ok(error) => error,
        Err(error) => Error::Io(error),
    }
}

pub struct Item {
    pub name: String,
    pub bytes: u64,
    /// Its place in the zip.
    index: usize,
}

/// A locked folder. Its list and each of its files can be read without opening the rest.
pub struct Folder {
    zip: zip::ZipArchive<Inside>,
    pub items: Vec<Item>,
}

impl Folder {
    fn new(zip: zip::ZipArchive<Inside>) -> Result<Folder, Error> {
        let mut items = Vec::new();
        for index in 0..zip.len() {
            // From the list at the end of the zip, so that no other part has to be opened.
            let file = zip.by_index_data(index).map_err(|_| Error::Tampered)?;
            if file.is_file() {
                items.push(Item { name: file.name().map_err(|_| Error::Tampered)?.into_owned(), bytes: file.size(), index });
            }
        }
        items.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(Folder { zip, items })
    }

    fn file(&mut self, n: usize) -> Result<zip::read::ZipFile<'_, Inside>, Error> {
        let index = self.items.get(n).ok_or(Error::Nothing)?.index;
        self.zip.by_index(index).map_err(|error| honest(error.into()))
    }

    pub fn show(&mut self, n: usize) -> Result<Look, Error> {
        let mut file = self.file(n)?;
        let size = file.size();
        see(&mut file, size)
    }

    pub fn copy_to(&mut self, n: usize, out: &mut dyn io::Write) -> Result<(), Error> {
        io::copy(&mut self.file(n)?, out).map(drop).map_err(honest)
    }

    /// Writes one file of the folder to the disk, and leaves the others locked.
    pub fn save(&mut self, n: usize, target: &Path, progress: &Progress) -> Result<(), Error> {
        let target = free(target.to_path_buf())?;
        let mut file = self.file(n)?;
        progress.total.store(file.size(), Relaxed);
        let draft = Draft::beside(&target)?;
        let mut buffer = Zeroizing::new(vec![0; PIECE]);
        loop {
            let count = file.read(&mut buffer).map_err(honest)?;
            if count == 0 {
                break;
            }
            if progress.stop.load(Relaxed) {
                return Err(Error::Stopped);
            }
            io::Write::write_all(&mut &draft.file, &buffer[..count])?;
            progress.done.fetch_add(count as u64, Relaxed);
        }
        draft.keep(&target)
    }
}
