// Puts the site together in dist/: one full page per language, the scripts, and what search engines and language models read.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import guidePage, { where } from "./src/guide.html.mjs";
import llms from "./src/llms.mjs";
import mailPage, { MAIL_SHOTS, mailPath } from "./src/mail.html.mjs";
import page from "./src/page.html.mjs";
import { cells, esc, foot, head, home, top } from "./src/parts.mjs";

const SITE = "https://taha-mesbahi.github.io/qufla/", base = process.env.BASE ?? "/qufla/", ui = "../app/ui/";
const all = ["en", "fr", "ar", "es", "pt", "de", "zh", "ja"].map((code) => ({ code, t: JSON.parse(readFileSync(`src/i18n/${code}.json`, "utf8")) }));
const shape = (value) => (Array.isArray(value) ? value.map(shape) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort().map(([k, v]) => [k, shape(v)])) : 0);
const wanted = JSON.stringify(shape(all[0].t));
// The guides exist in the languages that someone could check. They must match too, page for page.
const CHECKED = "2026-12-29";
const books = Object.fromEntries(["en", "fr", "ar"].map((code) => [code, { code, ...JSON.parse(readFileSync(`src/guides/${code}.json`, "utf8")) }]));
for (const [code, book] of Object.entries(books)) if (JSON.stringify(shape({ ...book, code: "" })) !== JSON.stringify(shape({ ...books.en, code: "" })) || book.guides.some((g, i) => g.id !== books.en.guides[i].id)) throw new Error(`src/guides/${code}.json does not match en.json`);
for (const { code, t } of all) if (JSON.stringify(shape(t)) !== wanted) throw new Error(`src/i18n/${code}.json does not have the same texts as en.json`);

const mails = Object.fromEntries(all.map(({ code }) => [code, JSON.parse(readFileSync(`src/mail/${code}.json`, "utf8"))]));
for (const [code, m] of Object.entries(mails)) if (JSON.stringify(shape(m)) !== JSON.stringify(shape(mails.en)) || m.compare.rows.some(([, cells], i) => cells.some((cell, k) => cell[0] !== mails.en.compare.rows[i][1][k][0]))) throw new Error(`src/mail/${code}.json does not say the same as en.json`);
const shops = JSON.parse(readFileSync("src/shops.json", "utf8")), mailVersion = JSON.parse(readFileSync("../mail/package.json", "utf8")).version;

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
const common = { bundle: true, minify: true, target: "es2022", loader: { ".txt": "text" }, legalComments: "linked" };
await build({ ...common, entryPoints: ["src/worker.js"], format: "iife", outfile: "dist/worker.js" });
await build({ ...common, bundle: false, entryPoints: ["src/site.js", "src/tool.js", "src/lang.js", `${ui}seal.js`], outdir: "dist", entryNames: "[name]", legalComments: "none" });
await build({ ...common, bundle: false, entryPoints: ["src/site.css"], outfile: "dist/site.css" });

// The text that shows without scripts is a real one too, locked now.
const engine = join(tmpdir(), `qufla-engine-${process.pid}.mjs`);
await build({ ...common, entryPoints: ["src/lock.js"], format: "esm", platform: "node", outfile: engine });
const { lockText } = await import(engine);
rmSync(engine, { force: true });

// A new version of a script or a style has a new address, so that nobody mixes an old one with a new page.
const mark = createHash("sha256");
for (const file of ["worker.js", "site.js", "tool.js", "lang.js", "seal.js", "site.css"]) mark.update(readFileSync(`dist/${file}`));
const tag = mark.digest("hex").slice(0, 10);

const version = readFileSync("../Cargo.toml", "utf8").match(/^version = "(.+)"/m)[1], date = lastChange();

