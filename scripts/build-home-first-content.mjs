import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const base = new URL('../releases/web-baseline/', import.meta.url);
const font = '<link rel="preload" href="/fonts/scheherazade-new.woff2" as="font" type="font/woff2" crossorigin>';
const main = '<main id="main" tabindex="-1"></main>';
const control = `<script>
(function(){
  var isHome = location.pathname === "/" && !location.search && !location.hash;
  var ui = "en";
  try { ui = JSON.parse(localStorage.getItem("app:ui")) || "en"; } catch (_) {}
  if (isHome && ui === "en") {
    document.documentElement.setAttribute("data-early-home", "");
    return;
  }
  var link = document.createElement("link");
  link.rel = "preload"; link.href = "/fonts/scheherazade-new.woff2"; link.as = "font";
  link.type = "font/woff2"; link.crossOrigin = "anonymous";
  document.head.appendChild(link);
})();
</script>
<style>
#early-home{display:none}
html[data-early-home] #early-home{display:flex}
#early-home .early-heading{margin:0;line-height:1.1;text-align:center}
#early-home .early-message{margin:1rem 0;text-align:center}
</style>
<noscript><style>#early-home{display:flex}</style></noscript>`;
const content = `<main id="main" tabindex="-1">
<div class="page front" id="early-home">
  <span class="banner-m" role="img" aria-label="الحديث النبوي"></span>
  <h1 class="early-heading">Hadith.to</h1>
  <p class="early-message">Read, search and listen to the Noble Hadith.</p>
  <p class="go"><a href="/bukhari/1">Start reading</a><a href="/collections">Collections</a><a href="/search">Search</a></p>
</div>
</main>`;

function replaceExactly(html, before, after) {
  assert.equal(html.split(before).length, 2, 'Expected one pinned overlay anchor');
  return html.replace(before, () => after);
}

export async function build() {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', base), 'utf8'));
  const shell = manifest.files.find(f => f.id === 'web-shell');
  const raw = await readFile(new URL(shell.path, base));
  assert.equal(createHash('sha256').update(raw).digest('hex'), shell.sha256, 'Baseline digest mismatch');
  const pristine = raw.toString('utf8');
  const html = replaceExactly(replaceExactly(pristine, font, control), main, content);
  // No change to existing reader scripts, original catalog prefetch, or script order.
  assert.deepEqual(html.match(/<script src="[^"]+"><\/script>/g), pristine.match(/<script src="[^"]+"><\/script>/g));
  assert.equal(replaceExactly(replaceExactly(html, control, font), content, main), pristine);
  assert.ok(gzipSync(html).length - gzipSync(raw).length < 1024, 'Early-home compressed byte budget exceeded');
  return { html, pristine };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {html, pristine} = await build();
  const opts = process.argv.slice(2);
  if (opts.length) {
    assert.ok(opts.length === 2 && opts[0] === '--output', 'Usage: node scripts/build-home-first-content.mjs [--output NEW_FILE]');
    await writeFile(opts[1], html, { flag: 'wx' });
  }
  console.log('Root overlay verified. Shell gzip bytes:', gzipSync(pristine).length, '->', gzipSync(html).length);
}
