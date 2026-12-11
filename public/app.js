// Pencil It In front end: keeps one "spec" (the planner's design), shows a live
// preview drawn by the server, and downloads the finished PDFs.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const PALETTE_NAMES = { paper: "Paper", ink: "Text", soft: "Soft text", accent: "Accent", accent2: "Accent 2", line: "Lines", tint: "Fills" };
const FONT_ROLES = { display: "Headings", body: "Body", bold: "Bold", hand: "Handwriting" };
const MOTIF_NAMES = { "": "The theme's own", sprig: "Sprigs", eucalyptus: "Eucalyptus", flowers: "Flowers", stars: "Stars and moons", moon: "Moon phases", hearts: "Hearts", bow: "Bows", butterflies: "Butterflies", cherries: "Cherries", sun: "Retro suns", waves: "Waves", mountains: "Mountains", books: "Books", coffee: "Coffee", none: "None" };
// Which page switch belongs to which block in "Pages and order".
const BLOCK_TOGGLE = { intentions: "intentions", vision: "vision", yearAtGlance: "yearAtGlance", routines: "routines", questions: "questions", stickers: "stickers" };
const MONTH_PARTS = ["monthly", "habits", "health", "spending", "weekly", "reflection", "questionsMonthly"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

let meta;
let spec;
let pdfDoc = null;
let pageNum = 1;

// pdf.js (Mozilla) draws the real PDF pages into the preview.
import * as pdfjsLib from "/vendor/pdf.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";

// ---------- helpers ----------
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
}

async function api(path, body) {
  const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Something went wrong. Try again.");
  }
  return res;
}

const encode = (obj) => {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const decode = (str) => {
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
};

const palette = (s) => ({ ...meta.themes[s.theme].palette, ...s.colors });
const fonts = (s) => ({ ...meta.themes[s.theme].fonts, ...s.fonts });
const clone = (x) => JSON.parse(JSON.stringify(x));

function loadFontFaces() {
  const css = Object.keys(meta.fonts).map((k) => `@font-face{font-family:"pf-${k}";src:url(/fonts/${k}.woff) format("woff");font-display:swap}`).join("");
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
}

// A little cover, drawn in CSS with the planner's own colors and fonts.
function miniCover(s) {
  const p = palette(s);
  const f = fonts(s);
  return `<div class="mini" style="background:${p.paper};color:${p.ink}">
    <span class="y" style="font-family:'pf-${f.display}';color:${p.accent}">${s.year}</span>
    <span class="t" style="font-family:'pf-${f.display}'">${esc(s.title)}</span>
    <span class="dots">${["accent", "accent2", "tint", "soft"].map((k) => `<i style="background:${p[k]}"></i>`).join("")}</span>
  </div>`;
}

// ---------- start: presets, gallery, AI ----------
function renderPresets() {
  $("#presets").innerHTML = meta.presets
    .map((p) => `<button type="button" class="cover-card" data-preset="${p.id}" aria-pressed="false">${miniCover(p.spec)}<b>${esc(p.name)}</b><small>${esc(p.blurb)}</small></button>`)
    .join("");
}
$("#presets").addEventListener("click", (e) => {
  const card = e.target.closest("[data-preset]");
  if (!card) return;
  const p = meta.presets.find((x) => x.id === card.dataset.preset);
  setSpec({ ...clone(p.spec), name: spec?.name ?? "", year: spec?.year ?? p.spec.year }, `Started from ${p.name}.`);
  $$("#presets [data-preset]").forEach((b) => b.setAttribute("aria-pressed", String(b === card)));
});

let galleryItems = [];
async function loadGallery() {
  try {
    const { items } = await (await api("/api/gallery")).json();
    galleryItems = items;
    $("#gallery").innerHTML = items.length
      ? items.map((g) => `<button type="button" class="cover-card" data-g="${esc(g.id)}">${miniCover(g.spec)}<b>${esc(g.spec.title)}</b><small>${esc(g.vibe || meta.themes[g.spec.theme].name)}${g.by ? `<br>by ${esc(g.by)}` : ""}</small></button>`).join("")
      : `<p class="empty">No shared planners yet. Design one and share it to be the first.</p>`;
  } catch {
    $("#gallery").innerHTML = `<p class="empty">Couldn't load the gallery. Refresh to try again.</p>`;
  }
}
$("#gallery").addEventListener("click", (e) => {
  const card = e.target.closest("[data-g]");
  if (!card) return;
  const g = galleryItems.find((x) => x.id === card.dataset.g);
  setSpec({ ...clone(g.spec), name: spec.name, goals: spec.goals, year: spec.year }, `Started from "${g.spec.title}". Your name and goals stayed.`);
});

$$(".tabs [role=tab]").forEach((tab) =>
  tab.addEventListener("click", () => {
    $$(".tabs [role=tab]").forEach((t) => {
      t.setAttribute("aria-selected", String(t === tab));
      $(`#${t.getAttribute("aria-controls")}`).hidden = t !== tab;
    });
    if (tab.id === "tab-gallery") loadGallery();
  }),
);

$$(".chips").forEach((group) =>
  group.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    if (group.hasAttribute("data-single")) $$("button", group).forEach((x) => x.setAttribute("aria-pressed", "false"));
    b.setAttribute("aria-pressed", String(on));
  }),
);
const picked = (name) => $$(`.chips[data-name=${name}] [aria-pressed=true]`).map((b) => b.textContent).join(", ");

