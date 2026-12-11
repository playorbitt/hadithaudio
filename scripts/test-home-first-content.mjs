import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from './build-home-first-content.mjs';
const {html, pristine} = await build();
const script = html.match(/<script>\s*\(function\(\)\{\s*var isHome[\s\S]+?<\/script>/)?.[0].slice(8, -9);
assert.ok(script);
for (const [path, ui, early] of [
  ['/', 'en', true], ['/', null, true], ['/', 'ur', false], ['/', 'ar', false],
  ['/?c=bukhari&n=1', 'en', false], ['/#/at/bukhari/1', 'en', false],
  ['/bukhari/1', 'en', false], ['/al-adab-al-mufrad/', 'en', false],
  ['/offline/', 'en', false], ['/search', 'en', false],
]) {
  const choices = {early:false, preloads:[]};
  vm.runInNewContext(script, {
    location:new URL(path,'https://hadith.to'),
    localStorage:{getItem:()=>JSON.stringify(ui)},
    document:{
      documentElement:{setAttribute:(k)=>{assert.equal(k,'data-early-home'); choices.early=true;}},
      createElement:()=>({}),
      head:{appendChild:n=>choices.preloads.push(n)},
    },
  });
  assert.equal(choices.early, early, path + ' ' + ui);
  assert.equal(choices.preloads.length, early ? 0 : 1);
  if (!early) assert.equal(choices.preloads[0].href,'/fonts/scheherazade-new.woff2');
}
assert.equal((html.match(/id="main"/g)??[]).length,1);
assert.ok(html.includes('href="/search"') && html.includes('href="/bukhari/1"'));
assert.ok(!pristine.includes('id="early-home"'));
console.log('English home, saved Arabic/Urdu, legacy URLs, reader, search and offline route guards passed.');
