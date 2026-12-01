# The fixes from PROMPTS.md. build.py runs this after its own changes, with swap() and F available.
J = 'app.js'

# 1. Hadith open straight away; the book summary is added when it arrives.
swap(J, '''    const about = await fetch(`/notes/${slug}.json`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    return { ...c, about, base: d.base, ub: d.ub, books: d.books, at, short: shortName(c) };''',
'''    const k = { ...c, about: {}, base: d.base, ub: d.ub, books: d.books, at, short: shortName(c) };
    fetch(`/notes/${slug}.json`).then(r => r.ok ? r.json() : {}).then(x => { k.about = x; if (C === k && st.page === "read") paintAbout(); }).catch(() => {});
    return k;''')
swap(J, '  // ---------- companion ----------\n', '''  // ---------- companion ----------
  const aboutText = () => { const a = C.about?.[st.book], t = a && (a[ui] || a.en); return t ? dg(t) : ""; };
  // Only this paragraph changes, so nothing being typed in the panel is lost.
  function paintAbout() { const p = document.querySelector("#panel .bk-about"); if (p) { p.textContent = aboutText(); p.hidden = !p.textContent; } }
''')

# 3. One clear heading, and browser tab titles in the site's language.
swap(J, '''<h3>About</h3><details class="box" open><summary class="row">${I.info}<span>About this book</span></summary>${(C.about?.[st.book]?.[ui] || C.about?.[st.book]?.en) ? `<p class="bk-about" dir="auto">${esc(C.about[st.book][ui] || C.about[st.book].en)}</p>` : ""}''',
'''<h3>About this book</h3><div class="box"><p class="bk-about" dir="auto"${aboutText() ? "" : " hidden"}>${esc(aboutText())}</p>''')
swap(J, 'and has ${meta.count} hadith.`}</details>', 'and has ${meta.count} hadith.`}</div>')
swap('lang.js', '  walk(document.body);\n', '''  walk(document.body);
  const head = document.querySelector("title"), named = () => { const [a, ...rest] = document.title.split(" | "), v = rest.length ? tr(a) : null; if (v && v !== a) document.title = [v, ...rest].join(" | "); };
  new MutationObserver(named).observe(head, { childList: true, characterData: true, subtree: true }); named();
''')

# 4. Numbers on screen use the site's digits. Links, saved data, copied references and hadith text keep the originals.
swap(J, '  const bookOf = (n, k = C)', '''  const DIG = { ar: "٠١٢٣٤٥٦٧٨٩", ur: "۰۱۲۳۴۵۶۷۸۹" }[ui];
  const dg = x => DIG ? String(x).replace(/[0-9]/g, d => DIG[d]) : String(x);
  const latin = x => x.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0);
  const bookOf = (n, k = C)''')
swap(J, '`<sup>${esc(h.n)}</sup>`', '`<sup>${esc(dg(h.n))}</sup>`')
swap(J, 'وفيه ${meta.count} حديثًا', 'وفيه ${dg(meta.count)} حديثًا')
swap(J, 'اس میں ${meta.count} احادیث', 'اس میں ${dg(meta.count)} احادیث')
swap(J, '<a href="${readUrl(st.book, x)}">${x}</a>', '<a href="${readUrl(st.book, x)}">${dg(x)}</a>')
swap(J, '>${esc(refName(k))}</a>`).join("")}</div></div>` : ""}`;', '>${esc(dg(refName(k)))}</a>`).join("")}</div></div>` : ""}`;')
swap(J, '${esc(SHORT)} ${esc(nn)}</h3>', '${esc(SHORT)} ${esc(dg(nn))}</h3>')
swap(J, '''st.page === "read" ? 'aria-current="true"' : ""}>${esc(n)}</a>''', '''st.page === "read" ? 'aria-current="true"' : ""}>${esc(dg(n))}</a>''')
swap(J, '<a href="${readUrl(x.book, n)}">${esc(n)}</a>', '<a href="${readUrl(x.book, n)}">${esc(dg(n))}</a>')
assert F[J].count('${esc(refOf(ns).replace(NAME, shortName(C)))}') == 2
F[J] = F[J].replace('${esc(refOf(ns).replace(NAME, shortName(C)))}', '${esc(dg(refOf(ns).replace(NAME, shortName(C))))}')
swap(J, '<b>${NAME} ${t.n}</b></blockquote>', '<b>${NAME} ${dg(t.n)}</b></blockquote>')
swap(J, '<p><b>${NAME} ${d.n}</b></p>', '<p><b>${NAME} ${dg(d.n)}</b></p>')
swap(J, '<h1 class="big">${NAME} ${esc(n)}</h1>', '<h1 class="big">${NAME} ${esc(dg(n))}</h1>')
swap(J, '<h2>${esc(c.en)} ${esc(num)}</h2>', '<h2>${esc(c.en)} ${esc(dg(num))}</h2>')
swap(J, '${esc(shortName(bySlug[r.c]))} ${esc(r.n || "")}', '${esc(shortName(bySlug[r.c]))} ${esc(dg(r.n || ""))}')
swap(J, '<b>${esc(k.en)} ${esc(ref.n)}</b>', '<b>${esc(k.en)} ${esc(dg(ref.n))}</b>')
F[J] = F[J].replace('<h2>${esc(k.en)} ${esc(ref.n)}</h2>', '<h2>${esc(k.en)} ${esc(dg(ref.n))}</h2>')
F[J] = F[J].replace('c.count.toLocaleString()', 'num(c.count)').replace('res.ids.length.toLocaleString()', 'num(res.ids.length)').replace('${l.length.toLocaleString()}', '${num(l.length)}').replace('${ids.length.toLocaleString()}', '${num(ids.length)}')
swap(J, '<p>${esc(t)}</p></section>` : ""; };', '<p>${esc(dg(t))}</p></section>` : ""; };')
swap(J, 'ui === "ar" ? "ar-u-ca-gregory" : "ur"', 'ui === "ar" ? "ar-u-ca-gregory-nu-arab" : "ur-u-nu-arabext"')
swap(J, '  function reference(q) {\n', '  function reference(q) {\n    q = latin(q);\n')

