# Speed fixes. build.py runs this after refine.py. Only when things load changes; hadith text does not.

# 1. Start the first data downloads while the page's code is still loading. json() then uses them instead of asking again.
EARLY = '''<script>
(function(){var P=window.PRE={};function get(u){P[u]=fetch(u).then(function(r){if(!r.ok)throw Error(r.status+" "+u);return r.json()});P[u].catch(function(){})}
get("/d/collections.json");var m=location.hash.match(/^#\\/(?:read|c|at)\\/([a-z][a-z0-9-]*)(?:\\/(\\d+))?/);
if(m){get("/d/"+m[1]+"/index.json");if(m[2]&&location.hash.indexOf("#/read/")===0)get("/d/"+m[1]+"/b"+m[2]+".json")}})();
</script>
'''
swap('index.html', '<title>hadith.to</title>\n', '<title>hadith.to</title>\n' + EARLY)
swap(J, 'const json = async u => { const r = await fetch(u);', 'const json = async u => { const p = window.PRE?.[u]; if (p) { delete window.PRE[u]; try { return await p; } catch {} } const r = await fetch(u);')

# 2. Google's font list no longer holds back the first screen.
i = F['index.html'].index('<link rel="stylesheet" href="https://fonts.googleapis.com'); j = F['index.html'].index('>', i) + 1
tag = F['index.html'][i:j]
F['index.html'] = F['index.html'].replace(tag, tag[:-1] + ' media="print" onload="this.media=\'all\'">\n<noscript>' + tag + '</noscript>')

# 3. The same Arabic font in a smaller file format (WOFF2). The old file is the fallback.
swap('index.html', 'href="/fonts/scheherazade-new.ttf" as="font" type="font/ttf"', 'href="/fonts/scheherazade-new.woff2" as="font" type="font/woff2"')
swap('app.css', 'src:url("/fonts/scheherazade-new.ttf") format("truetype")', 'src:url("/fonts/scheherazade-new.woff2") format("woff2"),url("/fonts/scheherazade-new.ttf") format("truetype")')

# 4. Arabic no longer waits for the outside translation site. Translations that take longer than 0.15 s fill in when they arrive.
swap(J, '''        const d = await Promise.race([edition(`${L[l]}-${C.slug}/sections/${b}`).catch(() => null), new Promise(r => setTimeout(r, 5000))]);''',
'''        const all = edition(`${L[l]}-${C.slug}/sections/${b}`).catch(() => null), d = await Promise.race([all, new Promise(r => setTimeout(r, 150))]);
        if (!d) late.push([l, all]);''')
swap(J, '    let list, maps;\n    try {', '    let list, maps; const late = [];\n    try {')

# 5. The text no longer waits for fonts. When a link opens a certain hadith, hold() keeps it in place as fonts load.
i = F[J].index('    // Have the reading fonts first:'); j = F[J].index('    if (id !== st.view) return;\n', i) + len('    if (id !== st.view) return;\n')
F[J] = F[J][:i] + F[J][j:]

# 6. One function puts a late translation in and keeps the reader's place.
swap(J, '''      const sup = p.querySelector("sup")?.outerHTML || "";
      const mark = !held && [...document.querySelectorAll("#flow .hadith")].find(x => x.getBoundingClientRect().bottom > 0), y0 = mark && mark.getBoundingClientRect().top;
      p.outerHTML = `<p class="v ${lang}" lang="${lang}"${lang === "ur" ? ' dir="rtl"' : ""}>${sup}<span class="c">${esc(text)}</span></p>`;
      if (mark) { const d = mark.getBoundingClientRect().top - y0; if (Math.abs(d) > 1) scrollBy(0, d); }
      settle();
''', '''      putText([[p, lang, text]]);
''')
swap(J, '  function watch(b, id) {\n', '''  function putText(rows) {
    // Hold the hadith being read: the first one on screen if it reaches past the top 30%, otherwise the next one to start.
    const on = !held && scrollY > 0 ? [...document.querySelectorAll("#flow .hadith")].filter(x => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }) : [];
    const mark = on[0] && on[0].getBoundingClientRect().bottom > innerHeight * .3 ? on[0] : on.find(x => { const t = x.getBoundingClientRect().top; return t >= 0 && t < innerHeight * .6; }) || on[0], y0 = mark && mark.getBoundingClientRect().top;
    for (const [p, lang, text] of rows) p.outerHTML = `<p class="v ${lang}" lang="${lang}"${lang === "ur" ? ' dir="rtl"' : ""}>${p.querySelector("sup")?.outerHTML || ""}<span class="c">${esc(text)}</span></p>`;
    if (mark) { const d = mark.getBoundingClientRect().top - y0; if (Math.abs(d) > 1) scrollBy(0, d); }
    settle();
  }
  // When a whole book's translation arrives late, put it in all at once (one page layout, not hundreds).
  function fillLate(late, id) {
    for (const [l, all] of late) all.then(d => {
      if (!d || id !== st.view) return;
      const m = new Map((d.hadiths || []).map(h => [String(Number(h.hadithnumber)), h.text])), rows = [];
      document.querySelectorAll(`#flow [data-need="${l}"]`).forEach(p => { const n = p.closest(".hadith").dataset.n, t = /^\\d+$/.test(n) && m.get(n); if (t) rows.push([p, l, t]); });
      if (rows.length) putText(rows);
    });
  }
  function watch(b, id) {
''')
swap(J, '    watch(b, id); speaking();\n', '    watch(b, id); speaking(); fillLate(late, id);\n')

# 7. Each file's address changes when its content does, so browsers can safely keep old copies.

# 8. If a book's translation file doesn't include a hadith, use the text we already have. Don't ask the outside site again.
swap(J, "|| pick(await edition(`${L[lang]}-${k.slug}/${n}`).catch(() => null), String(n));", "|| (lang === \"en\" ? h.x : h.xu) || pick(await edition(`${L[lang]}-${k.slug}/${n}`).catch(() => null), String(n));")
