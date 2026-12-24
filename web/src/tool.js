// Shared by every page: the header, the worker, and the star that locks and opens files.
// The words come from the HTML, the heavy work happens in worker.js.
(() => {
  const $ = (query) => document.querySelector(query), $$ = (query) => [...document.querySelectorAll(query)];
  const body = document.body, say = JSON.parse($("#say").textContent), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const text = (line, name) => line.replace("{name}", `\u2068${name}\u2069`);

  // ---- The system of the visitor

  const system = navigator.userAgentData?.platform ?? navigator.userAgent;
  const os = /iPhone|iPad|Android/i.test(navigator.userAgent) ? "" : /mac/i.test(system) ? "mac" : /win/i.test(system) ? "windows" : /linux/i.test(system) ? "linux" : "";
  if (os) {
    if ($("#cta")) $("#cta").textContent = say.ctaFor.replace("{os}", { mac: "Mac", windows: "Windows", linux: "Linux" }[os]);
    $(`[data-os=${os}]`)?.classList.add("mine");
  }
  document.addEventListener("click", (event) => { const menu = $(".languages"); if (menu.open && !menu.contains(event.target)) menu.open = false; });

  // ---- The header: its small star closes as the page goes by

  const pieces = $$("#progress g"), mini = $("#progress"), dark = $(".dark");
  function header() {
    const all = document.documentElement.scrollHeight - innerHeight, done = all > 0 ? scrollY / all : 0;
    pieces.forEach((piece, k) => piece.classList.toggle("on", done * 8 > k + 0.4));
    mini.classList.toggle("all", done > 0.985);
    body.classList.toggle("gone", scrollY > 24);
    if (!dark) return;
    const { top, bottom } = dark.getBoundingClientRect();
    body.classList.toggle("night", top < 34 && bottom > 34);
  }
  let queued = false;
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; header(); }); } }, { passive: true });
  header();

  // ---- The worker, started only when it is needed

  let worker, count = 0;
  const waiting = new Map();
  function ask(job, args = {}, tell) {
    if (!worker) {
      worker = new Worker(body.dataset.worker);
      worker.onmessage = ({ data }) => {
        const job = waiting.get(data.id);
        if (!job) return;
        if ("part" in data) return job.tell?.(data.part);
        waiting.delete(data.id);
        if ("error" in data) job.no(new Error(data.error)); else job.yes(data.done);
      };
    }
    return new Promise((yes, no) => { waiting.set(++count, { yes, no, tell }); worker.postMessage({ id: count, job, ...args }); });
  }
  window.qufla = { ask };
  if (!$("#seal")) return;

  // ---- The star: drop a file, it locks; drop a locked one, it opens

  let owner, busy = false, file, url, screen = "";
  const LIMIT = 1e9;
  const show = (ids) => { for (const id of ["secret", "keep", "opening", "save", "again"]) $(`#${id}`).hidden = !ids.includes(id); };
  function state(line, ids = []) { $("#ask").hidden = true; $("#panel").hidden = false; $("#state").textContent = line; $("#wrong").textContent = ""; show(ids); }
  function reset() {
    if (url) URL.revokeObjectURL(url);
    url = file = undefined; screen = "";
    $("#ask").hidden = false; $("#panel").hidden = true; $("#wrong").textContent = ""; $("#file").value = ""; $("#typed").value = ""; $("#made").textContent = "";
    seal.look("idle");
  }
  function refuse(line) { $("#wrong").textContent = line; seal.refuse(); }
  function offer(blob, name, label) { url = URL.createObjectURL(blob); $("#save").href = url; $("#save").download = name; $("#save").textContent = label; }

  async function take(chosen) {
    if (busy || !chosen) return;
    reset();
    if (chosen.size > LIMIT) return refuse(say.big);
    busy = true;
    file = chosen;
    seal.swallow(1);
    try {
      const need = owner ? undefined : await ask("asks", { file });
      if (need === "key") throw Object.assign(new Error(), { line: say.needsKey });
      if (need === "password") {
        seal.look("shut");
        screen = "opening";
        state(text(say.ask, file.name), ["opening", "again"]);
        $("#typed").focus({ preventScroll: true });
      } else if ($("#play").dataset.only) throw Object.assign(new Error(), { line: $("#play").dataset.only });
      else await lock();
    } catch (error) {
      reset();
      refuse(error.line ?? (/NotReadable|NotFound/.test(error.message) ? say.folder : error.message));
    }
    busy = false;
  }
  async function lock() {
    const whom = owner ? { lock: owner } : { password: await ask("password") }, { name } = file;
    state(owner ? text(say.locking, name) : say.preparing);
    seal.begin(false);
    const locked = await ask("lock", { file, whom }, (part) => { $("#state").textContent = text(say.locking, name); seal.progress(Math.min(0.99, part)); });
    await seal.end();
    offer(locked, `${name}.age`, say.save);
    if (owner) return state(text(say.ready, `${name}.age`), ["save", "again"]);
    $("#made").textContent = whom.password;
    state(text(say.locked, name), ["secret", "keep", "save", "again"]);
  }
  $("#opening").onsubmit = async (event) => {
    event.preventDefault();
    const password = $("#typed").value.trim();
    if (busy || !password) return;
    busy = true;
    const { name } = file;
    state(say.preparing);
    seal.begin(true);
    try {
      const opened = await ask("open", { file, password }, (part) => { $("#state").textContent = text(say.opening, name); seal.progress(Math.min(0.99, part)); });
      await seal.end();
      const plain = name.replace(/\.age$/i, "") || name;
      offer(opened, plain === name ? `${name}.opened` : plain, say.saveOpened);
      state(text(say.opened, plain), ["save", "again"]);
    } catch (error) {
      seal.look("shut");
      state(text(say.ask, name), ["opening", "again"]);
      refuse(/no identity|incorrect|passphrase/i.test(error.message) ? say.wrong : say.damaged);
      $("#typed").select();
    }
    busy = false;
  };
  $("#file").onchange = (event) => take(event.target.files[0]);
  $("#again").onclick = () => { if (!busy) reset(); };
  $("#copy").onclick = async ({ target }) => {
    await navigator.clipboard.writeText($("#made").textContent);
    target.textContent = say.copied;
    setTimeout(() => (target.textContent = say.copy), 1600);
  };
  const files = (event) => event.dataTransfer?.types.includes("Files");
  for (const type of ["dragenter", "dragover"]) addEventListener(type, (event) => { if (!files(event)) return; event.preventDefault(); if (!busy && !screen) seal.look("over"); });
  addEventListener("dragleave", (event) => { if (!event.relatedTarget && !busy && !screen) seal.look("idle"); });
  addEventListener("drop", (event) => { if (!files(event)) return; event.preventDefault(); scrollTo({ top: 0 }); take(event.dataTransfer.files[0]); });

  // ---- A lock link

  async function read() {
    const link = location.hash;
    if (link.length < 60) { owner = undefined; body.dataset.mode = "home"; return; }
    const found = await ask("owner", { link });
    owner = found?.owner;
    body.dataset.mode = owner ? "lock" : "home";
    $("#broken").hidden = !!owner;
    if (!owner) return seal.refuse();
    $("#words").replaceChildren(...found.words.map((word, n) => {
      const item = Object.assign(document.createElement("li"), { textContent: word });
      item.style.setProperty("--n", n);
      return item;
    }));
  }
  if ($("#words")) { addEventListener("hashchange", read); read(); }
  // It arrives shut, then opens to receive a file.
  seal.look("shut");
  setTimeout(() => { if (!busy && !screen) seal.look("idle"); }, calm.matches ? 0 : 700);
})();
