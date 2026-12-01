# Sacred black-and-white version: beta v61 with a books-first Home and side-by-side reading. Writes only to sacred/site. Never deployed.   PYTHONUTF8=1 python -I build.py
import json, os
H = os.path.dirname(os.path.abspath(__file__)); V = os.path.join(H, '..', 'base'); O = os.path.join(H, 'site'); os.makedirs(O, exist_ok=True)
read = lambda p: open(p, encoding='utf8', newline='').read().replace('\r\n', '\n')
F = {f: read(os.path.join(V, f)) for f in ('index.html', 'app.js', 'app.css', 'lang.js', 'data.js')}
def swap(f, a, b):
    assert F[f].count(a) == 1, (f, F[f].count(a), a[:90]); F[f] = F[f].replace(a, b)

# Wide screens start with Arabic and English side by side. Phones keep them one above the other.
swap('app.js', 'let ver = VERS[mem.get("ver")] ? mem.get("ver") : "aren", par = mem.get("par", null)', 'let ver = VERS[mem.get("ver")] ? mem.get("ver") : ui === "ur" ? "arur" : ui === "ar" ? "ar" : "aren", par = mem.get("par", innerWidth >= 992 && ui !== "ar" ? ["ar", ui === "ur" ? "ur" : "en"] : null)')
# Changing the site language changes the reading languages with it.
swap('app.js', 'mem.set("ver", v === "en" ? "en" : v); mem.set("par", null);', 'mem.set("ver", v === "ur" ? "arur" : v === "ar" ? "ar" : "aren"); mem.set("par", innerWidth >= 992 && v !== "ar" ? ["ar", v] : null);')
# With no translation in a collection, show one Arabic column, not two. Side by side returns in the next collection.
swap('app.js', '    st.page = "read"; st.book = b; st.n = n || null; st.sel.clear(); st.lit = null;',
     '    st.page = "read"; st.book = b; st.n = n || null; st.sel.clear(); st.lit = null;\n'
     '    if (st.parOff && !par) par = st.parOff; st.parOff = null;\n'
     '    if (par && par.every(v => v === "ar" || !has(v))) { st.parOff = par; par = null; }')

# Opening a link keeps that hadith in place until the reader scrolls. A tap or click alone no longer lets go.
swap('app.js', 'const ro = new ResizeObserver(put), ev = ["wheel", "touchstart", "keydown", "pointerdown"];',
     'const ro = new ResizeObserver(put), ev = ["wheel", "touchmove", "keydown"], keys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];\n'
     '    const off = e => { if (e.type !== "keydown" || keys.includes(e.key)) mine(); };')
swap('app.js', 'ev.forEach(e => removeEventListener(e, mine, true)); };', 'ev.forEach(e => removeEventListener(e, off, true)); };')
swap('app.js', 'ev.forEach(e => addEventListener(e, mine, { capture: true, passive: true }));', 'ev.forEach(e => addEventListener(e, off, { capture: true, passive: true }));')
# A translation filled in above the screen must not push the hadith being read out of view.
swap('app.js', '      p.outerHTML = `<p class="v ${lang}" lang="${lang}"${lang === "ur" ? \' dir="rtl"\' : ""}>${sup}<span class="c">${esc(text)}</span></p>`;\n      settle();',
     '      const mark = !held && [...document.querySelectorAll("#flow .hadith")].find(x => x.getBoundingClientRect().bottom > 0), y0 = mark && mark.getBoundingClientRect().top;\n'
     '      p.outerHTML = `<p class="v ${lang}" lang="${lang}"${lang === "ur" ? \' dir="rtl"\' : ""}>${sup}<span class="c">${esc(text)}</span></p>`;\n'
     '      if (mark) { const d = mark.getBoundingClientRect().top - y0; if (Math.abs(d) > 1) scrollBy(0, d); }\n      settle();')

# Play follows what the reader chose: a selected hadith first, then the recording in this book, then this page.
swap('app.js', '    tp: () => { if (cur && cur.k.slug === SLUG && cur.book === st.book) audio.paused ? audio.play().catch(() => {}) : audio.pause(); else if (cur && !audio.paused) audio.pause(); else listen(startN()); },',
     '    tp: () => playHere(),')
swap('app.js', 'pp: () => { if (cur) audio.paused ? audio.play().catch(() => {}) : audio.pause(); else if (st.page === "read" && !loading) listen(startN()); },',
     'pp: () => playHere(),')
