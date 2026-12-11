import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
export const sha = b => createHash('sha256').update(b).digest('hex');
export const validHash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
export const pos = n => Number.isSafeInteger(n) && n > 0;
export const nonnegative = n => Number.isSafeInteger(n) && n >= 0;
export const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const json = (b, label) => {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b)); }
  catch { throw new Error('Invalid UTF-8 JSON: ' + label); }
};
export const readJson = async p => json(await readFile(p), path.basename(String(p)));
function pathParts(name) {
  assert(typeof name === 'string' && name.length > 0 && name.length < 1000,'Invalid release path');
  const parts = name.split('/');
  assert(parts.every(p => /^[a-zA-Z0-9_. -]+$/.test(p) && !/^[.]$|^[.][.]$|[. ]$/.test(p) &&
    !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:[.]|$)/i.test(p)), 'Unsafe release path');
  return parts;
}
export function lockedRows(lock, rows, label) {
  assert(lock.schema === 1 && Array.isArray(rows) && rows.length > 0, 'Bad or empty lock: ' + label);
  const seen = new Set();
  for (const r of rows) {
    pathParts(r.path);
    assert(pos(r.bytes) && validHash(r.sha256), 'Bad file pin: ' + label);
    const k=r.path.toLowerCase();
    assert(!seen.has(k), 'Duplicate/case-colliding file pin: ' + label);
    seen.add(k);
  }
  return rows;
}
export async function localFile(root, name) {
  const base = await realpath(root);
  const target = path.join(base,...pathParts(name));
  const actual = await realpath(target).catch(() => { throw new Error('Missing locked file: ' + name); });
  const rel = path.relative(base,actual);
  assert(rel && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..'+path.sep), 'File leaves explicit root: ' + name);
  const stats = await lstat(actual);
  assert(stats.isFile(), 'Not a regular file: ' + name);
  return {actual,stats};
}
export async function checkFiles(root, rows, onBytes=null) {
  let bytes=0;
  for (const r of rows) {
    const {actual, stats}=await localFile(root,r.path);
    assert(stats.size===r.bytes, 'Size mismatch: ' + r.path);
    if (onBytes) {
      const b=await readFile(actual);
      assert(sha(b) === r.sha256, 'SHA-256 mismatch: ' + r.path);
      onBytes(r.path,b);
    } else {
      const h=createHash('sha256');
      for await (const chunk of createReadStream(actual)) h.update(chunk);
      assert(h.digest('hex') === r.sha256, 'SHA-256 mismatch: ' + r.path);
    }
    bytes+=r.bytes;
  }
  return {files:rows.length,bytes};
}
export function gzipJson(b, label) {
  if (label.endsWith('.gz')) {
    try { b=gunzipSync(b,{maxOutputLength:64*1024*1024}); }
    catch { throw new Error('Invalid or oversized gzip: ' + label); }
  }
  return json(b,label);
}
export const locks = {
  apex:new URL('../../releases/web-baseline/hadithto-apex-static-inputs.lock.json',import.meta.url),
  inventory:new URL('../../releases/web-baseline/runtime-inventory-digests.json',import.meta.url)
};
export async function apexRows(filter) {
  const l=await readJson(locks.apex);
  assert(l.scope==='hadithto-apex-public-static','Unexpected apex lock scope');
  return lockedRows(l,l.files.filter(r=>filter(r.path)),'apex subset');
}
export async function run(main) {
  try { await main(process.argv.slice(2)); }
  catch(e) { console.error(e.code && e.syscall ? 'Local file operation failed: '+e.code : e.message); process.exitCode=1; }
}


// Compare only the selected component’s lock rows. Do not infer whole-release deployability.
export async function describeDiff(priorPath, select, current) {
  const prior=await readJson(priorPath);
  assert(prior.scope==='hadithto-apex-public-static'&&Array.isArray(prior.files),'Expected previous apex lock');
  const older=lockedRows(prior,prior.files.filter(r=>select(r.path)),'prior apex subset');
  const byPath=new Map(older.map(r=>[r.path,r]));
  const added=[],changed=[];
  for(const r of current) {
    const before=byPath.get(r.path);
    if(!before) added.push({path:r.path,bytes:r.bytes});
    else if(before.sha256!==r.sha256||before.bytes!==r.bytes) changed.push({path:r.path,oldBytes:before.bytes,newBytes:r.bytes});
    byPath.delete(r.path);
  }
  const removed=[...byPath.values()].map(r=>({path:r.path,bytes:r.bytes}));
  return {added,changed,removed};
}
