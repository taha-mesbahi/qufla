// One guide: a question people search for, answered in full, with the star at hand when it is the answer.
import { AUTHOR, RELEASE, SITE, esc, foot, head, home, play, shot, top } from "./parts.mjs";

/** The day a guide first appeared, when it is not the first day of the site. */
const FIRST = { confidential: "2026-12-29", secret: "2026-12-29", companies: "2026-12-29" };

export const where = (code, guide) => `${home(code)}${guide.slug}/`;

export default function guide({ code, t, all, base, tag, date, checked, book, books, guide, mail }) {
  // {mail} is the page about email.
  const at = (id) => id === "mail" ? `${base}${home(code)}${mail.slug}/` : base + where(code, book.guides.find((g) => g.id === id)), path = where(code, guide), url = SITE + path;
  // **bold**, [words](address), and {id} for the address of another guide.
  const rich = (text) => esc(text).replace(/\{(\w+)\}/g, (_, id) => at(id)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
  const block = (b) => (typeof b === "string" ? `<p>${rich(b)}</p>` : b.code ? `<pre dir="ltr">${esc(b.code)}</pre>` : `<${b.ol ? "ol" : "ul"}>${(b.ol ?? b.ul).map((item) => `<li>${rich(item)}</li>`).join("")}</${b.ol ? "ol" : "ul"}>`);
  const versions = Object.entries(books).map(([other, { guides }]) => [other, where(other, guides.find((g) => g.id === guide.id))]);
  const day = new Date(checked).toLocaleDateString(code === "ar" ? "ar-u-nu-latn" : code, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const others = book.guides.filter((g) => g !== guide);
  const data = [
    {
      "@context": "https://schema.org", "@type": "TechArticle", headline: guide.h1, description: guide.description, inLanguage: code, url, mainEntityOfPage: url,
      image: [`${SITE}social/${code}.jpg`], author: AUTHOR, publisher: AUTHOR, datePublished: FIRST[guide.id] ?? "2026-12-24", dateModified: date, about: { "@id": `${SITE}#app` }, isPartOf: { "@id": `${SITE}#site` },
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: "Qufla", item: SITE + home(code) }, { "@type": "ListItem", position: 2, name: guide.h1, item: url }],
    },
  ];
  return `${head({ code, title: guide.title, description: guide.description, path, versions, base, tag, data, kind: "article" })}
${top({ code, t, all, versions, base, tag, here: base + home(code) })}
<main id="content">
<article class="guide">
  <div class="opening${guide.tool ? "" : " still-shot"}">
    <div class="say">
      <h1>${esc(guide.h1)}</h1>
      <p class="lead">${esc(guide.lead)}</p>
${guide.tool ? "" : `      <p class="acts">${guide.cta ? `<a class="button big" href="${guide.cta[1]}">${esc(guide.cta[0])}</a><a class="button big soft" href="${at("mail")}">${esc(mail.h1)}</a>` : `<a class="button big" id="cta" href="${RELEASE}">${esc(book.download)}</a>`}</p>\n`}    </div>
    ${guide.tool ? play(t, { drop: guide.drop, stays: guide.stays || t.hero.stays, only: guide.id === "open" ? book.not : "" }) : shot(base, guide.shot, guide.alt ?? t.how.steps[guide.shot === "password-and-hint" ? 1 : 2].alt, true)}
  </div>
${guide.sections.map((s) => `  <section>\n    <h2>${esc(s.h2)}</h2>\n    <div>${s.blocks.map(block).join("")}</div>\n  </section>`).join("\n")}
  <p class="quiet signed">${esc(book.updated).replace("{date}", `<time datetime="${checked}">${day}</time>`)}</p>
</article>
<aside class="guides">
  <h2>${esc(book.more)}</h2>
  <ul>${others.map((g) => `<li><a href="${base}${where(code, g)}"><h3>${esc(g.h1)}</h3><p>${esc(g.teaser)}</p></a></li>`).join("")}</ul>
</aside>
</main>

${foot({ t, all, base, tag, book, post: { path: `${home(code)}${mail.slug}/`, name: mail.h1 }, scripts: guide.tool ? ["seal.js", "tool.js"] : ["tool.js"] })}`;
}