swap('app.js', '  const startN = () =>', '''  function playHere() {
    const sel = st.page === "read" ? order()[0] : null, here = cur && cur.k.slug === SLUG && cur.book === st.book;
    if (sel && !(here && cur.n === sel)) { if (!loading) { listen(sel, C, false, true); st.sel.clear(); paintCard(); } return; }
    if (cur && !audio.paused) return audio.pause();
    if (cur && (here || st.page !== "read")) return void audio.play().catch(() => {});
    if (st.page === "read" && !loading) listen(startN());
  }
  const startN = () =>''')

# Chapter names in both languages. Missing ones come from an AI translation file and carry a small "AI" tag.
NM = os.path.join(H, '..', 'book-notes', 'chapter-names-shown.json')
ai = json.load(open(NM, encoding='utf8')) if os.path.exists(NM) else {}
AIN = {s: {'en': ai.get('en', {}).get(s, {}), 'ar': ai.get('ar', {}).get(s, {})} for s in set(ai.get('en', {})) | set(ai.get('ar', {}))}
swap('app.js', '    d.books.forEach(b => { if (ui !== "en") b.t = (ui === "ur" && b.tu) || b.ta || b.t; b.book = b.id;',
     '    const N = AINAMES[slug] || { en: {}, ar: {} };\n'
     '    d.books.forEach(b => { const t = b.t, isAr = /[\\u0600-\\u06ff]/.test(t), en = isAr ? N.en[b.id] || "" : t, ar = b.ta || (isAr ? t : N.ar[b.id] || "");\n'
     '      Object.assign(b, { en, ar, aiEn: isAr && !!N.en[b.id], aiAr: !b.ta && !isAr && !!N.ar[b.id] }); b.t = ui === "en" ? en || ar : (ui === "ur" && b.tu) || ar || en; b.book = b.id;')
swap('app.js', '  const openCol = keep(', '  const AINAMES = ' + json.dumps(AIN, ensure_ascii=False) + ''';
  const aiTag = on => on ? '<i class="ai" title="AI translation, not yet checked">AI</i>' : "";
  const alt = b => { const main = b.t === b.en, o = main ? b.ar : b.en; return (main ? aiTag(b.aiEn) : aiTag(b.aiAr)) + (o && o !== b.t ? `<small class="alt" dir="auto"${o === b.ar ? ' lang="ar"' : ""}>${esc(o)}${aiTag(main ? b.aiAr : b.aiEn)}</small>` : ""); };
  const openCol = keep(''')
swap('app.js', '<li><a href="${readUrl(b.book)}"><span dir="auto">${esc(b.t)}</span>', '<li><a href="${readUrl(b.book)}"><span dir="auto">${esc(b.t)}${alt(b)}</span>')
swap('app.js', '''data-book="${x.book}" ${x === meta ? 'aria-current="true"' : ""}>${esc(x.t)}</button>''', '''data-book="${x.book}" ${x === meta ? 'aria-current="true"' : ""}>${esc(x.t)}${alt(x)}</button>''')
print('AI chapter names:', sum(len(v['en']) + len(v['ar']) for v in AIN.values()))

# Arabic interface: the title is already Arabic, so the Arabic line under it is not repeated.
swap('app.js', '<p class="colar" lang="ar" dir="rtl">${esc(C.ar)}</p>', '')

# One language at a time: no hidden second-language names, Musnad Ahmad's section groups in Arabic or Urdu,
# a plain section label where a chapter has no name in that language, and the Explore panel sentence in each language.
swap('app.js', '  const alt = b => {', '  const alt = b => ""; const altOld = b => {')
GROUPS = {"Musnad of the Rightly-Guided Caliphs": "مسند الخلفاء الراشدين", "Musnad of the Remaining of the Ten Promised Paradise": "مسند العشرة المبشرين بالجنة", "Musnad of the Companions After the Ten": "مسند الصحابة بعد العشرة", "Musnad of the People of the House (Ahl al-Bayt)": "مسند أهل البيت", "From the Musnad of Banu Hashim": "من مسند بني هاشم", "Musnad of the Companions Who Narrated Most": "مسند المكثرين من الصحابة", "Musnad of the Meccans": "مسند المكيين", "Musnad of the Medinans": "مسند المدنيين", "Musnad of the Levantines (Ahl al-Sham)": "مسند الشاميين", "Continuation of the Musnad of the Kufans": "تتمة مسند الكوفيين", "The Beginning of the Musnad of the Kufans": "أول مسند الكوفيين", "Musnad of the Ansar": "مسند الأنصار", "The Beginning of the Musnad of the Basrans": "أول مسند البصريين", "Musnad of the Women": "مسند النساء", "From the Musnad of the Tribes": "من مسند القبائل"}
swap('app.js', 'b.t = ui === "en" ? en || ar : (ui === "ur" && b.tu) || ar || en; b.book = b.id;',
     'b.t = ui === "en" ? en || ar : (ui === "ur" && b.tu) || ar || (ui === "ar" ? "القسم " : "حصہ ") + b.id; if (ui !== "en" && b.g) b.g = GROUPS[b.g] || b.g; b.book = b.id;')
