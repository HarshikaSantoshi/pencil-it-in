// The whole app: static pages from public/ and a small JSON + PDF API.
// On Replit: press Run. Locally: npm start (PLANNER_MOCK_AI=1 to try without a key).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderPlanner, SIZES, planPages } from "./lib/engine.js";
import { normalizeSpec, TRACKERS, SECTIONS, BLOCKS } from "./lib/spec.js";
import { THEMES, MOTIFS } from "./lib/themes.js";
import { FONT_LABELS, fontBuffer } from "./lib/fonts.js";
import { PRESETS } from "./lib/presets.js";
import { designPlanner } from "./lib/design.js";
import { aiAvailable } from "./lib/gemini.js";
import { matchInspo } from "./lib/inspo.js";
import { makePage } from "./lib/pagemaker.js";
import { makeStickerArt } from "./lib/stickerai.js";
import { listGallery, addToGallery, removeFromGallery } from "./lib/gallery.js";
import { allowHourly, allowToday } from "./lib/limit.js";
import { readBody, send, clientIp } from "./lib/http.js";

const root = path.dirname(fileURLToPath(import.meta.url));

// Load .env for local runs (Replit uses Secrets instead).
for (const name of [".env.local", ".env"]) {
  const file = path.join(root, name);
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2] && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon" };

const FORMATS = new Set(["print", "ipad", "book", "cover", "front", "stickers"]);
const FILE_NAMES = { print: "planner", ipad: "planner-ipad", book: "planner-interior", cover: "planner-cover", front: "planner-front-cover", stickers: "sticker-sheets" };

// People's own stickers come with each request as PNGs (they never leave their browser otherwise).
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
function readStickers(list) {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, 12)
    .map((s) => (typeof s === "string" ? Buffer.from(s.replace(/^data:image\/png;base64,/, ""), "base64") : null))
    .filter((b) => b && b.length < 400_000 && b.subarray(0, 4).equals(PNG));
}