async function runDesign(form, body, done) {
  const btn = $("button[type=submit]", form);
  const status = $(".status", form);
  btn.disabled = true;
  status.className = "status";
  status.textContent = "Designing your planner. This takes about 10 seconds…";
  try {
    const { spec: next } = await (await api("/api/design", body)).json();
    setSpec(next, done);
    status.textContent = "";
  } catch (err) {
    status.className = "status err";
    status.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}

$("#describe").addEventListener("submit", (e) => {
  e.preventDefault();
  const prompt = $("#d-text").value.trim();
  if (!prompt) return $("#d-text").focus();
  runDesign(e.target, { prompt, answers: { name: spec.name } }, "Here's your planner. Change anything below.");
});

$("#questions").addEventListener("submit", (e) => {
  e.preventDefault();
  const answers = {
    "This year is about": picked("focus"),
    "It should feel": picked("feel"),
    "Colors they love": $("#q-colors").value,
    "Things to track": $("#q-track").value,
    name: $("#q-name").value.trim(),
  };
  if (!answers["This year is about"] && !answers["It should feel"] && !answers["Colors they love"] && !answers["Things to track"]) {
    const s = $(".status", e.target);
    s.className = "status err";
    s.textContent = "Pick at least one thing your year is about.";
    return;
  }
  runDesign(e.target, { answers }, "Here's your planner. Change anything below.");
});

$("#remix").addEventListener("submit", (e) => {
  e.preventDefault();
  const prompt = $("#r-text").value.trim();
  if (!prompt) return $("#r-text").focus();
  runDesign(e.target, { prompt, base: spec }, "Changed it.");
});

// Match a picture: shrink it in the browser, then let the AI read its colors and mood.
let inspoImage = null;
function shrink(file, max = 1024) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("That file didn't open as a picture. Try a JPG or PNG."));
    img.src = URL.createObjectURL(file);
  });
}
$("#i-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  const form = $("#inspo");
  const status = $(".status", form);
  if (!file) return;
  try {
    const url = await shrink(file);
    inspoImage = { mimeType: "image/jpeg", base64: url.split(",")[1] };
    Object.assign($("#i-preview"), { src: url, hidden: false });
    $("#i-label").textContent = "Choose a different picture";
    $("button[type=submit]", form).disabled = false;
    status.className = "status";
    status.textContent = "";
  } catch (err) {
    status.className = "status err";
    status.textContent = err.message;
  }
});
$("#inspo").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!inspoImage) return;
  const btn = $("button[type=submit]", e.target);
  const status = $(".status", e.target);
  btn.disabled = true;
  status.className = "status";
  status.textContent = "Reading the colors and mood of your picture…";
  try {
    const { spec: next, mood } = await (await api("/api/inspo", { image: inspoImage, base: spec })).json();
    setSpec(next, mood ? `Matched: ${mood}.` : "Matched your picture.");
    if ($("#i-sticker").checked) {
      addStickers([$("#i-preview").src]);
      $("details:has(#cropper)").open = true;
    }
    status.textContent = "Done. Change any color under Look.";
  } catch (err) {
    status.className = "status err";
    status.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// ---------- your own stickers ----------
// Made in the browser: cut away a plain background, crop, add a white die-cut edge.
let myStickers = [];
try {
  myStickers = JSON.parse(localStorage.getItem("pencil-it-in-stickers") || "[]").slice(0, 12);
} catch {
  myStickers = [];
}
function saveStickers() {
  try {
    localStorage.setItem("pencil-it-in-stickers", JSON.stringify(myStickers));
  } catch {
    /* storage full or blocked: they still work until the page is closed */
  }
}
const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That file didn't open as a picture. Try a JPG or PNG."));
    img.src = src;
  });

