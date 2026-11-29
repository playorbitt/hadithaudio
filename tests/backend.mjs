import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const [wranglerDir, config, state, bundle, migrations] = process.argv.slice(2);
const require = createRequire(wranglerDir + '/package.json');
const { getPlatformProxy } = await import(pathToFileURL(require.resolve(wranglerDir)).href);
const proxy = await getPlatformProxy({ configPath: config, persist: { path: state }, remoteBindings: false });
const mjs = bundle.replace(/\.js$/, '.test.mjs');
fs.copyFileSync(bundle, mjs);
const worker = (await import(pathToFileURL(mjs).href)).default;

const password = crypto.randomUUID();
const env = { REPORTS: proxy.env.REPORTS, MEDIA: proxy.env.MEDIA, ADMIN_PASSWORD: password };
const db = env.REPORTS;
let failed = 0, passed = 0;
const check = (name, ok, extra = '') => { ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${ok ? '' : extra}`); };

// Migrations in order, with a key that predates 0003.
const oldKey = 'hk_' + '1'.repeat(40), newKey = 'hk_' + '2'.repeat(40);
for (const f of fs.readdirSync(migrations).sort()) {
  const sql = fs.readFileSync(`${migrations}/${f}`, 'utf8').replace(/--.*$/gm, '');
  if (f.startsWith('0003')) await db.prepare("INSERT INTO api_keys (id,key,name,app,status,created_at,requests) VALUES ('old',?,'n','<b>Old</b>','approved','2026-11-01',50)").bind(oldKey).run();
  for (const stmt of sql.split(';').map((x) => x.trim()).filter(Boolean)) await db.prepare(stmt).run();
}
await db.prepare("INSERT INTO api_keys (id,key,name,app,status,created_at,daily_limit) VALUES ('new',?,'n','New','approved','2026-11-02',2)").bind(newKey).run();
await db.prepare("INSERT INTO reports (id,collection,hadith_number,error_type,severity,note) VALUES ('r1','bukhari','2','other','low','<script>x</script>')").run();

const put = (k, v) => env.MEDIA.put(k, typeof v === 'string' ? v : JSON.stringify(v));
const timed = { tokens: [{ text: 'A', start: 0, end: 1 }, { text: 'B', start: 1, end: 2 }], duration: 2 };
await put('hadith-to/manifest/collections.json', [{ id: 'bukhari', records: 10, synthetic: false }]);
await put('hadith-to/records/bukhari/2.json', { arabic: 'B C', tokens: [{ id: 'x', text: 'B' }, { id: 'y', text: 'C' }], media: { available: true }, wordTimings: timed });
await put('hadith-to/timings/bukhari/2.json', timed);
await put('hadithaudio/bulk/manifest.json', { files: [] });
await put('hadithaudio/bulk/bukhari.jsonl.gz', 'data');

const pending = [];
const ctx = { waitUntil: (p) => pending.push(p) };
const call = async (url, init) => { const r = await worker.fetch(new Request(url, { redirect: 'manual', ...init }), env, ctx); await Promise.all(pending.splice(0)); return r; };
const auth = { authorization: 'Basic ' + btoa('admin:' + password) };
const A = 'https://hadith.to', API = 'https://api.hadith.to';
const post = (path, data, origin = A) => call(A + path, { method: 'POST', body: new URLSearchParams(data), headers: { ...auth, ...(origin ? { origin } : {}) } });
const api = async () => (await call(API + '/v1/hadith/bukhari/2?include=timings')).json();

check('login required', (await call(A + '/admin')).status === 401);
check('wrong password refused', (await call(A + '/admin', { headers: { authorization: 'Basic ' + btoa('admin:nope') } })).status === 401);
for (const p of ['', '/reports', '/edit?c=bukhari&n=2&t=timings', '/edit?c=bukhari&n=2&t=text', '/history', '/keys']) {
  const r = await call(A + '/admin' + p, { headers: auth }); check('page /admin' + p, r.status === 200, r.status + ' ' + (await r.clone().text()).slice(0, 200));
}
check('admin not on api host', (await call(API + '/admin', { headers: auth })).status === 404);
check('security headers', (await call(A + '/admin', { headers: auth })).headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
const rep = await (await call(A + '/admin/reports', { headers: auth })).text();
check('report note escaped', rep.includes('&lt;script&gt;') && !rep.includes('<script>'));

check('cross-site POST refused', (await post('/admin/keys', { id: 'old', act: 'block' }, 'https://evil.example')).status === 403);
check('POST without origin refused', (await post('/admin/keys', { id: 'old', act: 'block' }, null)).status === 403);
check('key unchanged after refusal', (await db.prepare("SELECT status FROM api_keys WHERE id='old'").first()).status === 'approved');

const edit = { c: 'bukhari', n: '2', t: 'timings', i: '1', text: 'Z', start: '', end: '', reason: 'test' };
check('save word', (await post('/admin/edit', edit)).status === 303);
check('save time keeps word', (await post('/admin/edit', { ...edit, text: '', end: '2.5' })).status === 303);
let h = await api();
check('API timings corrected', JSON.stringify(h.wordTimings.tokens[1]) === JSON.stringify({ text: 'Z', start: 1, end: 2.5 }), JSON.stringify(h.wordTimings));
check('API text untouched', h.arabic === 'B C');
let cdn = await (await call('https://cdn.hadith.to/bukhari-timings/n0002.json')).json();
check('CDN timings corrected', cdn.tokens[1].text === 'Z' && cdn.tokens[1].end === 2.5 && cdn.duration === 2);
check('one active edit per word', (await db.prepare("SELECT COUNT(*) n FROM corrections WHERE status='active'").first()).n === 1);
check('bad times refused', (await post('/admin/edit', { ...edit, start: '9' })).status === 400);
check('two words refused', (await post('/admin/edit', { ...edit, text: 'a b' })).status === 400);
check('bad word number refused', (await post('/admin/edit', { ...edit, i: '99' })).status === 400);
check('bad collection path refused', (await post('/admin/edit', { ...edit, c: '../x' })).status === 400);
check('save API text', (await post('/admin/edit', { ...edit, t: 'text', i: '0', text: 'Q' })).status === 303);
h = await api();
check('API arabic rebuilt', h.arabic === 'Q C' && h.tokens[0].text === 'Q' && h.tokens[0].id === 'x');
check('source files unchanged', JSON.stringify(await (await env.MEDIA.get('hadith-to/timings/bukhari/2.json')).json()) === JSON.stringify(timed));
for (const r of (await db.prepare("SELECT id FROM corrections WHERE status='active'").all()).results) check('undo', (await post('/admin/history', { id: r.id })).status === 303);
h = await api();
check('undo restores everything', h.arabic === 'B C' && h.wordTimings.tokens[1].text === 'B' && h.wordTimings.tokens[1].end === 2);
await post('/admin/edit', edit);
await put('hadith-to/timings/bukhari/2.json', { tokens: [{ text: 'A' }, { text: 'CHANGED' }] });
cdn = await (await call('https://cdn.hadith.to/bukhari-timings/n0002.json')).json();
check('edit skipped when source changed', cdn.tokens[1].text === 'CHANGED');

check('report marked fixed', (await post('/admin/reports', { id: 'r1', status: 'fixed', note: 'done' })).status === 303
  && (await db.prepare("SELECT status FROM reports WHERE id='r1'").first()).status === 'fixed');

const keyed = (k) => call(`${API}/k/${k}/v1/collections`);
const limited = [(await keyed(newKey)).status, (await keyed(newKey)).status, (await keyed(newKey)).status, (await keyed(newKey)).status];
check('daily limit', limited.join() === '200,200,429,429', limited.join());
check('limit stops database writes', (await db.prepare("SELECT requests FROM key_usage WHERE key_id='new'").first()).requests === 3);
const old = []; for (let i = 0; i < 5; i++) old.push((await keyed(oldKey)).status);
check('existing key stays unlimited', old.every((x) => x === 200) && (await db.prepare("SELECT daily_limit d FROM api_keys WHERE id='old'").first()).d === null);
check('every request counted', (await db.prepare("SELECT requests FROM key_usage WHERE key_id='old'").first()).requests === 5);
check('old total preserved', (await (await call(A + '/api-key/status?key=' + oldKey)).text()).includes('Requests so far: 55'));
check('raise limit', (await post('/admin/keys', { id: 'new', act: 'limit', limit: '50' })).status === 303 && (await keyed(newKey)).status === 200);
check('bad limit refused', (await post('/admin/keys', { id: 'new', act: 'limit', limit: '-1' })).status === 400);
check('block key', (await post('/admin/keys', { id: 'new', act: 'block' })).status === 303 && (await keyed(newKey)).status === 403);
check('unknown key', (await keyed('hk_' + '9'.repeat(40))).status === 401);
const signup = await call(A + '/api-key', { method: 'POST', body: new URLSearchParams({ name: 'a', email: 'a@example.com', app: 'signup', purpose: 'p' }) });
check('new sign-up gets a limit', signup.status === 200 && (await db.prepare("SELECT daily_limit d FROM api_keys WHERE app='signup'").first()).d === 10000);
check('audit log written', (await db.prepare('SELECT COUNT(*) n FROM audit_log').first()).n >= 8);

check('bulk list', (await call(API + '/v1/bulk')).status === 200);
const bulk = await call(API + '/v1/bulk/bukhari.jsonl.gz');
check('bulk file', bulk.status === 200 && (await bulk.text()) === 'data');
check('bulk HEAD', (await call(API + '/v1/bulk/bukhari.jsonl.gz', { method: 'HEAD' })).status === 200);
check('bulk unknown', (await call(API + '/v1/bulk/nope.jsonl.gz')).status === 404);

env.ADMIN_LIMIT = { limit: async () => ({ success: false }) };
check('admin login rate limit', (await call(A + '/admin', { headers: auth })).status === 429);
console.log(`\n${passed} passed, ${failed} failed`);
await proxy.dispose();
process.exit(failed ? 1 : 0);
