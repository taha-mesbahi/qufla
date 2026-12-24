// The seal: an eight-pointed star in eight pieces. It is the progress bar: each eighth of the work snaps one piece shut,
// and opening a file does the reverse. Drawn on one small canvas, and only while something moves.
const seal = (() => {
  const SIZE = 440, MID = SIZE / 2, R = 100, TURN = Math.PI / 180;
  const NOTCH = Math.cos(45 * TURN) / Math.cos(22.5 * TURN), INNER = Math.cos(22.5 * TURN);
  const MINT = [[222, 249, 231], [164, 231, 190]], GREEN = [[112, 235, 158], [40, 190, 100]], INK = [[78, 82, 79], [22, 24, 23]];
  const box = document.getElementById("seal"), canvas = box.querySelector("canvas"), percent = document.getElementById("percent");
  const pen = canvas.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp = (v) => Math.min(1, Math.max(0, v));

  /** A value on a spring. */
  class Spring {
    constructor(value, stiff = 260, damp = 20) { this.now = this.goal = value; this.speed = 0; this.stiff = stiff; this.damp = damp; }
    step(dt) {
      if (this.now === this.goal && !this.speed) return false;
      this.speed += ((this.goal - this.now) * this.stiff - this.speed * this.damp) * dt;
      this.now += this.speed * dt;
      if (Math.abs(this.goal - this.now) < 0.001 && Math.abs(this.speed) < 0.01) { this.now = this.goal; this.speed = 0; }
      return true;
    }
  }
  const all = {
    turn: new Spring(-70, 150, 17), hole: new Spring(0.36, 240, 22), ink: new Spring(0, 160, 26), scale: new Spring(0.7, 320, 17),
    key: new Spring(0, 420, 18), plus: new Spring(0, 320, 24), tick: new Spring(0, 380, 20), count: new Spring(0, 400, 40),
    tiltX: new Spring(0, 120, 14), tiltY: new Spring(0, 120, 14), alarm: new Spring(0, 90, 19),
  };
  // Each piece has its own spring and its own light, so that they never move as one block.
  const pieces = Array.from({ length: 8 }, (_, k) => ({ away: new Spring(2.4, 300 - k * 9, 17), shut: false, flash: 0 }));
  const shades = pieces.map((_, k) => [-1, 1].map((side) => (1 + Math.cos((45 * k + side * 60 + 40) * TURN)) / 2));
  let spread = 0.55, closed = 0, target = 0, opening = false, working = false, arrived = null;
  let bits = [], rings = [], frame = 0, last = 0, debt = 0;

  const at = (r, degrees) => [r * Math.sin(degrees * TURN), -r * Math.cos(degrees * TURN)];

  function spark(x, y, angle, force, color, life = 0.5, size = 3) {
    if (bits.length < 140) bits.push({ x, y, vx: Math.sin(angle) * force, vy: -Math.cos(angle) * force, life, left: life, color, size, pull: 0 });
  }
  function snap(k) {
    pieces[k].flash = 1;
    const [x, y] = at(R * 0.9, 45 * k);
    for (let i = 0; i < 6; i++) spark(x, y, (45 * k + (Math.random() - 0.5) * 120) * TURN, 90 + Math.random() * 130, "#30cc6c", 0.35 + Math.random() * 0.2, 2.5);
  }
  function burst(color) {
    for (let i = 0; i < 40; i++) { const a = (i * 9 + Math.random() * 8) * TURN; spark(Math.sin(a) * 84, -Math.cos(a) * 84, a, 170 + Math.random() * 230, color, 0.45 + Math.random() * 0.35, 2 + Math.random() * 3); }
    rings.push({ age: 0, wide: 15 }, { age: -0.09, wide: 6 });
  }
  /** Small squares of the file go in, or come out. */
  function feed(dt) {
    debt += dt * 46;
    while (debt > 1) {
      debt--;
      const a = Math.random() * 360 * TURN;
      if (opening) spark(Math.sin(a) * 26, -Math.cos(a) * 26, a, 150 + Math.random() * 110, "#7fe0a6", 0.8, 3 + Math.random() * 3);
      else bits.push({ x: Math.sin(a) * 205, y: -Math.cos(a) * 205, vx: 0, vy: 0, life: 0.75, left: 0.75, color: "#7fe0a6", size: 3 + Math.random() * 3, pull: 1, from: [Math.sin(a) * 205, -Math.cos(a) * 205] });
    }
  }
  /** Sheets of paper that fall into the middle. */
  function swallow(count) {
    for (let i = 0; i < Math.min(3, count); i++) bits.push({ paper: true, life: 0.42, left: 0.42 + i * 0.07, from: [(i - 1) * 90 * (count > 1), 190], tilt: (i - 1) * 16, x: 0, y: 0, vx: 0, vy: 0, pull: 1, size: 1 });
  }

  function draw() {
    pen.setTransform(canvas.width / SIZE, 0, 0, canvas.width / SIZE, 0, 0);
    pen.clearRect(0, 0, SIZE, SIZE);
    pen.translate(MID, MID);
    for (const ring of rings) {
      if (ring.age < 0) continue;
      const t = 1 - (1 - ring.age / 0.75) ** 3;
      pen.beginPath(); pen.arc(0, 0, 76 + t * 124, 0, 7);
      pen.lineWidth = ring.wide * (1 - t); pen.strokeStyle = `rgba(48,204,108,${0.65 * (1 - t)})`; pen.stroke();
    }
    pen.save();
    pen.transform(1, all.tiltY.now * 0.05, all.tiltX.now * 0.05, 1, 0, 0);
    pen.scale(all.scale.now * (1 - Math.abs(all.tiltX.now) * 0.03), all.scale.now * (1 - Math.abs(all.tiltY.now) * 0.03));
    pen.rotate((all.turn.now + Math.sin(all.alarm.now * 40) * all.alarm.now * 9) * TURN);
    pen.lineJoin = "round"; pen.lineWidth = 1.2;
    const hole = all.hole.now * R;
    // One soft shadow for the whole star, always below it.
    pen.save(); pen.beginPath();
    for (let k = 0; k < 8; k++) {
      const away = pieces[k].away.now, a = 45 * k, [x, y] = at(away * 26, a), tilt = away * 9;
      const place = (r, d) => { const [u, v] = at(r, d), c = Math.cos(tilt * TURN), s = Math.sin(tilt * TURN); return [x + u * c - v * s, y + u * s + v * c]; };
      pen.moveTo(...place(hole, a - 22.5)); pen.lineTo(...place(NOTCH * R, a - 22.5)); pen.lineTo(...place(R, a)); pen.lineTo(...place(NOTCH * R, a + 22.5)); pen.lineTo(...place(hole, a + 22.5)); pen.closePath();
    }
    pen.shadowColor = "rgba(12,74,38,.30)"; pen.shadowBlur = 20 * (canvas.width / SIZE); pen.shadowOffsetY = 11 * (canvas.width / SIZE);
    pen.fillStyle = "#a9dcbd"; pen.fill(); pen.restore();
    for (let k = 0; k < 8; k++) {
      const piece = pieces[k], part = clamp(1 - piece.away.now / (spread || 1)), ease = piece.shut ? Math.max(part, 0.85) : part * (closed * 8 > k ? 1 : 0);
      const [x, y] = at(piece.away.now * 26, 45 * k);
      pen.save(); pen.translate(x, y); pen.rotate(piece.away.now * 9 * TURN);
      for (const s of [0, 1]) {
        const a = 45 * k, edge = a + (s ? 22.5 : -22.5), light = shades[k][s];
        let color = mix(mix(mix(MINT[1], MINT[0], light), mix(GREEN[1], GREEN[0], light), clamp(ease)), mix(INK[1], INK[0], light), clamp(all.ink.now));
        if (piece.flash > 0) color = mix(color, [255, 255, 255], piece.flash * 0.75);
        if (all.alarm.now > 0.02) color = mix(color, [229, 105, 95], clamp(all.alarm.now) * 0.6);
        pen.fillStyle = pen.strokeStyle = `rgb(${color[0] | 0},${color[1] | 0},${color[2] | 0})`;
        pen.beginPath(); pen.moveTo(...at(hole, edge)); pen.lineTo(...at(NOTCH * R, edge)); pen.lineTo(...at(R, a)); pen.lineTo(...at(hole * INNER, a)); pen.closePath();
        pen.fill(); pen.stroke();
      }
      pen.restore();
    }
    pen.restore();

    if (all.key.now > 0.01) {
      pen.save(); pen.translate(0, 2); pen.scale(all.key.now, all.key.now); pen.fillStyle = "#3fdc7c";
      pen.beginPath(); pen.arc(0, -15, 30, 116 * TURN, 64 * TURN); pen.lineTo(24, 41); pen.quadraticCurveTo(26, 48, 19, 48); pen.lineTo(-19, 48); pen.quadraticCurveTo(-26, 48, -24, 41); pen.closePath(); pen.fill(); pen.restore();
    }
    pen.strokeStyle = "#167a3e"; pen.lineWidth = 5; pen.lineCap = "round";
    for (const [name, points] of [["plus", [[-15, 0], [15, 0], null, [0, -15], [0, 15]]], ["tick", [[-15, 1], [-4, 12], [16, -11]]]]) {
      const size = all[name].now;
      if (size < 0.02) continue;
      pen.save(); pen.scale(size, size); if (name === "plus") pen.rotate((1 - size) * 90 * TURN); pen.beginPath();
      points.forEach((p, i) => p && (i && points[i - 1] ? pen.lineTo(...p) : pen.moveTo(...p))); pen.stroke(); pen.restore();
    }
    for (const bit of bits) {
      const t = clamp(1 - bit.left / bit.life);
      if (bit.paper) {
        if (bit.left > bit.life) continue;
        const e = t * t, size = 1 - 0.85 * e;
        pen.save(); pen.translate(bit.from[0] * (1 - e), bit.from[1] * (1 - e)); pen.rotate(bit.tilt * TURN * (1 - e) + e * 2); pen.scale(size, size); pen.globalAlpha = Math.min(1, (1 - t) * 4);
        pen.fillStyle = "#fff"; pen.strokeStyle = "#cfd8d1"; pen.lineWidth = 1.5; pen.beginPath(); pen.roundRect(-24, -31, 48, 62, 7); pen.fill(); pen.stroke();
        pen.fillStyle = "#c9f4d9"; for (const [y, w] of [[-16, 30], [-5, 30], [6, 19]]) pen.fillRect(-15, y, w, 5);
        pen.restore(); continue;
      }
      pen.globalAlpha = bit.pull ? Math.min(1, t * 3) * (1 - t * 0.4) : 1 - t; pen.fillStyle = bit.color;
      pen.save(); pen.translate(bit.x, bit.y); pen.rotate(t * 4); pen.fillRect(-bit.size / 2, -bit.size / 2, bit.size, bit.size); pen.restore();
    }
    pen.globalAlpha = 1;
    percent.style.opacity = clamp(all.count.now);
    if (all.count.now > 0.02) percent.textContent = `${Math.floor((opening ? 1 - closed : closed) * 100)}%`;
  }

  function step(time) {
    const dt = Math.min(0.034, (time - last) / 1000 || 0.016);
    last = time;
    let moving = false;
    // Two half steps keep the springs steady at 60 images a second.
    for (let half = 0; half < 2; half++) {
      for (const name in all) moving = all[name].step(dt / 2) || moving;
      for (const piece of pieces) moving = piece.away.step(dt / 2) || moving;
    }
    if (closed !== target) {
      // Never faster than a whole turn in 0.4 s, so that even a small file shows its movement.
      const most = dt / 0.4, far = target - closed;
      closed += Math.abs(far) <= most ? far : Math.sign(far) * most;
      moving = true;
    }
    pieces.forEach((piece, k) => {
      const shut = closed * 8 >= k + (opening ? 0.02 : 0.98);
      if (shut !== piece.shut) { piece.shut = shut; if (working) snap(k); }
      const part = clamp(closed * 8 - k);
      piece.away.goal = piece.shut ? 0 : spread * (1 - part * part * 0.55);
      if (piece.flash > 0) { piece.flash = Math.max(0, piece.flash - dt * 4.5); moving = true; }
    });
    if (working) { feed(dt); moving = true; }
    for (const bit of bits) {
      bit.left -= dt;
      if (bit.pull && bit.from) { const t = clamp(1 - bit.left / bit.life); bit.x = bit.from[0] * (1 - t * t); bit.y = bit.from[1] * (1 - t * t); } else { bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.vx *= 1 - 2.6 * dt; bit.vy *= 1 - 2.6 * dt; }
    }
    bits = bits.filter((bit) => bit.left > 0);
    for (const ring of rings) ring.age += dt;
    rings = rings.filter((ring) => ring.age < 0.75);
    moving = moving || bits.length > 0 || rings.length > 0;
    draw();
    if (arrived && closed === target) { const tell = arrived; arrived = null; tell(); moving = true; }
    frame = moving ? requestAnimationFrame(step) : 0;
  }
  // Nothing is drawn while the star is out of sight.
  let seen = true;
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) wake(); }).observe(canvas);
  function wake() {
    if (!seen && !working) return;
    if (calm.matches) {
      for (const name in all) { all[name].now = all[name].goal; all[name].speed = 0; }
      all.alarm.now = 0; closed = target; bits = []; rings = [];
      pieces.forEach((piece, k) => { piece.shut = closed * 8 >= k + 0.98; piece.away.now = piece.away.goal = piece.shut ? 0 : spread; piece.flash = 0; });
      draw();
      if (arrived) { const tell = arrived; arrived = null; tell(); }
      return;
    }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
  }
  function go({ spread: wide, closed: shut, ...rest }) {
    if (wide !== undefined) spread = wide;
    if (shut !== undefined) target = shut;
    for (const name in rest) all[name].goal = rest[name];
    // An idle star must also notice a new spread.
    pieces.forEach((piece) => { if (!piece.shut) piece.away.goal = spread; });
    wake();
  }
  function fit() { const wide = Math.round((canvas.clientWidth || SIZE) * Math.min(2.5, devicePixelRatio || 1)); if (canvas.width !== wide) canvas.width = canvas.height = wide; wake(); }
  addEventListener("resize", fit);

  // The star leans toward the pointer, and rests again when the pointer leaves.
  addEventListener("pointermove", (event) => {
    if (working || calm.matches) return;
    const from = box.getBoundingClientRect(), x = (event.clientX - from.left - from.width / 2) / 220, y = (event.clientY - from.top - from.height / 2) / 220;
    all.tiltX.goal = Math.max(-1.4, Math.min(1.4, x)); all.tiltY.goal = Math.max(-1.4, Math.min(1.4, y));
    wake();
  }, { passive: true });
  document.addEventListener("pointerleave", () => { all.tiltX.goal = all.tiltY.goal = 0; wake(); });

  const looks = {
    idle: { spread: 0.55, turn: 0, hole: 0.36, ink: 0, scale: 1, key: 0, plus: 1, tick: 0, closed: 0, count: 0 },
    over: { spread: 1.7, turn: 45, hole: 0.3, scale: 0.98, plus: 1.5 },
    ready: { spread: 0.25, turn: 0, hole: 0.1, ink: 0, scale: 1, key: 0, plus: 0, tick: 0, closed: 0, count: 0 },
    shut: { spread: 0.55, turn: 0, hole: 0, ink: 1, scale: 1, key: 1, plus: 0, tick: 0, closed: 1, count: 0 },
  };
  fit();
  return {
    look(name) { arrived = null; working = false; if (looks[name].closed !== undefined) closed = looks[name].closed; go(looks[name]); },
    swallow(count) { if (!calm.matches) swallow(count); wake(); },
    /** Starts a job at 0%. */
    begin(isOpening) {
      opening = isOpening;
      working = true;
      closed = isOpening ? 1 : 0;
      go({ spread: 0.8, turn: 0, hole: 0.5, ink: 0, scale: 1, key: 0, plus: 0, tick: 0, closed, count: 1, tiltX: 0, tiltY: 0 });
    },
    progress: (part) => go({ closed: opening ? 1 - part : part }),
    /** Finishes the movement, then resolves. */
    end: () => new Promise((resolve) => {
      arrived = () => {
        working = false;
        burst(opening ? "#7fe0a6" : "#30cc6c");
        all.scale.speed = opening ? 3 : -5;
        go(opening ? { spread: 0.45, turn: 45, hole: 0.36, tick: 1, count: 0 } : { turn: 45, hole: 0, ink: 1, key: 1, count: 0 });
        resolve();
      };
      go({ closed: opening ? 0 : 1 });
    }),
    refuse() { all.alarm.now = 1; all.alarm.goal = 0; all.alarm.speed = 0; wake(); },
  };
})();
