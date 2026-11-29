// Owner's admin area: /admin (overview), /admin/reports, /admin/edit, /admin/history, /admin/keys.
// Login is HTTP Basic (user "admin", password = ADMIN_PASSWORD secret).
import { authed, cut, esc, htmlRes, now, page, handleKeyAdmin } from './keys.js';
import { applyToTokens, clearCorrections } from './corrections.js';

const REPORT_STATUS = ['open', 'fixed', 'wontfix', 'spam'];
const SECURITY = {
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
};
const NAV = `<nav><a href="/admin">Overview</a> · <a href="/admin/reports">Reports</a> · <a href="/admin/edit">Edit</a> · <a href="/admin/history">History</a> · <a href="/admin/keys">API keys</a></nav>`;
const view = (title, body, status = 200) => htmlRes(page(title, `${NAV}<h1>${esc(title)}</h1>${body}`), status);
const go = (url, path) => new Response(null, { status: 303, headers: { location: url.origin + path, 'cache-control': 'no-store' } });
const audit = (env, action, target, detail) => env.REPORTS
  .prepare('INSERT INTO audit_log (at, action, target, detail) VALUES (?,?,?,?)')
  .bind(now(), action, target, JSON.stringify(detail));
const when = (s) => esc((s || '').slice(0, 16).replace('T', ' '));

export async function handleAdmin(request, env, url) {
  const res = await route(request, env, url);
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}

async function route(request, env, url) {
  if (!env.ADMIN_PASSWORD) return htmlRes(page('Admin', '<p>Admin password is not set.</p>'), 503);
  // Slow down password guessing: every login attempt counts, right or wrong.
  if (env.ADMIN_LIMIT && request.headers.has('authorization')) {
    const { success } = await env.ADMIN_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'local' });
    if (!success) return htmlRes(page('Admin', '<p>Too many requests. Wait a minute and try again.</p>'), 429);
  }
  if (!authed(request, env)) {
    return new Response('Login required', { status: 401, headers: { 'www-authenticate': 'Basic realm="hadith admin"', 'cache-control': 'no-store' } });
  }
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
  // Browsers attach Basic credentials automatically, so only accept forms sent from this site.
  if (request.method === 'POST' && request.headers.get('origin') !== url.origin) {
    return new Response('Cross-site request refused', { status: 403 });
  }
  const path = url.pathname.replace(/\/+$/, '');
  const form = request.method === 'POST' ? await request.formData().catch(() => null) : null;
  if (request.method === 'POST' && !form) return view('Bad request', '<p>The form could not be read.</p>', 400);

  if (path === '/admin' && !form) return overview(env);
  if (path === '/admin/reports') return form ? updateReport(env, url, form) : listReports(env, url);
  if (path === '/admin/edit') return form ? saveCorrection(env, url, form) : editor(env, url);
  if (path === '/admin/history') return form ? revert(env, url, form) : history(env);
  if (path === '/admin/keys') return handleKeyAdmin(env, url, form, NAV);
  return view('Not found', '<p>No such admin page.</p>', 404);
}

async function overview(env) {
  const day = now().slice(0, 10);
  const [reports, edits, pending, usage] = await env.REPORTS.batch([
    env.REPORTS.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
    env.REPORTS.prepare("SELECT COUNT(*) AS n FROM corrections WHERE status = 'active'"),
    env.REPORTS.prepare("SELECT COUNT(*) AS n FROM api_keys WHERE status = 'pending'"),
    env.REPORTS.prepare('SELECT k.app, u.requests FROM key_usage u JOIN api_keys k ON k.id = u.key_id WHERE u.day = ? ORDER BY u.requests DESC LIMIT 10').bind(day),
  ]);
  const n = (r) => r.results[0].n;
  return view('Admin', `<div class="box"><a href="/admin/reports">${n(reports)} open reports</a><br>
<a href="/admin/history">${n(edits)} active corrections</a><br><a href="/admin/keys">${n(pending)} API keys waiting</a></div>
<h2>API key usage today (UTC)</h2><table><tr><th>App</th><th>Requests</th></tr>${
  usage.results.map((r) => `<tr><td>${esc(r.app)}</td><td>${r.requests}</td></tr>`).join('') || '<tr><td colspan="2">None yet.</td></tr>'}</table>`);
}

