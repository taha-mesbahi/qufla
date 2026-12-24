// Moves the page and runs the star. The words come from the HTML, the heavy work happens in worker.js.
(() => {
  const $ = (query) => document.querySelector(query), $$ = (query) => [...document.querySelectorAll(query)];
  const body = document.body, say = JSON.parse($("#say").textContent), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const text = (line, name) => line.replace("{name}", `\u2068${name}\u2069`);

  // ---- The worker, started only when it is needed

  let worker, count = 0;
  const waiting = new Map();
  function ask(job, args = {}, tell) {
    if (!worker) {
      worker = new Worker(`${body.dataset.base}worker.js`);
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
      } else await lock();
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
  addEventListener("hashchange", read);
  read();
  // It arrives shut, then opens to receive a file.
  seal.look("shut");
  setTimeout(() => { if (!busy && !screen) seal.look("idle"); }, calm.matches ? 0 : 700);

  // ---- The system of the visitor

  const system = navigator.userAgentData?.platform ?? navigator.userAgent;
  const os = /iPhone|iPad|Android/i.test(navigator.userAgent) ? "" : /mac/i.test(system) ? "mac" : /win/i.test(system) ? "windows" : /linux/i.test(system) ? "linux" : "";
  if (os) {
    $("#cta").textContent = say.ctaFor.replace("{os}", { mac: "Mac", windows: "Windows", linux: "Linux" }[os]);
    $(`[data-os=${os}]`).classList.add("mine");
  }
  document.addEventListener("click", (event) => { const menu = $(".languages"); if (menu.open && !menu.contains(event.target)) menu.open = false; });

  // ---- What scrolls

  const rise = $$(".text, .live, .ways li, .steps + *, .trip, .link > img, .guess li, .picture, .race, .security dl > div, .honest, .faq details, .get > *:not(.mark), .scroll");
  rise.forEach((item) => { if (!item.closest(".pin")) item.classList.add("rise"); });
  const once = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    target.classList.add("on");
    if (target.matches(".race")) race();
    once.unobserve(target);
  }), { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
  [...rise, ...$$(".mark, .compare tr")].forEach((item) => (calm.matches ? item.classList.add("on") : once.observe(item)));
  if (calm.matches) race();

  const steps = $$(".steps li"), screens = $$(".screens img");
  const step = (n) => { steps.forEach((item, i) => item.classList.toggle("on", i === n)); screens.forEach((item, i) => item.classList.toggle("on", i === n)); };
  step(0);
  const middle = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => { if (isIntersecting) step(steps.indexOf(target)); }), { rootMargin: "-55% 0px -44% 0px" });
  steps.forEach((item) => middle.observe(item));

  const scenes = $$(".scene"), pieces = $$("#progress g"), mini = $("#progress"), dark = $(".dark");
  let queued = false;
  function scroll() {
    queued = false;
    const tall = innerHeight;
    for (const scene of scenes) {
      const { top, height } = scene.getBoundingClientRect();
      if (top > tall || top + height < 0) continue;
      const p = calm.matches ? 1 : Math.min(1, Math.max(0, -top / (height - tall)));
      scene.style.setProperty("--p", p.toFixed(4));
      scene.dataset.step = p < 0.3 ? 0 : p < 0.62 ? 1 : 2;
      if (scene.matches(".wall")) wall.at(calm.matches ? 0.5 : p);
    }
    // The small star of the header closes as the page goes by.
    const all = document.documentElement.scrollHeight - tall, done = all > 0 ? scrollY / all : 0;
    pieces.forEach((piece, k) => piece.classList.toggle("on", done * 8 > k + 0.4));
    mini.classList.toggle("all", done > 0.985);
    body.classList.toggle("gone", scrollY > 24);
    const { top, bottom } = dark.getBoundingClientRect();
    body.classList.toggle("night", top < 34 && bottom > 34);
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(scroll); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", () => { wall.fit(); queue(); });

  // ---- The race: each bar takes the time that was measured

  function race() {
    const rows = $$(".race li"), most = Math.max(...rows.map((row) => +row.dataset.seconds));
    for (const row of rows) {
      const seconds = +row.dataset.seconds, bar = row.querySelector("i"), label = row.querySelector("b");
      bar.style.setProperty("--long", seconds / most);
      if (calm.matches) continue;
      const time = { duration: seconds * 1000, delay: 300, fill: "backwards" };
      bar.animate([{ transform: "scaleX(0)" }, { transform: "none" }], time);
      label.animate([{ opacity: 0 }, { opacity: 0 }], time);
    }
  }
  $("#rerun").onclick = race;

  // ---- Real words, really locked

  const input = $("#words-in"), output = $("#words-out"), LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let turn = 0, timer;
  input.oninput = () => { clearTimeout(timer); timer = setTimeout(rewrite, 120); };
  async function rewrite() {
    const mine = ++turn, locked = await ask("text", { text: input.value });
    if (mine !== turn) return;
    // The end of the text is what changes with each letter, so it is what stays in view.
    const lines = locked.trim().split("\n"), final = [lines[0], ...lines.slice(-12)].join("\n");
    if (calm.matches) return void (output.textContent = final);
    const begin = performance.now();
    const spin = (now) => {
      if (mine !== turn) return;
      const settled = ((now - begin) / 420) * final.length;
      output.textContent = [...final].map((c, i) => (i < settled || c === "\n" || c === "-" || c === " " ? c : LETTERS[(Math.random() * 64) | 0])).join("");
      if (settled < final.length) requestAnimationFrame(spin);
    };
    requestAnimationFrame(spin);
  }

  // ---- The wall: a star-and-cross tiling, where each star is a sealed piece of a file

  const wall = (() => {
    const canvas = $("#wall"), pen = canvas.getContext("2d"), TURN = Math.PI / 180, NOTCH = Math.cos(45 * TURN) / Math.cos(22.5 * TURN);
    let size = 0, across = 0, down = 0, sprites = {}, now = -1;
    const TONES = { open: [[222, 249, 231], [150, 226, 180]], shut: [[70, 76, 72], [38, 42, 40]], bad: [[255, 140, 128], [190, 52, 42]] };
    function sprite(tone, key) {
      const tile = document.createElement("canvas"), draw = tile.getContext("2d"), R = size / 2;
      tile.width = tile.height = Math.ceil(size);
      draw.translate(R, R);
      for (let k = 0; k < 8; k++) for (const side of [-1, 1]) {
        const at = (r, d) => [r * Math.sin(d * TURN), -r * Math.cos(d * TURN)], light = (1 + Math.cos((45 * k + side * 60 + 40) * TURN)) / 2;
        draw.fillStyle = `rgb(${TONES[tone][1].map((dark, i) => dark + (TONES[tone][0][i] - dark) * light).join(",")})`;
        draw.beginPath(); draw.moveTo(0, 0); draw.lineTo(...at(NOTCH * R * 0.97, 45 * k + side * 22.5)); draw.lineTo(...at(R * 0.97, 45 * k)); draw.closePath(); draw.fill();
      }
      if (key) { draw.fillStyle = key; draw.beginPath(); draw.arc(0, -R * 0.13, R * 0.2, 0, 7); draw.fill(); draw.beginPath(); draw.moveTo(-R * 0.07, 0); draw.lineTo(R * 0.07, 0); draw.lineTo(R * 0.16, R * 0.36); draw.lineTo(-R * 0.16, R * 0.36); draw.fill(); }
      return tile;
    }
    function fit() {
      const scale = Math.min(2, devicePixelRatio || 1), { clientWidth: w, clientHeight: h } = canvas;
      if (!w) return;
      canvas.width = w * scale; canvas.height = h * scale;
      size = Math.max(64, Math.min(112, w / 13)) * scale;
      across = Math.ceil(canvas.width / size) + 1; down = Math.ceil(canvas.height / size) + 1;
      sprites = { open: sprite("open"), shut: sprite("shut", "#35b969"), bad: sprite("bad", "#3a0d09") };
      const old = now; now = -1; at(Math.max(0, old));
    }
    const ease = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
    function at(p) {
      if (p === now || !size) return;
      now = p;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      const left = (canvas.width - (across - 1) * size) / 2, top = (canvas.height - (down - 1) * size) / 2, badX = Math.max(across < 9 ? 2 : 1, Math.round(across * 0.16)), badY = Math.max(1, Math.round(down * 0.22));
      const far = Math.hypot(across, down);
      for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
        // First a wave seals the pieces. Then one of them is changed. Then the refusal spreads from it.
        const shut = ease(p * 5.5 - ((x + y) / (across + down)) * 0.9), broken = x === badX && y === badY;
        const bad = broken ? ease((p - 0.34) * 12) : ease((p - 0.62) * 5 - (Math.hypot(x - badX, y - badY) / far) * 0.9), cx = left + x * size, cy = top + y * size;
        const jump = broken && p > 0.34 && p < 0.62 ? 1.12 : 1;
        for (const [name, seen, turn] of [["open", 1 - shut, 0], ["shut", shut * (1 - bad), (1 - shut) * 45], ["bad", bad * (broken ? 1 : 0.8), (1 - bad) * 45]]) {
          if (seen < 0.01) continue;
          pen.save(); pen.globalAlpha = seen; pen.translate(cx, cy); pen.rotate(turn * TURN); pen.scale(jump, jump); pen.drawImage(sprites[name], -size / 2, -size / 2, size, size); pen.restore();
        }
      }
    }
    return { fit, at };
  })();
  new ResizeObserver(() => { wall.fit(); queue(); }).observe($("#wall"));
  scroll();
})();
