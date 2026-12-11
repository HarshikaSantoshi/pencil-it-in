import { THEMES, PALETTE_KEYS, MOTIFS } from "./themes.js";
import { normalizeCustomPage } from "./pagekit.js";

/**
 * A planner "spec": everything needed to draw one person's planner. It's small
 * JSON, so it fits in a share link. Every value is checked and capped here, so
 * nothing from the AI or a link can break the renderer.
 */

export const TRACKERS = {
  reading: { title: "Reading log", hint: "books, with ratings and a yearly goal" },
  jobs: { title: "Job applications", hint: "company, role, date, status" },
  mood: { title: "Year in pixels", hint: "one colored square for every day's mood" },
  budget: { title: "Savings & money", hint: "a savings goal, plus income, saved and spent each month" },
  workout: { title: "Movement log", hint: "workouts, walks, minutes, how it felt" },
  gratitude: { title: "Gratitude list", hint: "one good thing a day" },
  watch: { title: "Watch list", hint: "shows and movies, with ratings" },
  travel: { title: "Places to go", hint: "trips and day trips to tick off" },
  selfcare: { title: "Self-care menu", hint: "small things that refill you" },
  custom: { title: "Tracker", hint: "your own columns" },
};

/** Pages people can turn on and off. */
export const SECTIONS = {
  intentions: "My year: words and goals",
  vision: "Vision + letter to future me",
  yearAtGlance: "Year at a glance",
  routines: "My routines: morning, evening, weekly reset",
  questions: "My own questions",
  monthly: "Monthly calendars",
  habits: "Monthly habit trackers",
  health: "Monthly health log: sleep, water, movement, energy",
  spending: "Monthly spending log: every purchase, by category",
  weekly: "Weekly pages",
  reflection: "Monthly reflections",
  questionsMonthly: "My own questions, every month",
  stickers: "Sticker sheet",
};
const OFF_BY_DEFAULT = new Set(["routines", "health", "spending", "questionsMonthly"]);

/** Blocks of pages, in the order people can rearrange. "months" holds the 12 months. */
export const BLOCKS = {
  stickers: "Stickers",
  intentions: "My year",
  vision: "Vision + letter",
  yearAtGlance: "Year at a glance",
  trackers: "Trackers",
  routines: "Routines",
  questions: "My questions",
  custom: "Pages you made",
  months: "The 12 months",
  notes: "Notes",
};
export const DEFAULT_ORDER = Object.keys(BLOCKS);
const ROUTINES = ["morning", "evening", "weekly"];

const DEFAULT_PROMPTS = [
  ["What do I want this year to feel like?", "One habit I'm starting this month:", "Something I'm letting go of:"],
  ["What gave me energy this month?", "Who do I want to spend more time with?", "A small win I almost didn't notice:"],
  ["What's working? What isn't?", "Something I'm proud of so far:", "What do I need more of in spring?"],
  ["What did I learn this month?", "Where did my time actually go?", "One thing to try next month:"],
  ["What made me laugh this month?", "A moment I want to remember:", "What am I avoiding, and why?"],
  ["Halfway check: which goals still matter to me?", "What would make the second half great?", "Something I've outgrown:"],
  ["Where did I feel most like myself?", "What am I curious about right now?", "A kind thing someone did for me:"],
  ["What drained me this month?", "What boundaries do I need?", "A risk I'm glad I took:"],
  ["What do I want to finish before the year ends?", "A skill I'm getting better at:", "What does rest look like for me?"],
  ["What surprised me this month?", "Who inspired me lately?", "Something I'd tell my January self:"],
  ["What am I grateful for this year?", "What changed in me?", "How do I want to end the year?"],
  ["My favorite memory of the year:", "What I'm taking into next year:", "Dear next year:"],
];

const s = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const bool = (v, d) => (typeof v === "boolean" ? v : d);
const HEX = /^#[0-9a-f]{6}$/i;

