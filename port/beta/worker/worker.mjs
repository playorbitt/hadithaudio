// Serves /clip/<collection>/<number>.mp3 from the saved audio zips (stored uncompressed), using the positions in clips.json.
// Read only, and only the clips on that list. Everything else is the normal site.
import clips from "./clips.json";
import cols from "./d/collections.json";
import sunnah from "./d/muslim/sunnah.json";      // Muslim numbers with a letter (8a) are Sunnah.com numbers -> our number

// Page addresses use the main site's style (/bukhari/7, /bukhari/, /search?q=…). There is no file for them, so the page itself is sent
// and it shows the right hadith. This runs only when no file matches. Unknown addresses still get "not found".
const SLUGS = new Set(cols.map(c => c.slug));
const SIMPLE = new Set(["today", "collections", "languages", "library", "help", "about", "search"]);
function oldLink(path) {      // older forms -> the same page in the new style
  let m = path.match(/^\/h\/([a-z0-9-]+)\/(\d+[a-z]?)\/?$/i);
  if (m && SLUGS.has(m[1].toLowerCase())) return `/${m[1].toLowerCase()}/${m[2].toLowerCase()}`;
  m = path.match(/^\/([a-z0-9-]+)\.html$/i);
  if (m && SLUGS.has(m[1].toLowerCase())) return `/${m[1].toLowerCase()}/`;
  return null;
}
function isPage(path) {
  const s = path.split("/").filter(Boolean);
  if (s.length === 1 && SIMPLE.has(s[0])) return true;
  if (!s.length || !SLUGS.has(s[0].toLowerCase())) return false;
  return s.length === 1 || (s.length === 3 && s[1] === "book" && /^\d+$/.test(s[2])) || (/^\d+[a-z]?$/i.test(s[1]) && (s.length === 2 || (s.length === 3 && s[2] === "compare")));
}
export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/clip\/([a-z-]+)\/(\d+)\.mp3$/);
    if (!m) {
      const u = new URL(req.url); if (u.pathname.startsWith("/clip/")) return new Response("Not found", { status: 404 });
      let path = u.pathname; try { path = decodeURIComponent(path); } catch {}
      const to = oldLink(path);
      if (to && (req.method === "GET" || req.method === "HEAD")) return Response.redirect(u.origin + to + u.search, 301);
      if (isPage(path) && (req.method === "GET" || req.method === "HEAD")) {
        const page = await env.ASSETS.fetch(new Request(u.origin + "/", req));
        return new Response(page.body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" } });
      }
      return env.ASSETS.fetch(req);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    const row = Object.hasOwn(clips, m[1]) && Object.hasOwn(clips[m[1]], m[2]) ? clips[m[1]][m[2]] : null;
    if (!row) return new Response("Not found", { status: 404 });
    const [part, start, size] = row, h = new Headers({ "content-type": "audio/mpeg", "accept-ranges": "bytes", "cache-control": "public, max-age=86400" });
    let a = 0, z = size - 1, status = 200;
    const r = (req.headers.get("range") || "").match(/^bytes=(\d*)-(\d*)$/);
    if (r && (r[1] || r[2])) {
      if (r[1]) { a = +r[1]; if (r[2]) z = Math.min(z, +r[2]); } else a = Math.max(0, size - +r[2]);
      if (a > z) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
      status = 206; h.set("content-range", `bytes ${a}-${z}/${size}`);
    }
    h.set("content-length", String(z - a + 1));
    if (req.method === "HEAD") return new Response(null, { status, headers: h });
    const o = await env.AUDIO.get(`arabic-ai-missing/${part}/${part}.zip`, { range: { offset: start + a, length: z - a + 1 } });
    return o ? new Response(o.body, { status, headers: h }) : new Response("Not found", { status: 404 });
  },
};