async function listReports(env, url) {
  const asked = url.searchParams.get('status');
  const status = REPORT_STATUS.includes(asked) ? asked : 'open';
  const { results } = await env.REPORTS.prepare('SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC LIMIT 200').bind(status).all();
  const tabs = REPORT_STATUS.map((s) => (s === status ? `<b>${s}</b>` : `<a href="/admin/reports?status=${s}">${s}</a>`)).join(' · ');
  const items = results.map((r) => `<div class="box"><b>${esc(r.collection)} ${esc(r.hadith_number)}</b> · ${esc(r.error_type)} · ${esc(r.severity)}
<span class="mute">${when(r.created_at)}</span><p>${esc(r.note) || '<span class="mute">No details given.</span>'}</p>
${r.token_text ? `<p>Word: <bdi>${esc(r.token_text)}</bdi> ${r.playback_time !== null ? `at ${esc(r.playback_time)} s` : ''}</p>` : ''}
<a href="/?c=${encodeURIComponent(r.collection)}&amp;n=${encodeURIComponent(r.hadith_number)}">Open hadith</a> ·
<a href="/admin/edit?c=${encodeURIComponent(r.collection)}&amp;n=${encodeURIComponent(r.hadith_number)}&amp;t=timings">Edit</a>
<form method="post" action="/admin/reports"><input type="hidden" name="id" value="${esc(r.id)}">
<label>Your note<input name="note" maxlength="1000" value="${esc(r.admin_note)}"></label>
${REPORT_STATUS.filter((s) => s !== status).map((s) => `<button name="status" value="${s}">Mark ${s}</button>`).join(' ')}</form></div>`).join('');
  return view('Reports', `<p>${tabs}</p>${items || '<p class="mute">Nothing here.</p>'}`);
}

async function updateReport(env, url, form) {
  const id = cut(form.get('id'), 60);
  const status = cut(form.get('status'), 20);
  const note = cut(form.get('note'), 1000);
  if (!REPORT_STATUS.includes(status)) return view('Reports', '<p class="bad">Unknown status.</p>', 400);
  const old = await env.REPORTS.prepare('SELECT status, admin_note FROM reports WHERE id = ?').bind(id).first();
  if (!old) return view('Reports', '<p class="bad">Report not found.</p>', 404);
  await env.REPORTS.batch([
    env.REPORTS.prepare('UPDATE reports SET status = ?, admin_note = ?, resolved_at = ? WHERE id = ?')
      .bind(status, note || null, status === 'open' ? null : now(), id),
    audit(env, 'report.update', id, { from: old, to: { status, admin_note: note || null } }),
  ]);
  return go(url, `/admin/reports?status=${old.status}`);
}

async function source(env, collection, record, target) {
  if (!/^[a-z0-9-]{1,40}$/.test(collection) || !/^[1-9]\d{0,6}$/.test(record)) return null;
  const dir = target === 'text' ? 'records' : 'timings';
  const obj = await env.MEDIA.get(`hadith-to/${dir}/${collection}/${record}.json`);
  const tokens = obj ? (await obj.json()).tokens : null;
  return Array.isArray(tokens) ? tokens : null;
}

async function editor(env, url, message = '') {
  const c = cut(url.searchParams.get('c'), 40);
  const n = cut(url.searchParams.get('n'), 8);
  const t = url.searchParams.get('t') === 'text' ? 'text' : 'timings';
  let body = `${message}<form method="get" action="/admin/edit"><label>Collection<input name="c" value="${esc(c)}" placeholder="bukhari" required></label>
<label>Hadith number<input name="n" value="${esc(n)}" inputmode="numeric" required></label>
<label>What to edit<select name="t"><option value="timings"${t === 'timings' ? ' selected' : ''}>Timed words (reader audio sync and API timings)</option>
<option value="text"${t === 'text' ? ' selected' : ''}>API text</option></select></label><button>Load</button></form>
<p class="mute">Changes can take up to an hour to reach people who already loaded a hadith. Urdu words, the three forties in the reader, and hadith the reader shows without timings use other files and are not changed here.</p>`;
  if (c && n) {
    const tokens = await source(env, c, n, t);
    if (!tokens) return view('Edit', `${body}<p class="bad">No ${t} found for ${esc(c)} ${esc(n)}.</p>`, 404);
    const { results } = await env.REPORTS.prepare(
      "SELECT * FROM corrections WHERE status = 'active' AND collection = ? AND record = ? AND target = ?",
    ).bind(c, Number(n), t).all();
    const shown = applyToTokens(tokens, results);
    const edited = new Set(results.map((r) => r.word_index));
    body += `<form method="post" action="/admin/edit"><input type="hidden" name="c" value="${esc(c)}"><input type="hidden" name="n" value="${esc(n)}"><input type="hidden" name="t" value="${t}">
<label>Word<select name="i">${shown.map((w, i) => `<option value="${i}">${i + 1}. ${esc(w.text)}${Number.isFinite(w.start) ? ` (${w.start}–${w.end})` : ''}${edited.has(i) ? ' · edited' : ''}</option>`).join('')}</select></label>
<label>New word (leave empty to keep)<input name="text" dir="rtl" maxlength="100"></label>
${t === 'timings' ? '<label>New start, in seconds (leave empty to keep)<input name="start" inputmode="decimal"></label><label>New end, in seconds (leave empty to keep)<input name="end" inputmode="decimal"></label>' : ''}
<label>Reason or source<input name="reason" required maxlength="500"></label><button>Save correction</button></form>`;
  }
  return view('Edit', body);
}

