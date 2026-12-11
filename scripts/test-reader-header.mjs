import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp=await mkdtemp(join(tmpdir(),'hadith-reader-contract-'));
try {
  const old=join(tmp,'old.js'), candidate=join(tmp,'candidate.js');
  execFileSync(process.execPath,['scripts/build-al-adab-reader-link.mjs','--output',old]);
  execFileSync(process.execPath,['scripts/build-single-home-wordmark.mjs',old,candidate]);
  const a=await readFile(old,'utf8'), b=await readFile(candidate,'utf8');
  const rule='@media(min-width:992px){:root:not([data-side=rail]):has(.front):not(.seekout) #top .brand{display:none}}';
  assert.equal(b.split(rule).length,2);
  assert.equal(b.replace(rule,''),a);
  assert.ok(b.includes('Listen to the English audio edition'));
  execFileSync(process.execPath,['--check',candidate]);
  console.log('Verified the homepage-only header overlay on top of the Al-Adab reader link.');
} finally {
  await rm(join(tmp,'old.js'),{force:true});
  await rm(join(tmp,'candidate.js'),{force:true});
  await rmdir(tmp);
}
