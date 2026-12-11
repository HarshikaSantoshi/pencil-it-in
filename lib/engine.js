import PDFDocument from "pdfkit";
import { registerFonts } from "./fonts.js";
import { resolveTheme } from "./themes.js";
import { motif, mark } from "./motifs.js";
import { MONTHS, DAYS_MON, DAYS_SUN, dim, monthGrid, weeks, rangeLabel, col, dow } from "./calendar.js";
import { TRACKERS } from "./spec.js";
import { drawCustomPage } from "./pagekit.js";

const IN = 72;
const BLEED = 0.125 * IN;

/** Page sizes, in points. */
export const SIZES = {
  letter: { w: 8.5 * IN, h: 11 * IN, label: "US Letter (8.5 × 11 in)" },
  a4: { w: 595.28, h: 841.89, label: "A4" },
  a5: { w: 419.53, h: 595.28, label: "A5" },
  "6x9": { w: 6 * IN, h: 9 * IN, label: "6 × 9 in" },
  "8.5x11": { w: 8.5 * IN, h: 11 * IN, label: "8.5 × 11 in" },
  ipad: { w: 8.25 * IN, h: 11 * IN, label: "iPad (portrait)" },
};

/** Paper thickness per page, for the cover's spine (KDP: white paper / standard color). */
const SPINE_PER_PAGE = { kdp: 0.002252 * IN, lulu: 0 };

/**
 * Build the list of pages first (so the iPad version can link to any of them),
 * then draw them.
 */
export function planPages(spec, { customStickers = 0 } = {}) {
  const P = spec.pages;
  const list = [{ kind: "cover", id: "cover" }];
  const qChunks = (qs) => Array.from({ length: Math.ceil(qs.length / 6) }, (_, i) => qs.slice(i * 6, i * 6 + 6));
  const W = P.weekly ? weeks(spec.year, spec.weekStart) : [];
  const blocks = {
    intentions: () => P.intentions && list.push({ kind: "intentions", id: "goals" }),
    vision: () => P.vision && list.push({ kind: "vision", id: "vision" }),
    yearAtGlance: () => P.yearAtGlance && list.push({ kind: "year", id: "year" }),
    trackers: () => spec.trackers.forEach((t, i) => list.push({ kind: "tracker", t, id: i === 0 ? "trackers" : `t${i}` })),
    routines: () => P.routines && list.push({ kind: "routines", id: "routines" }),
    questions: () => P.questions && qChunks(spec.questions).forEach((qs, i) => list.push({ kind: "questions", qs, part: i, id: i === 0 ? "questions" : undefined })),
    custom: () =>
      spec.customPages.forEach((page, i) => page.repeat === "once" && list.push({ kind: "custom", page, id: i === 0 ? "custom" : undefined })),
    months: () => {
      for (let m = 0; m < 12; m++) {
        let first = true;
        const tag = () => (first ? ((first = false), `m${m + 1}`) : undefined);
        if (P.monthly) list.push({ kind: "month", m, id: tag() });
        if (P.habits) list.push({ kind: "habits", m, id: tag() });
        if (P.health) list.push({ kind: "health", m, id: tag() });
        if (P.spending) list.push({ kind: "spending", m, id: tag() });
        for (const w of W.filter((x) => x.month === m)) list.push({ kind: "week", w, m, id: first ? ((first = false), `m${m + 1}`) : w.id, wid: w.id });
        if (P.reflection) list.push({ kind: "reflection", m, id: tag() });
        spec.customPages.forEach((page) => page.repeat === "monthly" && list.push({ kind: "custom", page, m, id: tag() }));
        if (P.questionsMonthly) qChunks(spec.questions).forEach((qs, i) => list.push({ kind: "questions", qs, part: i, m, id: tag() }));
      }
    },
    notes: () => {
      for (let i = 0; i < P.notes; i++) list.push({ kind: "notes", id: i === 0 ? "notes" : undefined });
    },
    stickers: () => {
      if (P.stickers) list.push({ kind: "stickers", id: "stickers" });
      // the person's own stickers, 12 to a page
      for (let i = 0; i < customStickers; i += 12) list.push({ kind: "mystickers", from: i, id: !P.stickers && i === 0 ? "stickers" : undefined });
    },
  };
  for (const b of spec.order ?? Object.keys(blocks)) blocks[b]?.();
  return list;
}

/**
 * Render a planner to a PDF Buffer.
 * format: "print" (home printing), "ipad" (tappable), "book" (print-shop interior with
 * bleed), "cover" (print-shop cover with spine), "front" (front cover only).
 */
export function renderPlanner(spec, { format = "print", size = "letter", service = "lulu", preview = false, inkSaver = false, stickers = [], stickerCount = 0 } = {}) {
  const custom = Math.max(stickers.length, stickerCount);
  const theme = resolveTheme(spec.theme, spec.colors, spec.fonts);
  if (spec.motif) theme.motif = spec.motif;
  if (inkSaver && format === "print") theme.palette = { ...theme.palette, paper: "#FFFFFF" };
  let pages = planPages(spec, { customStickers: custom });
  // "stickers": just the sticker pages, to print at home on sticker paper
  if (format === "stickers") {
    pages = pages.filter((pg) => pg.kind === "stickers" || pg.kind === "mystickers");
    if (!pages.length) pages = [{ kind: "stickers" }];
    format = "print";
  }
  if (format === "book" && pages.length % 2) pages.push({ kind: "notes" }); // print shops want an even page count
  if (format === "book" && pages.length < 24) while (pages.length < 24) pages.push({ kind: "notes" });
  if (preview) pages = pickPreview(pages);

  const trim = format === "ipad" ? SIZES.ipad : SIZES[size] ?? SIZES.letter;
  const doc = new PDFDocument({ autoFirstPage: false, margin: 0, info: { Title: spec.title, Creator: "Pencil It In" } });
  registerFonts(doc, theme.fonts);
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  if (format === "cover" || format === "front") {
    const n = planPages(spec, { customStickers: custom }).length;
    const fullPages = n + (n % 2);
    drawCover(doc, spec, theme, trim, service, Math.max(24, fullPages), format === "front");
  } else {
    pages.forEach((pg, i) => {
      const side = (i + 1) % 2 === 1 ? "right" : "left";
      const page = setupPage(doc, trim, format, service, side, theme);
      const ctx = { doc, spec, theme, p: theme.palette, f: theme.fonts, format, page, pages, side, index: i, stickers };
      if (pg.id) doc.addNamedDestination(pg.id);
      if (pg.wid && pg.wid !== pg.id) doc.addNamedDestination(pg.wid);
      DRAW[pg.kind](ctx, pg);
      if (format === "ipad" && pg.kind !== "cover") ipadNav(ctx, pg);
    });
  }
  doc.end();
  return done;
}