async function makeSticker(src, cut, max = 380) {
  const img = await loadImage(src);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k));
  const h = Math.max(1, Math.round(img.height * k));
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  let cutOk = false;
  if (cut) {
    const data = g.getImageData(0, 0, w, h);
    const px = data.data;
    const at = (x, y) => (y * w + x) * 4;
    const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => [px[at(x, y)], px[at(x, y) + 1], px[at(x, y) + 2]]);
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const same = corners.every((a) => corners.every((b) => dist(a, b) < 60));
    if (same) {
      const bg = [0, 1, 2].map((i) => corners.reduce((t, cc) => t + cc[i], 0) / 4);
      const seen = new Uint8Array(w * h);
      const stack = [];
      for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
      for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
      let removed = 0;
      while (stack.length) {
        const i = stack.pop();
        if (seen[i]) continue;
        seen[i] = 1;
        const o = i * 4;
        if (dist([px[o], px[o + 1], px[o + 2]], bg) > 48) continue;
        px[o + 3] = 0;
        removed++;
        const x = i % w;
        const y = (i - x) / w;
        if (x > 0) stack.push(i - 1);
        if (x < w - 1) stack.push(i + 1);
        if (y > 0) stack.push(i - w);
        if (y < h - 1) stack.push(i + w);
      }
      // only keep the cut if something real is left
      if (removed > w * h * 0.08 && removed < w * h * 0.95) {
        g.putImageData(data, 0, 0);
        cutOk = true;
      }
    }
  }
  // crop to what's left
  let src2 = c;
  if (cutOk) {
    const px = g.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 20) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const cc = Object.assign(document.createElement("canvas"), { width: x1 - x0 + 1, height: y1 - y0 + 1 });
    cc.getContext("2d").drawImage(c, -x0, -y0);
    src2 = cc;
  } else {
    // no plain background: a rounded photo sticker instead
    const cc = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const gg = cc.getContext("2d");
    const r = Math.min(w, h) * 0.08;
    gg.beginPath();
    gg.roundRect(0, 0, w, h, r);
    gg.clip();
    gg.drawImage(c, 0, 0);
    src2 = cc;
  }
  // white die-cut edge: the shape, grown in every direction, painted white
  const pad = Math.round(Math.max(src2.width, src2.height) * 0.035) + 4;
  const sil = Object.assign(document.createElement("canvas"), { width: src2.width, height: src2.height });
  const sg = sil.getContext("2d");
  sg.drawImage(src2, 0, 0);
  sg.globalCompositeOperation = "source-in";
  sg.fillStyle = "#FFFFFF";
  sg.fillRect(0, 0, sil.width, sil.height);
  const out = Object.assign(document.createElement("canvas"), { width: src2.width + pad * 2, height: src2.height + pad * 2 });
  const og = out.getContext("2d");
  for (let a = 0; a < 32; a++) og.drawImage(sil, pad + Math.cos((a / 32) * Math.PI * 2) * pad, pad + Math.sin((a / 32) * Math.PI * 2) * pad);
  og.drawImage(sil, pad, pad);
  og.drawImage(src2, pad, pad);
  const url = out.toDataURL("image/png");
  // keep each one small enough to send with the PDF
  if (url.length > 200_000 && max > 160) return makeSticker(src, cut, Math.round(max * 0.8));
  return url;
}

// Pictures wait here, and the cropper shows them one at a time.
let cropQueue = [];
let crop = null; // { img, rect: {x,y,w,h} in image pixels, scale }

function addStickers(sources) {
  const room = 12 - myStickers.length - cropQueue.length;
  if (room <= 0) return toast("That's 12 stickers, the most. Remove one first.");
  if (sources.length > room) toast(`Only ${room} more fit. That's the most stickers (12).`);
  cropQueue.push(...sources.slice(0, room));
  if (!crop) nextCrop();
}

async function nextCrop() {
  const src = cropQueue.shift();
  if (!src) {
    crop = null;
    $("#cropper").hidden = true;
    return;
  }
  try {
    const img = await loadImage(src);
    crop = { img, rect: null, src };
    $("#cropper").hidden = false;
    $("#crop-hint").value = "";
    $("#cropper .status").textContent = "";
    $("#crop-count").textContent = cropQueue.length ? `${cropQueue.length} more after this one` : "";
    drawCrop();
    $("#cropper").scrollIntoView({ block: "nearest", behavior: "smooth" });
  } catch (err) {
    toast(err.message);
    nextCrop();
  }
}

function drawCrop() {
  const c = $("#crop-canvas");
  const { img, rect } = crop;
  const maxW = Math.min(520, $("#cropper").clientWidth - 36);
  crop.scale = Math.min(1, maxW / img.width, 420 / img.height);
  c.width = Math.round(img.width * crop.scale);
  c.height = Math.round(img.height * crop.scale);
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0, c.width, c.height);
  if (rect && rect.w > 4 && rect.h > 4) {
    const k = crop.scale;
    g.fillStyle = "rgba(40, 30, 20, 0.45)";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, rect.x, rect.y, rect.w, rect.h, rect.x * k, rect.y * k, rect.w * k, rect.h * k);
    g.strokeStyle = "#FFFFFF";
    g.lineWidth = 2;
    g.setLineDash([6, 4]);
    g.strokeRect(rect.x * k, rect.y * k, rect.w * k, rect.h * k);
  }
}

// drag to choose the part to keep
(() => {
  const c = $("#crop-canvas");
  let start = null;
  const at = (e) => {
    const r = c.getBoundingClientRect();
    const k = crop.scale * (r.width / c.width);
    return { x: Math.max(0, Math.min(crop.img.width, (e.clientX - r.left) / k)), y: Math.max(0, Math.min(crop.img.height, (e.clientY - r.top) / k)) };
  };
  c.addEventListener("pointerdown", (e) => {
    if (!crop) return;
    c.setPointerCapture(e.pointerId);
    start = at(e);
    crop.rect = null;
  });
  c.addEventListener("pointermove", (e) => {
    if (!start) return;
    const p = at(e);
    crop.rect = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
    drawCrop();
  });
  c.addEventListener("pointerup", () => {
    start = null;
    if (crop?.rect && (crop.rect.w < 8 || crop.rect.h < 8)) {
      crop.rect = null;
      drawCrop();
    }
  });
})();

