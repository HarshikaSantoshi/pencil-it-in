/**
 * Pages the AI designs. The AI never draws: it picks from a small set of blocks
 * (tables, checklists, grids, boxes, lines...) and this file draws them. Every
 * value is checked and capped here, so any page someone describes prints cleanly.
 */
import { MONTHS, dim, dow, col, monthGrid, DAYS_MON, DAYS_SUN } from "./calendar.js";

export const BLOCK_TYPES = {
  table: 'a table to fill in. {"type":"table","columns":[{"label":"Date","width":1},{"label":"What","width":3}],"rowsFor":"days"|"months"|"weeks"|null}. rowsFor "days" gives one row per day of the month (monthly pages only), "months" 12 rows, "weeks" 5 rows; null fills the space with blank rows.',
  checklist: 'a checklist. {"type":"checklist","items":["Water plants","..."]} (empty items means blank checkboxes)',
  grid: 'a grid of little circles or boxes to fill in, like a habit tracker. {"type":"grid","rows":["Water","Stretch"] or "days","columns":["Mon","Tue"] or "days","cell":"circle"|"box"}. "days" means the days of the month (monthly pages only).',
  boxes: 'a row of labelled boxes for numbers or short notes. {"type":"boxes","labels":["Budget","Spent","Left"],"prefix":"$"}',
  rating: 'a row of stars or circles to color in. {"type":"rating","label":"Energy","count":5,"shape":"star"|"circle"}',
  prompt: 'a question with space to write. {"type":"prompt","text":"What went well?"}',
  lines: 'lined space to write. {"type":"lines"}',
  dots: 'dot-grid space to draw or write. {"type":"dots"}',
  calendar: 'a small calendar of the month (monthly pages only). {"type":"calendar"}',
};

const s = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const strs = (v, n, max) => (Array.isArray(v) ? v.map((x) => s(x, n)).filter(Boolean).slice(0, max) : []);
const SIZES = { s: 1, m: 2, l: 3, fill: 4 };

function normBlock(b) {
  if (!b || typeof b !== "object" || !BLOCK_TYPES[b.type]) return null;
  const out = { type: b.type, title: s(b.title, 40), size: SIZES[b.size] ? b.size : "m", half: b.half === true };
  if (b.type === "table") {
    out.columns = (Array.isArray(b.columns) ? b.columns : [])
      .map((c) => (typeof c === "string" ? { label: s(c, 18), width: 1 } : { label: s(c?.label, 18), width: Math.max(0.5, Math.min(5, Number(c?.width) || 1)) }))
      .filter((c) => c.label)
      .slice(0, 6);
    if (!out.columns.length) out.columns = [{ label: "Date", width: 1 }, { label: "Notes", width: 4 }];
    out.rowsFor = ["days", "months", "weeks"].includes(b.rowsFor) ? b.rowsFor : null;
  }
  if (b.type === "checklist") out.items = strs(b.items, 34, 14);
  if (b.type === "grid") {
    out.rows = b.rows === "days" ? "days" : strs(b.rows, 22, 14);
    out.columns = b.columns === "days" ? "days" : strs(b.columns, 10, 16);
    if (out.rows !== "days" && !out.rows.length) out.rows = ["", "", "", "", ""];
    if (out.columns !== "days" && !out.columns.length) out.columns = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    if (out.rows === "days" && out.columns === "days") out.columns = ["", "", "", "", ""];
    out.cell = b.cell === "box" ? "box" : "circle";
  }
  if (b.type === "boxes") {
    out.labels = strs(b.labels, 18, 6);
    if (!out.labels.length) out.labels = ["", "", ""];
    out.prefix = s(b.prefix, 3);
  }
  if (b.type === "rating") {
    out.label = s(b.label, 24);
    out.count = Math.max(3, Math.min(10, Number.parseInt(b.count, 10) || 5));
    out.shape = b.shape === "circle" ? "circle" : "star";
  }
  if (b.type === "prompt") {
    out.text = s(b.text, 110);
    if (!out.text) return null;
  }
  return out;
}

/** Check and cap one page the AI (or a share link) describes. */
export function normalizeCustomPage(p) {
  if (!p || typeof p !== "object") return null;
  const title = s(p.title, 34);
  const blocks = (Array.isArray(p.blocks) ? p.blocks : []).map(normBlock).filter(Boolean).slice(0, 8);
  if (!title || !blocks.length) return null;
  const monthly = p.repeat === "monthly";
  // month-only blocks make no sense on a one-off page
  for (const b of blocks) {
    if (monthly) continue;
    if (b.type === "table" && b.rowsFor === "days") b.rowsFor = null;
    if (b.type === "grid" && b.rows === "days") b.rows = ["", "", "", "", "", ""];
    if (b.type === "grid" && b.columns === "days") b.columns = ["", "", "", "", "", "", ""];
    if (b.type === "calendar") b.type = "lines";
  }
  return { title, subtitle: s(p.subtitle, 60), repeat: monthly ? "monthly" : "once", blocks };
}

/* ---------- drawing ---------- */