/** One page of each kind, in the planner's own order. */
function pickPreview(pages) {
  const seen = new Set();
  return pages.filter((pg) => {
    const k = pg.kind === "questions" && pg.m !== undefined ? "questions-month" : pg.kind === "custom" ? `custom:${pg.page.title}` : pg.kind;
    if (pg.kind === "notes" && seen.has("notes")) return false;
    if (pg.kind === "mystickers") return !seen.has("mystickers") && seen.add("mystickers");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Add a page; return its content box (inside margins) and trim box. */
function setupPage(doc, trim, format, service, side, theme) {
  let W = trim.w;
  let H = trim.h;
  let ox = 0;
  let oy = 0;
  if (format === "book") {
    // Lulu: bleed on all sides. KDP: bleed on top, bottom and the outside edge only.
    if (service === "kdp") {
      W += BLEED;
      H += 2 * BLEED;
      ox = side === "left" ? BLEED : 0;
      oy = BLEED;
    } else {
      W += 2 * BLEED;
      H += 2 * BLEED;
      ox = BLEED;
      oy = BLEED;
    }
  }
  doc.addPage({ size: [W, H], margin: 0 });
  doc.rect(0, 0, W, H).fill(theme.palette.paper);
  const scale = Math.min(trim.w / 612, trim.h / 792);
  const small = trim.w < 450;
  let m = { top: 0.5 * IN, bottom: 0.5 * IN, left: 0.5 * IN, right: 0.5 * IN };
  if (small) m = { top: 0.42 * IN, bottom: 0.42 * IN, left: 0.4 * IN, right: 0.4 * IN };
  if (format === "book") {
    const inside = 0.62 * IN; // room for the binding (perfect bound or coil holes)
    const outside = small ? 0.4 * IN : 0.45 * IN;
    m = { top: 0.5 * IN, bottom: 0.5 * IN, left: side === "right" ? inside : outside, right: side === "right" ? outside : inside };
  }
  if (format === "ipad") m = { top: 0.62 * IN, bottom: 0.4 * IN, left: 0.4 * IN, right: 0.95 * IN };
  return {
    W, H, scale, small,
    trim: { x: ox, y: oy, w: trim.w, h: trim.h },
    box: { x: ox + m.left, y: oy + m.top, w: trim.w - m.left - m.right, h: trim.h - m.top - m.bottom },
  };
}

/* ---------- drawing helpers ---------- */

function T(ctx, font, size, color) {
  const fs = Math.max(5.5, size * (ctx.page.small ? 0.82 : ctx.page.scale < 0.8 ? 0.9 : 1) * (ctx.page.scale > 1.2 ? 1.1 : 1));
  ctx.doc.font(ctx.f[font] ?? font).fontSize(fs).fillColor(color ?? ctx.p.ink);
  return fs;
}

function text(ctx, str, x, y, opts = {}) {
  ctx.doc.text(str, x, y, { lineBreak: false, ...opts });
}

function rrect(ctx, x, y, w, h, r, { fill, stroke, lw = 0.8 } = {}) {
  const d = ctx.doc;
  d.save();
  d.roundedRect(x, y, w, h, r);
  if (fill && stroke) d.lineWidth(lw).fillAndStroke(fill, stroke);
  else if (fill) d.fill(fill);
  else if (stroke) d.lineWidth(lw).stroke(stroke);
  d.restore();
}

function hline(ctx, x1, x2, y, color, lw = 0.6, dash) {
  const d = ctx.doc;
  d.save().lineWidth(lw).strokeColor(color);
  if (dash) d.dash(dash[0], { space: dash[1] });
  d.moveTo(x1, y).lineTo(x2, y).stroke();
  d.restore();
}

function lines(ctx, x, y, w, h, gap) {
  const g = gap ?? 22 * ctx.page.scale;
  for (let yy = y + g; yy <= y + h + 0.5; yy += g) hline(ctx, x, x + w, yy, ctx.p.line, 0.6);
}

function dots(ctx, x, y, w, h, gap) {
  const g = gap ?? 0.2 * IN;
  const d = ctx.doc;
  d.save().fillColor(ctx.p.line);
  for (let yy = y + g / 2; yy < y + h; yy += g) for (let xx = x + g / 2; xx < x + w; xx += g) d.circle(xx, yy, 0.75).fill();
  d.restore();
}

function star(ctx, x, y, r, color) {
  const d = ctx.doc;
  d.save().lineWidth(0.7).strokeColor(color);
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  d.moveTo(...pts[0]);
  for (const p of pts.slice(1)) d.lineTo(...p);
  d.closePath().stroke();
  d.restore();
}

/** Page title with the theme's little mark. Returns the y where content starts. */
function header(ctx, title, sub, { size = 30 } = {}) {
  const { box } = ctx.page;
  const fs = T(ctx, "display", size, ctx.p.ink);
  text(ctx, title, box.x, box.y, { width: box.w - 40, ellipsis: true });
  let y = box.y + fs * 1.15;
  if (sub) {
    const fs2 = T(ctx, "body", 9.5, ctx.p.soft);
    text(ctx, sub.toUpperCase(), box.x, y + 1, { characterSpacing: 1.6, width: box.w });
    y += fs2 * 1.6;
  }
  mark(ctx.doc, ctx.theme.motif, box.x + box.w - 14, box.y + fs * 0.45, 26 * ctx.page.scale, ctx.p);
  hline(ctx, box.x, box.x + box.w, y + 4, ctx.p.line, 0.8);
  return y + 14 * ctx.page.scale + 4;
}

const dayNames = (spec) => (spec.weekStart === "sun" ? DAYS_SUN : DAYS_MON);
const isWeekend = (spec, c) => (spec.weekStart === "sun" ? c === 0 || c === 6 : c >= 5);

/* ---------- pages ---------- */

const DRAW = {
  cover(ctx) {
    const { box, trim } = ctx.page;
    const { spec, p } = ctx;
    const cx = trim.x + trim.w / 2;
    const S = ctx.page.scale;
    // frame
    rrect(ctx, box.x, box.y, box.w, box.h, 14 * S, { stroke: p.line, lw: 1 });
    motif(ctx.doc, ctx.theme.motif, box.x + 46 * S, box.y + 50 * S, 70 * S, p);
    motif(ctx.doc, ctx.theme.motif, box.x + box.w - 46 * S, box.y + box.h - 50 * S, 70 * S, p, { flip: true });
    // year
    const yearFs = T(ctx, "display", 150 * S, p.accent);
    const yearY = box.y + box.h * 0.27;
    text(ctx, String(spec.year), box.x, yearY, { width: box.w, align: "center" });
    // title
    const fs = T(ctx, "display", 30, p.ink);
    const titleY = yearY + yearFs * 1.22;
    ctx.doc.text(spec.title, box.x + 30, titleY, { width: box.w - 60, align: "center" });
    // words of the year
    if (spec.words.length) {
      T(ctx, "body", 11, p.soft);
      text(ctx, spec.words.join("  ·  ").toUpperCase(), box.x, titleY + fs * 1.6, { width: box.w, align: "center", characterSpacing: 2.5 });
    }
    if (spec.quote) {
      T(ctx, "hand", 17, p.soft);
      ctx.doc.text(`“${spec.quote}”`, box.x + 50, titleY + fs * 2.8, { width: box.w - 100, align: "center" });
    }
    // belongs to
    const by = box.y + box.h - 90 * S;
    T(ctx, "body", 9, p.soft);
    text(ctx, "THIS PLANNER BELONGS TO", box.x, by, { width: box.w, align: "center", characterSpacing: 2 });
    hline(ctx, cx - 110 * S, cx + 110 * S, by + 38 * S, p.ink, 0.7);
    if (spec.name) {
      T(ctx, "hand", 24, p.ink);
      text(ctx, spec.name, box.x, by + 12 * S, { width: box.w, align: "center" });
    }
  },

  intentions(ctx) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    let y = header(ctx, `My ${spec.year}`, "Words, goals and why they matter");
    // words
    T(ctx, "bold", 10, p.soft);
    text(ctx, "THREE WORDS FOR THIS YEAR", box.x, y, { characterSpacing: 1.4 });
    y += 16 * S;
    const gw = (box.w - 2 * 10) / 3;
    for (let i = 0; i < 3; i++) {
      const x = box.x + i * (gw + 10);
      rrect(ctx, x, y, gw, 44 * S, 22 * S, { fill: p.tint });
      if (spec.words[i]) {
        T(ctx, "hand", 22, p.ink);
        text(ctx, spec.words[i], x, y + 9 * S, { width: gw, align: "center" });
      }
    }
    y += 64 * S;
    // goals
    T(ctx, "bold", 10, p.soft);
    text(ctx, "GOALS", box.x, y, { characterSpacing: 1.4 });
    y += 16 * S;
    const rows = 6;
    const rh = Math.min(62 * S, (box.h - (y - box.y) - 150 * S) / rows);
    for (let i = 0; i < rows; i++) {
      const g = spec.goals[i];
      const yy = y + i * rh;
      ctx.doc.circle(box.x + 10, yy + 12, 9).fill(i < spec.goals.length ? p.accent : p.tint);
      T(ctx, "bold", 9, i < spec.goals.length ? p.paper : p.soft);
      text(ctx, String(i + 1), box.x + 1, yy + 7.5, { width: 18, align: "center" });
      if (g) {
        T(ctx, "hand", 19, p.ink);
        text(ctx, g.goal, box.x + 28, yy + 1, { width: box.w - 28, ellipsis: true });
      }
      hline(ctx, box.x + 28, box.x + box.w, yy + 22, p.line);
      T(ctx, "body", 8.5, p.soft);
      text(ctx, "why:", box.x + 28, yy + 28);
      if (g?.why) {
        T(ctx, "hand", 15, p.soft);
        text(ctx, g.why, box.x + 54, yy + 23, { width: box.w - 54, ellipsis: true });
      }
      hline(ctx, box.x + 54, box.x + box.w, yy + 40, p.line, 0.5, [2, 2]);
    }
    y += rows * rh + 10;
    // feelings
    T(ctx, "bold", 10, p.soft);
    text(ctx, "THIS YEAR I WANT TO FEEL…", box.x, y, { characterSpacing: 1.4 });
    lines(ctx, box.x, y + 6, box.w, box.y + box.h - y - 6);
  },

  vision(ctx) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    let y = header(ctx, "Vision", "What a great year looks like");
    const labels = ["Health & body", "Work & learning", "People I love", "Just for me"];
    const gw = (box.w - 12) / 2;
    const gh = Math.min(150 * S, box.h * 0.26);
    labels.forEach((l, i) => {
      const x = box.x + (i % 2) * (gw + 12);
      const yy = y + Math.floor(i / 2) * (gh + 12);
      rrect(ctx, x, yy, gw, gh, 10 * S, { fill: p.tint });
      T(ctx, "bold", 9.5, p.accent);
      text(ctx, l.toUpperCase(), x + 12, yy + 10, { characterSpacing: 1.2 });
    });
    y += 2 * gh + 30;
    T(ctx, "display", 18, p.ink);
    text(ctx, `Dear me, on December 31, ${spec.year}…`, box.x, y);
    lines(ctx, box.x, y + 10, box.w, box.y + box.h - y - 10);
  },

  year(ctx) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const y0 = header(ctx, `${spec.year} at a glance`, null);
    const cols = 3;
    const rows = 4;
    const gx = 14;
    const gy = 12;
    const cw = (box.w - gx * (cols - 1)) / cols;
    const ch = (box.y + box.h - y0 - gy * (rows - 1)) / rows;
    for (let m = 0; m < 12; m++) {
      const x = box.x + (m % cols) * (cw + gx);
      const y = y0 + Math.floor(m / cols) * (ch + gy);
      T(ctx, "display", 14, p.accent);
      text(ctx, MONTHS[m], x, y);
      if (ctx.format === "ipad") ctx.doc.goTo(x, y, cw, ch, `m${m + 1}`);
      const grid = monthGrid(spec.year, m, spec.weekStart);
      const cellW = cw / 7;
      const cellH = Math.min((ch - 34) / 7, 16);
      T(ctx, "bold", 6.5, p.soft);
      dayNames(spec).forEach((d, i) => text(ctx, d[0], x + i * cellW, y + 22, { width: cellW, align: "center" }));
      grid.forEach((row, r) =>
        row.forEach((d, c) => {
          if (!d) return;
          const yy = y + 22 + (r + 1) * cellH;
          if (isWeekend(spec, c)) ctx.doc.circle(x + c * cellW + cellW / 2, yy + 3, Math.min(cellW, cellH) * 0.42).fill(p.tint);
          T(ctx, "body", 7, p.ink);
          text(ctx, String(d), x + c * cellW, yy, { width: cellW, align: "center" });
        }),
      );
    }
  },

  month(ctx, pg) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    const m = pg.m;
    const y0 = header(ctx, MONTHS[m], String(spec.year), { size: 34 });
    const grid = monthGrid(spec.year, m, spec.weekStart);
    const gridH = (box.h - (y0 - box.y)) * 0.72;
    const cw = box.w / 7;
    T(ctx, "bold", 8.5, p.soft);
    dayNames(spec).forEach((d, i) => text(ctx, d.toUpperCase(), box.x + i * cw, y0, { width: cw, align: "center", characterSpacing: 1 }));
    const top = y0 + 16;
    const rh = (gridH - 16) / grid.length;
    const W = weeks(spec.year, spec.weekStart);
    grid.forEach((row, r) => {
      row.forEach((d, c) => {
        const x = box.x + c * cw;
        const y = top + r * rh;
        rrect(ctx, x + 1.5, y + 1.5, cw - 3, rh - 3, 5 * S, { fill: d ? (isWeekend(spec, c) ? p.tint : null) : null, stroke: d ? p.line : null, lw: 0.6 });
        if (!d) return;
        T(ctx, "bold", 9, p.ink);
        text(ctx, String(d), x + 6, y + 5);
      });
      if (ctx.format === "ipad" && spec.pages.weekly) {
        const firstDay = row.find(Boolean);
        if (firstDay) {
          const date = Date.UTC(spec.year, m, firstDay);
          const w = W.find((wk) => wk.days.some((dd) => dd.getTime() === date));
          if (w) ctx.doc.goTo(box.x, top + r * rh, box.w, rh, w.id);
        }
      }
    });
    const by = top + gridH - 16 + 12;
    const bh = box.y + box.h - by;
    const bw = (box.w - 12) / 2;
    [["Focus this month", p.accent], ["Don't forget", p.accent2]].forEach(([l, c], i) => {
      const x = box.x + i * (bw + 12);
      rrect(ctx, x, by, bw, bh, 8 * S, { stroke: p.line });
      ctx.doc.rect(x + 12, by + 13, 4, 10).fill(c);
      T(ctx, "bold", 9.5, p.ink);
      text(ctx, l.toUpperCase(), x + 22, by + 13, { characterSpacing: 1.1 });
      lines(ctx, x + 12, by + 22, bw - 24, bh - 30, 18 * S);
    });
  },

  habits(ctx, pg) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    const m = pg.m;
    const y0 = header(ctx, `${MONTHS[m]} habits`, "Fill a circle each day you show up");
    const n = dim(spec.year, m);
    const rowsN = Math.max(8, Math.min(12, spec.habits.length + 2));
    const labelW = box.w * 0.26;
    const cw = (box.w - labelW) / n;
    const tableH = (box.h - (y0 - box.y)) * 0.66;
    const rh = Math.min(30 * S, (tableH - 18) / rowsN);
    T(ctx, "bold", 6.5, p.soft);
    for (let d = 1; d <= n; d++) {
      const c = col(dow(spec.year, m, d), spec.weekStart);
      if (isWeekend(spec, c)) ctx.doc.rect(box.x + labelW + (d - 1) * cw, y0, cw, 14 + rowsN * rh).fill(p.tint);
      T(ctx, "bold", 6.5, p.soft);
      text(ctx, String(d), box.x + labelW + (d - 1) * cw, y0 + 3, { width: cw, align: "center" });
    }
    for (let r = 0; r < rowsN; r++) {
      const y = y0 + 16 + r * rh;
      const h = spec.habits[r];
      if (h) {
        T(ctx, "hand", 15, p.ink);
        text(ctx, h, box.x, y + rh / 2 - 9, { width: labelW - 8, ellipsis: true });
      }
      hline(ctx, box.x, box.x + box.w, y + rh, p.line, 0.5);
      for (let d = 1; d <= n; d++) {
        ctx.doc.save().lineWidth(0.6).strokeColor(p.line);
        ctx.doc.circle(box.x + labelW + (d - 0.5) * cw, y + rh / 2, Math.min(cw, rh) * 0.32).stroke();
        ctx.doc.restore();
      }
    }
    const by = y0 + 16 + rowsN * rh + 22;
    T(ctx, "bold", 10, p.soft);
    text(ctx, "WINS THIS MONTH", box.x, by, { characterSpacing: 1.4 });
    lines(ctx, box.x, by + 6, box.w, box.y + box.h - by - 6);
  },

  week(ctx, pg) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    const w = pg.w;
    const y0 = header(ctx, `Week ${w.n}`, `${rangeLabel(w.days)}, ${MONTHS[pg.m]}`, { size: 26 });
    if (ctx.format === "ipad") ctx.doc.goTo(box.x, box.y, box.w * 0.5, 30, `m${pg.m + 1}`);
    const gap = 10;
    const colW = (box.w - gap) / 2;
    const cells = [...w.days.map((d, i) => ({ d, i })), { priorities: true }];
    const rowsN = 4;
    const rh = (box.y + box.h - y0 - gap * (rowsN - 1)) / rowsN;
    cells.forEach((cell, k) => {
      const x = box.x + Math.floor(k / rowsN) * (colW + gap);
      const y = y0 + (k % rowsN) * (rh + gap);
      if (cell.priorities) {
        rrect(ctx, x, y, colW, rh, 8 * S, { fill: p.tint });
        T(ctx, "bold", 9.5, p.accent);
        text(ctx, "THIS WEEK", x + 12, y + 11, { characterSpacing: 1.2 });
        const n = 5;
        for (let i = 0; i < n; i++) {
          const yy = y + 32 + i * ((rh - 40) / n);
          rrect(ctx, x + 12, yy, 9, 9, 2, { stroke: p.soft, lw: 0.7 });
          hline(ctx, x + 28, x + colW - 12, yy + 9, p.line, 0.5);
        }
        return;
      }
      const d = cell.d;
      const inYear = d.getUTCFullYear() === spec.year;
      const c = cell.i;
      rrect(ctx, x, y, colW, rh, 8 * S, { stroke: p.line, fill: isWeekend(spec, col(d.getUTCDay(), spec.weekStart)) ? p.tint : null });
      T(ctx, "display", 20, inYear ? p.accent : p.soft);
      text(ctx, String(d.getUTCDate()), x + 12, y + 7);
      T(ctx, "bold", 8.5, p.soft);
      text(ctx, dayNames(spec)[c].toUpperCase(), x + 44 * S + 8, y + 13, { characterSpacing: 1.2 });
      lines(ctx, x + 12, y + 30, colW - 24, rh - 36, 17 * S);
    });
  },

  reflection(ctx, pg) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    const y0 = header(ctx, `${MONTHS[pg.m]}, looking back`, "Monthly reflection");
    const prompts = spec.prompts[pg.m];
    const footer = 70 * S;
    const bh = (box.y + box.h - y0 - footer) / prompts.length;
    prompts.forEach((q, i) => {
      const y = y0 + i * bh;
      T(ctx, "hand", 19, p.accent);
      ctx.doc.text(q, box.x, y, { width: box.w });
      const used = ctx.doc.heightOfString(q, { width: box.w });
      lines(ctx, box.x, y + used - 4, box.w, bh - used - 6);
    });
    const fy = box.y + box.h - footer + 18;
    T(ctx, "bold", 10, p.soft);
    text(ctx, "THIS MONTH, OVERALL", box.x, fy, { characterSpacing: 1.4 });
    for (let i = 0; i < 5; i++) star(ctx, box.x + 18 + i * 26, fy + 32, 9, p.accent);
    T(ctx, "bold", 10, p.soft);
    text(ctx, "ONE WORD:", box.x + box.w * 0.45, fy, { characterSpacing: 1.4 });
    hline(ctx, box.x + box.w * 0.45, box.x + box.w, fy + 38, p.line);
  },

  tracker(ctx, pg) {
    const t = pg.t;
    (TRACKER_DRAW[t.type] ?? TRACKER_DRAW.custom)(ctx, t);
  },

  routines(ctx) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const S = ctx.page.scale;
    const y0 = header(ctx, "My routines", "The small things that make a good day");
    const parts = [["Morning", spec.routines.morning], ["Evening", spec.routines.evening], ["Weekly reset", spec.routines.weekly]];
    const gap = 12 * S;
    const bh = (box.y + box.h - y0 - gap * 2) / 3;
    parts.forEach(([title, items], i) => {
      const y = y0 + i * (bh + gap);
      rrect(ctx, box.x, y, box.w, bh, 8 * S, { stroke: p.line, fill: i === 1 ? p.tint : null });
      T(ctx, "display", 18, p.accent);
      text(ctx, title, box.x + 14, y + 10);
      const rows = Math.max(1, Math.floor((bh - 44 * S) / (20 * S)));
      const rh = (bh - 44 * S) / rows;
      const colW = box.w * 0.62;
      // seven little day boxes, so one page covers the week
      const dn = dayNames(spec);
      const dx = box.x + colW + 6;
      const dw = (box.w - colW - 20) / 7;
      T(ctx, "bold", 6.5, p.soft);
      dn.forEach((d, k) => text(ctx, d.slice(0, 1), dx + k * dw, y + 16, { width: dw, align: "center" }));
      for (let r = 0; r < rows; r++) {
        const yy = y + 36 * S + r * rh;
        rrect(ctx, box.x + 14, yy + rh / 2 - 5, 10, 10, 2, { stroke: p.soft, lw: 0.6 });
        if (items[r]) {
          T(ctx, "hand", 15, p.ink);
          text(ctx, items[r], box.x + 32, yy + rh / 2 - 9, { width: colW - 40, ellipsis: true });
        } else hline(ctx, box.x + 32, box.x + colW - 6, yy + rh / 2 + 6, p.line, 0.5);
        for (let k = 0; k < 7; k++) {
          ctx.doc.save().lineWidth(0.6).strokeColor(p.line);
          ctx.doc.circle(dx + (k + 0.5) * dw, yy + rh / 2, Math.min(dw, rh) * 0.28).stroke();
          ctx.doc.restore();
        }
      }
    });
  },

  questions(ctx, pg) {
    const { box } = ctx.page;
    const { p } = ctx;
    const title = pg.m !== undefined ? `${MONTHS[pg.m]}: my questions` : "My questions";
    const y0 = header(ctx, pg.part ? `${title}, continued` : title, pg.m !== undefined ? "The questions I keep asking myself" : "Questions for my year");
    const qs = pg.qs;
    const bh = (box.y + box.h - y0) / Math.max(qs.length, 3);
    qs.forEach((q, i) => {
      const y = y0 + i * bh;
      T(ctx, "hand", 19, p.accent);
      ctx.doc.text(q, box.x, y, { width: box.w });
      const used = ctx.doc.heightOfString(q, { width: box.w });
      lines(ctx, box.x, y + used - 4, box.w, bh - used - 8);
    });
  },

  health(ctx, pg) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const m = pg.m;
    const y0 = header(ctx, `${MONTHS[m]} health`, "Sleep, water, movement and energy");
    const n = dim(spec.year, m);
    const cols = [["Day", 0.09], ["Sleep", 0.11], ["Water", 0.27], ["Movement", 0.22], ["Energy", 0.16], ["Notes", 0.15]];
    const ws = cols.map(([, w]) => w * box.w);
    const headH = 18;
    const rh = (box.y + box.h - y0 - headH) / n;
    ctx.doc.rect(box.x, y0, box.w, headH).fill(p.tint);
    let x = box.x;
    cols.forEach(([h], i) => {
      T(ctx, "bold", 7.5, p.ink);
      text(ctx, h.toUpperCase(), x + 5, y0 + 5.5, { width: ws[i] - 6, characterSpacing: 0.8, ellipsis: true });
      x += ws[i];
    });
    const dn = dayNames(spec);
    for (let d = 1; d <= n; d++) {
      const y = y0 + headH + (d - 1) * rh;
      const c = col(dow(spec.year, m, d), spec.weekStart);
      if (isWeekend(spec, c)) ctx.doc.rect(box.x, y, box.w, rh).fill(p.tint);
      hline(ctx, box.x, box.x + box.w, y + rh, p.line, 0.4);
      T(ctx, "bold", Math.min(7.5, rh * 0.5), p.soft);
      text(ctx, `${d} ${dn[c].slice(0, 2)}`, box.x + 5, y + rh / 2 - 3.5, { width: ws[0] });
      // water: eight little glasses
      const wx = box.x + ws[0] + ws[1];
      const r = Math.min(rh * 0.28, (ws[2] - 10) / 16 - 0.5);
      for (let k = 0; k < 8; k++) {
        ctx.doc.save().lineWidth(0.5).strokeColor(p.line);
        ctx.doc.circle(wx + 6 + r + k * ((ws[2] - 12) / 8), y + rh / 2, r).stroke();
        ctx.doc.restore();
      }
      // energy: five dots
      const ex = box.x + ws[0] + ws[1] + ws[2] + ws[3];
      for (let k = 0; k < 5; k++) {
        ctx.doc.save().lineWidth(0.5).strokeColor(p.line);
        ctx.doc.circle(ex + 8 + k * ((ws[4] - 12) / 5), y + rh / 2, Math.min(rh * 0.22, 3.2)).stroke();
        ctx.doc.restore();
      }
    }
    let xx = box.x;
    ws.slice(0, -1).forEach((w) => {
      xx += w;
      ctx.doc.save().lineWidth(0.4).strokeColor(p.line).moveTo(xx, y0).lineTo(xx, box.y + box.h).stroke().restore();
    });
  },

  custom(ctx, pg) {
    drawCustomPage(ctx, pg.page, pg.m, { header, T, text, hline, rrect, lines, dots, star });
  },

  spending(ctx, pg) {
    const { box } = ctx.page;
    const { p } = ctx;
    const S = ctx.page.scale;
    const y0 = header(ctx, `${MONTHS[pg.m]} spending`, "Write down every purchase, big or small");
    // budget, spent, left
    const gap = 10 * S;
    const bw = (box.w - gap * 2) / 3;
    const bh = 44 * S;
    ["Budget", "Spent", "Left"].forEach((label, i) => {
      const x = box.x + i * (bw + gap);
      rrect(ctx, x, y0, bw, bh, 6 * S, { fill: i === 2 ? p.tint : null, stroke: p.line });
      T(ctx, "bold", 8, p.soft);
      text(ctx, label.toUpperCase(), x + 10, y0 + 8, { characterSpacing: 1.2 });
      T(ctx, "display", 14, p.accent);
      text(ctx, "$", x + 10, y0 + bh - 22 * S);
    });
    // categories, totalled at the end of the month
    const cats = ["Food", "Home", "Transport", "Fun", "Health", "Other"];
    const catH = 40 * S;
    const footY = box.y + box.h - catH;
    const cw = box.w / cats.length;
    T(ctx, "bold", 8, p.soft);
    cats.forEach((c, i) => {
      const x = box.x + i * cw;
      rrect(ctx, x + 2, footY, cw - 4, catH, 5 * S, { stroke: p.line });
      T(ctx, "bold", 7.5, p.soft);
      text(ctx, c.toUpperCase(), x + 2, footY + 6, { width: cw - 4, align: "center", characterSpacing: 0.8 });
    });
    // the log
    const tableTop = y0 + bh + 14 * S;
    const headers = [["Date", 0.12], ["What", 0.46], ["Category", 0.24], ["Amount", 0.18]];
    const headH = 18;
    ctx.doc.rect(box.x, tableTop, box.w, headH).fill(p.tint);
    let x = box.x;
    const ws = headers.map(([, w]) => w * box.w);
    headers.forEach(([h], i) => {
      T(ctx, "bold", 8, p.ink);
      text(ctx, h.toUpperCase(), x + 6, tableTop + 5.5, { characterSpacing: 1 });
      x += ws[i];
    });
    const avail = footY - 12 * S - tableTop - headH;
    const rows = Math.max(8, Math.floor(avail / (19 * S)));
    const rh = avail / rows;
    for (let r = 1; r <= rows; r++) hline(ctx, box.x, box.x + box.w, tableTop + headH + r * rh, p.line, 0.5);
    let xx = box.x;
    ws.slice(0, -1).forEach((w) => {
      xx += w;
      ctx.doc.save().lineWidth(0.4).strokeColor(p.line).moveTo(xx, tableTop).lineTo(xx, tableTop + headH + rows * rh).stroke().restore();
    });
  },

  stickers(ctx) {
    const { box } = ctx.page;
    const { spec, p, doc } = ctx;
    const S = ctx.page.scale;
    const y0 = header(ctx, "Stickers", ctx.format === "ipad" ? "Lasso one, copy it, paste it on any page" : "Print this page on sticker paper, or color them in");
    const words = ["today!", "due", "payday", "birthday", "rest day", "done", "yay", "appointment", "trip", "important", "self-care", "new book", "deadline", "date night", "workout", "call mom"];
    const months = MONTHS.map((x) => x.slice(0, 3));
    // a row of little drawings in every style
    const drawings = ["sprig", "eucalyptus", "flowers", "stars", "moon", "hearts", "bow", "butterflies", "cherries", "sun", "waves", "mountains", "books", "coffee"];
    const area = box.y + box.h - y0;
    const dh = area * 0.3;
    const per = 7;
    const cw = box.w / per;
    drawings.forEach((name, i) => {
      const r = Math.floor(i / per);
      const cx = box.x + cw * ((i % per) + 0.5);
      const cy = y0 + (dh / 2) * (r + 0.5) + 4;
      motif(doc, name, cx, cy, Math.min(cw, dh / 2) * 0.72, r ? { ...p, accent: p.accent2, accent2: p.accent } : p);
    });
    // word pills
    let x = box.x;
    let y = y0 + dh + 14 * S;
    const ph = 30 * S;
    words.forEach((w, i) => {
      T(ctx, "hand", 20, i % 3 === 1 ? p.ink : p.paper);
      const tw = doc.widthOfString(w) + 28 * S;
      if (x + tw > box.x + box.w) {
        x = box.x;
        y += ph + 10 * S;
      }
      const fill = [p.accent, p.tint, p.accent2][i % 3];
      rrect(ctx, x, y, tw, ph, ph / 2, { fill });
      const fs = T(ctx, "hand", 20, i % 3 === 1 ? p.ink : p.paper);
      text(ctx, w, x, y + ph / 2 - fs * 0.62, { width: tw, align: "center" });
      x += tw + 10 * S;
    });
    // month tabs
    y += ph + 22 * S;
    const mw = (box.w - 11 * 6 * S) / 12;
    months.forEach((mo, i) => {
      const mx = box.x + i * (mw + 6 * S);
      rrect(ctx, mx, y, mw, 30 * S, 4, { fill: i % 2 ? p.accent2 : p.accent });
      const fs = T(ctx, "bold", 9, p.paper);
      text(ctx, mo.toUpperCase(), mx, y + 15 * S - fs * 0.45, { width: mw, align: "center", characterSpacing: 0.6 });
    });
    // stars, hearts and checkmarks to fill the rest
    y += 30 * S + 18 * S;
    const left = box.y + box.h - y;
    const n = ctx.page.small ? 6 : 8;
    const rows = Math.max(1, Math.floor(left / (box.w / n)));
    const sw = box.w / n;
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < n; k++) {
        const cx = box.x + sw * (k + 0.5);
        const cy = y + r * (left / rows) + left / rows / 2;
        const sz = Math.min(sw, left / rows) * 0.3;
        const kind = (r + k) % 4;
        const color = (r + k) % 2 ? p.accent : p.accent2;
        if (kind === 0) motif(doc, "hearts", cx, cy, sz * 2.4, p);
        else if (kind === 1) star(ctx, cx, cy, sz, color);
        else if (kind === 2) {
          doc.save().lineWidth(2).lineCap("round").lineJoin("round").strokeColor(color);
          doc.moveTo(cx - sz * 0.7, cy).lineTo(cx - sz * 0.15, cy + sz * 0.55).lineTo(cx + sz * 0.8, cy - sz * 0.6).stroke().restore();
        } else {
          doc.save().circle(cx, cy, sz * 0.75).fill(color).restore();
        }
      }
    }
  },

  mystickers(ctx, pg) {
    const { box } = ctx.page;
    const { doc } = ctx;
    const y0 = header(ctx, pg.from ? "My stickers, continued" : "My stickers", ctx.format === "ipad" ? "Lasso one, copy it, paste it on any page" : "Print this page on sticker paper and cut them out");
    const items = ctx.stickers.slice(pg.from, pg.from + 12);
    const cols = ctx.page.small ? 2 : 3;
    const rows = Math.max(2, Math.ceil(items.length / cols));
    const gap = 14 * ctx.page.scale;
    const cw = (box.w - gap * (cols - 1)) / cols;
    const ch = Math.min(cw * 1.1, (box.y + box.h - y0 - gap * (rows - 1)) / rows);
    items.forEach((img, i) => {
      const x = box.x + (i % cols) * (cw + gap);
      const y = y0 + Math.floor(i / cols) * (ch + gap);
      try {
        doc.image(img, x + 4, y + 4, { fit: [cw - 8, ch - 8], align: "center", valign: "center" });
      } catch {
        /* a picture PDFKit can't read is skipped */
      }
    });
  },

  notes(ctx) {
    const { box } = ctx.page;
    const y0 = header(ctx, "Notes", null, { size: 22 });
    if (ctx.spec.pages.notesStyle === "lined") lines(ctx, box.x, y0, box.w, box.y + box.h - y0);
    else dots(ctx, box.x, y0, box.w, box.y + box.h - y0);
  },
};

