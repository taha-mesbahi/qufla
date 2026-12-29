// Runs before anything is drawn. The first page of the site goes to the language of the device, once, and keeps what follows
// "#", so that a lock link or a note opens in the language of the person who receives it. A language chosen by hand wins.
(() => {
  const html = document.documentElement;
  html.classList.add("js");
  let chosen;
  try { chosen = localStorage.getItem("qufla-language"); } catch {}
  addEventListener("click", (event) => {
    const link = event.target.closest?.("a[hreflang]");
    if (!link) return;
    try { localStorage.setItem("qufla-language", link.hreflang); } catch {}
    if (document.body.dataset.mode !== "home") { event.preventDefault(); location.assign(link.href + location.hash); }
  });
  if (!html.dataset.languages) return;
  const known = html.dataset.languages.split(" ");
  // Written Chinese comes in two forms, and this site only has one of them.
  const ours = (tag) => (/^zh-(tw|hk|mo|hant)/i.test(tag) ? undefined : known.find((code) => tag.toLowerCase().split("-")[0] === code));
  const want = known.includes(chosen) ? chosen : (navigator.languages ?? [navigator.language]).map(ours).find(Boolean);
  if (want && want !== "en") location.replace(`${want}/${location.search}${location.hash}`);
})();
