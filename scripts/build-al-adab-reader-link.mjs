import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const url = new URL('../releases/web-baseline/al-adab-edition-link.json', import.meta.url);
const m = JSON.parse(await readFile(url, 'utf8'));
const pristine = await readFile(new URL('./assets/app-reader-continuous-d17c380f7a35.js', url));
const sha = b => createHash('sha256').update(b).digest('hex');
if (sha(pristine) !== m.baseReaderSHA256) throw new Error('Unexpected reader baseline');
const js = pristine.toString('utf8');
if (js.split(m.anchor).length !== 2) throw new Error('Ambiguous collection hook');
const candidate = Buffer.from(js.replace(m.anchor, () => m.replacement));
if (sha(candidate) !== m.linkedReaderSHA256) throw new Error('Derived reader does not match the candidate');
const opt = process.argv.slice(2);
if (opt.length) {
  if (opt.length !== 2 || opt[0] !== '--output') throw new Error('Usage: node scripts/build-al-adab-reader-link.mjs [--output NEW_FILE]');
  await writeFile(opt[1], candidate, {flag:'wx'});
}
console.log('Verified the single collection link:', m.linkedReaderSHA256);
