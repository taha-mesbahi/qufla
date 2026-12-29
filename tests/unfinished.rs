//! What a power cut leaves behind is deleted at the next start, and nothing else. This file holds one test only, because the notes
//! are kept in one place for the whole program.

use std::fs;

use qufla::{clean_up, lock, open, ExposeSecret, For, Key, Openers, Progress};

#[test]
fn an_unfinished_file_is_deleted_at_the_next_start() {
    let dir = std::env::temp_dir().join(format!("qufla-unfinished-{}", std::process::id()));
    let (work, notes) = (dir.join("work"), dir.join("notes"));
    fs::create_dir_all(&work).unwrap();
    fs::create_dir_all(&notes).unwrap();
    let names = |folder| {
        let mut names: Vec<_> = fs::read_dir(folder).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        names.sort();
        names
    };
    // As if the power had gone out during three jobs, one of which another window is still doing.
    let left = |id: &str| {
        let path = work.join(format!(".qufla-{id}.part"));
        fs::write(&path, "half of a secret").unwrap();
        fs::write(notes.join(format!("qufla-{id}")), path.to_str().unwrap()).unwrap();
        path
    };
    left("0123456789abcdef");
    left("0123456789abcdee");
    let alive = fs::OpenOptions::new().write(true).open(left("0123456789abcded")).unwrap();
    alive.try_lock().unwrap();
    // A note that names something else is never followed.
    fs::write(work.join("holidays.jpg"), "a photo").unwrap();
    fs::write(notes.join("qufla-bad"), work.join("holidays.jpg").to_str().unwrap()).unwrap();

    assert_eq!(clean_up(&notes).unwrap(), 2);
    assert_eq!(names(&work), [".qufla-0123456789abcded.part", "holidays.jpg"]);
    assert_eq!(names(&notes), ["qufla-0123456789abcded"]);
    drop(alive);
    assert_eq!(clean_up(&notes).unwrap(), 1);

    // An ordinary job leaves no note, whether it ends well or not.
    let (file, key) = (work.join("holidays.jpg"), Key::new());
    let openers = Openers::keys(key.secret().expose_secret()).unwrap();
    let locked = lock(std::slice::from_ref(&file), &For::Locks(vec![key.lock()]), &Progress::default()).unwrap();
    let stopped = Progress::default();
    stopped.stop.store(true, std::sync::atomic::Ordering::Relaxed);
    fs::remove_file(&file).unwrap();
    assert!(open(&locked, &openers, &stopped).is_err());
    open(&locked, &openers, &Progress::default()).unwrap();
    assert_eq!((names(&work), names(&notes)), (vec!["holidays.jpg".to_string(), "holidays.jpg.age".to_string()], vec![]));
    fs::remove_dir_all(dir).unwrap();
}
