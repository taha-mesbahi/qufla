// Puts the texts of the language of the browser into a page of the extension.
globalThis.say = (name, ...slots) => chrome.i18n.getMessage(name, slots.map(String));
document.documentElement.lang = chrome.i18n.getUILanguage();
document.documentElement.dir = say("@@bidi_dir");
globalThis.fill = (root) => {
  for (const one of root.querySelectorAll("[data-text]")) one.textContent = say(one.dataset.text, ...(one.dataset.with ? [one.dataset.with] : []));
  for (const one of root.querySelectorAll("[data-place]")) one.placeholder = say(one.dataset.place);
  for (const one of root.querySelectorAll("[data-label]")) { one.setAttribute("aria-label", say(one.dataset.label)); one.title = say(one.dataset.label); }
};
document.addEventListener("DOMContentLoaded", () => fill(document));
