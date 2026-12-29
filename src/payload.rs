//! The contents of an age file: 64 KiB pieces, each sealed with ChaCha20-Poly1305 and numbered,
//! with a mark on the last one. The numbering is what lets every processor core work on its own part.

use std::fs::File;
use std::io;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::Mutex;
use std::thread;

use age_core::format::FileKey;
use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, CHACHA20_POLY1305};
use zeroize::Zeroize;

use crate::{header::derive, Error, Progress};

pub const PIECE: usize = 64 * 1024;
pub const TAG: usize = 16;
pub const NONCE: usize = 16;
/// Pieces handled by one core at a time: 1 MiB keeps the cost of disk calls low and the data in the cache.
const BATCH: u64 = 16;

pub struct Key(LessSafeKey);

impl Key {
    pub fn new(file_key: &FileKey, nonce: &[u8; NONCE]) -> Key {
        let mut key = derive(file_key, nonce, b"payload");
        let sealed = LessSafeKey::new(UnboundKey::new(&CHACHA20_POLY1305, &key).expect("32-byte key"));
        key.zeroize();
        Key(sealed)
    }

    /// Unique for each piece: an 11-byte counter, then 1 on the last piece.
    fn nonce(index: u64, last: bool) -> Nonce {
        let mut nonce = [0; 12];
        nonce[3..11].copy_from_slice(&index.to_be_bytes());
        nonce[11] = last as u8;
        Nonce::assume_unique_for_key(nonce)
    }

    /// Seals `piece[..len]` in place and writes the tag after it.
    pub fn seal(&self, index: u64, last: bool, piece: &mut [u8], len: usize) {
        let tag = self.0.seal_in_place_separate_tag(Self::nonce(index, last), Aad::empty(), &mut piece[..len]).expect("a piece is far below the size limit");
        piece[len..len + TAG].copy_from_slice(tag.as_ref());
    }

    pub fn open<'a>(&self, index: u64, last: bool, piece: &'a mut [u8]) -> Result<&'a mut [u8], Error> {
        self.0.open_in_place(Self::nonce(index, last), Aad::empty(), piece).map_err(|_| Error::Tampered)
    }
}

pub trait ReadAt: Sync {
    fn read_exact_at(&self, out: &mut [u8], at: u64) -> io::Result<()>;
}
impl ReadAt for File {
    #[cfg(unix)]
    fn read_exact_at(&self, out: &mut [u8], at: u64) -> io::Result<()> {
        std::os::unix::fs::FileExt::read_exact_at(self, out, at)
    }
    #[cfg(windows)]
    fn read_exact_at(&self, mut out: &mut [u8], mut at: u64) -> io::Result<()> {
        while !out.is_empty() {
            match std::os::windows::fs::FileExt::seek_read(self, out, at)? {
                0 => return Err(io::ErrorKind::UnexpectedEof.into()),
                n => (out, at) = (&mut out[n..], at + n as u64),
            }
        }
        Ok(())
    }
}
impl ReadAt for [u8] {
    fn read_exact_at(&self, out: &mut [u8], at: u64) -> io::Result<()> {
        let part = usize::try_from(at).ok().and_then(|at| self.get(at..at.checked_add(out.len())?));
        out.copy_from_slice(part.ok_or(io::ErrorKind::UnexpectedEof)?);
        Ok(())
    }
}

pub fn write_all_at(file: &File, data: &[u8], at: u64) -> io::Result<()> {
    #[cfg(unix)]
    return std::os::unix::fs::FileExt::write_all_at(file, data, at);
    #[cfg(windows)]
    {
        let (mut data, mut at) = (data, at);
        while !data.is_empty() {
            let n = std::os::windows::fs::FileExt::seek_write(file, data, at)?;
            (data, at) = (&data[n..], at + n as u64);
        }
        Ok(())
    }
}

/// How many pieces hold `plain` bytes. An empty file still has one, so that cutting everything off is noticed.
pub fn pieces(plain: u64) -> u64 {
    plain.div_ceil(PIECE as u64).max(1)
}