export function normalizeSpec(input = {}) {
  const x = input && typeof input === "object" ? input : {};
  const year = Number.isInteger(x.year) && x.year >= 2025 && x.year <= 2035 ? x.year : 2027;
  const theme = THEMES[x.theme] ? x.theme : "sage";
  const colors = {};
  for (const k of PALETTE_KEYS) if (HEX.test(x.colors?.[k] ?? "")) colors[k] = x.colors[k].toUpperCase();
  const fonts = {};
  for (const k of ["display", "body", "bold", "hand"]) if (typeof x.fonts?.[k] === "string") fonts[k] = x.fonts[k];
  const p = x.pages ?? {};
  const pages = {};
  for (const k of Object.keys(SECTIONS)) pages[k] = bool(p[k], !OFF_BY_DEFAULT.has(k));
  pages.notes = Number.isInteger(p.notes) ? Math.max(0, Math.min(20, p.notes)) : 6;
  pages.notesStyle = p.notesStyle === "lined" ? "lined" : "dots";

  const trackers = [];
  for (const t of Array.isArray(x.trackers) ? x.trackers.slice(0, 8) : []) {
    const type = typeof t === "string" ? t : t?.type;
    if (!TRACKERS[type]) continue;
    if (type !== "custom" && trackers.some((y) => y.type === type)) continue;
    const item = { type };
    if (type === "reading" && Number.isInteger(t?.target) && t.target > 0) item.target = Math.min(100, t.target);
    if (type === "budget" && typeof t?.target === "string") item.target = s(t.target, 24);
    if (type === "custom") {
      item.title = s(t?.title, 32) || "My tracker";
      item.columns = (Array.isArray(t?.columns) ? t.columns : []).map((c) => s(c, 18)).filter(Boolean).slice(0, 5);
      if (!item.columns.length) item.columns = ["Date", "What", "Notes"];
    }
    trackers.push(item);
  }

  const prompts = Array.from({ length: 12 }, (_, m) => {
    const given = Array.isArray(x.prompts?.[m]) ? x.prompts[m].map((q) => s(q, 110)).filter(Boolean).slice(0, 3) : [];
    return given.length === 3 ? given : [...given, ...DEFAULT_PROMPTS[m]].slice(0, 3);
  });

  const questions = (Array.isArray(x.questions) ? x.questions : []).map((q) => s(q, 110)).filter(Boolean).slice(0, 12);
  const routines = {};
  for (const k of ROUTINES) routines[k] = (Array.isArray(x.routines?.[k]) ? x.routines[k] : []).map((r) => s(r, 30)).filter(Boolean).slice(0, 8);
  const order = [...new Set((Array.isArray(x.order) ? x.order : []).filter((b) => BLOCKS[b]))];
  // Blocks missing from an older link go back after the block that normally comes before them.
  DEFAULT_ORDER.forEach((b, i) => {
    if (order.includes(b)) return;
    const before = DEFAULT_ORDER.slice(0, i).reverse().find((x) => order.includes(x));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, b);
  });

  return {
    v: 1,
    year,
    title: s(x.title, 36) || `My ${year}`,
    name: s(x.name, 32),
    words: (Array.isArray(x.words) ? x.words : []).map((w) => s(w, 16)).filter(Boolean).slice(0, 3),
    quote: s(x.quote, 120),
    theme,
    motif: MOTIFS.includes(x.motif) ? x.motif : "",
    colors,
    fonts,
    weekStart: x.weekStart === "sun" ? "sun" : "mon",
    pages,
    goals: (Array.isArray(x.goals) ? x.goals : [])
      .map((g) => (typeof g === "string" ? { goal: s(g, 60), why: "" } : { goal: s(g?.goal, 60), why: s(g?.why, 80) }))
      .filter((g) => g.goal)
      .slice(0, 6),
    habits: (Array.isArray(x.habits) ? x.habits : []).map((h) => s(h, 22)).filter(Boolean).slice(0, 10),
    trackers,
    prompts,
    questions,
    routines,
    customPages: (Array.isArray(x.customPages) ? x.customPages : []).map(normalizeCustomPage).filter(Boolean).slice(0, 6),
    order,
  };
}

/** Share links: the spec, compact, in the URL. */
export function encodeSpec(spec) {
  return Buffer.from(JSON.stringify(spec)).toString("base64url");
}
export function decodeSpec(str) {
  try {
    return normalizeSpec(JSON.parse(Buffer.from(String(str), "base64url").toString("utf8")));
  } catch {
    return null;
  }
}