/** The day of the last commit that touched the site: the only honest "last modified". */
function lastChange() {
  try { return execSync("git log -1 --format=%cs -- . ../app/ui ../bench/results.json", { encoding: "utf8" }).trim() || CHECKED; } catch { return CHECKED; }
}
const bench = JSON.parse(readFileSync("../bench/results.json", "utf8"));
for (const { code, t } of all) {
  const lines = (await lockText(t.see.sample)).trim().split("\n"), example = [lines[0], ...lines.slice(-12)].join("\n");
  const dir = code === "en" ? "dist" : `dist/${code}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, page({ code, t, m: mails[code], all, base, version, bench, example, date, tag, book: books[code] }));
  mkdirSync(`dist/${mailPath(code, mails[code])}`, { recursive: true });
  writeFileSync(`dist/${mailPath(code, mails[code])}index.html`, mailPage({ code, t, m: mails[code], all, mails, base, tag, date, version: mailVersion, shops, cell: cells(t), book: books[code] }));
  for (const guide of books[code]?.guides ?? []) {
    mkdirSync(`dist/${where(code, guide)}`, { recursive: true });
    writeFileSync(`dist/${where(code, guide)}index.html`, guidePage({ code, t, all, base, tag, date, checked: CHECKED, book: books[code], books, guide, mail: mails[code] }));
  }
}

// The page for addresses that do not exist
{
  const { t } = all[0], versions = all.map((l) => [l.code, home(l.code)]), here = base;
  writeFileSync("dist/404.html", `${head({ code: "en", title: "Page not found | Qufla", description: t.description, path: "", versions, base, tag, index: false })}
${top({ code: "en", t, all, versions, base, tag, here })}
<main id="content"><article class="guide"><div class="opening alone"><div class="say"><h1>This page does not exist</h1><p class="lead">The address may have a typing mistake. If it was a lock link, ask for it again and copy all of it.</p><p class="acts"><a class="button big" href="${base}">Go to the first page</a></p></div></div></article>
<aside class="guides"><h2>${esc(books.en.h2)}</h2><ul>${books.en.guides.map((g) => `<li><a href="${base}${where("en", g)}"><h3>${esc(g.h1)}</h3><p>${esc(g.teaser)}</p></a></li>`).join("")}</ul></aside></main>
${foot({ t, all, base, tag, book: books.en, scripts: ["tool.js"] })}`);
}
writeFileSync("dist/llms.txt", llms(all[0].t, { version, bench, all, date, books, where, mail: mails.en, mailVersion, shops }));

// The map for search engines: every page, its translations, and the pictures it shows
const image = (name) => `<image:image><image:loc>${SITE}shots/${name}.webp</image:loc></image:image>`;
const groups = [
  { versions: all.map(({ code }) => [code, home(code)]), shots: ["drop-files-to-encrypt", "password-and-hint", "encrypting-files", "encrypted-file", "decrypt-with-password", "lock-link", "secret-note", "look-inside"] },
  { versions: all.map(({ code }) => [code, mailPath(code, mails[code])]), shots: MAIL_SHOTS },
  ...books.en.guides.map((g, i) => ({ versions: Object.entries(books).map(([code, book]) => [code, where(code, book.guides[i])]), shots: g.shot ? [g.shot] : [] })),
];
writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${groups.flatMap(({ versions, shots }) => versions.map(([, path]) => `<url><loc>${SITE}${path}</loc><lastmod>${date}</lastmod>${versions.map(([code, other]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${SITE}${other}"/>`).join("")}<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${versions[0][1]}"/>${shots.map(image).join("")}</url>`)).join("\n")}
</urlset>
`);
// Proves to Bing, Yandex and the others that indexnow.mjs speaks for this site. It is public by design.
const KEY = "b7d1f0c25a9e4c1d8f36e2a47c90d5b8";
writeFileSync(`dist/${KEY}.txt`, KEY);
cpSync("../assets/social.png", "dist/social.png");
cpSync("src/social", "dist/social", { recursive: true });
cpSync("src/shots", "dist/shots", { recursive: true });
for (const file of ["icon.png", "fonts"]) cpSync(ui + file, `dist/${file}`, { recursive: true });
