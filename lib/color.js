/**
 * Colors people name in their own words ("burgundy with sage green and beige")
 * become the planner's palette in code, so every color they ask for shows up and
 * text always stays readable, whatever the AI picked.
 */
export const COLOR_NAMES = {
  // reds, pinks
  burgundy: "#7B1E2E", wine: "#722F37", maroon: "#6E1F2A", oxblood: "#5A1A1F", cherry: "#A4133C", red: "#B3261E", crimson: "#9E1B32",
  rose: "#C9737F", "dusty rose": "#C08081", "dusty pink": "#D4A5A5", blush: "#E8B4B8", pink: "#E297AA", "baby pink": "#F4C2C2", "hot pink": "#E0457B", coral: "#E9806E", peach: "#F4B393",
  terracotta: "#C46A4A", rust: "#A9502C", "burnt orange": "#C1592A", orange: "#E07A2E", apricot: "#F2A65A",
  // yellows, browns, neutrals
  mustard: "#D4A23A", gold: "#C9A24B", butter: "#F3DFA2", "butter yellow": "#F3DFA2", yellow: "#EFCB4A", lemon: "#F1E27A",
  beige: "#E8DCC4", cream: "#F4ECDC", ivory: "#F7F1E3", "off white": "#F6F2EA", sand: "#DCC9A8", tan: "#C8A97E", camel: "#B9895A", khaki: "#C3B091", taupe: "#9C8B7E",
  brown: "#6B4A35", chocolate: "#4B2E22", coffee: "#6F4E37", mocha: "#8A6A55", espresso: "#3B2A22", caramel: "#B87333",
  black: "#1C1A1A", charcoal: "#36383A", grey: "#8C8C8C", gray: "#8C8C8C", white: "#FFFFFF",
  // greens
  sage: "#9CAF88", "sage green": "#9CAF88", olive: "#6B7240", "olive green": "#6B7240", "forest green": "#2F4F3A", forest: "#2F4F3A", emerald: "#1F7A5A", "hunter green": "#355E3B",
  mint: "#A8D5BA", "mint green": "#A8D5BA", green: "#5E8C61", moss: "#7A8450", eucalyptus: "#8FA99B", pistachio: "#BEC98A", matcha: "#A6B97C",
  // blues, purples
  navy: "#22324E", "navy blue": "#22324E", blue: "#3F6FA8", "sky blue": "#8EC5E8", "baby blue": "#B9D7EA", "light blue": "#A9CCE3", "powder blue": "#B6CFE0", teal: "#2C7C7B", turquoise: "#3FB8AF", "dusty blue": "#7D97AD", denim: "#4F6D8F", cobalt: "#2A52BE",
  lavender: "#B8A9D9", lilac: "#C8A2C8", purple: "#6B4C9A", plum: "#6A3D5A", mauve: "#B784A7", periwinkle: "#8C9EDB", violet: "#7F5AA6",
};
const NAMES = Object.keys(COLOR_NAMES).sort((a, b) => b.length - a.length);

/** The colors someone named, in the order they named them. */
export function namedColors(text) {
  let t = ` ${String(text).toLowerCase().replace(/[^a-z\s]/g, " ")} `;
  const found = [];
  for (const n of NAMES) {
    const i = t.indexOf(` ${n} `);
    if (i === -1) continue;
    found.push({ name: n, hex: COLOR_NAMES[n], at: i });
    t = t.slice(0, i) + " ".repeat(n.length + 1) + t.slice(i + n.length + 1); // don't match "green" inside "sage green" again
  }
  return found.sort((a, b) => a.at - b.at).filter((c, i, all) => all.findIndex((d) => d.hex === c.hex) === i);
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
export const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
export function lum(h) {
  const [r, g, b] = rgb(h).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const saturation = (h) => {
  const c = rgb(h).map((v) => v / 255);
  return Math.max(...c) - Math.min(...c);
};
function toHsl(h) {
  const [r, g, b] = rgb(h).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s2 = d / (1 - Math.abs(2 * l - 1));
  const hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hh * 60 + 360) % 360, s2, l];
}
function fromHsl([h, s2, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s2, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hex([r, g, b].map((v) => (v + m) * 255));
}
/** Lighten or darken a color (keeping its hue) until it reads on `bg`. */
function readable(color, bg, min, to) {
  let c = color;
  const up = to === "#FFFFFF";
  for (let i = 0; i < 20 && contrast(c, bg) < min; i++) {
    const [h, s2, l] = toHsl(c);
    c = fromHsl([h, s2, Math.max(0, Math.min(1, l + (up ? 0.04 : -0.04)))]);
  }
  return c;
}

/** Make every text color readable on the page, whatever chose the colors. */
export function fixContrast(p) {
  const dark = lum(p.paper) < 0.3;
  const out = { ...p };
  out.ink = readable(out.ink, out.paper, 7, dark ? "#FFFFFF" : "#000000");
  out.soft = readable(out.soft, out.paper, 4.5, dark ? "#FFFFFF" : "#000000");
  out.accent = readable(out.accent, out.paper, 3, dark ? "#FFFFFF" : "#000000");
  return out;
}

/**
 * A full palette from the colors someone named. `dark` when they asked for a dark
 * planner. Returns null when they named no colors.
 */
export function paletteFromWords(text, { dark = false } = {}) {
  const named = namedColors(text).map((c) => c.hex);
  if (!named.length) return null;
  // a pale, quiet color (beige, cream, ivory) becomes the paper, or the text on a dark page
  const neutralIdx = named.findIndex((h) => lum(h) > 0.55 && saturation(h) < 0.25);
  const neutral = neutralIdx >= 0 ? named[neutralIdx] : null;
  const accents = named.filter((_, i) => i !== neutralIdx || named.length === 1);
  const accent = accents[0] ?? named[0];
  const accent2 = accents[1] ?? mix(accent, dark ? "#FFFFFF" : "#000000", 0.35);
  let p;
  if (dark) {
    const paper = mix(accent, "#0B0909", 0.86);
    const ink = neutral ?? "#F1E9DC";
    p = { paper, ink, soft: mix(ink, paper, 0.3), accent, accent2, line: mix(paper, ink, 0.2), tint: mix(paper, accent2, 0.16) };
  } else {
    const paper = neutral && lum(neutral) > 0.7 ? neutral : mix("#FFFFFF", accent, 0.05);
    const ink = mix(accent, "#141010", 0.78);
    p = { paper, ink, soft: mix(ink, paper, 0.4), accent, accent2, line: mix(paper, ink, 0.16), tint: mix(paper, accent2, 0.2) };
  }
  // the second accent should show up too
  p.accent2 = readable(p.accent2, p.paper, 2, dark ? "#FFFFFF" : "#000000");
  return fixContrast(p);
}

export const wantsDark = (text) => /\b(dark|darker|night|moody|black background|dark mode)\b/i.test(String(text));
