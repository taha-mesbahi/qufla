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
  <a href="#speed">Speed</a> &nbsp;&nbsp;
  <a href="#security">Security</a> &nbsp;&nbsp;
  <a href="#command-line">Command line</a> &nbsp;&nbsp;
  <a href="#what-it-does-not-do">Limits</a>
</p>

Email, chat apps and shared drives keep copies of everything you send. Qufla locks a file or a folder before it leaves your computer, so those copies are useless to anyone else.

Drop it, choose who can open it, send it any way you like. For a code or a password, write a secret note: it travels inside a link.

<p align="center"><img src="assets/demo.gif" width="800" alt="A folder is dropped on Qufla. The app makes a password, asks for a hint, and the eight pieces of a star close one by one while the folder is locked."></p>

## Who can open it

| | For | What they need |
|---|---|---|
| **A password** | Anyone, on any computer | The password. Qufla can make a strong one from plain words. |
| **Someone's lock** | A person who sent you their lock link | Nothing to share. Only their key opens the file. |
| **Only me** | Files you keep | Your key. |

**On a Mac, add your finger.** Turn on *Also require Touch ID* and a file needs two things: the password you know, and a secret that the Secure Enclave of your Mac gives up only after Touch ID. Neither opens the file alone. Ten recovery words, shown once, replace a lost Mac.

**Send a code or a password as a link.** Choose *Write a secret note*. Qufla locks the note inside the link itself, after the `#` sign, a part that browsers never send to a server. The other person opens the link, types the password and reads. Nothing is stored anywhere, so there is nothing to delete later.