/** The chosen part of the picture, as a data URL. */
function croppedImage(type = "image/png", max = 1024) {
  const { img } = crop;
  const r = crop.rect && crop.rect.w > 8 ? crop.rect : { x: 0, y: 0, w: img.width, h: img.height };
  const k = Math.min(1, max / Math.max(r.w, r.h));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(r.w * k), height: Math.round(r.h * k) });
  c.getContext("2d").drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return c.toDataURL(type, 0.9);
}

async function keepSticker(url, cut) {
  myStickers.push({ id: Math.random().toString(36).slice(2, 9), url: await makeSticker(url, cut) });
  saveStickers();
  renderMyStickers();
  schedulePreview(0);
}

$("#crop-plain").addEventListener("click", async () => {
  try {
    await keepSticker(croppedImage(), true);
    toast("Sticker added.");
  } catch (err) {
    toast(err.message);
  }
  nextCrop();
});
$("#crop-skip").addEventListener("click", nextCrop);
$("#crop-ai").addEventListener("click", async () => {
  const btns = $$("#cropper button");
  const status = $("#cropper .status");
  btns.forEach((b) => (b.disabled = true));
  status.className = "status";
  status.textContent = "Cutting out your sticker. This takes about 10 seconds…";
  try {
    const url = croppedImage("image/jpeg", 1024);
    const { image } = await (await api("/api/sticker", { image: { mimeType: "image/jpeg", base64: url.split(",")[1] }, hint: $("#crop-hint").value })).json();
    await keepSticker(`data:${image.mimeType};base64,${image.base64}`, true);
    toast("Sticker added.");
    nextCrop();
  } catch (err) {
    status.className = "status err";
    status.textContent = `${err.message} You can also use it as it is.`;
  } finally {
    btns.forEach((b) => (b.disabled = false));
  }
});

function renderMyStickers() {
  $("#my-stickers").innerHTML = myStickers.map((st, i) => `<li><img src="${st.url}" alt="Your sticker ${i + 1}"><button type="button" class="x" data-del-sticker="${st.id}" aria-label="Remove sticker ${i + 1}">×</button></li>`).join("");
}

$("#s-files").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  const urls = files.map((f) => URL.createObjectURL(f));
  addStickers(urls);
});
$("#my-stickers").addEventListener("click", (e) => {
  const b = e.target.closest("[data-del-sticker]");
  if (!b) return;
  myStickers = myStickers.filter((st) => st.id !== b.dataset.delSticker);
  saveStickers();
  renderMyStickers();
  schedulePreview(0);
});

// ---------- the editor ----------
function setSpec(next, message) {
  const d = meta.defaults;
  const n = clone(next);
  spec = { ...clone(d), ...n, colors: n.colors ?? {}, fonts: n.fonts ?? {}, pages: { ...d.pages, ...n.pages }, routines: { ...d.routines, ...n.routines } };
  fillEditor();
  schedulePreview(0);
  if (message) toast(message);
}

