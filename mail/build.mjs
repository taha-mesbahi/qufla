// Puts the extension together in dist/chrome (Chrome, Edge, Brave, Opera) and dist/firefox, and one zip of each for the shops.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { pack } from "./pack.mjs";
import { star } from "../web/src/star.mjs";

const here = import.meta.dirname, ui = join(here, "../app/ui"), src = join(here, "src"), dist = join(here, "dist");
const { version } = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));
const KEYHOLE = "M-13.3 4A30 30 0 1 1 13.3 4L24 41Q26 48 19 48H-19Q-26 48 -24 41Z";
const shapes = [...star(100, 0, "ink").matchAll(/fill="(.+?)".*?d="(.+?)"/g)].map(([, color, d]) => [color, d]).concat([["#3fdc7c", KEYHOLE]]);
const LONG = { es: "es", fr: "fr", ar: "ar", de: "de", ja: "ja", pt: "pt_BR", zh: "zh_CN", en: "en" };

/** The mail services where the star shows by itself. Everywhere else, it needs a click on the button of the toolbar. */
const MAILS = ["https://mail.google.com/*", "https://outlook.live.com/*", "https://outlook.office.com/*", "https://outlook.office365.com/*", "https://outlook.cloud.microsoft/*", "https://mail.yahoo.com/*"];
const icons = { 16: "icons/16.png", 32: "icons/32.png", 48: "icons/48.png", 128: "icons/128.png" };
const manifest = {
  manifest_version: 3,
  name: "__MSG_appName__",
  short_name: "Qufla",
  version,
  description: "__MSG_appDescription__",
  default_locale: "en",
  homepage_url: "https://taha-mesbahi.github.io/qufla/",
  icons,
  action: { default_popup: "popup.html", default_icon: icons, default_title: "Qufla" },
  options_ui: { page: "people.html", open_in_tab: true },
  permissions: ["storage", "activeTab", "scripting"],
  content_scripts: [{ matches: MAILS, js: ["content.js"], all_frames: true, run_at: "document_idle" }],
  web_accessible_resources: [{ resources: ["panel.html"], matches: MAILS }],
  commands: { write: { suggested_key: { default: "Alt+Shift+Q" }, description: "__MSG_write__" } },
  // Text never becomes code: only ask.js may start a script, and only the worker. Nothing may leave either: these pages are not allowed to connect to any server, not even to the website of Qufla.
  content_security_policy: { extension_pages: "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; frame-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; require-trusted-types-for 'script'; trusted-types qufla" },
};
const browsers = {
  chrome: { ...manifest, storage: { managed_schema: "company.json" }, minimum_chrome_version: "116", background: { service_worker: "background.js", type: "module" } },
  firefox: { ...manifest, background: { scripts: ["background.js"], type: "module" }, browser_specific_settings: { gecko: { id: "mail@qufla.taha-mesbahi.github.io", strict_min_version: "142.0", data_collection_permissions: { required: ["none"] } } } },
};

rmSync(dist, { recursive: true, force: true });
const common = { bundle: true, minify: false, target: "es2022", legalComments: "none", loader: { ".txt": "text", ".woff2": "copy" }, nodePaths: [join(here, "node_modules")] };
const words = Object.fromEntries(readdirSync(join(here, "words")).map((file) => [file.slice(0, -5), JSON.parse(readFileSync(join(here, "words", file), "utf8"))]));
for (const [code, text] of Object.entries(words)) {
  const missing = Object.keys(words.en).filter((name) => !text[name]), extra = Object.keys(text).filter((name) => !words.en[name]);
  if (missing.length || extra.length) throw new Error(`words/${code}.json: missing ${missing}, unknown ${extra}`);
  for (const name in text) for (const slot of ["$1", "$2"]) if (text[name].includes(slot) !== words.en[name].includes(slot)) throw new Error(`words/${code}.json: ${name} and ${slot}`);
  if (text.appName.length > 75 || text.appDescription.length > 132) throw new Error(`words/${code}.json: the shops accept 75 and 132 characters, not ${text.appName.length} and ${text.appDescription.length}`);
}
for (const [browser, facts] of Object.entries(browsers)) {
  const out = join(dist, browser);
  mkdirSync(join(out, "icons"), { recursive: true });
  await build({ ...common, minify: true, legalComments: "linked", entryPoints: [join(src, "worker.js")], format: "iife", outfile: join(out, "worker.js") });
  await build({ ...common, entryPoints: [join(src, "content.js")], format: "iife", outfile: join(out, "content.js"), define: { STAR: JSON.stringify(shapes) } });
  await build({ ...common, bundle: false, loader: {}, nodePaths: undefined, entryPoints: ["words.js", "panel.js", "popup.js", "people.js", "welcome.js"].map((file) => join(src, file)).concat(join(ui, "seal.js")), outdir: out, entryNames: "[name]" });
  await build({ ...common, entryPoints: [join(src, "ask.js")], format: "iife", outfile: join(out, "ask.js") });
  await build({ ...common, entryPoints: [join(src, "background.js")], format: "esm", outfile: join(out, "background.js") });
  for (const file of ["common.css", "panel.css", "popup.css", "people.css", "welcome.css", "panel.html", "popup.html", "people.html", "welcome.html"]) cpSync(join(src, file), join(out, file));
  cpSync(join(ui, "fonts"), join(out, "fonts"), { recursive: true });
  cpSync(join(here, "icons"), join(out, "icons"), { recursive: true });
  writeFileSync(join(out, "star.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-110 -110 220 220"><symbol id="star" viewBox="-110 -110 220 220" overflow="visible" x="-110" y="-110" width="220" height="220">${shapes.map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join("")}</symbol><use href="#star"/></svg>\n`);
  for (const [code, text] of Object.entries(words)) {
    const folder = join(out, "_locales", LONG[code]);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "messages.json"), JSON.stringify(Object.fromEntries(Object.entries(text).map(([name, message]) => [name, { message }])), null, 1));
  }
  writeFileSync(join(out, "manifest.json"), JSON.stringify(facts, null, 2));
  if (browser === "chrome") cpSync(join(here, "company.json"), join(out, "company.json"));
  pack(out, join(dist, `qufla-mail-${browser}.zip`));
}
console.log(`Qufla Mail ${version}: ${Object.keys(words).length} languages`);
