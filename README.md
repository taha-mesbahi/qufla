<p align="center">
  <a href="https://taha-mesbahi.github.io/qufla/"><img src="assets/hero.svg" width="100%" alt="Qufla. Lock files for anyone."></a>
</p>

<p align="center">
  <a href="https://taha-mesbahi.github.io/qufla/"><img src="assets/button-website.svg" height="52" alt="Open the website"></a> &nbsp;
  <a href="#install"><img src="assets/button-download.svg" height="52" alt="Download the app"></a>
</p>

<p align="center">
  Download for <b><a href="https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-mac.dmg">Mac</a></b>,
  <b><a href="https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-windows.exe">Windows</a></b>,
  <b><a href="https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-linux.AppImage">Linux</a></b> or
  <b><a href="https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-linux.deb">Debian and Ubuntu</a></b>
</p>

<p align="center">
  Lock files and write secret notes in your browser, with nothing to install: <b><a href="https://taha-mesbahi.github.io/qufla/">taha-mesbahi.github.io/qufla</a></b>
</p>

<p align="center">
  The website speaks
  <a href="https://taha-mesbahi.github.io/qufla/">English</a>,
  <a href="https://taha-mesbahi.github.io/qufla/fr/">français</a>,
  <a href="https://taha-mesbahi.github.io/qufla/ar/">العربية</a>,
  <a href="https://taha-mesbahi.github.io/qufla/es/">español</a>,
  <a href="https://taha-mesbahi.github.io/qufla/pt/">português</a>,
  <a href="https://taha-mesbahi.github.io/qufla/de/">Deutsch</a>,
  <a href="https://taha-mesbahi.github.io/qufla/zh/">中文</a> and
  <a href="https://taha-mesbahi.github.io/qufla/ja/">日本語</a>
</p>

**Qufla puts a password on your files and folders before you send them.** It is free, for Mac, Windows and Linux.

Email, chat apps and shared drives keep copies of what you send. If someone gets into one of them, they can read those copies. A file locked with Qufla stays closed, even there.

## How it works

