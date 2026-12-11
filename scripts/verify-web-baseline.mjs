
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const flags = process.argv.slice(2);
if (flags.length > 1 || flags.some(x => x !== '--live')) throw new Error('Usage: node scripts/verify-web-baseline.mjs [--live]');
const root = fileURLToPath(new URL('../releases/web-baseline/', import.meta.url));
const m = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
const allowed = new Set(['https://hadith.to', 'https://media.hadith.to']);
const digest = b => createHash('sha256').update(b).digest('hex');
const checks = new Set();
const paths = new Set();
let bytesChecked = 0;
if (m.schema !== 1 || !Array.isArray(m.files) || !m.files.length) throw new Error('Invalid release manifest');
const tmp = flags.length ? await mkdtemp(join(tmpdir(), 'hadith-baseline-')) : null;
const curl = process.platform === 'win32' ? 'curl.exe' : 'curl';
function verify(item, content, mode) {
  if (content.length !== item.bytes || digest(content) !== item.sha256) throw new Error(mode + ' hash or size mismatch: ' + item.id);
  bytesChecked++;
  console.log(mode + ' verified: ' + item.id);
}
try {
  for (const it of m.files) {
    if (!/^[a-z-]+$/.test(it.id) || checks.has(it.id) || !/^[a-f0-9]{64}$/.test(it.sha256) || !Number.isSafeInteger(it.bytes) || it.bytes < 1) throw new Error('Invalid manifest entry');
    checks.add(it.id);
    const u = new URL(it.url);
    if (!allowed.has(u.origin) || u.username || u.password || u.hash) throw new Error('Unapproved asset origin or URL');
    if (it.path !== null) {
      if (!/^assets\/[a-z0-9.-]+\.(js|css|html)$/.test(it.path) || paths.has(it.path)) throw new Error('Invalid asset path');
      paths.add(it.path);
      const p = join(root, it.path);
      verify(it, await readFile(p), 'Git');
      if (p.endsWith('.js') && spawnSync(process.execPath, ['--check', p], { stdio: 'inherit' }).status !== 0) throw new Error('Invalid JavaScript: ' + it.id);
    } else if (!tmp) {
      console.log('External, not checked offline: ' + it.id);
    }
    if (tmp) {
      const out = join(tmp, it.id);
      const r = spawnSync(curl, ['--fail','--silent','--show-error','--max-time','45','--proto','=https','--output',out,u.href], {encoding:'utf8'});
      if (r.status !== 0) throw new Error('Public fetch failed for ' + it.id + ': ' + (r.stderr || '').trim());
      let live = await readFile(out);
      if (it.normalize === 'cf-volatile-edge-markup' && it.id === 'web-shell') {
        const html = live.toString('utf8');
        const edge = /<script>window\.__CF\$cv\$?params=.*?<\/script>/gs;
        const tags = [...html.matchAll(edge)];
        if (tags.length > 1 || tags.some(m => !m[0].includes('/cdn-cgi/challenge-platform/') || m[0].length >= 5000)) throw new Error('Unexpected edge markup');
        const injected = /<a href="https:\/\/hadith\.to\/cdn-cgi\/content\?id=[A-Za-z0-9._-]+" aria-hidden="true" rel="nofollow noopener" style="display: none !important; visibility: hidden !important"><\/a>/g;
        const normalized = html.replace(edge,'').replace(injected,'');
        if (normalized.includes('__CF$cv') || normalized.includes('/cdn-cgi')) throw new Error('Unexpected edge markup');
        live = Buffer.from(normalized);
      } else if (it.normalize != null) throw new Error('Unsupported normalization');
      verify(it, live, 'Live');
    }
  }
  const actual = (await readdir(join(root, 'assets'))).map(x => 'assets/' + x);
  if (actual.length !== paths.size || actual.some(x => !paths.has(x))) throw new Error('Untracked-in-manifest browser assets');
  console.log('Verified ' + bytesChecked + ' file checks.');
} finally {
  if (tmp) await rm(tmp, { recursive: true, force: true });
}