async function saveCorrection(env, url, form) {
  const c = cut(form.get('c'), 40);
  const n = cut(form.get('n'), 8);
  const t = form.get('t') === 'text' ? 'text' : 'timings';
  const back = new URL(`/admin/edit?${new URLSearchParams({ c, n, t })}`, url.origin);
  const fail = async (msg) => {
    const res = await editor(env, back, `<p class="bad">${esc(msg)}</p>`);
    return new Response(res.body, { status: 400, headers: res.headers });
  };
  const tokens = await source(env, c, n, t);
  if (!tokens) return fail('Hadith not found.');
  const index = cut(form.get('i'), 6);
  const word = /^\d+$/.test(index) ? tokens[Number(index)] : null;
  if (!word || typeof word.text !== 'string') return fail('Choose a word.');
  const text = cut(form.get('text'), 100) || null;
  if (text && /\s/.test(text)) return fail('A correction replaces one word, so it cannot contain spaces.');
  const reason = cut(form.get('reason'), 500);
  if (!reason) return fail('Give a reason or source.');
  const seconds = (name) => { const v = t === 'timings' ? cut(form.get(name), 20) : ''; return v === '' ? null : Number(v); };
  const start = seconds('start');
  const end = seconds('end');
  if ([start, end].some((v) => v !== null && (!Number.isFinite(v) || v < 0))) return fail('Times must be positive numbers.');

  // A second edit to the same word keeps the values the first one set.
  const old = await env.REPORTS.prepare(
    "SELECT * FROM corrections WHERE status = 'active' AND collection = ? AND record = ? AND target = ? AND word_index = ?",
  ).bind(c, Number(n), t, Number(index)).first();
  const kept = old && old.expected === word.text ? old : null;
  const next = {
    text: text ?? kept?.new_text ?? null,
    start: start ?? kept?.new_start ?? null,
    end: end ?? kept?.new_end ?? null,
  };
  if (text === null && start === null && end === null) return fail('Nothing to change.');
  if (next.start !== null || next.end !== null) {
    const s = next.start ?? word.start;
    const e = next.end ?? word.end;
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return fail('The end time must be after the start time.');
  }
  const id = crypto.randomUUID();
  await env.REPORTS.batch([
    env.REPORTS.prepare(
      "UPDATE corrections SET status = 'reverted', reverted_at = ? WHERE status = 'active' AND collection = ? AND record = ? AND target = ? AND word_index = ?",
    ).bind(now(), c, Number(n), t, Number(index)),
    env.REPORTS.prepare(
      'INSERT INTO corrections (id, collection, record, target, word_index, expected, new_text, new_start, new_end, reason, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(id, c, Number(n), t, Number(index), word.text, next.text, next.start, next.end, reason, now()),
    audit(env, 'correction.save', `${c}/${n}/${t}/${index}`, { id, replaces: old?.id || null, from: word.text, to: next, reason }),
  ]);
  clearCorrections();
  return go(url, back.pathname + back.search);
}

async function history(env) {
  const [edits, log] = await env.REPORTS.batch([
    env.REPORTS.prepare("SELECT * FROM corrections ORDER BY (status = 'active') DESC, created_at DESC LIMIT 200"),
    env.REPORTS.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 100'),
  ]);
  const rows = edits.results.map((r) => `<tr><td>${when(r.created_at)}<br>${esc(r.status)}</td>
<td>${esc(r.collection)} ${r.record}<br>${esc(r.target)}, word ${r.word_index + 1}</td>
<td><bdi>${esc(r.expected)}</bdi> → <bdi>${esc(r.new_text ?? 'same word')}</bdi>${r.new_start !== null || r.new_end !== null ? `<br>${esc(r.new_start ?? 'same')}–${esc(r.new_end ?? 'same')} s` : ''}<br><span class="mute">${esc(r.reason)}</span></td>
<td>${r.status === 'active' ? `<form method="post" action="/admin/history"><input type="hidden" name="id" value="${esc(r.id)}"><button class="no">Undo</button></form>` : ''}</td></tr>`).join('');
  const entries = log.results.map((r) => `<tr><td>${when(r.at)}</td><td>${esc(r.action)}</td><td>${esc(r.target)}<br><span class="mute">${esc(r.detail)}</span></td></tr>`).join('');
  return view('History', `<h2>Corrections</h2><div class="wrap"><table>${rows || '<tr><td>None yet.</td></tr>'}</table></div>
<h2>All admin actions</h2><div class="wrap"><table>${entries || '<tr><td>None yet.</td></tr>'}</table></div>`);
}

async function revert(env, url, form) {
  const id = cut(form.get('id'), 60);
  const row = await env.REPORTS.prepare("SELECT * FROM corrections WHERE id = ? AND status = 'active'").bind(id).first();
  if (!row) return view('History', '<p class="bad">That correction is not active.</p>', 404);
  await env.REPORTS.batch([
    env.REPORTS.prepare("UPDATE corrections SET status = 'reverted', reverted_at = ? WHERE id = ?").bind(now(), id),
    audit(env, 'correction.undo', `${row.collection}/${row.record}/${row.target}/${row.word_index}`, { id }),
  ]);
  clearCorrections();
  return go(url, '/admin/history');
}
