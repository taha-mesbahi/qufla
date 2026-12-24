// The seal as SVG paths: eight pieces, two facets each, lit from the top left. The same geometry as app/ui/seal.js.
const TURN = Math.PI / 180, NOTCH = Math.cos(45 * TURN) / Math.cos(22.5 * TURN), INNER = Math.cos(22.5 * TURN);
const TONES = { mint: [[222, 249, 231], [164, 231, 190]], green: [[112, 235, 158], [40, 190, 100]], ink: [[78, 82, 79], [22, 24, 23]] };

export function star(R, hole, tone, apart = 0, only = [0, 1, 2, 3, 4, 5, 6, 7]) {
  return only.map((k) => {
    const a = 45 * k, dx = apart * Math.sin(a * TURN), dy = -apart * Math.cos(a * TURN);
    const at = (r, d) => `${(r * Math.sin(d * TURN) + dx).toFixed(1)} ${(-r * Math.cos(d * TURN) + dy).toFixed(1)}`;
    const facets = [-1, 1].map((side) => {
      const light = (1 + Math.cos((a + side * 60 + 40) * TURN)) / 2;
      const color = TONES[tone] && `rgb(${TONES[tone][1].map((dark, i) => Math.round(dark + (TONES[tone][0][i] - dark) * light)).join(",")})`;
      return `<path${color ? ` fill="${color}" stroke="${color}" stroke-width=".6"` : ""} d="M${at(hole * R, a + side * 22.5)}L${at(NOTCH * R, a + side * 22.5)}L${at(R, a)}L${at(hole * R * INNER, a)}Z"/>`;
    });
    return TONES[tone] ? facets.join("") : `<g>${facets.join("")}</g>`;
  }).join("");
}
