// A small copy of the page that opens locked links, for a company that wants its own address on them. Plain files, for any web server.
// COMPANY="Example SA" node reader.mjs     puts the name of the company at the top.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { CODE, esc, head, play } from "./src/parts.mjs";
import { star } from "./src/star.mjs";

const out = "dist-reader", name = process.env.COMPANY?.trim() || "Qufla", ui = "../app/ui/";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const all = ["en", "fr", "ar", "es", "pt", "de", "zh", "ja"].map((code) => ({ code, t: read(`src/i18n/${code}.json`), m: read(`../mail/words/${code}.json`) }));
const path = (code) => (code === "en" ? "" : `${code}/`);

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const common = { minify: true, target: "es2022", legalComments: "none" };
await build({ ...common, bundle: true, entryPoints: ["src/worker.js"], format: "iife", outfile: `${out}/worker.js`, loader: { ".txt": "text" }, legalComments: "linked" });
await build({ ...common, entryPoints: ["src/tool.js", "src/lang.js", `${ui}seal.js`, "src/site.css"], outdir: out, entryNames: "[name]" });
for (const file of ["icon.png", "fonts"]) cpSync(ui + file, `${out}/${file}`, { recursive: true });
for (const file of ["LICENSE-MIT", "LICENSE-APACHE"]) cpSync(`../${file}`, `${out}/${file}`);

const version = read("../mail/package.json").version;
for (const { code, t, m } of all) {
  const base = code === "en" ? "./" : "../", versions = all.map((l) => [l.code, path(l.code)]);
  if (code !== "en") mkdirSync(`${out}/${code}`);
  writeFileSync(`${out}/${path(code)}index.html`, `${head({ code, title: `${m.openTitle} | ${name}`, description: m.mailPassword, path: "", versions, base, tag: version, index: false, redirect: code === "en" ? all.map((l) => l.code).join(" ") : "" })}
<body data-mode="home" data-worker="${base}worker.js?v=${version}">
<svg class="defs" width="0" height="0" aria-hidden="true"><defs><symbol id="ajar" viewBox="-130 -130 260 260">${star(100, 0.36, "mint", 16)}</symbol></defs></svg>
<a class="skip" href="#content">${esc(t.skip)}</a>
<header class="top">
  <span class="brand"><svg id="progress" viewBox="-110 -110 220 220" aria-hidden="true">${star(100, 0.3, "flat", 6)}</svg>${esc(name)}</span>
  <details class="languages"><summary aria-label="${esc(t.language)}">${t.name}</summary><div>${all.map((l) => `<a href="${base}${path(l.code)}" hreflang="${l.code}" lang="${l.code}"${l.code === code ? ' aria-current="page"' : ""}>${l.t.name}</a>`).join("")}</div></details>
</header>
<main id="content"><article class="guide"><div class="opening">
  <div class="say">
    <div class="home-only"><h1>${esc(m.openTitle)}</h1><p class="lead">${esc(m.truth3)}</p></div>
    <div class="note-only"><h1>${esc(m.readTitle)}</h1><p class="lead">${esc(t.note.p)}</p></div>
  </div>
  ${play(t, { drop: m.dropLocked, stays: "", only: m.notLocked, broken: '<ol id="words" hidden></ol><p id="broken" hidden></p>' })}
</div></article></main>
<footer><p class="quiet"><a href="${CODE}">Qufla ${version}</a></p></footer>
<script type="application/json" id="say">${JSON.stringify({ ...t.tool, ready: t.lock.ready, ctaFor: t.hero.ctaFor, note: t.note }).replace(/</g, "\\u003c")}</script>
<script src="${base}seal.js?v=${version}" defer></script>
<script src="${base}tool.js?v=${version}" defer></script>
</body>
</html>
`);
}
console.log(`${out}: the page that opens locked links, for ${name}`);
