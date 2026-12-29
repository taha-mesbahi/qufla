// The page of the extension for email, in every language. The star at the top really locks a message, with or without the extension.
import { AUTHOR, CODE, SITE, esc, foot, head, home, play, shot, top } from "./parts.mjs";

export const MAIL_SHOTS = ["encrypted-email-star", "encrypted-email-write", "encrypted-email-password", "encrypted-email-read"];
/** Until a shop has accepted the extension, its button leads to the way to install it by hand. */
export const shop = (shops, browser) => shops[browser] || `${CODE}/tree/main/mail#install`;
export const mailPath = (code, m) => `${home(code)}${m.slug}/`;

export default function mail({ code, t, m, all, mails, base, tag, date, version, shops, cell, book }) {
  const path = mailPath(code, m), url = SITE + path, versions = all.map((l) => [l.code, mailPath(l.code, mails[l.code])]);
  const data = [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": `${SITE}#mail`, name: "Qufla for email", url, description: m.description,
      applicationCategory: "BrowserApplication", applicationSubCategory: "Email encryption", operatingSystem: "Chrome, Edge, Brave, Opera, Firefox", softwareVersion: version,
      isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, installUrl: shop(shops, "chrome"), license: "https://opensource.org/license/mit",
      image: `${SITE}icon.png`, screenshot: MAIL_SHOTS.map((name) => `${SITE}shots/${name}.webp`), featureList: m.steps.items.map((s) => s.h3), isPartOf: { "@id": `${SITE}#site` }, author: AUTHOR, inLanguage: code, dateModified: date,
    },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Qufla", item: SITE + home(code) }, { "@type": "ListItem", position: 2, name: m.h1, item: url }] },
    { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: code, mainEntity: m.faq.items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];
  const list = (items) => `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
  return `${head({ code, title: m.title, description: m.description, path, versions, base, tag, data })}
${top({ code, t, all, versions, base, tag, here: base + home(code) })}
<main id="content" class="mail">
<section class="hero">
  <div class="say">
    <h1>${esc(m.h1)}</h1>
    <p class="lead">${esc(m.lead)}</p>
    <p class="acts"><a class="button big" href="#add">${esc(m.add)}</a><a class="button big soft" href="${CODE}/tree/main/mail">${esc(t.nav.code)}</a></p>
    <p class="quiet">${esc(m.note)}</p>
  </div>
  ${play(t, { drop: m.drop, stays: m.stays, letter: m.write })}
</section>

<section class="how">
  <h2>${esc(m.steps.h2)}</h2>
  <div class="story">
    <div class="screens">${MAIL_SHOTS.map((name, i) => shot(base, name, m.steps.items[i].alt)).join("")}</div>
    <ol class="steps">${m.steps.items.map((step) => `<li><h3>${esc(step.h3)}</h3><p>${esc(step.p)}</p></li>`).join("")}</ol>
  </div>
</section>

<section class="envelope">
  <div class="text"><h2>${esc(m.seen.h2)}</h2><p>${esc(m.seen.p)}</p></div>
  <div class="letter">
    <div class="outside"><h3>${esc(m.seen.open)}</h3>${list(m.seen.openItems)}</div>
    <div class="inside"><svg aria-hidden="true"><use href="#shut"/></svg><h3>${esc(m.seen.locked)}</h3>${list(m.seen.lockedItems)}</div>
  </div>
</section>

<section class="compare">
  <div class="text"><h2>${esc(m.compare.h2)}</h2><p>${esc(m.compare.p)}</p></div>
  <div class="scroll" role="region" tabindex="0" aria-label="${esc(m.compare.h2)}"><table>
    <thead><tr><td></td>${m.compare.names.map((name) => `<th scope="col"><bdi>${esc(name)}</bdi></th>`).join("")}</tr></thead>
    <tbody>${m.compare.rows.map(([label, cells]) => `<tr><th scope="row">${esc(label)}</th>${cells.map(cell).join("")}</tr>`).join("")}</tbody>
  </table></div>
  <p class="quiet">${esc(m.compare.note)}</p>
</section>

<section class="anywhere">
  <div class="text"><h2>${esc(m.anywhere.h2)}</h2><p>${esc(m.anywhere.p1)}</p><p>${esc(m.anywhere.p2)}</p></div>
</section>

<section class="faq">
  <h2>${esc(m.faq.h2)}</h2>
  <div>${m.faq.items.map(({ q, a }, i) => `<details${i ? "" : " open"}><summary><h3>${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join("")}</div>
</section>

<section class="get" id="add">
  <svg class="mark" aria-hidden="true"><use href="#shut"/></svg>
  <h2>${esc(m.get.h2)}</h2>
  <ul class="three"><li><a href="${shop(shops, "chrome")}"><b>Chrome</b><span>${esc(m.get.chrome)}</span></a></li><li><a href="${shop(shops, "firefox")}"><b>Firefox</b><span>${esc(m.get.firefox)}</span></a></li><li><a href="${base}${home(code)}#get"><b>${esc(m.get.appName)}</b><span>${esc(m.get.app)}</span></a></li></ul>
</section>
</main>

${foot({ t, all, base, tag, book, scripts: ["seal.js", "tool.js", "site.js"] })}`;
}