/* ---------- trackers ---------- */

function table(ctx, y0, headers, widths, { rowH, stars: starCol, checkbox } = {}) {
  const { box } = ctx.page;
  const p = ctx.p;
  const S = ctx.page.scale;
  const rh = rowH ?? 26 * S;
  const total = widths.reduce((a, b) => a + b, 0);
  const ws = widths.map((w) => (w / total) * box.w);
  let x = box.x;
  ctx.doc.rect(box.x, y0, box.w, 20).fill(p.tint);
  headers.forEach((h, i) => {
    T(ctx, "bold", 8.5, p.ink);
    text(ctx, h.toUpperCase(), x + 8, y0 + 6, { width: ws[i] - 10, characterSpacing: 1, ellipsis: true });
    x += ws[i];
  });
  const rows = Math.floor((box.y + box.h - y0 - 20) / rh);
  for (let r = 0; r < rows; r++) {
    const y = y0 + 20 + (r + 1) * rh;
    hline(ctx, box.x, box.x + box.w, y, p.line, 0.6);
    let xx = box.x;
    ws.forEach((w, i) => {
      if (i > 0) {
        ctx.doc.save().lineWidth(0.4).strokeColor(p.line).moveTo(xx, y - rh + 4).lineTo(xx, y - 4).stroke().restore();
      }
      if (i === starCol) for (let k = 0; k < 5; k++) star(ctx, xx + 12 + k * Math.min(15, (w - 16) / 5), y - rh / 2, Math.min(5.5, rh / 4), p.line);
      if (i === 0 && checkbox) rrect(ctx, xx + 7, y - rh / 2 - 4.5, 9, 9, 2, { stroke: p.soft, lw: 0.6 });
      xx += w;
    });
  }
}

