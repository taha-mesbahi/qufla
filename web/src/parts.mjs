// What every page of the site shares: the head, the header, the star and the footer.
import { star } from "./star.mjs";

export const SITE = "https://taha-mesbahi.github.io/qufla/";
export const CODE = "https://github.com/taha-mesbahi/qufla";
export const RELEASE = `${CODE}/releases/latest`;
/** These names stay the same in every version, so that a link always gives the latest one. */
export const FILES = { mac: "Qufla-mac.dmg", windows: "Qufla-windows.exe", linux: "Qufla-linux.AppImage", deb: "Qufla-linux.deb" };
export const AUTHOR = { "@type": "Person", name: "Taha Mesbahi", url: "https://github.com/taha-mesbahi", sameAs: ["https://github.com/taha-mesbahi"] };
export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const home = (code) => (code === "en" ? "" : `${code}/`);
const LOCALE = { en: "en_US", fr: "fr_FR", ar: "ar_AR", es: "es_ES", pt: "pt_BR", de: "de_DE", zh: "zh_CN", ja: "ja_JP" };

export const shot = (base, name, alt, eager) =>
  `<img src="${base}shots/${name}.webp" srcset="${base}shots/${name}-small.webp 440w, ${base}shots/${name}.webp 880w" sizes="(max-width: 860px) 72vw, 400px" width="440" height="700" alt="${esc(alt)}"${eager ? "" : ' loading="lazy"'} decoding="async">`;

/** `versions` lists the same page in other languages, as [code, path]. */
export function head({ code, title, description, path, versions, base, tag, data, kind = "website", redirect = "", index = true }) {
  const url = SITE + path, rtl = code === "ar";
  return `<!doctype html>
<html lang="${code}"${rtl ? ' dir="rtl"' : ""}${redirect && ` data-languages="${redirect}"`}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${url}">
${versions.map(([other, to]) => `<link rel="alternate" hreflang="${other}" href="${SITE}${to}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${SITE}${versions[0][1]}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="author" content="Taha Mesbahi">
<meta property="og:type" content="${kind}">
<meta property="og:site_name" content="Qufla">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}social/${code}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta property="og:locale" content="${LOCALE[code]}">
${versions.filter(([other]) => other !== code).map(([other]) => `<meta property="og:locale:alternate" content="${LOCALE[other]}">`).join("\n")}
<meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#d9f8e4">
<link rel="icon" href="${base}icon.png">
<link rel="apple-touch-icon" href="${base}icon.png">
<link rel="preload" href="${base}fonts/readex-pro${rtl ? "-arabic" : ""}.woff2" as="font" type="font/woff2" crossorigin>
<script src="${base}lang.js?v=${tag}"></script>
<link rel="stylesheet" href="${base}site.css?v=${tag}">
${data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>\n` : ""}</head>`;
}

/** One cell of a comparison: "y" or "n", with a note after ":", or only a note. */
export const cells = (t) => (value) => {
  const [kind, note] = [value.slice(0, 1), value.slice(2)];
  if (value.startsWith(":")) return `<td>${esc(value.slice(1))}</td>`;
  const yes = kind === "y";
  return `<td class="${yes ? "yes" : "no"}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${yes ? "M4 10.5 8.4 15 16 6" : "M5 10H15"}"/></svg><span${note ? ' class="quiet"' : ""}>${esc(yes ? t.compare.yes : t.compare.no)}</span>${note ? `<small>${esc(note)}</small>` : ""}</td>`;
};

/** The start of the body, up to the main content. `here` is what comes before "#how" in the menu. */
export function top({ code, t, all, versions, base, tag, here = "" }) {
  const names = Object.fromEntries(all.map((l) => [l.code, l.t.name]));
  return `<body data-mode="home" data-worker="${base}worker.js?v=${tag}">
<svg class="defs" width="0" height="0" aria-hidden="true"><defs>
<symbol id="shut" viewBox="-110 -110 220 220">${star(100, 0, "ink")}<path fill="#3fdc7c" d="M-13.3 4A30 30 0 1 1 13.3 4L24 41Q26 48 19 48H-19Q-26 48 -24 41Z"/></symbol>
<symbol id="ajar" viewBox="-130 -130 260 260">${star(100, 0.36, "mint", 16)}</symbol>
<symbol id="half-a" viewBox="-110 -110 220 220">${star(100, 0, "mint", 0, [5, 6, 7, 0])}</symbol>
<symbol id="half-b" viewBox="-110 -110 220 220">${star(100, 0, "green", 0, [1, 2, 3, 4])}</symbol>
</defs></svg>
<a class="skip" href="#content">${esc(t.skip)}</a>
<header class="top">
  <a class="brand" href="${base}${home(code)}"><svg id="progress" viewBox="-110 -110 220 220" aria-hidden="true">${star(100, 0.3, "flat", 6)}</svg>Qufla</a>
  <nav aria-label="Qufla"><a href="${here}#how">${esc(t.nav.how)}</a><a href="${here}#compare">${esc(t.nav.compare)}</a><a href="${here}#speed">${esc(t.nav.speed)}</a><a href="${here}#faq">${esc(t.nav.faq)}</a></nav>
  <details class="languages"><summary aria-label="${esc(t.language)}">${t.name}</summary><div>${versions.map(([other, to]) => `<a href="${base}${to}" hreflang="${other}" lang="${other}"${other === code ? ' aria-current="page"' : ""}>${names[other]}</a>`).join("")}</div></details>
  <a class="button" href="${here}#get">${esc(t.nav.download)}</a>
</header>
`;
}