function fillEditor() {
  $("#h-year").textContent = spec.year;
  // themes
  $("#themes").innerHTML = Object.entries(meta.themes)
    .map(([id, t]) => `<button type="button" role="radio" class="swatch" data-theme="${id}" aria-checked="${spec.theme === id}">
      <span class="strip">${["paper", "accent", "accent2", "ink"].map((k) => `<i style="background:${t.palette[k]}"></i>`).join("")}</span>${esc(t.name)}</button>`)
    .join("");
  // colors
  const p = palette(spec);
  $("#palette").innerHTML = Object.entries(PALETTE_NAMES)
    .map(([k, label]) => `<label><input type="color" data-color="${k}" value="${p[k].toLowerCase()}">${label}</label>`)
    .join("");
  // fonts
  const f = fonts(spec);
  const options = (sel) => Object.entries(meta.fonts).map(([k, l]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(l)}</option>`).join("");
  $("#fonts").innerHTML = Object.entries(FONT_ROLES)
    .map(([role, label]) => `<label>${label}<select data-font="${role}">${options(f[role])}</select></label>`)
    .join("");
  // words
  $$("[data-f]").forEach((el) => (el.value = spec[el.dataset.f] ?? ""));
  $$("[data-w]").forEach((el) => (el.value = spec.words[el.dataset.w] ?? ""));
  renderGoals();
  renderHabits();
  renderTrackers();
  $("#motif").innerHTML = Object.entries(MOTIF_NAMES).map(([k, l]) => `<option value="${k}" ${k === (spec.motif || "") ? "selected" : ""}>${l}</option>`).join("");
  $("#questions-text").value = spec.questions.join("\n");
  $$("[data-routine]").forEach((el) => (el.value = spec.routines[el.dataset.routine].join("\n")));
  renderOrder();
  renderMade();
  renderPrompts();
}

const BLOCK_NAMES = { table: "table", checklist: "checklist", grid: "tracker grid", boxes: "boxes", rating: "rating", prompt: "question", lines: "lines", dots: "dot grid", calendar: "calendar" };
function renderMade() {
  $("#made").innerHTML = spec.customPages
    .map((pg, i) => `<li><input data-made="${i}" maxlength="34" value="${esc(pg.title)}" aria-label="Page title">
      <select data-made-repeat="${i}" aria-label="How often"><option value="once" ${pg.repeat === "once" ? "selected" : ""}>Once, near the front</option><option value="monthly" ${pg.repeat === "monthly" ? "selected" : ""}>Every month</option></select>
      <button type="button" class="x" data-del-made="${i}" aria-label="Remove ${esc(pg.title)}">×</button>
      <small>${pg.blocks.map((b) => esc(b.title || BLOCK_NAMES[b.type])).join(", ")}</small></li>`)
    .join("");
  $("#make-page button").disabled = spec.customPages.length >= 6;
}

$("#make-page").addEventListener("submit", async (e) => {
  e.preventDefault();
  const description = $("#page-text").value.trim();
  if (!description) return $("#page-text").focus();
  const btn = $("button", e.target);
  const status = $(".status", e.target);
  btn.disabled = true;
  status.className = "status";
  status.textContent = "Designing your page…";
  try {
    const { page } = await (await api("/api/page", { description })).json();
    spec.customPages.push(page);
    if (!spec.order.includes("custom")) spec.order.splice(spec.order.indexOf("months"), 0, "custom");
    renderMade();
    renderOrder();
    $("#page-text").value = "";
    status.textContent = page.repeat === "monthly" ? `Added "${page.title}" to every month.` : `Added "${page.title}" near the front.`;
    // show the new page in the preview
    pendingJump = page.title;
    schedulePreview(0);
  } catch (err) {
    status.className = "status err";
    status.textContent = err.message;
  } finally {
    btn.disabled = spec.customPages.length >= 6;
  }
});

function renderOrder() {
  const n = spec.order.length;
  const check = (k, label) => `<label class="check"><input type="checkbox" data-page="${k}" ${spec.pages[k] ? "checked" : ""}> ${esc(label)}</label>`;
  $("#order").innerHTML = spec.order
    .map((b, i) => {
      const toggle = BLOCK_TOGGLE[b];
      let main = toggle ? check(toggle, meta.blocks[b]) : `<span>${esc(meta.blocks[b])}</span>`;
      let sub = "";
      let off = toggle && !spec.pages[toggle];
      if (b === "trackers") {
        main = `<span>${esc(meta.blocks[b])} <small class="hint">(${spec.trackers.length}, set them above)</small></span>`;
        off = !spec.trackers.length;
      }
      if (b === "custom") {
        const once = spec.customPages.filter((pg) => pg.repeat === "once").length;
        main = `<span>${esc(meta.blocks[b])} <small class="hint">(${once} near the front${spec.customPages.length > once ? `, ${spec.customPages.length - once} in every month` : ""})</small></span>`;
        off = !once;
      }
      if (b === "questions" && !spec.questions.length) main += `<small class="hint">Add your questions above to get these pages.</small>`;
      if (b === "months") sub = `<div class="sub">${MONTH_PARTS.map((k) => check(k, meta.sections[k])).join("")}</div>`;
      if (b === "notes") {
        off = !spec.pages.notes;
        sub = `<div class="sub"><div class="row"><input type="number" min="0" max="20" data-p="notes" value="${spec.pages.notes}" aria-label="Number of notes pages"><select data-p="notesStyle" aria-label="Notes style"><option value="dots" ${spec.pages.notesStyle === "dots" ? "selected" : ""}>Dot grid</option><option value="lined" ${spec.pages.notesStyle === "lined" ? "selected" : ""}>Lined</option></select></div></div>`;
      }
      return `<li class="${off ? "off" : ""}">${main}<span class="move"><button type="button" data-move="-1" data-block="${b}" aria-label="Move ${esc(meta.blocks[b])} up" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" data-move="1" data-block="${b}" aria-label="Move ${esc(meta.blocks[b])} down" ${i === n - 1 ? "disabled" : ""}>↓</button></span>${sub}</li>`;
    })
    .join("");
}

function renderGoals() {
  $("#goals").innerHTML = spec.goals
    .map((g, i) => `<div class="goal"><input data-goal="${i}" data-k="goal" maxlength="60" value="${esc(g.goal)}" placeholder="Run a 10K" aria-label="Goal ${i + 1}"><input data-goal="${i}" data-k="why" maxlength="80" value="${esc(g.why)}" placeholder="Why it matters (optional)" aria-label="Why goal ${i + 1} matters"><button type="button" class="x" data-del-goal="${i}" aria-label="Remove goal ${i + 1}">×</button></div>`)
    .join("");
  $("#add-goal").hidden = spec.goals.length >= 6;
}

function renderHabits() {
  $("#habits").innerHTML = spec.habits.map((h, i) => `<li>${esc(h)}<button type="button" class="x" data-del-habit="${i}" aria-label="Remove ${esc(h)}">×</button></li>`).join("");
  $("#add-habit").hidden = spec.habits.length >= 10;
}

