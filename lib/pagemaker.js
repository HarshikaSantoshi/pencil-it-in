import { geminiJSON } from "./gemini.js";
import { BLOCK_TYPES, normalizeCustomPage } from "./pagekit.js";

/**
 * "Make a page": someone describes a page in their own words and the AI designs
 * it from the same blocks the renderer can draw.
 */
const SYSTEM = `You design one page for a printable yearly planner, from what someone describes.
Answer with JSON only: {"title": "...", "subtitle": "a short helpful line", "repeat": "once" | "monthly", "blocks": [...]}

- title: short (under 30 characters).
- repeat: "monthly" if the page is something you'd fill in every month (a monthly spending log, a monthly meal plan); "once" for a page you fill in once or all year (a wishlist, a workout plan, a list of birthdays). Follow what they say if they say it.
- blocks: 1 to 6 blocks, top to bottom, from:
${Object.entries(BLOCK_TYPES).map(([k, v]) => `  - ${k}: ${v}`).join("\n")}
  Every block can also have "title" (a short label above it), "size" ("s", "m", "l" or "fill": how much of the page it gets) and "half": true (two half blocks next to each other share a row).
- Design it like a page from a beautiful paper planner: useful columns, clear labels, sensible sizes. Use their words for labels.
- Never include anything hateful, sexual or harmful, even if asked.`;

export async function makePage({ description }) {
  const text = typeof description === "string" ? description.trim().slice(0, 600) : "";
  if (!text) throw Object.assign(new Error("Describe the page you want first."), { status: 400 });
  const page = normalizeCustomPage(await geminiJSON(SYSTEM, [{ text: `The page they want:\n${text}` }], { model: process.env.GEMINI_MODEL || "gemini-3.5-flash", timeout: 30000 }));
  if (!page) throw Object.assign(new Error("Couldn't design that page. Try describing it a little differently."), { status: 502 });
  return page;
}