1. **Drop a file or a folder on Qufla.** It makes a password out of plain words, or you choose your own.
2. **Send the locked file any way you like:** by email, by chat, on a USB stick.
3. **Give the password another way,** for example by phone. The other person drops the file on [the website](https://taha-mesbahi.github.io/qufla/), types the password, and it opens. They install nothing, and it works on a phone too.

<p align="center"><img src="assets/demo.gif" width="800" alt="A folder is dropped on Qufla. The app makes a password, asks for a hint, and the eight pieces of a star close one by one while the folder is locked."></p>

## What do you want to do?

| I want to… | With Qufla |
|---|---|
| **Send a file** | Lock it with a password, as above. |
| **Send a code or a password** | Choose *Write a secret note*. Your text is locked inside a link. The other person opens the link, types the password and reads. No server keeps it. |
| **Encrypt an email** | Use [Qufla for email](mail/README.md) inside Gmail, Outlook or Yahoo Mail. It is not in the browser shops yet, so you add it by hand. |
| **Receive a file safely** | Send your *lock link*. It works like an open padlock: anyone can close it on a file, and only you can open it. |
| **Keep a file for myself** | Choose *Only me*. There is no password to remember: your computer keeps the key. Save a backup of it under *My key*. |
| **Read a file without leaving a copy** | Choose *Look inside without saving*. The text, the picture or the list of files shows on screen, and nothing is written to your disk. |
| **Ask for Touch ID too, on a Mac** | Turn on *Also require Touch ID*. The file then opens only on this Mac, with your password and Touch ID. If the Mac breaks, ten recovery words replace it: write them down. |
| **Use it in a company** | Read [the guide for companies](docs/COMPANIES.md): a company key, rules for the team, and what Qufla brings to ISO 27001, SOC 2, NIS 2 and GDPR. |

<p align="center"><img src="assets/screens.png" width="100%" alt="Four screens of Qufla: the drop zone, a locked file with its hint, a secret note that has become a link, and the list of files inside a locked folder."></p>

<p align="center"><em>The real app, filmed and captured on Linux. The Mac version adds Touch ID.</em></p>

## Install

| Your computer | Download |
|---|---|
| Mac, Apple or Intel, macOS 14 or later | [Qufla-mac.dmg](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-mac.dmg) |
| Windows 10 or 11, 64-bit | [Qufla-windows.exe](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-windows.exe) |
| Debian or Ubuntu | [Qufla-linux.deb](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-linux.deb) |
| Another Linux | [Qufla-linux.AppImage](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-linux.AppImage), then `chmod +x Qufla-linux.AppImage` |

**Your computer will show a warning the first time.** Apple and Microsoft charge developers to be recognized, and I have not paid.

- **On a Mac,** open *System Settings*, then *Privacy & Security*, and choose *Open Anyway*.
- **On Windows,** choose *More info*, then *Run anyway*.

To check that your download was built by GitHub from this code: `gh attestation verify Qufla-mac.dmg --repo taha-mesbahi/qufla`. You can also build the Mac app yourself with `bash build-mac.sh`.

## Is it safe?

- **Qufla never sends your files anywhere.** The app has no account, no tracking and no internet connection. The website locks and opens files inside your browser, and uploads nothing.
- **Only the password or the key opens a file.** There is no spare key: I cannot open it for you either.
- **The method is public and well known.** Locked files use [age](https://age-encryption.org), an open format that other programs can open too. If Qufla disappears tomorrow, you can still open your files.
- **It is ready for quantum computers.** Someone who copies your locked files today should not be able to open them later with one.

**No outside expert has reviewed Qufla yet.** The Mac protection is tested automatically on a Mac at GitHub, but nobody has tried it with a real finger yet. Read [SECURITY.md](SECURITY.md) before you trust Qufla with something that could hurt you, and [tell me](https://github.com/taha-mesbahi/qufla/security/advisories/new) if you find a problem.

## What it does not do

- **It cannot recover a lost password or a lost key.** Save a backup of your key under *My key*.
- It does not delete the original file.
- It does not hide the name or the size of a file. Rename it first if the name says too much.
- It cannot protect a computer that is already infected.
- *Look inside without saving* shows texts, pictures (PNG, JPEG, GIF, WebP) and lists of files. A PDF or a film has to be opened.
- A secret note holds about 2,500 characters. Save a longer one as a file.
- A folder becomes one zip file, without compression.
- Touch ID needs macOS 14 and a Mac with a Secure Enclave, the chip that keeps secrets. Windows and Linux have nothing like it in Qufla yet.

---

The rest is for people who like details.

## Speed

Qufla cuts a file into pieces and works on all of them at once, on every core of your processor. Locking 1 GB took 0.56 s with a lock and 1.40 s with a password.

<p align="center"><img src="assets/speed.svg" width="100%" alt="Time to lock 1 GB. With someone's lock: Qufla 0.56 s, age 1.09 s, rage 1.76 s. With a password: Qufla 1.40 s, GnuPG 2.63 s, 7-Zip 2.54 s."></p>

Best of five runs on two cores of an Intel Xeon at 2.3 GHz, in memory, so that no disk slows anyone down. Every result was compared with the original. On your computer the disk is often the limit.

<details>
<summary><b>All the measurements, and where another program wins</b></summary>
<br>

| 1 GiB, from file to file | Lock | Open | Memory |
|---|--:|--:|--:|
| **Qufla, with a lock** | **0.56 s** | **0.56 s** | 7 MB |
| age 1.4, with a lock | 1.09 s | 1.09 s | 5 MB |
| rage 0.13, with a lock | 1.76 s | 2.03 s | 5 MB |
| **Qufla, with a password** | **1.40 s** | **1.32 s** | 268 MB |
| GnuPG, with a password | 2.63 s | 1.44 s | 5 MB |
| 7-Zip, with a password | 2.54 s | 1.35 s | 8 MB |

With a password, more than half a second and 256 MB are spent on purpose: that is what makes each guess expensive for a thief. That is also why opening takes about as long as with the others.

Folders are read and locked at the same time:

| A whole folder, locked | 128 photos, 512 MiB | 10,000 small files |
|---|--:|--:|
| **Qufla, with a lock** | **0.38 s** | **0.16 s** |
| tar and age, with a lock | 0.51 s | 0.20 s |
| **Qufla, with a password** | **0.90 s** | **0.67 s** |
| tar and GnuPG, with a password | 1.11 s | 0.50 s |
| 7-Zip, with a password | 1.06 s | 1.27 s |

GnuPG wins on small amounts with a password, because its check of the password is lighter, for you and for a thief.

An 8 GB file uses no more memory than a small one. After 2,000 files locked, opened, damaged and stopped, the memory in use is the same to the byte. `python3 bench/bench.py /dev/shm` runs the comparison on your machine.

</details>

## Security

There is no homemade encryption here.

- **Contents:** ChaCha20-Poly1305. One changed bit anywhere, and the file is refused before you get to see it.
- **Passwords:** scrypt. Easy ones are refused by looking for the patterns people really use, not by counting characters.
- **Locks:** X25519 and ML-KEM-768 together, against quantum computers.
- **Your key and your hints:** in the safe of your system (Keychain, Credential Manager or Secret Service), never in the file. On a Mac, the Secure Enclave seals your key and Touch ID releases it. On macOS 26 or later, that seal resists quantum computers too.
- **After a power cut:** what an interrupted job left on the disk is deleted at the next start.
- **Copied passwords:** kept out of clipboard histories and erased after a minute.

<details>
<summary><b>How it is checked, and why there is no exotic algorithm</b></summary>
<br>

- The 147 cases of the [official age test suite](https://github.com/C2SP/CCTV/tree/main/age): valid files, and files with one precise thing wrong.
- 3,900 files with one bit changed: all refused, and nothing written to the disk.
- Files exchanged both ways with age and with the browser version.
- The Mac protection, on a real Secure Enclave, on each change.
- Every library compared with the public list of known vulnerabilities, on each change.

People sometimes suggest new post-quantum schemes made of fractals or chaos. Qufla uses ML-KEM, the one that NIST standardised after years of public attacks. New ideas are welcome here once they have survived the same.

</details>

[SECURITY.md](SECURITY.md) has the full story: every algorithm, what is not protected, and what happens when an algorithm gets old.

## Command line

```console
$ cargo install --git https://github.com/taha-mesbahi/qufla qufla
$ qufla lock report.pdf
report.pdf.age

Password: travel-humor-build-actress-patrol-peanut-bicycle-measure-thing-panda

$ qufla open report.pdf.age
$ qufla key                          # your lock link
$ qufla lock photos/ --to LINK       # for its owner only

$ qufla show photos.zip.age          # the list of files, nothing written to the disk
$ qufla show photos.zip.age photos/beach.jpg > beach.jpg
$ echo "The alarm code is 4271" | qufla note
https://taha-mesbahi.github.io/qufla/#note=YWdlLWVuY3J5cHRpb24…
```

Files locked with a password and Touch ID open anywhere with `age -d`: type the password, a space, then the ten recovery words.

## The name

*Qufl* (قُفل) is Arabic for lock. The star is the *khatam*, an eight-pointed shape found on walls and doors across the Arab world and beyond. Its name means seal.

## Credits

The idea of reading a locked file from memory comes from [SalvAge](https://github.com/similar-bespoke/age-macos). Built on [age](https://github.com/FiloSottile/age) by Filippo Valsorda, its Rust version [rage](https://github.com/str4d/rage) by Jack Grigg, its browser version [typage](https://github.com/FiloSottile/typage), [ring](https://github.com/briansmith/ring), [Tauri](https://tauri.app) and the [Readex Pro](https://github.com/ThomasJockin/readexpro) typeface. Not connected with any of them.

Made by [Taha Mesbahi](https://github.com/taha-mesbahi). MIT or Apache 2.0, as you prefer.