const TRACKER_DRAW = {
  reading(ctx, t) {
    const { box } = ctx.page;
    const p = ctx.p;
    const S = ctx.page.scale;
    let y = header(ctx, "Reading log", t.target ? `Goal: ${t.target} books` : "Every book this year");
    if (t.target) {
      const n = t.target;
      const per = Math.min(n, 25);
      const sw = Math.min(16, (box.w - 4) / per - 3);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / per);
        const x = box.x + (i % per) * (sw + 3);
        const hh = 30 * S + ((i * 7) % 5) * 2;
        rrect(ctx, x, y + r * 42 * S + (40 * S - hh), sw, hh, 2, { stroke: i % 2 ? p.accent : p.accent2, lw: 0.8 });
      }
      T(ctx, "hand", 13, p.soft);
      y += Math.ceil(n / per) * 42 * S + 2;
      text(ctx, "color one in for every book you finish", box.x, y);
      y += 22;
    }
    table(ctx, y, ["Title", "Author", "Rating", "Month"], [4, 3, 2.2, 1.3], { stars: 2 });
  },
  jobs(ctx) {
    const y = header(ctx, "Job applications", "Every application, so nothing slips");
    const { box } = ctx.page;
    table(ctx, y, ["Company", "Role", "Applied", "Status", "Next step"], [3, 3, 1.4, 1.6, 2.6]);
    T(ctx, "body", 8, ctx.p.soft);
    text(ctx, "Status: applied · screen · interview · offer · no", box.x, box.y + box.h + 6);
  },
  mood(ctx) {
    const { box } = ctx.page;
    const { spec, p } = ctx;
    const y0 = header(ctx, "Year in pixels", "One color for every day's mood");
    const legend = [["great", p.accent], ["good", p.accent2], ["okay", p.tint], ["low", p.line], ["rough", p.soft]];
    const lw = box.w / legend.length;
    legend.forEach(([l, c], i) => {
      rrect(ctx, box.x + i * lw, y0, 12, 12, 2, { fill: c, stroke: p.line, lw: 0.5 });
      T(ctx, "body", 9, p.ink);
      text(ctx, l, box.x + i * lw + 17, y0 + 1);
    });
    const top = y0 + 26;
    const labelW = 18;
    const cw = (box.w - labelW) / 12;
    const ch = (box.y + box.h - top - 14) / 31;
    for (let m = 0; m < 12; m++) {
      T(ctx, "bold", 8, p.soft);
      text(ctx, MONTHS[m][0], box.x + labelW + m * cw, top, { width: cw, align: "center" });
      const n = dim(spec.year, m);
      for (let d = 1; d <= n; d++) rrect(ctx, box.x + labelW + m * cw + 2, top + 12 + (d - 1) * ch + 1, cw - 4, ch - 2, 2, { stroke: p.line, lw: 0.5 });
    }
    for (let d = 1; d <= 31; d++) {
      T(ctx, "body", 6.5, p.soft);
      text(ctx, String(d), box.x, top + 12 + (d - 1) * ch + ch / 2 - 3.5, { width: labelW - 4, align: "right" });
    }
  },
  budget(ctx, t) {
    const { box } = ctx.page;
    const p = ctx.p;
    const S = ctx.page.scale;
    let y = header(ctx, "Savings & money", t.target ? `Saving for: ${t.target}` : "Month by month");
    // savings bar
    T(ctx, "bold", 9, p.soft);
    text(ctx, "SAVINGS GOAL", box.x, y, { characterSpacing: 1.2 });
    const bw = box.w;
    rrect(ctx, box.x, y + 14, bw, 18 * S, 9 * S, { stroke: p.accent, lw: 0.9 });
    for (let i = 1; i < 10; i++) hline(ctx, box.x + (bw * i) / 10, box.x + (bw * i) / 10, y + 14, p.line, 0.5);
    for (let i = 1; i < 10; i++) ctx.doc.save().lineWidth(0.5).strokeColor(p.line).moveTo(box.x + (bw * i) / 10, y + 16).lineTo(box.x + (bw * i) / 10, y + 12 + 18 * S).stroke().restore();
    y += 14 + 18 * S + 18;
    const headers = ["Month", "Income", "Saved", "Spent", "Notes"];
    const ws = [1.4, 1.3, 1.3, 1.3, 3];
    const total = ws.reduce((a, b) => a + b, 0);
    const rh = (box.y + box.h - y - 20) / 12;
    ctx.doc.rect(box.x, y, box.w, 20).fill(p.tint);
    let x = box.x;
    headers.forEach((h, i) => {
      T(ctx, "bold", 8.5, p.ink);
      text(ctx, h.toUpperCase(), x + 8, y + 6, { characterSpacing: 1 });
      x += (ws[i] / total) * box.w;
    });
    for (let m = 0; m < 12; m++) {
      const yy = y + 20 + m * rh;
      T(ctx, "display", 12, p.accent);
      text(ctx, MONTHS[m].slice(0, 3), box.x + 8, yy + rh / 2 - 7);
      hline(ctx, box.x, box.x + box.w, yy + rh, p.line, 0.6);
    }
  },
  workout(ctx) {
    const y = header(ctx, "Movement log", "Walks, workouts, stretches: it all counts");
    table(ctx, y, ["Date", "What I did", "Minutes", "How I felt"], [1.2, 3.5, 1.2, 2.6]);
  },
  gratitude(ctx) {
    const { box } = ctx.page;
    const p = ctx.p;
    const S = ctx.page.scale;
    const y0 = header(ctx, "Gratitude list", "One good thing at a time");
    const rh = 22 * S;
    const rows = Math.floor((box.y + box.h - y0) / rh);
    for (let i = 0; i < rows; i++) {
      const y = y0 + (i + 1) * rh;
      T(ctx, "body", 8, p.soft);
      text(ctx, String(i + 1).padStart(2, "0"), box.x, y - 11);
      hline(ctx, box.x + 22, box.x + box.w, y, p.line, 0.6);
    }
  },
  watch(ctx) {
    const y = header(ctx, "Watch list", "Shows and movies, watched and to watch");
    table(ctx, y, ["Title", "Where", "Rating"], [4.5, 2, 2.2], { stars: 2, checkbox: true });
  },
  travel(ctx) {
    const y = header(ctx, "Places to go", "Big trips and tiny adventures");
    table(ctx, y, ["Place", "With", "When", "Notes"], [3.2, 2, 1.6, 3], { checkbox: true });
  },
  selfcare(ctx) {
    const { box } = ctx.page;
    const p = ctx.p;
    const S = ctx.page.scale;
    const y0 = header(ctx, "Self-care menu", "Pick one when you need it");
    const groups = [["5 minutes", "a glass of water, open a window, one song"], ["30 minutes", "a walk, a bath, call a friend"], ["A whole afternoon", "a café alone, a museum, a long nap"], ["When I'm low", "what helps me, who to text"]];
    const gh = (box.y + box.h - y0 - 3 * 12) / 4;
    groups.forEach(([g, hint], i) => {
      const y = y0 + i * (gh + 12);
      rrect(ctx, box.x, y, box.w, gh, 10 * S, { fill: p.tint });
      T(ctx, "display", 16, p.accent);
      text(ctx, g, box.x + 14, y + 10);
      T(ctx, "hand", 13, p.soft);
      text(ctx, hint, box.x + 14, y + 34, { width: box.w - 28 });
      lines(ctx, box.x + 14, y + 44, box.w - 28, gh - 52, 20 * S);
    });
  },
  custom(ctx, t) {
    const y = header(ctx, t.title || TRACKERS.custom.title, "My tracker");
    table(ctx, y, t.columns, t.columns.map((c, i) => (i === 0 ? 2 : 2.4)));
  },
};