function renderTrackers() {
  const has = (type) => spec.trackers.find((t) => t.type === type);
  $("#trackers").innerHTML = Object.entries(meta.trackers)
    .filter(([type]) => type !== "custom")
    .map(([type, t]) => {
      const on = has(type);
      let more = "";
      if (on && type === "reading") more = `<div class="more"><label>Book goal <input type="number" min="1" max="100" data-target="reading" value="${on.target ?? ""}" placeholder="24"></label></div>`;
      if (on && type === "budget") more = `<div class="more"><label>Saving for <input data-target="budget" maxlength="24" value="${esc(on.target ?? "")}" placeholder="A trip to Japan"></label></div>`;
      return `<div class="tracker"><label class="check"><input type="checkbox" data-tracker="${type}" ${on ? "checked" : ""}> ${esc(t.title)} <small>${esc(t.hint)}</small></label>${more}</div>`;
    })
    .concat(
      spec.trackers
        .map((t, i) => (t.type === "custom" ? `<div class="tracker"><div class="row"><input data-custom="${i}" data-k="title" maxlength="32" value="${esc(t.title)}" aria-label="Tracker name"><button type="button" class="x" data-del-custom="${i}" aria-label="Remove ${esc(t.title)}">×</button></div><input data-custom="${i}" data-k="columns" value="${esc(t.columns.join(", "))}" aria-label="Columns, separated by commas" placeholder="Date, What, Notes"></div>` : ""))
        .filter(Boolean),
    )
    .join("") + (spec.trackers.length < 8 ? `<button type="button" class="link" id="add-custom">Add your own tracker</button>` : `<p class="hint">That's the most trackers (8).</p>`);
}

function renderPrompts() {
  const sel = $("#prompt-month");
  if (!sel.options.length) sel.innerHTML = MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join("");
  const m = Number(sel.value || 0);
  $("#prompts").innerHTML = spec.prompts[m].map((q, i) => `<label>Prompt ${i + 1}<input data-prompt="${i}" maxlength="110" value="${esc(q)}"></label>`).join("");
}
$("#prompt-month").addEventListener("change", renderPrompts);

// One listener for every edit.
const editor = $(".controls");
editor.addEventListener("input", (e) => {
  const el = e.target;
  if (el.dataset.f) spec[el.dataset.f] = el.dataset.num !== undefined ? Number(el.value) : el.value;
  else if (el.dataset.w) {
    spec.words[el.dataset.w] = el.value;
    spec.words = [0, 1, 2].map((i) => spec.words[i] ?? "");
  } else if (el.dataset.color) spec.colors[el.dataset.color] = el.value.toUpperCase();
  else if (el.dataset.font) spec.fonts[el.dataset.font] = el.value;
  else if (el.dataset.goal) spec.goals[el.dataset.goal][el.dataset.k] = el.value;
  else if (el.dataset.target) {
    const t = spec.trackers.find((x) => x.type === el.dataset.target);
    t.target = el.dataset.target === "reading" ? Number(el.value) || undefined : el.value;
  } else if (el.dataset.custom) {
    const t = spec.trackers[el.dataset.custom];
    if (el.dataset.k === "columns") t.columns = el.value.split(",").map((c) => c.trim()).filter(Boolean).slice(0, 5);
    else t.title = el.value;
  } else if (el.dataset.prompt) spec.prompts[Number($("#prompt-month").value)][el.dataset.prompt] = el.value;
  else if (el.dataset.made) spec.customPages[el.dataset.made].title = el.value;
  else if (el.id === "questions-text") spec.questions = el.value.split("\n").map((q) => q.trim()).filter(Boolean).slice(0, 12);
  else if (el.dataset.routine) {
    spec.routines[el.dataset.routine] = el.value.split("\n").map((q) => q.trim()).filter(Boolean).slice(0, 8);
    if (!spec.pages.routines && spec.routines[el.dataset.routine].length) {
      spec.pages.routines = true; // writing routines means you want the page
      renderOrder();
    }
  }
  else if (el.dataset.p) spec.pages[el.dataset.p] = el.dataset.p === "notes" ? Math.max(0, Math.min(20, Number(el.value) || 0)) : el.value;
  else return;
  if (el.dataset.f === "year") $("#h-year").textContent = spec.year;
  schedulePreview();
});

editor.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.page) {
    spec.pages[el.dataset.page] = el.checked;
    if (Object.values(BLOCK_TOGGLE).includes(el.dataset.page)) el.closest("li")?.classList.toggle("off", !el.checked);
  } else if (el.id === "motif") spec.motif = el.value;
  else if (el.dataset.madeRepeat) spec.customPages[el.dataset.madeRepeat].repeat = el.value;
  else if (el.id === "questions-text" || el.dataset.routine) renderOrder();
  else if (el.dataset.tracker) {
    if (el.checked) {
      if (spec.trackers.length >= 8) {
        el.checked = false;
        return toast("That's the most trackers (8). Turn one off first.");
      }
      spec.trackers.push({ type: el.dataset.tracker });
    } else spec.trackers = spec.trackers.filter((t) => t.type !== el.dataset.tracker);
    renderTrackers();
    renderOrder();
  } else return;
  schedulePreview();
});