swap('app.js', '  const AINAMES = ', '  const GROUPS = ' + json.dumps(GROUPS, ensure_ascii=False) + ';\n  const AINAMES = ')
swap('app.js', '<bdi>${esc(title(st.book))}</bdi> is part of ${esc(NAME)} and has ${meta.count} hadith.',
     '${ui === "ar" ? `<bdi>${esc(title(st.book))}</bdi> من ${esc(NAME)}، وفيه ${meta.count} حديثًا.` : ui === "ur" ? `<bdi>${esc(title(st.book))}</bdi> ${esc(NAME)} کا حصہ ہے اور اس میں ${meta.count} احادیث ہیں۔` : `<bdi>${esc(title(st.book))}</bdi> is part of ${esc(NAME)} and has ${meta.count} hadith.`}')
swap('lang.js', '    "Languages": [', '''    "Selected hadith": ["الحديث المحدد", "منتخب حدیث"], "Audio player": ["مشغل الصوت", "آڈیو پلیئر"], "Choose a book and hadith": ["اختر كتابًا وحديثًا", "کتاب اور حدیث منتخب کریں"],
    "Back to books": ["العودة إلى الكتب", "کتابوں پر واپس"], "Search every collection": ["ابحث في كل المجموعات", "تمام مجموعوں میں تلاش کریں"],
    "Find hadith containing": ["ابحث عن حديث يحتوي على", "ایسی حدیث تلاش کریں جس میں ہو"], "Find hadith containing…": ["ابحث عن حديث يحتوي على…", "ایسی حدیث تلاش کریں جس میں ہو…"],
    "Languages": [''')

# English-only section headings inside a book are not shown when the site is in Arabic or Urdu.
swap('app.js', '${h.h ? `<h2 class="sub head" dir="auto">${esc(h.h)}</h2>` : ""}', '${h.h && (ui === "en" || /[\u0600-\u06ff]/.test(h.h)) ? `<h2 class="sub head" dir="auto">${esc(h.h)}</h2>` : ""}')
swap('lang.js', '    "Languages": [', '''    "English: Hadith.to Translation. Some hadith are not translated yet.": ["الإنجليزية: ترجمة Hadith.to. بعض الأحاديث لم تُترجم بعد.", "انگریزی: Hadith.to ترجمہ۔ کچھ احادیث کا ترجمہ ابھی نہیں ہوا۔"],
    "English: published translation.": ["الإنجليزية: ترجمة منشورة.", "انگریزی: شائع شدہ ترجمہ۔"],
    "Languages": [''')

# Chapter names taken from a published source (Riyad as-Salihin's English book names, from sunnah.com).
SP = os.path.join(H, '..', 'book-notes', 'source-names.json')
SRC = json.load(open(SP, encoding='utf8')) if os.path.exists(SP) else {}
swap('app.js', 'en = isAr ? N.en[b.id] || "" : t,', 'en = isAr ? N.en[b.id] || "" : (SRCNAMES[slug] || {})[b.id] || t,')
swap('app.js', '  const GROUPS = ', '  const SRCNAMES = ' + json.dumps(SRC, ensure_ascii=False) + ';\n  const GROUPS = ')
# Turning on side by side pairs Arabic with the site's language: Urdu for Urdu, otherwise English.
swap('app.js', 'setPar(par ? null : ["ar", C.langs.includes("en") ? "en" : "ur"]);', 'setPar(par ? null : ["ar", ui === "ur" && C.langs.includes("ur") ? "ur" : C.langs.includes("en") ? "en" : "ur"]);')