/* ---------- iPad navigation ---------- */

function ipadNav(ctx, pg) {
  const { doc, p } = ctx;
  const { trim } = ctx.page;
  const tabW = 0.42 * IN;
  const x = trim.x + trim.w - tabW - 6;
  const top = 0.62 * IN;
  const th = (trim.h - top - 0.4 * IN) / 12;
  for (let m = 0; m < 12; m++) {
    const y = top + m * th;
    const active = pg.m === m;
    rrect({ doc, ...ctx }, x, y + 1.5, tabW, th - 3, 6, { fill: active ? p.accent : p.tint });
    doc.font(ctx.f.bold).fontSize(8).fillColor(active ? p.paper : p.soft);
    doc.text(MONTHS[m].slice(0, 3).toUpperCase(), x, y + th / 2 - 4, { width: tabW, align: "center", lineBreak: false });
    doc.goTo(x, y, tabW, th, `m${m + 1}`);
  }
  const links = [["Goals", "goals"], ["Year", "year"], ["Trackers", "trackers"], ["Routines", "routines"], ["Questions", "questions"], ["Notes", "notes"], ["Stickers", "stickers"]].filter(([, id]) => ctx.pages.some((q) => q.id === id));
  let lx = trim.x + 0.4 * IN;
  doc.font(ctx.f.bold).fontSize(8.5);
  for (const [label, id] of links) {
    const w = doc.widthOfString(label.toUpperCase(), { characterSpacing: 1.2 }) + 16;
    rrect({ doc, ...ctx }, lx, 0.22 * IN, w, 18, 9, { stroke: p.line, lw: 0.7 });
    doc.font(ctx.f.bold).fontSize(8.5).fillColor(p.soft).text(label.toUpperCase(), lx, 0.22 * IN + 5, { width: w, align: "center", characterSpacing: 1.2, lineBreak: false });
    doc.goTo(lx, 0.22 * IN, w, 18, id);
    lx += w + 6;
  }
}