export function drawCustomPage(ctx, page, m, H) {
  const { box } = ctx.page;
  const { p, doc, spec } = ctx;
  const S = ctx.page.scale;
  const title = m !== undefined ? `${MONTHS[m]}: ${page.title}` : page.title;
  const y0 = H.header(ctx, title, page.subtitle || null);
  const gap = 12 * S;

  // rows of blocks: two "half" blocks in a row sit side by side
  const rows = [];
  for (let i = 0; i < page.blocks.length; i++) {
    const b = page.blocks[i];
    if (b.half && page.blocks[i + 1]?.half) {
      rows.push([b, page.blocks[i + 1]]);
      i++;
    } else rows.push([b]);
  }
  const fixedH = (b) => (b.type === "boxes" ? 48 * S + (b.title ? 16 : 0) : b.type === "rating" ? 30 * S : null);
  const rowFixed = (r) => (r.every((b) => fixedH(b) !== null) ? Math.max(...r.map(fixedH)) : null);
  const rowWeight = (r) => Math.max(...r.map((b) => SIZES[b.size]));
  const avail = box.y + box.h - y0 - gap * (rows.length - 1);
  const fixedTotal = rows.reduce((t, r) => t + (rowFixed(r) ?? 0), 0);
  const weightTotal = rows.reduce((t, r) => t + (rowFixed(r) === null ? rowWeight(r) : 0), 0) || 1;
  let y = y0;
  for (const r of rows) {
    const h = rowFixed(r) ?? ((avail - fixedTotal) * rowWeight(r)) / weightTotal;
    const w = (box.w - gap * (r.length - 1)) / r.length;
    r.forEach((b, i) => {
      doc.save();
      drawBlock(ctx, b, box.x + i * (w + gap), y, w, h, m, H, spec, p, S);
      doc.restore();
    });
    y += h + gap;
  }
}

function label(ctx, H, text, x, y, w) {
  H.T(ctx, "bold", 8.5, ctx.p.soft);
  H.text(ctx, text.toUpperCase(), x, y, { width: w, characterSpacing: 1.2, ellipsis: true });
  return 16;
}