**Encrypt an email in Gmail, Outlook or Yahoo Mail.** A [browser extension](mail/README.md) locks your message and your attachments before your mail service gets them. The other person clicks a link, types the password and reads, with nothing to install. [See how](https://taha-mesbahi.github.io/qufla/encrypt-email/).

**Use it in a company.** An administrator can keep a key that opens every locked email, put the reading page on the address of the company, and forbid saved passwords. [The guide](docs/COMPANIES.md) has the setup, the limits, and what Qufla brings to ISO 27001, SOC 2, NIS 2 and GDPR. It has no certificate of its own.

**Look inside without leaving a copy.** Read a text, see a picture or go through a locked folder. Everything comes from memory: nothing is written to your disk, and it closes after one idle minute. In a large folder, take out the one file you need and leave the others locked.

**Send to people who do not have Qufla.** They drop your file on [the website](https://taha-mesbahi.github.io/qufla/), type the password, and it opens in their browser, on a phone too. The page speaks English, French, Arabic, Spanish, Portuguese, German, Chinese and Japanese.

**Get files from them.** Send them your lock link. They open it, drop a file on the page, and their browser locks it. Nothing is uploaded: the link holds only your lock, and they send you the locked file themselves.

<p align="center"><img src="assets/screens.png" width="100%" alt="Four screens of Qufla: the drop zone, a locked file with its hint, a secret note that has become a link, and the list of files inside a locked folder."></p>

<p align="center"><sub>The real app, filmed and captured on Linux. The Mac version adds Touch ID.</sub></p>

## Speed

Qufla cuts a file into pieces and works on all of them at once, on every core of your processor. Each bar below takes the time that was really measured.

<p align="center"><img src="assets/speed.svg" width="100%" alt="Time to lock 1 GB. With someone's lock: Qufla 0.56 s, age 1.09 s, rage 1.76 s. With a password: Qufla 1.40 s, GnuPG 2.63 s, 7-Zip 2.54 s."></p>

| 1 GiB, from file to file | Lock | Open | Memory |
|---|--:|--:|--:|
| **Qufla, with a lock** | **0.56 s** | **0.56 s** | 7 MB |
| age 1.4, with a lock | 1.09 s | 1.09 s | 5 MB |
| rage 0.13, with a lock | 1.76 s | 2.03 s | 5 MB |
| **Qufla, with a password** | **1.40 s** | **1.32 s** | 268 MB |
| GnuPG, with a password | 2.63 s | 1.44 s | 5 MB |
| 7-Zip, with a password | 2.54 s | 1.35 s | 8 MB |

Best of five runs on two cores of an Intel Xeon at 2.3 GHz, in memory, so that no disk slows anyone down. Every result was compared with the original. On your computer the disk is often the limit.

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

## Security

There is no homemade encryption here. Locked files use [age](https://age-encryption.org), an open format with a public specification and several independent programs. If Qufla disappears tomorrow, your files still open.

- **Contents:** ChaCha20-Poly1305. One changed bit anywhere, and the file is refused before you get to see it.
- **Locks:** X25519 and ML-KEM-768 together. Someone who records your files today cannot open them later with a quantum computer.
- **Passwords:** scrypt. Easy ones are refused by looking for the patterns people really use, not by counting characters.
- **Hints:** saved in your Mac's Keychain, never in the file. A hint that gives the password away is refused.
- **Your key:** in the Keychain, sealed by the Secure Enclave, released by Touch ID. On macOS 26 or later, that seal is post-quantum too.
- **Looking inside:** from memory only. A file that was cut short is refused before anything is shown.
- **A power cut:** what an interrupted job left on the disk is deleted at the next start.
- **The app:** no account, no tracking, no internet connection. The interface never learns where your files are.
- **Copied passwords:** kept out of clipboard histories and erased after a minute.

How it is checked:

- the 147 cases of the [official age test suite](https://github.com/C2SP/CCTV/tree/main/age), valid files and files with one precise thing wrong, both when a file is opened and when it is only looked at;
- 3,900 files with one bit changed: all refused, and nothing written to the disk;
- files exchanged both ways with age and with the browser version;
- every library compared with the public list of known vulnerabilities, on every change.

**No outside expert has reviewed Qufla yet**, and the Touch ID part has not been tried on a real Mac so far. Please read [SECURITY.md](SECURITY.md) before you trust it with something that could hurt you, and tell me if you find a problem.

**Why there is no exotic algorithm here.** People sometimes suggest new post-quantum schemes made of fractals or chaos. Qufla uses ML-KEM, the one that NIST standardised after years of public attacks. New ideas are welcome here once they have survived the same.

## What it does not do

- It does not hide the name or the size of a file. Rename it first if the name says too much.
- It does not delete the original.
- Folders become one zip file, without compression.
- Nobody can recover a lost password or a lost key. Save a backup under *My key*.
- *Look inside* shows texts, pictures (PNG, JPEG, GIF, WebP) and lists of files. A PDF or a film has to be opened.
- A note that is longer than about 2,500 characters does not fit in a link. Save it as a file.
- It cannot protect a computer that is already infected.
- Touch ID needs macOS 14 and a Mac with a Secure Enclave. On Windows and Linux there is no second factor yet.

## Install

| System | File |
|---|---|
| macOS 14 or later, Apple and Intel | [Qufla-mac.dmg](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-mac.dmg) |
| Windows 10 and 11, 64-bit | [Qufla-windows.exe](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-windows.exe) |
| Linux, any distribution, 64-bit | [Qufla-linux.AppImage](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-linux.AppImage), then `chmod +x Qufla-linux.AppImage` |
| Debian and Ubuntu, 64-bit | [Qufla-linux.deb](https://github.com/taha-mesbahi/qufla/releases/latest/download/Qufla-linux.deb) |

These files are built by GitHub from the code in this repository, not on my computer. To check that yours is one of them: `gh attestation verify Qufla-mac.dmg --repo taha-mesbahi/qufla`.

**The first time on a Mac**, macOS says that it cannot check the app, because Apple charges for that check and I have not paid for it. Open *System Settings*, *Privacy & Security*, and choose *Open Anyway*. If you prefer not to, build it yourself: `bash build-mac.sh`.

**On Windows**, SmartScreen may say that it does not know the app, for the same reason. Choose *More info*, then *Run anyway*.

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