/* ---------- print-shop cover ---------- */

function drawCover(doc, spec, theme, trim, service, pageCount, frontOnly) {
  const p = theme.palette;
  const spine = frontOnly ? 0 : pageCount * (SPINE_PER_PAGE[service] ?? 0);
  const W = frontOnly ? trim.w + 2 * BLEED : 2 * trim.w + spine + 2 * BLEED;
  const H = trim.h + 2 * BLEED;
  doc.addPage({ size: [W, H], margin: 0 });
  doc.rect(0, 0, W, H).fill(p.paper);
  const fx = frontOnly ? BLEED : BLEED + trim.w + spine; // front cover's left edge
  const S = Math.min(trim.w / 612, trim.h / 792);
  const ctx = { doc, spec, theme, p, f: theme.fonts, format: "cover", page: { scale: S, small: trim.w < 450, box: { x: fx + 0.5 * IN, y: BLEED + 0.5 * IN, w: trim.w - IN, h: trim.h - IN }, trim: { x: fx, y: BLEED, w: trim.w, h: trim.h } } };
  DRAW.cover(ctx);
  if (frontOnly) return;
  // back cover: a quiet motif and a clear area bottom-right for the barcode
  const bx = BLEED;
  motif(doc, theme.motif, bx + trim.w / 2, BLEED + trim.h * 0.42, 90 * S, p);
  doc.font(theme.fonts.hand).fontSize(16 * S + 4).fillColor(p.soft).text(spec.quote ? `“${spec.quote}”` : `${spec.year}, one page at a time.`, bx + 0.6 * IN, BLEED + trim.h * 0.55, { width: trim.w - 1.2 * IN, align: "center" });
  // spine text only when it's wide enough to print (KDP: 79+ pages)
  if (spine >= 0.2 * IN && pageCount >= 79) {
    doc.save();
    doc.translate(BLEED + trim.w + spine / 2, BLEED + trim.h / 2).rotate(90);
    doc.font(theme.fonts.display).fontSize(Math.min(spine * 0.55, 14)).fillColor(p.ink).text(`${spec.title}  ·  ${spec.year}`, -trim.h / 2, -spine * 0.3, { width: trim.h, align: "center", lineBreak: false });
    doc.restore();
  }
}
