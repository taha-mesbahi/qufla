const { invoke } = window.__TAURI__.core, { listen } = window.__TAURI__.event;
const $ = (query, from = document) => from.querySelector(query), $$ = (query, from = document) => [...from.querySelectorAll(query)];
const SITE = "https://github.com/taha-mesbahi/qufla";
let chosen = null, last = null, busy = false, about = { vault: "Keychain", system: "macos" };

const size = (bytes) => {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let n = 0;
  while (bytes >= 1000 && n < 4) { bytes /= 1000; n++; }
  return `${n && bytes < 100 ? bytes.toFixed(bytes < 10 ? 2 : 1) : Math.round(bytes)} ${units[n]}`;
};
const duration = (s) => (s < 0.01 ? "less than 0.01 s" : s < 10 ? `${s.toFixed(2)} s` : s < 90 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

function show(screen) {
  document.body.dataset.screen = screen;
  $("#back").hidden = !["lock", "factor", "open", "key", "about"].includes(screen);
  $$("nav button").forEach((b) => (b.disabled = busy));
  $$(".trouble").forEach((p) => (p.textContent = ""));
  $("main").scrollTop = 0;
}
function trouble(message) {
  const place = $(`#${document.body.dataset.screen} .trouble`);
  if (!place) { home(); $("#home p").textContent = message; $("#home p").classList.add("bad"); } else place.textContent = message;
  seal.refuse();
}
function home() {
  chosen = null;
  $$("textarea, input:not([type=radio], [type=checkbox])").forEach((field) => (field.value = ""));
  $$(".secret").forEach((field) => field.classList.remove("seen"));
  $$("[data-show]").forEach((b) => (b.textContent = "Show"));
  $("#remember").checked = $("#factor-on").checked = false;
  $("#remember-row").hidden = false;
  $("#backup-password").hidden = $("#restore-form").hidden = true;
  $("#home p").textContent = "Or drop a locked file to open it.";
  $("#home p").classList.remove("bad");
  rate();
  show("home");
  seal.look("idle");
}

// ---- Files arrive

listen("over", ({ payload }) => {
  document.body.classList.toggle("over", payload && !busy);
  if (busy || document.body.dataset.screen !== "home") return;
  seal.look(payload ? "over" : "idle");
});
listen("trouble", ({ payload }) => { if (!busy) trouble(payload); });
listen("chosen", ({ payload }) => {
  if (busy) return;
  home();
  chosen = payload;
  const screen = chosen.asks ? "open" : "lock";
  const count = chosen.files === 1 ? "" : `${chosen.files.toLocaleString("en")} files, `;
  $(`#${screen} [data-name]`).textContent = chosen.items > 1 ? `${chosen.items} items` : chosen.name;
  $(`#${screen} [data-size]`).textContent = count + size(chosen.bytes);
  show(screen);
  if (screen === "lock") {
    seal.look("ready");
    seal.swallow(chosen.files);
    who("password");
    $("#password").focus();
    return;
  }
  seal.look("shut");
  const ask = chosen.asks === "password" && !chosen.saved;
  $("#ask").hidden = !ask;
  $("#the-hint").hidden = !chosen.hint;
  $("#the-hint span").textContent = chosen.hint || "";
  const touch = chosen.asks === "key" ? factor.available : chosen.factor;
  $("#ready").textContent = [
    chosen.asks === "key" ? "This file was locked for you. It opens with your key, without a password." : ask ? "" : `The password is saved in the ${about.vault}.`,
    touch ? "Touch ID will ask that it is you." : "",
  ].join(" ").trim();
  if (ask) $("#secret").focus();
});
$("#files").onclick = () => invoke("pick", { folder: false });
$("#folder").onclick = () => invoke("pick", { folder: true });

// ---- Choosing who can open

function who(value) {
  $(`[name=who][value=${value}]`).checked = true;
  $$("[data-who]").forEach((part) => (part.hidden = part.dataset.who !== value));
  $("#lock .trouble").textContent = "";
}
$$("[name=who]").forEach((radio) => (radio.onchange = () => who(radio.value)));

// ---- The second factor

let factor = { available: false, ready: false };
async function readFactor() {
  factor = await invoke("factor");
  $("#factor-row").hidden = !factor.available;
}
$("#factor-on").onchange = async (event) => {
  const on = event.target.checked;
  // A saved password would leave one factor only.
  $("#remember-row").hidden = on;
  $("#remember").checked = false;
  if (!on || factor.ready) return;
  try {
    // Made here, but kept only once the person has the words on paper.
    fill($("#factor-words"), (await invoke("suggest")).replaceAll("-", " "));
    $("#factor-old div").hidden = true;
    $("#factor-have").hidden = false;
    show("factor");
  } catch (message) { trouble(message); }
};
async function keepFactor(words) {
  try {
    await invoke("set_up_factor", { words });
    await readFactor();
    $("#factor-words").replaceChildren();
    $("#factor-typed").value = "";
    show("lock");
  } catch (message) { trouble(message); }
}
$("#factor-done").onclick = () => keepFactor($$("#factor-words li").map((li) => li.textContent).join("-"));
$("#factor-have").onclick = () => { $("#factor-have").hidden = true; $("#factor-old div").hidden = false; $("#factor-typed").focus(); };
$("#factor-old").onsubmit = (event) => { event.preventDefault(); keepFactor($("#factor-typed").value); };

let turn = 0;
async function rate() {
  const mine = ++turn, password = $("#password").value, hint = $("#hint").value;
  const box = $("#strength"), note = $("#hint-note");
  const { strength, given_away } = password ? await invoke("rate", { password, hint }) : { strength: -1, given_away: false };
  if (mine !== turn) return;
  box.dataset.level = strength;
  $("span", box).textContent = ["Too easy to guess", "Good", "Strong"][strength] ?? "";
  note.classList.toggle("bad", given_away);
  note.textContent = given_away ? "This hint gives the password away. Choose another one." : `Saved in the ${about.vault}, never inside the locked file.`;
}
$("#password").oninput = $("#hint").oninput = rate;
$("#suggest").onclick = async () => {
  const final = await invoke("suggest"), words = final.split("-"), field = $("#password");
  reveal("password", true);
  // The words settle one after another, in a quarter of a second.
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (let n = 0; n < words.length; n++) {
      field.value = words.map((word, i) => (i <= n ? word : [...word].sort(() => Math.random() - 0.5).join(""))).join("-");
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    }
  }
  field.value = final;
  rate();
};
function reveal(id, seen) {
  $(`#${id}`).classList.toggle("seen", seen);
  $(`[data-show=${id}]`).textContent = seen ? "Hide" : "Show";
}
$$("[data-show]").forEach((b) => (b.onclick = () => reveal(b.dataset.show, b.textContent === "Show")));

