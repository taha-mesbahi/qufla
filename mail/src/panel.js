// The only place where a message can be read. It belongs to the extension: neither the mail page nor its scripts can look inside.
(() => {
  const $ = (query) => document.querySelector(query), body = document.body;
  const wanted = new URLSearchParams(location.hash.slice(1)), id = wanted.get("id");
  const SITE = "https://taha-mesbahi.github.io/qufla/";
  const LIMIT = 100e6, HEAVY = 18e6;
  const name = (text) => `\u2068${text}\u2069`; // keeps a name in one piece inside a line that runs the other way
  history.replaceState(null, "", location.pathname);

  // ---- The worker

  let worker, count = 0;
  const waiting = new Map();
  function ask(job, args = {}, tell) {
    if (!worker) {
      worker = new Worker("worker.js");
      worker.onmessage = ({ data }) => {
        const job = waiting.get(data.id);
        if ("part" in data) return job.tell?.(data.part);
        waiting.delete(data.id);
        if ("error" in data) job.no(new Error(data.error)); else job.yes(data.done);
      };
    }
    return new Promise((yes, no) => { waiting.set(++count, { yes, no, tell }); worker.postMessage({ id: count, job, ...args }); });
  }

  // ---- The mail page, if there is one

  let port, service = "", people = [], draft = "", note, busy = false, files = [], fresh = false, practice = false, link = "", result;
  const answers = {};
  const once = (what) => new Promise((resolve) => { answers[what] = resolve; });
  function hear(told) {
    if (told.hello) return start(told.hello);
    for (const what in told) { answers[what]?.(told[what]); delete answers[what]; }
  }
  const tell = (what) => port?.postMessage(what);
  async function connect() {
    // The practice mail of the guide is a page of the extension itself.
    if (wanted.get("practice") && parent !== window) {
      addEventListener("message", (event) => { if (event.source === parent && event.origin === location.origin) hear(event.data); });
      port = { postMessage: (what) => parent.postMessage(what, location.origin) };
      return port.postMessage({ ready: true });
    }
    const tab = Number(wanted.get("tab")) || (await chrome.tabs.getCurrent())?.id;
    const line = chrome.tabs.connect(tab, { name: id });
    line.onMessage.addListener((told) => { port = line; hear(told); });
    line.onDisconnect.addListener(() => { if (!port) alone(); port = undefined; });
  }
  /** Without a mail page: the same screens, and the result is copied by hand. */
  function alone() {
    if (parent !== window) return;
    if (wanted.get("open") !== null) start({ people: [], bring: true });
    else start({ people: [] });
  }

  const load = async () => (await chrome.storage.local.get("people")).people ?? {};
  async function remember(address, what) {
    const all = await load();
    if (what) all[address] = { ...what, since: new Date().toISOString().slice(0, 10) }; else delete all[address];
    await chrome.storage.local.set({ people: all });
  }
  const one = () => (people.length === 1 ? people[0] : undefined);

  /** Lets the star finish its movement, but never makes a slow computer wait for it. */
  const finish = (look) => Promise.race([seal.end(), new Promise((resolve) => setTimeout(() => { seal.look(look); resolve(); }, 1300))]);

  // ---- The screens

  const SCREENS = { write: "ready", work: undefined, done: undefined, open: "shut", read: "idle" };
  function screen(to) {
    body.dataset.screen = to;
    $("#wrong").textContent = "";
    if (SCREENS[to]) seal.look(SCREENS[to]);
  }
  const refuse = (line) => { $("#wrong").textContent = line; seal.refuse(); };
  function start(hello) {
    ({ service = "", people = [], practice = false } = hello);
    if (hello.link || hello.bring) return receive(hello);
    $("#who").textContent = one() ? say("to", name(one())) : people.length ? say("toMany", people.length) : "";
    $("#safe").textContent = service ? say("safe", service) : say("safeAny");
    $("#draft").hidden = !hello.draft;
    screen("write");
    if (practice) { $("#text").value = practice; $("#other").hidden = true; }
    settle();
    $("#text").focus();
  }
  /** Says how the message will be locked, before anyone has to choose. */
  async function settle() {
    const kept = one() && (await load())[one()];
    note = !fresh && kept ? kept : undefined;
    $("#known").hidden = !note;
    if (note) $("#known span").textContent = note.lock ? say("knownLock", name(one())) : say("known", name(one()));
  }
  $("#known button").onclick = () => { fresh = true; settle(); };

  // ---- Writing

  const size = (bytes) => new Intl.NumberFormat(document.documentElement.lang, bytes < 1e6 ? { style: "unit", unit: "kilobyte", maximumFractionDigits: 0 } : { style: "unit", unit: "megabyte", maximumFractionDigits: 1 }).format(bytes < 1e6 ? Math.max(1, bytes / 1e3) : bytes / 1e6);
  function list() {
    $("#files").replaceChildren(...files.map((file, i) => {
      const line = document.createElement("li"), what = document.createElement("span"), much = document.createElement("small"), drop = document.createElement("button");
      what.textContent = file.name;
      much.textContent = size(file.size);
      drop.type = "button";
      drop.textContent = "×";
      drop.setAttribute("aria-label", say("remove", file.name));
      drop.onclick = () => { files.splice(i, 1); list(); };
      line.append(what, much, drop);
      return line;
    }));
    const all = files.reduce((sum, file) => sum + file.size, 0);
    $("#wrong").textContent = all > HEAVY ? say("heavy") : "";
  }
  async function add(chosen) {
    for (const file of chosen) {
      // A folder has no contents to read, and says so only when someone tries.
      try { await file.slice(0, 1).arrayBuffer(); files.push(file); } catch { list(); return refuse(say("folder")); }
    }
    list();
  }
  $("#add").onchange = ({ target }) => { add([...target.files]); target.value = ""; };
  $("#draft").onclick = async () => {
    const taken = once("taken");
    tell({ take: true });
    draft = await taken;
    $("#text").value = [$("#text").value, draft].filter(Boolean).join("\n");
    $("#draft").hidden = true;
    $("#safe").textContent = say("draftSeen", service);
    $("#text").focus();
  };
  $("#theirs").oninput = async ({ target }) => {
    const text = target.value.trim(), found = text ? await ask("owner", { link: text }) : undefined;
    if (text !== target.value.trim()) return;
    target.dataset.lock = found?.owner ?? "";
    $("#check").hidden = !text;
    $("#check").textContent = found ? say("theirsCheck", found.words.join(" ")) : say("theirsBad");
    $("#check").classList.toggle("bad", !!text && !found);
  };

  $("#write").onsubmit = async (event) => {
    event.preventDefault();
    const text = $("#text").value.trim(), theirs = $("#theirs");
    if (busy) return;
    if (!text && !files.length) return refuse(say("empty"));
    if (theirs.value.trim() && !theirs.dataset.lock) { $("#other").open = true; return refuse(say("theirsBad")); }
    if (files.reduce((sum, file) => sum + file.size, 0) > LIMIT) return refuse(say("tooBig"));
    busy = true;
    $("#state").textContent = say("locking");
    screen("work");
    seal.begin(false);
    try {
      const whom = theirs.dataset.lock ? { lock: theirs.dataset.lock } : note ?? { password: await ask("password") };
      const made = await ask("mail", { text, files, whom }, (part) => seal.progress(Math.min(0.95, part)));
      await finish("shut");
      result = { ...made, whom, known: !!note };
      if (whom.lock && one()) await remember(one(), { lock: whom.lock });
      await deliver();
    } catch (error) {
      screen("write");
      refuse(/NotReadable|NotFound/.test(error.message) ? say("folder") : error.message);
    }
    busy = false;
  };

  /** The words that go around the locked message. The person who receives them may have never heard of Qufla. */
  function lines() {
    const lines = [], site = { text: SITE.replace("https://", "").replace(/\/$/, ""), link: SITE };
    if (result.link) lines.push([say(result.whom.lock ? "mailLock" : "mailPassword")], [], [{ text: say("mailOpen"), link: result.link }], []);
    if (result.file) {
      const [before, after = ""] = say(result.whom.lock ? "mailFileLock" : "mailFile", result.name, "|").split("|");
      lines.push([before, site, after], []);
    } else lines.push([say("mailWhere", site.text)], []);
    return lines;
  }
  async function deliver() {
    let put = false, attached = !result.file;
    if (port) {
      const done = once("put");
      tell({ put: lines(), instead: !!draft });
      put = await done;
      if (result.file) {
        const done = once("attached"), bytes = new Uint8Array(await result.file.arrayBuffer()), STEP = 786_432; // a multiple of 3, so that the parts join without padding
        for (let at = 0; at < bytes.length; at += STEP) {
          let part = "";
          for (let i = at; i < Math.min(bytes.length, at + STEP); i += 32_768) part += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, at + STEP, i + 32_768)));
          tell({ part: btoa(part) });
        }
        tell({ attach: result.name });
        attached = await done;
      }
    }
    const { whom } = result, known = result.known || !!whom.lock, to = one() && name(one());
    screen("done");
    if (practice) tell({ password: whom.password });
    $("#result").textContent = put ? say("inMail") : say("lockedTitle");
    $("#by-hand").hidden = put;
    $("#how").textContent = port ? say("pasteIt") : say("copyIt");
    $("#by-file").hidden = attached;
    if (!attached) { $("#locked-file").href = URL.createObjectURL(result.file); $("#locked-file").download = result.name; $("#locked-file").textContent = result.name; }
    $("#secret").hidden = known;
    if (!known) {
      $("#password").textContent = whom.password;
      $("#give").textContent = to ? say("give", to) : say("giveAny");
      $("#keep-line").hidden = !to || practice;
      $("#keep").checked = false;
      if (to) $("#keep-text").textContent = say("keep", to);
    }
    $("#easy").hidden = !known;
    if (known) $("#easy").textContent = whom.lock ? say("easyLock") : say("easy", to);
    $("#finish").className = known && put && attached ? "main" : "soft";
  }
  $("#keep").onchange = ({ target }) => remember(one(), target.checked ? result.whom : undefined);
  $("#finish").onclick = () => leave();

  // ---- Copying

  async function copy(button, text, html) {
    const label = button.dataset.was ??= button.textContent;
    let done = false;
    // The old way works in a frame even when the mail service keeps the new one for itself.
    const by = (event) => { event.preventDefault(); event.clipboardData.setData("text/plain", text); if (html) event.clipboardData.setData("text/html", html); done = true; };
    document.addEventListener("copy", by, { once: true });
    document.execCommand("copy");
    document.removeEventListener("copy", by);
    if (!done) try { await navigator.clipboard.writeText(text); done = true; } catch {}
    if (done) { button.textContent = say("copied"); setTimeout(() => { button.textContent = label; }, 1600); }
  }
  $("#copy").onclick = ({ target }) => copy(target, $("#password").textContent);
  $("#copy-link").onclick = ({ target }) => copy(target, link);
  $("#copy-plain").onclick = ({ target }) => copy(target, $("#plain").textContent);
  $("#copy-mail").onclick = ({ target }) => {
    const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), rows = lines();
    copy(target, rows.map((row) => row.map((part) => (part.text ? (part.link === SITE ? part.link : `${part.text}: ${part.link}`) : part)).join("")).join("\n").trim(),
      rows.map((row) => `<div>${row.map((part) => (part.text ? `<a href="${escape(part.link)}">${escape(part.text)}</a>` : escape(part))).join("") || "<br>"}</div>`).join(""));
  };

  // ---- Reading

  let locked;
  async function receive(hello) {
    screen("open");
    link = hello.link ?? "";
    $("#who").textContent = one() ? say("from", name(one())) : "";
    $("#bring").hidden = !hello.bring;
    if (hello.bring) { $("#locked").textContent = say("openTitle"); $("#ask").hidden = true; return $("#pasted").focus(); }
    await unlock(await ask("find", { link }));
  }
  async function unlock(file, title) {
    locked = file;
    const need = file && (await ask("asks", { file }));
    $("#bring").hidden = true;
    $("#ask").hidden = need !== "password";
    $("#copy-link").hidden = need !== "key" || !link;
    $("#locked").textContent = title ?? say("readTitle");
    $("#question").textContent = need === "password" ? (one() ? say("askFrom", name(one())) : say("ask")) : need === "key" ? say("needsApp") : say("damaged");
    if (need !== "password") return;
    const kept = one() && (await load())[one()]?.password;
    if (kept && (await tryOpen(kept, true))) return;
    $("#typed").focus();
  }
  async function tryOpen(password, quiet) {
    $("#state").textContent = say("opening");
    screen("work");
    seal.begin(true);
    try {
      const opened = await ask("open", { file: locked, password }, (part) => seal.progress(Math.min(0.95, part)));
      await finish("idle");
      await reveal(opened, password, quiet);
      return true;
    } catch (error) {
      screen("open");
      if (!quiet) { refuse(/no identity|incorrect|passphrase/i.test(error.message) ? say("wrong") : say("damaged")); $("#typed").select(); }
      return false;
    }
  }
  async function reveal(opened, password, known) {
    const file = locked.name?.replace(/\.age$/i, "");
    body.dataset.screen = "read";
    $("#wrong").textContent = "";
    $("#plain").hidden = $("#copy-plain").hidden = !!file;
    $("#save").hidden = !file;
    if (file) { $("#save").href = URL.createObjectURL(opened); $("#save").download = file; $("#save").textContent = say("save", name(file)); } else { $("#plain").textContent = await opened.text(); $("#plain").focus(); }
    $("#keep-read").hidden = known || practice || !one();
    if (one()) $("#keep-read b").textContent = say("keepFrom", name(one()));
    $("#keep-read input").onchange = ({ target }) => remember(one(), target.checked ? { password } : undefined);
    idle();
  }
  $("#open").onsubmit = async (event) => {
    event.preventDefault();
    const password = $("#typed").value.trim();
    if (busy || !password || !locked) return;
    busy = true;
    await tryOpen(password);
    busy = false;
  };
  $("#pasted").oninput = async ({ target }) => {
    const found = await ask("find", { link: target.value });
    if (found) { link = target.value.trim(); unlock(found); } else if (target.value.trim().length > 40) refuse(say("notLocked"));
  };
  async function bring(file) {
    if (!file) return;
    if (!(await ask("asks", { file }).catch(() => {}))) return refuse(say("notLocked"));
    link = "";
    unlock(file, file.name);
  }
  $("#locked-in").onchange = ({ target }) => bring(target.files[0]);

  /** What was opened does not stay on the screen of a computer that someone left. */
  function idle() {
    let end;
    const again = () => { clearTimeout(end); end = setTimeout(() => leave(true), 60_000); };
    for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "scroll"]) addEventListener(type, again, { passive: true, capture: true });
    again();
  }

  // ---- Dropping files, and leaving

  const dragged = (event) => event.dataTransfer?.types.includes("Files");
  addEventListener("dragover", (event) => { if (dragged(event)) { event.preventDefault(); body.classList.add("over"); } });
  addEventListener("dragleave", (event) => { if (!event.relatedTarget) body.classList.remove("over"); });
  addEventListener("drop", (event) => {
    if (!dragged(event)) return;
    event.preventDefault();
    body.classList.remove("over");
    if (body.dataset.screen === "write") add([...event.dataTransfer.files]);
    else if (!$("#bring").hidden) bring(event.dataTransfer.files[0]);
  });
  let sure = false;
  function leave(now) {
    if (!now && body.dataset.screen === "write" && !practice && ($("#text").value.trim() || files.length) && !sure) { sure = true; setTimeout(() => { sure = false; }, 5000); return refuse(say("sure")); }
    if (busy) return;
    if (port) return tell({ close: true });
    window.close();
  }
  $("#close").onclick = () => leave();
  addEventListener("keydown", (event) => { if (event.key === "Escape") leave(); });

  if (id) connect(); else alone();
})();
