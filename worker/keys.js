// API keys: developers sign up, the owner approves, approved keys skip the keyless rate limit.
// Keyless requests use /v1/... (rate limited by a Cloudflare rule on those paths).
// Keyed requests use /k/{key}/v1/... (no rule on that path), checked here against D1.
// D1 table: api_keys (see schema.sql). Admin page is protected by the ADMIN_PASSWORD secret.

const KEY_TTL = 60e3;          // remember a key's status for 60 s per worker instance
const DEFAULT_DAILY_LIMIT = 10000;   // new keys; change per key at /admin/keys
const SIGNUPS_PER_DAY = 3;     // per IP

const keyCache = new Map();    // key -> { id, status, limit, t, overDay }

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jsonRes = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" }
});
export const htmlRes = (html, status = 200, extra = {}) => new Response(html, {
  status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...extra }
});
export const now = () => new Date().toISOString();
export const cut = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

async function ipHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${now().slice(0, 10)}:${ip}`));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(20));
  return "hk_" + [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---- keyed API requests: /k/{key}/v1/... ----
export async function checkKey(env, ctx, key) {
  if (!/^hk_[0-9a-f]{40}$/.test(key)) return "invalid";
  let c = keyCache.get(key);
  if (!c || Date.now() - c.t > KEY_TTL) {
    const row = await env.REPORTS.prepare("SELECT id, status, daily_limit FROM api_keys WHERE key = ?").bind(key).first();
    c = { id: row?.id, status: row ? row.status : "invalid", limit: row?.daily_limit ?? null, t: Date.now() };
    keyCache.set(key, c);
    if (keyCache.size > 500) keyCache.delete(keyCache.keys().next().value);
  }
  if (c.status !== "approved") return c.status;
  const day = now().slice(0, 10);
  if (c.overDay === day) return "over_limit";      // already over: no more database writes
  const count = env.REPORTS.prepare(
    "INSERT INTO key_usage (key_id, day, requests) VALUES (?, ?, 1) ON CONFLICT (key_id, day) DO UPDATE SET requests = requests + 1 RETURNING requests"
  ).bind(c.id, day);
  if (c.limit === null) {                          // unlimited: count without delaying the response
    ctx.waitUntil(count.first().catch(() => {}));
    return "approved";
  }
  try {
    const row = await count.first();
    if (row.requests > c.limit) { c.overDay = day; return "over_limit"; }
  } catch { /* usage counting must not take the API down */ }
  return "approved";
}
export function keyError(status) {
  const msg = {
    pending: "This API key is waiting for approval. Check its status at https://hadith.to/api-key/status",
    rejected: "This API key was not approved.",
    blocked: "This API key has been blocked.",
    over_limit: "This API key has reached its daily limit. It resets at 00:00 UTC. Full downloads: https://api.hadith.to/v1/bulk",
    invalid: "Unknown API key. Request one at https://hadith.to/api-key"
  }[status] || "Unknown API key.";
  return jsonRes({ error: { code: `key_${status}`, message: msg } }, status === "invalid" ? 401 : status === "over_limit" ? 429 : 403);
}

// ---- public pages: /api-key (form + signup), /api-key/status ----
const PAGE_CSS = `:root{--bg:#f7f1e4;--fg:#1e1b16;--mute:#6b604f;--line:#e2d8c4;--card:#fffaf0;--acc:#1f6b45;--bad:#a33}
@media(prefers-color-scheme:dark){:root{--bg:#16140f;--fg:#eee6d6;--mute:#a89b85;--line:#3a3428;--card:#201d16;--acc:#5cbf8a;--bad:#e77}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:32px 16px 60px}a{color:var(--acc)}
label{display:block;margin:14px 0 4px;font-weight:600}input,textarea,select{width:100%;padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg);font:inherit}
button{margin-top:18px;padding:9px 18px;border:0;border-radius:8px;background:var(--acc);color:#fff;font:inherit;cursor:pointer}
.box{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:16px 0;overflow-wrap:anywhere}
code{font-family:ui-monospace,Consolas,monospace;font-size:14px}.mute{color:var(--mute)}.bad{color:var(--bad)}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}
.wrap{overflow-x:auto}.st{font-weight:700}.st.approved{color:var(--acc)}.st.rejected,.st.blocked{color:var(--bad)}
td form{display:inline}td button{margin:2px 4px 2px 0;padding:4px 10px;font-size:13px}button.no{background:var(--bad)}`;
export const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${PAGE_CSS}</style></head><body><main>${body}</main></body></html>`;

const FORM = (err = "") => page("Hadith API key", `<h1>Request a Hadith API key</h1>
<p class="mute">Without a key the API is limited to a few requests every 10 seconds. An approved key removes that limit and allows ${DEFAULT_DAILY_LIMIT.toLocaleString("en")} requests a day; ask below if you need more. For the whole dataset, use the <a href="https://api.hadith.to/v1/bulk">bulk download</a>. Keys are reviewed by hand.</p>
${err ? `<p class="bad">${esc(err)}</p>` : ""}
<form method="post" action="/api-key">
<label for="n">Your name</label><input id="n" name="name" required maxlength="100">
<label for="e">Email</label><input id="e" name="email" type="email" required maxlength="200">
<label for="a">App or website name (and link if any)</label><input id="a" name="app" required maxlength="200">
<label for="p">What will you use it for? Roughly how many requests a day?</label><textarea id="p" name="purpose" rows="4" required maxlength="1000"></textarea>
<input name="website" style="display:none" tabindex="-1" autocomplete="off">
<button type="submit">Request key</button></form>
<p class="mute">Already have a key? <a href="/api-key/status">Check its status</a>. API docs: <a href="https://api.hadith.to/v1">api.hadith.to/v1</a></p>`);

const USAGE = (key) => `<p>Use it by putting <code>/k/YOUR_KEY</code> in front of the normal path:</p>
<div class="box"><code>https://api.hadith.to/k/${esc(key)}/v1/hadith/bukhari/1</code></div>`;

export async function handleKeyPages(request, env, url) {
  const p = url.pathname.replace(/\/+$/, "");
  if (p === "/api-key" && request.method === "GET") return htmlRes(FORM());
  if (p === "/api-key" && request.method === "POST") {
    const f = await request.formData().catch(() => null);
    if (!f) return htmlRes(FORM("Please fill in the form."), 400);
    if (cut(f.get("website"), 10)) return htmlRes(page("Thanks", "<h1>Thanks</h1>"));   // bot trap
    const name = cut(f.get("name"), 100), email = cut(f.get("email"), 200), app = cut(f.get("app"), 200), purpose = cut(f.get("purpose"), 1000);
    if (!name || !app || !purpose || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return htmlRes(FORM("Please fill in every field with a valid email."), 400);
    const ih = await ipHash(request);
    const n = await env.REPORTS.prepare("SELECT COUNT(*) AS n FROM api_keys WHERE ip_hash = ? AND created_at > ?").bind(ih, now().slice(0, 10)).first();
    if (n && n.n >= SIGNUPS_PER_DAY) return htmlRes(FORM("Too many requests from your network today. Please try tomorrow."), 429);
    const key = newKey();
    await env.REPORTS.prepare("INSERT INTO api_keys (id, key, name, email, app, purpose, status, created_at, ip_hash, country, daily_limit) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), key, name, email, app, purpose, "pending", now(), ih, String(request.cf?.country || "").slice(0, 8), DEFAULT_DAILY_LIMIT).run();
    return htmlRes(page("Key requested", `<h1>Request received</h1>
<p>Your key is below. It will start working <b>after it is approved</b>. Save it now; it is not shown again.</p>
<div class="box"><code>${key}</code></div>${USAGE(key)}
<p>Check whether it is approved: <a href="/api-key/status?key=${key}">status page</a></p>`));
  }
  if (p === "/api-key/status") {
    const key = cut(url.searchParams.get("key"), 60);
    let body = `<h1>API key status</h1><form method="get" action="/api-key/status"><label for="k">Your key</label><input id="k" name="key" value="${esc(key)}" required><button>Check</button></form>`;
    if (key) {
      const row = /^hk_[0-9a-f]{40}$/.test(key) ? await env.REPORTS.prepare("SELECT status, app, daily_limit, requests + COALESCE((SELECT SUM(requests) FROM key_usage WHERE key_id = api_keys.id), 0) AS requests FROM api_keys WHERE key = ?").bind(key).first() : null;
      body += row
        ? `<div class="box">App: ${esc(row.app)}<br>Status: <span class="st ${esc(row.status)}">${esc(row.status)}</span>${row.status === "approved" ? `<br>Requests so far: ${row.requests}<br>Daily limit: ${row.daily_limit ?? "none"}` : ""}</div>${row.status === "approved" ? USAGE(key) : ""}`
        : `<p class="bad">Unknown key.</p>`;
    }
    return htmlRes(page("API key status", body));
  }
  return null;
}

// ---- admin (routing, login and cross-site checks are in admin.js) ----
export function authed(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const h = request.headers.get("authorization") || "";
  if (!h.startsWith("Basic ")) return false;
  let pw = "";
  try { pw = atob(h.slice(6)).split(":").slice(1).join(":"); } catch { return false; }
  const a = new TextEncoder().encode(pw), b = new TextEncoder().encode(env.ADMIN_PASSWORD);
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
export async function handleKeyAdmin(env, url, f, nav) {
  if (f) {
    const id = cut(f.get("id"), 60), act = cut(f.get("act"), 20);
    const row = await env.REPORTS.prepare("SELECT key, status, daily_limit FROM api_keys WHERE id = ?").bind(id).first();
    const to = { approve: "approved", reject: "rejected", block: "blocked", pending: "pending" }[act];
    const log = (detail) => env.REPORTS.prepare("INSERT INTO audit_log (at, action, target, detail) VALUES (?,?,?,?)")
      .bind(now(), `key.${act}`, id, JSON.stringify(detail));
    if (row && to) {
      await env.REPORTS.batch([
        env.REPORTS.prepare("UPDATE api_keys SET status = ?, decided_at = ? WHERE id = ?").bind(to, now(), id),
        log({ from: row.status, to })
      ]);
    } else if (row && act === "limit") {
      const v = cut(f.get("limit"), 9);
      if (v !== "" && !/^[1-9]\d*$/.test(v)) return htmlRes(page("API keys admin", `${nav}<p class="bad">The limit must be a whole number, or empty for unlimited.</p>`), 400);
      const limit = v === "" ? null : Number(v);
      await env.REPORTS.batch([
        env.REPORTS.prepare("UPDATE api_keys SET daily_limit = ? WHERE id = ?").bind(limit, id),
        log({ from: row.daily_limit, to: limit })
      ]);
    }
    if (row) keyCache.delete(row.key);
    return new Response(null, { status: 303, headers: { location: url.origin + "/admin/keys" } });
  }
  const { results } = await env.REPORTS.prepare(`SELECT k.*,
      k.requests + COALESCE((SELECT SUM(requests) FROM key_usage WHERE key_id = k.id), 0) AS total,
      COALESCE((SELECT requests FROM key_usage WHERE key_id = k.id AND day = ?), 0) AS today,
      (SELECT MAX(day) FROM key_usage WHERE key_id = k.id) AS last_day
    FROM api_keys k ORDER BY (k.status = 'pending') DESC, k.created_at DESC LIMIT 500`).bind(now().slice(0, 10)).all();
  const btn = (id, act, label, cls = "") => `<form method="post"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="act" value="${act}"><button class="${cls}">${label}</button></form>`;
  const rows = results.map((r) => `<tr><td><span class="st ${esc(r.status)}">${esc(r.status)}</span><br><span class="mute">${esc(r.created_at.slice(0, 16).replace("T", " "))}</span></td>
<td><b>${esc(r.name)}</b><br>${esc(r.email)}<br><span class="mute">${esc(r.country)}</span></td>
<td>${esc(r.app)}<br><span class="mute">${esc(r.purpose)}</span></td>
<td>${r.today} today<br>${r.total} total<br><span class="mute">${esc(r.last_day || (r.last_used || "").slice(0, 10))}</span>
<form method="post"><input type="hidden" name="id" value="${esc(r.id)}"><input type="hidden" name="act" value="limit"><input name="limit" inputmode="numeric" value="${esc(r.daily_limit)}" placeholder="unlimited" aria-label="Daily limit"><button>Set limit</button></form></td>
<td>${r.status !== "approved" ? btn(r.id, "approve", "Approve") : ""}${r.status === "pending" ? btn(r.id, "reject", "Reject", "no") : ""}${r.status === "approved" ? btn(r.id, "block", "Block", "no") : ""}</td></tr>`).join("");
  const pending = results.filter((r) => r.status === "pending").length;
  return htmlRes(page("API keys admin", `${nav}<h1>API keys</h1><p class="mute">${results.length} keys, ${pending} waiting for approval.</p>
<div class="wrap"><table><tr><th>Status</th><th>Who</th><th>App and use</th><th>Requests</th><th></th></tr>${rows || '<tr><td colspan="5" class="mute">No requests yet.</td></tr>'}</table></div>`));
}
