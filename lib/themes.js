/**
 * Looks. Each theme is a palette, a font pairing and a motif drawn in code
 * (so it prints crisp at any size). People can recolor any of them.
 *
 * Palette keys:
 *   paper  page background      ink    main text and lines
 *   soft   secondary text        accent headings, highlights
 *   accent2 second highlight     line   rules, grid, boxes
 *   tint   light fills (boxes, weekends)
 */
export const THEMES = {
  sage: {
    name: "Sage & Linen",
    vibe: "soft botanical, calm, slow mornings",
    palette: { paper: "#F6F2E9", ink: "#2F3A2F", soft: "#7A8572", accent: "#7E9970", accent2: "#D6C3A0", line: "#D9D3C3", tint: "#EAEEDF" },
    fonts: { display: "fraunces-italic", body: "nunito", bold: "nunito-bold", hand: "caveat" },
    motif: "sprig",
  },
  academia: {
    name: "Dark Academia",
    vibe: "old library, candlelight, leather notebooks",
    palette: { paper: "#EFE6D4", ink: "#2B1D14", soft: "#7A6352", accent: "#7A2E2E", accent2: "#B08D57", line: "#CDBFA6", tint: "#E4D8C1" },
    fonts: { display: "cormorant-italic", body: "cormorant", bold: "cormorant-bold", hand: "caveat" },
    motif: "stars",
  },
  blush: {
    name: "Blush Diary",
    vibe: "soft pink, cute, romantic, journal stickers",
    palette: { paper: "#FFF6F4", ink: "#4A3540", soft: "#9C8790", accent: "#E297AA", accent2: "#BBA8E3", line: "#F0D9DE", tint: "#FBE7EC" },
    fonts: { display: "dmserif", body: "quicksand", bold: "quicksand-bold", hand: "caveat" },
    motif: "hearts",
  },
  minimal: {
    name: "Clean Minimal",
    vibe: "black and white, no fuss, productivity",
    palette: { paper: "#FFFFFF", ink: "#141414", soft: "#8A8A8A", accent: "#141414", accent2: "#C9C9C9", line: "#E0E0E0", tint: "#F4F4F4" },
    fonts: { display: "grotesk-bold", body: "inter", bold: "inter-bold", hand: "inter" },
    motif: "none",
  },
  retro: {
    name: "70s Sunshine",
    vibe: "warm retro, groovy, sunsets",
    palette: { paper: "#FBF1E1", ink: "#3B2618", soft: "#8C6E57", accent: "#DD7230", accent2: "#E7B43F", line: "#EBD8BE", tint: "#F6E3C7" },
    fonts: { display: "shrikhand", body: "nunito", bold: "nunito-bold", hand: "caveat" },
    motif: "sun",
  },
  coastal: {
    name: "Coastal",
    vibe: "ocean blue, sand, beach towns",
    palette: { paper: "#F4F8FA", ink: "#1E3A4C", soft: "#6E8796", accent: "#3F87AA", accent2: "#DCC7A1", line: "#D3E1E8", tint: "#E3EEF3" },
    fonts: { display: "playfair-italic", body: "nunito", bold: "nunito-bold", hand: "caveat" },
    motif: "waves",
  },
  marigold: {
    name: "Marigold",
    vibe: "festive, marigold and magenta, warm celebrations",
    palette: { paper: "#FFF8EC", ink: "#3A1F2B", soft: "#8A6B72", accent: "#E38B22", accent2: "#B83A6B", line: "#F0DCBF", tint: "#FCEBD0" },
    fonts: { display: "playfair", body: "nunito", bold: "nunito-bold", hand: "caveat" },
    motif: "flowers",
  },
  midnight: {
    name: "Midnight",
    vibe: "night sky, gold stars, moody (best on iPad)",
    palette: { paper: "#1C2236", ink: "#F2E9D8", soft: "#A8A3B8", accent: "#E2B657", accent2: "#8C95C6", line: "#3A4260", tint: "#262D45" },
    fonts: { display: "cormorant-italic", body: "quicksand", bold: "quicksand-bold", hand: "caveat" },
    motif: "stars",
  },
};

export const MOTIFS = ["sprig", "eucalyptus", "flowers", "stars", "moon", "hearts", "bow", "butterflies", "cherries", "sun", "waves", "mountains", "books", "coffee", "none"];
export const PALETTE_KEYS = ["paper", "ink", "soft", "accent", "accent2", "line", "tint"];

const HEX = /^#[0-9a-f]{6}$/i;

/** The theme for a planner: a preset, with any colors the person changed. */
export function resolveTheme(id, colors = {}, fonts = {}) {
  const base = THEMES[id] ?? THEMES.sage;
  const palette = { ...base.palette };
  for (const k of PALETTE_KEYS) if (HEX.test(colors?.[k] ?? "")) palette[k] = colors[k];
  return { ...base, id: THEMES[id] ? id : "sage", palette, fonts: { ...base.fonts, ...pickFonts(fonts) } };
}

import { FONT_FILES } from "./fonts.js";
function pickFonts(f = {}) {
  const out = {};
  for (const k of ["display", "body", "bold", "hand"]) if (FONT_FILES[f?.[k]]) out[k] = f[k];
  return out;
}
