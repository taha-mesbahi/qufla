// The story of the first page: scenes that follow the scroll, the race, the live example and the wall.
(() => {
  const $ = (query) => document.querySelector(query), $$ = (query) => [...document.querySelectorAll(query)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), { ask } = window.qufla;

  // ---- What scrolls

  const rise = $$(".text, .live, .ways li, .steps + *, .trip, .link > img, .pair img, .pair article > div, .guess li, .picture, .race, .security dl > div, .honest, .faq details, .guides li, .get > *:not(.mark), .scroll, .letter");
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

  // The page about email stops here: it has the steps, but none of the scenes below.
  if (!$("#wall")) return;
  const scenes = $$(".scene");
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
