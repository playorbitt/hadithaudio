// hadith.to reader. Collection > book > hadith. Data is made by scripts/build-app-data.mjs.
// Stored Arabic is shown token by token and never edited; only the spaces between tokens are set here.
// data.js: the site's own matchArabicTokens / normalizeArabicWord and the book names, copied unchanged.
(() => {
  const $ = id => document.getElementById(id), root = document.documentElement, main = $("main");
  const CDN = "https://cdn.hadith.to";
  // The open collection. use(slug) sets all of these together.
  let C = null, SLUG = "", NAME = "", SHORT = "", cols = [], bySlug = {};
  // Interface language. Labels come from lang.js; collection and book names come only from the data.
  let ui = "en"; try { ui = JSON.parse(localStorage.getItem("app:ui")) || "en"; } catch {}
  if (!["en", "ar", "ur"].includes(ui)) ui = "en";
  root.lang = ui; root.dir = ui === "en" ? "ltr" : "rtl"; root.dataset.ui = ui;
  const site = (n, c = SLUG) => c === "shamail" ? "https://hadith.to/shamail/" : `https://hadith.to/${c}/${n}`;
  const ED = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions";
  const VERS = { aren: ["AR + EN", "Arabic and English"], ar: ["AR", "Arabic"], en: ["EN", "English"], arur: ["AR + UR", "Arabic and Urdu"], ur: ["UR", "Urdu, اردو"] };
  // Arabic fonts: [family, size adjustment]. Only the chosen one is downloaded.
  const ARF = { scheherazade: ["Scheherazade New", 1, "Scheherazade"], amiri: ["Amiri", .95, "Amiri"], naskh: ["Noto Naskh Arabic", .85, "Noto Naskh"], lateef: ["Lateef", 1.25, "Lateef"],
    harmattan: ["Harmattan", 1.05, "Harmattan"], ruqaa: ["Aref Ruqaa", .95, "Aref Ruqaa"], markazi: ["Markazi Text", 1.1, "Markazi"], sans: ["Noto Sans Arabic", .82, "Noto Sans"] };
  function arFont(k) {
    const [f, z] = ARF[k] || ARF.scheherazade;
    if (f !== "Scheherazade New" && !$("arf-" + k)) { const l = document.createElement("link"); l.id = "arf-" + k; l.rel = "stylesheet"; l.href = `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, "+")}&display=swap`; document.head.append(l); }
    root.style.setProperty("--ar", `"${f}","Scheherazade New",serif`); root.style.setProperty("--ar-scale", z);
  }
  const COLORS = { yellow: "#fffe00", green: "#5dff79", blue: "#00d6ff", orange: "#ffc66f", pink: "#ff95ef" };
  // [English, Arabic, Urdu]. The Urdu menu searches with the Arabic word, because the search index is Arabic and English.
  const TOPICS = [["Anger", "الغضب", "غصہ"], ["Patience", "الصبر", "صبر"], ["Mercy", "الرحمة", "رحمت"], ["Forgiveness", "المغفرة", "مغفرت"], ["Parents", "الوالدين", "والدین"], ["Neighbor", "الجار", "پڑوسی"], ["Marriage", "النكاح", "نکاح"], ["Charity", "الصدقة", "صدقہ"], ["Prayer", "الصلاة", "نماز"], ["Knowledge", "العلم", "علم"], ["Illness", "المرض", "بیماری"], ["Paradise", "الجنة", "جنت"]];
  const s = (d, f) => `<svg viewBox="0 0 24 24" aria-hidden="true"${f ? ' class="f"' : ""}>${d}</svg>`;
  const I = {
    home: s('<path d="M4 10.5L12 4l8 6.5V20h-5v-6H9v6H4z"/>'), book: s('<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>'),
    sun: s('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5"/>'),
    search: s('<circle cx="11" cy="11" r="6.500"/><path d="M20 20l-4.200-4.200"/>'), head: s('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.500"/><rect x="17" y="14" width="4" height="6" rx="1.500"/>'),
    comp: s('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M14 5v14M17 9h1M17 12h1"/>'), more: s('<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>', 1),
    user: s('<circle cx="12" cy="8" r="3.500"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>'), x: s('<path d="M6 6l12 12M18 6L6 18"/>'), left: s('<path d="M15 5l-7 7 7 7"/>'), right: s('<path d="M9 5l7 7-7 7"/>'),
    par: s('<rect x="3" y="5" width="7.500" height="14" rx="1"/><rect x="13.500" y="5" width="7.500" height="14" rx="1"/>'), full: s('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'),
    aa: s('<text x="0" y="18" font-size="15" font-weight="700" font-family="Inter,sans-serif">Aa</text>', 1), keys: s('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>'),
    play: s('<path d="M7 4v16l13-8z"/>', 1), pause: s('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', 1), note: s('<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>'),
    cmp: s('<rect x="4" y="4" width="11" height="13" rx="2"/><path d="M19 8v10a2 2 0 0 1-2 2H9"/>'), copy: s('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>'),
    share: s('<path d="M12 15V3M8 7l4-4 4 4M6 11H4v10h16V11h-2"/>'), info: s('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'), follow: s('<path d="M9 6h11M9 10h11M9 14h11M9 18h11"/><path d="M4 5v6" stroke-width="3"/>'), followOff: s('<path d="M9 6h11M9 10h11M9 14h11M9 18h11M4 5v6M3 3l18 18"/>'),
    vol: s('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'),
    dots: s('<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3" stroke-linecap="round"/>'),
    voice: s('<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 6c1.200 1.200 1.200 3 0 4M19 4c2.500 2.500 2.500 6 0 8"/>'),
    back10: s('<path d="M12 5.200a7.600 7.600 0 1 1-7.300 5.500M12.300 2.200l-3 3 3 3"/><text x="12.200" y="15.600" text-anchor="middle">10</text>'),
    fwd10: s('<path d="M12 5.200a7.600 7.600 0 1 0 7.300 5.500M11.700 2.200l3 3-3 3"/><text x="11.800" y="15.600" text-anchor="middle">10</text>'),
    globe: s('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 2.600 4 5.600 4 9s-1 6.400-4 9c-3-2.600-4-5.600-4-9s1-6.400 4-9z"/>'),
    cards: s('<rect x="4" y="4" width="16" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="16" height="6.500" rx="1.500"/>'), lines: s('<path d="M5 6h14M5 10h14M5 14h14M5 18h9"/>'), mark: s('<path d="M6 3h12v18l-6-4-6 4z"/>'),
  };
  const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem("app:" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("app:" + k, JSON.stringify(v)); } catch {} } };
  const json = async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status + " " + u); return r.json(); };
  const keep = fn => { const m = new Map(); return k => { if (!m.has(k)) m.set(k, fn(k).catch(e => { m.delete(k); throw e; })); return m.get(k); }; };
  const ic = (icon, label, attr = "", cls = "") => `<button class="ic ${cls}" aria-label="${label}" data-tip="${label}" ${attr}>${icon}</button>`;
  const closeB = attr => `<button class="ic plain" aria-label="Close" ${attr}>${I.x}</button>`;
  let toastT; const toast = t => { $("toast").textContent = t; $("toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $("toast").hidden = true, 2400); };

  // ---------- data ----------
  let books = [];
  const unpack = t => t.split(",").flatMap(x => { const m = x.match(/^(\d+)-(\d+)$/); return m ? Array.from({ length: m[2] - m[1] + 1 }, (_, i) => String(+m[1] + i)) : [x]; });
  const openCol = keep(async slug => {
    const c = bySlug[slug]; if (!c) throw Error("no collection " + slug);
    const d = await json(`/d/${slug}/index.json`), at = new Map();
    d.books.forEach(b => { if (ui !== "en") b.t = (ui === "ur" && b.tu) || b.ta || b.t; b.book = b.id; b.ns = unpack(b.ns); b.count = b.ns.length; b.ns.forEach(n => at.set(n, b)); });
    return { ...c, base: d.base, ub: d.ub, books: d.books, at, short: shortName(c) };
  });
  const shortName = c => c.en.replace(/^(Sahih (al-)?|Sunan (an-|al-)?|Jami at-|Muwatta (?=Malik))/, "").replace(/ al-Muhammadiyah$| bi-Ahadith al-Ahkam$| al-Masabih$/, "");
  async function use(slug, id) {
    const k = await openCol(slug);
    if (id !== st.view) return false;
    C = k; SLUG = k.slug; NAME = k.en; SHORT = k.short; books = k.books;
    return true;
  }
  const titleIn = (k, b) => k.books.find(x => x.book === b)?.t || `Book ${b}`;
  const title = b => titleIn(C, b);
  const bookOf = (n, k = C) => k.at.get(String(n));
  const getBook = keep(async key => { const [slug, b] = key.split(":"); return (await json(`/d/${slug}/b${b}.json`)).map(h => ({ ...h, tokens: h.t.split("\n").map(text => ({ text })) })); });
  const loadBook = (b, k = C) => getBook(`${k.slug}:${b}`);
  const getTimes = keep(key => { const [slug, b] = key.split(":"); return json(`/d/${slug}/a${b}.json`); });
  const getUrdu = keep(key => { const [slug, b] = key.split(":"); return json(`/d/${slug}/u${b}.json`); });
  const urduRows = (k, b) => k.books.find(x => x.book === b)?.u ? getUrdu(`${k.slug}:${b}`) : Promise.resolve({});
  const edition = keep(p => json(`${ED}/${p}.json`));
  // Numbers with a letter (402b) are never matched to the plain number's translation.
  const pick = (d, n) => /^\d+$/.test(n) && d?.hadiths?.find(h => Number(h.hadithnumber) === Number(n))?.text || "";
  const L = { en: "eng", ur: "urd" };
  const hadith = async (n, k = C) => { const b = bookOf(n, k); return b && (await loadBook(b.book, k)).find(h => h.n === String(n)); };
  async function translate(lang, n, k = C) {
    const h = await hadith(n, k); if (!h) return "";
    if (h[lang]) return h[lang];
    if (k.api && /^\d+$/.test(n)) {
      const t = pick(await edition(`${L[lang]}-${k.slug}/sections/${bookOf(n, k).book}`).catch(() => null), String(n)) || pick(await edition(`${L[lang]}-${k.slug}/${n}`).catch(() => null), String(n));
      if (t) return t;
    }
    return lang === "en" ? h.x || "" : "";
  }

  // ---------- state ----------
  const st = { page: "home", book: null, n: null, list: [], view: 0, sel: new Set(), lit: null, tab: "explore" };
  let ver = VERS[mem.get("ver")] ? mem.get("ver") : "aren", par = mem.get("par", null), recent = mem.get("recent", []).map(x => ({ c: "bukhari", ...x })), hl = owned(mem.get("hl", {})), notes = owned(mem.get("notes", {}));
  function owned(o) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k.includes(":") ? k : "bukhari:" + k, v])); }   // saved before there were other collections
  const K = n => `${SLUG}:${n}`, split = k => k.split(":"), refName = k => { const [c, n] = split(k); return bySlug[c] ? `${shortName(bySlug[c])} ${n}` : n; };
  const small = () => matchMedia("(max-width:991px)").matches, phone = () => matchMedia("(max-width:639px)").matches;
  const last = () => recent.find(x => bySlug[x.c]) || { c: "bukhari", b: 1, n: null };
  const readUrl = (b, n, c = SLUG) => `#/read/${c}/${b}${n ? "/" + n : ""}`, atUrl = (c, n) => `#/at/${c}/${n}`;
  const has = v => !C || langs(v).every(l => C.langs.includes(l));
  const shown = v => has(v) ? v : ui !== "en" ? "ar" : C.langs.includes("en") && v !== "ar" && v !== "arur" ? "aren" : C.langs.includes("ur") && v === "aren" ? "arur" : "ar";   // a language this collection has
  const langs = v => v === "aren" ? ["ar", "en"] : v === "arur" ? ["ar", "ur"] : [v];
  let mode = mem.get("mode", "book"), saved = mem.get("saved", []);
  const byHadith = () => mode === "hadith" && !par;      // parallel view always reads like a book
  let arKey = mem.get("arf", "scheherazade"); arFont(arKey);
  const opts = { size: mem.get("size", "m"), font: mem.get("font", "serif"), theme: mem.get("theme", "auto"), side: mem.get("side", innerWidth < 1200 ? "rail" : "full") };
  const night = matchMedia("(prefers-color-scheme:dark)"), paintOpt = k => root.dataset[k] = k === "theme" && opts[k] === "auto" ? (night.matches ? "dark" : "light") : opts[k];
  const setOpt = (k, v) => { opts[k] = v; paintOpt(k); mem.set(k, v); };
  Object.keys(opts).forEach(paintOpt); night.addEventListener("change", () => paintOpt("theme"));
  const themes = () => `<div class="themes" role="group" aria-label="Theme">${[["auto", "Auto"], ["light", "Light"], ["sepia", "Sepia"], ["dark", "Dark"]].map(([v, t]) => `<button data-opt="theme" value="${v}" aria-pressed="${opts.theme === v}"><i class="sw ${v}"></i><span>${t}</span></button>`).join("")}</div>`;
  root.classList.toggle("nonum", !mem.get("nums", true));

  // ---------- frame ----------
  function frame() {
    const cur = ["read", "compare", "col"].includes(st.page) ? "read" : st.page;
    const V = VERS[shown(ver)];
    const L0 = last(), at = st.page === "read" ? title(st.book) : st.page === "search" ? st.q || "" : "";
    const item = (id, href, icon, long, short) => `<a class="item" href="${href}" ${cur === id ? 'aria-current="page"' : ""}>${icon}<span class="long">${long}</span><span class="short">${short}</span></a>`;
    const rail = root.dataset.side === "rail";
    $("side").innerHTML = `<div class="head"><a class="brand" href="#/"><img src="/favicon-stacked.svg" alt=""><span>hadith.to</span></a><button class="ic plain" data-do="side" aria-label="${rail ? "Expand" : "Collapse"} menu">${rail ? I.right : I.left}</button></div>
      <div class="group">${item("home", "#/", I.home, "Home", "Home")}${item("read", readUrl(L0.b, L0.n, L0.c), I.book, "Hadith", "Hadith")}${item("today", "#/today", I.sun, "Hadith of the Day", "Today")}</div>
      ${recent.length ? `<div class="group recent"><h2>Recents</h2>${recent.filter(r => bySlug[r.c]).slice(0, 4).map(r => `<a class="item" href="${readUrl(r.b, r.n, r.c)}"><span dir="auto">${esc(r.t || (r.c === "bukhari" && BOOK_NAMES[r.b]) || "Book " + r.b)} ${esc(r.n || "")}</span><small>${esc(shortName(bySlug[r.c]))}</small></a>`).join("")}</div>` : ""}
      <hr><div class="group">${item("search", "#/search", I.search, "Search", "Search")}</div>`;
    $("top").innerHTML = `<a class="brand" href="#/"><img src="/favicon-stacked.svg" alt=""><span>hadith.to</span></a>
      <button class="seek ${at ? "" : "empty"}" data-do="find">${I.search}<span id="seekT" dir="auto">${esc(at || "Search books, words, numbers…")}</span></button>
      <button class="ic desk" data-do="picker" aria-label="Books" data-tip="Books">${I.book}</button>
      <div class="right">${st.page === "read" ? `<span class="desk hide-par" ${par ? "hidden" : ""}><button class="pill" data-do="ver" data-col="0" aria-label="Translation: ${V[1]}">${V[0]}</button></span>
        ${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`, "desk")}${ic(I.head, "Audio", 'data-do="audio"', "desk" + ($("player").hidden ? "" : " on"))}${ic(I.comp, "Companion", 'data-do="comp"', "desk hide-full" + (root.classList.contains("comp") ? " on" : ""))}
        ${root.classList.contains("full") ? ic(I.x, "Exit full screen", 'data-do="full"', "desk") : ic(I.more, "More", 'data-do="more"', "desk")}` : ""}
        <button class="ic plain mob" data-do="find" aria-label="Search">${I.search}</button>
        ${ic(I.globe, "Language", 'data-do="lang" aria-haspopup="true"', "plain hide-full")}<button class="ic acct hide-full" data-do="acct" aria-label="Display">${I.user}</button></div>`;
    $("toolbar").innerHTML = st.page === "read" ? `<button class="pill place" data-do="picker"><span dir="auto">${esc(at)}</span><small>▼</small></button>
      <button class="pill" data-do="ver" data-col="0" ${par ? "hidden" : ""} aria-label="Translation: ${V[1]}">${V[0]}</button>${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`)}<button class="ic t-sm" id="spk" data-do="spk" aria-controls="player">${I.vol}</button>${ic(I.head, "Audio", 'data-do="audio"', "t-md" + ($("player").hidden ? "" : " on"))}${ic(I.comp, "Companion", 'data-do="comp"', "t-md")}${ic(I.aa, "Settings and more", 'data-do="more"')}` : "";
    paintPlay();
    $("tabs").innerHTML = [["home", "#/", I.home, "Home"], ["read", readUrl(L0.b, L0.n, L0.c), I.book, "Hadith"], ["today", "#/today", I.sun, "Today"], ["search", "#/search", I.search, "Search"]]
      .map(([id, h, i, t]) => `<a href="${h}" ${cur === id ? 'aria-current="page"' : ""}>${i}${t}</a>`).join("");
    document.body.dataset.page = st.page;
    foot();
    layout();
  }
  function foot() {
    const li = (h, t, x = "") => `<li><a href="${h}" ${x}>${t}</a></li>`, name = c => li(`#/c/${c.slug}`, esc(c.en), 'dir="auto"');
    $("foot").innerHTML = `<div class="in"><div class="about"><a class="brand" href="#/"><img src="/favicon-stacked.svg" alt=""><span>hadith.to</span></a><p>Read, search and listen to hadith, word by word.</p>
        <div class="tools"><button class="pill" data-do="lang" aria-haspopup="true">${I.globe}<span lang="${ui}">${{ en: "English", ar: "العربية", ur: "اردو" }[ui]}</span></button><button class="pill" data-do="acct" aria-haspopup="true">${I.sun}<span>Theme</span></button></div></div>
      <nav aria-label="Explore"><h2>Explore</h2><ul>${li("#/", "Home")}${li("#/today", "Hadith of the Day")}${li("#/search", "Search")}${li("#/library", "Your library")}</ul></nav>
      <nav aria-label="Collections"><h2>Collections</h2><ul>${cols.slice(0, 6).map(name).join("")}${li("#/collections", "All Collections")}</ul></nav>
      <nav aria-label="More"><h2>More</h2><ul>${li("#/about", "About")}${li("#/languages", "Languages")}${li("#/help", "Help")}${li("https://api.hadith.to", "API")}</ul></nav></div>
      <div class="end"><span>© ${new Date().getFullYear()} hadith.to</span><span>Some recordings are still being checked.</span></div>`;
  }
  // The panel only takes space beside the reader.
  function layout() {
    const want = st.page === "read" && !par && !root.classList.contains("full") && (small() ? st.sheet : mem.get("comp", true));
    root.classList.toggle("comp", !!want && !small());
    $("panel").hidden = !want;
    document.querySelectorAll('[data-do="comp"]').forEach(b => b.classList.toggle("on", !!want));
  }
  function remember(b, n) {
    recent = [{ c: SLUG, b, n, t: title(b) }, ...recent.filter(r => r.b !== b || r.c !== SLUG)].slice(0, 6);
    mem.set("recent", recent);
  }

  // ---------- reader ----------
  // A narrow no-break space keeps a lone mark with its word. Letters and marks are untouched.
  const words = ts => ts.map((t, i) => `<span class="w" data-i="${i}">${esc(t.text)}</span>${i === ts.length - 1 ? "" : /^[،:؛.؟!]+$/.test(ts[i + 1].text.trim()) ? " " : " "}`).join("");
  // Follow Along moves phrase by phrase: a phrase ends at a written mark (after 4 words) or at 12 words.
  function phrased(ts) {
    let html = "", n = 0;
    ts.forEach((t, i) => {
      const next = ts[i + 1], lone = next && /^[،:؛.؟!]+$/.test(next.text.trim()), gap = next ? (lone ? "\u202F" : " ") : "";
      if (!n) html += '<span class="ph">';
      n++;
      const stays = next && !/\p{L}/u.test(next.text);          // a lone mark stays with its phrase
      const ends = !next || (!stays && ts.length - i > 3 && (n >= 12 || (n >= 4 && /[،,.؟?:؛۔!»"]\s*$/.test(t.text))));
      html += `<span class="w" data-i="${i}">${esc(t.text)}</span>` + (ends ? `</span>${gap}` : gap);   // every gap is written exactly once
      if (ends) n = 0;
    });
    return html;
  }
  // Urdu page text and recorded text can differ a little. Time the page's own words; change none of them.
  const urKey = t => t.replace(/[ہۂۃھ]/g, "ه").replace(/[ےۓ]/g, "ي").replace(/ٹ/g, "ت").replace(/ڈ/g, "د").replace(/ڑ/g, "ر").replace(/ں/g, "ن").replace(/ک/g, "ك").replace(/ی/g, "ي");
  function timeUrdu(text, rec) {
    const page = text.split(/\s+/).filter(Boolean).map(text => ({ text })), timed = rec.filter(t => Number.isFinite(t.start)); let hit = 0;
    matchArabicTokens(page.map(t => ({ text: urKey(t.text) })), timed.map(t => ({ text: urKey(t.text) })), (i, j) => { page[i].start = timed[j].start; hit++; });
    return timed.length && hit >= timed.length * .6 ? page : null;
  }
  const plain = ts => ts.map((t, i) => t.text + (i === ts.length - 1 ? "" : /^[،:؛.؟!]+$/.test(ts[i + 1].text.trim()) ? "\u202F" : " ")).join("");
  function verse(h, lang, text, numbered) {
    const sup = numbered ? `<sup>${esc(h.n)}</sup>` : "";
    if (lang === "ar") return `<p class="v ar" lang="ar" dir="rtl">${sup}<span class="c">${esc(plain(h.tokens))}</span></p>`;
    if (!text && !C.api && !numbered) return "";      // Arabic + English: an untranslated hadith is simply Arabic
    const dir = lang === "ur" ? ' dir="rtl"' : "";
    return text ? `<p class="v ${lang}" lang="${lang}"${dir}>${sup}<span class="c">${esc(text)}</span></p>` : `<p class="v none" data-need="${lang}">${sup}Loading translation…</p>`;
  }
  function hbar(n) {
    const on = saved.includes(K(n)), b = (act, icon, name, x = "") => `<button class="ic plain" data-h="${act}" aria-label="${name}" title="${name}" ${x}>${icon}</button>`;
    return `<div class="hbar"><a class="ref" href="#/hadith/${SLUG}/${esc(n)}" dir="auto">${esc(SHORT)} ${esc(n)}</a>${b("play", I.play, "Play")}${b("save", I.mark, on ? "Remove from saved" : "Save", `aria-pressed="${on}"`)}<i></i>${b("hl", '<i class="dot"></i>', "Highlight", 'aria-haspopup="true"')}${b("note", I.note, "Note")}${b("copy", I.copy, "Copy")}${b("more", I.dots, "More", 'aria-haspopup="true"')}</div>`;
  }
  const H = {
    play(n) { if (cur && cur.n === n && cur.k.slug === SLUG) DO.pp(); else if (!loading) listen(n, C, false, true); },
    save(n, e) {
      const k = K(n), on = !saved.includes(k); saved = on ? [k, ...saved] : saved.filter(x => x !== k); mem.set("saved", saved);
      e.setAttribute("aria-pressed", on); e.ariaLabel = e.title = on ? "Remove from saved" : "Save"; toast(on ? "Saved" : "Removed from saved");
    },
    hl: (n, e) => DO.hl(e), more: (n, e) => DO["card-more"](e), copy() { copySel(); st.sel.clear(); }, note() { DO.note(); st.sel.clear(); },
  };
  async function read(b, n, id) {
    if (cur && !seen().includes(cur.lang)) stop();
    const meta = books.find(x => x.book === b);
    if (!meta) { location.replace(`#/c/${SLUG}`); return; }
    st.page = "read"; st.book = b; st.n = n || null; st.sel.clear(); st.lit = null;
    if (!n || n !== recent[0]?.n || b !== recent[0]?.b || SLUG !== recent[0]?.c) remember(b, n || null);
    frame(); paintCard(); panel();
    const i = books.indexOf(meta), P = books[i - 1], N = books[i + 1];
    const cols = par ? par.map(v => has(v) ? v : "ar") : [shown(ver)], ci = [0, 1];
    if (par && cols[0] === "ar" && cols[1] !== "ar") { cols.reverse(); ci.reverse(); }      // Arabic is always on the right
    const head = par ? `<div class="par-head">${cols.map((v, c) => `<div><button class="pill" data-do="ver" data-col="${ci[c]}">${VERS[v][0]} ▾</button>${ic(I.x, "Close column", `data-do="unpar" data-col="${ci[c]}"`)}</div>`).join("")}</div>` : "";
    main.innerHTML = `<article class="reader${par ? " par" : ""}${byHadith() ? " by" : ""}">${head}<h1 dir="auto">${esc(title(b))}</h1><p class="sub">${esc(NAME)}${meta.g ? `, ${esc(meta.g)}` : ""}</p><div id="flow"><p class="state">Loading…</p></div></article>
      <div class="navs"><button id="tp" data-do="tp"></button>${P ? `<a class="nav prev" href="${readUrl(P.book)}" aria-label="Previous book: ${esc(title(P.book))}">${I.left}</a>` : ""}${N ? `<a class="nav next" href="${readUrl(N.book)}" aria-label="Next book: ${esc(title(N.book))}">${I.right}</a>` : ""}</div>`;
    paintPlay();
    document.title = `${title(b)} | ${NAME} | hadith.to`;
    scrollTo(0, 0);
    const need = [...new Set(cols.flatMap(langs))].filter(x => x !== "ar");
    let list, maps;
    try {
      [list, maps] = await Promise.all([loadBook(b), Promise.all(need.map(async l => {
        if (!C.api) return [l, new Map()];
        const d = await Promise.race([edition(`${L[l]}-${C.slug}/sections/${b}`).catch(() => null), new Promise(r => setTimeout(r, 5000))]);
        return [l, new Map((d?.hadiths || []).map(h => [Number(h.hadithnumber), h.text]))];
      })).then(Object.fromEntries)]);
    } catch { if (id === st.view) $("flow").innerHTML = `<p class="state">This book didn't load. Check your connection, then <button data-do="retry">try again</button>.</p>`; return; }
    if (id !== st.view) return;
    st.list = list;
    // Have the reading fonts first: a late font would change every height above the chosen hadith.
    const faces = [['700 39px "Source Serif 4"', "A"], ['20px "Source Serif 4"', "A"]];
    if (cols.some(v => langs(v).includes("ar"))) faces.push([`32px "${(ARF[arKey] || ARF.scheherazade)[0]}"`, "حدثنا"]);
    if (need.includes("ur")) faces.push(['20px "Noto Nastaliq Urdu"', "ہم"]);
    await Promise.race([Promise.allSettled(faces.map(f => document.fonts.load(...f))), new Promise(r => setTimeout(r, 3000))]);
    if (id !== st.view) return;
    $("flow").innerHTML = list.map(h => {
      const key = h.n, mark = hl[K(key)], t = l => h[l] || (/^\d+$/.test(key) && maps[l]?.get(Number(key))) || "";
      const body = par ? cols.map(v => `<div>${langs(v).map((l, k) => verse(h, l, t(l), !k)).join("")}</div>`).join("") : langs(cols[0]).map((l, k) => verse(h, l, t(l), !k)).join("");
      return `${h.h ? `<h2 class="sub head" dir="auto">${esc(h.h)}</h2>` : ""}<section class="hadith" id="h${esc(key)}" data-n="${esc(key)}" aria-label="Hadith ${esc(key)}" ${mark ? `data-hl="${mark}" style="--hl:${COLORS[mark]}"` : ""}>${byHadith() ? hbar(key) : ""}${body}</section>`;
    }).join("") + `<p class="source">${C.by ? "English: Hadith.to Translation. Some hadith are not translated yet." : C.api ? "English and Urdu: published translations from hadith-api." : C.langs.includes("en") ? "English: published translation." : "No translation yet."}</p>
      <p class="crumb"><a href="#/">Home</a> / <a href="#/c/${SLUG}">${esc(NAME)}</a> / <span dir="auto">${esc(title(b))}</span></p>`;
    if (n) hold($("h" + n), id);
    watch(b, id); speaking();
  }
  let watching = [], release = () => {}, settle = () => {};   // settle: put the held hadith back after a height change
  // Stay on the chosen hadith while late fonts or text change the height above it, until the reader moves.
  function hold(sec, id) {
    release(); if (!sec) return; held = true;
    const put = () => { if (id === st.view && sec.isConnected) sec.scrollIntoView({ block: "start" }); else mine(); };
    const ro = new ResizeObserver(put), ev = ["wheel", "touchstart", "keydown", "pointerdown"];
    const mine = () => { if (release === mine) { release = () => {}; settle = () => {}; held = false; } ro.disconnect(); ev.forEach(e => removeEventListener(e, mine, true)); };
    release = mine;
    ev.forEach(e => addEventListener(e, mine, { capture: true, passive: true }));
    settle = put; ro.observe($("flow")); put();
    document.fonts.ready.then(() => { if (release === mine) put(); });
  }
  let held = false; const holding = () => held;
  function watch(b, id) {
    const fill = new IntersectionObserver(es => es.forEach(async e => {
      if (!e.isIntersecting) return; fill.unobserve(e.target);
      const p = e.target, lang = p.dataset.need, n = p.closest(".hadith").dataset.n, text = await translate(lang, n).catch(() => "");
      if (id !== st.view || !p.isConnected) return;
      if (!text) { p.lastChild.textContent = lang === "ur" ? "No Urdu translation is available for this hadith." : "No English translation is available for this hadith."; return; }
      const sup = p.querySelector("sup")?.outerHTML || "";
      p.outerHTML = `<p class="v ${lang}" lang="${lang}"${lang === "ur" ? ' dir="rtl"' : ""}>${sup}<span class="c">${esc(text)}</span></p>`;
      settle();
    }), { rootMargin: "800px 0px" });
    document.querySelectorAll("[data-need]").forEach(p => fill.observe(p));
    const here = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || id !== st.view) return;
      const n = e.target.dataset.n; if (scrollY < 120 || holding()) return;
      if (n === st.n && recent[0]?.n === n && recent[0]?.c === SLUG) return;
      st.n = n; remember(b, n);
      history.replaceState(null, "", readUrl(b, n));
      if (!$("panel").hidden && !$("panel").contains(document.activeElement)) panel();
    }), { rootMargin: "-20% 0px -75% 0px" });
    document.querySelectorAll(".hadith").forEach(x => here.observe(x));
    watching = [fill, here];
  }
  const reread = () => { if (st.page === "read") { const id = ++st.view; stopWatch(); read(st.book, st.n, id); } };
  const stopWatch = () => { watching.forEach(w => w.disconnect()); watching = []; release(); };

  // ---------- selection card ----------
  const order = () => [...st.sel].sort((a, b) => st.list.findIndex(h => h.n === a) - st.list.findIndex(h => h.n === b));
  function refOf(ns) {
    const out = []; let run = [];
    const list = [...document.querySelectorAll(".hadith")].map(x => x.dataset.n);
    for (const n of ns) { if (run.length && list.indexOf(n) === list.indexOf(run.at(-1)) + 1) run.push(n); else { if (run.length) out.push(run); run = [n]; } }
    if (run.length) out.push(run);
    return `${NAME} ${out.map(r => r.length > 1 ? `${r[0]}-${r.at(-1)}` : r[0]).join(", ")}`;
  }
  function paintCard() {
    document.querySelectorAll(".hadith").forEach(x => x.classList.toggle("sel", st.sel.has(x.dataset.n)));
    const ns = order(); $("card").hidden = !ns.length || byHadith(); if ($("card").hidden) return;
    const box = main.querySelector(".reader").getBoundingClientRect();
    root.style.setProperty("--mid", (small() ? innerWidth / 2 : box.left + box.width / 2) + "px");
    const one = ns.length === 1, same = ns.every(n => hl[K(n)] === hl[K(ns[0])]) && hl[K(ns[0])];
    const v = voiceOf(C), b = (act, icon, name, extra = "") => `<button class="ic plain" data-do="${act}" aria-label="${name}" title="${name}" ${extra}>${icon}</button>`;
    $("card").innerHTML = `${one ? `<a class="ref" href="#/hadith/${SLUG}/${esc(ns[0])}" title="${esc(refOf(ns))}">${esc(refOf(ns).replace(NAME, shortName(C)))}</a>` : `<b class="ref" title="${esc(refOf(ns))}">${esc(refOf(ns).replace(NAME, shortName(C)))}</b>`}
      ${b("hl", `<i class="dot"${same ? ` style="background:${COLORS[same]}"` : ""}></i>`, "Highlight", 'aria-haspopup="true"')}${b("listen", I.head + (v ? `<small>${v.toUpperCase()}</small>` : ""), v ? "Listen in " + voiceName(C) : "Listen: no audio in this language")}${b("note", I.note, "Note")}${b("copy", I.copy, "Copy")}${b("card-more", I.dots, "More", 'aria-haspopup="true"')}${b("unsel", I.x, "Close")}`;
  }
  async function copy(text, ok) { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast("Copying isn't allowed in this browser."); } }
  function copySel() {
    const ns = order();
    const parts = ns.map(n => [...$("h" + n).querySelectorAll(".v:not(.none)")].map(p => p.classList.contains("ar") ? st.list.find(h => h.n === n).tokens.map(t => t.text).join(" ") : p.querySelector(".c").textContent).join("\n\n"));
    copy([...parts, refOf(ns), site(ns[0])].join("\n\n"), "Copied");
  }
  function modal(html, wide) { $("modal").className = wide ? "wide" : ""; $("modal").innerHTML = html; if (!$("modal").open) $("modal").showModal(); }
  function share(n, label) {
    const u = site(n), eu = encodeURIComponent(u), t = encodeURIComponent(label), a = (h, x) => `<a class="to" target="_blank" rel="noopener" href="${h}">${x}</a>`;
    modal(`<h2 id="modalT">Share${closeB('data-do="close"')}</h2><div class="link"><button class="btn" data-copy="${esc(u)}">Copy link</button><span>${esc(u)}</span></div>
      ${a(`mailto:?subject=${t}&body=${eu}`, "Email")}${a(`https://wa.me/?text=${t}%20${eu}`, "WhatsApp")}${a(`https://t.me/share/url?url=${eu}&text=${t}`, "Telegram")}${a(`https://x.com/intent/post?text=${t}&url=${eu}`, "X")}${a(`https://www.facebook.com/sharer/sharer.php?u=${eu}`, "Facebook")}`);
  }

  // ---------- companion ----------
  function panel() {
    const meta = books.find(b => b.book === st.book), n = st.n || meta.ns[0];
    const tab = (id, t) => `<button role="tab" aria-selected="${st.tab === id}" data-tab="${id}">${t}</button>`;
    let body;
    if (st.tab === "notes") {
      const nn = order()[0] || n, key = K(nn), others = Object.keys(notes).filter(k => k !== key);
      body = `<h3 style="margin-top:0">${esc(SHORT)} ${esc(nn)}</h3><textarea id="noteT" data-n="${esc(key)}" aria-label="Note on hadith ${esc(nn)}" placeholder="Write a note…">${esc(notes[key] || "")}</textarea><small>Saved on this device.</small>
        ${others.length ? `<h3>Your notes</h3>${others.map(k => `<a class="box" style="display:block" href="${atUrl(...split(k))}"><b>${esc(refName(k))}</b><br>${esc(notes[k].slice(0, 90))}</a>`).join("")}` : ""}`;
    } else {
      const i0 = Math.max(0, meta.ns.indexOf(n) - 6), near = meta.ns.slice(i0, i0 + 16);
      const marked = Object.keys(hl).slice(-12);
      body = `<form data-form="panel"><label class="sr" for="pq">Find hadith containing</label>${I.search}<input id="pq" placeholder="Find hadith containing…" autocomplete="off"></form>
        <h3>About</h3><details class="box"><summary class="row">${I.info}<span>About this book</span></summary><bdi>${esc(title(st.book))}</bdi> is part of ${esc(NAME)} and has ${meta.count} hadith.</details>
        <h3>In this book</h3><div class="box"><b dir="auto">${esc(title(st.book))}</b><div class="chips">${near.map(x => `<a href="${readUrl(st.book, x)}">${x}</a>`).join("")}</div></div>
        ${marked.length ? `<h3>Your highlights</h3><div class="box"><div class="chips" style="margin:0">${marked.map(k => `<a href="${atUrl(...split(k))}">${esc(refName(k))}</a>`).join("")}</div></div>` : ""}`;
    }
    $("panel").innerHTML = `<div class="tabs" role="tablist">${tab("explore", "Explore")}${tab("notes", "Notes")}${closeB('data-do="comp"')}</div><div class="body" role="tabpanel">${body}</div>`;
  }
  function toggleComp(on) {
    const open = !$("panel").hidden, want = on ?? !open;
    if (small()) st.sheet = want; else mem.set("comp", want);
    if (want && par) { par = null; mem.set("par", null); reread(); }
    if (want) panel();
    layout();
  }

  // ---------- menus ----------
  let opener = null;
  function menu(anchor, html) {
    if (opener === anchor && !$("menu").hidden) return closeMenu();
    closeMenu(); opener = anchor; $("menu").innerHTML = html; $("menu").hidden = false;
    const r = anchor.getBoundingClientRect(), w = $("menu").offsetWidth, h = $("menu").offsetHeight;
    $("menu").style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px";
    $("menu").style.top = Math.max(8, r.top > innerHeight / 2 ? r.top - h - 8 : Math.min(r.bottom + 8, innerHeight - h - 8)) + "px";
    anchor.setAttribute("aria-expanded", "true");
  }
  function closeMenu() { opener?.setAttribute("aria-expanded", "false"); opener = null; $("menu").hidden = true; }
  const mi = (icon, text, attr) => `<button class="mi" ${attr}>${icon}${text}</button>`;
  function settings(anchor) {
    const seg = (k, list) => `<div class="seg" role="group" aria-label="${k === "size" ? "Text size" : "Font"}">${list.map(([v, t, st]) => `<button data-opt="${k}" value="${v}" aria-pressed="${opts[k] === v}" style="${st}" ${k === "size" ? `aria-label="${{ s: "Small", m: "Medium", l: "Large" }[v]}"` : ""}>${t}</button>`).join("")}</div>`;
    closeMenu();
    menu(anchor, `<div class="set"><h2>Settings${closeB('data-do="menu-x"')}</h2>${themes()}${seg("size", [["s", "A", "font-size:14px"], ["m", "A", "font-size:21px"], ["l", "A", "font-size:28px"]])}
      ${seg("font", [["serif", "Source Serif", "font-family:var(--serif)"], ["sans", "Inter", ""]])}<div class="togs"><label class="tog sel">Arabic font<select id="arfS">${Object.entries(ARF).map(([k, v]) => `<option value="${k}" ${k === arKey ? "selected" : ""}>${v[2]}</option>`).join("")}</select></label><p class="sample" lang="ar" dir="rtl">حَدَّثَنَا</p><label class="tog">Numbers and titles<input type="checkbox" id="numsT" ${mem.get("nums", true) ? "checked" : ""}></label></div></div>`);
  }
  // Changing language changes the menus, the names and the hadith text, then reloads.
  function setUi(v) { if (v === ui) return; mem.set("ui", v); mem.set("ver", v === "en" ? "en" : v); mem.set("par", null); mem.set("narr", v === "ur" ? "ur" : "ar"); location.reload(); }
  function setPar(v) { par = v; mem.set("par", v); reread(); }
  function setFull(on) { root.classList.toggle("full", on); frame(); }
  function keysHelp() {
    const dl = a => `<dl>${a.map(([t, k]) => `<dt>${t}</dt><dd><kbd>${k}</kbd></dd>`).join("")}</dl>`;
    modal(`<h2 id="modalT">Keyboard shortcuts${closeB('data-do="close"')}</h2><label class="tog">Use keyboard shortcuts<input type="checkbox" id="keysT" ${mem.get("keys", true) ? "checked" : ""}></label>
      <div class="keys"><div><h3>Reader</h3>${dl([["Next book", "→"], ["Previous book", "←"], ["Open book list", "b"], ["Enter or exit full screen", "f"], ["Open or close companion", "c"], ["Play or pause audio", "Space"]])}</div>
      <div><h3>General</h3>${dl([["Open search", "/"], ["Show keyboard shortcuts", "?"], ["Close what is open", "Esc"]])}</div></div>`, true);
  }

  // ---------- picker: collections, books, hadith numbers ----------
  let pk = null, pickJob = 0;   // the collection being browsed (may differ from the one being read)
  async function picker(b, num = false, slug) {
    const job = ++pickJob;
    if (slug || !$("picker").open) { try { const k = await openCol(slug || SLUG || last().c); if (job !== pickJob) return; pk = k; } catch { return toast("This collection didn't load. Try again."); } }
    if (b == null) b = st.page === "read" && pk.slug === SLUG ? st.book : last().c === pk.slug ? last().b : pk.books[0].book;
    const meta = pk.books.find(x => x.book === b) || pk.books[0], y = !slug && $("picker").open ? $("picker").querySelector(".books")?.scrollTop : null;
    let g = "";
    $("picker").classList.toggle("num", num);
    $("picker").innerHTML = `<header class="ph"><h2>Books</h2>${closeB('data-do="close"')}</header><div class="books"><button class="colname" data-do="cols"><span>${esc(pk.en)}</span><small>▼</small></button>${pk.books.map(x => `${x.g && x.g !== g ? `<h3>${esc(g = x.g)}</h3>` : ""}<button dir="auto" data-book="${x.book}" ${x === meta ? 'aria-current="true"' : ""}>${esc(x.t)}</button>`).join("")}</div>
      <div class="pane"><header><button class="ic plain back" data-do="books" aria-label="Back to books">${I.left}</button><h2 dir="auto">${esc(meta.t)}</h2>${closeB('data-do="close"')}</header>
      <div class="tiles">${meta.ns.map(n => `<a href="${readUrl(meta.book, n, pk.slug)}" ${n === st.n && meta.book === st.book && pk.slug === SLUG && st.page === "read" ? 'aria-current="true"' : ""}>${esc(n)}</a>`).join("")}</div></div>`;
    if (!$("picker").open) $("picker").showModal();
    if (y != null) $("picker").querySelector(".books").scrollTop = y; else $("picker").querySelector(".books [aria-current]")?.scrollIntoView({ block: "center" });
  }
  function pickCols() {
    $("picker").classList.remove("num");
    $("picker").querySelector(".books").innerHTML = `<h3>Collections</h3>${cols.map(c => `<button data-col-open="${c.slug}" ${c.slug === pk.slug ? 'aria-current="true"' : ""}>${esc(c.en)}</button>`).join("")}`;
    $("picker").querySelector(".books [aria-current]")?.scrollIntoView({ block: "center" });
  }

  // ---------- search ----------
  let dropJob = 0;
  function find() {
    closeMenu();
    $("drop").innerHTML = `<form data-form="find" role="search"><label><span class="sr">Search</span>${I.search}<input id="fq" autocomplete="off" placeholder="Search books, words, numbers…"><button aria-label="Search">${I.right}</button></label>${closeB('data-do="drop-x"')}</form><div id="hits"></div>`;
    $("drop").hidden = false; $("fq").value = st.page === "read" ? title(st.book) : st.page === "search" ? st.q || "" : ""; $("fq").focus(); $("fq").select(); suggest();
  }
  // "74", "muslim 74", "abu dawud 12": a hadith reference
  const flat = t => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function reference(q) {
    const m = q.trim().match(/^(.*?)\s*(\d+[a-z]?)$/i); if (!m) return null;
    const name = flat(m[1]), n = m[2].toLowerCase(), own = m[1].trim();
    if (!name && own) { const c = cols.find(x => x.ar.includes(own)); return c ? { c: c.slug, n } : null; }
    if (!name) return { c: SLUG || last().c, n };
    const c = cols.find(x => flat(shortName({ en: x.en0 })) === name || x.slug === name.replace(/ /g, "-")) || cols.find(x => flat(x.en0).includes(name));
    return c ? { c: c.slug, n } : null;
  }
  async function suggest() {
    const q = $("fq").value.trim(), low = q.toLowerCase(), id = ++dropJob;
    const all = q ? `<a class="pill all" style="height:40px" href="#/search/${encodeURIComponent(q)}">${I.search}View all results for “${esc(q)}”</a>` : "";
    const ref = reference(q);
    if (ref) {
      const k = await openCol(ref.c).catch(() => null); if (id !== dropJob || !$("hits")) return;
      const b = k?.at.get(ref.n);
      if (b) {
        const row = t => `<a class="hit" href="${readUrl(b.book, ref.n, k.slug)}"><b>${esc(k.en)} ${esc(ref.n)}</b><p dir="auto">${esc(t)}</p></a>${all}`;
        $("hits").innerHTML = row(b.t);
        const t = await translate("en", ref.n, k).catch(() => "");
        if (id === dropJob && t && $("hits")) $("hits").innerHTML = row(t);
        return;
      }
    }
    const names = low ? cols.filter(c => flat(c.en).includes(flat(low) || "\n") || c.ar.includes(q)).slice(0, 4) : [];
    const hit = low ? books.filter(x => x.t.toLowerCase().includes(low)).slice(0, 3) : [];
    $("hits").innerHTML = names.map(c => `<a class="hit" href="#/c/${c.slug}"><b>${esc(c.en)}</b><p>${c.count.toLocaleString()} hadith</p></a>`).join("")
      + hit.map(x => `<h3 dir="auto">${esc(x.t)}</h3><div class="tiles">${x.ns.slice(0, 16).map(n => `<a href="${readUrl(x.book, n)}">${esc(n)}</a>`).join("")}</div>`).join("") + all;
  }
  // These two must stay the same as in scripts/build-app-data.mjs.
  const enWords = t => t.normalize("NFD").replace(/[̀-ͯ'`’‘ʿʾʻʼ]/g, "").toLowerCase().match(/[a-z]+/g)?.map(w => w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w) || [];
  const arWords = t => t.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").match(/[ء-ي]+/g)?.map(w => w.replace(/^(?:[وفبك]?ال|لل)(?=.{3})/, "")) || [];
  const shard = keep(async u => { const r = await fetch(u); if (r.status === 404) return {}; if (!r.ok) throw Error(r.status + " " + u); return /json/.test(r.headers.get("content-type") || "") ? r.json() : {}; });
  const meta = keep(() => json("/s/meta.json"));
  const chunk = keep(i => json(`/s/t/${Math.floor(i / 100)}/${i}.json`));
  async function lookup(q) {
    const m = await meta("m"), lang = /[ء-ي]/.test(q) ? "ar" : "en", skip = new Set(m.stop[lang]);
    const all = [...new Set((lang === "ar" ? arWords : enWords)(q))], ws = all.filter(w => w.length > 1 && !skip.has(w));
    if (!ws.length) return { lang, ids: null, ws };
    const lists = await Promise.all(ws.map(async w => {
      const d = await shard(lang === "en" ? `/s/en/w-${w.slice(0, 3)}.json` : `/s/ar/${[...w.slice(0, 2)].map(x => x.codePointAt(0).toString(16)).join("-")}.json`);
      let at = 0; return Object.hasOwn(d, w) ? d[w].split(" ").map(x => at += parseInt(x, 36)) : [];
    }));
    lists.sort((a, b) => a.length - b.length);
    const ids = lists.slice(1).reduce((a, l) => { const x = new Set(l); return a.filter(i => x.has(i)); }, lists[0]);
    return { lang, ids, ws, size: m.size };
  }
  const colOf = i => cols.findLast(c => c.start <= i);
  // Show the part that matched, not only the narrators.
  function cut(text, ws, f) {
    let at = -1, len = 0;
    for (const m of text.matchAll(/[\p{L}\p{M}'`’‘ʿʾ]+/gu)) if (f(m[0]).some(w => ws.includes(w))) { at = m.index; len = m[0].length; break; }
    if (at < 0) return esc(text.slice(0, 260)) + (text.length > 260 ? "…" : "");
    let a = Math.max(0, at - 110), z = Math.min(text.length, at + len + 150);
    if (a) { const sp = text.indexOf(" ", a) + 1; a = sp && sp <= at ? sp : at; }
    if (z < text.length) z = Math.max(at + len, text.lastIndexOf(" ", z));
    return `${a ? "…" : ""}${esc(text.slice(a, at))}<mark>${esc(text.slice(at, at + len))}</mark>${esc(text.slice(at + len, z))}${z < text.length ? "…" : ""}`;
  }
  async function searchPage(q, id) {
    st.page = "search"; st.q = q; frame();
    document.title = "Search | hadith.to";
    main.innerHTML = `<div class="page results${q ? " found" : ""}"><h1>${q ? "Search results" : "Search"}</h1><form data-form="page" role="search" style="margin:16px 0"><label class="seek" style="width:100%;height:48px"><span class="sr">Search every collection</span>${I.search}<input id="sq" dir="auto" style="flex:1;min-width:0;border:0;outline:0;background:none" value="${esc(q)}" placeholder="Words, or a reference like Muslim 74"></label></form><div id="out">${q ? '<p class="state">Searching…</p>' : ""}</div></div>`;
    scrollTo(0, 0);
    if (!q) { $("sq").focus(); return; }
    const ref = reference(q), k = ref && await openCol(ref.c).catch(() => null), rb = k?.at.get(ref.n);
    if (id !== st.view) return;
    if (rb) { $("out").innerHTML = `<a class="item-card" href="${readUrl(rb.book, ref.n, k.slug)}"><h2>${esc(k.en)} ${esc(ref.n)}</h2><p dir="auto">${esc(rb.t)}</p></a>`; return; }
    let res; try { res = await lookup(q); } catch (e) { console.error(e); if (id === st.view) $("out").innerHTML = `<p class="state">Search didn't load. <button data-do="retry">Try again</button>.</p>`; return; }
    if (id !== st.view) return;
    const names = cols.filter(c => flat(c.en0).includes(flat(q) || "\n") || c.ar.includes(q));
    const top = (rb ? `<a class="item-card" href="${readUrl(rb.book, ref.n, k.slug)}"><h2>${esc(k.en)} ${esc(ref.n)}</h2><p dir="auto">${esc(rb.t)}</p></a>` : "")
      + names.map(c => `<a class="item-card" href="#/c/${c.slug}"><h2>${esc(c.en)}</h2><p>${c.count.toLocaleString()} hadith</p></a>`).join("");
    if (!res.ids) { $("out").innerHTML = top + `<p class="count">“${esc(q)}” is too common to search on its own. Add another word.</p>`; return; }
    const by = new Map(); res.ids.forEach(i => { const c = colOf(i).slug; if (!by.has(c)) by.set(c, []); by.get(c).push(i); });
    let only = "", n = 20;
    const draw = async () => {
      const ids = only ? by.get(only) : res.ids, show = ids.slice(0, n), mine = show.join();
      $("out").dataset.want = mine;
      const got = new Map(await Promise.all([...new Set(show.map(i => Math.floor(i / res.size)))].map(async c => [c, await chunk(c)])));
      if (id !== st.view || $("out")?.dataset.want !== mine) return;
      $("out").innerHTML = `<div class="split${by.size > 1 ? "" : " one"}">${by.size > 1 ? `<div class="filters" role="group" aria-label="Collection"><button data-only="" aria-pressed="${!only}">All <small>${res.ids.length.toLocaleString()}</small></button>${[...by].map(([c, l]) => `<button data-only="${c}" aria-pressed="${only === c}">${esc(shortName(bySlug[c]))} <small>${l.length.toLocaleString()}</small></button>`).join("")}</div>` : ""}<div>${top}<p class="count${by.size > 1 ? " sr" : ""}" role="status">${ids.length ? `${ids.length.toLocaleString()} hadith${only ? ` in ${esc(bySlug[only].en)}` : by.size > 1 ? ` in ${by.size} collections` : ""}` : `No hadith matches “${esc(q)}”. Check the spelling or try fewer words.`}</p>
        `
        + show.map(i => { const c = colOf(i), [num, en, ar] = got.get(Math.floor(i / res.size))[i % res.size], A = res.lang === "ar"; return `<a class="item-card" href="${atUrl(c.slug, num)}"><h2>${esc(c.en)} ${esc(num)}</h2><p ${A ? 'lang="ar" dir="rtl"' : ""}>${A ? cut(ar, res.ws, arWords) : cut(en, res.ws, enWords)}</p></a>`; }).join("")
        + (ids.length > n ? `<button class="btn ghost" data-more-results>Show more</button>` : "") + "</div></div>";
    };
    const go = () => draw().catch(e => { console.error(e); if (id === st.view) $("out").innerHTML = `<p class="state">Search didn't load. <button data-do="retry">Try again</button>.</p>`; });
    $("out").onclick = e => { const f = e.target.closest("[data-only]"); if (f) { only = f.dataset.only; n = 20; go(); } else if (e.target.closest("[data-more-results]")) { n += 20; go(); } };
    await go();
  }

  // ---------- pages ----------
  // ---------- collections, languages, library, help, about (only real numbers and real features) ----------
  const num = x => x.toLocaleString("en-US");
  const shell = (page, title, body) => { st.page = page; frame(); document.title = `${title} | hadith.to`; main.innerHTML = `<div class="page info"><h1>${title}</h1>${body}</div>`; scrollTo(0, 0); };
  function collectionsPage() {
    const tags = c => c.langs.map(l => `<span>${{ ar: "Arabic", en: "English", ur: "Urdu" }[l]}</span>`).join("") + (c.ua ? "<span>Urdu audio</span>" : "");
    shell("collections", "Collections", `<ul class="colls">${cols.map(c => `<li><a href="#/c/${c.slug}"><b dir="auto">${esc(c.en)}</b>${ui === "en" ? `<small class="arname" lang="ar" dir="rtl">${esc(c.ar)}</small>` : ""}<small>${num(c.count)} hadith</small><div class="tags">${tags(c)}</div></a></li>`).join("")}</ul>`);
  }
  function languagesPage() {
    const total = cols.reduce((a, c) => a + c.count, 0), sum = f => cols.reduce((a, c) => a + (f(c) || 0), 0), by = l => cols.filter(c => c.langs.includes(l)).length;
    const row = (t, d) => `<li><h2>${t}</h2><dl>${d.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></li>`;
    shell("languages", "Languages", `<ul class="langs">${row("Arabic", [["Hadith", num(total)], ["Collections", cols.length]])}${row("English", [["Hadith with text found", num(sum(c => c.en_n))], ["Collections", by("en")]])}${row("Urdu", [["Hadith with stored text", num(sum(c => c.ur_n))], ["Collections", by("ur")], ["Hadith with audio", num(sum(c => c.ua))]])}</ul>
      <p class="fine">Some translations are loaded from an online service. Urdu text loaded that way is not in the Urdu text count.</p>`);
  }
  function libraryPage() {
    const ok = k => bySlug[split(k)[0]], link = (k, more = "") => `<li><a href="${atUrl(...split(k))}"><b dir="auto">${esc(refName(k))}</b>${more}</a></li>`;
    const part = (t, l) => `<section><h2>${t}</h2>${l.length ? `<ul class="lib">${l.join("")}</ul>` : `<p class="fine">Nothing here yet.</p>`}</section>`;
    shell("library", "Your library", `<p class="fine">Saved on this device.</p>${part("Saved", saved.filter(ok).map(k => link(k)))}${part("Highlights", Object.keys(hl).filter(ok).reverse().map(k => link(k, `<i class="dot" style="background:${COLORS[hl[k]] || "none"}"></i>`)))}${part("Notes", Object.keys(notes).filter(k => ok(k) && notes[k]).reverse().map(k => link(k, `<span dir="auto">${esc(notes[k].slice(0, 140))}</span>`)))}`);
  }
  function helpPage() {
    const q = (t, a) => `<details><summary>${t}</summary><p>${a}</p></details>`;
    shell("help", "Help", q("How do I change how hadith are shown?", "Open a book, then use the view button at the top to switch between Book view and Hadith by hadith.")
      + q("How do I listen?", "Press Play. In Hadith by hadith view, each hadith has its own Play button.")
      + q("How do I jump to a word?", "While a hadith is playing, tap a word. This works where word times are available.")
      + q("Why does some audio not play?", "Some hadith have no recording. Some recordings are turned off while they are being checked.")
      + q("How do I find a hadith?", "Search for words, or type a reference such as Muslim 74.")
      + q("Where are my notes and highlights?", "They are saved on this device, in Your library. Clearing your browser data removes them.")
      + q("How do I change the language or theme?", "Use the language and theme buttons at the bottom of the page.")
      + `<p><button class="btn soft" data-do="keys">Keyboard shortcuts</button></p>`);
  }
  function aboutPage() {
    shell("about", "About", `<p class="lead">hadith.to is a place to read, search and listen to hadith.</p><ul class="facts">${[[num(cols.reduce((a, c) => a + c.count, 0)), "Hadith"], [cols.length, "Collections"], [3, "Menu languages"]].map(([n, t]) => `<li><b>${n}</b><span>${t}</span></li>`).join("")}</ul>
      <section><h2>This is a beta</h2><p>Please check important texts in a printed edition and ask a qualified scholar.</p></section>
      <section><h2>Text</h2><p>Some hadith text and openings have not yet been checked against a printed edition.</p></section>
      <section><h2>Translations</h2><p>Translations marked Hadith.to Translation were made with AI. They have not all been checked by a person.</p></section>
      <section><h2>Audio</h2><p>Some recordings use a computer-generated voice. Many recordings have not yet been checked by a person.</p></section>`);
  }

  function home() {
    st.page = "home"; frame(); document.title = "hadith.to";
    const l = last(), total = cols.reduce((a, c) => a + c.count, 0), ur = cols.reduce((a, c) => a + (c.ua || 0), 0), main6 = cols.slice(0, 6);
    const rec = recent.filter(r => bySlug[r.c]).slice(0, 4), keepers = saved.filter(k => bySlug[split(k)[0]]).slice(0, 8), t = { en: 0, ar: 1, ur: 2 }[ui];
    const fact = (n, x) => `<li><b>${n}</b><span>${x}</span></li>`, how = (icon, h, p) => `<li>${icon}<h3>${h}</h3><p>${p}</p></li>`;
    main.innerHTML = `<div class="page"><section class="hero"><h1>${ui === "en" ? "Every hadith, <span>read aloud</span> <em>word by word.</em>" : "Hadith, read and heard"}</h1><img src="/hadith-calligraphy.svg" alt=""></section>
      <div class="cards"><section class="tile"><h2>Read Hadith Online</h2><p>${num(total)} hadith in ${cols.length} collections.</p><div class="btns"><a class="btn" href="${readUrl(l.b, l.n, l.c)}">${recent.length ? "Continue Reading" : "Start Reading"}</a><button class="btn ghost" data-do="home-listen">Listen</button></div></section>
      <section class="tile"><h2>Hadith of the Day</h2><p>One hadith to read and hear today.</p><a class="btn" href="#/today">Read Now</a></section></div>
      ${rec.length ? `<section class="sec"><h2>Continue Reading</h2><div class="row4">${rec.map(r => `<a href="${readUrl(r.b, r.n, r.c)}"><small dir="auto">${esc(shortName(bySlug[r.c]))} ${esc(r.n || "")}</small><b dir="auto">${esc(r.t || "")}</b></a>`).join("")}</div></section>` : ""}
      ${keepers.length ? `<section class="sec"><h2>Saved</h2><div class="chips">${keepers.map(k => `<a href="${atUrl(...split(k))}" dir="auto">${esc(refName(k))}</a>`).join("")}</div></section>` : ""}
      <section class="sec"><h2>Major Collections</h2><div class="six">${main6.map(c => `<a href="#/c/${c.slug}"><span class="ar" lang="ar" dir="rtl">${esc(c.ar)}</span>${ui === "en" ? `<b>${esc(c.en)}</b>` : ""}<small>${num(c.count)} hadith</small></a>`).join("")}</div></section>
      <section class="band"><h2>Search Hadith For…</h2><ul>${TOPICS.map(x => `<li><a href="#/search/${encodeURIComponent(x[t ? 1 : 0])}"><span lang="${ui}">${x[t]}</span></a></li>`).join("")}</ul></section>
      <section class="sec"><h2>Made for Reading and Listening</h2><ul class="how">${how(I.lines, "Two ways to read", "Read a whole book, or go hadith by hadith.")}${how(I.head, "Follow the words", "Where word times are available, each word lights up as it is read.")}${how(I.par, "Side by side", "Read a translation beside the Arabic, where there is one.")}${how(I.mark, "Keep your place", "Save, highlight and write notes. They stay on this device.")}</ul></section>
      <ul class="facts">${fact(num(total), "Hadith")}${fact(cols.length, "Collections")}${fact(num(ur), "With Urdu audio")}</ul>
      <section class="sec"><h2>All Collections</h2><ol>${cols.map(c => `<li><a href="#/c/${c.slug}"><span dir="auto">${esc(c.en)}${ui === "en" ? `<small class="arname" lang="ar" dir="rtl">${esc(c.ar)}</small>` : ""}</span><small>${num(c.count)}</small></a></li>`).join("")}</ol></section></div>`;
    scrollTo(0, 0);
  }
  function colPage() {
    st.page = "col"; frame(); document.title = `${NAME} | hadith.to`;
    let g = "", open = false;
    const rows = books.map(b => { const head = b.g && b.g !== g ? `${open ? "</ol>" : ""}<h3 class="grp">${esc(g = b.g)}</h3><ol>` : open ? "" : "<ol>"; open = true; return `${head}<li><a href="${readUrl(b.book)}"><span dir="auto">${esc(b.t)}</span><small>${b.count}</small></a></li>`; }).join("");
    main.innerHTML = `<div class="page"><section class="sec" style="padding-top:24px"><h1 class="coltitle">${esc(NAME)}</h1><p class="colar" lang="ar" dir="rtl">${esc(C.ar)}</p><p class="count">${C.count.toLocaleString()} hadith. ${C.langs.map(l => ({ ar: "Arabic", en: "English", ur: "Urdu" })[l]).join(", ")}${C.by ? ". Some hadith are not translated yet." : "."}</p>${rows}</ol></section></div>`;
    scrollTo(0, 0);
  }
  // Placeholder: walks through the Good Manners book (78) in order. A person should choose the daily list before launch.
  const dayN = off => { const b = books.find(x => x.book === 78), t = new Date(); const d = Math.floor(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5) - off; return b.ns[d % b.ns.length]; };
  async function today(id) {
    st.page = "today"; frame(); document.title = "Hadith of the Day | hadith.to";
    const date = o => { const d = new Date(); d.setDate(d.getDate() - o); return d.toLocaleDateString(ui === "en" ? "en-US" : ui === "ar" ? "ar-u-ca-gregory" : "ur", { month: "long", day: "numeric", year: "numeric" }); };
    main.innerHTML = `<div class="page"><div class="narrow"><p class="state">Loading…</p></div></div>`; scrollTo(0, 0);
    const days = await Promise.all([0, 1, 2, 3, 4, 5, 6].map(async o => { const n = dayN(o); return { o, n, en: ui === "ar" ? (o ? plain((await hadith(n)).tokens) : "") : await translate(ui === "ur" ? "ur" : "en", n), h: o ? null : await hadith(n) }; }));
    if (id !== st.view) return;
    const t = days[0], b = bookOf(t.n).book;
    main.querySelector(".narrow").innerHTML = `<section class="day"><div class="bar"><h1>Hadith of the Day</h1><button class="btn red" data-share="${t.n}">${I.share}Share</button></div><time>${date(0)}</time>
      <p class="art" lang="ar" dir="rtl">${esc(plain(t.h.tokens))}</p><blockquote dir="auto">${ui === "ar" ? "" : esc(t.en || "No translation is available for this hadith.")}<b>${NAME} ${t.n}</b></blockquote>
      <a class="btn" href="${readUrl(b, t.n)}">Read in ${esc(title(b))}</a><button class="btn ghost" style="margin-top:12px" data-play="${t.n}">${I.head}Listen</button></section>
      <section class="sec" style="padding-top:48px"><h2 style="font-size:25px;margin-bottom:24px">Earlier This Week</h2>${days.slice(1).map(d => `<a class="item-card" href="${readUrl(bookOf(d.n).book, d.n)}"><h2>${date(d.o)}</h2><p dir="auto" ${ui === "ar" ? 'lang="ar"' : ""}>${esc(d.en.slice(0, 240))}${d.en.length > 240 ? "…" : ""}</p><p><b>${NAME} ${d.n}</b></p></a>`).join("")}</section>`;
  }
  async function compare(n, id) {
    st.page = "compare"; frame(); document.title = `${NAME} ${n} | hadith.to`;
    main.innerHTML = `<div class="page"><div class="narrow wide"><p class="state">Loading…</p></div></div>`; scrollTo(0, 0);
    const h = await hadith(n), [en, ur] = await Promise.all([translate("en", n), translate("ur", n)]);
    if (id !== st.view) return;
    const box = main.querySelector(".narrow");
    if (!h) { box.innerHTML = `<p class="state">${NAME} has no hadith ${esc(n)}. <a href="#/"><u>Go to the book list</u></a>.</p>`; return; }
    const b = bookOf(n).book, to = v => `<div class="more"><button class="btn soft" data-openver="${v}" data-n="${esc(n)}">Read in ${VERS[v][1].split(",")[0]}</button></div>`;
    const none = "Not available for this hadith.";
    box.innerHTML = `<div class="bar compare-h"><h1 class="big">${NAME} ${esc(n)}</h1><button class="btn red" data-share="${esc(n)}">${I.share}Share</button></div>
      <section class="item-card"><h2>Arabic</h2><p lang="ar" dir="rtl">${esc(plain(h.tokens))}</p>${to("ar")}</section>
      ${C.langs.includes("en") ? `<section class="item-card"><h2>English</h2><p>${esc(en || none)}</p>${to("en")}</section>` : ""}${C.langs.includes("ur") ? `<section class="item-card"><h2>Urdu</h2><p ${ur ? 'lang="ur" dir="rtl"' : ""}>${esc(ur || none)}</p>${to("ur")}</section>` : ""}
      <div class="btns"><a class="btn" href="${readUrl(b, n)}">Read in ${esc(title(b))}</a><button class="btn ghost" data-play="${esc(n)}">${I.head}Listen</button></div>`;
  }

  const PAGES = { __proto__: null, collections: collectionsPage, languages: languagesPage, library: libraryPage, help: helpPage, about: aboutPage };
  function route() {
    const id = ++st.view, [, page, a, b, c] = location.hash.split("/");
    stopWatch(); closeMenu(); $("drop").hidden = true; dropJob++; st.sel.clear(); $("card").hidden = true; st.sheet = false;
    ["picker", "modal"].forEach(d => $(d).open && $(d).close());
    if (page !== "read") root.classList.remove("full");
    if (page !== "read" && page !== "at") root.classList.remove("ctl");      // the menu comes back on other pages
    let q = ""; try { q = decodeURIComponent(a || ""); } catch {}
    const num = x => x && /^\d+[a-z]?$/i.test(x) ? x.toLowerCase() : null;
    // Links saved before there were other collections: #/read/3/74, #/compare/74
    if (["read", "compare", "hadith"].includes(page) && /^\d/.test(a || "")) { location.replace(page === "read" && b ? atUrl("bukhari", b) : page === "read" ? `#/read/bukhari/${a}` : `#/${page}/bukhari/${a}`); return; }
    const inCol = async f => { if (!bySlug[a]) { home(); return; } if (await use(a, id)) return f(); };
    const go = page === "read" ? inCol(() => {
        const n = num(c), at = n && C.at.get(n);
        if (at && at.book !== +b) { location.replace(readUrl(at.book, n)); return; }   // the number decides the book
        if (n && !at) toast(`${NAME} has no hadith ${n}.`);
        return read(+b, at ? n : null, id);
      })
      : page === "at" ? inCol(() => { const n = num(b), at = n && C.at.get(n); location.replace(at ? readUrl(at.book, n) : `#/c/${SLUG}`); })
      : PAGES[page] ? PAGES[page]()
      : page === "c" ? inCol(colPage) : page === "today" ? use("bukhari", id).then(ok => ok && today(id)) : page === "search" ? searchPage(q, id)
      : (page === "compare" || page === "hadith") && num(b) ? inCol(() => compare(num(b), id)) : home();
    Promise.resolve(go).catch(e => { console.error(e); if (id === st.view) main.innerHTML = `<div class="page"><p class="state">This page didn't load. <button data-do="retry">Try again</button>.</p></div>`; });
  }

  // ---------- audio ----------
  const audio = new Audio(); let cur = null, job = 0, ended = false, loading = false, narr = mem.get("narr", "ar"), rate = mem.get("rate", 1), follow = mem.get("follow", true), lastW = -1;
  // Recordings are streamed. A hadith inside a long recording plays only its own part (from s to e).
  // Only a language that is on the page is ever played. null: nothing on the page has audio (English only, for example).
  const seen = () => par ? par.flatMap(v => langs(has(v) ? v : "ar")) : langs(shown(ver));
  const voiceOf = k => { const s = seen(), ur = s.includes("ur") && k.ua; return ur && (narr === "ur" || !s.includes("ar")) ? "ur" : s.includes("ar") ? "ar" : null; };
  const voiceName = k => ({ ur: "Urdu", ar: "Arabic" })[voiceOf(k)] || "No audio in this language";
  const noVoice = () => toast(`There's no ${seen().includes("ur") ? "Urdu" : "English"} audio here. Show Arabic to listen.`);
  async function prepare(n, k) {
    const b = bookOf(n, k), list = await loadBook(b.book, k), h = list.find(x => x.n === String(n));
    if (!h) throw Error("no hadith");
    if (!voiceOf(k)) throw Error("language not on the page");
    if (voiceOf(k) === "ur") {
      const row = (await urduRows(k, b.book))[h.n]; if (!row) throw Error("no Urdu recording");
      const [f, s, e, w, t] = row, tokens = t ? t.split("\n").map((text, i) => ({ text, ...(w && w[i] >= 0 ? { start: w[i] } : {}) })) : [];
      return { n: h.n, k, book: b.book, list, tokens, s, e, lang: "ur", url: new URL(f, k.ub).href, synced: !!w && w.filter(x => x >= 0).length >= w.length * .5 };
    }
    const tokens = h.tokens.map(t => ({ text: t.text })), out = { n: String(n), k, book: b.book, list, tokens, s: 0, e: 0, lang: "ar" };
    if (h.no) throw Error("withheld");
    if (k.cdn && !h.au) {          // h.au here: a checked clip that replaces a missing or withheld recording
      const ahmad = k.slug === "musnad-ahmad", pad = ahmad ? "r" + String(n).padStart(5, "0") : String(n).padStart(4, "0");
      const time = await json(`${CDN}/${k.slug}-timings/${ahmad ? pad : "n" + pad}.json`);
      // Same rule as hadith.to: a file without word times means this recording is withheld, so never play it.
      if (!Array.isArray(time.tokens) || !time.tokens.some(t => Number.isFinite(t.start) || Number.isFinite(t.displayStart))) throw Error("withheld");
      const spoken = time.tokens.map(t => ({ ...t, start: Number.isFinite(t.displayStart) ? t.displayStart : t.start }));
      matchArabicTokens(tokens, spoken, (x, y) => { tokens[x].start = spoken[y].start; });
      out.url = `${CDN}/${k.slug}/${time.audio || pad + (ahmad ? ".ogg" : ".mp3")}`;
    } else {
      if (!h.au) throw Error("no recording");
      out.url = /^(https:|\/)/.test(h.au[0]) ? h.au[0] : k.base + h.au[0]; out.s = h.au[1] || 0; out.e = h.au[2] || 0;
      const at = b.a && (await getTimes(`${k.slug}:${b.book}`).catch(() => ({})))[h.n];
      if (at) at.forEach((x, i) => { if (x >= 0) tokens[i].start = x; });
    }
    const real = tokens.filter(t => normalizeArabicWord(t.text));
    out.synced = real.filter(t => Number.isFinite(t.start)).length >= real.length * .5;
    return out;
  }
  const pos = () => Math.max(0, audio.currentTime - (cur?.s || 0));
  const len = () => cur?.e ? cur.e - cur.s : audio.duration || 0;
  const goTo = t => { if (cur) audio.currentTime = cur.s + Math.max(0, Math.min(t, Math.max(0, len() - .05))); };
  const secOf = () => cur && st.page === "read" && cur.k.slug === SLUG ? $("h" + cur.n) : null;
  async function listen(n, k = C, auto = false, exact = false) {       // exact: this hadith or nothing
    if (!voiceOf(k)) { stop(); return noVoice(); }
    if (cur?.n === String(n) && cur.k.slug === k.slug) { if (cur.e && audio.currentTime >= cur.e - .1) goTo(0); audio.play().catch(() => {}); return; }
    const mine = ++job; audio.pause(); cur = null; lastW = -1; ended = false; loading = true; speaking(); player(`${k.en} ${n}`, "Loading…");
    try {
      if (voiceOf(k) === "ur") {                       // not every hadith has Urdu audio: go on to the next one that does
        const b = bookOf(n, k), [list, rows] = await Promise.all([loadBook(b.book, k), urduRows(k, b.book)]); if (mine !== job) return;
        const i = list.findIndex(h => h.n === String(n)), h = list.slice(i).find(x => rows[x.n]);
        if (!h) { stop(); return toast("No more Urdu audio in this book. Choose Arabic in Narrator."); }
        if (h.n !== String(n) && exact) { stop(); return toast(`Hadith ${n} has no Urdu audio.`); }
        if (h.n !== String(n)) { if (!auto) toast(`Hadith ${n} has no Urdu audio. Playing ${h.n}.`); n = h.n; }
      }
      else {                                           // Arabic: never play a withheld recording; when moving on by itself, skip it
        const b = bookOf(n, k), list = b ? await loadBook(b.book, k) : []; if (mine !== job) return;
        const i = list.findIndex(h => h.n === String(n));
        if (list[i]?.no) {
          const h = auto && list.slice(i).find(x => !x.no);
          if (!h) { stop(); return toast(auto ? "The rest of this book's Arabic audio is being checked." : `The Arabic audio for hadith ${n} is being checked.`); }
          n = h.n;
        }
      }
      const next = await prepare(n, k); if (mine !== job) return;
      if (!seen().includes(next.lang)) { stop(); return; }
      await new Promise((ok, no) => {
        audio.onloadedmetadata = ok; audio.onerror = () => no(Error("audio"));
        audio.src = next.url; audio.load();
      });
      if (mine !== job) return;
      cur = next; loading = false; audio.playbackRate = rate; if (cur.s) audio.currentTime = cur.s;
      player(`${k.en} ${cur.n}`, cur.lang === "ur" ? "Urdu" : "Arabic"); speaking(true); tick();
      await audio.play();
    } catch (e) {
      if (mine !== job || e.name === "AbortError") return;
      if (e.name === "NotAllowedError") return paintPlay();
      console.warn(e.message); stop(); toast("The recording for this hadith isn't available.");
    }
  }
  function stop() { job++; loading = false; root.classList.remove("ctl"); audio.pause(); audio.onerror = null; audio.removeAttribute("src"); audio.load(); cur = null; lastW = -1; $("player").hidden = true; root.classList.remove("audio"); speaking(); frame(); }
  function player(t, sub) {
    const was = $("player").hidden;
    $("player").innerHTML = `<div class="l"><button class="ic opt" data-do="b10" aria-label="Back 10 seconds">${I.back10}</button><button class="ic" id="pp" data-do="pp"></button><button class="ic opt" data-do="f10" aria-label="Forward 10 seconds">${I.fwd10}</button></div>
      <div class="m"><b>${esc(t)}</b>${esc(sub)}<div class="time"><span id="t0">0:00</span><input type="range" id="seek" min="0" max="1000" value="0" aria-label="Audio position"><span id="t1">0:00</span></div></div>
      <div class="r"><button class="pill plain" style="min-width:44px;padding:0 8px" data-do="rate" aria-label="Speed" aria-haspopup="true">${rate}x</button>${ic(I.voice, "Narrator", 'data-do="narr" aria-haspopup="true"', "up")}${ic(follow ? I.follow : I.followOff, "Follow Along", `data-do="follow" aria-pressed="${follow}"`, "up")}<button class="ic" data-do="stop" aria-label="Close audio">${I.x}</button></div>`;
    $("player").hidden = false; root.classList.add("audio"); paintPlay(); if (was) frame();
  }
  const clock = x => Number.isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}` : "0:00";
  function paintPlay() {
    const on = cur && !audio.paused, q = $("tp"), p = $("pp"), k = $("spk"), open = root.classList.contains("ctl");   // tp: the phone's play button; spk: shows its controls
    if (k) { k.classList.toggle("on", open); k.setAttribute("aria-expanded", open); k.setAttribute("aria-label", open ? "Hide audio controls" : "Show audio controls"); }
    if (q) { q.innerHTML = on ? I.pause : I.play; q.classList.toggle("on", !!on); q.setAttribute("aria-label", on ? "Pause" : "Play audio"); q.disabled = loading; }
    document.querySelectorAll(".hbar .playing").forEach(x => { x.classList.remove("playing"); x.innerHTML = I.play; x.ariaLabel = x.title = "Play"; });
    const row = on && secOf()?.querySelector('[data-h="play"]'); if (row) { row.classList.add("playing"); row.innerHTML = I.pause; row.ariaLabel = row.title = "Pause"; }
    if (!p) return; p.innerHTML = on ? I.pause : I.play; p.disabled = loading; p.setAttribute("aria-label", on ? "Pause" : "Play"); }
  function speaking(scroll) {
    document.querySelectorAll(".w.now").forEach(w => w.classList.remove("now"));
    const sec = secOf();
    main.querySelector(".reader")?.classList.toggle("following", !!(follow && sec)); document.querySelectorAll(".hadith.seekable").forEach(x => x.classList.remove("seekable"));
    document.querySelectorAll(".hadith.cur").forEach(x => { if (x !== sec) x.classList.remove("cur"); }); sec?.classList.add("cur");
    sec?.querySelectorAll(".v").forEach(v => v.classList.toggle("speak", v.classList.contains(cur.lang)));
    if (!sec || !follow) document.querySelectorAll(".fbar").forEach(x => x.remove());
    const spoken = sec?.querySelector(`.v.${cur.lang} .c`);
    if (spoken && sec.dataset.words !== cur.lang) {
      sec.dataset.words = cur.lang;
      let ts = cur.tokens;
      if (cur.lang === "ur") { ts = timeUrdu(spoken.textContent, cur.rec ||= cur.tokens); if (ts) { cur.tokens = ts; cur.synced = true; } }
      if (ts) spoken.innerHTML = phrased(ts);
    }
    if (sec && cur.synced) sec.classList.add("seekable");
    if (cur && scroll && follow) { if (sec) { release(); const r = sec.getBoundingClientRect(); if (r.top < 72 || r.top > innerHeight * .6) sec.scrollIntoView({ block: "start" }); } }
  }
  // An untimed word goes to the last timed word before it, or to the first timed word.
  function seekWord(i) {
    const ts = cur.tokens, at = k => Number.isFinite(ts[k]?.start); let k = i;
    while (k >= 0 && !at(k)) k--;
    if (k < 0) k = ts.findIndex((_, x) => at(x));
    if (k < 0) return false;
    goTo(ts[k].start); audio.play().catch(() => {}); tick(); return true;
  }
  // The bar is exactly as tall as the phrase being read, on the side where its line begins.
  function markPhrase(sec, w) {
    const v = sec.querySelector(".v.speak"); if (!v) return;
    sec.querySelectorAll(".v:not(.speak) .ph.on").forEach(x => x.classList.remove("on"));
    const all = [...v.querySelectorAll(".ph")], on = cur.synced && all.length ? v.querySelector(`.w[data-i="${Math.max(w, 0)}"]`)?.closest(".ph") : null;
    all.forEach(x => x.classList.toggle("on", on ? x === on : true));
    let bar = sec.querySelector(".fbar"); if (!bar) { document.querySelectorAll(".fbar").forEach(x => x.remove()); bar = document.createElement("i"); bar.className = "fbar"; sec.append(bar); }
    const a = sec.getBoundingClientRect(), vr = v.getBoundingClientRect(), b = (on || v).getBoundingClientRect(), rtl = v.dir === "rtl";
    bar.style.top = b.top - a.top + "px"; bar.style.height = b.height + "px";
    bar.style.left = (rtl ? vr.right - a.left : vr.left - a.left) + "px"; bar.classList.toggle("rtl", rtl);
  }
  function tick() {
    if (!cur) return;
    if (cur.e && audio.currentTime >= cur.e && !audio.paused) { audio.pause(); return finish(); }
    const t = pos(); let w = -1;
    if (cur.synced) cur.tokens.forEach((k, i) => { if (Number.isFinite(k.start) && k.start <= t + .03) w = i; });
    const sec = secOf(); if (sec && (sec.dataset.words !== cur.lang || !sec.classList.contains("cur"))) speaking();
    const el = w >= 0 && sec?.querySelector(`.v.${cur.lang} .w[data-i="${w}"]`);
    if (w !== lastW || (el && !el.classList.contains("now"))) {
      lastW = w; document.querySelectorAll(".w.now").forEach(x => x.classList.remove("now"));
      if (el) { el.classList.add("now"); if (follow) { const r = el.getBoundingClientRect(); if (r.bottom > innerHeight - (small() && (!phone() || root.classList.contains("ctl")) ? 280 : 190) && r.top < innerHeight + 400) scrollBy({ top: r.top - innerHeight * .4, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); } }
    }
    if (sec && follow) markPhrase(sec, w);
    if ($("seek") && document.activeElement !== $("seek")) $("seek").value = len() ? t / len() * 1000 : 0;
    if ($("t0")) { $("t0").textContent = clock(t); $("t1").textContent = clock(len()); }
  }
  const loop = () => { tick(); if (!audio.paused) requestAnimationFrame(loop); };
  audio.onplay = () => { paintPlay(); loop(); }; audio.onpause = paintPlay; audio.onseeked = tick;
  function finish() { if (ended || !cur) return; ended = true; const i = cur.list.findIndex(h => h.n === cur.n), h = cur.list[i + 1]; if (h) listen(h.n, cur.k, true); else { ended = false; paintPlay(); } }
  audio.onended = finish;
  audio.ontimeupdate = () => { if (cur?.e && audio.currentTime >= cur.e) tick(); };   // also ends on time in a hidden tab
  const startN = () => order()[0] || st.n || books.find(b => b.book === st.book).ns[0];

  // ---------- actions ----------
  const DO = {
    side() { setOpt("side", root.dataset.side === "rail" ? "full" : "rail"); frame(); },
    find, picker: () => picker(), cols: pickCols, books: () => $("picker").classList.remove("num"), close: e => e.closest("dialog").close(), retry: route,
    "drop-x": () => { $("drop").hidden = true; }, "menu-x": closeMenu, comp: () => toggleComp(), full: () => setFull(!root.classList.contains("full")),
    // Phone: one button plays and pauses. In a different book it starts what is on the page.
    tp: () => { if (cur && cur.k.slug === SLUG && cur.book === st.book) audio.paused ? audio.play().catch(() => {}) : audio.pause(); else if (cur && !audio.paused) audio.pause(); else listen(startN()); },
    spk() {
      const open = !root.classList.contains("ctl");
      if (open && $("player").hidden) player(`${NAME} ${startN()}`, voiceName(C));
      root.classList.toggle("ctl", open); paintPlay(); tick();
    },
    audio: () => $("player").hidden ? listen(startN()) : stop(), stop, pp: () => { if (cur) audio.paused ? audio.play().catch(() => {}) : audio.pause(); else if (st.page === "read" && !loading) listen(startN()); },
    b10: () => goTo(pos() - 10), f10: () => goTo(pos() + 10),
    rate(e) { const a = e.closest("#menu") ? opener : e; if (a !== e) closeMenu(); menu(a, [.75, 1, 1.25, 1.5, 1.75, 2].map(r => `<button class="mi pick" role="menuitemradio" aria-checked="${r === rate}" data-rate="${r}">${r}x</button>`).join("")); },
    narr(e) {
      const a = e.closest("#menu") ? opener : e; if (a !== e) closeMenu();
      const k = cur?.k || C, v = voiceOf(k), row = (id, t, sub) => `<button class="mi pick two" role="menuitemradio" aria-checked="${v === id}" data-narr="${id}"><span>${t}<small>${sub}</small></span></button>`;
      menu(a, row("ar", "Arabic", esc(k.en)) + (k.ua ? row("ur", "Urdu", `${k.ua.toLocaleString()} of ${k.count.toLocaleString()} hadith`) : `<p class="none">No Urdu audio for ${esc(k.en)} yet.</p>`));
    },
    follow(e) { follow = !follow; mem.set("follow", follow); e.innerHTML = follow ? I.follow : I.followOff; e.setAttribute("aria-pressed", follow); speaking(follow); tick(); },
    ver(e) { const c = +e.dataset.col, now = par ? par[c] : shown(ver); menu(e, Object.entries(VERS).filter(([k]) => has(k) && (!par || langs(k).length < 2)).map(([k, v]) => `<button class="mi" role="menuitemradio" aria-checked="${k === now}" data-ver="${k}" data-col="${c}">${v[1]}</button>`).join("")); },
    unpar(e) { const keepV = par[1 - +e.dataset.col]; ver = keepV; mem.set("ver", ver); setPar(null); },
    more(e) { menu(e, mi(I.par, par ? "Close parallel" : "Parallel", 'data-do="par"') + (small() ? mi(I.comp, "Companion", 'data-do="comp-m"') : mi(I.full, "Full screen", 'data-do="full-m"')) + mi(I.aa, "Settings", 'data-do="settings"') + (small() ? "" : mi(I.keys, "Keyboard shortcuts", 'data-do="keys"'))); },
    par() { closeMenu(); if (!par && C.langs.length < 2) return toast("This collection has no translation yet."); setPar(par ? null : ["ar", C.langs.includes("en") ? "en" : "ur"]); }, "comp-m"() { closeMenu(); toggleComp(true); }, "full-m"() { closeMenu(); setFull(true); },
    settings() { const a = opener; settings(a); }, keys() { closeMenu(); keysHelp(); },
    acct(e) { menu(e, `<a class="mi" href="#/library">${I.mark}Your library</a><a class="mi" href="#/help">${I.info}Help</a>${themes()}`); },
    hl(e) {
      const ns = order(), same = ns.every(n => hl[K(n)] === hl[K(ns[0])]) && hl[K(ns[0])];
      menu(e, `<div class="colors" role="group" aria-label="Highlight colour">${Object.entries(COLORS).map(([k, c]) => `<button style="background:${c}" data-color="${k}" aria-label="${same === k ? "Remove" : "Highlight"} ${k}" aria-pressed="${same === k}"></button>`).join("")}</div>`);
    },
    "card-more"(e) { menu(e, (order().length === 1 ? mi(I.cmp, "Compare", 'data-do="c-compare"') : "") + mi(I.share, "Share", 'data-do="c-share"')); },
    "c-compare"(e) { closeMenu(); DO.compare(e); }, "c-share"(e) { closeMenu(); DO.share(e); },
    mode() { mode = mode === "hadith" ? "book" : "hadith"; mem.set("mode", mode); reread(); },
    lang(e) { menu(e, [["en", "English"], ["ar", "العربية"], ["ur", "اردو"]].map(([k, t]) => `<button class="mi pick" role="menuitemradio" aria-checked="${k === ui}" data-ui="${k}" lang="${k}">${t}</button>`).join("")); },
    unsel() { closeMenu(); st.sel.clear(); paintCard(); }, listen() { listen(startN(), C, false, true); st.sel.clear(); paintCard(); }, copy: copySel, share: () => share(order()[0], refOf(order())),
    compare: () => { location.hash = `#/compare/${SLUG}/${order()[0]}`; },
    note() { st.tab = "notes"; toggleComp(true); panel(); $("noteT")?.focus(); $("card").hidden = true; },
    async "home-listen"() { const l = last(); try { const k = await openCol(l.c), b = k.books.find(x => x.book === l.b) || k.books[0], n = k.at.has(l.n) ? l.n : b.ns[0]; location.hash = readUrl(k.at.get(n).book, n, k.slug); listen(n, k); } catch { toast("This didn't load. Try again."); } },
  };
  document.addEventListener("click", e => {
    const t = e.target, b = t.closest("button,a");
    if (!t.closest("#menu") && !(opener && opener.contains(t))) closeMenu();
    if (!$("drop").hidden && !t.closest("#drop") && !t.closest('[data-do="find"]')) $("drop").hidden = true;
    if (t.matches("dialog")) return t.close();
    if (b) {
      const d = b.dataset;
      if (d.h) { const n = b.closest(".hadith").dataset.n; if (d.h !== "play" && d.h !== "save") { st.sel.clear(); st.sel.add(n); } return void H[d.h](n, b); }
      if (d.ui) { closeMenu(); return setUi(d.ui); }
      if (d.do) return void DO[d.do]?.(b);
      if (d.rate) { rate = +d.rate; audio.playbackRate = rate; mem.set("rate", rate); const x = $("player").querySelector('[data-do="rate"]'); closeMenu(); if (x) x.textContent = rate + "x"; return; }
      if (d.narr) {
        closeMenu(); const k = cur?.k || C, n = cur?.n || startN(); narr = d.narr; mem.set("narr", narr);
        if (cur) { audio.pause(); cur = null; }
        if (k.slug === SLUG && st.page === "read" && !seen().includes(narr)) {          // show the language that was chosen
          st.n = n;
          if (par) { par = [par[0], narr]; mem.set("par", par); } else { ver = narr === "ur" || seen().includes("ur") ? "arur" : "aren"; mem.set("ver", ver); }
          reread();
        }
        return void listen(n, k);
      }
      if (d.tab) { st.tab = d.tab; return panel(); }
      if (d.book) return void picker(+d.book, true);
      if (d.colOpen) return void picker(null, false, d.colOpen);
      if (d.opt) { setOpt(d.opt, b.value); b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); return; }
      if (d.ver) { closeMenu(); if (par) { const p = [...par]; p[+d.col] = d.ver; return setPar(p); } ver = d.ver; mem.set("ver", ver); return reread(); }
      if (d.openver) { par = null; mem.set("par", null); ver = d.openver; mem.set("ver", ver); location.hash = readUrl(bookOf(d.n).book, d.n); return; }
      if (d.color) { const ns = order(), off = ns.every(n => hl[K(n)] === d.color); ns.forEach(n => { const x = $("h" + n); if (off) { delete hl[K(n)]; delete x.dataset.hl; } else { hl[K(n)] = d.color; x.dataset.hl = d.color; x.style.setProperty("--hl", COLORS[d.color]); } }); mem.set("hl", hl); closeMenu(); return paintCard(); }
      if (d.copy) return void copy(d.copy, "Link copied");
      if (d.share) return share(d.share, `${NAME} ${d.share}`);
      if (d.play) return void listen(d.play);
      if (b.matches("a[href^='#/']")) {   // same address again still closes panels and goes there
        $("drop").hidden = true; ["picker", "modal"].forEach(x => $(x).open && $(x).close());
        if (b.getAttribute("href") === location.hash) { e.preventDefault(); route(); }
      }
      return;
    }
    const sec = t.closest(".hadith");
    // Tap a word of the hadith being recited: the recitation goes to that word. (Its number still selects it.)
    const word = sec && sec === secOf() && cur.synced && t.closest(".w"), spoken = word && word.closest(".v.speak");
    if (spoken && !String(getSelection())) { if (seekWord(+word.dataset.i)) return; }
    if (sec && !byHadith() && t.closest(".c, .v sup") && !String(getSelection())) { const n = sec.dataset.n; st.sel.has(n) ? st.sel.delete(n) : st.sel.add(n); paintCard(); }
  });
  document.addEventListener("submit", e => {
    const f = e.target.dataset.form; if (!f) return; e.preventDefault();
    const q = e.target.querySelector("input").value.trim(); if (!q) return;
    const first = f === "find" && $("hits").querySelector(".hit");
    const to = first ? first.getAttribute("href") : `#/search/${encodeURIComponent(q)}`;
    $("drop").hidden = true; if (to === location.hash) route(); else location.hash = to;
  });
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "fq") suggest();
    else if (t.id === "seek" && cur) goTo(t.value / 1000 * len());
    else if (t.id === "noteT") { if (t.value.trim()) notes[t.dataset.n] = t.value; else delete notes[t.dataset.n]; mem.set("notes", notes); }
    else if (t.id === "numsT") { mem.set("nums", t.checked); root.classList.toggle("nonum", !t.checked); }
    else if (t.id === "keysT") mem.set("keys", t.checked);
  });
  document.addEventListener("change", e => { if (e.target.id === "arfS") { arKey = e.target.value; mem.set("arf", arKey); arFont(arKey); } if (e.target.id === "seek") e.target.blur(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (document.querySelector("dialog[open]")) return;
      if (!$("menu").hidden) { const o = opener; closeMenu(); o?.focus(); } else if (!$("drop").hidden) $("drop").hidden = true;
      else if (st.sel.size) DO.unsel(); else if (root.classList.contains("full")) setFull(false); else if (st.sheet) toggleComp(false);
      return;
    }
    if (!mem.get("keys", true) || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input,textarea") || document.querySelector("dialog[open]")) return;
    const k = e.key, R = st.page === "read";
    if (k === "/") { e.preventDefault(); find(); } else if (k === "?") keysHelp(); else if (k === "b") { e.preventDefault(); picker(); }
    else if (k === "f" && R && !small()) setFull(!root.classList.contains("full")); else if (k === "c" && R) toggleComp();
    else if (k === " " && cur && !e.target.closest("button,a")) { e.preventDefault(); DO.pp(); }
    else if (R && (k === "ArrowRight" || k === "ArrowLeft")) main.querySelector(k === "ArrowRight" ? ".nav.next" : ".nav.prev")?.click();
  });
  let wasSmall = small();
  // Text can move at any time (window size, font, text size, settings), even while paused: keep the line on its phrase.
  new ResizeObserver(() => tick()).observe(main);
  addEventListener("resize", () => { closeMenu(); tick(); if (!$("card").hidden) paintCard(); if (small() !== wasSmall) { wasSmall = small(); st.sheet = false; frame(); } });
  addEventListener("hashchange", route);
  json("/d/collections.json").then(async d => {
    d.forEach(c => { c.en0 = c.en; if (ui !== "en") c.en = c.ar; });
    cols = d; bySlug = Object.fromEntries(d.map(c => [c.slug, c]));
    if (mem.get("recentUi", "en") !== ui) {      // recent book names in the new language
      await Promise.all(recent.filter(x => bySlug[x.c]).map(x => openCol(x.c).then(k => { x.t = titleIn(k, x.b); }).catch(() => {})));
      mem.set("recent", recent); mem.set("recentUi", ui);
    }
    route();
  }).catch(e => { console.error(e); main.innerHTML = `<div class="page"><p class="state">hadith.to didn't load. Check your connection and refresh the page.</p></div>`; });
})();