editor.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.theme) {
    spec.theme = t.dataset.theme;
    spec.motif = "";
    spec.colors = {};
    spec.fonts = {};
    fillEditor();
  } else if (t.id === "reset-colors") {
    spec.colors = {};
    fillEditor();
  } else if (t.id === "add-goal") {
    spec.goals.push({ goal: "", why: "" });
    renderGoals();
    $(`[data-goal="${spec.goals.length - 1}"]`).focus();
    return;
  } else if (t.dataset.delGoal) {
    spec.goals.splice(Number(t.dataset.delGoal), 1);
    renderGoals();
  } else if (t.dataset.delHabit) {
    spec.habits.splice(Number(t.dataset.delHabit), 1);
    renderHabits();
  } else if (t.id === "add-custom") {
    spec.trackers.push({ type: "custom", title: "My tracker", columns: ["Date", "What", "Notes"] });
    renderTrackers();
    $(`[data-custom="${spec.trackers.length - 1}"]`).select();
  } else if (t.dataset.delMade) {
    spec.customPages.splice(Number(t.dataset.delMade), 1);
    renderMade();
    renderOrder();
  } else if (t.dataset.move) {
    const i = spec.order.indexOf(t.dataset.block);
    const j = i + Number(t.dataset.move);
    if (j < 0 || j >= spec.order.length) return;
    [spec.order[i], spec.order[j]] = [spec.order[j], spec.order[i]];
    renderOrder();
    $(`[data-block="${t.dataset.block}"][data-move="${t.dataset.move}"]`)?.focus();
  } else if (t.dataset.delCustom) {
    spec.trackers.splice(Number(t.dataset.delCustom), 1);
    renderTrackers();
  } else return;
  schedulePreview();
});

$("#add-habit").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("input", e.target);
  const v = input.value.trim();
  if (!v || spec.habits.length >= 10) return;
  spec.habits.push(v);
  input.value = "";
  renderHabits();
  input.focus();
  schedulePreview();
});

// ---------- preview ----------
let previewTimer;
let pendingJump = null; // a page title to show once the preview has loaded
let previewCtrl;
function schedulePreview(wait = 450) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(drawPreview, wait);
  history.replaceState(null, "", `#s=${encode(spec)}`);
}

async function drawPreview() {
  previewCtrl?.abort();
  previewCtrl = new AbortController();
  $("#sheet").classList.add("busy");
  try {
    const res = await fetch("/api/pdf", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spec, format: "print", size: "letter", preview: true, stickers: myStickers.slice(0, 12).map((st) => st.url), stickerCount: myStickers.length }),
      signal: previewCtrl.signal,
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't draw the preview.");
    const pages = res.headers.get("x-page-count");
    pageCount = Number(pages) || 0;
    renderCost();
    drawCoverProof();
    $("#pagecount").textContent = pages ? `One page of each kind. Your planner has ${pages} pages.` : "One page of each kind.";
    const data = new Uint8Array(await res.arrayBuffer());
    pdfDoc?.loadingTask?.destroy?.();
    pdfDoc = await pdfjsLib.getDocument({ data }).promise;
    pageNum = Math.min(pageNum, pdfDoc.numPages);
    if (pendingJump) {
      // find the new page by its title and show it
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const t = await (await pdfDoc.getPage(i)).getTextContent();
        if (t.items.map((it) => it.str).join(" ").includes(pendingJump)) {
          pageNum = i;
          break;
        }
      }
      pendingJump = null;
    }
    await showPage();
  } catch (err) {
    if (err.name !== "AbortError") toast(err.message);
  } finally {
    if (!previewCtrl.signal.aborted) $("#sheet").classList.remove("busy");
  }
}

async function showPage() {
  const page = await pdfDoc.getPage(pageNum);
  const canvas = $("#page");
  const box = $("#sheet").getBoundingClientRect();
  const base = page.getViewport({ scale: 1 });
  const scale = (box.width / base.width) * Math.min(window.devicePixelRatio || 1, 2.5);
  const vp = page.getViewport({ scale });
  canvas.width = vp.width;
  canvas.height = vp.height;
  $("#sheet").style.aspectRatio = `${base.width} / ${base.height}`;
  await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
  $("#pageno").textContent = `${pageNum} of ${pdfDoc.numPages}`;
  $("#prev").disabled = pageNum <= 1;
  $("#next").disabled = pageNum >= pdfDoc.numPages;
}
$("#prev").addEventListener("click", () => pageNum > 1 && (pageNum--, showPage()));
$("#next").addEventListener("click", () => pdfDoc && pageNum < pdfDoc.numPages && (pageNum++, showPage()));
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select")) return;
  if (e.key === "ArrowLeft") $("#prev").click();
  if (e.key === "ArrowRight") $("#next").click();
});
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => pdfDoc && showPage(), 200);
});

// ---------- downloads ----------
const STEPS = {
  lulu: [
    "Make a free account at lulu.com and choose Create, then Print Book.",
    "Pick your size, Coil Bound, Standard Color and 60# white paper. Coil lets the planner lie flat.",
    "Upload the inside pages PDF, then choose Upload Your Cover and upload the cover PDF.",
    "Check the preview, then order one copy for yourself. You don't have to publish or sell it.",
  ],
  kdp: [
    "Sign in at kdp.amazon.com with your Amazon account and create a paperback.",
    "Choose your trim size, white paper, Standard Color ink (Premium if your planner is under 72 pages) and bleed.",
    "Upload the inside pages PDF, then the cover PDF. Both are sized for this planner's page count.",
    "Order proof copies for yourself (up to 5). You don't have to publish it on Amazon.",
  ],
};

