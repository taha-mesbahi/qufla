<p align="center"><a href="https://taha-mesbahi.github.io/qufla/encrypt-email/"><img src="../web/src/shots/encrypted-email-write.webp" width="330" alt="The window of Qufla over an email in Gmail, with a message and two files"></a> &nbsp; <img src="../web/src/shots/encrypted-email-password.webp" width="330" alt="The message is locked in the email, and Qufla shows a password of six words"></p>

# Qufla for email

A free, open source browser extension that encrypts an email and its attachments before Gmail, Outlook or Yahoo Mail gets them. The other person opens the message in any browser with a password. They install nothing and create no account.

**[See how it works, or try it without installing anything](https://taha-mesbahi.github.io/qufla/encrypt-email/)**

## Install

The extension is not in the browser shops yet. Until then, you can load it by hand:

- **Chrome, Edge, Brave, Opera:** download [`qufla-mail-chrome.zip`](https://taha-mesbahi.github.io/qufla/download/qufla-mail-chrome.zip) and unpack it. Open `chrome://extensions`, turn on *Developer mode*, click *Load unpacked* and choose the folder. Keep the folder: the browser reads it each time it starts.
- **Firefox 142 or later:** download [`qufla-mail-firefox.zip`](https://taha-mesbahi.github.io/qufla/download/qufla-mail-firefox.zip). Open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on* and choose the zip. Firefox removes it when it closes.

You can [check the download](../SECURITY.md#checking-what-you-download), or [build it yourself](#work-on-it).

The first time, a guide of one minute locks a practice email and opens it again. Nothing is sent.

## Use it

1. Start an email and click the star in the corner of the message.
2. Write in the window of Qufla and add your files. Then click **Lock and put it in the mail**.
3. Give the password by phone or in a chat, never in an email. If you tick *Remember it*, the next emails to that person need no new password.

An email that you receive shows **Read here** next to a locked link. On any other mail website, use the button of Qufla in the toolbar, or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd>. For Spark, Apple Mail or a phone, write on [the website](https://taha-mesbahi.github.io/qufla/encrypt-email/) and paste the link.

**Remembered people** can have a password. Open the menu of Qufla, choose *Remembered people*, then *Protect*. The list locks itself after 15 minutes without use, and when the browser closes.

## In a company

An administrator can set five rules through the browser: a key that opens every message, a reading page on the address of the company, the length of passwords, and what may be remembered. The people who write and receive are told when the company can open a message. [The guide for companies](../docs/COMPANIES.md) has the setup, the limits, and a table for ISO 27001, SOC 2, NIS 2 and GDPR.

## What your mail service sees

| Locked | Still visible |
|---|---|
| Your message | Who writes to whom |
| The contents of your files | The subject, the date and the size |
| The names of the files, when there are several | The name of a single file |

## How it protects you

- **You write outside the mail page.** Gmail saves a draft of everything you type in its own window. The window of Qufla belongs to the extension, so neither the page nor its scripts can look inside. The tests check this with a page that listens to every event it can.
- **Nothing is sent to anyone.** The rules of the extension pages say `connect-src 'none'`: the browser refuses every connection they could try. Only the locked result goes into your email.
- **The encryption is the one of Qufla:** the open [age](https://age-encryption.org) format, with scrypt and ChaCha20-Poly1305. Any age program opens the files.
- **Passwords have six random words** out of 2,048. That is 66 bits, and every try costs 256 MB of memory. A thief who tries a million passwords per second would need about a million years.
- **Someone who uses the Qufla app** can send you their lock link. Your emails to them then need no password at all, and use ML-KEM-768 with X25519, which is made to resist quantum computers.

## What it does not do

- No outside expert has reviewed it.
- It cannot take back a message that was opened, and it cannot recover a lost password.
- Until you put a password on the list, someone who uses your computer session can read the remembered passwords, like your open mailbox.
- It does not prove who wrote a message. It shows that someone knew the password.
- A link and a password can look like phishing, and some companies block unknown links. Tell the person that a locked email is coming.
- It has been tested in Chromium, on pages that copy the structure of Gmail and Yahoo Mail and on the real editor of Outlook ([RoosterJS](https://github.com/microsoft/roosterjs)). When a mail service changes its page, the star may move or disappear. If the message or the file cannot be put in your email, Qufla tells you and lets you copy or drag it.

## Permissions

| Permission | Why |
|---|---|
| Pages of Gmail, Outlook and Yahoo Mail | To draw the star and put the locked message in your email |
| `activeTab`, `scripting` | To do the same on another mail website, only after you click the button |
| `storage` | To remember the people you chose to remember, on this computer |

[Privacy](PRIVACY.md) · [Security notes](../SECURITY.md) · Made by [Taha Mesbahi](https://github.com/taha-mesbahi) · MIT or Apache 2.0

## Work on it

```console
$ npm ci
$ npm run build                      # dist/chrome, dist/firefox and a zip of each
$ (cd ../web && npm ci && npm run reader)   # the reading page for companies, that one test needs
$ npx playwright install chromium
$ npm test                           # a real browser, on mail pages that spy on the extension
```

The tests of the rules for companies write a file in `/etc/opt/chrome_for_testing`, and are skipped without the right to do it. The words are in `words/`, one file per language. The engine is shared with the website: `../web/src/lock.js`.
