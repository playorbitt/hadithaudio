import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker/index.js';

test('Hadith API contract runs without external HTTP or production bindings', async () => {
  const unexpectedFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('External HTTP is not allowed by API fixture'); };
  try {
    const catalog = [{id:'nawawi40', records:1, synthetic:true}];
    const sample = {text:'Synthetic fixture text, not a published narration.',
      tokens:[{id:1,text:'fixture'}],synthetic:true,
      media:{available:true, audio:'https://fixture.invalid/sample.mp3',timings:null},
      wordTimings:{words:[{id:1,start:0,end:1}]}};
    const bytes = Uint8Array.from([1,2,3,4,5,6]);
    const data = new Map([
      ['hadith-to/manifest/collections.json', catalog],
      ['hadith-to/records/nawawi40/1.json', sample],
    ]);
    const env = { MEDIA:{
      async get(key, options) {
        if (key==='hadith-to/audio/nawawi40/1.mp3') {
          assert.equal(options.range.get('range'),'bytes=0-2');
          return {size:bytes.length, httpEtag:'"fixture"', range:{offset:0,length:3},
            writeHttpMetadata(){}, body:bytes.slice(0,3)};
        }
        return data.has(key) ? {json:async()=>structuredClone(data.get(key))} : null;
      },
    }, REPORTS:{prepare(q){ assert.match(q,/SELECT status FROM api_keys/);
      return {bind(k){return {first:async()=>k==='hk_'+'a'.repeat(40)? {status:'approved'} : {status:'pending'}}}}; }} };
    const ctx={waitUntil(){throw new Error('Fixture attempted async D1 write');}};
    const api=(path, options)=>worker.fetch(new Request('https://api.hadith.to'+path,options),env,ctx);
    let x=await api('/v1/health'); assert.equal(x.status,200); assert.equal((await x.json()).status,'ok');
    x=await api('/v1',{headers:{Accept:'text/html'}}); assert.match(x.headers.get('content-type'),/text\/html/);
    x=await api('/v1/collections'); assert.equal(x.status,200); assert.equal((await x.json()).collections[0].synthetic,false);
    x=await api('/v1/hadith/nawawi40/1?include=timings');
    assert.equal(x.status,200); const j=await x.json(); assert.equal(j.record,1);
    assert.equal(j.synthetic,false); assert.deepEqual(j.wordTimings,j.timings);
    assert.equal(j.tokens[0].position,1);
    x=await api('/v1/audio/nawawi40/1'); assert.equal(x.status,200); assert.equal((await x.json()).language,'ar');
    x=await api('/v1/hadith/nawawi40/2'); assert.equal(x.status,404);
    x=await api('/v1/collections',{method:'OPTIONS'}); assert.equal(x.status,204);
    x=await api('/v1/collections',{method:'POST'}); assert.equal(x.status,405);
    x=await api('/k/hk_'+'a'.repeat(40)+'/v1/collections'); assert.equal(x.status,200);
    x=await api('/k/hk_'+'b'.repeat(40)+'/v1/collections'); assert.equal(x.status,403);
    x=await worker.fetch(new Request('https://cdn.hadith.to/recitation/nawawi-arbain.1.mp3',{headers:{Range:'bytes=0-2'}}),env,ctx);
    assert.equal(x.status,206);
    assert.equal(x.headers.get('content-range'),'bytes 0-2/6');
    assert.deepEqual(new Uint8Array(await x.arrayBuffer()),bytes.slice(0,3));
  } finally {globalThis.fetch=unexpectedFetch;}
});
