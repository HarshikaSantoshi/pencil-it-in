/**
 * Small decorations, drawn as vectors so they print sharp. Each takes the PDFKit
 * doc, a centre point, a size in points and the theme palette.
 */

function sprig(doc, x, y, s, p, flip = false) {
  doc.save().translate(x, y).scale(flip ? -s / 40 : s / 40, s / 40);
  doc.lineWidth(1.4).strokeColor(p.accent).lineCap("round");
  doc.path("M0 20 C 2 8, 6 -4, 14 -18").stroke();
  const leaves = [[2, 10, -40], [4, 2, 35], [7, -6, -35], [10, -12, 30]];
  for (const [lx, ly, rot] of leaves) {
    doc.save().translate(lx, ly).rotate(rot);
    doc.path("M0 0 C 4 -3, 10 -3, 13 0 C 10 3, 4 3, 0 0 Z").fillOpacity(0.85).fill(p.accent);
    doc.restore();
  }
  doc.circle(14, -18, 2.2).fillOpacity(1).fill(p.accent2);
  doc.restore();
}

function sparkle(doc, x, y, r, color) {
  doc.save().translate(x, y);
  doc.path(`M0 ${-r} C ${r * 0.15} ${-r * 0.15}, ${r * 0.15} ${-r * 0.15}, ${r} 0 C ${r * 0.15} ${r * 0.15}, ${r * 0.15} ${r * 0.15}, 0 ${r} C ${-r * 0.15} ${r * 0.15}, ${-r * 0.15} ${r * 0.15}, ${-r} 0 C ${-r * 0.15} ${-r * 0.15}, ${-r * 0.15} ${-r * 0.15}, 0 ${-r} Z`).fill(color);
  doc.restore();
}

function stars(doc, x, y, s, p) {
  sparkle(doc, x, y, s * 0.32, p.accent2);
  sparkle(doc, x + s * 0.42, y - s * 0.3, s * 0.16, p.accent);
  sparkle(doc, x - s * 0.4, y + s * 0.28, s * 0.12, p.accent2);
  // crescent
  doc.save();
  doc.circle(x + s * 0.45, y + s * 0.32, s * 0.16).fill(p.accent);
  doc.circle(x + s * 0.52, y + s * 0.27, s * 0.14).fill(p.paper);
  doc.restore();
}

function heart(doc, x, y, r, color) {
  doc.save().translate(x, y).scale(r / 10);
  doc.path("M0 6 C -12 -2, -8 -12, 0 -5 C 8 -12, 12 -2, 0 6 Z").fill(color);
  doc.restore();
}

function hearts(doc, x, y, s, p) {
  heart(doc, x, y, s * 0.3, p.accent);
  heart(doc, x + s * 0.38, y - s * 0.22, s * 0.16, p.accent2);
  heart(doc, x - s * 0.36, y + s * 0.2, s * 0.13, p.accent2);
}

function sun(doc, x, y, s, p) {
  const cols = [p.accent, p.accent2, p.accent, p.accent2];
  doc.save();
  for (let i = 0; i < 4; i++) {
    const r = s * (0.5 - i * 0.11);
    doc.path(`M ${x - r} ${y} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`).fill(i % 2 ? p.paper : cols[i]);
  }
  doc.path(`M ${x - s * 0.17} ${y} A ${s * 0.17} ${s * 0.17} 0 0 1 ${x + s * 0.17} ${y} Z`).fill(p.accent2);
  doc.restore();
}

function waves(doc, x, y, s, p) {
  doc.save().lineWidth(1.5).lineCap("round");
  for (let i = 0; i < 3; i++) {
    const yy = y - s * 0.2 + i * s * 0.2;
    const w = s * 0.5;
    doc.path(`M ${x - w} ${yy} q ${w / 4} ${-s * 0.1} ${w / 2} 0 t ${w / 2} 0 t ${w / 2} 0 t ${w / 2} 0`).stroke(i === 1 ? p.accent2 : p.accent);
  }
  doc.restore();
}

function flower(doc, x, y, r, petal, centre) {
  doc.save();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    doc.circle(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.42).fill(petal);
  }
  doc.circle(x, y, r * 0.38).fill(centre);
  doc.restore();
}

function flowers(doc, x, y, s, p) {
  flower(doc, x, y, s * 0.28, p.accent, p.accent2);
  flower(doc, x + s * 0.42, y - s * 0.2, s * 0.15, p.accent2, p.accent);
  flower(doc, x - s * 0.38, y + s * 0.22, s * 0.12, p.accent, p.accent2);
}

const DRAW = { sprig, stars, hearts, sun, waves, flowers };

/** Draw the theme's motif. Minimal draws nothing. */
export function motif(doc, name, x, y, size, palette, opts = {}) {
  const fn = DRAW[name];
  if (!fn) return;
  doc.save();
  fn(doc, x, y, size, palette, opts.flip);
  doc.restore();
}

/** A tiny version for page headers. */
export function mark(doc, name, x, y, size, p) {
  if (name === "none") return;
  if (name === "sprig") return motif(doc, "sprig", x, y, size, p);
  if (name === "stars") return sparkle(doc, x, y, size * 0.35, p.accent2);
  if (name === "hearts") return heart(doc, x, y, size * 0.3, p.accent);
  if (name === "sun") return sun(doc, x, y + size * 0.15, size * 0.7, p);
  if (name === "waves") return waves(doc, x, y, size * 0.8, p);
  if (name === "flowers") return flower(doc, x, y, size * 0.3, p.accent, p.accent2);
}
