import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apexRows, checkFiles, describeDiff, json, lockedRows, locks, nonnegative, object, pos, readJson, run, sha, validHash } from './lib/release-files.mjs';
const select=p=>/^audio-index\/[a-z0-9-]+\.json$/.test(p);
function inspectIndex(p,b) {
  const data=json(b,p);
  assert(object(data)&&Object.keys(data).length>0, 'Missing audio index entries: '+p);
  for(const [id,v] of Object.entries(data)) {
    assert(/^[0-9]+[a-z]?$/.test(id)&&Array.isArray(v)&&[2,3].includes(v.length),'Invalid audio index row: '+p);
    const [loc,...ids]=v;
    assert((pos(loc)||typeof loc==='string'&&/^(?:[a-z0-9_-]+\/)+[a-z0-9_.-]+\.(?:mp3|m4a|ogg)$/i.test(loc)) &&
      ids.every(s=>typeof s==='string'&&/^[a-f0-9]{1,8}$/.test(s)), 'Invalid pinned audio reference: '+p);
  }
  return Object.keys(data).length;
}
function verifyInventory(i) {
  assert(i.schema===1&&Array.isArray(i.prefixes)&&i.prefixes.length>0&&object(i.totals),'Invalid R2 inventory metadata');
  const sums={prefixes:0,nonempty:0,audio:0,timings:0,all:0};
  const seen=new Set();
  for(const p of i.prefixes) {
    assert(typeof p.prefix==='string'&&/^(?:[a-zA-Z0-9_-]+\/)+$/.test(p.prefix)&&!seen.has(p.prefix.toLowerCase())&&nonnegative(p.count)&&pos(p.pages),'Invalid or duplicate inventory prefix');
    seen.add(p.prefix.toLowerCase()); sums.prefixes++;
    if(p.count===0)continue;
    assert(['all','audio'].includes(p.mode)&&pos(p.archiveBytes)&&pos(p.dataBytes)&&validHash(p.sha256)&&validHash(p.inventorySha256),'Missing nonempty inventory pins');
    sums.nonempty++; sums.all+=p.count;
    if(p.mode==='audio') sums.audio+=p.count;
    else if(p.prefix.startsWith('timings')) sums.timings+=p.count;
  }
  for(const k of ['prefixes','nonempty','all'])assert.equal(i.totals[k],sums[k],'R2 inventory count mismatch: '+k);
  assert(nonnegative(i.totals.audio)&&nonnegative(i.totals.timings)&&sums.audio<=i.totals.audio&&i.totals.audio+i.totals.timings<=sums.all,
    'R2 inventory grouped totals invalid');
  return sums.prefixes;
}
async function fixture() {
  const B=v=>Buffer.from(JSON.stringify(v));
  assert.equal(inspectIndex('fixture',B({'1':[1,'12345678'],'2a':['fixture/item.mp3','abcdef01','01234567']})),2);
  for(const v of [{'1':['../oops.mp3','abcdef01']},{'1':['https://example.test/a.mp3','abcdef01']},{'1':['fixture/a.mp3','broken']},{}]) {
    assert.throws(()=>inspectIndex('fixture',B(v)),/audio/);
  }
  const root=await mkdtemp(join(tmpdir(),'hadith-audio-fixture-'));
  try {
    const b=Buffer.from('synthetic media bytes; not audio');
    const r={path:'synthetic.mp3',bytes:b.length,sha256:sha(b)};
    await writeFile(join(root,r.path),b);
    await checkFiles(root,lockedRows({schema:1},[r],'fixture'));
    await assert.rejects(checkFiles(root,[{...r,sha256:'0'.repeat(64)}]),/SHA-256 mismatch/);
    assert.throws(()=>lockedRows({schema:1},[r,{...r,path:'SYNTHETIC.mp3'}],'fixture'),/colliding/);
    assert.throws(()=>verifyInventory({schema:1,prefixes:[{prefix:'x/',count:1,pages:1}],totals:{}}),/Missing nonempty/);
    console.log(JSON.stringify({component:'audio',mode:'fixture',status:'passed'}));
  } finally { await rm(root,{recursive:true,force:true}); }
}
run(async args=>{
  const rows=await apexRows(select);
  const inventoryPrefixes=verifyInventory(await readJson(locks.inventory));
  if(args.length===1&&args[0]==='--fixture') return fixture();
  if(args.length===2&&args[0]==='--diff') { console.log(JSON.stringify({component:'audio',mode:'lock-diff',...await describeDiff(args[1],select,rows)},null,2)); return; }
  if(args.length===2&&args[0]==='--root'&&args[1]) {
    let references=0;
    const measured=await checkFiles(args[1],rows,(p,b)=>{references+=inspectIndex(p,b);});
    console.log(JSON.stringify({component:'audio',mode:'local-index-bytes-not-media',status:'passed',...measured,references,inventoryPrefixes}));
    return;
  }
  assert(args.length===4&&args[0]==='--media'&&args[1]&&args[2]&&validHash(args[3]),
    'Use --fixture, --root <local apex>, --diff <prior lock>, or --media <explicit local media root> <media-manifest.json> <reviewed manifest SHA-256>');
  const bytes=await readFile(args[2]);
  assert(sha(bytes)===args[3],'Media manifest SHA-256 mismatch');
  const m=json(bytes,'media manifest');
  assert(m.scope==='audio-media-bytes','Unexpected media manifest scope');
  const selected=lockedRows(m,m.files,'media manifest');
  assert(selected.every(r=>/\.(?:mp3|m4a|ogg|wav|opus|flac|webm)$/i.test(r.path)),'Unexpected media extension');
  const measured=await checkFiles(args[1],selected);
  console.log(JSON.stringify({component:'audio',mode:'operator-pinned-local-media-bytes',status:'passed',...measured}));
});