const fill = (list, words) => { list.replaceChildren(...words.split(" ").map((word, n) => {
    const item = Object.assign(document.createElement("li"), { textContent: word });
    item.style.setProperty("--n", n);
    return item;
  }));
};
$("#link").oninput = async () => {
  const link = $("#link").value.trim(), note = $("#link-note"), list = $("#link-words");
  list.hidden = true;
  note.classList.remove("bad");
  note.textContent = "Only the owner of this lock can open the file. You will not be able to open it either.";
  if (!link) return;
  try {
    fill(list, await invoke("check", { link }));
    list.hidden = false;
    note.textContent = "Ask the owner to read their check words. They must be these six:";
  } catch (message) {
    note.classList.add("bad");
    note.textContent = message;
  }
};

// ---- Work

async function run(command, args, opening) {
  if (busy) return;
  const from = document.body.dataset.screen;
  busy = true;
  show("work");
  $("#work h1").textContent = opening ? "Opening" : "Locking";
  $("#speed").textContent = args.password || (opening && chosen.saved) ? "Making a key from the password" : "\u00a0";
  $("#stop").disabled = false;
  seal.begin(opening);
  let before = null;
  const watch = setInterval(async () => {
    const [done, total] = await invoke("progress");
    if (!busy || !total) return;
    seal.progress(Math.min(0.99, done / total));
    const time = performance.now();
    before ??= { done, time };
    if (time - before.time > 400) {
      $("#speed").textContent = `${size(done)} of ${size(total)}, ${size((done - before.done) / ((time - before.time) / 1000))} per second`;
      before = { done, time };
    }
  }, 60);
  try {
    const done = await invoke(command, args);
    clearInterval(watch);
    last = { ...args, name: done.name };
    await seal.end();
    $("#done h1").textContent = opening ? "Open" : "Locked";
    $("[data-made]").textContent = done.name;
    // Below that size, the time is only the second that a password takes on purpose.
    $("#measure").textContent = done.bytes < 5e7 ? size(done.bytes) : `${size(done.bytes)} in ${duration(done.seconds)}`;
    $("#done-note").textContent = done.note || (opening ? "The locked file is still there too." : args.factor ? "It opens only on this Mac, or with your recovery words. The original is still in its folder, unlocked." : "The original is still in its folder, unlocked.");
    $("#done-note").classList.toggle("bad", !!done.note);
    $("#send").hidden = opening || !args.password || args.factor;
    busy = false;
    $$("textarea, #hint").forEach((field) => (field.value = ""));
    show("done");
  } catch (message) {
    clearInterval(watch);
    busy = false;
    show(from);
    seal.look(opening ? "shut" : "ready");
    if (message === "Wrong password." && !chosen.factor) message += " If it was locked with Touch ID on a Mac, type the password, a space, then the ten recovery words.";
    if (!message.startsWith("Stopped")) trouble(message);
  }
}
$("#stop").onclick = () => { $("#stop").disabled = true; invoke("stop"); };