// Pages the printed book will have: even, and at least 24.
let pageCount = 0;
const bookPages = () => Math.max(24, pageCount + (pageCount % 2));

// KDP's published printing cost (Amazon.com, white paper). Shipping and tax are extra.
function kdpCost(pages, size) {
  const large = size === "8.5x11";
  if (pages >= 72) return { ink: "Standard Color", usd: 1 + pages * (large ? 0.0402 : 0.0255) };
  return { ink: "Premium Color", usd: 1 + pages * (large ? 0.08 : 0.065) };
}

function renderCost() {
  if (!pageCount) return;
  const service = $("#service").value;
  const size = $("#book-size").value;
  const n = bookPages();
  if (service === "kdp") {
    const c = kdpCost(n, size);
    $("#cost").innerHTML = `About <b>$${c.usd.toFixed(2)}</b> to print a ${n}-page ${c.ink.toLowerCase()} copy, plus shipping. That's KDP's published price for Amazon.com.`;
  } else {
    $("#cost").innerHTML = `Your book has <b>${n} pages</b>. Lulu shows the exact price for that page count before you order. <a href="https://www.lulu.com/pricing" target="_blank" rel="noopener">Lulu's price calculator</a>`;
  }
}

function renderSteps() {
  const service = $("#service").value;
  $("#steps").innerHTML = STEPS[service].map((s) => `<li>${esc(s)}</li>`).join("");
  $("#cover-note").textContent = service === "kdp"
    ? "Your cover, made from your design: back, spine and front. The spine is sized to your page count."
    : "Your cover, made from your design: back on the left, front on the right. Spiral books have no spine.";
  renderCost();
  drawCoverProof();
}
$("#service").addEventListener("change", renderSteps);
$("#book-size").addEventListener("change", renderSteps);

let coverCtrl;
async function drawCoverProof() {
  if (!spec) return;
  coverCtrl?.abort();
  coverCtrl = new AbortController();
  try {
    const res = await fetch("/api/pdf", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spec, format: "cover", size: $("#book-size").value, service: $("#service").value, preview: true, stickerCount: myStickers.length }),
      signal: coverCtrl.signal,
    });
    if (!res.ok) return;
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await res.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const canvas = $("#cover-canvas");
    const base = page.getViewport({ scale: 1 });
    const scale = (canvas.parentElement.getBoundingClientRect().width / base.width) * Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale });
    canvas.width = vp.width;
    canvas.height = vp.height;
    await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
    doc.loadingTask?.destroy?.();
  } catch {
    /* the cover proof is a nice-to-have */
  }
}

$$("[data-dl]").forEach((btn) =>
  btn.addEventListener("click", async () => {
    const kind = btn.dataset.dl;
    const service = $("#service").value;
    const format = kind;
    const size = kind === "print" ? $("#print-size").value : kind === "ipad" ? "ipad" : $("#book-size").value;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Making your PDF…";
    try {
      const res = await api("/api/pdf", { spec, format, size: kind === "stickers" ? $("#print-size").value : size, service, inkSaver: $("#ink").checked, stickers: myStickers.map((st) => st.url) });
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "planner.pdf";
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      toast("Downloaded.");
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }),
);

// ---------- sharing ----------
$("#copy-link").addEventListener("click", async () => {
  const link = `${location.origin}/#s=${encode(spec)}`;
  try {
    await navigator.clipboard.writeText(link);
    toast("Link copied. Anyone with it can open this design.");
  } catch {
    prompt("Copy this link:", link);
  }
});

$("#share").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("button", e.target);
  const status = $(".status", e.target);
  btn.disabled = true;
  status.className = "status";
  try {
    await api("/api/gallery", { spec, by: $("#s-by").value, vibe: $("#s-vibe").value });
    status.textContent = "Shared. It's now in Made by others.";
    btn.textContent = "Shared";
  } catch (err) {
    status.className = "status err";
    status.textContent = err.message;
    btn.disabled = false;
  }
});

// ---------- start ----------
async function init() {
  meta = await (await api("/api/meta")).json();
  loadFontFaces();
  renderPresets();
  renderMyStickers();
  renderSteps();
  const y = new Date().getFullYear();
  $("[data-f=year]").innerHTML = [y - 1, y, y + 1, y + 2, y + 3].map((v) => `<option value="${v}">${v}</option>`).join("");
  if (!meta.ai) {
    $("#tab-describe").hidden = true;
    $("#tab-questions").hidden = true;
    $("#tab-inspo").hidden = true;
    $("#remix").hidden = true;
  }
  let start = null;
  const hash = new URLSearchParams(location.hash.slice(1)).get("s");
  if (hash) {
    try {
      start = (await (await api("/api/normalize", { spec: decode(hash) })).json()).spec;
    } catch {
      toast("That link didn't open. Starting fresh.");
    }
  }
  const first = meta.presets.find((p) => p.id === "softlife") ?? meta.presets[0];
  setSpec(start ? { ...first.spec, ...start } : { ...first.spec, year: Math.max(first.spec.year, y + (new Date().getMonth() >= 9 ? 1 : 0)) });
  if (!start) $(`[data-preset="${first.id}"]`)?.setAttribute("aria-pressed", "true");
}
init().catch((err) => toast(err.message));