# A short note about each collection, written for hadith.to from Qaf's page, shown on the collection page with its source.
import json
NP = os.path.join(H, '..', 'book-notes', 'notes.json')
TR = json.load(open(os.path.join(H, '..', 'book-notes', 'notes-ur-ar.json'), encoding='utf8')) if os.path.exists(os.path.join(H, '..', 'book-notes', 'notes-ur-ar.json')) else {}
notes = {k: {'en': v['en'], 'ur': TR.get(k, {}).get('ur', ''), 'ar': TR.get(k, {}).get('ar', ''), 'url': v['qaf_url']} for k, v in (json.load(open(NP, encoding='utf8')) if os.path.exists(NP) else {}).items()
         if v.get('status') == 'found' and v.get('en') and str(v.get('qaf_url', '')).startswith('https://qaf.ai/books/')}
swap('app.js', '  function colPage() {', '  const NOTES = ' + json.dumps(notes, ensure_ascii=False) + ''';
  const aboutCol = () => { const x = NOTES[SLUG], t = x && x[ui]; return t ? `<section class="colnote" lang="${ui}" dir="${ui === "en" ? "ltr" : "rtl"}"><p>${esc(t)}</p></section>` : ""; };
  function colPage() {''')
swap('app.js', '"."}</p>${rows}', '"."}</p>${aboutCol()}${rows}')
print('collection notes:', len(notes))

