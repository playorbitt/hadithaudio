import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apexRows, checkFiles, describeDiff, gzipJson, object, pos, run, sha } from './lib/release-files.mjs';
const selection = p => p==='data.js' || /^(?:s|d|ed|word-gloss-v1|arabic-text)\//.test(p) ||
  /^[a-z0-9-]+\/book\/\d+\.html$/.test(p);
function inspector() {
  let meta=null, shardRows=0, shards=0, jsonFiles=0;
  const shardSizes=[];
  return {
    inspect(p,b) {
      if (!/\.json(?:\.gz)?$/.test(p)) return;
      const v=gzipJson(b,p);
      jsonFiles++;
      if(p==='s/meta.json') {
        assert(object(v)&&pos(v.size)&&pos(v.total)&&object(v.stop),'Invalid search metadata');
        assert(['ar','en'].every(k=>Array.isArray(v.stop[k])&&v.stop[k].every(s=>typeof s==='string')),'Invalid search stop words');
        meta=v;
      } else if (p.startsWith('s/t/')) {
        assert(Array.isArray(v) && v.length>0 && v.every(row=>Array.isArray(row)&&row.length===3&&row.every(x=>typeof x==='string')),
          'Invalid search text shard: '+p);
        shardRows+=v.length;
        shards++;
        shardSizes.push(v.length);
      } else if (/^s\/(?:ar|en)\//.test(p)) {
        assert(object(v)&&Object.values(v).every(x=>typeof x==='string'),'Invalid search postings shard: '+p);
      } else assert(object(v)||Array.isArray(v),'Expected JSON object/array: '+p);
    },
    summary() {
      assert(meta&&shards>0&&shardRows===meta.total&&shardSizes.every(n=>n<=meta.size),'Search text shard count/size disagrees with metadata');
      return {jsonFiles,searchTextShards:shards,searchTextRows:shardRows};
    }
  };
}
async function fixture() {
  assert(selection('s/meta.json')&&selection('bukhari/book/9.html')&&!selection('audio-index/a.json'));
  const base=await mkdtemp(join(tmpdir(),'hadith-content-fixture-'));
  try {
    const good=inspector(), B=v=>Buffer.from(JSON.stringify(v));
    good.inspect('s/meta.json',B({size:2,total:1,stop:{en:[],ar:[]}}));
    good.inspect('s/t/0/0.json',B([['a','Fixture English','Fixture Arabic']]));
    assert.equal(good.summary().searchTextRows,1);
    assert.throws(()=>good.inspect('s/t/0/1.json',B([['a',42,'b']])),/Invalid search text/);
    assert.throws(()=>good.inspect('s/en/fixture.json',B({hello:42})),/Invalid search postings/);
    const bad=inspector();
    bad.inspect('s/meta.json',B({size:2,total:2,stop:{en:[],ar:[]}}));
    bad.inspect('s/t/0/0.json',B([['a','b','c']]));
    assert.throws(()=>bad.summary(),/disagrees/);
    const body=Buffer.from('fixture');
    const r={path:'corpus.json',bytes:body.length,sha256:sha(body)};
    await writeFile(join(base,r.path),body);
    await checkFiles(base,[r]);
    await writeFile(join(base,r.path),Buffer.from('tamper_'));
    await assert.rejects(checkFiles(base,[r]),/SHA-256 mismatch/);
    await assert.rejects(checkFiles(base,[{...r,path:'../corpus.json'}]),/Unsafe release path/);
    console.log(JSON.stringify({component:'content',mode:'fixture',status:'passed'}));
  } finally { await rm(base,{recursive:true,force:true}); }
}
run(async args=>{
  const rows=await apexRows(selection);
  assert(rows.some(r=>r.path==='s/meta.json')&&rows.some(r=>r.path.startsWith('s/t/'))&&rows.some(r=>r.path.startsWith('d/')), 'Content lock is incomplete');
  if(args.length===1&&args[0]==='--fixture') return fixture();
  if(args.length===2&&args[0]==='--diff') { console.log(JSON.stringify({component:'content',mode:'lock-diff',...await describeDiff(args[1],selection,rows)},null,2)); return; }
  assert(args.length===2&&args[0]==='--root'&&args[1], 'Use --fixture, --root <verified local apex directory>, or --diff <prior lock>');
  const check=inspector(), measured=await checkFiles(args[1],rows,check.inspect);
  console.log(JSON.stringify({component:'content',mode:'local-apex-bytes',status:'passed',...measured,...check.summary()}));
});