/** The star that really locks and opens files. */
export const play = (t, { broken = "", drop = t.hero.drop, stays = t.hero.stays, only = "", letter = "" } = {}) => `<div class="play" id="play"${only && ` data-only="${esc(only)}"`}>
    <label class="target" id="seal" for="file"><canvas aria-hidden="true"></canvas><svg class="still" aria-hidden="true"><use href="#ajar"/></svg><output id="percent"></output></label>
    <input type="file" id="file" aria-describedby="hint">
    <div class="ask" id="ask"><p id="hint"><span class="home-only">${esc(drop)}</span></p><p class="acts">${letter ? `<button class="button home-only" id="write">${esc(letter)}</button>` : ""}<label class="button soft" for="file">${esc(t.hero.choose)}</label>${only || letter ? "" : `<button class="button soft home-only" id="write">${esc(t.note.write)}</button>`}</p><p class="quiet">${esc(stays)}</p></div>
    <div class="panel" id="panel" hidden aria-live="polite">
      <p id="state"></p>
      <form id="writing" hidden><textarea id="said" rows="4" maxlength="2600" spellcheck="false" aria-label="${esc(t.note.write)}" placeholder="${esc(t.note.place)}"></textarea><button class="button">${esc(t.note.lock)}</button></form>
      <p id="read" hidden></p>
      <button class="button big" id="copy-link" hidden>${esc(t.note.copyLink)}</button>
      <div class="secret" id="secret" hidden><code id="made" dir="ltr"></code><button class="button" id="copy">${esc(t.tool.copy)}</button></div>
      <p class="quiet" id="keep" hidden>${esc(t.tool.keep)}</p>
      <form id="opening" hidden><label for="typed">${esc(t.tool.password)}</label><input id="typed" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr"><button class="button">${esc(t.tool.open)}</button></form>
      <p class="acts"><a class="button" id="save" hidden></a><button class="button" id="copy-read" hidden>${esc(t.tool.copy)}</button><button class="button soft" id="again" hidden>${esc(t.tool.again)}</button></p>
    </div>
    <p class="wrong" id="wrong" role="alert"></p>${broken}
  </div>`;

/** The end of every page. */
export function foot({ t, all, base, tag, scripts, book, post }) {
  const say = { ...t.tool, ready: t.lock.ready, ctaFor: t.hero.ctaFor, note: t.note };
  return `<footer>
  <p>${esc(t.footer.by)} <a href="https://github.com/taha-mesbahi" rel="author">Taha Mesbahi</a></p>
  <p>${esc(t.footer.name)}</p>
${book || post ? `  <nav aria-label="${esc(book?.h2 ?? "Qufla")}">${post ? `<a href="${base}${post.path}">${esc(post.name)}</a>` : ""}${(book?.guides ?? []).map((g) => `<a href="${base}${home(book.code)}${g.slug}/">${esc(g.h1)}</a>`).join("")}</nav>\n` : ""}  <nav aria-label="${esc(t.language)}">${all.map((l) => `<a href="${base}${home(l.code)}" hreflang="${l.code}" lang="${l.code}">${l.t.name}</a>`).join("")}</nav>
  <p class="quiet"><a href="${CODE}">GitHub</a> <a href="${CODE}/blob/main/SECURITY.md">Security</a> <a href="${base}llms.txt">llms.txt</a></p>
</footer>
<script type="application/json" id="say">${JSON.stringify(say).replace(/</g, "\\u003c")}</script>
${scripts.map((name) => `<script src="${base}${name}?v=${tag}" defer></script>`).join("\n")}
</body>
</html>
`;
}