function drawBlock(ctx, b, x, y, w, h, m, H, spec, p, S) {
  const doc = ctx.doc;
  let top = y;
  if (b.title && b.type !== "prompt") top += label(ctx, H, b.title, x, y, w);
  const hh = y + h - top;
  const days = m !== undefined ? dim(spec.year, m) : 0;
  const dayNames = spec.weekStart === "sun" ? DAYS_SUN : DAYS_MON;

  if (b.type === "table") {
    const total = b.columns.reduce((t, c) => t + c.width, 0);
    const ws = b.columns.map((c) => (c.width / total) * w);
    const headH = 18;
    doc.rect(x, top, w, headH).fill(p.tint);
    let xx = x;
    b.columns.forEach((c, i) => {
      H.T(ctx, "bold", 7.5, p.ink);
      H.text(ctx, c.label.toUpperCase(), xx + 5, top + 5.5, { width: ws[i] - 8, characterSpacing: 0.8, ellipsis: true });
      xx += ws[i];
    });
    const labels = b.rowsFor === "days" && days ? Array.from({ length: days }, (_, d) => `${d + 1} ${dayNames[col(dow(spec.year, m, d + 1), spec.weekStart)].slice(0, 2)}`) : b.rowsFor === "months" ? MONTHS.map((n) => n.slice(0, 3)) : b.rowsFor === "weeks" ? ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"] : null;
    const n = labels ? labels.length : Math.max(3, Math.floor((hh - headH) / (20 * S)));
    const rh = (hh - headH) / n;
    for (let r = 0; r < n; r++) {
      const ry = top + headH + r * rh;
      H.hline(ctx, x, x + w, ry + rh, p.line, 0.5);
      if (labels) {
        H.T(ctx, "bold", Math.min(7.5, rh * 0.55), p.soft);
        H.text(ctx, labels[r], x + 5, ry + rh / 2 - Math.min(7.5, rh * 0.55) / 2, { width: ws[0] - 6 });
      }
    }
    xx = x;
    ws.slice(0, -1).forEach((cw) => {
      xx += cw;
      doc.save().lineWidth(0.4).strokeColor(p.line).moveTo(xx, top).lineTo(xx, top + hh).stroke().restore();
    });
  }

  if (b.type === "checklist") {
    const n = Math.max(b.items.length, Math.floor(hh / (20 * S)), 1);
    const rh = Math.min(26 * S, hh / n);
    for (let r = 0; r < n && (r + 1) * rh <= hh + 0.5; r++) {
      const ry = top + r * rh;
      H.rrect(ctx, x + 2, ry + rh / 2 - 5, 10, 10, 2, { stroke: p.soft, lw: 0.6 });
      if (b.items[r]) {
        H.T(ctx, "hand", 15, p.ink);
        H.text(ctx, b.items[r], x + 20, ry + rh / 2 - 9, { width: w - 22, ellipsis: true });
      } else H.hline(ctx, x + 20, x + w, ry + rh / 2 + 6, p.line, 0.5);
    }
  }

  if (b.type === "grid") {
    const rowLabels = b.rows === "days" ? Array.from({ length: days || 31 }, (_, d) => String(d + 1)) : b.rows;
    const colLabels = b.columns === "days" ? Array.from({ length: days || 31 }, (_, d) => String(d + 1)) : b.columns;
    const hasRowLabels = rowLabels.some(Boolean);
    const lw = hasRowLabels ? Math.min(w * 0.3, b.rows === "days" ? 24 : w * 0.3) : 0;
    const headH = colLabels.some(Boolean) ? 14 : 0;
    const cw = (w - lw) / colLabels.length;
    const rh = (hh - headH) / rowLabels.length;
    const r0 = Math.min(cw, rh) * 0.32;
    H.T(ctx, "bold", Math.min(7, cw * 0.6), p.soft);
    colLabels.forEach((c, i) => c && H.text(ctx, c, x + lw + i * cw, top + 3, { width: cw, align: "center" }));
    rowLabels.forEach((rl, r) => {
      const ry = top + headH + r * rh;
      if (rl) {
        if (b.rows === "days") {
          H.T(ctx, "bold", Math.min(7.5, rh * 0.6), p.soft);
          H.text(ctx, rl, x, ry + rh / 2 - 3.5, { width: lw - 4 });
        } else {
          H.T(ctx, "hand", Math.min(15, rh * 0.75), p.ink);
          H.text(ctx, rl, x, ry + rh / 2 - Math.min(15, rh * 0.75) * 0.6, { width: lw - 6, ellipsis: true });
        }
      }
      H.hline(ctx, x, x + w, ry + rh, p.line, 0.4);
      for (let c = 0; c < colLabels.length; c++) {
        const cx = x + lw + (c + 0.5) * cw;
        const cy = ry + rh / 2;
        doc.save().lineWidth(0.6).strokeColor(p.line);
        if (b.cell === "box") doc.rect(cx - r0, cy - r0, r0 * 2, r0 * 2).stroke();
        else doc.circle(cx, cy, r0).stroke();
        doc.restore();
      }
    });
  }

  if (b.type === "boxes") {
    const g = 10 * S;
    const bw = (w - g * (b.labels.length - 1)) / b.labels.length;
    b.labels.forEach((l, i) => {
      const bx = x + i * (bw + g);
      H.rrect(ctx, bx, top, bw, hh, 6 * S, { stroke: p.line, fill: i === b.labels.length - 1 ? p.tint : null });
      H.T(ctx, "bold", 7.5, p.soft);
      H.text(ctx, l.toUpperCase(), bx + 8, top + 7, { width: bw - 12, characterSpacing: 1, ellipsis: true });
      if (b.prefix) {
        H.T(ctx, "display", 13, p.accent);
        H.text(ctx, b.prefix, bx + 8, top + hh - 20 * S);
      }
    });
  }

  if (b.type === "rating") {
    let rx = x;
    if (b.label) {
      H.T(ctx, "bold", 8.5, p.soft);
      H.text(ctx, b.label.toUpperCase(), x, top + hh / 2 - 4, { characterSpacing: 1.2 });
      rx = x + Math.min(w * 0.4, doc.widthOfString(b.label.toUpperCase(), { characterSpacing: 1.2 }) + 16);
    }
    const r = Math.min(9, hh * 0.32);
    for (let i = 0; i < b.count; i++) {
      const cx = rx + r + i * (r * 2.8);
      if (cx > x + w) break;
      if (b.shape === "star") H.star(ctx, cx, top + hh / 2, r, p.accent);
      else doc.save().lineWidth(0.7).strokeColor(p.accent).circle(cx, top + hh / 2, r * 0.8).stroke().restore();
    }
  }

  if (b.type === "prompt") {
    H.T(ctx, "hand", 18, p.accent);
    doc.text(b.text, x, top, { width: w });
    const used = doc.heightOfString(b.text, { width: w });
    H.lines(ctx, x, top + used - 4, w, hh - used);
  }

  if (b.type === "lines") H.lines(ctx, x, top - 6, w, hh + 4);
  if (b.type === "dots") H.dots(ctx, x, top, w, hh);

  if (b.type === "calendar" && m !== undefined) {
    const grid = monthGrid(spec.year, m, spec.weekStart);
    const cw = w / 7;
    const rows = grid.length;
    const rh = (hh - 14) / rows;
    H.T(ctx, "bold", 7, p.soft);
    dayNames.forEach((d, i) => H.text(ctx, d.slice(0, 2).toUpperCase(), x + i * cw, top, { width: cw, align: "center" }));
    grid.forEach((week, r) =>
      week.forEach((d, c) => {
        if (!d) return;
        H.rrect(ctx, x + c * cw + 1.5, top + 14 + r * rh + 1.5, cw - 3, rh - 3, 4, { stroke: p.line });
        H.T(ctx, "bold", 7.5, p.soft);
        H.text(ctx, String(d), x + c * cw + 5, top + 14 + r * rh + 5);
      }),
    );
  }
}
