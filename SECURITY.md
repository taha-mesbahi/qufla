# Security

## Report a problem

Please use [a private report](https://github.com/taha-mesbahi/qufla/security/advisories/new) and not a public issue. Say what an attacker gains and how to see it happen.

## What Qufla protects

Someone who has a locked file, all of its copies, and as much time as they want, but neither the password nor the key.

- **They cannot read it.** The contents are sealed with ChaCha20-Poly1305 under a random key made for this file only. That key is wrapped by the password (scrypt, N = 2^18, r = 8) or by a lock (ML-KEM-768 with X25519).
- **They cannot change it unnoticed.** Pieces of 64 KiB are numbered and the last one is marked, so changing, moving, removing or adding one is noticed.
- **Opening is all or nothing.** The result is written under a hidden temporary name, readable by you only, and takes its real name once every piece has been checked. If anything is wrong, it is deleted. An existing file is never replaced.

## Looking inside, and notes

- **Look inside** opens the pieces of a file one by one, in memory. The last piece is checked first, so a file that was cut short is refused before anything is shown, and each piece is checked before it is used. Nothing is written to the disk by Qufla. The window closes what it shows after one idle minute.
- **A note link** is a complete age file, written as base64url after `#note=`. Browsers do not send what follows `#` to a server. The link is as safe as its password: anyone who gets the link can try passwords on it for as long as they like, so Qufla refuses easy ones and the website always makes a strong one. A link cannot be taken back once it is sent.
- **Screenshots.** While a note or a locked file is on the screen, Qufla asks the system to leave its window out of screenshots and shared screens. Windows does. Recent versions of macOS mostly ignore it, and Linux has no such rule, so the app only says so on Windows.

## The email extension

- **The window where you write** is a page of the extension, shown in a closed shadow root over the mail page. The mail page cannot read it, and does not even see the frame. It only receives the locked result.
- **What the mail page could still do:** a mail service that turned against its users could draw a copy of the window and hope that you type there. No extension can prevent that. The window from the button of the toolbar, on other websites, is a separate browser window.
- **The text you typed in the mail itself** was already saved by your mail service. Qufla offers to move it into the lock, and says so.
- **Passwords** have six random words out of 2,048, 66 bits, behind scrypt with N = 2^18. The website and the app make ten.
- **Remembered passwords** are in the storage of the extension, in your browser profile, without extra encryption. Whoever uses your computer session can read them.
- **No connection:** the extension pages run with `connect-src 'none'`, and the script inside the mail page contains no network call.

## The second factor on a Mac

The password that locks the file is what you typed, a space, then ten random words (110 bits). The words are sealed with HPKE to a P-256 key made inside the Secure Enclave, with the rule `userPresence`: Touch ID, or the password of your Mac. The sealed words are kept in the Keychain. The enclave never gives its key out, so a copy of the Keychain is not enough on another machine.

This is not a passkey, although it works on the same principle. Apple only allows passkeys for apps that are signed with a paid account and tied to a website.

Your own key is sealed the same way.

## What Qufla does not protect

- **A computer controlled by someone else.** A program that runs as you can wait until you open the file.
- **Names, sizes and dates** of locked files. The header also shows whether a password or a lock was used, and how many locks.
- **Who locked the file.** A lock says who can open, not who closed. Anyone who has your lock can send you a file.
- **A lock that was swapped on the way.** That is what the six check words are for (66 bits). Compare them by voice.
- **The website.** It locks and opens files, and makes and receives passwords, inside your browser. Nothing is uploaded, and its rules forbid it to contact another site. But your browser runs what GitHub serves: if GitHub or this account were taken over, the page could be changed. The app does not have this weakness, so prefer it for what matters most.
- **The swap file of your system.** What is in memory, even when you only look inside, may be moved to the disk by the system itself. FileVault, BitLocker or LUKS protect that.
- **Traces in memory.** Keys and passwords are erased from memory where the libraries allow it. The interface is a web view and `ring` does not erase its keys, so some copies may stay until the app closes. Memory dumps after a crash are turned off.
- **Deleted temporary files.** On failure, or when you close Qufla during a job, what was already decrypted is deleted, not overwritten. On an SSD, overwriting would prove nothing. Encrypt your disk.
- **A job that is cut short by force.** If the power goes out or the system kills Qufla, the hidden file `.qufla-….part` stays next to the original. When it was opening a file, that part can be read. Qufla deletes it the next time it starts. To find it, it keeps the address of its unfinished files, and nothing else, in its own folder during each job.

## State

Version 0.2. No outside expert has reviewed it. The Secure Enclave part compiles but has not been tried on a real Mac yet: keep a copy of anything you lock with it. The parts written here, and worth reading first, are `src/header.rs`, `src/payload.rs`, `src/locked.rs`, `src/files.rs`, `app/src/enclave.rs` and `app/swift/enclave.swift`.
