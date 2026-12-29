// The people whose password or lock this browser keeps. Everything here can be read and forgotten.
const $ = (query) => document.querySelector(query);
const load = async () => (await chrome.storage.local.get("people")).people ?? {};
async function show() {
  const all = Object.entries(await load()).sort(([a], [b]) => a.localeCompare(b));
  $("#none").hidden = !!all.length;
  $("#all").hidden = all.length < 2;
  $("#list").replaceChildren(...all.map(([address, { password, lock, since }]) => {
    const line = document.createElement("li"), who = document.createElement("b"), what = document.createElement("small"), acts = document.createElement("div"), see = document.createElement("button"), forget = document.createElement("button"), code = document.createElement("code");
    who.textContent = address;
    what.textContent = say(password ? "sincePassword" : "sinceLock", new Date(since).toLocaleDateString(document.documentElement.lang, { dateStyle: "long", timeZone: "UTC" }));
    see.className = forget.className = "link";
    see.textContent = say("show");
    forget.textContent = say("forget");
    code.dir = "ltr";
    code.hidden = true;
    code.textContent = password ?? `https://taha-mesbahi.github.io/qufla/#${lock}`;
    see.onclick = () => { code.hidden = !code.hidden; };
    forget.onclick = async () => { const kept = await load(); delete kept[address]; await chrome.storage.local.set({ people: kept }); show(); };
    acts.append(see, forget);
    line.append(who, what, acts, code);
    return line;
  }));
}
let sure;
$("#all").onclick = async ({ target }) => {
  if (!sure) { sure = true; target.textContent = say("sureAll"); return; }
  await chrome.storage.local.remove("people");
  sure = false;
  target.textContent = say("forgetAll");
  show();
};
show();