pub fn sealed_len(plain: u64) -> u64 {
    plain + pieces(plain) * TAG as u64
}

/// The reverse of `sealed_len`, or `None` for a length that sealing can never produce.
pub fn plain_len(sealed: u64) -> Option<u64> {
    let count = sealed.div_ceil((PIECE + TAG) as u64);
    let plain = sealed.checked_sub(count * TAG as u64)?;
    (count > 0 && pieces(plain) == count).then_some(plain)
}

/// Runs `work` on batches of pieces, on every core, until all are done or one fails.
fn on_every_core(count: u64, progress: &Progress, work: impl Fn(u64, u64, &mut Vec<u8>) -> Result<u64, Error> + Sync) -> Result<(), Error> {
    let next = AtomicU64::new(0);
    let stop = AtomicBool::new(false);
    let failure = Mutex::new(None);
    let batches = count.div_ceil(BATCH);
    let cores = thread::available_parallelism().map_or(1, |n| n.get() as u64).min(batches);
    let run = || {
        let mut buffer = Vec::new();
        while !stop.load(Relaxed) {
            let first = next.fetch_add(1, Relaxed) * BATCH;
            if first >= count {
                break;
            }
            if progress.stop.load(Relaxed) {
                failure.lock().unwrap().get_or_insert(Error::Stopped);
                break;
            }
            match work(first, (first + BATCH).min(count), &mut buffer) {
                Ok(bytes) => drop(progress.done.fetch_add(bytes, Relaxed)),
                Err(error) => {
                    stop.store(true, Relaxed);
                    failure.lock().unwrap().get_or_insert(error);
                }
            }
        }
        buffer.zeroize();
    };
    thread::scope(|scope| {
        for _ in 1..cores {
            scope.spawn(run);
        }
        run();
    });
    match failure.into_inner().unwrap() {
        Some(error) => Err(error),
        None => Ok(()),
    }
}

pub fn seal_all(key: &Key, from: &dyn ReadAt, plain: u64, to: &File, start: u64, progress: &Progress) -> Result<(), Error> {
    let count = pieces(plain);
    on_every_core(count, progress, |first, end, buffer| {
        buffer.resize(BATCH as usize * (PIECE + TAG), 0);
        let mut filled = 0;
        for index in first..end {
            let at = index * PIECE as u64;
            let len = (plain - at).min(PIECE as u64) as usize;
            let piece = &mut buffer[filled..filled + len + TAG];
            from.read_exact_at(&mut piece[..len], at)?;
            key.seal(index, index + 1 == count, piece, len);
            filled += len + TAG;
        }
        write_all_at(to, &buffer[..filled], start + first * (PIECE + TAG) as u64)?;
        Ok(filled as u64 - (end - first) * TAG as u64)
    })
}

pub fn open_all(key: &Key, from: &dyn ReadAt, start: u64, sealed: u64, to: &File, progress: &Progress) -> Result<(), Error> {
    let plain = plain_len(sealed).ok_or(Error::Tampered)?;
    let count = pieces(plain);
    on_every_core(count, progress, |first, end, buffer| {
        let size = (PIECE + TAG) as u64;
        let len = (sealed.min(end * size) - first * size) as usize;
        buffer.resize(BATCH as usize * size as usize, 0);
        from.read_exact_at(&mut buffer[..len], start + first * size)?;
        let mut filled = 0;
        for index in first..end {
            let at = (index - first) as usize * size as usize;
            let stop = len.min(at + size as usize);
            let got = key.open(index, index + 1 == count, &mut buffer[at..stop])?.len();
            // Close the gap that the removed tags leave, so that one disk call writes the whole batch.
            buffer.copy_within(at..at + got, filled);
            filled += got;
        }
        write_all_at(to, &buffer[..filled], first * PIECE as u64)?;
        Ok(filled as u64)
    })
}
