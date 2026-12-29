// The first page, for one language. Everything a visitor or a machine reads is here as plain HTML; scripts only move it.
import { AUTHOR, CODE, FILES, RELEASE, SITE, esc, foot, head, home, play, shot, top } from "./parts.mjs";

const PASSWORDS = ["marseille13", "Password2026!", "travel-humor-build-actress-patrol-peanut-bicycle-measure-thing-panda"];
const SECONDS = [["qufla", "Qufla"], ["age", "age 1.4"], ["rage", "rage 0.13"], ["gpg", "GnuPG 2.4"], ["7-Zip", "7-Zip 23"]];

export default function page({ code, t, all, base, version, bench, example, date, tag, book }) {
  const path = home(code), url = SITE + path, versions = all.map((l) => [l.code, home(l.code)]);
  const number = (n) => n.toLocaleString(code === "ar" ? "en" : code, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const seconds = (tool, how) => bench.results.find((r) => r.tool === `${tool}, with a ${how}`)?.lock_s;
  const race = (how) => SECONDS.map(([tool, name]) => [name, seconds(tool, how)]).filter(([, s]) => s)
    .map(([name, s]) => `<li data-seconds="${s}"><span class="tool"><bdi dir="ltr">${name}</bdi></span><i></i><b><bdi dir="ltr">${number(s)} s</bdi></b></li>`).join("");
  const cell = (value) => {
    const [kind, note] = [value.slice(0, 1), value.slice(2)];
    if (value.startsWith(":")) return `<td>${esc(value.slice(1))}</td>`;
    const yes = kind === "y";
    return `<td class="${yes ? "yes" : "no"}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${yes ? "M4 10.5 8.4 15 16 6" : "M5 10H15"}"/></svg><span${note ? ' class="quiet"' : ""}>${esc(yes ? t.compare.yes : t.compare.no)}</span>${note ? `<small>${esc(note)}</small>` : ""}</td>`;
  };
  // Google no longer shows boxes for questions or steps, so the steps are plain HTML. The questions still help other engines.
  const data = [
    { "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE}#site`, name: "Qufla", url: SITE, inLanguage: all.map((l) => l.code), publisher: AUTHOR },
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": `${SITE}#app`, name: "Qufla", alternateName: "قفل", url, description: t.description,
      applicationCategory: "SecurityApplication", applicationSubCategory: "File encryption", operatingSystem: "macOS 14 or later, Windows, Linux", softwareVersion: version,
      isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, downloadUrl: RELEASE, releaseNotes: `${CODE}/releases`,
      license: "https://opensource.org/license/mit", image: `${SITE}icon.png`, sameAs: [CODE],
      screenshot: ["drop-files-to-encrypt", "password-and-hint", "encrypting-files", "encrypted-file", "decrypt-with-password", "lock-link", "secret-note", "look-inside"].map((name) => `${SITE}shots/${name}.webp`),
      featureList: [...t.how.steps.map((s) => s.h3), t.link.h2, t.note.h2, t.inside.h2, t.touch.h2, t.wall.h2, ...t.security.facts.map((f) => f.h3)],
      author: AUTHOR, inLanguage: code, dateModified: date,
    },
    { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: code, mainEntity: t.faq.items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];
  return `${head({ code, title: t.title, description: t.description, path, versions, base, tag, data, redirect: code === "en" ? all.map((l) => l.code).join(" ") : "" })}
${top({ code, t, all, versions, base, tag })}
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
  <div class="say note-only">
    <h1>${esc(t.note.title)}</h1>
    <p class="lead">${esc(t.note.p)}</p>
  </div>
  ${play(t, { broken: `\n    <p class="wrong" id="broken" hidden>${esc(t.lock.broken)}</p>` })}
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
    <div class="screens">${["drop-files-to-encrypt", "password-and-hint", "encrypting-files", "encrypted-file", "decrypt-with-password"].map((name, i) => shot(base, name, t.how.steps[i].alt)).join("")}</div>
    <ol class="steps">${t.how.steps.map((step) => `<li><h3>${esc(step.h3)}</h3><p>${esc(step.p)}</p></li>`).join("")}</ol>
  </div>
</section>

<section class="link">
  <div class="text"><h2>${esc(t.link.h2)}</h2><p>${esc(t.link.p1)}</p><p>${esc(t.link.p2)}</p></div>
  <div class="trip">
    <div class="road" aria-hidden="true"><i class="desk"></i><i class="desk"></i><svg class="lock"><use href="#ajar"/></svg><div class="sheet"><b></b><b></b><b></b></div><svg class="sealed"><use href="#shut"/></svg></div>
    <ol><li>${esc(t.link.a)}</li><li>${esc(t.link.b)}</li><li>${esc(t.link.c)}</li></ol>
  </div>
  ${shot(base, "lock-link", t.link.alt)}
</section>

<section class="pair">
  <article>${shot(base, "secret-note", t.note.alt)}<div><h2>${esc(t.note.h2)}</h2><p>${esc(t.note.p1)}</p><p>${esc(t.note.p2)}</p></div></article>
  <article>${shot(base, "look-inside", t.inside.alt)}<div><h2>${esc(t.inside.h2)}</h2><p>${esc(t.inside.p1)}</p><p>${esc(t.inside.p2)}</p></div></article>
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

${book ? `<section class="guides" id="guides">
  <h2>${esc(book.h2)}</h2>
  <ul>${book.guides.map((g) => `<li><a href="${base}${home(code)}${g.slug}/"><h3>${esc(g.h1)}</h3><p>${esc(g.teaser)}</p></a></li>`).join("")}</ul>
</section>

` : ""}<section class="faq" id="faq">
  <h2>${esc(t.faq.h2)}</h2>
  <div>${t.faq.items.map(({ q, a }, i) => `<details${i ? "" : " open"}><summary><h3>${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join("")}</div>
</section>

<section class="get" id="get">
  <svg class="mark" aria-hidden="true"><use href="#shut"/></svg>
  <h2>${esc(t.get.h2)}</h2>
  <ul>${[["mac", "Mac"], ["windows", "Windows"], ["linux", "Linux"], ["deb", "Debian, Ubuntu"]].map(([id, name]) => `<li><a href="${RELEASE}/download/${FILES[id]}" data-os="${id}"><b>${name}</b><span>${esc(t.get[id])}</span></a></li>`).join("")}</ul>
  <p>${esc(t.get.cli)}</p>
  <pre dir="ltr">cargo install --git ${CODE} qufla</pre>
</section>
</div>
</main>

${foot({ t, all, base, tag, book, scripts: ["seal.js", "tool.js", "site.js"] })}`;
}
