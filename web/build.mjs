// Puts the site together in dist/: one full page per language, the scripts, and what search engines and language models read.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import llms from "./src/llms.mjs";
import page from "./src/page.html.mjs";

const SITE = "https://taha-mesbahi.github.io/qufla/", base = process.env.BASE ?? "/qufla/", ui = "../app/ui/";
const all = ["en", "fr", "ar", "es", "pt", "de", "zh", "ja"].map((code) => ({ code, t: JSON.parse(readFileSync(`src/i18n/${code}.json`, "utf8")) }));
const shape = (value) => (Array.isArray(value) ? value.map(shape) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort().map(([k, v]) => [k, shape(v)])) : 0);
const wanted = JSON.stringify(shape(all[0].t));
for (const { code, t } of all) if (JSON.stringify(shape(t)) !== wanted) throw new Error(`src/i18n/${code}.json does not have the same texts as en.json`);

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
const common = { bundle: true, minify: true, target: "es2022", loader: { ".txt": "text" }, legalComments: "linked" };
await build({ ...common, entryPoints: ["src/worker.js"], format: "iife", outfile: "dist/worker.js" });
await build({ ...common, bundle: false, entryPoints: ["src/site.js", "src/lang.js", `${ui}seal.js`], outdir: "dist", entryNames: "[name]", legalComments: "none" });
await build({ ...common, bundle: false, entryPoints: ["src/site.css"], outfile: "dist/site.css" });

// The text that shows without scripts is a real one too, locked now.
const engine = join(tmpdir(), `qufla-engine-${process.pid}.mjs`);
await build({ ...common, entryPoints: ["src/lock.js"], format: "esm", platform: "node", outfile: engine });
const { lockText } = await import(engine);
rmSync(engine, { force: true });

// A new version of a script or a style has a new address, so that nobody mixes an old one with a new page.
const mark = createHash("sha256");
for (const file of ["worker.js", "site.js", "lang.js", "seal.js", "site.css"]) mark.update(readFileSync(`dist/${file}`));
const tag = mark.digest("hex").slice(0, 10);

const version = readFileSync("../Cargo.toml", "utf8").match(/^version = "(.+)"/m)[1], date = new Date().toISOString().slice(0, 10);
const bench = JSON.parse(readFileSync("../bench/results.json", "utf8"));
for (const { code, t } of all) {
  const lines = (await lockText(t.see.sample)).trim().split("\n"), example = [lines[0], ...lines.slice(-12)].join("\n");
  const dir = code === "en" ? "dist" : `dist/${code}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, page({ code, t, all, base, version, bench, example, date, tag }));
}
writeFileSync("dist/llms.txt", llms(all[0].t, { version, bench, all, date }));
const pages = all.map(({ code }) => [code, code === "en" ? SITE : `${SITE}${code}/`]);
writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(([, url]) => `<url><loc>${url}</loc><lastmod>${date}</lastmod>${pages.map(([code, other]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${other}"/>`).join("")}<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>${["home", "choose", "working", "locked", "open", "key"].map((name) => `<image:image><image:loc>${SITE}shots/${name}.webp</image:loc></image:image>`).join("")}</url>`).join("\n")}
</urlset>
`);
cpSync("../assets/social.png", "dist/social.png");
cpSync("src/shots", "dist/shots", { recursive: true });
for (const file of ["icon.png", "fonts"]) cpSync(ui + file, `dist/${file}`, { recursive: true });
