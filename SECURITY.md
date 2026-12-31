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
- **Remembered passwords** are in the storage of the extension, in your browser profile. Without a password on the list, whoever uses your computer session can read them.
- **The mail page cannot reach that list.** The script inside the page is refused by the browser when it asks for the storage, so a flaw in the mail page does not give the passwords away. Firefox does not have this rule yet.
- **A password on that list** changes what your session gives away. The list is then locked for a post-quantum key made for this browser, and that key is locked with your password (scrypt, N = 2^18). Both are ordinary age files. The open key stays in memory only (`storage.session`), and is dropped after 15 minutes without use or when the browser closes. A program that runs as you can still wait until you open the list.
- **The key of a company.** If an administrator sets one, each message also carries its password locked for that key. The person who writes and the person who receives are both told. [The guide for companies](docs/COMPANIES.md) explains it. A rule with a mistake blocks every message, so that a missing copy is never silent.
- **No connection, and no text that becomes code:** the extension pages run with `connect-src 'none'`, `script-src 'self'` and Trusted Types. The script inside the mail page contains no network call.

## The second factor on a Mac

The password that locks the file is what you typed, a space, then ten random words (110 bits). The words are kept in the Keychain, inside two envelopes that only the Secure Enclave of this Mac can open, with the rule `userPresence`: Touch ID, or the password of your Mac.

- **Inside:** HPKE with P-256, the only classic curve that the enclave knows.
- **Outside, on macOS 26 or later:** ML-KEM-1024, made to resist quantum computers, then HKDF-SHA-384 and AES-256-GCM.

Someone would have to break both. On macOS 14 and 15, Apple does not offer the second one, so P-256 stands alone. What an earlier version sealed gets its second envelope the next time you open it. The new form is opened once, for real, before it replaces the old one.

The enclave never gives its keys out, so a copy of the Keychain is not enough on another machine.

This is not a passkey, although it works on the same principle. Apple only allows passkeys for apps that are signed with a paid account and tied to a website.

Your own key is sealed the same way.

## When an algorithm gets old

Curves of 256 bits are on their way out: NIST accepts no new use of them [after 2027](https://csrc.nist.gov/projects/crypto-transitions/timelines), and the French ANSSI has recommended [at least 384 bits](https://cyber.gouv.fr/actualites/courbes-elliptiques-et-transition-post-quantique/) since December 2026. Here is every place where Qufla or its tools use one:

| Where | What | If the curve falls |
|---|---|---|
| Locks for files, notes and emails | X25519 together with ML-KEM-768 | ML-KEM-768 still holds |
| Second factor and your own key, macOS 26 or later | P-256 inside ML-KEM-1024 | ML-KEM-1024 still holds |
| The same, macOS 14 and 15 | P-256 alone | Someone who also has a copy of your Keychain could open it. Update macOS. |
| Old `age` keys that you bring yourself | X25519 alone, to open files only | Those files were never protected against quantum computers. Lock them again. |
| Proof that a download comes from GitHub | P-256, chosen by GitHub and Sigstore | Compare `SHA256SUMS.txt` with your own build |

Passwords use no curve at all. Each file names the algorithm that locked it, and so does each secret in the Keychain, so a new one can be added without losing what the old one protects.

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

## Checking what you download

- The extension and the reading page for companies are built by GitHub Actions from the public code, then signed: `gh attestation verify qufla-mail-chrome.zip --repo taha-mesbahi/qufla`. The apps have been signed the same way since version 0.2.
- Two builds of the same code give the same extension, to the last bit. Run `npm ci && npm run build` in `mail/` and compare with [`SHA256SUMS.txt`](https://taha-mesbahi.github.io/qufla/download/SHA256SUMS.txt).
- [`qufla-mail.cdx.json`](https://taha-mesbahi.github.io/qufla/download/qufla-mail.cdx.json) lists every library inside the extension. Known flaws are searched on each change, and no library may run a script when it is installed.

## Versions

Only the latest version of the app and of the extension gets repairs. One person works on Qufla, without a service contract. The aim is to answer a report within a week, and to say publicly what a flaw allowed once it is repaired.

## State

Version 0.2.1. No outside expert has reviewed the app or the extension. The Secure Enclave part runs on each change, on a Mac with macOS 26 at GitHub and with keys that ask for nobody. Touch ID itself has not been tried by a person yet: keep a copy of anything you lock with it. The parts written here, and worth reading first, are `src/header.rs`, `src/payload.rs`, `src/locked.rs`, `src/files.rs`, `app/src/enclave.rs` and `app/swift/enclave.swift`.