const routes = {
  "GET /api/meta": async (req, res) => {
    send(res, 200, {
      themes: Object.fromEntries(Object.entries(THEMES).map(([id, t]) => [id, { name: t.name, vibe: t.vibe, palette: t.palette, fonts: t.fonts, motif: t.motif }])),
      trackers: TRACKERS,
      sections: SECTIONS,
      blocks: BLOCKS,
      defaults: normalizeSpec({}),
      motifs: MOTIFS,
      fonts: FONT_LABELS,
      sizes: Object.fromEntries(Object.entries(SIZES).map(([k, v]) => [k, v.label])),
      presets: PRESETS.map((p) => ({ ...p, spec: normalizeSpec(p.spec) })),
      ai: aiAvailable(),
    });
  },

  "POST /api/design": async (req, res) => {
    const body = await readBody(req, 200_000);
    if (!(await allowHourly("design", clientIp(req), 20))) return send(res, 429, { error: "That's a lot of redesigns this hour. Try again in a bit, or tweak it by hand." });
    if (!(await allowToday("design", Number(process.env.DESIGNS_PER_DAY || 800)))) return send(res, 429, { error: "Today's AI designs are used up. Start from a ready-made planner, or try again tomorrow." });
    const spec = await designPlanner({
      prompt: typeof body.prompt === "string" ? body.prompt : "",
      answers: body.answers && typeof body.answers === "object" ? body.answers : {},
      base: body.base ? normalizeSpec(body.base) : null,
    });
    send(res, 200, { spec });
  },

  "POST /api/inspo": async (req, res) => {
    const body = await readBody(req, 6_000_000);
    if (!(await allowHourly("design", clientIp(req), 20))) return send(res, 429, { error: "That's a lot of redesigns this hour. Try again in a bit, or recolor by hand." });
    if (!(await allowToday("design", Number(process.env.DESIGNS_PER_DAY || 800)))) return send(res, 429, { error: "Today's AI designs are used up. Recolor by hand, or try again tomorrow." });
    send(res, 200, await matchInspo({ image: body.image, base: normalizeSpec(body.base) }));
  },

  // Cut a sticker out of a busy picture with the image model.
  "POST /api/sticker": async (req, res) => {
    const body = await readBody(req, 4_000_000);
    if (!(await allowHourly("sticker", clientIp(req), 15))) return send(res, 429, { error: "That's a lot of stickers this hour. Try again in a bit, or use the picture as it is." });
    if (!(await allowToday("sticker", Number(process.env.STICKERS_PER_DAY || 300)))) return send(res, 429, { error: "Today's AI stickers are used up. Use the picture as it is, or try again tomorrow." });
    send(res, 200, { image: await makeStickerArt({ image: body.image, hint: body.hint }) });
  },

  // Make one page from a description; the browser adds it to the planner.
  "POST /api/page": async (req, res) => {
    const body = await readBody(req, 20_000);
    if (!(await allowHourly("design", clientIp(req), 20))) return send(res, 429, { error: "That's a lot of pages this hour. Try again in a bit." });
    if (!(await allowToday("design", Number(process.env.DESIGNS_PER_DAY || 800)))) return send(res, 429, { error: "Today's AI designs are used up. Try again tomorrow." });
    send(res, 200, { page: await makePage({ description: body.description }) });
  },

  "POST /api/pdf": async (req, res) => {
    const body = await readBody(req, 9_000_000);
    const stickers = readStickers(body.stickers);
    // Previews send only the first few stickers, plus how many there are in all.
    const stickerCount = Math.max(stickers.length, Math.min(12, Number.isInteger(body.stickerCount) ? body.stickerCount : 0));
    const format = FORMATS.has(body.format) ? body.format : "print";
    const preview = body.preview === true;
    // Full PDFs are heavier to make than previews, so they get their own limit.
    if (!(await allowHourly(preview ? "preview" : "pdf", clientIp(req), preview ? 240 : 40))) return send(res, 429, { error: "Lots of downloads this hour. Give it a few minutes." });
    const spec = normalizeSpec(body.spec);
    const size = SIZES[body.size] ? body.size : "letter";
    const service = body.service === "kdp" ? "kdp" : "lulu";
    const pdf = await renderPlanner(spec, { format, size, service, preview, inkSaver: body.inkSaver === true, stickers, stickerCount });
    const name = `${spec.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "planner"}-${FILE_NAMES[format]}${format === "book" || format === "cover" ? `-${service}-${size}` : ""}.pdf`;
    res.writeHead(200, {
      "content-type": "application/pdf",
      "content-length": pdf.length,
      "content-disposition": `${preview ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "no-store",
      "x-page-count": String(planPages(spec, { customStickers: stickerCount }).length),
    });
    res.end(pdf);
  },

  // Clean up a design from a share link before the editor uses it.
  "POST /api/normalize": async (req, res) => send(res, 200, { spec: normalizeSpec((await readBody(req, 200_000)).spec) }),

  "GET /api/gallery": async (req, res) => send(res, 200, { items: await listGallery() }),

  "POST /api/gallery": async (req, res) => {
    const body = await readBody(req, 200_000);
    if (!(await allowHourly("share", clientIp(req), 5))) return send(res, 429, { error: "You've shared a few already this hour. Thank you! Try again later." });
    const entry = await addToGallery({ spec: body.spec, by: body.by, vibe: body.vibe });
    send(res, 200, { entry });
  },

  // The owner can remove anything from the gallery with their OWNER_KEY.
  "POST /api/gallery-remove": async (req, res) => {
    const body = await readBody(req, 10_000);
    if (!process.env.OWNER_KEY || body.key !== process.env.OWNER_KEY) return send(res, 403, { error: "Not allowed." });
    await removeFromGallery(String(body.id ?? ""));
    send(res, 200, { ok: true });
  },
};

/** Every request goes through here: on Replit via http.createServer, on Vercel via api/index.js. */
export async function handler(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");
  const route = routes[`${req.method} ${pathname}`];
  if (route) {
    try {
      return await route(req, res);
    } catch (e) {
      console.error(`[api] ${pathname}`, e);
      if (!res.headersSent) send(res, e.status ?? 500, { error: e.status ? e.message : "Something went wrong. Try again." });
      return;
    }
  }
  if (pathname.startsWith("/api/")) return send(res, 404, { error: "Not found." });
  // The planner's own fonts, so the previews on the page match the PDF.
  const font = pathname.match(/^\/fonts\/([a-z-]+)\.woff$/);
  if (font && FONT_LABELS[font[1]]) {
    res.writeHead(200, { "content-type": "font/woff", "cache-control": "public, max-age=604800" });
    return res.end(fontBuffer(font[1]));
  }
  // The site's own typefaces (IM Fell English and Libre Caslon), self-hosted.
  const UI_FONTS = {
    "fell.woff2": "im-fell-english/files/im-fell-english-latin-400-normal.woff2",
    "fell-italic.woff2": "im-fell-english/files/im-fell-english-latin-400-italic.woff2",
    "caslon.woff2": "libre-caslon-text/files/libre-caslon-text-latin-400-normal.woff2",
    "caslon-italic.woff2": "libre-caslon-text/files/libre-caslon-text-latin-400-italic.woff2",
    "caslon-bold.woff2": "libre-caslon-text/files/libre-caslon-text-latin-700-normal.woff2",
  };
  const ui = pathname.match(/^\/ui\/([a-z-]+\.woff2)$/);
  if (ui && UI_FONTS[ui[1]]) {
    res.writeHead(200, { "content-type": "font/woff2", "cache-control": "public, max-age=604800" });
    return fs.createReadStream(path.join(root, "node_modules/@fontsource", UI_FONTS[ui[1]])).pipe(res);
  }
  const rel = pathname === "/" ? "index.html" : pathname.slice(1);
  const full = path.join(root, "public", path.normalize(rel));
  if (!full.startsWith(path.join(root, "public")) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("Not found");
  }
  res.writeHead(200, { "content-type": types[path.extname(full)] ?? "application/octet-stream", "cache-control": process.env.NODE_ENV === "production" ? "public, max-age=300" : "no-store" });
  fs.createReadStream(full).pipe(res);
}

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 3000);
  http.createServer(handler).listen(port, "0.0.0.0", () => console.log(`Pencil It In running on port ${port}`));
}
