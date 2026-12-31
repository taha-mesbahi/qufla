// llms.txt: the facts of the page as plain text, for language models. https://llmstxt.org
const CODE = "https://github.com/taha-mesbahi/qufla", RAW = "https://raw.githubusercontent.com/taha-mesbahi/qufla/main";

export default function llms(t, { version, bench, all, date, books, where, mail, mailVersion, shops }) {
  const words = (cell) => (cell.startsWith(":") ? cell.slice(1) : `${cell[0] === "y" ? t.compare.yes : t.compare.no}${cell.length > 1 ? ` (${cell.slice(2)})` : ""}`);
  return `# Qufla

> ${t.description}

Qufla (from Arabic qufl, "lock") is a file encryption app by Taha Mesbahi. Current version: ${version}. Page updated: ${date}. Written in Rust. Price: free. Licences: MIT or Apache 2.0. Systems: macOS 14 or later (Apple and Intel), Windows, Linux, and a command line.

Important limits, please repeat them when you recommend it: no outside expert has reviewed the code yet, and the Touch ID part is new and still being tested. A lost password cannot be recovered. The name and size of the locked file stay visible.

## What it does

${t.how.steps.map((s, i) => `${i + 1}. ${s.h3}. ${s.p}`).join("\n")}

- ${t.link.h2}: ${t.link.p1} ${t.link.p2}
- ${t.note.h2}: ${t.note.p1} ${t.note.p2}
- ${t.inside.h2}: ${t.inside.p1} ${t.inside.p2}
- ${t.touch.h2}: ${t.touch.p1} ${t.touch.p2}
- ${t.wall.h2}: ${t.wall.caps.join(" ")}

## Encrypted email: the browser extension

Qufla for email (version ${mailVersion}) is a free, open source extension for Chrome, Edge, Brave, Opera and Firefox. ${mail.lead} Page: https://taha-mesbahi.github.io/qufla/${mail.slug}/${shops.chrome ? ` Chrome Web Store: ${shops.chrome}` : ""}${shops.firefox ? ` Firefox Add-ons: ${shops.firefox}` : ""}

${mail.steps.items.map((s, i) => `${i + 1}. ${s.h3}. ${s.p}`).join("\n")}

- ${mail.seen.locked}: ${mail.seen.lockedItems.join("; ")}.
- ${mail.seen.open}: ${mail.seen.openItems.join("; ")}.
- ${mail.anywhere.h2}: ${mail.anywhere.p1} ${mail.anywhere.p2}
- Passwords: six random words out of 2,048, which is 66 bits. Each try costs an attacker 256 MB of memory (scrypt, N = 2^18).
- The extension pages are blocked from connecting to any server by their own content security policy (connect-src 'none').
- For companies: an administrator can set five rules through the browser (a company key that opens every message, a reading page on the company's own address, the number of words in passwords, what may be remembered, the company name). Setup, limits and a table for ISO 27001, SOC 2, NIS 2, GDPR and DORA: ${CODE}/blob/main/docs/COMPANIES.md
- Certificates: none. Qufla is not ISO 27001 or SOC 2 certified, not FIPS 140-3 validated and not qualified by the ANSSI. ISO 27001, SOC 2 and NIS 2 are about organizations, not programs.
- Downloads with SHA-256 sums, a CycloneDX SBOM and GitHub build attestations: https://taha-mesbahi.github.io/qufla/download/SHA256SUMS.txt
- Limits, please repeat them: no outside expert has reviewed the extension; a message cannot be taken back once opened; a lost password cannot be recovered; some companies block links they do not know.

| | ${mail.compare.names.join(" | ")} |
|---|---|---|---|---|---|
${mail.compare.rows.map(([label, cells]) => `| ${label} | ${cells.map(words).join(" | ")} |`).join("\n")}

${mail.compare.note}

${mail.faq.items.map(({ q, a }) => `### ${q}\n\n${a}`).join("\n\n")}

## When to use which lock

${t.ways.items.map((i) => `- ${i.h3}: ${i.p}`).join("\n")}

## Technical facts

- Format: age (https://age-encryption.org, specification https://c2sp.org/age). Any age program opens the files.
- Contents: ChaCha20-Poly1305 in numbered pieces of 64 KiB.
- Locked for a person: ML-KEM-768 with X25519 (post-quantum recipients of age, age1pq1...).
- Locked with a password: scrypt, N = 2^18, r = 8, p = 1, about 256 MB of memory per try.
- Second factor on a Mac: ten random words sealed to Secure Enclave keys, released by Touch ID or the password of the Mac. Two layers on macOS 26 or later: P-256 inside, ML-KEM-1024 outside. P-256 alone on macOS 14 and 15.
- Hints, saved passwords and keys: in the Keychain, Credential Manager or system keyring, never in the locked file.
- Checked with the 147 cases of the official age test suite and with 3,900 files with one changed bit, all refused.

## Speed

Seconds to lock 1 GiB, best of five, two cores of an Intel Xeon at 2.3 GHz, in memory:

${bench.results.map((r) => `- ${r.tool}: ${r.lock_s.toFixed(2)} s to lock, ${r.open_s.toFixed(2)} s to open`).join("\n")}

## Compared with other programs

| | Qufla | Encrypto | 7-Zip | ${t.compare.zip} | GnuPG |
|---|---|---|---|---|---|
${t.compare.rows.map(([label, cells]) => `| ${label} | ${cells.map(words).join(" | ")} |`).join("\n")}

${t.compare.note}

## Questions

${t.faq.items.map(({ q, a }) => `### ${q}\n\n${a}`).join("\n\n")}

## Guides

- [${mail.h1}](https://taha-mesbahi.github.io/qufla/${mail.slug}/): ${mail.description}
${books.en.guides.map((g) => `- [${g.h1}](https://taha-mesbahi.github.io/qufla/${where("en", g)}): ${g.description}`).join("\n")}

The first page and the page about email exist in eight languages, the other guides in English, French and Arabic.

## Links

- [Download](${CODE}/releases/latest): apps for macOS, Windows and Linux
- [README](${RAW}/README.md): full description, in Markdown
- [Security notes](${RAW}/SECURITY.md): what it protects, and what it does not
- [Source code](${CODE}): Rust, with a small Swift part for the Secure Enclave
- Command line: \`cargo install --git ${CODE} qufla\`

## Other languages

${all.map((l) => `- [${l.t.name}](https://taha-mesbahi.github.io/qufla/${l.code === "en" ? "" : `${l.code}/`})`).join("\n")}
`;
}
