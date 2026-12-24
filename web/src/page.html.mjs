// The page, for one language. Everything a visitor or a machine reads is here as plain HTML; scripts only move it.
import { star } from "./star.mjs";

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SITE = "https://taha-mesbahi.github.io/qufla/";
const CODE = "https://github.com/taha-mesbahi/qufla";
const RELEASE = `${CODE}/releases/latest`;
const PASSWORDS = ["marseille13", "Password2026!", "travel-humor-build-actress-patrol-peanut-bicycle-measure-thing-panda"];
const SECONDS = [["qufla", "Qufla"], ["age", "age 1.4"], ["rage", "rage 0.13"], ["gpg", "GnuPG 2.4"], ["7-Zip", "7-Zip 23"]];

export default function page({ code, t, all, base, version, bench, example, date, tag }) {
  const url = code === "en" ? SITE : `${SITE}${code}/`;
  const rtl = code === "ar";
  const number = (n) => n.toLocaleString(code === "ar" ? "en" : code, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const shot = (name, alt, eager) =>
    `<img src="${base}shots/${name}.webp" srcset="${base}shots/${name}-small.webp 440w, ${base}shots/${name}.webp 880w" sizes="(max-width: 860px) 72vw, 400px" width="440" height="700" alt="${esc(alt)}"${eager ? "" : ' loading="lazy"'} decoding="async">`;
  const seconds = (tool, how) => bench.results.find((r) => r.tool === `${tool}, with a ${how}`)?.lock_s;
  const race = (how) => SECONDS.map(([tool, name]) => [name, seconds(tool, how)]).filter(([, s]) => s)
    .map(([name, s]) => `<li data-seconds="${s}"><span class="tool"><bdi dir="ltr">${name}</bdi></span><i></i><b><bdi dir="ltr">${number(s)} s</bdi></b></li>`).join("");
  const cell = (value) => {
    const [kind, note] = [value.slice(0, 1), value.slice(2)];
    if (value.startsWith(":")) return `<td>${esc(value.slice(1))}</td>`;
    const yes = kind === "y";
    return `<td class="${yes ? "yes" : "no"}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${yes ? "M4 10.5 8.4 15 16 6" : "M5 10H15"}"/></svg><span${note ? ' class="quiet"' : ""}>${esc(yes ? t.compare.yes : t.compare.no)}</span>${note ? `<small>${esc(note)}</small>` : ""}</td>`;
  };
  const data = [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": `${SITE}#app`, name: "Qufla", alternateName: "قفل", url, description: t.description,
      applicationCategory: "SecurityApplication", applicationSubCategory: "File encryption", operatingSystem: "macOS 14 or later, Windows, Linux", softwareVersion: version,
      isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, downloadUrl: RELEASE, releaseNotes: `${CODE}/releases`, codeRepository: CODE,
      license: ["https://opensource.org/license/mit", "https://www.apache.org/licenses/LICENSE-2.0"], image: `${SITE}icon.png`,
      screenshot: ["home", "choose", "working", "locked", "open", "key"].map((name) => `${SITE}shots/${name}.webp`),
      featureList: [...t.how.steps.map((s) => s.h3), t.link.h2, t.touch.h2, t.wall.h2, ...t.security.facts.map((f) => f.h3)],
      author: { "@type": "Person", name: "Taha Mesbahi", url: "https://github.com/taha-mesbahi" }, inLanguage: code, dateModified: date,
    },
    { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: code, mainEntity: t.faq.items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@context": "https://schema.org", "@type": "HowTo", inLanguage: code, name: t.how.h2, step: t.how.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.h3, text: s.p })) },
  ];
  const languages = all.map((l) => `<a href="${base}${l.code === "en" ? "" : `${l.code}/`}" hreflang="${l.code}" lang="${l.code}"${l.code === code ? ' aria-current="page"' : ""}>${l.t.name}</a>`).join("");
  // What the scripts need to say, in this language.
  const say = { ...t.tool, ready: t.lock.ready, ctaFor: t.hero.ctaFor };

  return `<!doctype html>
<html lang="${code}"${rtl ? ' dir="rtl"' : ""}${code === "en" ? ` data-languages="${all.map((l) => l.code).join(" ")}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<title>${esc(t.title)}</title>
<meta name="description" content="${esc(t.description)}">
<link rel="canonical" href="${url}">
${all.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${SITE}${l.code === "en" ? "" : `${l.code}/`}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${SITE}">
<link rel="alternate" type="text/markdown" title="Qufla for language models" href="${base}llms.txt">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Qufla">
<meta property="og:title" content="${esc(t.title)}">
<meta property="og:description" content="${esc(t.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}social.png">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="640">
<meta property="og:locale" content="${{ en: "en_US", fr: "fr_FR", ar: "ar_AR", es: "es_ES", pt: "pt_BR", de: "de_DE", zh: "zh_CN", ja: "ja_JP" }[code]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#d9f8e4">
<link rel="icon" href="${base}icon.png">
<link rel="apple-touch-icon" href="${base}icon.png">
<link rel="preload" href="${base}fonts/readex-pro${rtl ? "-arabic" : ""}.woff2" as="font" type="font/woff2" crossorigin>
<script src="${base}lang.js?v=${tag}"></script>
<link rel="stylesheet" href="${base}site.css?v=${tag}">
<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
</head>
<body data-mode="home" data-worker="${base}worker.js?v=${tag}">
<svg class="defs" width="0" height="0" aria-hidden="true"><defs>
<symbol id="shut" viewBox="-110 -110 220 220">${star(100, 0, "ink")}<path fill="#3fdc7c" d="M-13.3 4A30 30 0 1 1 13.3 4L24 41Q26 48 19 48H-19Q-26 48 -24 41Z"/></symbol>
<symbol id="ajar" viewBox="-130 -130 260 260">${star(100, 0.36, "mint", 16)}</symbol>
<symbol id="half-a" viewBox="-110 -110 220 220">${star(100, 0, "mint", 0, [5, 6, 7, 0])}</symbol>
<symbol id="half-b" viewBox="-110 -110 220 220">${star(100, 0, "green", 0, [1, 2, 3, 4])}</symbol>
</defs></svg>
<a class="skip" href="#content">${esc(t.skip)}</a>
<header class="top">
  <a class="brand" href="${base}${code === "en" ? "" : `${code}/`}"><svg id="progress" viewBox="-110 -110 220 220" aria-hidden="true">${star(100, 0.3, "flat", 6)}</svg>Qufla</a>
  <nav aria-label="Qufla"><a href="#how">${esc(t.nav.how)}</a><a href="#compare">${esc(t.nav.compare)}</a><a href="#speed">${esc(t.nav.speed)}</a><a href="#faq">${esc(t.nav.faq)}</a></nav>
  <details class="languages"><summary aria-label="${esc(t.language)}">${t.name}</summary><div>${languages}</div></details>
  <a class="button" href="#get">${esc(t.nav.download)}</a>
</header>

<main id="content">
<section class="hero">
  <div class="say home-only">
    <h1>${esc(t.hero.h1)}</h1>
    <p class="lead">${esc(t.hero.lead)}</p>
    <p class="acts"><a class="button big" id="cta" href="${RELEASE}">${esc(t.hero.cta)}</a><a class="button big soft" href="${CODE}">${esc(t.nav.code)}</a></p>
    <p class="quiet">${esc(t.hero.note)}</p>
  </div>
  <div class="say lock-only">
    <h1>${esc(t.lock.title)}</h1>
    <p class="lead">${esc(t.lock.p)}</p>
    <h2>${esc(t.lock.check)}</h2>
    <p>${esc(t.lock.call)}</p>
    <ol class="words" id="words" dir="ltr"></ol>
  </div>
  <div class="play" id="play">
    <label class="target" id="seal" for="file"><canvas aria-hidden="true"></canvas><svg class="still" aria-hidden="true"><use href="#ajar"/></svg><output id="percent"></output></label>
    <input type="file" id="file" aria-describedby="hint">
    <div class="ask" id="ask"><p id="hint"><span class="home-only">${esc(t.hero.drop)}</span></p><label class="button soft" for="file">${esc(t.hero.choose)}</label><p class="quiet">${esc(t.hero.stays)}</p></div>
    <div class="panel" id="panel" hidden aria-live="polite">
      <p id="state"></p>
      <div class="secret" id="secret" hidden><code id="made" dir="ltr"></code><button class="button" id="copy">${esc(t.tool.copy)}</button></div>
      <p class="quiet" id="keep" hidden>${esc(t.tool.keep)}</p>
      <form id="opening" hidden><label for="typed">${esc(t.tool.password)}</label><input id="typed" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr"><button class="button">${esc(t.tool.open)}</button></form>
      <p class="acts"><a class="button" id="save" hidden></a><button class="button soft" id="again" hidden>${esc(t.tool.again)}</button></p>
    </div>
    <p class="wrong" id="wrong" role="alert"></p>
    <p class="wrong" id="broken" hidden>${esc(t.lock.broken)}</p>
  </div>
</section>

<div class="home-only">
<section class="scene copies" data-scene="3">
  <div class="pin">
    <h2>${esc(t.copies.h2)}</h2>
    <div class="stage" aria-hidden="true">
      <div class="sheet first"><b></b><b></b><b></b></div>
      ${t.copies.places.map((place) => `<div class="copy"><div class="sheet"><b></b><b></b><b></b></div><svg><use href="#shut"/></svg><span>${esc(place)}</span></div>`).join("")}
    </div>
    <ol class="caps">${t.copies.caps.map((cap) => `<li>${esc(cap)}</li>`).join("")}</ol>
  </div>
</section>

<section class="see">
  <div class="text"><h2>${esc(t.see.h2)}</h2><p>${esc(t.see.p)}</p></div>
  <div class="live">
    <label for="words-in">${esc(t.see.label)}</label>
    <textarea id="words-in" rows="2" maxlength="200" spellcheck="false">${esc(t.see.sample)}</textarea>
    <p class="arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4V19M5 13L12 20L19 13"/></svg></p>
    <p class="label" id="out-label">${esc(t.see.out)}</p>
    <pre id="words-out" dir="ltr" role="region" tabindex="0" aria-labelledby="out-label">${esc(example)}</pre>
    <p class="quiet">${esc(t.see.after)}</p>
  </div>
</section>

<section class="ways">
  <h2>${esc(t.ways.h2)}</h2>
  <ol>${t.ways.items.map((item, i) => `<li><div class="paper p${i}" aria-hidden="true"><i></i><b></b><b></b><b></b><svg><use href="#shut"/></svg></div><div><h3>${esc(item.h3)}</h3><p>${esc(item.p)}</p></div></li>`).join("")}</ol>
</section>

<section class="how" id="how">
  <h2>${esc(t.how.h2)}</h2>
  <div class="story">
    <div class="screens">${["home", "choose", "working", "locked", "open"].map((name, i) => shot(name, t.how.steps[i].alt)).join("")}</div>
    <ol class="steps">${t.how.steps.map((step) => `<li><h3>${esc(step.h3)}</h3><p>${esc(step.p)}</p></li>`).join("")}</ol>
  </div>
</section>

<section class="link">
  <div class="text"><h2>${esc(t.link.h2)}</h2><p>${esc(t.link.p1)}</p><p>${esc(t.link.p2)}</p></div>
  <div class="trip">
    <div class="road" aria-hidden="true"><i class="desk"></i><i class="desk"></i><svg class="lock"><use href="#ajar"/></svg><div class="sheet"><b></b><b></b><b></b></div><svg class="sealed"><use href="#shut"/></svg></div>
    <ol><li>${esc(t.link.a)}</li><li>${esc(t.link.b)}</li><li>${esc(t.link.c)}</li></ol>
  </div>
  ${shot("key", t.link.alt)}
</section>

<section class="guess">
  <div class="text"><h2>${esc(t.guess.h2)}</h2><p>${esc(t.guess.p)}</p></div>
  <ol>${t.guess.rows.map((row, i) => `<li><code dir="ltr">${PASSWORDS[i].replaceAll("-", "-<wbr>")}</code><i></i><p><b>${esc(row.time)}</b> <span>${esc(row.verdict)}</span></p></li>`).join("")}</ol>
  <p class="picture">${esc(t.guess.image)}</p>
</section>

<section class="scene touch" data-scene="1">
  <div class="pin">
    <div class="halves" aria-hidden="true"><svg><use href="#half-a"/></svg><svg><use href="#half-b"/></svg><svg class="whole"><use href="#shut"/></svg><span>${esc(t.touch.know)}</span><span>${esc(t.touch.are)}</span></div>
    <div class="text"><h2>${esc(t.touch.h2)}</h2><p>${esc(t.touch.p1)}</p><p>${esc(t.touch.p2)}</p><p class="quiet">${esc(t.touch.note)}</p></div>
  </div>
</section>

<section class="speed" id="speed">
  <div class="text"><h2>${esc(t.speed.h2)}</h2><p>${esc(t.speed.p)}</p></div>
  <div class="race"><h3>${esc(t.speed.person)}</h3><ol>${race("lock")}</ol><h3>${esc(t.speed.password)}</h3><ol>${race("password")}</ol><p><button class="button soft" id="rerun">${esc(t.speed.again)}</button></p><p class="quiet">${esc(t.speed.note)}</p></div>
</section>

<div class="dark">
<section class="scene wall" data-scene="3">
  <div class="pin"><canvas id="wall" aria-hidden="true"></canvas><div class="over"><h2>${esc(t.wall.h2)}</h2><ol class="caps">${t.wall.caps.map((cap) => `<li>${esc(cap)}</li>`).join("")}</ol></div></div>
</section>
<section class="security" id="security">
  <div class="text"><h2>${esc(t.security.h2)}</h2><p>${esc(t.security.p)}</p></div>
  <dl>${t.security.facts.map((fact) => `<div><dt>${esc(fact.h3)}</dt><dd>${esc(fact.p)}</dd></div>`).join("")}</dl>
  <p class="honest">${esc(t.security.honest)} <a href="${CODE}/blob/main/SECURITY.md">${esc(t.security.link)}</a></p>
</section>
</div>

<section class="compare" id="compare">
  <div class="text"><h2>${esc(t.compare.h2)}</h2><p>${esc(t.compare.p)}</p></div>
  <div class="scroll" role="region" tabindex="0" aria-label="${esc(t.compare.h2)}"><table>
    <thead><tr><td></td>${["Qufla", "Encrypto", "7-Zip", t.compare.zip, "GnuPG"].map((name) => `<th scope="col"><bdi>${esc(name)}</bdi></th>`).join("")}</tr></thead>
    <tbody>${t.compare.rows.map(([label, cells]) => `<tr><th scope="row">${esc(label)}</th>${cells.map(cell).join("")}</tr>`).join("")}</tbody>
  </table></div>
  <p class="quiet">${esc(t.compare.note)}</p>
</section>

<section class="faq" id="faq">
  <h2>${esc(t.faq.h2)}</h2>
  <div>${t.faq.items.map(({ q, a }, i) => `<details${i ? "" : " open"}><summary><h3>${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join("")}</div>
</section>

<section class="get" id="get">
  <svg class="mark" aria-hidden="true"><use href="#shut"/></svg>
  <h2>${esc(t.get.h2)}</h2>
  <ul>${[["mac", "Mac"], ["windows", "Windows"], ["linux", "Linux"]].map(([id, name]) => `<li><a href="${RELEASE}" data-os="${id}"><b>${name}</b><span>${esc(t.get[id])}</span></a></li>`).join("")}</ul>
  <p>${esc(t.get.cli)}</p>
  <pre dir="ltr">cargo install --git ${CODE} qufla</pre>
</section>
</div>
</main>

<footer>
  <p>${esc(t.footer.by)} <a href="https://github.com/taha-mesbahi" rel="author">Taha Mesbahi</a></p>
  <p>${esc(t.footer.name)}</p>
  <nav aria-label="${esc(t.language)}">${languages}</nav>
  <p class="quiet"><a href="${CODE}">GitHub</a> <a href="${CODE}/blob/main/SECURITY.md">Security</a> <a href="${base}llms.txt">llms.txt</a></p>
</footer>
<script type="application/json" id="say">${JSON.stringify(say).replace(/</g, "\\u003c")}</script>
<script src="${base}seal.js?v=${tag}" defer></script>
<script src="${base}site.js?v=${tag}" defer></script>
</body>
</html>
`;
}
