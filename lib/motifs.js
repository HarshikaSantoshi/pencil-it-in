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


/* ---------- more motifs ---------- */

function bowShape(doc, x, y, r, color) {
  doc.save().translate(x, y).scale(r / 10);
  doc.path("M0 0 C -4 -6, -12 -8, -13 -2 C -14 4, -6 5, 0 0 Z").fill(color);
  doc.path("M0 0 C 4 -6, 12 -8, 13 -2 C 14 4, 6 5, 0 0 Z").fill(color);
  doc.path("M-1 1 C -3 6, -6 10, -8 13 L -4 13 C -2 9, 0 5, 0 1 Z").fill(color);
  doc.path("M1 1 C 3 6, 6 10, 8 13 L 4 13 C 2 9, 0 5, 0 1 Z").fill(color);
  doc.circle(0, 0, 2.4).fill(color);
  doc.restore();
}
function bow(doc, x, y, s, p) {
  bowShape(doc, x, y, s * 0.34, p.accent);
  bowShape(doc, x + s * 0.45, y - s * 0.3, s * 0.15, p.accent2);
}

function butterflyShape(doc, x, y, r, a, b) {
  doc.save().translate(x, y).scale(r / 10);
  doc.path("M0 0 C -6 -12, -16 -10, -12 -2 C -10 2, -4 2, 0 0 Z").fill(a);
  doc.path("M0 0 C 6 -12, 16 -10, 12 -2 C 10 2, 4 2, 0 0 Z").fill(a);
  doc.path("M0 0 C -4 4, -10 10, -6 11 C -2 12, 0 5, 0 0 Z").fill(b);
  doc.path("M0 0 C 4 4, 10 10, 6 11 C 2 12, 0 5, 0 0 Z").fill(b);
  doc.lineWidth(1).strokeColor(a).moveTo(0, -1).lineTo(-3, -8).moveTo(0, -1).lineTo(3, -8).stroke();
  doc.restore();
}
function butterflies(doc, x, y, s, p) {
  butterflyShape(doc, x, y, s * 0.3, p.accent, p.accent2);
  butterflyShape(doc, x + s * 0.42, y - s * 0.28, s * 0.13, p.accent2, p.accent);
}

function moonPhases(doc, x, y, s, p) {
  const r = s * 0.085;
  const xs = [-2, -1, 0, 1, 2].map((k) => x + k * r * 2.5);
  xs.forEach((cx, i) => {
    doc.save();
    doc.circle(cx, y, r).lineWidth(0.8).stroke(p.accent);
    if (i === 2) doc.circle(cx, y, r).fill(p.accent);
    else {
      doc.circle(cx, y, r).clip();
      const off = (i < 2 ? -1 : 1) * r * (i === 0 || i === 4 ? 1.1 : 0.55);
      doc.circle(cx + off, y, r).fill(p.accent);
    }
    doc.restore();
  });
}

function coffee(doc, x, y, s, p) {
  const w = s * 0.42, h = s * 0.34;
  doc.save();
  doc.path(`M ${x - w / 2} ${y - h / 2} L ${x + w / 2} ${y - h / 2} L ${x + w * 0.4} ${y + h / 2} Q ${x} ${y + h * 0.62} ${x - w * 0.4} ${y + h / 2} Z`).fill(p.accent);
  doc.lineWidth(s * 0.04).strokeColor(p.accent).circle(x + w * 0.55, y - h * 0.05, h * 0.22).stroke();
  doc.lineWidth(s * 0.03).lineCap("round").strokeColor(p.accent2);
  for (const k of [-0.18, 0.05, 0.28]) {
    const sx = x + w * k - w * 0.05;
    doc.path(`M ${sx} ${y - h * 0.65} q ${-s * 0.04} ${-s * 0.06} 0 ${-s * 0.12} t 0 ${-s * 0.12}`).stroke();
  }
  doc.restore();
}

function books(doc, x, y, s, p) {
  const bw = s * 0.11;
  const hs = [0.5, 0.62, 0.44, 0.56];
  const cols = [p.accent, p.accent2, p.accent, p.accent2];
  const base = y + s * 0.3;
  doc.save();
  hs.forEach((hk, i) => {
    const bx = x - bw * 2 + i * (bw + 1.5);
    const h = s * hk;
    doc.roundedRect(bx, base - h, bw, h, 1.5).fill(cols[i]);
    doc.rect(bx + 1.5, base - h * 0.75, bw - 3, 1.2).fill(p.paper);
  });
  // one leaning book
  doc.translate(x + bw * 2.6, base).rotate(-18).roundedRect(0, -s * 0.5, bw, s * 0.5, 1.5).fill(p.accent);
  doc.restore();
}