# Home: the books come first, each name in both languages.
js = F['app.js']; a = js.index('    main.innerHTML = `<div class="page"><section class="hero">'); b = js.index('    scrollTo(0, 0);', a)
F['app.js'] = js[:a] + '''    main.innerHTML = `<div class="page front"><img class="mark" src="/hadith-calligraphy.svg" alt=""><i class="orn"></i>
      <h1 class="sr">hadith.to</h1><div class="shelves">${(() => { const S = [["The Six Books", "الكتب الستة", "صحاح ستہ", ["bukhari","muslim","abudawud","tirmidhi","nasai","ibnmajah"]], ["Other Major Collections", "مصنفات كبرى أخرى", "دیگر بڑے مجموعے", ["malik","darimi","musnad-ahmad","ibn-khuzaymah","al-muntaqa-ibn-al-jarud"]], ["Hadith of Rulings", "أحاديث الأحكام", "احادیثِ احکام", ["umdat-al-ahkam","bulugh-al-maram","al-ilmam"]], ["Selections and Character", "مختارات وآداب وشمائل", "انتخاب، آداب اور شمائل", ["riyad","mishkat","al-lulu-wal-marjan","al-adab-al-mufrad","shamail"]], ["Forty Hadith", "الأربعينات", "اربعین", ["nawawi40","qudsi40","shahwaliullah40"]]], used = new Set(S.flatMap(x => x[3])), rest = cols.filter(c => !used.has(c.slug)); return [...S.map(([en, ar, ur, sl]) => [ui === "ar" ? ar : ui === "ur" ? ur : en, sl.map(x => cols.find(c => c.slug === x)).filter(Boolean)]), [ui === "ar" ? "أخرى" : ui === "ur" ? "دیگر" : "More", rest]].filter(([, g]) => g.length).map(([h, g]) => `<section class="shelf"><h2>${esc(h)}</h2><ol class="index">${g.map(c => `<li><a href="#/c/${c.slug}"><span dir="auto" class="nm">${esc(c.en)}</span><small>${num(c.count)}</small></a></li>`).join("")}</ol></section>`).join(""); })()}</div>
      <i class="orn"></i><p class="go"><a href="${readUrl(l.b, l.n, l.c)}">${recent.length ? "Continue Reading" : "Start Reading"}</a><button data-do="home-listen">Listen</button><a href="#/today">Hadith of the Day</a></p>
      ${rec.length ? `<ul class="lately">${rec.map(r => `<li><a href="${readUrl(r.b, r.n, r.c)}"><span dir="auto">${esc(r.t || "")}</span><small dir="auto">${esc(shortName(bySlug[r.c]))} ${esc(r.n || "")}</small></a></li>`).join("")}</ul>` : ""}</div>`;
''' + js[b:]
# Every reading choice is listed in every book; ones a book lacks are shown but greyed.
swap('app.js', '.filter(([k]) => has(k) && (!par || langs(k).length < 2)).map(([k, v]) => `<button class="mi" role="menuitemradio" aria-checked="${k === now}" data-ver="${k}" data-col="${c}">${v[1]}</button>`)', '.filter(([k]) => !par || langs(k).length < 2).map(([k, v]) => `<button class="mi" role="menuitemradio" aria-checked="${k === now}" data-ver="${k}" data-col="${c}"${has(k) ? "" : " disabled"}>${v[1]}${has(k) ? "" : "<small>Not yet in this book</small>"}</button>`)')
F['lang.js'] = F['lang.js'].replace('"Arabic and Urdu": [', '"Not yet in this book": ["غير متوفر في هذا الكتاب بعد", "اس کتاب میں ابھی دستیاب نہیں"], "Arabic and Urdu": [', 1)
swap('app.js', 'ur: ["UR", "Urdu, اردو"]', 'ur: ["UR", "Urdu"]')
# Sahih Muslim starts at the Book of Faith; Imam Muslim's Introduction is kept, at the end of the list.
swap('app.js', '    return { ...c, base: d.base, ub: d.ub, books: d.books, at,', "    if (slug === 'muslim' && d.books[0] && +d.books[0].id === 0) d.books.push(d.books.shift());\n    return { ...c, base: d.base, ub: d.ub, books: d.books, at,")
# Counts in Arabic use Arabic digits, in Urdu the Urdu digits.
swap('app.js', 'const num = x => x.toLocaleString("en-US");', 'const num = x => x.toLocaleString(ui === "ar" ? "ar-EG" : ui === "ur" ? "ur-PK-u-nu-arabext" : "en-US");')
# A collection's book counts use the site's own digits too.
swap('app.js', '<small>${b.count}</small></a></li>`', '<small>${num(b.count)}</small></a></li>`')
swap('app.js', 'class="count">${C.count.toLocaleString()} hadith.', 'class="count">${num(C.count)} hadith.')
# Number patterns in the label rules also match Arabic and Urdu digits.
F['lang.js'] = F['lang.js'].replace(r'[\d,]', r'[\d,٠-٩۰-۹٬]').replace(r'(\d+)', r'([\d٠-٩۰-۹]+)')
# Each book's own short summary, loaded with its collection from /notes/<slug>.json (if there is one).
swap('app.js', '    return { ...c, base: d.base, ub: d.ub, books: d.books, at,', '    const about = await fetch(`/notes/${slug}.json`).then(r => r.ok ? r.json() : {}).catch(() => ({}));\n    return { ...c, about, base: d.base, ub: d.ub, books: d.books, at,')
swap('app.js', '<span>About this book</span></summary>${', '<span>About this book</span></summary>${(C.about?.[st.book]?.[ui] || C.about?.[st.book]?.en) ? `<p class="bk-about" dir="auto">${esc(C.about[st.book][ui] || C.about[st.book].en)}</p>` : ""}${')
swap('app.js', '<h3>About</h3><details class="box">', '<h3>About</h3><details class="box" open>')
exec(read(os.path.join(H, 'refine.py')))
exec(read(os.path.join(H, 'speed.py')))
exec(read(os.path.join(H, 'header.py')))
exec(read(os.path.join(H, 'links.py')))
exec(read(os.path.join(H, 'routes.py')))
exec(read(os.path.join(H, 'banner.py')))
exec(read(os.path.join(H, 'logo.py')))
exec(read(os.path.join(H, 'home.py')))
F['app.css'] = F['app.css'].rstrip('\n') + '\n\n' + read(os.path.join(H, 'sacred.css')) + '\n' + read(os.path.join(H, 'buttons.css')) + '\n' + read(os.path.join(H, 'rtl.css')) + chr(10) + read(os.path.join(H, 'refine.css')) + chr(10) + read(os.path.join(H, 'header.css')) + chr(10) + read(os.path.join(H, 'colors.css'))
# Our own icon set replaces the old one, name for name.
js = F['app.js']; i = js.index('  const I = {'); j = js.index('\n  };\n', i) + len('\n  };\n')
F['app.js'] = js[:i] + read(os.path.join(H, 'icons.js')) + js[j:]
# Runs last: the address of each file is made from its content, so it changes only when the file does.
import hashlib
tag = lambda f: hashlib.sha256(F[f].encode('utf8')).hexdigest()[:10]
for f in ('app.css', 'lang.js', 'app.js'): swap('index.html', f + '?v=61', f + '?k=' + tag(f))
swap('index.html', 'src="/data.js"', 'src="/data.js?k=' + tag('data.js') + '"')      # routes.py makes file paths start with /
for f, t in F.items(): open(os.path.join(O, f), 'w', encoding='utf8', newline='\n').write(t)
print('built', ', '.join(F))
