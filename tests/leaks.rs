//! Counts every byte the program asks for and gives back. After thousands of files, the balance must not move.
//! This file holds one test only, so that nothing else uses memory at the same time.

use std::alloc::{GlobalAlloc, Layout, System};
use std::fs;
use std::sync::atomic::{AtomicIsize, AtomicU64, Ordering::SeqCst};

use qufla::{lock, open, ExposeSecret, For, Key, Openers, Progress};

struct Counter;
static IN_USE: AtomicIsize = AtomicIsize::new(0);
static ASKED: AtomicU64 = AtomicU64::new(0);

unsafe impl GlobalAlloc for Counter {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        IN_USE.fetch_add(layout.size() as isize, SeqCst);
        ASKED.fetch_add(1, SeqCst);
        unsafe { System.alloc(layout) }
    }
    unsafe fn dealloc(&self, at: *mut u8, layout: Layout) {
        IN_USE.fetch_sub(layout.size() as isize, SeqCst);
        unsafe { System.dealloc(at, layout) }
    }
}
#[global_allocator]
static COUNTER: Counter = Counter;

/// A thread gives its last bytes back a moment after its work is done, so this waits until the count stays still.
fn settled() -> isize {
    let mut lowest = isize::MAX;
    for _ in 0..50 {
        std::thread::sleep(std::time::Duration::from_millis(10));
        lowest = lowest.min(IN_USE.load(SeqCst));
    }
    lowest
}

#[test]
fn memory_does_not_grow() {
    let dir = std::env::temp_dir().join(format!("qufla-leaks-{}", std::process::id()));
    fs::create_dir_all(dir.join("folder")).unwrap();
    let file = dir.join("a.bin");
    fs::write(dir.join("folder/b.bin"), vec![1; 100_000]).unwrap();
    let key = Key::new();

    let cycle = |stop: bool| {
        fs::write(&file, vec![7; 300_000]).unwrap();
        let whom = For::Locks(vec![key.lock()]);
        let openers = Openers::keys(key.secret().expose_secret()).unwrap();
        let locked = lock(std::slice::from_ref(&file), &whom, &Progress::default()).unwrap();
        fs::remove_file(&file).unwrap();
        open(&locked, &openers, &Progress::default()).unwrap();
        // The failures too: a stranger's file, a damaged file, a stopped job.
        fs::remove_file(&file).unwrap();
        assert!(open(&locked, &Openers::keys(Key::new().secret().expose_secret()).unwrap(), &Progress::default()).is_err());
        let mut bytes = fs::read(&locked).unwrap();
        *bytes.last_mut().unwrap() ^= 1;
        fs::write(&locked, bytes).unwrap();
        assert!(open(&locked, &openers, &Progress::default()).is_err());
        fs::remove_file(&locked).unwrap();
        let progress = Progress::default();
        progress.stop.store(stop, SeqCst);
        if let Ok(zip) = lock(&[dir.join("folder")], &whom, &progress) {
            fs::remove_file(zip).unwrap();
        }
    };
    let password = || {
        fs::write(&file, b"small").unwrap();
        let locked = lock(std::slice::from_ref(&file), &For::Password("a password".to_string().into()), &Progress::default()).unwrap();
        fs::remove_file(&file).unwrap();
        open(&locked, &Openers::password("a password".to_string().into()), &Progress::default()).unwrap();
        fs::remove_file(&locked).unwrap();
    };

    let rounds = 2000;
    (0..20).for_each(|n| cycle(n % 2 == 0));
    password();
    let (before, asked) = (settled(), ASKED.load(SeqCst));
    (0..rounds).for_each(|n| cycle(n % 2 == 0));
    (0..3).for_each(|_| password());
    let (after, asked) = (settled(), ASKED.load(SeqCst) - asked);
    fs::remove_dir_all(&dir).unwrap();
    println!("{rounds} rounds, {asked} allocations, memory in use: {before} bytes before, {after} bytes after");
    // A few hundred bytes may move with the name of a thread or a buffer of the test itself, never with the number of rounds.
    assert!((after - before).abs() < 1024, "{} bytes were not given back", after - before);
}