function eucalyptus(doc, x, y, s, p, flip = false) {
  doc.save().translate(x, y).scale(flip ? -s / 40 : s / 40, s / 40);
  doc.lineWidth(1.1).strokeColor(p.accent).lineCap("round");
  doc.path("M 0 20 C 1 8, 3 -6, 6 -19").stroke();
  // round leaves in pairs along the stem, smaller toward the tip
  const pairs = [[0.6, 13, 5.2], [2, 4, 4.6], [3.6, -4.5, 4], [5, -12, 3.2]];
  pairs.forEach(([sx, sy, r], i) => {
    doc.save().translate(sx - r * 0.95, sy).rotate(-25).ellipse(0, 0, r, r * 0.78).fillOpacity(0.9).fill(i % 2 ? p.accent2 : p.accent).restore();
    doc.save().translate(sx + r * 0.95, sy - 1.5).rotate(25).ellipse(0, 0, r, r * 0.78).fillOpacity(0.9).fill(i % 2 ? p.accent : p.accent2).restore();
  });
  doc.circle(6, -20, 1.8).fillOpacity(1).fill(p.accent2);
  doc.restore();
}

function mountains(doc, x, y, s, p) {
  const w = s * 0.55, h = s * 0.42;
  doc.save();
  doc.path(`M ${x - w} ${y + h / 2} L ${x - w * 0.35} ${y - h / 2} L ${x + w * 0.25} ${y + h / 2} Z`).fill(p.accent);
  doc.path(`M ${x - w * 0.2} ${y + h / 2} L ${x + w * 0.35} ${y - h * 0.15} L ${x + w} ${y + h / 2} Z`).fill(p.accent2);
  doc.path(`M ${x - w * 0.5} ${y - h * 0.27} L ${x - w * 0.35} ${y - h / 2} L ${x - w * 0.2} ${y - h * 0.27} Z`).fill(p.paper);
  doc.circle(x + w * 0.55, y - h * 0.55, s * 0.07).fill(p.accent2);
  doc.restore();
}

function cherryPair(doc, x, y, r, p) {
  doc.save();
  doc.lineWidth(r * 0.18).lineCap("round").strokeColor(p.accent2);
  doc.path(`M ${x - r} ${y} Q ${x - r * 0.2} ${y - r * 2} ${x + r * 0.6} ${y - r * 2.6}`).stroke();
  doc.path(`M ${x + r * 1.2} ${y + r * 0.2} Q ${x + r * 0.9} ${y - r * 1.4} ${x + r * 0.6} ${y - r * 2.6}`).stroke();
  doc.path(`M ${x + r * 0.6} ${y - r * 2.6} q ${r * 0.9} ${-r * 0.7} ${r * 1.6} ${-r * 0.1} q ${-r * 0.9} ${r * 0.6} ${-r * 1.6} ${r * 0.1} Z`).fill(p.accent2);
  doc.circle(x - r, y + r * 0.5, r).fill(p.accent);
  doc.circle(x + r * 1.2, y + r * 0.7, r).fill(p.accent);
  doc.restore();
}
function cherries(doc, x, y, s, p) {
  cherryPair(doc, x, y, s * 0.13, p);
}

const DRAW = { sprig, stars, hearts, sun, waves, flowers, bow, butterflies, moon: moonPhases, coffee, books, eucalyptus, mountains, cherries };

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
  if (name === "bow") return bowShape(doc, x, y, size * 0.32, p.accent);
  if (name === "butterflies") return butterflyShape(doc, x, y, size * 0.32, p.accent, p.accent2);
  if (name === "moon") return moonPhases(doc, x - size * 0.1, y, size * 0.75, p);
  if (name === "coffee") return coffee(doc, x, y + size * 0.1, size * 0.8, p);
  if (name === "books") return books(doc, x, y, size * 0.75, p);
  if (name === "eucalyptus") return eucalyptus(doc, x, y, size, p);
  if (name === "mountains") return mountains(doc, x - size * 0.1, y, size * 0.8, p);
  if (name === "cherries") return cherryPair(doc, x - size * 0.05, y + size * 0.15, size * 0.14, p);
}
