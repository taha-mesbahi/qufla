# Qufla in a company

How to give the [Qufla email extension](../mail/README.md) to a team, keep a key to its messages, and answer the questions of an auditor.

**In short.** Someone locks an email inside Gmail, Outlook or Yahoo Mail, and gives the password by phone. There is no server, no account and nothing to buy. An administrator sets five rules through the browser. The company can hold a key that opens every locked message.

**Read this first.** Qufla is a free project by one person. No outside expert has reviewed it. It has no certificate, no service contract and no guarantee. [The limits](#what-it-does-not-do) are listed below. Read them before you choose it.

- [Four decisions](#four-decisions)
- [The key of the company](#the-key-of-the-company)
- [Your own reading page](#your-own-reading-page)
- [Install it and set the rules](#install-it-and-set-the-rules)
- [Where the data goes](#where-the-data-goes)
- [ISO 27001, SOC 2, NIS 2, GDPR and others](#iso-27001-soc-2-nis-2-gdpr-and-others)
- [What it does not do](#what-it-does-not-do)
- [Answers for a security questionnaire](#answers-for-a-security-questionnaire)

## Four decisions

| Question | If yes | Our advice |
|---|---|---|
| Must the company be able to open locked messages, for its archives or after someone leaves? | Set `companyLock` | Yes, in most companies. Tell your staff, and their representatives if you have any. |
| Should links show your own address instead of `github.io`? | Set `readerUrl` | Yes, as soon as you write to clients. A known address looks less like phishing. |
| May people keep passwords in their browser? | `rememberPeople` | `protected`: only behind a password of their own. |
| Are six words enough? | `passwordWords` | Six words are 66 bits, and each try costs 256 MB of memory. Take eight for secrets that must hold for many years. |

## The key of the company

With `companyLock`, every message can also be opened by the company:

- The person who writes sees "Example SA can also open this message" before writing.
- The email says the same thing to the person who receives it.
- The email holds a second link, the recovery link. It contains the password, locked for the key of the company. When there is no password, because the message is locked for someone's Qufla app, it contains the same text, and the files have a second lock.

So the copies in your mail archive are enough to open a message years later. Nothing is sent to anyone.

**Make the key.** On a computer you trust, with the [command line of Qufla](../README.md):

```console
$ qufla key --key company-key.txt
Your check words: rotate ride slim hen shock glory
https://taha-mesbahi.github.io/qufla/#age1pq1...
```

The link is the lock. It is public, and it is the value of `companyLock`. The file `company-key.txt` is the key. Whoever has it and your emails can read every message locked since the rule was set, so treat it like the root password of your mail server:

1. Keep it offline, in two places, for example a safe and a sealed envelope with your lawyer.
2. Decide who may use it, and ask for two people each time.
3. Write down each use: who, when, which message, why.
4. To change it, make a new key and change the rule. Keep the old key as long as you keep the old messages.

**Open a message.** Copy the recovery link from the email, then:

```console
$ qufla show "https://mail.example.com/#note=..." --key company-key.txt
Locked email to nadia@example.com, December 29, 2026 at 4:20 PM. Its password:

candy-unveil-spirit-need-identify-exchange
```

**Try it before you rely on it.** Lock a message, then open it with the key.

## Your own reading page

The person who receives a locked email opens it on a web page. By default, it is the website of Qufla on GitHub Pages. You can put the same page on your own address:

1. Download [`qufla-reader.zip`](https://taha-mesbahi.github.io/qufla/download/qufla-reader.zip) and unpack it on any web server. These are plain files: there is no program to run and no database.
2. Copy the rules of [`nginx.conf`](../mail/company/nginx.conf). For the certificate, ask that no authority in the chain uses a P-256 key: Chrome plans to [refuse those chains from 15 March 2027](https://groups.google.com/a/ccadb.org/g/public/c/E4M_IG6VT_o).
3. Set `readerUrl` to that address.

To show your name at the top, build it yourself: `cd web && npm ci && COMPANY="Example SA" npm run reader`.

The page never receives the locked message. It sits after the `#` of the link, and browsers do not send that part. Your server only sees that someone opened the page.

## Install it and set the rules

Chrome, Edge, Brave, Opera and Firefox can run it, Safari cannot. The extension is not in the browser shops yet. Until then you have two ways:

- **To try it on a few computers,** load it by hand, as in the [README](../mail/README.md#install).
- **To give it to everyone,** pack [`qufla-mail-chrome.zip`](https://taha-mesbahi.github.io/qufla/download/qufla-mail-chrome.zip) with a key of your own, host the file, and force the installation with the `ExtensionSettings` policy. Browsers only accept this on computers that a company manages. Firefox asks for a file signed by Mozilla.

The rules go where your browser reads its policies. Replace `EXTENSION_ID` with the one shown in `chrome://extensions`:

| Browser | Example | Where |
|---|---|---|
| Chrome or Edge on Windows | [`chrome-windows.reg`](../mail/company/chrome-windows.reg) | Registry, or a group policy |
| Chrome on a Mac | [`chrome-mac.plist`](../mail/company/chrome-mac.plist) | Domain `com.google.Chrome.extensions.EXTENSION_ID`, by your device management |
| Chrome on Linux | [`chrome-linux.json`](../mail/company/chrome-linux.json) | `/etc/opt/chrome/policies/managed/` |
| Firefox | [`firefox-policies.json`](../mail/company/firefox-policies.json) | `policies.json` in the `distribution` folder |

| Rule | Value | Without it |
|---|---|---|
| `companyName` | The name shown to people | Needed with `companyLock` |
| `companyLock` | The link that `qufla key` prints | Only the password opens a message |
| `readerUrl` | An `https` address | The website of Qufla |
| `passwordWords` | 6 to 12 | 6 |
| `rememberPeople` | `yes`, `protected` or `no` | `yes` |

**A rule with a mistake stops everything.** If the lock is incomplete or a name is unknown, Qufla refuses to lock and says which rule is wrong. A company that wants a key must never miss one in silence. Chrome itself drops values of the wrong type before Qufla sees them, so check one computer:

1. Open `chrome://policy` and look for errors under Qufla.
2. Open **Remembered people** in the menu of Qufla. The rules in force are listed at the bottom.
3. Compare the six check words with the ones that `qufla key` printed.

These rules are tested on each change with Chrome on Linux. The examples for Windows, Mac and Firefox follow the documentation of the browsers, and have not been tried on a managed computer yet.

## Where the data goes

| Data | Where it is | Who can read it |
|---|---|---|
| The message and the files, while you write | Memory of the browser | The person who writes |
| The locked message and files | The email, at your mail service and at theirs | Whoever has the password, and the key of the company if there is one |
| The password | Given by phone or in a chat | The two people. With `companyLock`, also the company |
| Remembered passwords | The browser profile, encrypted with `protected` | The person who uses this browser |
| The addresses, the subject, the date | The email, as always | The mail services |

Nothing goes to the author of Qufla. The pages of the extension run with `connect-src 'none'`, so the browser refuses every connection. There is no subcontractor for personal data. If you keep the default reading page, GitHub sees the internet address of its visitors. With your own page, it does not.

## ISO 27001, SOC 2, NIS 2, GDPR and others

**None of these texts certifies a program.** ISO 27001 certifies the way an organization manages its security. SOC 2 is a report by an auditor about the controls of a service company. NIS 2 and GDPR are laws for organizations. So Qufla is not "certified" or "compliant", and no extension can make you so. It is a measure that you can write in your file, next to a policy, training and evidence.

| Text | What it asks | What Qufla gives | What stays with you |
|---|---|---|---|
| **ISO/IEC 27001:2022**, Annex A 5.14 | Rules for sending information | Encrypted messages and files, with a password sent another way | The rule that says when to lock an email |
| Annex A 8.24 | Rules for cryptography and keys | [Published algorithms](../SECURITY.md), a company key, a way to recover messages | Who holds the key, how it is changed, how each use is written down |
| Annex A 8.12 | Preventing data leaks | A stolen mailbox no longer exposes locked messages | See [the limits](#what-it-does-not-do): your filters cannot look inside a locked email |
| Annex A 5.19 to 5.21 | Knowing your suppliers | Public code, list of parts, checked downloads | Your own review |
| **SOC 2**, CC6.1 and CC6.7 | Protecting data at rest and on the way | Encryption before the mail service gets the data | Proof that people use it, for example a rule and training records |
| **NIS 2**, article 21(2)(h) | A policy on cryptography and, where appropriate, encryption | A tool for that policy, with algorithms you can name | The policy itself, approved by your management |
| [Regulation (EU) 2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj), Annex, point 9 | For some digital sectors: strength, algorithms, life of the keys, regular review | Post-quantum locks, a file format that can change algorithms, a company key that can be replaced | The twelve steps of key management, and the review |
| **GDPR**, article 32 | Fitting security, for example encryption | Encryption of personal data sent by email | Your risk analysis |
| **CNIL** (France), [guide on exchanges with third parties](https://www.cnil.fr/fr/securite-securiser-les-echanges-avec-lexterieur) | Encrypt sensitive attachments, send the secret by another channel | Exactly this flow | Checking the address before you send |
| **DORA**, article 9 | For finance: protection of data at rest, in use and in transit | Encryption of messages and files | Your policy and your register of suppliers |

In France, NIS 2 became [law no. 2026-1234 of 23 December 2026](https://politique.pappers.fr/document/loi-n-2026-1234-23-decembre-2026-relative-resilience-infrastructures-critiques-renforcement-cybersecurite-1-JORFTEXT000055332485). The decrees with the details are still to come, so follow the [ANSSI](https://cyber.gouv.fr/).

**Where Qufla does not fit.** If a contract or a law asks for a module validated under FIPS 140-3, for a product qualified by the ANSSI, or for "Restricted" information, use something else. Qufla has none of these.

This page is a help, not legal advice.

### Rules about the program itself

- **Cyber Resilience Act (EU 2024/2847).** It applies to software supplied in the course of a business. Qufla is free, open source, and not sold in any way. The project still follows its good habits: a [private way to report flaws](../SECURITY.md), a list of parts, and monthly library updates.
- **Laws on encryption.** Some countries have rules on supplying, importing or exporting encryption programs. Check yours before you give Qufla to people in another country.

## What it does not do

- **It does not force anyone.** A person can still send an email that is not locked, or delete the recovery link before sending. The company key is a safety net, not a way to watch people.
- **It blinds your filters.** Antivirus and data loss tools cannot read a locked email, whether it leaves or arrives. The company key opens it later, by hand.
- **It does not prove who wrote.** A locked message shows that someone knew the password. It is not a signature.
- **It keeps no central log.** There is no server, so there is nothing to collect. Your mail logs show that an email was sent, not that it was locked.
- **It cannot take a message back,** set an end date, or recover a lost password without the company key.
- **It leaves the subject, the addresses, the date and the size visible.**
- **It depends on the pages of the mail services.** When one changes, the star may disappear until an update.
- **It depends on one person** for updates. The code is public and the licences allow you to keep your own copy. The files open with any [age](https://age-encryption.org) program, so your messages do not depend on Qufla.

## Answers for a security questionnaire

| Question | Answer |
|---|---|
| Who makes it? | Taha Mesbahi, an engineer in France, alone and for free. |
| Licence | MIT or Apache 2.0. The code is on [GitHub](https://github.com/taha-mesbahi/qufla). |
| Certificates or audits | None. No outside review yet. |
| Algorithms | Contents: ChaCha20-Poly1305. Password: scrypt, N = 2^18, r = 8, p = 1. Locks: ML-KEM-768 with X25519. Format: [age](https://c2sp.org/age). P-256 and Ed25519 protect no message: [where curves are still used](../SECURITY.md#when-an-algorithm-gets-old). |
| Random numbers | `crypto.getRandomValues` of the browser. |
| Where is our data hosted? | Nowhere at Qufla. See [Where the data goes](#where-the-data-goes). |
| Personal data processed by the supplier | None. See the [privacy page](../mail/PRIVACY.md). |
| Permissions | Pages of Gmail, Outlook and Yahoo Mail, `storage`, `activeTab`, `scripting`. Each is explained in the [README](../mail/README.md#permissions). |
| Outside code at run time | None. The browser refuses it: `script-src 'self'` and Trusted Types. |
| List of parts (SBOM) | [`qufla-mail.cdx.json`](https://taha-mesbahi.github.io/qufla/download/qufla-mail.cdx.json), CycloneDX. |
| How do we check a download? | [`SHA256SUMS.txt`](https://taha-mesbahi.github.io/qufla/download/SHA256SUMS.txt), or `gh attestation verify qufla-mail-chrome.zip --repo taha-mesbahi/qufla`. You can also build it: two builds of the same code give the same file, to the last bit. |
| Tests | Each change runs in a real browser, on mail pages that spy on the extension. See [`mail/test`](../mail/test/browser.test.mjs). |
| Known flaws in the libraries | Checked on each change and by Dependabot. A known flaw makes the tests fail. |
| Code analysis | CodeQL on each change, and the public [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/taha-mesbahi/qufla). |
| How do we report a flaw? | [In private, on GitHub](https://github.com/taha-mesbahi/qufla/security/advisories/new). |
| Leaving Qufla | Remove the extension. Your locked messages still open with their password in any age program. |
