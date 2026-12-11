/**
 * A small wrapper around Gemini's generateContent API: one function for JSON
 * answers, one for pictures. Models are configurable, since Google renames them often.
 *
 * Two ways in:
 * - On Replit, Replit AI Integrations (set up by Replit's Agent) provides
 *   AI_INTEGRATIONS_GEMINI_BASE_URL and AI_INTEGRATIONS_GEMINI_API_KEY. Calls go
 *   through Replit and are billed to Replit credits. No Google key needed.
 * - Anywhere else (Vercel, your laptop), your own GEMINI_API_KEY from Google AI Studio.
 */
const REPLIT_BASE = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL?.replace(/\/$/, "");
const REPLIT_KEY = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
export const aiAvailable = () => Boolean((REPLIT_BASE && REPLIT_KEY) || process.env.GEMINI_API_KEY || process.env.PLANNER_MOCK_AI === "1");
// Replit's proxy may or may not want the API version in the path; remember what worked.
let replitPrefix = null;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
// When the main model is overloaded, retry once, then use this lighter one.
const FALLBACK = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
// The model that draws stickers ("Nano Banana").
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const BUSY = new Set([429, 500, 503]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const toPart = (p) => (p.image ? { inline_data: { mime_type: p.image.mimeType, data: p.image.base64 } } : { text: p.text });

/** One request to Gemini, with a retry when busy and an optional lighter fallback model. */
async function call(system, parts, { models, timeout, deadline = Infinity, generationConfig }) {
  const viaReplit = Boolean(REPLIT_BASE && REPLIT_KEY);
  const key = viaReplit ? REPLIT_KEY : process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error("The AI isn't set up yet: add GEMINI_API_KEY, or Replit AI Integrations on Replit."), { status: 500 });

  const endpoint = (model, prefix = "") => `${viaReplit ? REPLIT_BASE + prefix : "https://generativelanguage.googleapis.com/v1beta"}/models/${encodeURIComponent(model)}:generateContent`;
  const send = (url, ms) =>
    fetch(url, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ role: "user", parts: parts.map(toPart) }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(ms),
    });
  // Each attempt gets a time limit, so one slow answer can't hang the whole request.
  const request = async (model, ms) => {
    if (!viaReplit) return send(endpoint(model), ms);
    if (replitPrefix !== null) return send(endpoint(model, replitPrefix), ms);
    // First call on Replit: try the plain path, then with /v1beta.
    const res = await send(endpoint(model, ""), ms);
    if (res.status !== 404) {
      replitPrefix = "";
      return res;
    }
    replitPrefix = "/v1beta";
    return send(endpoint(model, replitPrefix), ms);
  };

  // The main model, again after a short pause if it's busy, then the fallback.
  const [main, fallback] = models;
  const tries = [[main, 0], [main, 2500], ...(fallback && fallback !== main ? [[fallback, 0]] : [])];
  let res = null;
  let body = {};
  for (const [m, delay] of tries) {
    const ms = Math.min(timeout, deadline - Date.now() - delay - 500);
    if (ms < 4000) break;
    if (delay) await wait(delay);
    try {
      res = await request(m, ms);
    } catch (e) {
      res = null;
      console.warn(`[gemini] ${m} too slow (${e?.name ?? "error"}), trying the next option…`);
      continue;
    }
    body = await res.json().catch(() => ({}));
    if (res.ok || !BUSY.has(res.status)) break;
    console.warn(`[gemini] ${m} busy (${res.status}), trying again…`);
  }
  if (!res) throw Object.assign(new Error("The AI is slow right now. Try again in a minute."), { status: 504 });
  if (!res.ok) {
    console.error("[gemini]", res.status, body?.error?.message);
    throw Object.assign(new Error(BUSY.has(res.status) ? "The AI is very busy right now. Try again in a minute." : "The AI couldn't answer just now."), { status: 502 });
  }
  return body;
}

/** parts: an array of { text } and/or { image: { mimeType, base64 } }. Returns parsed JSON. */
export async function geminiJSON(system, parts, { model, timeout = 20000, deadline = Infinity } = {}) {
  if (process.env.PLANNER_MOCK_AI === "1") return (await import("./mock-ai.js")).mockAI(system, parts);
  const body = await call(system, parts, { models: [model || MODEL, FALLBACK], timeout, deadline, generationConfig: { responseMimeType: "application/json", temperature: 0.2 } });
  const text = (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw Object.assign(new Error("The AI's answer wasn't valid JSON."), { status: 502 });
  }
}

/** Ask the image model for a picture. Returns { mimeType, base64 }. */
export async function geminiImage(parts, { timeout = 45000 } = {}) {
  if (process.env.PLANNER_MOCK_AI === "1") return (await import("./mock-ai.js")).mockImage(parts);
  const body = await call(null, parts, { models: [IMAGE_MODEL], timeout, generationConfig: { responseModalities: ["IMAGE", "TEXT"] } });
  const img = (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.inlineData ?? p.inline_data).find(Boolean);
  if (!img?.data) throw Object.assign(new Error("The AI didn't draw a sticker this time. Try again, or crop closer to what you want."), { status: 502 });
  return { mimeType: img.mimeType ?? img.mime_type ?? "image/png", base64: img.data };
}
