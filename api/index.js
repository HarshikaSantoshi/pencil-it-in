/**
 * Vercel entry point. Two modes, set with one environment variable:
 * - FORWARD_TO set (e.g. https://pencil-it-in.replit.app): every visit is sent
 *   on to that address. Use this while the app lives on Replit.
 * - FORWARD_TO empty: Vercel runs the whole app itself.
 */
import { handler } from "../server.js";

export default async function vercel(req, res) {
  // Vercel rewrites every path here; put the original path back.
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/index")) {
    const p = url.searchParams.get("path") ?? "";
    url.searchParams.delete("path");
    req.url = `/${p}${url.search}`;
  }
  const to = process.env.FORWARD_TO;
  if (to) {
    res.writeHead(302, { location: to.replace(/\/$/, "") + req.url, "cache-control": "no-store" });
    return res.end();
  }
  return handler(req, res);
}
