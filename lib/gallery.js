import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { normalizeSpec } from "./spec.js";

/**
 * The community gallery: planners people chose to share, so others can start
 * from them. Stored in Replit's key-value Database when it's there
 * (REPLIT_DB_URL is set automatically on Replit), otherwise in a local file.
 *
 * Only the design is shared: never the person's name, goals or "why"s.
 */
const KEY = "gallery";
const MAX = 300;
const LOCAL = path.join(process.cwd(), ".data", "gallery.json");

const upUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const upToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const upstash = (command) =>
  fetch(upUrl, { method: "POST", headers: { authorization: `Bearer ${upToken}`, "content-type": "application/json" }, body: JSON.stringify(command) }).then((r) => r.json());

async function load() {
  if (upUrl && upToken) {
    const { result } = await upstash(["GET", `planner:${KEY}`]);
    try {
      return result ? JSON.parse(result) : [];
    } catch {
      return [];
    }
  }
  const url = process.env.REPLIT_DB_URL;
  if (url) {
    const res = await fetch(`${url}/${KEY}`);
    if (res.status === 404) return [];
    const raw = await res.text();
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }
  try {
    return JSON.parse(fs.readFileSync(LOCAL, "utf8"));
  } catch {
    return [];
  }
}

async function save(list) {
  if (upUrl && upToken) {
    await upstash(["SET", `planner:${KEY}`, JSON.stringify(list)]);
    return;
  }
  const url = process.env.REPLIT_DB_URL;
  if (url) {
    await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `${encodeURIComponent(KEY)}=${encodeURIComponent(JSON.stringify(list))}` });
    return;
  }
  fs.mkdirSync(path.dirname(LOCAL), { recursive: true });
  fs.writeFileSync(LOCAL, JSON.stringify(list));
}

// A light filter; the owner can also remove any entry.
const BLOCK = /\b(fuck|shit|bitch|cunt|nigg|fag|retard|porn|sex|nazi|kill yourself|kys)\b/i;
const clean = (s, n) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");

export function publicSpec(spec) {
  const s = normalizeSpec(spec);
  return { ...s, name: "", goals: [] };
}

export async function listGallery() {
  return (await load()).slice(0, 60);
}

export async function addToGallery({ spec, by, vibe }) {
  const entry = { id: crypto.randomBytes(5).toString("hex"), by: clean(by, 24), vibe: clean(vibe, 90), spec: publicSpec(spec), at: Date.now() };
  const text = [entry.by, entry.vibe, entry.spec.title, entry.spec.quote, ...entry.spec.words, ...entry.spec.habits, ...entry.spec.trackers.map((t) => t.title ?? "")].join(" ");
  if (BLOCK.test(text)) throw Object.assign(new Error("Let's keep the gallery friendly. Try different words."), { status: 400 });
  const list = await load();
  list.unshift(entry);
  await save(list.slice(0, MAX));
  return entry;
}

export async function removeFromGallery(id) {
  const list = await load();
  await save(list.filter((x) => x.id !== id));
}
