// Makes what the browser shops ask for, in dist/store: the texts in every language, five pictures and two tiles.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { star } from "../web/src/star.mjs";

const here = import.meta.dirname, out = join(here, "dist/store"), SITE = "https://taha-mesbahi.github.io/qufla/", CODE = "https://github.com/taha-mesbahi/qufla";
const read = (path) => JSON.parse(readFileSync(join(here, path), "utf8"));
const data = (path, type) => `data:${type};base64,${readFileSync(join(here, path)).toString("base64")}`;
const KEYHOLE = '<path fill="#3fdc7c" d="M-13.3 4A30 30 0 1 1 13.3 4L24 41Q26 48 19 48H-19Q-26 48 -24 41Z"/>';
const seal = `<svg viewBox="-104 -104 208 208">${star(100, 0, "ink")}${KEYHOLE}</svg>`;
const css = `@font-face{font-family:Readex;src:url(${data("../app/ui/fonts/readex-pro.woff2", "font/woff2")});font-weight:160 700}*{box-sizing:border-box;margin:0}body{width:100vw;height:100vh;overflow:hidden;font-family:Readex,"Noto Sans CJK SC",sans-serif;color:#292929;background:radial-gradient(60% 90% at 74% 42%,#a9efc3,#dff9e8 56%,#f7f8f7)}
.one{display:grid;grid-template-columns:1fr 470px;gap:50px;align-items:center;height:100%;padding:0 80px}h1{font-size:62px;line-height:1.06;letter-spacing:-.022em;font-weight:600;text-wrap:balance}p{margin-top:24px;font-size:25px;line-height:1.45;color:#59605b;text-wrap:pretty}img{height:700px;border-radius:28px;box-shadow:0 30px 80px #0c4a2640,0 0 0 1px #0c4a261c}
.tile{display:grid;place-items:center;align-content:center;gap:4%;height:100%;text-align:center}.tile svg{height:52vh}.tile b{font-size:11vh;font-weight:600;letter-spacing:-.02em}.wide{grid-template-columns:auto auto;gap:6%;justify-content:center;text-align:left}.wide svg{height:62vh}.wide b{font-size:12.5vh;line-height:1.1;max-width:11em}`;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME });
async function draw(name, width, height, html) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>${css}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(out, `${name}.png`) });
  await page.close();
}
const shots = ["encrypted-email-star", "encrypted-email-write", "encrypted-email-password", "encrypted-email-read"].map((name) => data(`../web/src/shots/${name}.webp`, "image/webp"));
for (const code of ["en", "fr"]) {
  const { steps, seen } = read(`../web/src/mail/${code}.json`);
  for (const [i, { h3, p }] of steps.items.entries()) await draw(`${code}-${i + 1}`, 1280, 800, `<div class="one"><div><h1>${h3}</h1><p>${p}</p></div><img src="${shots[i]}"></div>`);
  const list = (items) => items.map((item) => `<p style="margin-top:10px;font-size:27px;color:inherit;font-weight:500">${item}</p>`).join("");
  await draw(`${code}-5`, 1280, 800, `<div class="one"><div><h1>${seen.h2}</h1><p>${seen.p}</p></div><div style="padding:36px;border-radius:36px;background:#fff;box-shadow:0 30px 80px #0c4a2630"><p style="margin:0">${seen.open}</p>${list(seen.openItems)}<div style="margin:30px -16px -16px;padding:30px;border-radius:26px;background:#292929;color:#f3f5f3"><p style="margin:0;color:#aef0c5">${seen.locked}</p>${list(seen.lockedItems)}</div></div></div>`);
}
await draw("tile-440x280", 440, 280, `<div class="tile">${seal}<b>Qufla</b></div>`);
await draw("tile-1400x560", 1400, 560, `<div class="tile wide">${seal}<b>Encrypt an email in Gmail or Outlook</b></div>`);
await browser.close();

// Plain text only: the shops show no Markdown.
for (const file of readdirSync(join(here, "words"))) {
  const code = file.slice(0, -5), words = read(`words/${file}`), m = read(`../web/src/mail/${code}.json`);
  const list = (items) => items.map((item) => `• ${item}`).join("\n");
  writeFileSync(join(out, `${code}.txt`), `${words.appName}\n\n${words.appDescription}\n\n----\n\n${m.lead}\n\n${m.steps.h2}\n\n${m.steps.items.map((s, i) => `${i + 1}. ${s.h3}. ${s.p}`).join("\n\n")}\n\n${m.seen.h2}\n\n${m.seen.p}\n\n${m.seen.locked}\n${list(m.seen.lockedItems)}\n\n${m.seen.open}\n${list(m.seen.openItems)}\n\n${m.faq.items.slice(2).map(({ q, a }) => `${q}\n${a}`).join("\n\n")}\n\n${SITE}${code === "en" ? "" : `${code}/`}${m.slug}/\n${CODE}\n`);
}
writeFileSync(join(out, "answers.txt"), `Answers for the form of the Chrome Web Store

Category: Privacy & Security
Privacy policy: ${CODE}/blob/main/mail/PRIVACY.md
Website: ${SITE}encrypt-email/

Single purpose
Encrypts an email and its attachments before they are put in the webmail, and opens the encrypted emails that arrive.

Why "storage"
Keeps, on this computer only, the passwords or locks of the people that the user chose to remember. Also reads the rules that the administrator of a company may set (managed storage).

Why "activeTab" and "scripting"
On webmail sites other than Gmail, Outlook and Yahoo Mail, the extension finds the message being written and puts the encrypted text in it, only after the user clicks the button of the extension.

Why the host access (mail.google.com, outlook.live.com, outlook.office.com, outlook.office365.com, outlook.cloud.microsoft, mail.yahoo.com)
Shows a button in the corner of the message being written, puts the encrypted text and the encrypted attachment in it, and shows a button next to encrypted links in the emails that are open.

Remote code
No. All the code is in the package.

Data collected
None. Tick no box, then confirm the three statements about data.
`);
console.log("dist/store");