$("#lock form").onsubmit = async (event) => {
  event.preventDefault();
  const choice = $("[name=who]:checked").value;
  if (choice === "password") {
    const password = $("#password").value, hint = $("#hint").value;
    if (!password) return trouble("Type a password, or let Qufla make one.");
    const { strength, given_away } = await invoke("rate", { password, hint });
    if (strength < 1) return trouble("This password is too easy to guess. Add a few words, or let Qufla make one.");
    if (given_away) return trouble("The hint gives the password away. Choose another one.");
    return run("lock_with_password", { password, hint, remember: $("#remember").checked, factor: $("#factor-on").checked }, false);
  }
  if (choice === "someone") {
    const link = $("#link").value.trim();
    return link ? run("lock_for_someone", { link }, false) : trouble("Paste the lock link of the person who will open the file.");
  }
  return run("lock_for_me", {}, false);
};
$("#open form").onsubmit = (event) => {
  event.preventDefault();
  const password = $("#ask").hidden ? null : $("#secret").value;
  if (password === "") return trouble("Type the password.");
  run("unlock", { password }, true);
};
// Return sends the form. A password never holds a line break.
$$("textarea").forEach((field) => field.addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); field.form.requestSubmit(); }
}));

// ---- Done

async function copied(button, text, secret) {
  const label = button.textContent;
  invoke("copy", { text, secret }).catch(trouble);
  button.textContent = secret ? "Copied for one minute" : "Copied";
  setTimeout(() => (button.textContent = label), 1800);
}
$("#reveal").onclick = () => invoke("reveal").catch(trouble);
$("#copy-password").onclick = (event) => copied(event.target, last.password, true);
$("#copy-message").onclick = (event) => copied(event.target, `“${last.name}” is locked with a password.${last.hint ? ` Hint: ${last.hint}` : ""}\nOpen it with Qufla: ${SITE}`, false);
$("#again").onclick = () => { last = null; home(); };

// ---- My key and About

$("[data-go=key]").onclick = async () => {
  home();
  show("key");
  seal.look("shut");
  try {
    const mine = await invoke("my_key");
    $("#my-link").textContent = mine.link;
    fill($("#my-words"), mine.words);
  } catch (message) { trouble(message); }
};
$("#copy-link").onclick = (event) => copied(event.target, $("#my-link").textContent, false);
$("#backup").onclick = async () => {
  try {
    const password = await invoke("back_up");
    if (!password) return;
    $("#restore-form").hidden = true;
    $("#backup-password").hidden = false;
    $("#backup-password span").textContent = password;
    $("#backup-note").textContent = "Saved. This password opens the backup. Write it down now, somewhere else than the file:";
  } catch (message) { trouble(message); }
};
$("#backup-password button").onclick = (event) => copied(event.target, $("#backup-password span").textContent, true);
$("#restore").onclick = () => { $("#restore-form").hidden = false; $("#backup-secret").focus(); };
$("#restore-form").onsubmit = async (event) => {
  event.preventDefault();
  try {
    if (await invoke("restore", { password: $("#backup-secret").value })) $("[data-go=key]").click();
  } catch (message) { trouble(message); }
};
$("[data-go=about]").onclick = () => { home(); show("about"); };
$$("[data-visit]").forEach((b) => (b.onclick = () => invoke("visit", { page: b.dataset.visit }).catch(trouble)));
function back() {
  if (document.body.dataset.screen !== "factor") return home();
  $("#factor-on").checked = false;
  $("#remember-row").hidden = false;
  show("lock");
}
$("#back").onclick = back;
addEventListener("keydown", (event) => { if (event.key === "Escape" && !busy) back(); });
addEventListener("contextmenu", (event) => { if (!event.target.closest("textarea, input")) event.preventDefault(); });

(async () => {
  about = await invoke("about");
  document.body.dataset.system = about.system;
  $("#version").textContent = about.version;
  $$("[data-vault]").forEach((span) => (span.textContent = about.vault));
  $$("[data-computer]").forEach((span) => (span.textContent = about.system === "macos" ? "Mac" : "computer"));
  $("#reveal").textContent = { macos: "Show in Finder", windows: "Show in Explorer" }[about.system] ?? "Show in its folder";
  await readFactor().catch(() => {});
  home();
  invoke("listening");
})();
