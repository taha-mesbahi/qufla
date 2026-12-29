<p align="center"><a href="https://taha-mesbahi.github.io/qufla/encrypt-email/"><img src="../web/src/shots/encrypted-email-write.webp" width="330" alt="The window of Qufla over an email in Gmail, with a message and two files"></a> &nbsp; <img src="../web/src/shots/encrypted-email-password.webp" width="330" alt="The message is locked in the email, and Qufla shows a password of six words"></p>

# Qufla for email

A free, open source browser extension that encrypts an email and its attachments before Gmail, Outlook or Yahoo Mail gets them. The other person opens the message in any browser with a password. They install nothing and create no account.

**[See how it works, or try it without installing anything](https://taha-mesbahi.github.io/qufla/encrypt-email/)**

## Install

The extension is not in the browser shops yet. Until then, you can load it by hand:

1. Build it, or take a ready one: `npm ci && npm run build` in this folder gives `dist/chrome` and `dist/firefox`.
2. **Chrome, Edge, Brave, Opera:** open `chrome://extensions`, turn on *Developer mode*, click *Load unpacked* and choose `dist/chrome`.
3. **Firefox 142 or later:** open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on* and choose `dist/firefox/manifest.json`. Firefox removes it when it closes.

The first time, a guide of one minute locks a practice email and opens it again. Nothing is sent.

## Use it

1. Start an email and click the star in the corner of the message.
2. Write in the window of Qufla and add your files. Then click **Lock and put it in the mail**.
3. Give the password by phone or in a chat, never in an email. If you tick *Remember it*, the next emails to that person need no new password.

An email that you receive shows **Read here** next to a locked link. On any other mail website, use the button of Qufla in the toolbar, or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd>. For Spark, Apple Mail or a phone, write on [the website](https://taha-mesbahi.github.io/qufla/encrypt-email/) and paste the link.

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
- Remembered passwords are stored in your browser profile without extra encryption. Someone who uses your computer session can read them, like your open mailbox.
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
$ npx playwright install chromium
$ npm test                           # a real browser, on mail pages that spy on the extension
```

The words are in `words/`, one file per language. The engine is shared with the website: `../web/src/lock.js`.
