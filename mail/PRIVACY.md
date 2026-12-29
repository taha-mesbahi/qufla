# Privacy of Qufla for email

Last change: 29 December 2026.

**Qufla for email collects nothing.** There is no account, no tracking, no advertising, and no server of Qufla that could receive your data.

- **What you write and the files you add** are encrypted on your computer. The locked result goes into the email that you are writing, and nowhere else.
- **The pages of your mail service:** in Gmail, Outlook and Yahoo Mail, the extension looks for the message you are writing, for the addresses of the people it goes to, and for locked links in the emails you read. It uses them on the spot. On other websites, it only acts after you click its button.
- **What it keeps:** the passwords or locks of the people you chose to remember, with their email address and the date, and the fact that you have seen the first tip. This stays in your browser profile, on this computer. You can read it, delete it and put a password on it under *Remembered people*. Removing the extension deletes it.
- **On the computer of a company:** an administrator can set rules, which you can read under *Remembered people*. One of them lets the company open the messages you lock. The window then says so before you write, and the email says so to the person who receives it. The copy for the company is in the email itself, and nowhere else.
- **What it sends:** nothing. The pages of the extension are not allowed to connect to the internet. The rule is in [`build.mjs`](build.mjs): `connect-src 'none'`.
- **The website that opens locked links** is hosted by GitHub Pages, unless a company uses its own. Like every website, GitHub receives the internet address of the visitor. It never receives the locked message, because browsers do not send the part of a link that follows the `#` sign.

Questions: open an issue on [GitHub](https://github.com/taha-mesbahi/qufla/issues).
