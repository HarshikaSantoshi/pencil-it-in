import { geminiJSON } from "./gemini.js";
import { THEMES, PALETTE_KEYS, MOTIFS } from "./themes.js";
import { TRACKERS, normalizeSpec } from "./spec.js";
import { FONT_LABELS } from "./fonts.js";
import { BLOCK_TYPES } from "./pagekit.js";
import { paletteFromWords, wantsDark, fixContrast } from "./color.js";

/**
 * Turn someone's words ("I'm job hunting, want to read more, love pink") into a
 * planner spec. The AI only chooses from what the renderer can draw: a theme,
 * colors, fonts, trackers, habits and prompts. It never draws anything itself.
 */
const SYSTEM = `You design a personal yearly planner for someone, from what they tell you about their year.
Answer with JSON only, in this shape:
{"theme": "...", "motif": "", "colors": {}, "fonts": {}, "title": "", "words": [], "quote": "", "goals": [{"goal": "", "why": ""}], "habits": [], "trackers": [], "questions": [], "customPages": [], "routines": {"morning": [], "evening": [], "weekly": []}, "pages": {}, "prompts": [[...3 prompts], ...12 months]}

Rules:
- theme: one of ${Object.entries(THEMES).map(([id, t]) => `"${id}" (${t.vibe})`).join(", ")}. Pick the closest vibe.
- colors: only if they asked for colors the theme doesn't have. Keys ${PALETTE_KEYS.join(", ")}, values "#RRGGBB". paper must stay light (unless they want dark) and ink must be readable on paper. If they name several colors, every one must clearly show up: the first as accent, the second as accent2, and the rest in paper, tint or ink (for example beige as the paper of a light planner, or as the text of a dark one).
- fonts: optional, only if they describe a feel the theme's fonts don't match. Keys display, body, bold, hand; values from: ${Object.keys(FONT_LABELS).join(", ")}.
- title: a short, warm planner title (2 to 4 words), not just the year.
- words: up to 3 one-word themes for their year.
- quote: one short line (under 60 characters) in their spirit. Don't attribute it to anyone.
- goals: up to 6 of THEIR goals, in their words, made specific. "why" only if they said why. Don't invent goals they didn't mention.
- habits: 3 to 8 short daily habits (under 22 characters) that serve their goals, like "Read 20 pages" or "Apply to 2 roles".
- trackers: 2 to 6 from: ${Object.entries(TRACKERS).map(([id, t]) => `"${id}" (${t.hint})`).join(", ")}. Use {"type":"reading","target":N} when they gave a book goal, {"type":"budget","target":"what they save for"} if they said, and {"type":"custom","title":"...","columns":["..."]} (2 to 5 columns) for anything else they track.
- motif: the little drawings on every page. Pick the one that best fits their year or vibe (books for a reader, a bow for a soft girly planner, a dumbbell-free choice like mountains for someone into fitness and goals), or leave it out to use the theme's. Options: ${MOTIFS.map((m) => `"${m}"`).join(", ")}.
- questions: their own reflection questions, if they give any (up to 12, under 100 characters each). Keep their wording.
- routines: morning, evening and weekly-reset checklist items (under 30 characters each, up to 8 each), only if they mention routines.
- pages: optional booleans for intentions, vision, yearAtGlance, routines, questions, monthly, habits, health (monthly sleep/water/movement/energy log), spending (a ready-made monthly spending log, only if they ask for exactly that), weekly, reflection, questionsMonthly (their questions again every month), stickers, plus notes (0-20) and notesStyle ("dots" or "lined"). Turn routines on if they mention routines; health on if they mention health, fitness, sleep, water or wellness; and questionsMonthly on if they want to ask their questions every month.
- customPages: design NEW pages for anything they want that the pages and trackers above don't already cover well (a meal planner, a workout split, a plant care schedule, a skincare routine, an interview prep page...). Up to 6. Each page: {"title": "...", "subtitle": "short line", "repeat": "once" | "monthly", "blocks": [...]}. "once" puts it near the front; "monthly" gives one in every month. Build each page from 1 to 6 of these blocks, top to bottom:
${Object.entries(BLOCK_TYPES).map(([k, v]) => `  - ${k}: ${v}`).join("\n")}
  Every block can also have "title" (a short label above it), "size" ("s", "m", "l" or "fill": how much of the page it gets) and "half": true (two half blocks in a row sit side by side). Design pages a real planner would have: useful columns, sensible sizes, no more than 6 table columns.
- If they ask for a specific page or tracker by name, always include it: use the closest page or tracker above if it truly fits, otherwise design it as a custom page. Turn weekly off only if they want something light or minimal.
- prompts: 12 months, 3 reflection prompts each, under 100 characters, specific to their year and goals, kind and not cheesy. Vary them through the year (start: intentions; middle: check-ins; December: looking back).
- If they give a current planner, change only what they ask and keep everything else.
- Never include anything hateful, sexual or harmful, even if asked.`;

export async function designPlanner({ prompt = "", answers = {}, base = null }) {
  const parts = [];
  if (base) parts.push({ text: `Their current planner (change only what they ask):\n${JSON.stringify(stripForAI(base))}` });
  const lines = Object.entries(answers)
    .filter(([, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => `${k}: ${v.trim().slice(0, 300)}`);
  if (lines.length) parts.push({ text: `Their answers:\n${lines.join("\n")}` });
  if (prompt.trim()) parts.push({ text: `In their words:\n${prompt.trim().slice(0, 1500)}` });
  if (!parts.length) throw Object.assign(new Error("Tell me a little about your year first."), { status: 400 });
  parts.push({ text: "Design their planner." });
  const answer = await geminiJSON(SYSTEM, parts, { model: process.env.GEMINI_MODEL || "gemini-3.5-flash", timeout: 40000 });
  const merged = base ? { ...base, ...answer, pages: { ...base.pages, ...(answer.pages ?? {}) } } : answer;
  // keep what only the person can set
  if (base) Object.assign(merged, { name: base.name, year: base.year, weekStart: base.weekStart });
  if (answers.name) merged.name = answers.name;
  // Colors they named are applied in code, so none get dropped.
  const words = [prompt, ...Object.values(answers).filter((v) => typeof v === "string")].join(" ");
  const theme = THEMES[merged.theme] ?? THEMES.sage;
  const aiPalette = { ...theme.palette, ...(merged.colors ?? {}) };
  const dark = wantsDark(words) || (!base && /^#[0-9a-f]{6}$/i.test(aiPalette.paper) && parseInt(aiPalette.paper.slice(1, 3), 16) < 60);
  const named = paletteFromWords(words, { dark });
  merged.colors = named ?? fixContrast(aiPalette);
  return normalizeSpec(merged);
}

function stripForAI(spec) {
  const { name, ...rest } = spec;
  return rest;
}