# 6. The daily page skips hadith whose published English is empty, or visibly cut off (often inside a "See Hadith No." reference).
swap(J, '  const dayN = off => { const b = books.find(x => x.book === 78), t', '''  const CUT = new Set("6034,6043,6052,6075,6104,6107,6110,6119,6120,6126,6130,6148,6156,6163,6175,6180,6182,6190".split(","));
  const dayN = off => { const b = { ns: books.find(x => x.book === 78).ns.filter(n => !CUT.has(n)) }, t''')
swap(J, '''<a class="btn" href="${readUrl(b, t.n)}">Read in ${esc(title(b))}</a><button class="btn ghost" style="margin-top:12px" data-play="${t.n}">${I.head}Listen</button></section>''',
'''<div class="acts"><a class="btn" href="${readUrl(b, t.n)}">Read in ${esc(title(b))}</a><button class="btn ghost" data-play="${t.n}">${I.head}Listen</button></div></section>''')

# 8. Ask for the Arabic font early.
swap('index.html', '<link rel="preconnect" href="https://fonts.googleapis.com">', '<link rel="preload" href="/fonts/scheherazade-new.ttf" as="font" type="font/ttf" crossorigin>\n<link rel="preconnect" href="https://fonts.googleapis.com">')
F[J] = F[J].replace('k.ua.toLocaleString()', 'num(k.ua)').replace('k.count.toLocaleString()', 'num(k.count)')

# Where the published source has no English, some hadith use our own. The page says so whenever it contains one.
swap(J, '''"English and Urdu: published translations from hadith-api."''', '''"English and Urdu: published translations from hadith-api." + (st.list.some(h => h.xb || h.xub) ? " Where a translation was missing, some hadith use Hadith.to Translation." : "")''')
F['lang.js'] = F['lang.js'].replace('"English: published translation.": [', '"English and Urdu: published translations from hadith-api. Where a translation was missing, some hadith use Hadith.to Translation.": ["الإنجليزية والأردية: ترجمات منشورة من hadith-api. وحيث لا توجد ترجمة، استُخدمت لبعض الأحاديث ترجمة Hadith.to.", "انگریزی اور اردو: hadith-api کے شائع شدہ ترجمے۔ جہاں ترجمہ موجود نہیں تھا، وہاں بعض احادیث کے لیے Hadith.to ترجمہ استعمال ہوا ہے۔"], "English: published translation.": [', 1)

# Closing side by side is remembered: a saved "off" (null) is not the same as nothing saved.
swap(J, 'par = mem.get("par", innerWidth >= 992', 'par = (() => { try { return localStorage.getItem("app:par") === "null"; } catch { return false; } })() ? null : mem.get("par", innerWidth >= 992')

# Urdu used only where no other Urdu exists: saved with our recordings, or our own (xub).
swap(J, 'return lang === "en" ? h.x || "" : "";', 'return (lang === "en" ? h.x : h.xu) || "";')
