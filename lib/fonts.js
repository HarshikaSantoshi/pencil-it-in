import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const dir = (pkg) => path.join(path.dirname(require.resolve(`@fontsource/${pkg}/package.json`)), "files");

/** Open-licensed (OFL) fonts from Google Fonts, embedded in every PDF. */
export const FONT_FILES = {
  fraunces: ["fraunces", "fraunces-latin-400-normal.woff"],
  "fraunces-italic": ["fraunces", "fraunces-latin-400-italic.woff"],
  "fraunces-bold": ["fraunces", "fraunces-latin-600-normal.woff"],
  caveat: ["caveat", "caveat-latin-500-normal.woff"],
  inter: ["inter", "inter-latin-400-normal.woff"],
  "inter-bold": ["inter", "inter-latin-600-normal.woff"],
  cormorant: ["cormorant-garamond", "cormorant-garamond-latin-500-normal.woff"],
  "cormorant-italic": ["cormorant-garamond", "cormorant-garamond-latin-500-italic.woff"],
  "cormorant-bold": ["cormorant-garamond", "cormorant-garamond-latin-700-normal.woff"],
  dmserif: ["dm-serif-display", "dm-serif-display-latin-400-normal.woff"],
  quicksand: ["quicksand", "quicksand-latin-500-normal.woff"],
  "quicksand-bold": ["quicksand", "quicksand-latin-700-normal.woff"],
  grotesk: ["space-grotesk", "space-grotesk-latin-400-normal.woff"],
  "grotesk-bold": ["space-grotesk", "space-grotesk-latin-600-normal.woff"],
  shrikhand: ["shrikhand", "shrikhand-latin-400-normal.woff"],
  playfair: ["playfair-display", "playfair-display-latin-600-normal.woff"],
  "playfair-italic": ["playfair-display", "playfair-display-latin-400-italic.woff"],
  nunito: ["nunito", "nunito-latin-400-normal.woff"],
  "nunito-bold": ["nunito", "nunito-latin-700-normal.woff"],
};

/** Friendly names for the font pickers. */
export const FONT_LABELS = {
  fraunces: "Fraunces", "fraunces-italic": "Fraunces Italic", "fraunces-bold": "Fraunces Bold",
  caveat: "Caveat (handwritten)", inter: "Inter", "inter-bold": "Inter Bold",
  cormorant: "Cormorant", "cormorant-italic": "Cormorant Italic", "cormorant-bold": "Cormorant Bold",
  dmserif: "DM Serif", quicksand: "Quicksand", "quicksand-bold": "Quicksand Bold",
  grotesk: "Space Grotesk", "grotesk-bold": "Space Grotesk Bold", shrikhand: "Shrikhand",
  playfair: "Playfair", "playfair-italic": "Playfair Italic", nunito: "Nunito", "nunito-bold": "Nunito Bold",
};

const cache = new Map();
export function fontBuffer(key) {
  if (!cache.has(key)) {
    const [pkg, file] = FONT_FILES[key] ?? FONT_FILES.nunito;
    cache.set(key, fs.readFileSync(path.join(dir(pkg), file)));
  }
  return cache.get(key);
}

/** Register every font a theme uses on a PDFKit document. */
export function registerFonts(doc, fonts) {
  for (const key of new Set(Object.values(fonts))) doc.registerFont(key, fontBuffer(key));
}
