// hadith.to reader. Collection > book > hadith. Data is made by scripts/build-app-data.mjs.
// Stored Arabic is shown token by token and never edited; only the spaces between tokens are set here.
// data.js: the site's own matchArabicTokens / normalizeArabicWord and the book names, copied unchanged.
(() => {
  const $ = id => document.getElementById(id), root = document.documentElement, main = $("main");
  const CDN = "https://cdn.hadith.to", MEDIA = location.origin + "/audio";
  // The open collection. use(slug) sets all of these together.
  let C = null, SLUG = "", NAME = "", SHORT = "", cols = [], bySlug = {};
  // Interface language. Labels come from lang.js; collection and book names come only from the data.
  let ui = "en"; try { ui = JSON.parse(localStorage.getItem("app:ui")) || "en"; } catch {}
  if (!["en", "ar", "ur"].includes(ui)) ui = "en";
  root.lang = ui; root.dir = ui === "en" ? "ltr" : "rtl"; root.dataset.ui = ui;
  const site = (n, c = SLUG) => c === "shamail" ? "https://hadith.to/shamail/" : `https://hadith.to/${c}/${n}`;
  const ED="/ed";
  const VERS = { aren: ["AR + EN", "Arabic and English"], ar: ["AR", "Arabic"], en: ["EN", "English"], arur: ["AR + UR", "Arabic and Urdu"], ur: ["UR", "Urdu"] };
  // Arabic fonts: [family, size adjustment]. Only the chosen one is downloaded.
  const ARF = { scheherazade: ["Scheherazade New", 1, "Scheherazade"], amiri: ["Amiri", .95, "Amiri"], naskh: ["Noto Naskh Arabic", .85, "Noto Naskh"], lateef: ["Lateef", 1.25, "Lateef"],
    harmattan: ["Harmattan", 1.05, "Harmattan"], ruqaa: ["Aref Ruqaa", .95, "Aref Ruqaa"], markazi: ["Markazi Text", 1.1, "Markazi"], sans: ["Noto Sans Arabic", .82, "Noto Sans"] };
  function arFont(k) {
    const [f, z] = ARF[k] || ARF.scheherazade;
    root.style.setProperty("--ar", `"${f}","Scheherazade New",serif`); root.style.setProperty("--ar-scale", z);
  }
  const COLORS = { yellow: "#fffe00", green: "#5dff79", blue: "#00d6ff", orange: "#ffc66f", pink: "#ff95ef" };
  // [English, Arabic, Urdu]. The Urdu menu searches with the Arabic word, because the search index is Arabic and English.
  const TOPICS = [["Anger", "الغضب", "غصہ"], ["Patience", "الصبر", "صبر"], ["Mercy", "الرحمة", "رحمت"], ["Forgiveness", "المغفرة", "مغفرت"], ["Parents", "الوالدين", "والدین"], ["Neighbor", "الجار", "پڑوسی"], ["Marriage", "النكاح", "نکاح"], ["Charity", "الصدقة", "صدقہ"], ["Prayer", "الصلاة", "نماز"], ["Knowledge", "العلم", "علم"], ["Illness", "المرض", "بیماری"], ["Paradise", "الجنة", "جنت"]];
  const s = (d, f) => `<svg viewBox="0 0 24 24" aria-hidden="true"${f ? ' class="f"' : ""}>${d}</svg>`;
  // hadith.to icons: thin lines, sharp corners, built from arches, straight lines, circles and the diamond.
  const I = {
    home: s('<path d="M5 21V10.5a7 7 0 0 1 14 0V21zM10 21v-5h4v5"/>'),
    glossWord: s('<path d="M4 5h16M6 9h12M4 14h6m4 0h6M4 18h4m6 0h4"/>'),
    sync: s('<path d="M20 10a8 8 0 0 0-14-3L4 9m0-5v5h5m-5 5a8 8 0 0 0 14 3l2-2m0 5v-5h-5"/>'),
    collectionGrid: s('<rect x="3.5" y="4" width="7" height="7" rx="1.3"/><rect x="13.5" y="4" width="7" height="7" rx="1.3"/><rect x="3.5" y="14" width="7" height="7" rx="1.3"/><rect x="13.5" y="14" width="7" height="7" rx="1.3"/>'),
    book: s('<path d="M3 5.5l9 2 9-2v13l-9 2-9-2zM12 7.5v13"/>'),
    sun: s('<path d="M3 17.5h18M6.5 17.5a5.5 5.5 0 0 1 11 0M12 5.5v3M4.8 9.8l2 2M19.2 9.8l-2 2M9 21h6"/>'),
    search: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>'),
    head: s('<path d="M4 10.5v3M8 8v8M12 5v14M16 8v8M20 10.5v3"/>'),
    comp: s('<path d="M3 4.5h18v15H3zM15 4.5v15M17.5 8.5h1M17.5 11.5h1"/>'),
    more: s('<path d="M5 10.4L6.6 12 5 13.6 3.4 12zM12 10.4l1.6 1.6-1.6 1.6-1.6-1.6zM19 10.4l1.6 1.6-1.6 1.6-1.6-1.6z"/>', 1),
    user: s('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20.5a7 7 0 0 1 14 0"/>'),
    x: s('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    left: s('<path d="M14.5 5.5L8 12l6.5 6.5"/>'), right: s('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
    par: s('<path d="M3 5h7.5v14H3zM13.5 5H21v14h-7.5z"/>'),
    full: s('<path d="M4 9.5V4h5.5M14.5 4H20v5.5M20 14.5V20h-5.5M9.5 20H4v-5.5"/>'),
    aa: s('<path d="M2.5 19L8 5l5.5 14M4.6 14h6.8M14 19l3.5-9 3.5 9M15.3 16h4.4"/>'),
    keys: s('<path d="M2.5 6.5h19v11h-19zM6 10h1M9.5 10h1M13 10h1M16.5 10h1M8 14h8"/>'),
    play: s('<path d="M7.5 4.5v15L19.5 12z"/>', 1), pause: s('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>', 1),
    note: s('<path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM14 7l3 3"/>'),
    cmp: s('<path d="M4 4h11v13H4zM19 8v12H9"/>'),
    copy: s('<path d="M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4"/>'),
    share: s('<path d="M12 3.5v11M7.5 8L12 3.5 16.5 8M5 11.5v9h14v-9"/>'),
    info: s('<path d="M12 2.8L21.2 12 12 21.2 2.8 12z"/><path d="M12 11v5M12 8v.6"/>'),
    follow: s('<path d="M9 6h11M9 10h11M9 14h11M9 18h11M4 5v6" />'),
    followOff: s('<path d="M9 6h11M9 10h11M9 14h11M9 18h11M4 5v6M3.5 3.5l17 17"/>'),
    vol: s('<path d="M5 10.5v3M9 8v8M13 5v14M17 8v8"/>'),
    dots: s('<path d="M5.5 10.6L6.9 12l-1.4 1.4L4.1 12zM12 10.6l1.4 1.4-1.4 1.4-1.4-1.4zM18.5 10.6l1.4 1.4-1.4 1.4-1.4-1.4z"/>', 1),
    voice: s('<circle cx="9" cy="8" r="3.5"/><path d="M3 20.5a6 6 0 0 1 12 0M17 6v4M20 4.5v7"/>'),
    back10: s('<path d="M12 5.2a7.6 7.6 0 1 1-7.3 5.5M12.3 2.2l-3 3 3 3"/><text x="12.2" y="15.6" text-anchor="middle">10</text>'),
    fwd10: s('<path d="M12 5.2a7.6 7.6 0 1 0 7.3 5.5M11.7 2.2l3 3-3 3"/><text x="11.8" y="15.6" text-anchor="middle">10</text>'),
    globe: s('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 2.6 3.8 5.6 3.8 9s-1 6.4-3.8 9c-2.8-2.6-3.8-5.6-3.8-9s1-6.4 3.8-9z"/>'),
    cards: s('<path d="M4 4.5h16v6H4zM4 13.5h16v6H4z"/>'),
    lines: s('<path d="M5 6h14M5 10h14M5 14h14M5 18h9"/>'),
    mark: s('<path d="M6.5 3.5h11v17L12 16.5l-5.5 4z"/>'),
  };
  const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem("app:" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("app:" + k, JSON.stringify(v)); } catch {} } };
  const json = async u => { const p = window.PRE?.[u]; if (p) { delete window.PRE[u]; try { return await p; } catch {} } const r = await fetch(u); if (!r.ok) throw Error(r.status + " " + u); return r.json(); };
  const keep = fn => { const m = new Map(); return k => { if (!m.has(k)) m.set(k, fn(k).catch(e => { m.delete(k); throw e; })); return m.get(k); }; };
  const ic = (icon, label, attr = "", cls = "") => `<button class="ic ${cls}" aria-label="${label}" data-tip="${label}" ${attr}>${icon}</button>`;
  const closeB = attr => `<button class="ic plain" aria-label="Close" ${attr}>${I.x}</button>`;
  let toastT; const toast = t => { $("toast").textContent = t; $("toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $("toast").hidden = true, 2400); };

  // ---------- data ----------
  let books = [];
  const unpack = t => t.split(",").flatMap(x => { const m = x.match(/^(\d+)-(\d+)$/); return m ? Array.from({ length: m[2] - m[1] + 1 }, (_, i) => String(+m[1] + i)) : [x]; });
  const SRCNAMES = {"riyad": {"1": "The Book of Miscellany", "2": "The Book of Good Manners", "3": "The Book About the Etiquette of Eating", "4": "The Book of Dress", "5": "The Book of the Etiquette of Sleeping, Lying and Sitting etc", "6": "The Book of Greetings", "7": "The Book of Visiting the Sick", "8": "The Book of Etiquette of Traveling", "9": "The Book of Virtues", "10": "The Book of I'tikaf", "11": "The Book of Hajj", "12": "The Book of Jihad", "13": "The Book of Knowledge", "14": "The Book of Praise and Gratitude to Allah", "15": "The Book of Supplicating Allah to Exalt the Mention of Allah's Messenger", "16": "The Book of the Remembrance of Allah", "17": "The Book of Du'a (Supplications)", "18": "The Book of the Prohibited actions", "19": "The Book of Miscellaneous ahadith of Significant Values", "20": "The Book of Forgiveness"}};
  const GROUPS = {"Musnad of the Rightly-Guided Caliphs": "مسند الخلفاء الراشدين", "Musnad of the Remaining of the Ten Promised Paradise": "مسند العشرة المبشرين بالجنة", "Musnad of the Companions After the Ten": "مسند الصحابة بعد العشرة", "Musnad of the People of the House (Ahl al-Bayt)": "مسند أهل البيت", "From the Musnad of Banu Hashim": "من مسند بني هاشم", "Musnad of the Companions Who Narrated Most": "مسند المكثرين من الصحابة", "Musnad of the Meccans": "مسند المكيين", "Musnad of the Medinans": "مسند المدنيين", "Musnad of the Levantines (Ahl al-Sham)": "مسند الشاميين", "Continuation of the Musnad of the Kufans": "تتمة مسند الكوفيين", "The Beginning of the Musnad of the Kufans": "أول مسند الكوفيين", "Musnad of the Ansar": "مسند الأنصار", "The Beginning of the Musnad of the Basrans": "أول مسند البصريين", "Musnad of the Women": "مسند النساء", "From the Musnad of the Tribes": "من مسند القبائل"};
  const AINAMES = {"shamail": {"en": {"1": "The Physical Appearance of the Messenger of Allah ﷺ", "2": "The Seal of Prophethood", "3": "The Hair of the Messenger of Allah ﷺ", "4": "The Combing of the Hair of the Messenger of Allah ﷺ", "5": "The Grey Hair of the Messenger of Allah ﷺ", "6": "The Hair Dye of the Messenger of Allah ﷺ", "7": "The Kohl of the Messenger of Allah ﷺ", "8": "The Clothing of the Messenger of Allah ﷺ", "9": "The Living of the Messenger of Allah ﷺ", "10": "The Leather Socks (Khuff) of the Messenger of Allah ﷺ", "11": "The Sandals of the Messenger of Allah ﷺ", "12": "The Ring of the Messenger of Allah ﷺ", "13": "The Prophet ﷺ Wearing His Ring on His Right Hand", "14": "The Sword of the Messenger of Allah ﷺ", "15": "The Armour of the Messenger of Allah ﷺ", "16": "The Helmet of the Messenger of Allah ﷺ", "17": "The Turban of the Messenger of Allah ﷺ", "18": "The Lower Garment (Izar) of the Messenger of Allah ﷺ", "19": "The Walk of the Messenger of Allah ﷺ", "20": "The Head Covering of the Messenger of Allah ﷺ", "21": "The Sitting of the Messenger of Allah ﷺ", "22": "The Cushion of the Messenger of Allah ﷺ", "23": "The Reclining of the Messenger of Allah ﷺ", "24": "How the Messenger of Allah ﷺ Ate", "25": "The Bread of the Messenger of Allah ﷺ", "26": "The Condiments of the Messenger of Allah ﷺ", "27": "The Wudu of the Messenger of Allah ﷺ at Mealtimes", "28": "What the Messenger of Allah ﷺ Said Before and After Eating", "29": "The Cup of the Messenger of Allah ﷺ", "30": "The Fruit of the Messenger of Allah ﷺ", "31": "The Drink of the Messenger of Allah ﷺ", "32": "How the Messenger of Allah ﷺ Drank", "33": "The Use of Perfume by the Messenger of Allah ﷺ", "34": "How the Messenger of Allah ﷺ Spoke", "35": "The Laughter of the Messenger of Allah ﷺ", "36": "The Joking of the Messenger of Allah ﷺ", "37": "What the Messenger of Allah ﷺ Said about Poetry", "38": "The Night Conversations of the Messenger of Allah ﷺ", "39": "The Hadith of Umm Zar'", "40": "The Sleep of the Messenger of Allah ﷺ", "41": "The Worship of the Messenger of Allah ﷺ", "42": "The Duha Prayer", "43": "Voluntary Prayer at Home", "44": "The Fasting of the Messenger of Allah ﷺ", "45": "The Recitation of the Messenger of Allah ﷺ", "46": "The Weeping of the Messenger of Allah ﷺ", "47": "The Bedding of the Messenger of Allah ﷺ", "48": "The Humility of the Messenger of Allah ﷺ", "49": "The Character of the Messenger of Allah ﷺ", "50": "The Modesty of the Messenger of Allah ﷺ", "51": "The Cupping of the Messenger of Allah ﷺ", "52": "The Names of the Messenger of Allah ﷺ", "53": "The Living of the Prophet ﷺ", "54": "The Age of the Messenger of Allah ﷺ", "55": "The Death of the Messenger of Allah ﷺ", "56": "The Inheritance of the Messenger of Allah ﷺ", "57": "Seeing the Messenger of Allah ﷺ in a Dream"}, "ar": {}}, "bulugh-al-maram": {"en": {"1": "Book of Purification", "2": "Book of Prayer (1/2)", "3": "Book of Prayer (2/2)", "4": "Book of Funerals", "5": "Book of Zakat", "6": "Book of Fasting", "7": "Book of Hajj", "8": "Book of Sales", "9": "Book of Marriage", "10": "Book of Divorce", "11": "Book of Crimes", "12": "Book of Prescribed Punishments (Hudud)", "13": "Book of Jihad", "14": "Book of Foods", "15": "Book of Oaths and Vows", "16": "Book of Judgements", "17": "Book of Freeing Slaves", "18": "The Comprehensive Book"}, "ar": {}}, "al-adab-al-mufrad": {"en": {}, "ar": {"1": "الأحاديث من 1 إلى 100", "2": "الأحاديث من 101 إلى 199", "3": "الأحاديث من 200 إلى 299", "4": "الأحاديث من 300 إلى 397", "5": "الأحاديث من 398 إلى 495", "6": "الأحاديث من 496 إلى 595", "7": "الأحاديث من 596 إلى 687", "8": "الأحاديث من 688 إلى 783", "9": "الأحاديث من 784 إلى 882", "10": "الأحاديث من 883 إلى 981", "11": "الأحاديث من 982 إلى 1080", "12": "الأحاديث من 1081 إلى 1178", "13": "الأحاديث من 1179 إلى 1278", "14": "الأحاديث من 1279 إلى 1322"}}, "mishkat": {"en": {}, "ar": {"24": "كتاب الآداب", "25": "كتاب الرقاق", "26": "كتاب الفتن", "28": "كتاب الفضائل والشمائل", "27": "كتاب أحوال القيامة وبدء الخلق", "29": "كتاب المناقب"}}, "darimi": {"en": {"1": "Introduction (1/3)", "2": "Introduction (2/3)", "3": "Introduction (3/3)", "4": "1 - Book of Purification (1/2)", "5": "1 - Book of Purification (2/2)", "6": "2 - Book of Prayer (1/2)", "7": "2 - Book of Prayer (2/2)", "8": "Chapters on the Two Eids", "9": "3 - From the Book of Zakat", "10": "4 - From the Book of Fasting", "11": "5 - From the Book of Hajj Rites", "12": "6 - From the Book of Sacrifices", "13": "7 - From the Book of Hunting", "14": "8 - From the Book of Foods", "15": "9 - From the Book of Drinks", "16": "10 - From the Book of Dreams", "17": "11 - From the Book of Marriage", "18": "12 - From the Book of Divorce", "19": "13 - From the Book of Prescribed Punishments (Hudud)", "20": "14 - From the Book of Vows and Oaths", "21": "15 - From the Book of Blood Money (Diyat)", "22": "16 - Book of Jihad", "23": "17 - From the Book of Military Expeditions (Siyar)", "24": "18 - From the Book of Sales", "25": "19 - From the Book of Seeking Permission", "26": "20 - From the Book of Softening of Hearts", "27": "21 - From the Book of Inheritance (1/2)", "28": "21 - From the Book of Inheritance (2/2)", "29": "22 - From the Book of Wills", "30": "23 - From the Book of the Virtues of the Quran"}, "ar": {}}, "nawawi40": {"en": {}, "ar": {"1": "الأربعون النووية"}}, "al-lulu-wal-marjan": {"en": {"1": "Introduction", "2": "Book of Faith", "3": "Book of Purification", "4": "Book of Menstruation", "5": "Book of Prayer", "6": "Book of Mosques and Places of Prayer", "7": "Book of the Prayer of Travellers and Shortening It", "8": "Book of Friday Prayer", "9": "Book of the Two Eid Prayers", "10": "Book of the Prayer for Rain", "11": "Book of the Eclipse Prayer", "12": "Book of Funerals", "13": "Book of Zakat", "14": "Book of Fasting", "15": "Book of Retreat in the Mosque (I'tikaf)", "16": "Book of Hajj", "17": "Book of Marriage", "18": "Book of Breastfeeding", "19": "Book of Divorce", "20": "Book of Li'an (Oath of Condemnation)", "21": "Book of Freeing Slaves", "22": "Book of Sales", "23": "Book of Sharecropping (Musaqah)", "24": "Book of Inheritance", "25": "Book of Gifts", "26": "Book of Wills", "27": "Book of Vows", "28": "Book of Oaths", "29": "Book of Qasamah (Collective Oaths)", "30": "Book of Prescribed Punishments (Hudud)", "31": "Book of Judgements", "32": "Book of Lost Property", "33": "Book of Jihad", "34": "The Letter of the Prophet ﷺ to Heraclius Inviting Him to Islam", "35": "Book of Government", "36": "Book of Hunting and Slaughter, and Animals that May Be Eaten", "37": "Book of Sacrifices", "38": "Book of Drinks", "39": "Book of Clothing and Adornment", "40": "Book of Manners", "41": "Book of Greetings", "42": "Book of Wording, from Manners and Other Matters", "43": "Book of Poetry", "44": "Book of Dreams", "45": "Book of Virtues", "46": "Book of the Virtues of the Companions", "47": "Book of Righteousness, Keeping Ties, and Manners", "48": "Book of Divine Decree", "49": "Book of Knowledge", "50": "Book of Remembrance, Supplication, Repentance and Seeking Forgiveness", "51": "Book of Repentance", "52": "Book of the Traits of the Hypocrites and Rulings on Them", "53": "Book of Paradise, Its Delights and Its People", "54": "Book of Tribulations and the Signs of the Hour", "55": "Book of Asceticism and Softening of Hearts", "56": "Book of Tafsir"}, "ar": {}}, "al-muntaqa-ibn-al-jarud": {"en": {"1": "Introduction", "2": "Book of Prayer", "3": "Book of Zakat", "4": "Book of Fasting", "5": "Book of Hajj Rites", "6": "Book of Funerals", "7": "Book of Sales and Trade", "8": "Book of Marriage", "9": "Book of Divorce (1/2)", "10": "Book of Divorce (2/2)"}, "ar": {}}, "shahwaliullah40": {"en": {}, "ar": {}}, "musnad-ahmad": {"en": {}, "ar": {"1": "مسند أبي بكر الصديق رضي الله عنه", "2": "مسند عمر بن الخطاب رضي الله عنه، الجزء الأول", "3": "مسند عمر بن الخطاب رضي الله عنه، الجزء الثاني", "4": "مسند الخلفاء الراشدين", "5": "مسند عثمان بن عفان رضي الله عنه", "6": "مسند علي بن أبي طالب رضي الله عنه، الجزء الأول", "7": "مسند علي بن أبي طالب رضي الله عنه، الجزء الثاني", "8": "مسند علي بن أبي طالب رضي الله عنه، الجزء الثالث", "10": "مسند أبي إسحاق سعد بن أبي وقاص رضي الله عنه", "11": "مسند سعيد بن زيد بن عمرو بن نفيل رضي الله عنه", "12": "مسند عبد الرحمن بن عوف الزهري رضي الله عنه وغيره", "13": "مسند عبد الرحمن بن أبي بكر رضي الله عنه وغيره", "14": "مسند الحسن بن علي بن أبي طالب رضي الله عنه وغيره", "15": "مسند العباس بن عبد المطلب رضي الله عنه", "16": "مسند الفضل بن عباس رضي الله عنه وغيره", "18": "مسند عبد الله بن العباس بن عبد المطلب رضي الله عنه، الجزء الثاني", "19": "مسند عبد الله بن العباس بن عبد المطلب رضي الله عنه، الجزء الثالث", "20": "مسند عبد الله بن العباس بن عبد المطلب رضي الله عنه، الجزء الرابع", "21": "مسند عبد الله بن العباس بن عبد المطلب رضي الله عنه، الجزء الخامس", "22": "مسند عبد الله بن العباس بن عبد المطلب رضي الله عنه، الجزء السادس", "23": "مسند عبد الله بن مسعود رضي الله عنه، الجزء الأول", "24": "مسند عبد الله بن مسعود رضي الله عنه، الجزء الثاني", "25": "مسند عبد الله بن مسعود رضي الله عنه، الجزء الثالث", "26": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء الأول", "27": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء الثاني", "28": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء الثالث", "29": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء الرابع", "30": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء الخامس", "31": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء السادس", "32": "مسند عبد الله بن عمر بن الخطاب رضي الله عنه، الجزء السابع", "34": "مسند عبد الله بن عمرو بن العاص رضي الله عنه، الجزء الثاني", "35": "مسند عبد الله بن عمرو بن العاص رضي الله عنه، الجزء الثالث، وغيره", "36": "مسند أبي هريرة رضي الله عنه، الجزء الأول", "37": "مسند أبي هريرة رضي الله عنه، الجزء الثاني", "38": "مسند أبي هريرة رضي الله عنه، الجزء الثالث", "39": "مسند أبي هريرة رضي الله عنه، الجزء الرابع", "40": "مسند أبي هريرة رضي الله عنه، الجزء الخامس", "41": "مسند أبي هريرة رضي الله عنه، الجزء السادس", "42": "مسند أبي هريرة رضي الله عنه، الجزء السابع", "43": "مسند أبي هريرة رضي الله عنه، الجزء الثامن", "44": "مسند أبي هريرة رضي الله عنه، الجزء التاسع", "45": "مسند أبي هريرة رضي الله عنه، الجزء العاشر", "46": "مسند أبي هريرة رضي الله عنه، الجزء الحادي عشر", "47": "مسند أبي هريرة رضي الله عنه، الجزء الثاني عشر", "48": "مسند أبي هريرة رضي الله عنه، الجزء الثالث عشر", "49": "مسند أبي سعيد الخدري رضي الله عنه، الجزء الأول", "50": "مسند أبي سعيد الخدري رضي الله عنه، الجزء الثاني", "51": "مسند أبي سعيد الخدري رضي الله عنه، الجزء الثالث", "52": "مسند أبي سعيد الخدري رضي الله عنه، الجزء الرابع", "53": "مسند أنس بن مالك رضي الله عنه، الجزء الأول", "54": "مسند أنس بن مالك رضي الله عنه، الجزء الثاني", "55": "مسند أنس بن مالك رضي الله عنه، الجزء الثالث", "56": "مسند أنس بن مالك رضي الله عنه، الجزء الرابع", "57": "مسند أنس بن مالك رضي الله عنه، الجزء الخامس", "58": "مسند أنس بن مالك رضي الله عنه، الجزء السادس", "59": "مسند أنس بن مالك رضي الله عنه، الجزء السابع", "60": "مسند أنس بن مالك رضي الله عنه، الجزء الثامن", "61": "مسند جابر بن عبد الله رضي الله عنه، الجزء الأول", "62": "مسند جابر بن عبد الله رضي الله عنه، الجزء الثاني", "63": "مسند جابر بن عبد الله رضي الله عنه، الجزء الثالث", "64": "مسند جابر بن عبد الله رضي الله عنه، الجزء الرابع", "66": "مسند عبد الرحمن بن أبزى الخزاعي رضي الله عنه وغيره", "67": "مسند قدامة بن عبد الله بن عمار رضي الله عنه وغيره", "69": "مسند أبي فاطمة وغيره", "70": "مسند الأسود بن سريع وغيره", "71": "مسند معاذ بن أنس الجهني وغيره", "72": "مسند عبد الرحمن بن شبل وغيره", "73": "مسند السائب بن يزيد وغيره", "74": "مسند كعب بن مالك الأنصاري وغيره", "75": "مسند رافع بن خديج وغيره", "76": "مسند معن بن يزيد السلمي وغيره", "78": "مسند سهل بن حنيف وغيره", "79": "مسند شداد بن الهاد وغيره", "80": "مسند سهل بن أبي حثمة رضي الله عنه وغيره", "81": "مسند عقبة بن الحارث رضي الله عنه وغيره", "82": "مسند العباس بن مرداس السلمي وغيره", "83": "مسند عثمان بن أبي العاص الثقفي وغيره", "86": "مسند يوسف بن عبد الله بن سلام رضي الله عنه وغيره", "87": "مسند عبد الله بن زيد بن عاصم المازني وغيره", "88": "مسند أبي بردة بن نيار وغيره", "89": "مسند ابن الأكوع وغيره", "90": "مسند السائب بن خلاد وغيره", "91": "مسند المدنيين", "93": "مسند أسد بن كرز وغيره", "94": "مسند أبي حسن المازني وغيره", "96": "مسند عبد الله بن مغفل المزني رضي الله عنه وغيره", "97": "مسند خالد بن الوليد رضي الله عنه وغيره", "98": "مسند معاوية بن أبي سفيان", "99": "مسند تميم الداري رضي الله عنه وغيره", "100": "مسند رويفع بن ثابت الأنصاري رضي الله عنه وغيره", "101": "مسند زيد بن خالد الجهني رضي الله عنه", "102": "مسند أبي مسعود البدري الأنصاري رضي الله عنه", "103": "مسند شداد بن أوس رضي الله عنه وغيره", "104": "مسند المقدام بن معديكرب رضي الله عنه وغيره", "106": "مسند رافع بن خديج رضي الله عنه", "107": "مسند عقبة بن عامر الجهني رضي الله عنه", "108": "مسند حبيب بن مسلمة الفهري رضي الله عنه وغيره", "109": "مسند خرشة بن الحارث رضي الله عنه وغيره", "110": "مسند سراقة بن مالك بن جعشم رضي الله عنه وغيره", "111": "مسند عتبة بن عبد السلمي رضي الله عنه وغيره", "112": "مسند عبد الله بن بسر المازني رضي الله عنه وغيره", "113": "مسند أبي ثعلبة الخشني رضي الله عنه وغيره", "114": "مسند عقبة بن عامر الجهني رضي الله عنه وغيره", "115": "مسند الأغر المزني رضي الله عنه وغيره", "116": "مسند عثمان بن أبي العاص رضي الله عنه وغيره", "117": "مسند الشريد بن سويد الثقفي رضي الله عنه", "119": "مسند وابصة بن معبد الأسدي رضي الله عنه وغيره", "121": "مسند صفوان بن عسال المرادي رضي الله عنه وغيره", "122": "مسند المغيرة بن شعبة رضي الله عنه", "123": "مسند عدي بن حاتم الطائي رضي الله عنه وغيره", "124": "مسند عروة بن مضرس الطائي رضي الله عنه وغيره", "125": "مسند النعمان بن بشير رضي الله عنه", "126": "مسند أسامة بن شريك رضي الله عنه وغيره", "127": "مسند البراء بن عازب رضي الله عنه", "128": "مسند أبي السنابل بن بعكك رضي الله عنه وغيره", "129": "مسند عبد الرحمن بن يعمر رضي الله عنه وغيره", "130": "مسند طارق بن شهاب رضي الله عنه وغيره", "133": "مسند العلاء بن الحضرمي وغيره", "134": "مسند أنس بن مالك رضي الله عنه", "135": "مسند عياش بن أبي ربيعة رضي الله عنه وغيره", "136": "مسند عبد الله بن أبي أوفى رضي الله عنه", "137": "مسند جرير بن عبد الله رضي الله عنه", "138": "مسند زيد بن أرقم رضي الله عنه", "139": "مسند النعمان بن بشير رضي الله عنه وغيره", "140": "مسند عبد الله بن أبي أوفى رضي الله عنه", "141": "مسند أبي قتادة الأنصاري رضي الله عنه", "142": "مسند عطية القرظي رضي الله عنه وغيره", "144": "مسند أبي موسى الأشعري رضي الله عنه", "145": "مسند أبي برزة الأسلمي رضي الله عنه", "146": "مسند عمران بن حصين رضي الله عنه", "147": "مسند معاوية بن حيدة رضي الله عنه وغيره", "148": "مسند سلمة بن المحبق رضي الله عنه وغيره", "149": "مسند سمرة بن جندب رضي الله عنه", "150": "مسند عرفجة بن أسعد وغيره", "152": "مسند أبي بكرة نفيع بن الحارث بن كلدة", "153": "مسند العلاء بن الحضرمي وغيره", "156": "حديث رجل من أصحاب النبي ﷺ لم يسم وغيره", "158": "مسند جابر بن سمرة رضي الله عنه", "159": "مسند خباب بن الأرت رضي الله عنه وغيره", "160": "مسند أبي المنذر أبي بن كعب رضي الله عنه وغيره", "164": "مسند أبي ذر الغفاري رضي الله عنه", "165": "مسند زيد بن ثابت رضي الله عنه", "166": "مسند زيد بن خالد الجهني رضي الله عنه", "167": "مسند أبي الدرداء رضي الله عنه", "172": "مسند معاذ بن جبل رضي الله عنه", "174": "مسند أبي هند الداري رضي الله عنه وغيره", "176": "مسند سعد بن عبادة رضي الله عنه وغيره", "178": "مسند أبي قتادة الأنصاري رضي الله عنه", "179": "مسند عطية القرظي رضي الله عنه وغيره", "180": "مسند عبادة بن الصامت رضي الله عنه", "182": "مسند أبي زيد عمرو بن أخطب رضي الله عنه وغيره", "183": "مسند بريدة الأسلمي رضي الله عنه", "186": "مسند حذيفة بن اليمان رضي الله عنه", "188": "مسند أبي أيوب الأنصاري رضي الله عنه", "190": "مسند عبد الله بن ثعلبة بن صعير رضي الله عنه وغيره", "191": "مسند سلمان الفارسي رضي الله عنه وغيره", "192": "مسند معاوية بن الحكم السلمي رضي الله عنه وغيره", "193": "مسند المقداد بن الأسود رضي الله عنه وغيره", "194": "مسند أبي رافع رضي الله عنه وغيره", "195": "مسند بلال رضي الله عنه وغيره", "196": "مسند فضالة بن عبيد الأنصاري", "197": "مسند عوف بن مالك الأشجعي الأنصاري رضي الله عنه", "198": "مسند عائشة رضي الله عنها، الجزء الأول", "199": "مسند عائشة رضي الله عنها، الجزء الثاني", "201": "تتمة مسند السيدة عائشة رضي الله عنها، الجزء الثاني", "202": "تتمة مسند السيدة عائشة رضي الله عنها، الجزء الثالث", "203": "تتمة مسند السيدة عائشة رضي الله عنها، الجزء الرابع", "204": "تتمة مسند السيدة عائشة رضي الله عنها، الجزء الخامس", "205": "تتمة مسند السيدة عائشة رضي الله عنها، الجزء السادس", "206": "تتمة مسند السيدة عائشة رضي الله عنها، الجزء السابع", "207": "مسند السيدة فاطمة رضي الله عنها وغيرها", "208": "مسند أم سلمة رضي الله عنها", "210": "مسند ميمونة بنت الحارث الهلالية", "211": "مسند أم المؤمنين صفية رضي الله عنها وغيرها", "212": "مسند أسماء بنت أبي بكر الصديق", "213": "مسند أم قيس بنت محصن وغيرها", "214": "مسند أم خالد بنت خالد بن سعيد وغيرها", "215": "مسند أم سليم وغيرها", "217": "مسند طارق بن أشيم وغيره", "218": "مسند أم الحصين الأحمسية وغيرها", "219": "مسند خولة بنت ثعلبة", "220": "من مسند القبائل", "222": "من مسند القبائل", "223": "مسند أم أيمن وغيرها", "224": "مسند جويرية بنت الحارث وغيرها", "225": "مسند أبي الدرداء", "226": "مسند أم الدرداء وغيرها"}}, "al-ilmam": {"en": {"1": "Introduction", "2": "Book of Purification", "3": "Book of Prayer (1/2)", "4": "Book of Prayer (2/2)", "5": "Book of Zakat", "6": "Book of Hajj", "7": "Book of Jihad", "8": "Book of Sales", "9": "Book of Marriage", "10": "Book of the Dowry (Sadaq)", "11": "Book of Military Expeditions (Siyar), apart from what Came Before", "12": "The Comprehensive Book"}, "ar": {}}, "umdat-al-ahkam": {"en": {"1": "Book of Purification", "2": "Book of Prayer", "3": "Book of Funerals", "4": "Book of Zakat", "5": "Book of Fasting", "6": "Book of Hajj", "7": "Book of Sales", "8": "Book of Marriage", "9": "Book of Divorce", "10": "Book of Li'an (Oath of Condemnation)", "11": "Book of Breastfeeding", "12": "Book of Retaliation (Qisas)", "13": "Book of Prescribed Punishments (Hudud)", "14": "Book of Oaths and Vows", "15": "Book of Foods", "16": "Book of Drinks", "17": "Book of Clothing", "18": "Book of Jihad", "19": "Book of Freeing Slaves"}, "ar": {}}, "ibn-khuzaymah": {"en": {"1": "Book of Wudu (1/2)", "2": "Book of Wudu (2/2)", "3": "Book of Prayer (1/5)", "4": "Book of Prayer (2/5)", "5": "Book of Prayer (3/5)", "6": "Book of Prayer (4/5)", "7": "Book of Prayer (5/5)", "8": "Book of Leading the Prayer", "9": "Book of Friday Prayer", "10": "Book of Fasting (1/2)", "11": "Book of Fasting (2/2)", "12": "Book of Zakat", "13": "Book of Hajj Rites (1/3)", "14": "Book of Hajj Rites (2/3)", "15": "Book of Hajj Rites (3/3)"}, "ar": {}}, "qudsi40": {"en": {}, "ar": {}}};
  const aiTag = on => on ? '<i class="ai" title="AI translation, not yet checked">AI</i>' : "";
  const alt = b => ""; const altOld = b => { const main = b.t === b.en, o = main ? b.ar : b.en; return (main ? aiTag(b.aiEn) : aiTag(b.aiAr)) + (o && o !== b.t ? `<small class="alt" dir="auto"${o === b.ar ? ' lang="ar"' : ""}>${esc(o)}${aiTag(main ? b.aiAr : b.aiEn)}</small>` : ""); };
  const openCol = keep(async slug => {
    const c = bySlug[slug]; if (!c) throw Error("no collection " + slug);
    const [d, english] = await Promise.all([
      json(`/d/${slug}/index.json`),
      ["riyad", "nawawi40", "qudsi40"].includes(slug)
        ? fetch(`/audio-index/${slug}-english-${slug === "bukhari" ? "v1" : "v2"}.json`, { signal: AbortSignal.timeout(2500) }).then(r => r.ok ? r.json() : null).catch(() => null)
        : null
    ]), at = new Map();
    // Verified originals use R2; absolute overrides keep their existing wording and timing.
    if (slug === "darimi" && d.base === "https://hadith.to/darimi/clips/") d.base = MEDIA + "/hadith-to/audio/darimi/";
    if (d.ub) d.ub = d.ub.replace("https://cdn.hadith.to/", MEDIA + "/");
    const N = AINAMES[slug] || { en: {}, ar: {} };
    d.books.forEach(b => { const t = b.t, isAr = /[\u0600-\u06ff]/.test(t), en = isAr ? N.en[b.id] || "" : (SRCNAMES[slug] || {})[b.id] || t, ar = b.ta || (isAr ? t : N.ar[b.id] || "");
      Object.assign(b, { en, ar, aiEn: isAr && !!N.en[b.id], aiAr: !b.ta && !isAr && !!N.ar[b.id] }); b.t = ui === "en" ? en || ar : (ui === "ur" && b.tu) || ar || (ui === "ar" ? "القسم " : "حصہ ") + b.id; if (ui !== "en" && b.g) b.g = GROUPS[b.g] || b.g; b.book = b.id; b.ns = unpack(b.ns); b.count = b.ns.length; b.ns.forEach(n => at.set(n, b)); });
    if (slug === 'muslim' && d.books[0] && +d.books[0].id === 0) d.books.push(d.books.shift());
    const k = { ...c, about: {}, base: d.base, ub: d.ub, english, books: d.books, at, short: shortName(c) };
    fetch(`/notes/${slug}.json`).then(r => r.ok ? r.json() : {}).then(x => { k.about = x; if (C === k && st.page === "read") paintAbout(); }).catch(() => {});
    return k;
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
  const DIG = { ar: "٠١٢٣٤٥٦٧٨٩", ur: "۰۱۲۳۴۵۶۷۸۹" }[ui];
  const dg = x => DIG ? String(x).replace(/[0-9]/g, d => DIG[d]) : String(x);
  const latin = x => x.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0);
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
      const t = pick(await edition(`${L[lang]}-${k.slug}/sections/${bookOf(n, k).book}`).catch(() => null), String(n)) || (lang === "en" ? h.x : h.xu) || pick(await edition(`${L[lang]}-${k.slug}/${n}`).catch(() => null), String(n));
      if (t) return t;
    }
    return (lang === "en" ? h.x : h.xu) || "";
  }

  // ---------- state ----------
  const st = { page: "home", book: null, n: null, list: [], view: 0, sel: new Set(), lit: null, tab: "explore" };
  let ver = VERS[mem.get("ver")] ? mem.get("ver") : ui === "ur" ? "arur" : ui === "ar" ? "ar" : "aren", par = (() => { try { return localStorage.getItem("app:par") === "null"; } catch { return false; } })() ? null : mem.get("par", innerWidth >= 992 && ui !== "ar" ? ["ar", ui === "ur" ? "ur" : "en"] : null), recent = mem.get("recent", []).map(x => ({ c: "bukhari", ...x })), hl = owned(mem.get("hl", {})), notes = owned(mem.get("notes", {}));
  function owned(o) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k.includes(":") ? k : "bukhari:" + k, v])); }   // saved before there were other collections
  const K = n => `${SLUG}:${n}`, split = k => k.split(":"), refName = k => { const [c, n] = split(k); return bySlug[c] ? `${shortName(bySlug[c])} ${n}` : n; };
  const small = () => matchMedia("(max-width:991px)").matches, phone = () => matchMedia("(max-width:639px)").matches;
  const last = () => recent.find(x => bySlug[x.c]) || { c: cols[0]?.slug || "bukhari", b: 1, n: null };
  const readUrl = (b, n, c = SLUG) => `#/read/${c}/${b}${n ? "/" + n : ""}`, atUrl = (c, n) => `#/at/${c}/${n}`;
  const has = v => !C || langs(v).every(l => C.langs.includes(l));
  const shown = v => has(v) ? v : ui !== "en" ? "ar" : C.langs.includes("en") && v !== "ar" && v !== "arur" ? "aren" : C.langs.includes("ur") && v === "aren" ? "arur" : "ar";   // a language this collection has
  const langs = v => v === "aren" ? ["ar", "en"] : v === "arur" ? ["ar", "ur"] : [v];
  let mode = mem.get("mode", "book"), saved = mem.get("saved", []);
  const byHadith = () => mode === "hadith" && !par;      // parallel view always reads like a book
  let arKey = mem.get("arf", "scheherazade"); arFont(arKey);
  const opts = { size: mem.get("size", "m"), font: mem.get("font", "serif"), theme: mem.get("theme", "auto"), side: mem.get("side", window.ipc ? "full" : innerWidth < 1200 ? "rail" : "full") };
  const night = matchMedia("(prefers-color-scheme:dark)"), paintOpt = k => root.dataset[k] = k === "theme" && opts[k] === "auto" ? (night.matches ? "dark" : "light") : opts[k];
  const setOpt = (k, v) => { opts[k] = v; paintOpt(k); mem.set(k, v); };
  Object.keys(opts).forEach(paintOpt); night.addEventListener("change", () => paintOpt("theme"));
  const themes = () => `<div class="themes" role="group" aria-label="Theme">${[["auto", "Auto"], ["light", "Light"], ["white", "White"], ["sepia", "Sepia"], ["dark", "Dark"]].map(([v, t]) => `<button data-opt="theme" value="${v}" aria-pressed="${opts.theme === v}"><i class="sw ${v}"></i><span>${t}</span></button>`).join("")}</div>`;
  root.classList.toggle("nonum", !mem.get("nums", true));

  // ---------- frame ----------
  function frame() {
    const cur = st.page === "search" && originKind(here()) === "topics" ? "topics" : st.page === "col" ? "collections" : st.page === "compare" ? "read" : st.page;
    const V = VERS[shown(ver)];
    const L0 = last(), at = st.page === "read" ? title(st.book) : st.page === "search" ? st.q || "" : "";
    const item = (id, href, icon, long, short) => `<a class="item" data-dest="${id}" href="${href}" ${cur === id ? 'aria-current="page"' : ""}>${icon}<span class="long">${long}</span><span class="short">${short}</span></a>`;
    const rail = root.dataset.side === "rail";
    $("side").innerHTML = `<div class="head"><a class="brand" href="#/"><span class="logo-m" aria-hidden="true"></span><span>hadith.to</span></a><button class="ic plain desktop-sidebar-toggle" data-do="side" title="${rail ? "Expand navigation" : "Compact navigation"}" aria-label="${rail ? "Expand navigation" : "Compact navigation"}" aria-pressed="${rail}">${rail ? I.right : I.left}<span>${rail ? "Expand" : "Compact"}</span></button></div>
      <div class="group desktop-primary"><div class="desktop-home-row">${item("home", "#/", I.home, "Home", "Home")}${contextBack("sidebar")}</div>${item("catalog", "/catalog", I.sync, "Library Sync", "Library Sync")}${item("collections", "/collections", I.collectionGrid, "Collections", "Collections")}${item("read", cols.length ? readUrl(L0.b, L0.n, L0.c) : "/catalog", I.book, "Reader", "Reader")}${item("search", "#/search", I.search, "Search", "Search")}${item("topics", "/topics", I.lines, "Topics", "Topics")}</div>
      ${recent.length ? `<div class="group recent"><h2>Recents</h2>${recent.filter(r => bySlug[r.c]).slice(0, 4).map(r => `<a class="item" href="${readUrl(r.b, r.n, r.c)}"><span dir="auto">${esc(r.t || (r.c === "bukhari" && BOOK_NAMES[r.b]) || "Book " + r.b)} ${esc(r.n || "")}</span><small>${esc(shortName(bySlug[r.c]))}</small></a>`).join("")}</div>` : ""}
      <hr><div class="group">${item("today", "#/today", I.sun, "Hadith of the Day", "Today")}${item("community", "#/community", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17v11h-9l-5 4v-4h-3z"/></svg>', "Community", "Community")}</div>${(SITE.menu || []).length ? `<hr><div class="group">${SITE.menu.map(m => `<a class="item" href="${esc(safeHref(m.href))}"${/^https:/.test(m.href || "") ? ' target="_blank" rel="noopener"' : ""}><span class="long">${esc(m.label)}</span><span class="short">${esc(m.label)}</span></a>`).join("")}</div>` : ""}`;
    $("top").innerHTML = `<a class="brand" href="#/"><span class="logo-m" aria-hidden="true"></span><span>hadith.to</span></a>
      <button class="seek ${at ? "" : "empty"}" data-do="find">${I.search}<span id="seekT" dir="auto">${esc(at || "Search books, words, numbers…")}</span></button>
      <button class="ic desk" data-do="picker" aria-label="Books" data-tip="Books">${I.book}</button>
      <div class="right">${contextBack()}${st.page === "read" ? `<span class="desk hide-par" ${par ? "hidden" : ""}><button class="pill" data-do="ver" data-col="0" aria-label="Translation: ${V[1]}">${V[0]}</button></span>
        ${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`, "desk")}${ic(I.head, "Audio", 'data-do="audio"', "desk" + ($("player").hidden ? "" : " on"))}${ic(I.comp, "Companion", 'data-do="comp"', "desk hide-full" + (root.classList.contains("comp") ? " on" : ""))}
        ${root.classList.contains("full") ? ic(I.x, "Exit full screen", 'data-do="full"', "desk") : ic(I.more, "More", 'data-do="more"', "desk")}` : ""}
        <button class="ic plain mob" data-do="find" aria-label="Search">${I.search}</button>
        ${ic(I.globe, "Language", 'data-do="lang" aria-haspopup="true"', "plain hide-full")}<button class="ic acct hide-full" data-do="acct" aria-label="Display">${I.user}</button></div>`;
    $("toolbar").innerHTML = st.page === "read" ? `${contextBack()|| (window.ipc ? '<button type="button" class="pill desktop-reading-back" data-do="desktopback">'+I.left+'<span>Back</span></button>' : "")}<button class="pill place" data-do="picker" aria-label="${esc(C.short)}: ${esc(at)}. Choose a book"><span class="pl"><b class="pl-c">${esc(C.short)}</b><span class="pl-t" dir="auto">${esc(at)}</span></span><small>▼</small></button>
      <button class="pill" data-do="ver" data-col="0" ${par ? "hidden" : ""} aria-label="Translation: ${V[1]}">${V[0]}<small>▼</small></button>${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`, "t-mode")}<button class="ic tplay" data-do="tp" aria-label="Play audio">${I.play}</button><button class="ic t-sm" id="spk" data-do="spk" aria-controls="player">${I.vol}</button>${ic(I.head, "Audio", 'data-do="audio"', "t-md" + ($("player").hidden ? "" : " on"))}${ic(I.comp, "Companion", 'data-do="comp"', "t-md")}${ic(I.aa, "Settings and more", 'data-do="more"')}` : "";
    if(window.ipc && st.page==="read" && !small() && !contextBack()){
      const back=document.createElement("button");back.type="button";back.className="pill desktop-reading-back";
      back.dataset.do="desktopback";back.innerHTML=I.left+"<span>Back</span>";
      $("top").querySelector(".right").prepend(back);
    }
    if (window.ipc && st.page==="read" && desktopGlossPack(SLUG,st.book)){
      const b=document.createElement("button");b.type="button";b.className="pill desktop-gloss-switch";
      b.dataset.do="desktopgloss";b.setAttribute("aria-pressed",String(glossMode()==="popup"));b.innerHTML=I.glossWord+"<span>Word-by-word</span>";b.title="Show English and Urdu beneath verified words. Available in Hadith 1, 4, 5, 11, 12 and 21";b.setAttribute("aria-label","Word-by-word meanings");
      (small() ? $("toolbar") : $("top").querySelector(".right")).append(b);
    }
    paintPlay();
    $("tabs").innerHTML = [["home", "#/", I.home, "Home"], ["read", readUrl(L0.b, L0.n, L0.c), I.book, "Hadith"], ["today", "#/today", I.sun, "Today"], ["search", "#/search", I.search, "Search"], ["community", "#/community", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17v11h-9l-5 4v-4h-3z"/></svg>', "Community"]]
      .map(([id, h, i, t]) => `<a href="${h}" ${cur === id ? 'aria-current="page"' : ""}>${i}${t}</a>`).join("");
    document.body.dataset.page = st.page;
    if(window.ipc){
      root.dataset.desktopControls=mem.get("desktopControls","auto");
      root.dataset.desktopGlossSize=mem.get("desktopGlossSize","m");
      let top=$("desktop-reader-top");
      if(!top){top=document.createElement("button");top.type="button";top.id="desktop-reader-top";top.className="pill";top.dataset.do="desktoptop";top.innerHTML='<span aria-hidden="true">↑</span><span>Back to top</span>';document.body.append(top);}
      top.hidden=st.page!=="read"||scrollY<300;
    }
    foot();
    layout();
  }
  function foot() {
    if (!$("hadithFooterCSS")) {
      const css = document.createElement("link");
      css.id = "hadithFooterCSS"; css.rel = "stylesheet"; css.href = "/hadith-footer-fe01923e6b.css";
      document.head.append(css);
    }
    const foot = $("foot");
    const link = (href, label) => `<li><a href="${href}">${label}</a></li>`;
    foot.classList.add("footer-v2");
    foot.innerHTML = `<div class="in">
      <div class="about"><a class="brand" href="#/"><span class="logo-m" aria-hidden="true"></span><span>hadith.to</span></a>
        <p>Read and listen to the Noble Hadith, free of charge. We’re working to make complete collections accessible in every living language.</p></div>
      <nav aria-label="Explore"><h2>Explore</h2><ul>${link("#/collections", "Collections")}${link("#/search", "Search")}</ul></nav>
      <nav aria-label="Our work"><h2>Our work</h2><ul>${link("#/about", "About Hadith.to")}</ul></nav>
      <nav aria-label="Help"><h2>Help</h2><ul>${link("#/corrections", "Report a correction")}${link("#/help", "Help using Hadith.to")}</ul></nav>
      </div><div class="end"><span>© ${new Date().getFullYear()} hadith.to</span><nav class="utility" aria-label="Site utilities"><a href="https://api.hadith.to/">API</a><a href="/sitemap.xml">Sitemap</a>
      <button class="pill" data-do="lang" aria-haspopup="true">${I.globe}<span lang="${ui}">${{ en: "English", ar: "العربية", ur: "اردو" }[ui]}</span></button><button class="pill" data-do="acct" aria-haspopup="true">${I.sun}<span>Theme</span></button></nav></div>`;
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
  // Glosses use original token IDs, not current screen positions.
  const glossRoot = MEDIA + "/hadithaudio/site/";
  const glossGz = async file => {
    const r = await fetch(glossRoot + "gloss-compact/" + file + ".json.gz");
    if (!r.ok) throw Error("Word gloss data unavailable");
    return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
  };
  const chapterGloss = new Set(["abudawud", "al-adab-al-mufrad", "al-ilmam", "al-lulu-wal-marjan", "al-muntaqa-ibn-al-jarud", "bulugh-al-maram", "darimi", "ibn-khuzaymah", "ibnmajah", "malik", "mishkat", "musnad-ahmad", "nasai", "nawawi40", "qudsi40", "riyad", "shahwaliullah40", "shamail", "tirmidhi", "umdat-al-ahkam"]);
  const glossCollections = new Set(["bukhari", "muslim", ...chapterGloss]);
  const glossPool = keep(async slug => {
    const [pool, bundle] = await Promise.all([glossGz(slug + "-pool"), glossGz(slug + "-bundle")]);
    return [new Map(pool.entries.map(e => [e.id, e.value])), new Map(bundle.reports.map(e => [String(e.report), new Map(e.tokenRefs)]))];
  });
  const glossBook = keep(async key => {
    const [slug, book] = key.split(":");
    if (chapterGloss.has(slug)) {
      const r = await fetch("/word-gloss-v1/" + slug + "/" + book + ".json.gz");
      if (r.status === 404 || (r.headers.get("Content-Type") || "").includes("text/html")) return new Map();
      if (!r.ok) throw Error("Word gloss data unavailable");
      const [pool, entries] = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
      return new Map(Object.entries(entries).map(([n, [sequence, refs]]) => {
        const words = sequence.split(" ").map(text => ({ text }));
        for (const [i, j] of refs) {
          const value = pool[j];
          if (words[i] && value) words[i].gloss = {en: value[0], ur: value[1]};
        }
        return [n, words];
      }));
    }
    const [[pool, reports], display] = await Promise.all([glossPool(slug), json(glossRoot + slug + "/book-" + book + ".json")]);
    return new Map(display.hadith.map(h => {
      const refs = reports.get(String(h.n));
      return [String(h.n), (h.tokens || []).map((t, i) => ({ text: t.text, gloss: pool.get(refs?.get(t.id || (slug + "." + h.n + ":" + (i + 1)))) }))];
    }));
  });
  const desktopGlossPack = (slug,book) => book === 1 && slug === "qudsi40";
  const glossMode = () => {
    const mode=mem.get("bukhariGlossV1","off");
    return window.ipc ? mode==="popup" ? mode : "off" : mode;
  };
  const glossWordFocus = () => glossCollections.has(SLUG) && glossMode() !== "off";
  const glossKey = t => t.normalize("NFC").replace(/[^\u0621-\u063a\u0641-\u064a\u0671]/g, "");
  let glossRows = null, glossRowsView = -1;
  const glossData = new WeakMap();
  let glossPopup, glossOpener;
  const desktopGlossBook=keep(async key=>{
    const [slug,b]=key.split(":"), book=+b;
    if(!desktopGlossPack(slug,book))return new Map();
    const data=await json("/d/"+slug+"/gloss"+book+".json");
    if(data?.schema!==1 || data.slug!==slug || data.chapter!==book || !Array.isArray(data.pool)) return new Map();
    const rows=new Map(), domRows=await loadBook(book);
    await Promise.all(domRows.map(async h=>{
      const spec=data.rows?.[h.n];
      if(!Array.isArray(spec) || !Array.isArray(spec[1]))return;
      const keys=(h.t.match(/\S+/gu)||[]).map(glossKey).filter(Boolean);
      const sum=await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keys.join(" ")));
      const hash=Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,"0")).join("");
      if(hash!==spec[0])return; // No meaning is attached to an altered edition or token sequence.
      const refs=new Map();
      for(const [i,j] of spec[1])if(Number.isSafeInteger(i)&&i>=0&&i<keys.length&&Number.isSafeInteger(j)&&Array.isArray(data.pool[j]))refs.set(i,data.pool[j]);
      if(refs.size)rows.set(h.n,{keys,refs});
    }));
    return rows;
  });
  function closeDesktopGloss(restore=false) {
    const b=glossOpener; glossOpener=null;
    if(b){b.setAttribute("aria-expanded","false");if(restore&&b.isConnected)b.focus({preventScroll:true});}
    glossPopup?.remove(); glossPopup=null;
  }
  function placeDesktopGloss(){
    if(!glossOpener?.isConnected){closeDesktopGloss();return;}
    const a=glossOpener.getBoundingClientRect(),p=glossPopup;
    if(a.bottom<0||a.top>innerHeight){closeDesktopGloss();return;}
    const w=p.offsetWidth,h=p.offsetHeight;
    p.style.left=Math.max(8,Math.min(a.right-w,innerWidth-w-8))+"px";
    p.style.top=Math.max(8,Math.min(a.bottom+h+10<innerHeight?a.bottom+7:a.top-h-7,innerHeight-h-8))+"px";
  }
  function openDesktopGloss(b) {
    const data=glossData.get(b);if(!data)return;
    if(glossOpener===b){closeDesktopGloss(true);return;}
    closeDesktopGloss();glossOpener=b;b.setAttribute("aria-expanded","true");
    const p=glossPopup=document.createElement("section");p.id="desktop-word-gloss";
    p.setAttribute("role","dialog");p.setAttribute("aria-labelledby","desktop-word-gloss-title");
    function add(tag,text,parent=p){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;}
    const head=add("header",""), h=add("strong", b.textContent,head);h.id="desktop-word-gloss-title"; h.lang="ar";h.dir="rtl";
    const close=add("button","Close",head);close.type="button";close.onclick=()=>closeDesktopGloss(true);
    for(const [j,l,n] of [[0,"en","English"],[1,"ur","Urdu"]]){
      const v=data[j];if(typeof v!=="string"||!v.trim())continue;
      add("small",n);
      const line=add("p",v);line.lang=l;line.dir=l==="ur"?"rtl":"ltr";
    }
    add("small","Word meanings from Hadith.to. Read in context.");
    const w=b.closest(".w"), section=b.closest(".hadith");
    if(w&&section===secOf()&&cur?.synced&&cur.lang==="ar"){
      const seek=add("button","Seek audio to this word");seek.type="button";
      seek.onclick=()=>{if(section===secOf()&&cur?.synced&&cur.lang==="ar")seekWord(+w.dataset.i);closeDesktopGloss(true);};
    }
    document.body.append(p);placeDesktopGloss();close.focus({preventScroll:true});
  }
  document.addEventListener("click",e=>{
    const b=e.target.closest?.(".desktop-gloss-word");
    if(b){e.preventDefault();e.stopPropagation();openDesktopGloss(b);}
    else if(glossPopup&&!glossPopup.contains(e.target))closeDesktopGloss();
  },true);
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&glossPopup){e.preventDefault();e.stopPropagation();closeDesktopGloss(true);return;}
    const b=e.target.closest?.(".desktop-gloss-word");
    if(!b||!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
    const all=[...b.closest(".c").querySelectorAll(".desktop-gloss-word")],i=all.indexOf(b);
    const next=e.key==="Home"?0:e.key==="End"?all.length-1:Math.max(0,Math.min(all.length-1,i+(e.key==="ArrowLeft"?1:-1)));
    e.preventDefault();e.stopPropagation();all.forEach((x,j)=>x.tabIndex=j===next?0:-1);all[next]?.focus();
  },true);
  addEventListener("resize",()=>{if(glossPopup)placeDesktopGloss();});
  addEventListener("scroll",()=>{
    if(glossPopup)placeDesktopGloss();
    const top=$("desktop-reader-top");if(top)top.hidden=st.page!=="read"||scrollY<300;
  },{passive:true});
  function annotateDesktopGloss(p,row){
    const walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT),target=[];
    while(walker.nextNode()){
      const node=walker.currentNode;
      for(const m of node.textContent.matchAll(/\S+/gu)){
        const key=glossKey(m[0]);if(key)target.push({node,pos:m.index,text:m[0],key});
      }
    }
    if(row.keys.length!==target.length||row.keys.some((k,i)=>k!==target[i].key))return;
    const indices=[...row.refs.keys()].sort((a,b)=>b-a);
    for(const i of indices){
      const word=target[i], data=row.refs.get(i);
      if(!data.some(v=>typeof v==="string"&&v.trim()))continue;
      const b=document.createElement("button");b.type="button";b.className="desktop-gloss-word";
      b.tabIndex=i===indices.at(-1)?0:-1;b.textContent=word.text;b.lang="ar";
      b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-expanded","false");
      glossData.set(b,data);
      const ruby=document.createElement("ruby");ruby.className="word-gloss desktop-gloss-under";
      const rt=document.createElement("rt"), stack=document.createElement("span");
      stack.className="desktop-gloss-lines";
      for(const [j,lang] of [[0,"en"],[1,"ur"]]){
        const value=data[j];if(typeof value!=="string"||!value.trim())continue;
        const line=document.createElement("span");line.className="gloss-line";
        line.lang=lang;line.dir=lang==="ur"?"rtl":"ltr";line.textContent=value;stack.append(line);
      }
      rt.append(stack);ruby.append(b,rt);
      const range=document.createRange();range.setStart(word.node,word.pos);range.setEnd(word.node,word.pos+word.text.length);
      range.deleteContents();range.insertNode(ruby);
    }
  }
  function toggleDesktopGloss(){
    if(st.page!=="read"||!desktopGlossPack(SLUG,st.book))return;
    closeDesktopGloss();mem.set("bukhariGlossV1",glossMode()==="popup"?"off":"popup");
    showGloss(st.view,st.book,true);
  }
  function annotateGloss(p, original, mode) {
    for (const el of p.querySelectorAll("ruby.word-gloss")) {
      if(glossOpener&&el.contains(glossOpener))closeDesktopGloss();
      el.replaceWith(document.createTextNode(el.firstChild.textContent));
    }
    for(const el of p.querySelectorAll(".desktop-gloss-word")){
      if(el===glossOpener)closeDesktopGloss();
      el.replaceWith(document.createTextNode(el.textContent));
    }
    p.normalize();
    if (mode === "off" || !original) return;
    if (mode === "popup"){annotateDesktopGloss(p,original);return;}
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const target = nodes.flatMap(node => [...node.textContent.matchAll(/\S+/gu)].map(m => ({node, pos: m.index, text: m[0], key: glossKey(m[0])}))).filter(w => w.key);
    const source = original.flatMap(t => {
      const words = (t.text.match(/\S+/gu) || []).map(glossKey).filter(Boolean);
      return words.map(key => ({key, gloss: words.length === 1 ? t.gloss : null}));
    });
    // Never shift meanings onto a different Arabic word or an alternate version of the narration.
    if (source.length !== target.length || source.some((w, i) => w.key !== target[i].key)) return;
    // Show multiword honorifics once, as a phrase. Never repeat the whole gloss per word.
    const keys = source.map(w => w.key.replace(/\u0649/g, "\u064a").replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627"));
    const phrases = [
      [["\u0635\u0644\u064a","\u0627\u0644\u0644\u0647","\u0639\u0644\u064a\u0647","\u0648\u0633\u0644\u0645"], "May Allah bless him and grant him peace", "\u0627\u0644\u0644\u06c1 \u0627\u0646 \u067e\u0631 \u062f\u0631\u0648\u062f \u0648 \u0633\u0644\u0627\u0645 \u0628\u06be\u06cc\u062c\u06d2"],
      [["\u0631\u0636\u064a","\u0627\u0644\u0644\u0647","\u0639\u0646\u0647\u0645\u0627"], "May Allah be pleased with them both", "\u0627\u0644\u0644\u06c1 \u0627\u0646 \u062f\u0648\u0646\u0648\u06ba \u0633\u06d2 \u0631\u0627\u0636\u06cc \u06c1\u0648"],
      [["\u0631\u0636\u064a","\u0627\u0644\u0644\u0647","\u0639\u0646\u0647"], "May Allah be pleased with him", "\u0627\u0644\u0644\u06c1 \u0627\u0646 \u0633\u06d2 \u0631\u0627\u0636\u06cc \u06c1\u0648"],
      [["\u0631\u0636\u064a","\u0627\u0644\u0644\u0647","\u0639\u0646\u0647\u0627"], "May Allah be pleased with her", "\u0627\u0644\u0644\u06c1 \u0627\u0646 \u0633\u06d2 \u0631\u0627\u0636\u06cc \u06c1\u0648"],
      [["\u0631\u0636\u064a","\u0627\u0644\u0644\u0647","\u0639\u0646\u0647\u0645"], "May Allah be pleased with them", "\u0627\u0644\u0644\u06c1 \u0627\u0646 \u0633\u0628 \u0633\u06d2 \u0631\u0627\u0636\u06cc \u06c1\u0648"],
    ];
    for (let i = 0; i < keys.length; i++) {
      const phrase = phrases.find(([words]) => words.every((w, j) => keys[i+j] === w));
      if (phrase) {
        const [words,en,ur] = phrase;
        for (let j = 0; j < words.length; j++) source[i+j].gloss = null;
        source[i+words.length-1].gloss = {en, ur};
        i += words.length - 1;
      } else if (target[i].text.normalize("NFC").includes("\u0628\u064f\u0646\u0650\u064a\u064e") && keys[i+1] === "\u0627\u0644\u0627\u0633\u0644\u0627\u0645") {
        source[i].gloss = { en: "was built", ur: "\u0627\u0633 \u06a9\u06cc \u0628\u0646\u06cc\u0627\u062f \u0631\u06a9\u06be\u06cc \u06af\u0626\u06cc" };
      }
    }
    for (let i = target.length - 1; i >= 0; i--) {
      const data = source[i].gloss, w = target[i];
      const lines = (mode === "both" ? ["en", "ur"] : [mode])
        .filter(lang => typeof data?.[lang] === "string" && data[lang].trim());
      if (!lines.length) continue;
      const ruby = document.createElement("ruby"), rt = document.createElement("rt");
      ruby.className = lines.length === 2 ? "word-gloss bilingual" : "word-gloss";
      const stack = document.createElement("span");
      stack.className = "gloss-stack";
      for (const lang of lines) {
        const line = document.createElement("span");
        line.className = "gloss-line";
        line.lang = lang;
        line.dir = lang === "ur" ? "rtl" : "ltr";
        line.textContent = data[lang];
        stack.append(line);
      }
      rt.append(stack);
      ruby.append(document.createTextNode(w.text), rt);
      const range = document.createRange();
      range.setStart(w.node, w.pos); range.setEnd(w.node, w.pos + w.text.length);
      range.deleteContents(); range.insertNode(ruby);
    }
  }
  let glossObserver;
  function paintGloss(mode) {
    glossObserver?.disconnect();
    for (const p of main.querySelectorAll("#flow .v.ar .c:has(ruby.word-gloss,.desktop-gloss-word)")) annotateGloss(p, null, "off");
    if (mode === "off") return;
    const view = st.view;
    glossObserver = new IntersectionObserver(entries => {
      if (view !== st.view || mode !== glossMode()) return;
      for (const entry of entries) {
        if (!entry.isIntersecting || !entry.target.isConnected) continue;
        const p = entry.target;
        glossObserver.unobserve(p);
        annotateGloss(p, glossRowsView === view ? glossRows?.get(p.closest(".hadith").dataset.n) : null, mode);
      }
    }, {rootMargin:"300px 0px"});
    for (const p of main.querySelectorAll("#flow .v.ar .c")) glossObserver.observe(p);
  }
  async function showGloss(id, book, notify = false) {
    const mode = glossMode();
    document.querySelectorAll("[data-do=desktopgloss]").forEach(b=>b.setAttribute("aria-pressed",String(mode==="popup")));
    main.querySelector(".reader")?.classList.toggle("gloss-word-focus", !!(follow && secOf()?.classList.contains("seekable") && glossWordFocus()));
    if (mode === "off") { paintGloss(mode); settle(); return; }
    try {
      const slug = SLUG;
      const rows = await (mode==="popup"?desktopGlossBook:glossBook)(slug + ":" + book);
      if (id !== st.view || mode !== glossMode() || SLUG !== slug || !glossCollections.has(slug)) return;
      glossRows = rows;
      glossRowsView = id;
      if(notify&&mode==="popup"&&!rows.size)toast("No verified word meanings match this text.");
      paintGloss(mode);
      settle();
    } catch {
      if (notify && id === st.view && mode === glossMode()) toast(mode==="popup"?"Word meanings are not saved for this book. Connect and choose Library Sync.":"Word glosses didn't load. Try again in Settings.");
    }
  }
  const glossStyle = document.createElement("style");
  glossStyle.textContent = ".word-gloss{ruby-position:under;margin-inline:.08em}.word-gloss rt{font:500 max(11px,.42em)/1.32 system-ui,sans-serif;color:var(--ink2);text-align:center;unicode-bidi:isolate;max-inline-size:min(13em,38vw);white-space:normal;overflow-wrap:anywhere}.word-gloss .gloss-stack{display:inline-grid;grid-template-columns:minmax(0,1fr);row-gap:3px;max-inline-size:min(13em,38vw);vertical-align:top}.word-gloss .gloss-stack:has(.gloss-line[lang=ur]){padding-block-end:2.8em}.word-gloss .gloss-line{display:block;unicode-bidi:isolate}.word-gloss .gloss-line[lang=ur]{font-family:var(--ar),serif;font-size:1.2em;line-height:1.5}.v.ar:has(.word-gloss){line-height:2.5}.v.ar:has(.word-gloss.bilingual){line-height:2.8}.reader.following.gloss-word-focus :is(.hadith:not(.cur),.sub,.source,.crumb),.reader.following.gloss-word-focus .hadith.cur :is(.v:not(.speak),.v.speak sup,.ph:not(.on)){opacity:1}.reader.following.gloss-word-focus .w.now{color:var(--now,var(--accent))}.reader.following.gloss-word-focus .hadith.cur .v.ar.speak .w:not(.now){color:color-mix(in srgb,currentColor 55%,transparent)}.reader.following.gloss-word-focus ruby.word-gloss rt{opacity:.55}.reader.following.gloss-word-focus .hadith.cur .v.speak .w.now ruby.word-gloss rt{opacity:1}.set .gloss-note{margin:.15rem 0 .5rem;font-size:.72rem;color:var(--ink2)}";
  document.head.append(glossStyle);
  function verse(h, lang, text, numbered) {
    const sup = numbered ? `<sup>${esc(dg(h.n))}</sup>` : "";
    if (lang === "ar") return `<p class="v ar" lang="ar" dir="rtl">${sup}<span class="c">${esc(plain(h.tokens))}</span></p>`;
    if (!text && !C.api && !numbered) return "";      // Arabic + English: an untranslated hadith is simply Arabic
    const dir = lang === "ur" ? ' dir="rtl"' : "";
    return text ? `<p class="v ${lang}" lang="${lang}"${dir}>${sup}<span class="c">${esc(text)}</span></p>` : `<p class="v none" data-need="${lang}">${sup}Loading translation…</p>`;
  }
  const desktopDl=(n,classes="h-dl")=>desktopAudio() ? `<button type="button" class="${classes} desk-dl-mini desk-export" data-dl-collection="${esc(SLUG)}" data-dl-number="${esc(n)}" data-track-mode="export" aria-label="Export MP3" title="Export saved MP3" aria-haspopup="menu" aria-expanded="false" aria-controls="desktop-track-menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Export</span></button>` : "";
  function desktopRowAudio(n, available, fallback = "") {
    if (!desktopAudio()) return fallback;
    const languages = available?.[n] || [];
    return languages.length ? `<span class="desk-row-voices" role="group" aria-label="Hadith ${esc(n)} recordings">${languages.map(l => `<button type="button" data-h="play" data-play-lang="${l}" aria-label="Play ${VOICE_LABEL[l]}" title="Play ${VOICE_LABEL[l]}"><span data-play-icon aria-hidden="true">${I.play}</span><span>${VOICE_LABEL[l]}</span></button>`).join("")}</span>` : "";
  }
  function hbar(n, available) {
    const on = saved.includes(K(n)), b = (act, icon, name, x = "") => `<button class="ic plain" data-h="${act}" aria-label="${name}" title="${name}" ${x}>${icon}</button>`;
    return `<div class="hbar"><a class="ref" href="#/hadith/${SLUG}/${esc(n)}" dir="auto">${esc(SHORT)} ${esc(n)}</a>${desktopRowAudio(n, available, b("play", I.play, "Play"))}${desktopDl(n)}<span class="desk-row-actions">${b("save", I.mark, on ? "Remove from saved" : "Save", `aria-pressed="${on}"`)}<i></i>${b("hl", '<i class="dot"></i>', "Highlight", 'aria-haspopup="true"')}${b("note", I.note, "Note")}${b("copy", I.copy, "Copy")}${b("talk", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17v11h-9l-5 4v-4h-3z"/></svg>', "Discuss")}${b("more", I.dots, "More", 'aria-haspopup="true"')}</span></div>`;
  }
  const H = {
    play(n, button) { const lang=button?.dataset.playLang || null; if (cur && cur.n === n && cur.k.slug === SLUG && cur.exact && (!lang || cur.lang===lang)) DO.pp(); else if (!loading || lang) listen(n, C, false, true, button, lang); },
    save(n, e) {
      const k = K(n), on = !saved.includes(k); saved = on ? [k, ...saved] : saved.filter(x => x !== k); mem.set("saved", saved);
      e.setAttribute("aria-pressed", on); e.ariaLabel = e.title = on ? "Remove from saved" : "Save"; toast(on ? "Saved" : "Removed from saved");
    },
    talk(n) { st.sel.clear(); talkNext = true; nav(`#/hadith/${SLUG}/${n}`); },
    hl: (n, e) => DO.hl(e), more: (n, e) => DO["card-more"](e), copy() { copySel(); st.sel.clear(); }, note() { DO.note(); st.sel.clear(); },
  };
  async function read(b, n, id) {
    if (cur && !cur.local && !seen().includes(cur.lang)) stop();
    const meta = books.find(x => x.book === b);
    if (!meta) { nav(`#/c/${SLUG}`, true); return; }
    glossRows = null;
    st.page = "read"; st.book = b; st.n = n || null; st.sel.clear(); st.lit = null;
    if (st.parOff && !par) par = st.parOff; st.parOff = null;
    if (par && par.every(v => v === "ar" || !has(v))) { st.parOff = par; par = null; }
    if (!n || n !== recent[0]?.n || b !== recent[0]?.b || SLUG !== recent[0]?.c) remember(b, n || null);
    frame(); paintCard(); panel();
    const i = books.indexOf(meta), P = books[i - 1], N = books[i + 1];
    const cols = par ? par.map(v => has(v) ? v : "ar") : [shown(ver)], ci = [0, 1];
    if (par && cols[0] === "ar" && cols[1] !== "ar") { cols.reverse(); ci.reverse(); }      // Arabic is always on the right
    const head = par ? `<div class="par-head">${cols.map((v, c) => `<div><button class="pill" data-do="ver" data-col="${ci[c]}">${VERS[v][0]} ▾</button>${ic(I.x, "Close column", `data-do="unpar" data-col="${ci[c]}"`)}</div>`).join("")}</div>` : "";
    main.innerHTML = `<article class="reader${par ? " par" : ""}${byHadith() ? " by" : ""}">${head}<h1 dir="auto">${esc(title(b))}</h1><p class="sub">${esc(NAME)}${meta.g ? `, ${esc(meta.g)}` : ""}</p><p class="chapter-bismillah" lang="ar" dir="rtl" style="text-align:center;font:400 clamp(24px,4vw,32px)/1.6 var(--ar);color:var(--ink2);margin:0 auto 28px">بِسْمِ اللَّٰهِ الرَّحْمَٰنِ الرَّحِيمِ</p><div id="flow"><p class="state">Loading…</p></div></article>
      <div class="navs"><button id="tp" data-do="tp"></button>${P ? `<a class="nav prev" href="${readUrl(P.book)}" aria-label="Previous book: ${esc(title(P.book))}">${I.left}</a>` : ""}${N ? `<a class="nav next" href="${readUrl(N.book)}" aria-label="Next book: ${esc(title(N.book))}">${I.right}</a>` : ""}</div>`;
    paintPlay();
    document.title = `${title(b)} | ${NAME} | hadith.to`;
    scrollTo(0, 0);
    const need = [...new Set(cols.flatMap(langs))].filter(x => x !== "ar");
    let list, maps; const late = [];
    try {
      [list, maps] = await Promise.all([loadBook(b), Promise.all(need.map(async l => {
        if (!C.api) return [l, new Map()];
        const all = edition(`${L[l]}-${C.slug}/sections/${b}`).catch(() => null), d = await Promise.race([all, new Promise(r => setTimeout(r, 150))]);
        if (!d) late.push([l, all]);
        return [l, new Map((d?.hadiths || []).map(h => [Number(h.hadithnumber), h.text]))];
      })).then(Object.fromEntries)]);
    } catch { if (id === st.view) $("flow").innerHTML = `<p class="state">This book didn't load. Check your connection, then <button data-do="retry">try again</button>.</p>`; return; }
    if (id !== st.view) return;
    const rowVoices = await desktopAudio()?.available(C.slug, list.map(h => String(h.n))).catch(() => null);
    if (id !== st.view) return;
    st.list = list;
    $("flow").innerHTML = list.map(h => {
      const key = h.n, mark = hl[K(key)], t = l => h[l] || (/^\d+$/.test(key) && maps[l]?.get(Number(key))) || "";
      const cells = par ? cols.map(v => `<div class="desktop-reader-cell" data-lang="${v}">${langs(v).map((l, k) => verse(h, l, t(l), !k)).join("")}</div>`).join("") : langs(cols[0]).map((l, k) => verse(h, l, t(l), !k)).join("");
      const body = `<div class="desktop-reader-text${par ? ' desktop-par' : ''}${!par && langs(cols[0]).length>1 ? ' desktop-pair' : ''}">${cells}</div>`;
      return `${h.h && (ui === "en" || /[؀-ۿ]/.test(h.h)) ? `<h2 class="sub head" dir="auto">${esc(h.h)}</h2>` : ""}<section class="hadith" id="h${esc(key)}" data-n="${esc(key)}" aria-label="Hadith ${esc(key)}" ${mark ? `data-hl="${mark}" style="--hl:${COLORS[mark]}"` : ""}>${byHadith() ? hbar(key, rowVoices) : `<div class="desk-dl-card-edge">${desktopRowAudio(key, rowVoices, `<button class="ic plain" style="width:30px;height:30px;vertical-align:middle" type="button" data-h="play" aria-label="Play" title="Play">${I.play}</button>`)}${desktopDl(key)}</div>`}${h.offlineTextUnavailable?'<p>Text unavailable in this source edition.</p>':body}${nasaiRecordingLink(key)}</section>`;
    }).join("") + `<p class="source">${C.by ? "English: Hadith.to Translation. Some hadith are not translated yet." : C.api ? "English and Urdu: published translations from hadith-api." + (st.list.some(h => h.xb || h.xub) ? " Where a translation was missing, some hadith use Hadith.to Translation." : "") : C.langs.includes("en") ? "English: published translation." : "No translation yet."}</p>
      <p class="crumb"><a href="#/">Home</a> / <a href="#/c/${SLUG}">${esc(NAME)}</a> / <span dir="auto">${esc(title(b))}</span></p>`;
    if (n) hold($("h" + n), id);
    watch(b, id); speaking(); fillLate(late, id);
    if (glossCollections.has(SLUG) && glossMode() !== "off") showGloss(id, b);
  }
  let watching = [], release = () => {}, settle = () => {};   // settle: put the held hadith back after a height change
  // Stay on the chosen hadith while late fonts or text change the height above it, until the reader moves.
  function hold(sec, id) {
    release(); if (!sec) return; held = true;
    const put = () => { if (id === st.view && sec.isConnected) sec.scrollIntoView({ block: "start" }); else mine(); };
    const ro = new ResizeObserver(put), ev = ["wheel", "touchmove", "keydown"], keys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
    const off = e => { if (e.type !== "keydown" || keys.includes(e.key)) mine(); };
    const mine = () => { if (release === mine) { release = () => {}; settle = () => {}; held = false; } ro.disconnect(); ev.forEach(e => removeEventListener(e, off, true)); };
    release = mine;
    ev.forEach(e => addEventListener(e, off, { capture: true, passive: true }));
    settle = put; ro.observe($("flow")); put();
    document.fonts.ready.then(() => { if (release === mine) put(); });
  }
  let held = false; const holding = () => held;
  function putText(rows) {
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
      document.querySelectorAll(`#flow [data-need="${l}"]`).forEach(p => { const n = p.closest(".hadith").dataset.n, t = /^\d+$/.test(n) && m.get(n); if (t) rows.push([p, l, t]); });
      if (rows.length) putText(rows);
    });
  }
  function watch(b, id) {
    const fill = new IntersectionObserver(es => es.forEach(async e => {
      if (!e.isIntersecting) return; fill.unobserve(e.target);
      const p = e.target, lang = p.dataset.need, n = p.closest(".hadith").dataset.n, text = await translate(lang, n).catch(() => "");
      if (id !== st.view || !p.isConnected) return;
      if (!text) { p.lastChild.textContent = lang === "ur" ? "No Urdu translation is available for this hadith." : "No English translation is available for this hadith."; return; }
      putText([[p, lang, text]]);
    }), { rootMargin: "800px 0px" });
    document.querySelectorAll("[data-need]").forEach(p => fill.observe(p));
    const here = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || id !== st.view) return;
      const n = e.target.dataset.n; if (scrollY < 120 || holding()) return;
      if (n === st.n && recent[0]?.n === n && recent[0]?.c === SLUG) return;
      st.n = n; remember(b, n);
      history.replaceState({ ...history.state, h: readUrl(b, n) }, "", toPath(readUrl(b, n))); fixLinks(document);
      if (!$("panel").hidden && !$("panel").contains(document.activeElement)) panel();
    }), { rootMargin: "-20% 0px -75% 0px" });
    document.querySelectorAll(".hadith").forEach(x => here.observe(x));
    watching = [fill, here];
  }
  const reread = () => { if (st.page === "read") { const id = ++st.view; stopWatch(); read(st.book, st.n, id); } };
  const stopWatch = () => { closeDesktopGloss(); glossObserver?.disconnect(); watching.forEach(w => w.disconnect()); watching = []; release(); };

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
    $("card").innerHTML = `${one ? `<a class="ref" href="#/hadith/${SLUG}/${esc(ns[0])}" title="${esc(refOf(ns))}">${esc(dg(refOf(ns).replace(NAME, shortName(C))))}</a>` : `<b class="ref" title="${esc(refOf(ns))}">${esc(dg(refOf(ns).replace(NAME, shortName(C))))}</b>`}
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
  const aboutText = () => { const a = C.about?.[st.book], t = a && (a[ui] || a.en); return t ? dg(t) : ""; };
  // Only this paragraph changes, so nothing being typed in the panel is lost.
  function paintAbout() { const p = document.querySelector("#panel .bk-about"); if (p) { p.textContent = aboutText(); p.hidden = !p.textContent; } }
  function panel() {
    const meta = books.find(b => b.book === st.book), n = st.n || meta.ns[0];
    const tab = (id, t) => `<button role="tab" aria-selected="${st.tab === id}" data-tab="${id}">${t}</button>`;
    let body;
    if (st.tab === "notes") {
      const nn = order()[0] || n, key = K(nn), others = Object.keys(notes).filter(k => k !== key);
      body = `<h3 style="margin-top:0">${esc(SHORT)} ${esc(dg(nn))}</h3><textarea id="noteT" data-n="${esc(key)}" aria-label="Note on hadith ${esc(nn)}" placeholder="Write a note…">${esc(notes[key] || "")}</textarea><small>Saved on this device.</small>
        ${others.length ? `<h3>Your notes</h3>${others.map(k => `<a class="box" style="display:block" href="${atUrl(...split(k))}"><b>${esc(refName(k))}</b><br>${esc(notes[k].slice(0, 90))}</a>`).join("")}` : ""}`;
    } else {
      const i0 = Math.max(0, meta.ns.indexOf(n) - 6), near = meta.ns.slice(i0, i0 + 16);
      const marked = Object.keys(hl).slice(-12);
      body = `<form data-form="panel"><label class="sr" for="pq">Find hadith containing</label>${I.search}<input id="pq" placeholder="Find hadith containing…" autocomplete="off"></form>
        <h3>About this book</h3><div class="box"><p class="bk-about" dir="auto"${aboutText() ? "" : " hidden"}>${esc(aboutText())}</p>${ui === "ar" ? `<bdi>${esc(title(st.book))}</bdi> من ${esc(NAME)}، وفيه ${dg(meta.count)} حديثًا.` : ui === "ur" ? `<bdi>${esc(title(st.book))}</bdi> ${esc(NAME)} کا حصہ ہے اور اس میں ${dg(meta.count)} احادیث ہیں۔` : `<bdi>${esc(title(st.book))}</bdi> is part of ${esc(NAME)} and has ${meta.count} hadith.`}</div>
        <h3>In this book</h3><div class="box"><b dir="auto">${esc(title(st.book))}</b><div class="chips">${near.map(x => `<a href="${readUrl(st.book, x)}">${dg(x)}</a>`).join("")}</div></div>
        ${marked.length ? `<h3>Your highlights</h3><div class="box"><div class="chips" style="margin:0">${marked.map(k => `<a href="${atUrl(...split(k))}">${esc(dg(refName(k)))}</a>`).join("")}</div></div>` : ""}`;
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
    const glossSetting = st.page === "read" && !window.ipc && glossCollections.has(SLUG) ? `<label class="tog sel">Word gloss<select id="glossS">${[["off","Off"],["en","English"],["ur","Urdu"],["both","English + Urdu"]].map(([v,t]) => `<option value="${v}" ${v === glossMode() ? "selected" : ""}>${t}</option>`).join("")}</select></label><p class="gloss-note">Machine-generated meanings. Some words are not covered.</p>` : "";
    const desktopSettings=window.ipc ? `<label class="tog sel">Control layout<select id="desktopControlsS"><option value="auto">Automatic</option><option value="compact" ${mem.get("desktopControls")==="compact"?"selected":""}>Compact</option></select></label>` : "";
    closeMenu();
    menu(anchor, `<div class="set"><h2>Display settings${closeB('data-do="menu-x"')}</h2>${themes()}${window.ipc?'<div class="desktop-setting-label">Reading text size</div>':""}${seg("size", [["s", window.ipc?"Small":"A", window.ipc?"":"font-size:14px"], ["m", window.ipc?"Medium":"A", window.ipc?"":"font-size:21px"], ["l", window.ipc?"Large":"A", window.ipc?"":"font-size:28px"]])}
      ${seg("font", [["serif", "Source Serif", "font-family:var(--serif)"], ["sans", "Inter", ""]])}<div class="togs"><label class="tog sel">Arabic font<select id="arfS">${Object.entries(ARF).map(([k, v]) => `<option value="${k}" ${k === arKey ? "selected" : ""}>${v[2]}</option>`).join("")}</select></label><p class="sample" lang="ar" dir="rtl">حَدَّثَنَا</p><label class="tog">Numbers and titles<input type="checkbox" id="numsT" ${mem.get("nums", true) ? "checked" : ""}></label>${desktopSettings}${window.ipc?`<label class="tog sel">Word-by-word font size<select id="desktopGlossSizeS">${[["s","Small"],["m","Medium"],["l","Large"]].map(([v,t])=>`<option value="${v}" ${mem.get("desktopGlossSize","m")===v?"selected":""}>${t}</option>`).join("")}</select></label>`:""}${glossSetting}</div></div>`);
  }
  // Changing language changes the menus, the names and the hadith text, then reloads.
  function setUi(v) { if (v === ui) return; mem.set("ui", v); if(window.ipc){location.reload();return;} mem.set("ver", v === "ur" ? "arur" : v === "ar" ? "ar" : "aren"); mem.set("par", innerWidth >= 992 && v !== "ar" ? ["ar", v] : null); mem.set("narr", v === "ur" ? "ur" : "ar"); location.reload(); }
  function setPar(v) { if(window.ipc){st.sheet=false;mem.set("comp",false);} par = v; mem.set("par", v); reread(); }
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
    $("picker").innerHTML = `<header class="ph"><h2>Books</h2>${closeB('data-do="close"')}</header><div class="books"><button class="colname" data-do="cols"><span>${esc(pk.en)}</span><small>▼</small></button>${pk.books.map(x => `${x.g && x.g !== g ? `<h3>${esc(g = x.g)}</h3>` : ""}<button dir="auto" data-book="${x.book}" ${x === meta ? 'aria-current="true"' : ""}>${esc(x.t)}${alt(x)}</button>`).join("")}</div>
      <div class="pane"><header><button class="ic plain back" data-do="books" aria-label="Back to books">${I.left}</button><h2 dir="auto">${esc(meta.t)}</h2>${closeB('data-do="close"')}</header>
      <div class="tiles">${meta.ns.map(n => `<a href="${readUrl(meta.book, n, pk.slug)}" ${n === st.n && meta.book === st.book && pk.slug === SLUG && st.page === "read" ? 'aria-current="true"' : ""}>${esc(dg(n))}</a>`).join("")}</div></div>`;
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
    closeMenu(); $("drop").classList.remove("athome"); $("drop").removeAttribute("style");
    $("drop").innerHTML = `<form data-form="find" role="search"><label><span class="sr">Search</span>${I.search}<input id="fq" autocomplete="off" placeholder="Search books, words, numbers…"><button aria-label="Search">${I.right}</button></label>${closeB('data-do="drop-x"')}</form><div id="hits"></div>`;
    $("drop").hidden = false; $("fq").value = st.page === "read" ? title(st.book) : st.page === "search" ? st.q || "" : ""; $("fq").focus(); $("fq").select(); suggest();
  }
  // "74", "muslim 74", "abu dawud 12": a hadith reference
  const flat = t => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function reference(q) {
    q = latin(q).replace(/(?<=\w):(?=\d)/g," ");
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
        const row = t => `<a class="hit" href="${readUrl(b.book, ref.n, k.slug)}"><b>${esc(k.en)} ${esc(dg(ref.n))}</b><p dir="auto">${esc(t)}</p></a>${all}`;
        $("hits").innerHTML = row(b.t);
        const t = await translate("en", ref.n, k).catch(() => "");
        if (id === dropJob && t && $("hits")) $("hits").innerHTML = row(t);
        return;
      }
    }
    const names = low ? cols.filter(c => flat(c.en).includes(flat(low) || "\n") || c.ar.includes(q)).slice(0, 4) : [];
    const hit = low ? books.filter(x => x.t.toLowerCase().includes(low)).slice(0, 3) : [];
    $("hits").innerHTML = names.map(c => `<a class="hit" href="#/c/${c.slug}"><b>${esc(c.en)}</b><p>${num(c.count)} hadith</p></a>`).join("")
      + hit.map(x => `<h3 dir="auto">${esc(x.t)}</h3><div class="tiles">${x.ns.slice(0, 16).map(n => `<a href="${readUrl(x.book, n)}">${esc(dg(n))}</a>`).join("")}</div>`).join("") + all;
  }
  // These two must stay the same as in scripts/build-app-data.mjs.
  const enWords = t => t.normalize("NFD").replace(/[̀-ͯ'`’‘ʿʾʻʼ]/g, "").toLowerCase().match(/[a-z]+/g)?.map(w => w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w) || [];
  const arWords = t => t.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").match(/[ء-ي]+/g)?.map(w => w.replace(/^(?:[وفبك]?ال|لل)(?=.{3})/, "")) || [];
  const searchSize=128,chunk=async()=>[];
  async function lookup(){return {lang:"en",ids:[],ws:[],size:searchSize};}
  function offlineHasAudio(i){
    const c=colOf(i);return c?.offlineAudio && i>=c.start && i<c.start+c.offlineAudio;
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
  // Additive Arabic text pilot. This never enters the existing ordinal/audio collections.
  const ARABIC_PILOT = {};
  const ARABIC_PILOT_MEDIA = "/arabic-text/";
  async function pilotAsset(path, expected, fallback) {
    async function read(url) {
      const resp = await fetch(url, { credentials: "omit" });
      if (!resp.ok) throw Error("Arabic text asset unavailable");
      const bytes = await resp.arrayBuffer();
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)), x=>x.toString(16).padStart(2,"0")).join("");
      if (hash!==expected) throw Error("Arabic text asset integrity check failed");
      return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    }
    try { return await read(ARABIC_PILOT_MEDIA+path); } catch { return read(fallback); }
  }
  const arabicPilotData = keep(() => pilotAsset("shamela-index-5be41e99b50b.json","5be41e99b50b30c7884cc638e4228fc9e351e85e7809b5c0898da603d3240a64","/arabic-text/shamela-index-5be41e99b50b.json"));
  const arabicPilotProfiles = keep(() => pilotAsset("shamela-profiles-5bddd945ae51.json","5bddd945ae5125d6b2af66fed1245c8e25c5fd19617604a56e6e308b667124c8","/arabic-text/shamela-profiles-5bddd945ae51.json"));

  const pilotUrl = (kind, id) => "#/arabic-text/" + kind + "/" + encodeURIComponent(id);
  const pilotWords = s => s.replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").match(/[\u0621-\u063a\u0641-\u064a]+/g) || [];
  function pilotBookLinks() { if(!Object.keys(ARABIC_PILOT).length)return '';
    return '<section class="pilot-text-collections"><h2>No audio collections</h2><p>Read these collections in Arabic.</p><ul class="colls">' + Object.entries(ARABIC_PILOT).map(([k,b]) => `<li><a href="${pilotUrl("book",k)}"><b>${esc(b.en)}</b><small class="arname" lang="ar" dir="rtl">${esc(b.ar)}</small><small>${num(b.count)} Arabic records · No audio</small></a></li>`).join("") + "</ul></section>";
  }
  function pilotFind(d,q) {
    const lists=[...new Set(pilotWords(q))].map(t=>d.postings[t]||[]).sort((a,b)=>a.length-b.length);
    if(!lists.length)return [];
    return lists.slice(1).reduce((a,b)=>{const l=new Set(b);return a.filter(i=>l.has(i))},lists[0]);
  }
  async function pilotSearch(q,id) { if(!Object.keys(ARABIC_PILOT).length)return;
    if(!pilotWords(q).length)return;
    const box=$("arabicPilotSearch"); if(!box)return;
    try{
      const d=await arabicPilotData("v1");if(id!==st.view||$("arabicPilotSearch")!==box)return;
      const matches=pilotFind(d,q);if(!matches.length)return;
      let only="",max=12;
      const draw=()=>{
        const ids=only?matches.filter(i=>d.rows[i].book_id===only):matches;
        box.innerHTML=`<h2>Arabic text collections</h2><p class="count" role="status">${num(ids.length)} results · No audio</p><label>Collection <select aria-label="Arabic text collection"><option value="">All</option>${Object.entries(ARABIC_PILOT).map(([k,b])=>`<option value="${esc(k)}" ${only===k?"selected":""}>${esc(b.en)}</option>`).join("")}</select></label>`+ids.slice(0,max).map(i=>{
          const r=d.rows[i],b=ARABIC_PILOT[r.book_id];return `<a class="item-card" href="${pilotUrl("record",r.id)}"><h3>${esc(b.en)} · ${esc(r.source_number)}</h3><p lang="ar" dir="rtl">${cut(r.arabic,pilotWords(q),pilotWords)}</p></a>`;
        }).join("")+(ids.length>max?'<button type="button" class="btn ghost" data-pilot-more>Show more Arabic text results</button>':"");
      };
      box.onchange=e=>{if(e.target.matches("select")){only=e.target.value;max=12;draw();box.querySelector("select")?.focus()}};
      box.onclick=e=>{if(e.target.closest("[data-pilot-more]")){max+=12;draw()}};
      draw();
    }catch(e){if(id===st.view&&$("arabicPilotSearch")===box)box.innerHTML="<p>Arabic text collections didn’t load. Other search results are unaffected.</p>"}
  }
  async function pilotPage(kind,encoded,id) {
    let key;try{key=decodeURIComponent(encoded||"")}catch{key=""}
    const book=kind==="book"?ARABIC_PILOT[key]:null;
    shell("arabic-text",book?esc(book.en):kind==="record"?"Arabic narration":"Arabic text collections",'<div id="arabicPilotPage">Loading…</div>');
    if(kind!=="book"&&kind!=="record"){$("arabicPilotPage").innerHTML=pilotBookLinks();return}
    const [d,profiles]=await Promise.all([arabicPilotData("v1"),book?arabicPilotProfiles("v1").catch(()=>null):null]);if(id!==st.view)return;
    const box=$("arabicPilotPage");
    if(book) {
      const rr=d.rows.filter(r=>r.book_id===key);let start=0;
      const found=profiles?.books?.find(x=>x.edition_id===key);
      const profile=found||book.profile, evidence=(profile?.public_evidence||[]).filter(u=>{try {const p=new URL(u);return p.protocol==="https:"&&!p.username&&!p.password}catch{return false}});
      const credit=profile?`<section aria-label="Book attribution"><h2>About this collection</h2><p><strong>Attributed to:</strong> ${esc(profile.author_verified_name)}</p><p>${esc(profile.purpose_en)}</p><p>${esc(profile.composition_note)}</p><p>${esc(profile.attribution_note)}</p>${evidence.length?`<p>${evidence.map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Source ${i+1}</a>`).join(" · ")}</p>`:""}</section>`:"";

      box.innerHTML=`<p lang="ar" dir="rtl">${esc(book.ar)} · ${esc(book.author)}</p><p>${esc(book.editionNote)} · No audio · ${num(rr.length)} records</p><p><a href="#/collections">All collections</a></p>${credit}<div aria-label="Arabic narrations" data-continuous-records></div><button type="button" class="btn ghost" data-continuous-more>Load more narrations</button>`;

      const list=box.querySelector("[data-continuous-records]");
      const more=box.querySelector("[data-continuous-more]");
      let observer;
      function append() {
        if(id!==st.view||!box.isConnected){observer?.disconnect();return;}
        const slice=rr.slice(start,start+30);
        const cards=slice.map(r=>`<article class="item-card"><h2 style="font-size:1rem"><a href="${pilotUrl("record",r.id)}" aria-label="Open record ${esc(r.source_number)}">#${esc(r.source_number)}</a></h2><p lang="ar" dir="rtl" style="font:1.55rem/2 var(--ar);white-space:pre-wrap;margin-block:.35em">${esc(r.arabic)}</p></article>`).join("");
        list.insertAdjacentHTML("beforeend",cards);
        start+=slice.length;
        if(start>=rr.length){
          if(document.activeElement===more){const last=list.lastElementChild?.querySelector("a");last?.focus({preventScroll:true});}
          observer?.disconnect();more.hidden=true;
        }
      }
      more.onclick=()=>{
        const before=list.childElementCount;append();
        list.children[before]?.querySelector("a")?.focus({preventScroll:true});
      };
      append();
      if(start<rr.length&&"IntersectionObserver" in window){
        observer=new IntersectionObserver(entries=>{
          if(!entries.some(e=>e.isIntersecting))return;
          observer.unobserve(more);append();
          if(start<rr.length)observer.observe(more);
        },{rootMargin:"320px"});
        observer.observe(more);
      }
      return;

    }
    const r=kind==="record"?d.rows.find(r=>r.id===key):null;
    if(!r){box.textContent="No matching record in these Arabic text collections.";return;}
    const sourceLink = /^https:\/\/shamela\.ws\/book\/\d+\/\d+$/.test(r.source_url||"") ? ` · <a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">View source</a>` : "";
    const b=ARABIC_PILOT[r.book_id];document.title=b.en+" "+r.source_number+" | hadith.to";
    box.innerHTML=`<article class="item-card"><h2>${esc(b.en)} · Source ${esc(r.source_number)}</h2><p lang="ar" dir="rtl" style="font:1.55rem/2 var(--ar);white-space:pre-wrap">${esc(r.arabic)}</p><p class="count">Source page ${esc(r.source_page)} · Record ${esc(r.id)} · No audio${sourceLink}</p></article><p><a href="${pilotUrl("book",r.book_id)}">Browse this collection</a></p>`;
  }

  function topicChooser(){
    return '<nav class="desktop-topic-list" aria-label="Topics">'+TOPICS.map(t=>`<a class="pill" href="#/topics/${topicKey(t)}">${esc(topicTitle(t))}</a>`).join('')+'</nav>';
  }
  function topicsPage(id){
    shell("topics","Topics",'<p>Browse by topic keyword in the offline library. Results are text matches, not a thematic classification.</p>'+topicChooser());
    restoreScroll(id);
  }
  async function searchPage(q,id,topic=null){
    st.page=topic?"topics":"search";st.q=q;frame();
    document.title=(topic?topicTitle(topic)+" • Topics":"Search")+" | hadith.to";
    main.innerHTML=`<div class="page results"><h1>${topic?esc(topicTitle(topic)):q?"Search results":"Search"}</h1><a class="pill" href="#/topics">${topic?"All topics":"Topics"}</a><form data-form="page" role="search" style="margin:16px 0"><label class="seek" style="width:100%;height:48px"><span class="sr">Search installed collections</span>${I.search}<input id="sq" dir="auto" style="flex:1;min-width:0;border:0;outline:0;background:none" value="${esc(q)}" placeholder="Search installed text"></label></form><div id="out" role="status">${q?"Searching installed text…":""}</div></div>`;
    scrollTo(0,0);
    if(!q){$("sq").focus();return;}
    const ref=reference(q),k=ref&&await openCol(ref.c).catch(()=>null);
    if(id!==st.view)return;
    const book=k?.at.get(ref?.n);
    if(book){$("out").innerHTML=`<a class="item-card" href="${atUrl(k.slug,ref.n)}"><h2>${esc(k.en)} ${esc(ref.n)}</h2></a>`;restoreScroll(id);return;}
    const hits=await json("/sync-search.json?q="+encodeURIComponent(q));
    if(id!==st.view)return;
    if(hits.busy){$("out").textContent="Another search is finishing. Submit again in a moment.";return;}
    let shown=Math.max(20,Math.min(120,Number(history.state?.returnView?.shown)||0));
    const paint=()=>{
      const rows=hits.results.slice(0,shown);
      $("out").innerHTML=`<p class="count">${num(hits.total)} installed text matches</p>`+rows.map(r=>`<a class="item-card" href="${atUrl(r.slug,r.n)}"><h2>${esc(r.title)} ${esc(r.n)}</h2><p dir="auto">${esc(r.snippet)}</p></a>`).join("")+(shown<hits.results.length?'<button class="btn" type="button" id="offlineMore">Show more</button>':hits.total>hits.results.length?'<p>Showing the first 120 matches. Refine the query for more targeted results.</p>':'');
      $("offlineMore")?.addEventListener("click",()=>{shown+=20;paint();});
    };
    paint();restoreScroll(id);
  }

  // ---------- pages ----------
  // ---------- collections, languages, library, help, about (only real numbers and real features) ----------
  const num = x => x.toLocaleString(ui === "ar" ? "ar-EG" : ui === "ur" ? "ur-PK-u-nu-arabext" : "en-US");
  const shell = (page, title, body) => { st.page = page; frame(); document.title = `${title} | hadith.to`; main.innerHTML = `<div class="page info"><h1>${title}</h1>${body}</div>`; scrollTo(0, 0); };
  function collectionsPage() {
    const tags = c => c.langs.map(l => `<span>${{ ar: "Arabic", en: "English", ur: "Urdu" }[l]}</span>`).join("") + (c.ua ? "<span>Urdu audio</span>" : "");
    shell("collections", "Collections", `<ul class="colls">${cols.map(c => `<li><a href="#/c/${c.slug}"><b dir="auto">${esc(c.en)}</b>${ui === "en" ? `<small class="arname" lang="ar" dir="rtl">${esc(c.ar)}</small>` : ""}<small>${num(c.count)} hadith</small><div class="tags">${tags(c)}</div></a></li>`).join("")}</ul>` + pilotBookLinks());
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
  function correctionsPage() {
    shell("corrections", "Report a correction", `<p class="lead">If you notice an issue in a hadith’s Arabic text, translation, reference, or audio, report it from that hadith’s Discussion.</p>
      <ol><li>Find the hadith with <a href="#/search">Search</a>. Open its Discussion from the hadith’s menu.</li><li>Choose <b>Sign in to join</b>. Discussion posts are public, so leave out personal details.</li><li>Post the collection and hadith number, the language or edition, and what should change. For audio, include the voice or language and the approximate time. If you have a source, include a reference or link.</li></ol>
      <p><a class="btn soft" href="#/compare/bukhari/1">See an example hadith discussion</a></p>
`);
  }
  function aboutPage() {
    shell("about", "About Hadith.to", `${SITE.about ? siteAboutText() : ""}
      <p class="lead">Hadith.to is a free place to read, search and listen to the Noble Hadith.</p>
      <section><h2>Our mission</h2><p>Make complete hadith collections easier to read and listen to, and work toward access in every living language. That’s a long-term goal, not a description of what’s available today.</p></section>
      <section><h2>Why listening matters</h2><p>Audio makes it easier to follow the text, repeat a narration for memorization, or study when it’s hard to read a screen. Where word timings are available, highlighting lets you follow the recitation in the text.</p></section>
      <section><h2>Long-term access</h2><p>We want the library to stay free and be maintained for future readers and listeners.</p></section>`);
  }

  function classicsShelf() {
    const title = ui === "ar" ? "الكتب العربية المسموعة" : ui === "ur" ? "عربی کلاسیکی کتب" : "Arabic Classics";
    const entries = [
      ["alfiyyah-ibn-malik", "ألفية ابن مالك", "Alfiyyat Ibn Mālik"],
      ["aqidah-tahawiyyah", "العقيدة الطحاوية", "Al-ʿAqīdah al-Ṭaḥāwiyyah"]
    ];
    return `<section class="shelf" id="arabicWordLibrary" aria-labelledby="arabicWordLibraryTitle" style="order:7;width:100%;margin-top:40px;scroll-margin-top:88px"><h2 id="arabicWordLibraryTitle">${title}</h2><ol class="index">${entries.map(([id, ar, en]) => `<li><a href="/arabic-book?book=${id}"><span class="nm" dir="auto">${ui === "en" ? en : ar}</span><small lang="ar" dir="rtl">${ui === "en" ? ar : ""}</small></a></li>`).join("")}</ol></section>`;
  }
  function home() {
    st.page = "home"; frame(); document.title = "Hadith — Read, Search & Listen | hadith.to";
    const l = last(), total = cols.reduce((a, c) => a + c.count, 0), ur = cols.reduce((a, c) => a + (c.ua || 0), 0), main6 = cols.slice(0, 6);
    const rec = recent.filter(r => bySlug[r.c]).slice(0, 4), keepers = saved.filter(k => bySlug[split(k)[0]]).slice(0, 8), t = { en: 0, ar: 1, ur: 2 }[ui];
    const fact = (n, x) => `<li><b>${n}</b><span>${x}</span></li>`, how = (icon, h, p) => `<li>${icon}<h3>${h}</h3><p>${p}</p></li>`;
    main.innerHTML = `<div class="page front"><span class="banner-m" role="img" aria-label="الحديث النبوي"></span><form class="homeseek" data-form="home" role="search"><label>${I.search}<span class="sr">Search</span><input id="hq" autocomplete="off" enterkeyhint="search" placeholder="Search books, words, numbers…"><button aria-label="Search">${I.right}</button></label></form><i class="orn"></i>
      <h1 class="sr">hadith.to</h1>${SITE.home ? `<p class="home-intro" dir="auto">${esc(SITE.home)}</p>` : ""}<div class="shelves">${(() => { const S = [["The Six Books", "الكتب الستة", "صحاح ستہ", ["bukhari","muslim","abudawud","tirmidhi","nasai","ibnmajah"]], ["Other Major Collections", "مصنفات كبرى أخرى", "دیگر بڑے مجموعے", ["malik","darimi","musnad-ahmad","ibn-khuzaymah","al-muntaqa-ibn-al-jarud"]], ["Hadith of Rulings", "أحاديث الأحكام", "احادیثِ احکام", ["umdat-al-ahkam","bulugh-al-maram","al-ilmam"]], ["Selections and Character", "مختارات وآداب وشمائل", "انتخاب، آداب اور شمائل", ["riyad","mishkat","al-lulu-wal-marjan","al-adab-al-mufrad","shamail"]], ["Forty Hadith", "الأربعينات", "اربعین", ["nawawi40","qudsi40","shahwaliullah40"]]], used = new Set(S.flatMap(x => x[3])), rest = cols.filter(c => !used.has(c.slug)); return [...S.map(([en, ar, ur, sl]) => [ui === "ar" ? ar : ui === "ur" ? ur : en, sl.map(x => cols.find(c => c.slug === x)).filter(Boolean)]), [ui === "ar" ? "أخرى" : ui === "ur" ? "دیگر" : "More", rest]].filter(([, g]) => g.length).map(([h, g]) => `<section class="shelf"><h2>${esc(h)}</h2><ol class="index">${g.map(c => `<li><a href="#/c/${c.slug}"><span dir="auto" class="nm">${esc(c.en)}</span><small>${num(c.count)}</small></a></li>`).join("")}</ol></section>`).join(""); })()}</div>
      <i class="orn"></i><p class="go"><a href="${readUrl(l.b, l.n, l.c)}">${recent.length ? "Continue Reading" : "Start Reading"}</a><button data-do="home-listen">Listen</button><a href="#/today">Hadith of the Day</a></p>
      ${rec.length ? `<ul class="lately">${rec.map(r => `<li><a href="${readUrl(r.b, r.n, r.c)}"><span dir="auto">${esc(r.t || "")}</span><small dir="auto">${esc(shortName(bySlug[r.c]))} ${esc(dg(r.n || ""))}</small></a></li>`).join("")}</ul>` : ""}${classicsShelf()}</div>`;
    if (location.hash === "#arabicWordLibrary") requestAnimationFrame(() => $("arabicWordLibrary")?.scrollIntoView({block:"start"}));
    else scrollTo(0, 0);
    homeSeen?.disconnect(); root.classList.remove("seekout");
    homeSeen = new IntersectionObserver(([e]) => root.classList.toggle("seekout", !e.isIntersecting), { rootMargin: "-72px 0px 0px 0px" });
    homeSeen.observe(main.querySelector(".homeseek"));
  }
  let homeSeen;
  const safeHref = h => /^(https:\/\/|\/|#\/|mailto:)/.test(String(h || "")) ? String(h) : "#";
  function md(src) {
    const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, href) => `<a href="${esc(safeHref(href.replace(/&amp;/g, "&")))}">${txt}</a>`);
    return String(src || "").split(/\n\s*\n/).map(block => {
      const lines = block.split("\n"), h = block.match(/^(#{1,3})\s+(.+)/);
      if (h) return `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`;
      if (lines.every(l => /^\s*[-*]\s+/.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`).join("")}</ul>`;
      if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lines.map(l => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
      if (/^>\s?/.test(block)) return `<blockquote>${inline(block.replace(/^>\s?/gm, ""))}</blockquote>`;
      return `<p dir="auto">${lines.map(inline).join("<br>")}</p>`;
    }).join("");
  }
  async function customPage(slug, id) {
    const p = await fetch(`https://media.hadith.to/site-data/pages/${slug}.json`, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (id !== st.view) return;
    if (!p || !p.title) { shell("info", "Page not found", `<p>This page does not exist (yet).</p><p><a href="#/">Go home</a></p>`); return; }
    shell("info", esc(p.title), `<div class="cms-page" dir="auto">${md(p.body)}</div>`);
    if (p.seo_desc) setTimeout(() => { const m = document.head.querySelector('meta[name="description"]'); m && m.setAttribute("content", p.seo_desc); }, 3500);
  }
  // ---------- site settings from the admin ----------
  const SITE = { notice: "", about: "", home: "" };
  const siteAboutText = () => `<div class="admin-text" dir="auto">${SITE.about.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join("")}</div>`;
  fetch("/settings.json").then(r => r.ok ? r.json() : {}).then(s => {
    Object.assign(SITE, s || {});
    if (SITE.notice) { const b = document.createElement("div"); b.className = "site-notice"; b.setAttribute("role", "note"); b.dir = "auto"; b.textContent = SITE.notice; document.body.prepend(b); }
    if (st.page === "home" || st.page === "info" || (SITE.menu || []).length || SITE.daily) route();
  }).catch(() => {});
  // ---------- search-engine tags ----------
  function seoTags() {
    const path = location.pathname, url = "https://hadith.to" + path + (path === "/search" ? location.search : "");
    const m = path.match(/^\/([a-z0-9-]+)\/(\d+[a-z]?)\/?$/i), box = m && document.getElementById("h" + m[2]);
    const txt = el => (el?.textContent || "").replace(/\s+/g, " ").trim();
    const en = box ? txt(box.querySelector(".v.en, [lang=en]")) : "", ar = box ? txt(box.querySelector(".v.ar, [lang=ar]")).replace(/^[0-9٠-٩]+/, "") : "";
    const desc = (en || ar || SITE.seo_desc || "A free library for reading and listening to hadith: Arabic text with recitation that highlights each word, and English and Urdu meanings.").slice(0, 160);
    const title = m && bySlug[m[1]] ? `${bySlug[m[1]].en} ${m[2]} — hadith.to` : document.title;
    if (m && document.title !== title) document.title = title;
    const set = (attr, key, val) => { let e = document.head.querySelector(`meta[${attr}="${key}"]`); if (!e) { e = document.createElement("meta"); e.setAttribute(attr, key); document.head.appendChild(e); } e.setAttribute("content", val); };
    set("name", "description", desc); set("property", "og:title", title.replace(/ — hadith\.to$| \| hadith\.to$/, "")); set("property", "og:description", desc);
    set("property", "og:url", url); set("property", "og:type", m ? "article" : "website"); set("property", "og:site_name", "hadith.to");
    set("property", "og:image", "https://hadith.to/social-card.png"); set("name", "twitter:card", "summary_large_image");
    let c = document.head.querySelector('link[rel="canonical"]'); if (!c) { c = document.createElement("link"); c.rel = "canonical"; document.head.appendChild(c); } c.href = url;
    let ld = document.getElementById("ld"); if (!ld) { ld = document.createElement("script"); ld.type = "application/ld+json"; ld.id = "ld"; document.head.appendChild(ld); }
    ld.textContent = JSON.stringify(m && bySlug[m[1]] ? { "@context": "https://schema.org", "@type": "CreativeWork", name: title.replace(/ — hadith\.to$/, ""), url, inLanguage: en ? ["ar", "en"] : ["ar"], isPartOf: { "@type": "Book", name: bySlug[m[1]].en }, ...(ar ? { text: ar } : {}) }
      : { "@context": "https://schema.org", "@type": "WebSite", name: "hadith.to", url: "https://hadith.to/" });
  }
  let seoT, seoT2; new MutationObserver(() => { clearTimeout(seoT); clearTimeout(seoT2); seoT = setTimeout(seoTags, 400); seoT2 = setTimeout(seoTags, 3000); }).observe(document.querySelector("title"), { childList: true });
  addEventListener("load", () => setTimeout(seoTags, 1500));
  const NOTES = {"bukhari": {"en": "Compiled by Muhammad ibn Isma'il al-Bukhari, who died in 256 AH (870 CE). It gathers Prophetic hadith into 97 thematic books, each split into topical chapters, starting with the beginning of revelation. Sunni scholars broadly rank it as the most authentic book after the Quran.", "ur": "اسے امام محمد بن اسماعیل بخاری نے مرتب کیا، جن کی وفات 256 ھ / 870ء میں ہوئی۔ اس میں احادیثِ نبویہ 97 موضوعاتی کتابوں میں جمع کی گئی ہیں، ہر کتاب موضوعاتی ابواب میں تقسیم ہے، اور آغاز بدءِ وحی سے ہوتا ہے۔ اہلِ سنت کے علما عموماً اسے قرآن کے بعد سب سے صحیح کتاب قرار دیتے ہیں۔", "ar": "جمعه محمد بن إسماعيل البخاري المتوفى سنة 256 هـ / 870 م. يضم الأحاديث النبوية في 97 كتابًا موضوعيًا، يُقسَم كلٌّ منها إلى أبواب بحسب الموضوع، ويبدأ ببدء الوحي. ويعدّه علماء أهل السنة عمومًا أصحَّ كتاب بعد القرآن.", "url": "https://qaf.ai/books/sahih-al-bukhari"}, "muslim": {"en": "Compiled by Muslim ibn al-Hajjaj, who died in 261 AH (875 CE). It collects hadith the compiler judged authentic, ordered by topics of jurisprudence; the chapter headings were added later by commentators such as al-Nawawi. Sunni scholars generally place it second in authenticity after al-Bukhari's collection.", "ur": "اسے امام مسلم بن حجاج نے مرتب کیا، جن کی وفات 261 ھ / 875ء میں ہوئی۔ اس میں وہ احادیث جمع ہیں جنہیں مصنف نے صحیح سمجھا، اور یہ فقہی موضوعات کی ترتیب پر ہے؛ ابواب کے عنوانات بعد میں امام نووی جیسے شارحین نے قائم کیے۔ اہلِ سنت کے علما عموماً صحت میں اسے صحیح بخاری کے بعد دوسرا درجہ دیتے ہیں۔", "ar": "جمعه مسلم بن الحجاج المتوفى سنة 261 هـ / 875 م. يضم الأحاديث التي حكم مصنفه بصحتها، مرتبةً على موضوعات الفقه، وقد وضع تراجم الأبواب لاحقًا شُرّاحٌ مثل النووي. ويضعه علماء أهل السنة عمومًا في المرتبة الثانية من حيث الصحة بعد صحيح البخاري.", "url": "https://qaf.ai/books/sahih-muslim"}, "abudawud": {"en": "Compiled by Abu Dawud Sulayman ibn al-Ash'ath al-Sijistani, who died in 275 AH (889 CE). One of the six canonical Sunni books, it centres on hadith used for legal rulings, grouped by subject. The printed edition numbers 5,274 hadith. Most scholars rank it third among the six books.", "ur": "اسے امام ابو داود سلیمان بن اشعث سجستانی نے مرتب کیا، جن کی وفات 275 ھ / 889ء میں ہوئی۔ اہلِ سنت کی صحاحِ ستہ میں شامل یہ کتاب زیادہ تر احکام سے متعلق احادیث پر مشتمل ہے، جو موضوع وار جمع کی گئی ہیں۔ مطبوعہ نسخے میں 5,274 احادیث ہیں۔ اکثر علما اسے کتبِ ستہ میں تیسرا درجہ دیتے ہیں۔", "ar": "جمعه أبو داود سليمان بن الأشعث السجستاني المتوفى سنة 275 هـ / 889 م. وهو أحد الكتب الستة عند أهل السنة، ويُعنى بأحاديث الأحكام مجموعةً بحسب الموضوع. وعدد أحاديثه في الطبعة المطبوعة 5,274 حديثًا. ويجعله أكثر العلماء ثالثَ الكتب الستة.", "url": "https://qaf.ai/books/sunan-abi-dawud"}, "tirmidhi": {"en": "Compiled by Abu Isa Muhammad ibn Isa al-Tirmidhi, who died in 279 AH (892 CE). Also known as al-Jami', it is one of the six canonical Sunni collections. Its books run by theme, from worship through transactions, ethics and virtues. Scholars have ranked it differently, some third among the six and al-Dhahabi below Abu Dawud and al-Nasa'i.", "ur": "اسے امام ابو عیسیٰ محمد بن عیسیٰ ترمذی نے مرتب کیا، جن کی وفات 279 ھ / 892ء میں ہوئی۔ یہ \"الجامع\" کے نام سے بھی معروف ہے اور اہلِ سنت کی چھ مستند کتبِ حدیث میں سے ایک ہے۔ اس کی کتابیں موضوع وار ہیں: عبادات سے معاملات، اخلاق اور فضائل تک۔ علما نے اس کا درجہ مختلف بیان کیا ہے؛ بعض نے اسے کتبِ ستہ میں تیسرا رکھا، اور امام ذہبی نے ابو داود اور نسائی کے بعد۔", "ar": "جمعه أبو عيسى محمد بن عيسى الترمذي المتوفى سنة 279 هـ / 892 م. ويُعرف أيضًا بالجامع، وهو أحد الكتب الستة عند أهل السنة. وتتوالى كتبه بحسب الموضوع، من العبادات إلى المعاملات والآداب والفضائل. وقد اختلف العلماء في رتبته، فجعله بعضهم ثالث الكتب الستة، وجعله الذهبي دون أبي داود والنسائي.", "url": "https://qaf.ai/books/sunan-al-tirmidhi"}, "nasai": {"en": "Compiled by Abu Abd al-Rahman al-Nasa'i, who died in 303 AH (915 CE). Also called al-Mujtaba or al-Sunan al-Sughra, it is a collection of legal hadith and one of the six canonical books. It is divided by legal topic into books and chapters. Ibn Hajar judged it to have the fewest weak reports among the four Sunan.", "ur": "اسے امام ابو عبد الرحمٰن نسائی نے مرتب کیا، جن کی وفات 303 ھ / 915ء میں ہوئی۔ اسے \"المجتبیٰ\" یا \"السنن الصغریٰ\" بھی کہا جاتا ہے؛ یہ احکام کی احادیث کا مجموعہ اور کتبِ ستہ میں سے ایک ہے۔ یہ فقہی موضوعات کے لحاظ سے کتابوں اور ابواب میں منقسم ہے۔ حافظ ابن حجر کے نزدیک سننِ اربعہ میں اس میں ضعیف روایات سب سے کم ہیں۔", "ar": "جمعه أبو عبد الرحمن النسائي المتوفى سنة 303 هـ / 915 م. ويُسمّى أيضًا المجتبى أو السنن الصغرى، وهو مجموع في أحاديث الأحكام وأحد الكتب الستة. وهو مقسم بحسب أبواب الفقه إلى كتب وأبواب. ورأى ابن حجر العسقلاني أنه أقل السنن الأربعة أحاديثَ ضعيفة.", "url": "https://qaf.ai/books/sunan-al-nasai"}, "ibnmajah": {"en": "Compiled by Ibn Majah, who died in 273 AH (887 CE). It is a hadith collection counted sixth among the major canonical works, arranged by legal theme. It is noted for clear ordering and little repetition, but ranked lowest of the four Sunan.", "ur": "اسے امام ابن ماجہ نے مرتب کیا، جن کی وفات 273 ھ / 887ء میں ہوئی۔ یہ حدیث کا مجموعہ ہے جو بڑی مستند کتابوں میں چھٹے نمبر پر شمار ہوتا ہے، اور فقہی موضوعات کی ترتیب پر ہے۔ یہ واضح ترتیب اور کم تکرار کے لیے معروف ہے، لیکن سننِ اربعہ میں اس کا درجہ سب سے نیچے ہے۔", "ar": "جمعه ابن ماجه المتوفى سنة 273 هـ / 887 م. وهو مجموع حديثي يُعدّ سادسَ الكتب الكبرى المعتمدة، مرتب على الموضوعات الفقهية. ويُعرف بوضوح ترتيبه وقلة تكراره، لكنه أدنى السنن الأربعة رتبةً.", "url": "https://qaf.ai/books/sunan-ibn-majah"}, "malik": {"en": "Compiled by Malik ibn Anas, who died in 179 AH (795 CE); this recension was transmitted by Yahya ibn Yahya al-Laythi (d. 234 AH). It mixes Prophetic hadith with sayings of Companions and Successors and Malik's own rulings, in thematic books from worship to conduct. It is the best-known recension of al-Muwatta.", "ur": "اسے امام مالک بن انس نے مرتب کیا، جن کی وفات 179 ھ / 795ء میں ہوئی؛ یہ روایت یحییٰ بن یحییٰ لیثی (وفات 234 ھ) سے منقول ہے۔ اس میں احادیثِ نبویہ کے ساتھ صحابہ و تابعین کے اقوال اور امام مالک کے اپنے فتاویٰ شامل ہیں، جو عبادات سے آداب تک موضوعاتی کتابوں میں ہیں۔ یہ موطا کی سب سے معروف روایت ہے۔", "ar": "جمعه مالك بن أنس المتوفى سنة 179 هـ / 795 م، وهذه الرواية رواها يحيى بن يحيى الليثي (ت 234 هـ). يجمع بين الأحاديث النبوية وأقوال الصحابة والتابعين واجتهادات مالك نفسه، في كتب موضوعية من العبادات إلى الآداب. وهي أشهر روايات الموطأ.", "url": "https://qaf.ai/books/muwatta-malik-riwayat-yahya"}, "darimi": {"en": "Compiled by Abu Muhammad al-Darimi, who died in 255 AH (869 CE). Also known as Musnad al-Darimi and counted among the Nine Books, it is in fact arranged by legal and doctrinal chapters, which is why editors often call it Sunan. It has over 1,370 chapters. Ibn Hajar placed it no lower than the four Sunan.", "ur": "اسے امام ابو محمد دارمی نے مرتب کیا، جن کی وفات 255 ھ / 869ء میں ہوئی۔ یہ \"مسند الدارمی\" کے نام سے بھی معروف ہے اور کتبِ تسعہ میں شمار ہوتی ہے، لیکن درحقیقت فقہی اور اعتقادی ابواب پر مرتب ہے، اسی لیے محققین اکثر اسے \"سنن\" کہتے ہیں۔ اس میں 1,370 سے زائد ابواب ہیں۔ حافظ ابن حجر نے اسے سننِ اربعہ سے کم درجہ نہیں دیا۔", "ar": "جمعه أبو محمد الدارمي المتوفى سنة 255 هـ / 869 م. ويُعرف أيضًا باسم مسند الدارمي ويُعدّ من الكتب التسعة، لكنه في الحقيقة مرتب على الأبواب الفقهية والعقدية، ولذلك يسميه المحققون كثيرًا السنن. وفيه أكثر من 1,370 بابًا. ولم يُنزله ابن حجر العسقلاني عن رتبة السنن الأربعة.", "url": "https://qaf.ai/books/musnad-al-darimi"}, "musnad-ahmad": {"en": "Compiled by Ahmad ibn Hanbal, who died in 241 AH (855 CE). It is a musnad, ordering reports by the Companion who narrated them rather than by subject. Traditional scholars see it as one of the largest hadith collections, though critics point out that it contains some weak reports.", "ur": "اسے امام احمد بن حنبل نے مرتب کیا، جن کی وفات 241 ھ / 855ء میں ہوئی۔ یہ ایک مسند ہے، یعنی اس میں روایات موضوع کے بجائے روایت کرنے والے صحابی کے لحاظ سے مرتب ہیں۔ روایتی علما اسے حدیث کے سب سے بڑے مجموعوں میں شمار کرتے ہیں، البتہ ناقدین نشاندہی کرتے ہیں کہ اس میں کچھ ضعیف روایات بھی ہیں۔", "ar": "جمعه أحمد بن حنبل المتوفى سنة 241 هـ / 855 م. وهو مسند يرتب المرويات بحسب الصحابي الراوي لا بحسب الموضوع. ويعدّه العلماء من أكبر دواوين الحديث، وإن كان النقاد يشيرون إلى أن فيه بعض الروايات الضعيفة.", "url": "https://qaf.ai/books/musnad-ahmad"}, "ibn-khuzaymah": {"en": "Compiled by Ibn Khuzayma, who died in 311 AH (924 CE). It is a Sunni collection of hadith he held authentic, arranged in juristic books and chapters starting with ablution. Most of the original is lost. Hadith critics rated it highly, and some treated it as a main source of sound hadith after the two Sahihs.", "ur": "اسے امام ابن خزیمہ نے مرتب کیا، جن کی وفات 311 ھ / 924ء میں ہوئی۔ یہ اہلِ سنت کا مجموعہ ہے جس میں وہ احادیث ہیں جنہیں انہوں نے صحیح سمجھا، اور یہ وضو سے شروع ہونے والی فقہی کتابوں اور ابواب پر مرتب ہے۔ اصل کتاب کا بیشتر حصہ ضائع ہو چکا ہے۔ ناقدینِ حدیث نے اسے بلند درجہ دیا، اور بعض نے اسے صحیحین کے بعد صحیح احادیث کا اہم ماخذ سمجھا۔", "ar": "جمعه ابن خزيمة المتوفى سنة 311 هـ / 924 م. وهو مجموع سني للأحاديث التي رآها صحيحة، مرتب على الكتب والأبواب الفقهية بدءًا بالوضوء. وقد فُقد معظم الأصل. وأثنى عليه نقاد الحديث، وعدّه بعضهم مصدرًا رئيسًا للحديث الصحيح بعد الصحيحين.", "url": "https://qaf.ai/books/sahih-ibn-khuzayma"}, "shamail": {"en": "Compiled by Abu Isa al-Tirmidhi, who died in 279 AH (892 CE). It is a specialised collection describing the Prophet's appearance, character and daily life. It is laid out in themed chapters, from his physical features through clothing, food and worship to his death. Ibn Kathir counted it among the best works on the subject.", "ur": "اسے امام ابو عیسیٰ ترمذی نے مرتب کیا، جن کی وفات 279 ھ / 892ء میں ہوئی۔ یہ ایک مخصوص مجموعہ ہے جس میں نبی کے حلیے، اخلاق اور روزمرہ زندگی کا بیان ہے۔ یہ موضوعاتی ابواب میں ہے: جسمانی اوصاف سے لباس، کھانے اور عبادت تک، اور آخر میں وفات۔ امام ابن کثیر نے اسے اس موضوع کی بہترین کتابوں میں شمار کیا۔", "ar": "جمعه أبو عيسى الترمذي المتوفى سنة 279 هـ / 892 م. وهو مجموع متخصص في وصف هيئة النبي وأخلاقه وحياته اليومية. وهو مرتب في أبواب موضوعية، من صفاته الخَلقية إلى لباسه وطعامه وعبادته ثم وفاته. وعدّه ابن كثير من أحسن ما صُنّف في بابه.", "url": "https://qaf.ai/books/al-shamail-al-muhammadiyya-lil-tirmidhi"}, "al-ilmam": {"en": "Compiled by Ibn Daqiq al-Eid, an Egyptian jurist who died in 702 AH (1302 CE). It brings together hadith on legal rulings, ordered by the usual chapters of fiqh, naming the original collector instead of giving full chains. It later became the basis for commentaries and abridgments.", "ur": "اسے ابن دقیق العید نے مرتب کیا، جو مصری فقیہ تھے اور 702 ھ / 1302ء میں فوت ہوئے۔ اس میں احکام کی احادیث فقہ کے معروف ابواب کی ترتیب پر جمع ہیں، اور مکمل سندوں کے بجائے اصل مخرج کا نام دیا گیا ہے۔ بعد میں یہ شروح اور اختصارات کی بنیاد بنی۔", "ar": "جمعه ابن دقيق العيد، الفقيه المصري المتوفى سنة 702 هـ / 1302 م. يجمع أحاديث الأحكام مرتبةً على أبواب الفقه المعهودة، مع ذكر المخرّج الأصلي بدلًا من إيراد الأسانيد كاملة. وصار لاحقًا أساسًا لشروح ومختصرات.", "url": "https://qaf.ai/books/al-ilmam-bi-ahadith-al-ahkam"}, "bulugh-al-maram": {"en": "Compiled by Ibn Hajar al-Asqalani, a Shafi'i hadith scholar who died in 852 AH (1449 CE). It gathers hadith used as proofs for legal rulings, ordered like a fiqh manual from purification to judgeship, with a closing section on manners and supplications. It was widely adopted for memorisation and teaching across legal schools.", "ur": "اسے حافظ ابن حجر عسقلانی نے مرتب کیا، جو شافعی محدث تھے اور 852 ھ / 1449ء میں فوت ہوئے۔ اس میں احکامِ شرعیہ کے دلائل کے طور پر پیش کی جانے والی احادیث ہیں، جو فقہ کی کتاب کی طرح طہارت سے قضا تک مرتب ہیں، اور آخر میں آداب و دعاؤں کا حصہ ہے۔ مختلف فقہی مذاہب میں اسے حفظ اور تدریس کے لیے وسیع پیمانے پر اپنایا گیا۔", "ar": "جمعه ابن حجر العسقلاني، المحدّث الشافعي المتوفى سنة 852 هـ / 1449 م. يجمع الأحاديث التي يُستدل بها على الأحكام الشرعية، مرتبةً ككتب الفقه من الطهارة إلى القضاء، مع قسم ختامي في الآداب والأدعية. وقد اعتُمد على نطاق واسع للحفظ والتدريس في المذاهب الفقهية.", "url": "https://qaf.ai/books/bulugh-al-maram-min-adillat-al-ahkam"}, "al-lulu-wal-marjan": {"en": "Compiled by Muhammad Fu'ad Abd al-Baqi, an Egyptian scholar who died in 1388 AH (1968 CE). It is a modern selection of hadith recorded by both al-Bukhari and Muslim, following the books and chapters of Sahih Muslim and giving al-Bukhari's wording. Printed editions number its entries up to 1,906. It is widely used as a reference for agreed-upon hadith.", "ur": "اسے محمد فؤاد عبد الباقی نے مرتب کیا، جو مصری عالم تھے اور 1388 ھ / 1968ء میں فوت ہوئے۔ یہ ان احادیث کا جدید انتخاب ہے جنہیں امام بخاری اور امام مسلم دونوں نے روایت کیا، صحیح مسلم کی کتابوں اور ابواب کی ترتیب پر، اور الفاظ بخاری کے ہیں۔ مطبوعہ نسخوں میں اس کی احادیث کی نمبرنگ 1,906 تک ہے۔ متفق علیہ احادیث کے لیے یہ وسیع پیمانے پر بطور حوالہ استعمال ہوتی ہے۔", "ar": "جمعه محمد فؤاد عبد الباقي، العالم المصري المتوفى سنة 1388 هـ / 1968 م. وهو انتقاء حديث للأحاديث التي أخرجها البخاري ومسلم كلاهما، على ترتيب كتب صحيح مسلم وأبوابه، مع إيراد لفظ البخاري. ويصل ترقيم أحاديثه في الطبعات المطبوعة إلى 1,906. ويُستعمل على نطاق واسع مرجعًا للأحاديث المتفق عليها.", "url": "https://qaf.ai/books/al-lulu-wal-marjan-fima-atfq-alyh-al-shaykhan"}, "al-muntaqa-ibn-al-jarud": {"en": "Compiled by Abu Muhammad Abd Allah ibn Ali ibn al-Jarud al-Naysaburi, who died in 307 AH (919-920 CE), with 306 AH also reported. It is a collection limited to legal hadith, ordered by fiqh chapters from purification to the division of spoils. Ibn Hazm placed it right after the two Sahihs.", "ur": "اسے ابو محمد عبد اللہ بن علی بن الجارود نیشاپوری نے مرتب کیا، جن کی وفات 307 ھ / 919-920ء میں ہوئی، جبکہ 306 ھ بھی بیان کیا گیا ہے۔ یہ صرف احکام کی احادیث پر مشتمل مجموعہ ہے، جو فقہی ابواب کی ترتیب پر طہارت سے تقسیمِ غنائم تک ہے۔ ابن حزم نے اسے صحیحین کے فوراً بعد رکھا۔", "ar": "جمعه أبو محمد عبد الله بن علي بن الجارود النيسابوري المتوفى سنة 307 هـ / 919-920 م، وقيل سنة 306 هـ. وهو مجموع مقصور على أحاديث الأحكام، مرتب على أبواب الفقه من الطهارة إلى قسمة الغنائم. وجعله ابن حزم بعد الصحيحين مباشرة.", "url": "https://qaf.ai/books/al-muntaqa-ibn-al-jarud"}, "al-adab-al-mufrad": {"en": "Compiled by Muhammad ibn Isma'il al-Bukhari, who died in 256 AH (870 CE). It is a separate collection on manners, personal conduct and social etiquette, distinct from his Sahih. Old manuscripts divide it into nine or ten parts, and its narrations vary in the strength of their chains.", "ur": "اسے امام محمد بن اسماعیل بخاری نے مرتب کیا، جن کی وفات 256 ھ / 870ء میں ہوئی۔ یہ آداب، ذاتی کردار اور معاشرتی اطوار پر ایک الگ مجموعہ ہے، جو ان کی صحیح سے جدا ہے۔ قدیم مخطوطات اسے نو یا دس اجزا میں تقسیم کرتے ہیں، اور اس کی روایات اسناد کی قوت میں مختلف ہیں۔", "ar": "جمعه محمد بن إسماعيل البخاري المتوفى سنة 256 هـ / 870 م. وهو مجموع مستقل في الآداب والسلوك الشخصي وآداب المعاشرة، منفصل عن صحيحه. وتقسمه المخطوطات القديمة إلى تسعة أجزاء أو عشرة، وتتفاوت مروياته في قوة أسانيدها.", "url": "https://qaf.ai/books/al-adab-al-mufrad"}, "mishkat": {"en": "Compiled by al-Khatib Wali al-Din al-Tabrizi, who died in 741 AH (1340-1341 CE). It enlarges and revises al-Baghawi's Masabih al-Sunnah. Each topical chapter has three parts: hadith from al-Bukhari or Muslim, hadith from other compilers, and extra narrations. It became a core teaching text, especially in South Asia.", "ur": "اسے خطیب ولی الدین تبریزی نے مرتب کیا، جن کی وفات 741 ھ / 1340-1341ء میں ہوئی۔ یہ امام بغوی کی \"مصابیح السنہ\" کی توسیع اور نظرِ ثانی ہے۔ ہر موضوعاتی باب کی تین فصلیں ہیں: بخاری یا مسلم کی احادیث، دیگر محدثین کی احادیث، اور اضافی روایات۔ یہ ایک بنیادی درسی کتاب بن گئی، خاص طور پر برصغیر میں۔", "ar": "جمعه الخطيب ولي الدين التبريزي المتوفى سنة 741 هـ / 1340-1341 م. وهو توسيع وتنقيح لكتاب مصابيح السنة للبغوي. ولكل باب موضوعي ثلاثة فصول: أحاديث البخاري أو مسلم، وأحاديث غيرهما من المخرّجين، وروايات زائدة. وصار كتابًا دراسيًا أساسيًا، ولا سيما في جنوب آسيا.", "url": "https://qaf.ai/books/mishkat-al-masabih"}, "riyad": {"en": "Compiled by Yahya ibn Sharaf al-Nawawi, a Shafi'i scholar who died in 676 AH (1277 CE). It collects hadith on ethics, devotion and self-discipline in themed chapters, each opening with Quranic verses before the reports. It became a standard anthology read in classes and mosques across the Muslim world.", "ur": "اسے امام یحییٰ بن شرف نووی نے مرتب کیا، جو شافعی عالم تھے اور 676 ھ / 1277ء میں فوت ہوئے۔ اس میں اخلاق، عبادت اور تزکیۂ نفس سے متعلق احادیث موضوعاتی ابواب میں جمع ہیں، اور ہر باب روایات سے پہلے قرآنی آیات سے شروع ہوتا ہے۔ یہ عالمِ اسلام میں درس گاہوں اور مساجد میں پڑھا جانے والا معیاری مجموعہ بن گیا۔", "ar": "جمعه يحيى بن شرف النووي، العالم الشافعي المتوفى سنة 676 هـ / 1277 م. يجمع أحاديث في الأخلاق والتعبد وتهذيب النفس في أبواب موضوعية، يفتتح كلٌّ منها بآيات قرآنية قبل الأحاديث. وصار مختارات معتمدة تُقرأ في الدروس والمساجد في أنحاء العالم الإسلامي.", "url": "https://qaf.ai/books/riyad-al-salihin"}, "umdat-al-ahkam": {"en": "Compiled by Abd al-Ghani al-Maqdisi, a Hanbali scholar who died in 600 AH (1203 CE). It is a short collection of legal hadith limited to those both al-Bukhari and Muslim recorded, ordered like a fiqh manual in 19 books and 63 chapters. It holds 414 hadith by one count, and has long served as a memorisation text.", "ur": "اسے عبد الغنی مقدسی نے مرتب کیا، جو حنبلی عالم تھے اور 600 ھ / 1203ء میں فوت ہوئے۔ یہ احکام کی احادیث کا مختصر مجموعہ ہے جو صرف ان احادیث تک محدود ہے جنہیں بخاری اور مسلم دونوں نے روایت کیا، اور فقہ کی کتاب کی طرح 19 کتابوں اور 63 ابواب میں مرتب ہے۔ ایک شمار کے مطابق اس میں 414 احادیث ہیں، اور یہ طویل عرصے سے حفظ کا متن رہا ہے۔", "ar": "جمعه عبد الغني المقدسي، العالم الحنبلي المتوفى سنة 600 هـ / 1203 م. وهو مختصر في أحاديث الأحكام مقصور على ما اتفق عليه البخاري ومسلم، مرتب ككتب الفقه في 19 كتابًا و63 بابًا. ويضم 414 حديثًا بحسب أحد الإحصاءات، وظل زمنًا طويلًا متنًا للحفظ.", "url": "https://qaf.ai/books/umdat-al-ahkam"}};
  const aboutCol = () => { const x = NOTES[SLUG], t = x && x[ui]; return t ? `<section class="colnote" lang="${ui}" dir="${ui === "en" ? "ltr" : "rtl"}"><p>${esc(dg(t))}</p></section>` : ""; };
  function colPage() {
    st.page = "col"; frame(); document.title = `${NAME} | hadith.to`;
    let g = "", open = false;
    const rows = books.map(b => { const head = b.g && b.g !== g ? `${open ? "</ol>" : ""}<h3 class="grp">${esc(g = b.g)}</h3><ol>` : open ? "" : "<ol>"; open = true; return `${head}<li><a href="${readUrl(b.book)}"><span dir="auto">${esc(b.t)}${alt(b)}</span><small>${num(b.count)}</small></a></li>`; }).join("");
    main.innerHTML = `<div class="page"><section class="sec" style="padding-top:24px"><h1 class="coltitle">${esc(NAME)}</h1><p class="count">${num(C.count)} hadith. ${C.langs.map(l => ({ ar: "Arabic", en: "English", ur: "Urdu" })[l]).join(", ")}${C.by ? ". Some hadith are not translated yet." : "."}</p>${aboutCol()}${nasaiRecordingIndex()}${rows}</ol></section></div>`;
    scrollTo(0, 0);
  }
  // Placeholder: walks through the Good Manners book (78) in order. A person should choose the daily list before launch.
  const CUT = new Set("6034,6043,6052,6075,6104,6107,6110,6119,6120,6126,6130,6148,6156,6163,6175,6180,6182,6190".split(","));
  const dayN = off => { const t0 = new Date(); t0.setDate(t0.getDate() - off); const key = t0.toISOString().slice(0, 10), pick = SITE.daily && SITE.daily[key];
    if (pick && C.at && C.at.get(String(pick))) return String(pick);
    return dayN0(off); };
  const dayN0 = off => { const b = { ns: books.find(x => x.book === 78).ns.filter(n => !CUT.has(n)) }, t = new Date(); const d = Math.floor(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5) - off; return b.ns[d % b.ns.length]; };
  async function today(id) {
    st.page = "today"; frame(); document.title = "Hadith of the Day | hadith.to";
    const date = o => { const d = new Date(); d.setDate(d.getDate() - o); return d.toLocaleDateString(ui === "en" ? "en-US" : ui === "ar" ? "ar-u-ca-gregory-nu-arab" : "ur-u-nu-arabext", { month: "long", day: "numeric", year: "numeric" }); };
    main.innerHTML = `<div class="page"><div class="narrow"><p class="state">Loading…</p></div></div>`; scrollTo(0, 0);
    const days = await Promise.all([0, 1, 2, 3, 4, 5, 6].map(async o => { const n = dayN(o); return { o, n, en: ui === "ar" ? (o ? plain((await hadith(n)).tokens) : "") : await translate(ui === "ur" ? "ur" : "en", n), h: o ? null : await hadith(n) }; }));
    if (id !== st.view) return;
    const t = days[0], b = bookOf(t.n).book;
    main.querySelector(".narrow").innerHTML = `<section class="day"><div class="bar"><h1>Hadith of the Day</h1><button class="btn red" data-share="${t.n}">${I.share}Share</button></div><time>${date(0)}</time>
      <p class="art" lang="ar" dir="rtl">${esc(plain(t.h.tokens))}</p><blockquote dir="auto">${ui === "ar" ? "" : esc(t.en || "No translation is available for this hadith.")}<b>${NAME} ${dg(t.n)}</b></blockquote>
      <div class="acts"><a class="btn" href="${readUrl(b, t.n)}">Read in ${esc(title(b))}</a><button class="btn ghost" data-play="${t.n}">${I.head}Listen</button></div></section>
      <section class="sec" style="padding-top:48px"><h2 style="font-size:25px;margin-bottom:24px">Earlier This Week</h2>${days.slice(1).map(d => `<a class="item-card" href="${readUrl(bookOf(d.n).book, d.n)}"><h2>${date(d.o)}</h2><p dir="auto" ${ui === "ar" ? 'lang="ar"' : ""}>${esc(d.en.slice(0, 240))}${d.en.length > 240 ? "…" : ""}</p><p><b>${NAME} ${dg(d.n)}</b></p></a>`).join("")}</section>`;
  }
  const nasaiRecordingRefs = new Set(["3090","3095","3096","3104","3108","3109","3110","3111","3112","3115","3116","3117","3118","3119","3120","3121","3124","3126","3127","3128","3132","3133","3136","3138","3139","3141","3142","3143","3144","3145","3146","3147","3148","3151","3152","3154","3159","3161","3162","3164","3165","3166","3167","3168","3170","3172","3174","3175","3177","3178","3179","3180","3181","3184","3185","3187","3189","3190","3191","3192","3193","3194","3195","3966","3968","3971","3972","3973","3974","3975","3976","3978","3979","3981","3983","3984","3985","3986","3987","3988","3989","3990","3991","3992","3993","3994","3995","3996","3997","3998","4009","4010","4011","4012","4016","4017","4018","4019","4022","4023","4024","4027","4028","4029","4030","4031","4032","4034","4035","4036","4038","4039","4040","4041","4043","4044","4045","4047","4048","4049","4050","4051","4052","4054","4055","4056","4057","4058","4059","4060","4061","4062","4063","4064","4065","4071","4072","4073","4074","4075","4076","4078","4079","4080","4081","4084","4085","4086","4087","4088","4090","4091","4092","4093","4094","4095","4096","4097","4099","4100","4102","4104","4105","4106","4107","4108","4109","4110","4111","4112","4113","4115","4116","4117","4118","4119","4120","4121","4122","4123","4124","4125","4126","4127","4128","4129","4130","4131","4132","4133","4134","4140","4141","4143","4144","4146","4151","4152","4154","4155","4156","4157","4158","4161","4162","4164","4166","4167","4168","4169","4170","4171","4173","4174","4175","4176","4178","4179","4180","4181","4182","4183","4184","4185","4186","4187","4188","4189","4190","4192","4193","4195","4196","4197","4198","4199","4201","4202","4203","4204","4205","4206","4210","4213","4214","4215","4216","4218","4220","4221","4222","4223","4224","4225","4227","4233","4234","4235","4236","4237","4238","4239","4240","4241","4243","4244","4245","4246","4247","4248","4249","4250","4251","4253","4254","4255","4256","4257","4258","4259","4262","4264","4265","4266","4268","4269","4270","4272","4273","4274","4275","4276","4277","4278","4279","4280","4282","4284","4285","4286","4287","4288","4289","4290","4291","4292","4294","4295","4297","4298","4300","4301","4302","4303","4304","4306","4308","4309","4310","4312","4313","4314","4315","4316","4318","4319","4321","4323","4324","4325","4326","4327","4328","4329","4330","4331","4332","4333","4336","4338","4339","4340","4341","4342","4343","4344","4346","4347","4348","4349","4350","4351","4355","4356","4357","4358","4362","4363","4364","4365","4366","4367","4368","4369","4370","4376","4378","4379","4380","4381","4382","4383","4384","4385","4387","4388","4389","4390","4391","4392","4393","4398","4399","4400","4401","4402","4403","4404","4406","4407","4408","4409","4415","4416","4417","4418","4419","4420","4421","4423","4424","4425","4426","4427","4428","4430","4431","4433","4434","4435","4436","4438","4439","4440","4441","4442","4443","4444","4446","4448","4450","4451","4452","4453","4454","4457","4458","4459","4461","4462","4463","4464","4465","4466","4467","4469","4470","4471","4472","4473","4474","4475","4476","4477","4478","4479","4481","4482","4483","4484","4485","4486","4487","4488","4489","4490","4491","4492","4493","4494","4495","4496","4497","4498","4501","4502","4503","4504","4505","4506","4507","4508","4509","4510","4511","4512","4513","4514","4515","4516","4517","4518","4519","4520","4522","4523","4524","4525","4526","4527","4528","4529","4530","4531","4535","4536","4537","4538","4539","4540","4541","4543","4544","4546","4547","4548","4549","4550","4551","4552","4553","4554","4557","4558","4559","4560","4561","4565","4566","4567","4568","4569","4570","4572","4574","4576","4577","4579","4580","4581","4583","4584","4585","4586","4587","4588","4590","4591","4592","4593","4594","4595","4596","4597","4598","4599","4601","4602","4603","4604","4605","4606","4607","4609","4610","4611","4612","4613","4614","4615","4616","4617","4618","4619","4620","4621","4622","4623","4624","4625","4626","4627","4628","4629","4630","4631","4632","4633","4634","4635","4636","4640","4641","4642","4643","4644","4645","4646","4648","4649","4650","4651","4654","4655","4658","4659","4660","4661","4663","4664","4665","4666","4667","4668","4669","4670","4671","4672","4673","4674","4675","4676","4677","4679","4681","4682","4684","4686","4687","4688","4691","4693","4694","4695","4696","4698","4699","4700","4701","4702","4703","4704","4705","4707","4708","4709","4713","4717","4718","4720","4721","4722","4723","4729","4730","4731","4736","4737","4738","4741","4742","4743","4747","4748","4749","4750","4751","4752","4753","4754","4755","4757","4758","4759","4760","4761","4762","4763","4766","4767","4769","4771","4772","4773","4774","4777","4779","4780","4783","4785","4786","4787","4788","4789","4790","4791","4792","4793","4794","4795","4796","4797","4798","4799","4800","4802","4805","4806","4807","4808","4810","4811","4812","4813","4815","4816","4817","4818","4819","4820","4821","4822","4823","4824","4825","4826","4827","4828","4829","4830","4832","4833","4834","4835","4837","4838","4840","4841","4842","4843","4844","4845","4846","4848","4849","4850","4851","4852","4854","4857","4858","4859","4860","4861","4862","4866","4867","4868","4869","4870","4871","4872","4874","4875","4876","4878","4879","4880","4882","4884","4885","4886","4890","4891","4892","4893","4894","4895","4896","4897","4899","4900","4902","4904","4905","4906","4907","4908","4909","4911","4913","4914","4915","4917","4918","4919","4920","4921","4922","4923","4924","4925","4926","4928","4930","4931","4932","4933","4934","4935","4936","4937","4941","4942","4943","4944","4945","4946","4949","4950","4953","4954","4955","4956","4957","4960","4961","4962","4963","4964","4965","4966","4967","4968","4969","4970","4971","4972","4973","4974","4975","4976","4979","4980","4982","4983","4984","4987","4989","4994","4995","4996","4997","4998","5001","5002","5003","5004","5005","5006","5007","5008","5009","5011","5013","5015","5017","5018","5020","5022","5023","5024","5025","5027","5028","5029","5030","5031","5033","5034","5035","5036","5037","5038","5039","5040","5041","5043","5044","5045","5046","5047","5049","5050","5052","5053","5054","5055","5056","5057","5058","5059","5060","5061","5062","5063","5064","5065","5066","5067","5068","5069","5071","5072","5073","5075","5077","5078","5079","5080","5081","5082","5083","5084","5087","5088","5089","5090","5092","5093","5094","5095","5096","5097","5099","5101","5102","5103","5104","5105","5106","5109","5110","5111","5112","5114","5115","5116","5117","5118","5119","5120","5121","5122","5124","5126","5127","5128","5129","5130","5131","5132","5133","5134","5135","5136","5137","5138","5139","5142","5144","5146","5147","5148","5149","5150","5151","5152","5153","5154","5155","5158","5160","5161","5163","5165","5166","5167","5168","5169","5170","5171","5173","5174","5175","5176","5177","5179","5181","5182","5183","5184","5185","5186","5187","5188","5189","5190","5193","5196","5197","5199","5200","5202","5203","5204","5206","5207","5208","5209","5210","5211","5212","5213","5214","5215","5216","5218","5219","5220","5222","5223","5225","5226","5228","5229","5230","5231","5233","5234","5235","5236","5237","5239","5240","5241","5242","5243","5244","5245","5246","5247","5248","5251","5252","5253","5254","5255","5256","5257","5258","5259","5260","5261","5262","5263","5264","5265","5266","5267","5268","5269","5270","5271","5272","5273","5274","5276","5277","5279","5280","5281","5282","5283","5284","5285","5286","5287","5288","5289","5290","5291","5292","5293","5295","5296","5297","5300","5301","5302","5304","5305","5306","5307","5308","5309","5310","5311","5313","5314","5315","5316","5317","5318","5319","5320","5321","5322","5323","5325","5326","5327","5328","5329","5330","5332","5333","5334","5337","5338","5339","5342","5343","5344","5345","5346","5347","5348","5349","5350","5351","5352","5354","5355","5356","5358","5359","5360","5361","5362","5363","5364","5365","5366","5367","5368","5369","5370","5371","5373","5374","5375","5376","5378","5379","5380","5382","5383","5384","5385","5389","5390","5391","5392","5393","5394","5395","5396","5399","5403","5404","5405","5406","5412","5414","5417","5418","5419","5423","5424","5426","5427","5431","5432","5434","5435","5437","5439","5442","5443","5445","5446","5447","5448","5449","5450","5451","5452","5453","5454","5456","5457","5458","5459","5460","5462","5463","5464","5467","5468","5469","5470","5471","5472","5473","5474","5476","5478","5479","5480","5481","5482","5483","5485","5489","5490","5494","5495","5496","5497","5498","5499","5500","5501","5502","5503","5504","5505","5506","5507","5508","5509","5510","5511","5512","5513","5514","5515","5516","5517","5518","5519","5520","5521","5523","5524","5525","5526","5528","5529","5530","5531","5532","5533","5534","5536","5537","5538","5543","5544","5545","5546","5547","5548","5549","5550","5551","5552","5553","5554","5555","5556","5557","5558","5559","5560","5561","5562","5563","5565","5566","5567","5568","5569","5570","5571","5573","5574","5575","5576","5577","5580","5581","5582","5583","5584","5585","5586","5587","5588","5589","5590","5591","5592","5595","5596","5597","5598","5599","5600","5601","5602","5603","5604","5605","5606","5607","5608","5609","5610","5611","5612","5614","5616","5617","5618","5621","5622","5623","5624","5625","5626","5627","5628","5629","5630","5631","5632","5633","5634","5635","5636","5637","5638","5640","5641","5642","5648","5650","5651","5652","5654","5656","5657","5658","5659","5660","5662","5667","5670","5671","5672","5673","5675","5677","5678","5679","5680","5681","5682","5683","5684","5685","5686","5687","5688","5691"]);
  const nasaiRecordingLink = n => SLUG === "nasai" && nasaiRecordingRefs.has(String(n))
    ? `<p class="source"><a href="/nasai/english-recording-source/?n=${encodeURIComponent(n)}" style="text-decoration:underline">English (recording source) · Listen</a></p>` : "";
  const nasaiRecordingIndex = () => SLUG === "nasai"
    ? '<p class="source"><a href="/nasai/english-recording-source/" style="text-decoration:underline">Browse English recordings from the alternate source</a></p>' : "";
  async function compare(n, id) {
    st.page = "compare"; frame(); document.title = `${NAME} ${n} | hadith.to`;
    main.innerHTML = `<div class="page"><div class="narrow wide"><p class="state">Loading…</p></div></div>`; scrollTo(0, 0);
    const h = await hadith(n), [en, ur] = await Promise.all([translate("en", n), translate("ur", n)]);
    if (id !== st.view) return;
    const box = main.querySelector(".narrow");
    if (!h) { box.innerHTML = `<p class="state">${NAME} has no hadith ${esc(n)}. <a href="#/"><u>Go to the book list</u></a>.</p>`; return; }
    const b = bookOf(n).book, to = v => `<div class="more"><button class="btn soft" data-openver="${v}" data-n="${esc(n)}">Read in ${VERS[v][1].split(",")[0]}</button></div>`;
    const none = "Not available for this hadith.";
    box.innerHTML = `<div class="bar compare-h"><h1 class="big">${NAME} ${esc(dg(n))}</h1><button class="btn red" data-share="${esc(n)}">${I.share}Share</button></div>
      <section class="item-card"><h2>Arabic</h2><p lang="ar" dir="rtl">${esc(plain(h.tokens))}</p>${to("ar")}</section>
      ${C.langs.includes("en") ? `<section class="item-card"><h2>English</h2><p>${esc(en || none)}</p>${to("en")}</section>` : ""}${C.langs.includes("ur") ? `<section class="item-card"><h2>Urdu</h2><p ${ur ? 'lang="ur" dir="rtl"' : ""}>${esc(ur || none)}</p>${to("ur")}</section>` : ""}
      ${nasaiRecordingLink(n)}<div class="btns"><a class="btn" href="${readUrl(b, n)}">Read in ${esc(title(b))}</a><button class="btn ghost" data-play="${esc(n)}">${I.head}Listen</button></div>
      <section class="item-card forum-slot" id="discussion" aria-label="Discussion"></section>`;
    const jump = talkNext; talkNext = false;
    forum(F => { if (id !== st.view) return; F.mount($("discussion"), `${SLUG}/${String(n).toLowerCase()}`, `${NAME} ${n}`); if (jump) $("discussion")?.scrollIntoView({ block: "start" }); });
  }

  // ---------- addresses ----------
  // The address bar uses the main site's style. #/read/bukhari/1/7 -> /bukhari/7, #/c/bukhari -> /bukhari/, #/search/x -> /search?q=x.
  const SIMPLE = ["catalog","today", "collections", "languages", "library", "help", "about", "community", "corrections"];
  const topicKey=t=>t[0].toLowerCase();
  const topicFor=key=>TOPICS.find(t=>topicKey(t)===key);
  const topicTitle=t=>t[ui==="ar"?1:ui==="ur"?2:0];
  function toPath(h) {
    const [, page = "", a, b, c] = String(h || "#/").replace(/^#/, "").split("/");
    if (!page) return "/";
    if (page === "sources") return "/about";
    if (page === "arabic-text") return "/arabic-text/" + (a && b ? a + "/" + b : "");
    if (page === "read" && a) return c ? `/${a}/${c}` : b ? `/${a}/book/${b}` : `/${a}/`;
    if (page === "at" && a && b) return `/${a}/${b}`;
    if (page === "c" && a) return `/${a}/`;
    if ((page === "compare" || page === "hadith") && a && b) return `/${a}/${b}/compare`;
    if (page === "topics") return a&&topicFor(a)?"/topics/"+a:"/topics";
    if (page === "search") return a ? `/search?q=${a}` : "/search";
    if (SIMPLE.includes(page)) return "/" + page;
    if (page === "p" && a) return "/p/" + a;
    return "/" + h;
  }
  function fromPath() {
    const s = location.pathname.split("/").filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch { return x; } });
    if (!s.length) return "#/";
    if (s[0] === "arabic-text") return s[1] && s[2] ? "#/arabic-text/" + s[1] + "/" + encodeURIComponent(s[2]) : "#/arabic-text";
    if (s[0] === "topics") return s[1]&&topicFor(s[1])?"#/topics/"+s[1]:"#/topics";
    if (s[0] === "search") { const q = new URLSearchParams(location.search).get("q") || ""; return q ? `#/search/${encodeURIComponent(q)}` : "#/search"; }
    if (s.length === 1 && SIMPLE.includes(s[0])) return "#/" + s[0];
    if (s[0] === "p" && s[1] && /^[a-z0-9-]+$/.test(s[1])) return "#/p/" + s[1];
    const c = s[0].toLowerCase();
    if (bySlug[c]) {
      if (s.length === 1) return `#/c/${c}`;
      if (s[1] === "book" && /^\d+$/.test(s[2] || "")) return `#/read/${c}/${s[2]}`;
      if (/^\d+[a-z]?$/i.test(s[1])) return `#/${s[2] === "compare" ? "compare" : "at"}/${c}/${s[1].toLowerCase()}`;
    }
    return "#/";
  }
  // The page to show: what the app last chose (kept with this history entry), or what the address says.
  const here = () => { const h = history.state?.h; return h && toPath(h) === location.pathname + location.search ? h : fromPath(); };
  history.scrollRestoration="manual";
  const readerRoute=h=>/^#\/(?:read|at|compare|hadith)\//.test(h);
  const originKind=h=>/^#\/topics(?:\/|$)/.test(h)?"topics":/^#\/search(?:\/|$)/.test(h)?"search":/^#\/(?:c(?:\/|$)|collections(?:\/|$))/.test(h)?"collection":null;
  function restoreScroll(id){
    const pos=history.state?.returnView?.scroll;
    if(!Number.isFinite(pos))return;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(id===st.view)scrollTo(0,pos);}));
  }
  const nav = (h, replace) => {
    const previous=here(),kind=originKind(previous), old=history.state||{};
    let origin=replace&&readerRoute(h)?old.origin:null;
    if(!replace&&kind&&readerRoute(h)){
      const restore={scroll:Math.max(0,scrollY),shown:document.querySelectorAll("#out a.item-card").length,
        collection:document.querySelector("#out [data-only][aria-pressed=true]")?.dataset.only||""};
      history.replaceState({...old,h:previous,returnView:restore},"",toPath(previous));
      origin={kind,path:toPath(previous)};
    }else if(!replace&&readerRoute(previous)&&readerRoute(h)&&old.origin){
      // Keep topic context while moving within this reading session, without growing a Back loop.
      origin=old.origin; replace=true;
    }
    history[replace?"replaceState":"pushState"]({h,...(window.ipc?{desktopBack:!replace||!!old.desktopBack}:{}),...(origin?{origin}:{}),...(!origin&&replace&&old.returnView?{returnView:old.returnView}:{})},"",toPath(h));
    route();
  };
  const contextBack=(placement="toolbar")=>{
    if(st.page!=="read")return "";
    const origin=history.state?.origin;
    if(!origin||!originKind(origin.kind==="collection"?"#/collections":"#/"+origin.kind)||!/^\/(?:topics|search|collections|[a-z0-9-]+\/)$/.test(origin.path.split("?")[0])&&!origin.path.startsWith("/topics/"))return "";
    const labels={topics:"Back to topics",search:"Back to search",collection:"Back to collection"};
    const t=labels[origin.kind];if(!t || (placement==="sidebar")!==(origin.kind==="topics"))return "";
    if(placement==="sidebar")return `<button type="button" class="desktop-topic-back" data-do="contextback">${I.left}<span>Back to Topics</span></button>`;
    return `<button type="button" class="desktop-context-back" data-do="contextback" aria-label="${t}"><span aria-hidden="true">‹</span> <span>${t}</span></button>`;
  };
  nav.R = h => nav(h, true);
  // Links in the page show the real address (for copying and opening in a new tab); a click stays in the app.
  const fixLinks = r => r?.querySelectorAll?.('a[href^="#/"]').forEach(a => { a.dataset.to = a.getAttribute("href"); a.setAttribute("href", toPath(a.dataset.to)); });
  new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => n.nodeType === 1 && (n.matches('a[href^="#/"]') ? fixLinks(n.parentNode) : fixLinks(n))))).observe(document.body, { childList: true, subtree: true });

  // ---------- discussion forum (forum.js, loaded on first use) ----------
  let forumP, talkNext = false;
  const forum = f => (forumP ||= new Promise((ok, no) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/forum.css?k=c7503448ea"; document.head.append(l);
    const s = document.createElement("script"); s.src = "/forum.js?k=c7503448ea"; s.onload = () => ok(window.HadithForum); s.onerror = no; document.head.append(s);
  })).then(f).catch(e => { forumP = null; console.error(e); });
  function communityPage() {
    shell("community", "Community", `<div id="forum-community"><p class="state">Loading…</p></div>`);
    forum(F => F.community($("forum-community")));
  }
  const PAGES = { __proto__: null, collections: collectionsPage, languages: languagesPage, library: libraryPage, help: helpPage, about: aboutPage, community: communityPage, corrections: correctionsPage };
  function route() {
    const id = ++st.view, [, page, a, b, c] = here().split("/");
    if(page==="catalog"||(!cols.length&&!page)){ 
      stopWatch(); closeMenu(); root.classList.remove("full","ctl"); 
      $("card").hidden=true; $("drop").hidden=true;
      st.page="catalog"; frame(); $("panel").hidden=true;
      const showCatalog = () => { if(id === st.view) window.desktopShowSync?.(main,!cols.length); };
      if(window.desktopShowSync)showCatalog(); else addEventListener("DOMContentLoaded",showCatalog,{once:true});
      restoreScroll(id); return;
    }
    if(!cols.length&&!["search","topics","collections"].includes(page)){nav.R("#/");return;}

    if (page === "sources" || /^\/sources\/?$/.test(location.pathname)) { nav("#/about", true); return; }
    stopWatch(); closeMenu(); $("drop").hidden = true; dropJob++; st.sel.clear(); $("card").hidden = true; st.sheet = false;
    ["picker", "modal"].forEach(d => $(d).open && $(d).close());
    if (page !== "read") root.classList.remove("full");
    if (page !== "read" && page !== "at") root.classList.remove("ctl");      // the menu comes back on other pages
    let q = ""; try { q = decodeURIComponent(a || ""); } catch {}
    const num = x => x && /^\d+[a-z]?$/i.test(x) ? x.toLowerCase() : null;
    // Links saved before there were other collections: #/read/3/74, #/compare/74
    if (["read", "compare", "hadith"].includes(page) && /^\d/.test(a || "")) { nav.R(page === "read" && b ? atUrl("bukhari", b) : page === "read" ? `#/read/bukhari/${a}` : `#/${page}/bukhari/${a}`); return; }
    const inCol = async f => { if (!bySlug[a]) { home(); return; } if (await use(a, id)) return f(); };
    const go = page === "read" ? inCol(() => {
        const n = num(c), at = n && C.at.get(n);
        if (at && at.book !== +b) { nav.R(readUrl(at.book, n)); return; }   // the number decides the book
        if (n && !at) toast(`${NAME} has no hadith ${n}.`);
        return read(+b, at ? n : null, id);
      })
      : page === "at" ? inCol(async () => { let n = num(b), at = n && C.at.get(n);
        if (!at && SLUG === "muslim" && /[a-z]$/.test(n || "")) { n = (await fetch("/d/muslim/sunnah.json").then(r => r.ok ? r.json() : {}).catch(() => ({})))[n]; at = n && C.at.get(n); if (id !== st.view) return; }
        nav.R(at ? readUrl(at.book, n) : `#/c/${SLUG}`); })
      : page === "topics" ? (topicFor(a) ? (()=>{const t=topicFor(a);return searchPage(t[ui==="en"?0:1],id,t)})():topicsPage(id))
      : page === "arabic-text" ? pilotPage(a, b, id)
      : page === "p" && a ? customPage(a, id)
      : PAGES[page] ? (PAGES[page](),restoreScroll(id))
      : page === "c" ? inCol(()=>{colPage();restoreScroll(id)}) : page === "today" ? use("bukhari", id).then(ok => ok && today(id)) : page === "search" ? searchPage(q, id)
      : (page === "compare" || page === "hadith") && num(b) ? inCol(() => compare(num(b), id)) : home();
    Promise.resolve(go).catch(e => { console.error(e); if (id === st.view) main.innerHTML = `<div class="page"><p class="state">This page didn't load. <button data-do="retry">Try again</button>.</p></div>`; });
  }

  // ---------- audio ----------
  const audio = new Audio(); let cur = null, job = 0, ended = false, loading = false, narr = mem.get("narr", "en"), narrChosen = !!mem.get("narr", null), rate = mem.get("rate", 1), follow = mem.get("follow", true), lastW = -1;
  // Recordings are streamed. A hadith inside a long recording plays only its own part (from s to e).
  // English is a complete per-hadith recording, without word timestamps.
  const VOICE_LABEL = { en: "English", ur: "Urdu", ar: "Arabic" };
  const audioTextFingerprint = text => {
    let f = 2166136261;
    for (let i = 0; i < text.length; i++) f = Math.imul(f ^ text.charCodeAt(i), 16777619);
    return (f >>> 0).toString(16);
  };
  function englishTrack(k, n, h = null) {
    const map = k?.english;
    if (!map || !Object.hasOwn(map, String(n))) return null;
    const [id, fingerprint] = map[String(n)];
    if (h && audioTextFingerprint(h.t) !== fingerprint) return null;
    if (typeof id === "string") {
      if (!/^[a-z0-9-]+\/[a-z0-9-]+\.mp3$/.test(id)) return null;
      return `${MEDIA}/${id}`;
    }
    return `${MEDIA}/${k.slug}-english/${k.slug}-${String(id).padStart(5, "0")}.mp3`;
  }
  const seen = () => par ? par.flatMap(v => langs(has(v) ? v : "ar")) : langs(shown(ver));
  const desktopAudio = () => window.hadithDesktopAudio;
  const voiceOf = k => desktopAudio() && k ? (VOICE_LABEL[narr] ? narr : "en") : k?.english && Object.keys(k.english).length ? "en" : null;
  const voiceName = k => VOICE_LABEL[voiceOf(k)] || "No audio in this language";
  const noVoice = () => toast("No recording is available in this language.");
  async function prepare(n, k) {
    const b = bookOf(n, k), list = await loadBook(b.book, k), h = list.find(x => x.n === String(n));
    if (!h) throw Error("no hadith");
    if (!voiceOf(k)) throw Error("language not on the page");
    if (voiceOf(k) === "en") {
      const url = englishTrack(k, h.n, h);
      if (!url) throw Error("no English recording");
      // These published recordings were matched to both the Arabic and displayed English.
      // A later edition change must not accidentally leave old narration attached.
      const editionFingerprint = k.english[String(h.n)]?.[2];
      if (editionFingerprint && audioTextFingerprint(await translate("en", h.n, k)) !== editionFingerprint)
        throw Error("English edition differs from the verified recording");
      return { n: h.n, k, book: b.book, list, tokens: [], s: 0, e: 0, lang: "en", url, synced: false };
    }
    if (voiceOf(k) === "ur") {
      const row = (await urduRows(k, b.book))[h.n]; if (!row) throw Error("no Urdu recording");
      const [f, s, e, w, t] = row, tokens = t ? t.split("\n").map((text, i) => ({ text, ...(w && w[i] >= 0 ? { start: w[i] } : {}) })) : [];
      return { n: h.n, k, book: b.book, list, tokens, s, e, lang: "ur", url: new URL(f, k.ub).href, synced: !!w && w.filter(x => x >= 0).length >= w.length * .5 };
    }
    const tokens = h.tokens.map(t => ({ text: t.text })), out = { n: String(n), k, book: b.book, list, tokens, s: 0, e: 0, lang: "ar" };
    if (h.no) throw Error("withheld");
    if (k.cdn && !h.au) {          // h.au here: a checked clip that replaces a missing or withheld recording
      const ahmad = k.slug === "musnad-ahmad", pad = ahmad ? "r" + String(n).padStart(5, "0") : String(n).padStart(4, "0");
      const time = await json(`${MEDIA}/hadith-to/timings/${k.slug}/${+n}.json`);
      // Same rule as hadith.to: a file without word times means this recording is withheld, so never play it.
      if (!Array.isArray(time.tokens) || !time.tokens.some(t => Number.isFinite(t.start) || Number.isFinite(t.displayStart))) throw Error("withheld");
      const spoken = time.tokens.map(t => ({ ...t, start: Number.isFinite(t.displayStart) ? t.displayStart : t.start }));
      matchArabicTokens(tokens, spoken, (x, y) => { tokens[x].start = spoken[y].start; });
      const af = String(time.audio || pad + (ahmad ? ".ogg" : ".mp3")).match(/(\d+)\.(\w+)$/); out.url = `${MEDIA}/hadith-to/audio/${k.slug}/${+af[1]}.${af[2]}`;
    } else {
      if (!h.au) throw Error("no recording");
      out.url = h.au[0].startsWith("/clip/") ? MEDIA + "/hadith-to/ai-clips/" + h.au[0].slice(6) : /^(https:|\/)/.test(h.au[0]) ? h.au[0] : k.base + h.au[0]; out.s = h.au[1] || 0; out.e = h.au[2] || 0;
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
  async function listen(n, k = C, auto = false, exact = false, opener = null, localLanguage = null) {       // exact: this hadith or nothing
    if (!voiceOf(k) && !(desktopAudio() && localLanguage)) { stop(); return noVoice(); }
    if (cur?.n === String(n) && cur.k.slug === k.slug && (!cur.local || cur.exact === exact) && (cur.lang === (localLanguage||voiceOf(k)) || (cur.local && !narrChosen && !localLanguage))) { if (cur.e && audio.currentTime >= cur.e - .1) goTo(0); audio.play().catch(() => {}); return; }
    const mine = ++job; audio.pause(); cur = null; lastW = -1; ended = false; loading = true; speaking(); player(`${k.en} ${n}`, "Loading…");
    try {
      let next;
      if (desktopAudio()) {
        const desired = localLanguage || voiceOf(k), b = bookOf(n, k);
        const [saved,list] = await Promise.all([desktopAudio().saved(k.slug,String(n)),b ? loadBook(b.book,k) : []]);
        if (mine !== job) return;
        const alternatives=Object.keys(saved), lang=saved[desired] || narrChosen || localLanguage ? desired : alternatives[0] || desired, track=saved[lang];
        const hit = list.find(h => h.n === String(n));
        if (!track || !hit) {
          const tip=localLanguage ? "Choose Download and play to save this recording." : alternatives.length ? `Saved for this hadith: ${alternatives.map(v=>VOICE_LABEL[v]).join(", ")}. Choose that language in Narrator.` : "Use the download button to save it.";
          stop();
          if (!auto) {
            toast(`No downloaded ${VOICE_LABEL[lang]} audio for Hadith ${n}. ${tip}`);
            const target=opener?.isConnected ? opener : document.querySelector('#h'+CSS.escape(String(n))+' [data-h=play]') || document.querySelector('#toolbar [data-do=tp]');
            if (target && list.some(h=>h.n===String(n))) {
              const intent=job, href=location.href, view=st.view, isCurrent=()=>job===intent && st.view===view && location.href===href;
              desktopAudio().choose(target,k.slug,String(n),chosen=>{if(isCurrent())listen(n,k,false,exact,null,chosen);},isCurrent,localLanguage);
            }
          }
          return;
        }
        const tokens = await desktopAudio().timing(track,hit.t);
        if (mine !== job) return;
        next = {n:String(n),k,book:b.book,list,lang,url:track.path,s:track.s,e:track.e,tokens:tokens||[],synced:!!tokens,local:true,exact};
      } else if (voiceOf(k) === "en") {
        const b = bookOf(n, k), list = b ? await loadBook(b.book, k) : [];
        if (mine !== job) return;
        const i = list.findIndex(h => h.n === String(n));
        const hit = i < 0 ? null : auto && !exact ? list.slice(i).find(h => englishTrack(k, h.n, h)) : list[i];
        if (!hit || !englishTrack(k, hit.n, hit)) { stop(); return toast(auto ? "No more English recordings in this chapter." : `No verified English recording for Hadith ${n}.`); }
        n = hit.n;
      } else if (voiceOf(k) === "ur") {                       // not every hadith has Urdu audio: go on to the next one that does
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
      next ??= await prepare(n, k); if (mine !== job) return;
      if (!next.local && !seen().includes(next.lang)) { stop(); return; }
      await new Promise((ok, no) => {
        audio.onloadedmetadata = ok; audio.onerror = () => no(Error("audio"));
        audio.src = next.url; audio.load();
      });
      if (mine !== job) return;
      if (next.local && next.e && audio.duration + .025 < next.e) throw Error("Downloaded audio is shorter than its verified cue");
      if (next.local && next.synced && (!Number.isFinite(audio.duration) || next.tokens.some(w => Number.isFinite(w.start) && w.start >= audio.duration-next.s))) {
        next.tokens=[];next.synced=false; // A mismatched duration must not spill cues into a different recording.
      }
      cur = next; loading = false; audio.playbackRate = rate; if (cur.s) audio.currentTime = cur.s;
      if (cur.local && !auto && small()) root.classList.add("ctl");
      player(`${k.en} ${cur.n}`, VOICE_LABEL[cur.lang]); speaking(); tick(true);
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
      <div class="r"><button class="pill plain" style="min-width:44px;padding:0 8px" data-do="rate" aria-label="Speed" aria-haspopup="true">${rate}x</button><button class="ic up desktop-player-labeled" data-do="narr" aria-label="Narrator" aria-haspopup="true">${I.voice}<span aria-hidden="true">Narrator</span></button>${ic(follow ? I.follow : I.followOff, "Follow Along", `data-do="follow" aria-pressed="${follow}"`, "up")}<button class="ic desktop-player-labeled" data-do="stop" aria-label="Close audio">${I.x}<span aria-hidden="true">Close</span></button></div>`;
    $("player").hidden = false; root.classList.add("audio"); paintPlay(); if (was) frame();
  }
  const clock = x => Number.isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}` : "0:00";
  function paintPlay() {
    const on = cur && !audio.paused, q = $("tp"), p = $("pp"), k = $("spk"), open = root.classList.contains("ctl");   // tp: the phone's play button; spk: shows its controls
    if (k) { k.classList.toggle("on", open); k.setAttribute("aria-expanded", open); k.setAttribute("aria-label", open ? "Hide audio controls" : "Show audio controls"); }
    document.querySelectorAll(".tplay").forEach(b => { const active=on&&(!cur?.local||!cur.exact); b.innerHTML = active ? I.pause : I.play; b.classList.toggle("on", !!active); b.setAttribute("aria-label", active ? "Pause" : "Play collection"); b.disabled = loading; });
    if (q) { const active=on&&(!cur?.local||!cur.exact); q.innerHTML = active ? I.pause : I.play; q.classList.toggle("on", !!active); q.setAttribute("aria-label", active ? "Pause" : "Play collection"); q.disabled = loading; }
    const paintRow = (button, playing) => {
      const l = button.dataset.playLang, icon = button.querySelector("[data-play-icon]") || button;
      const label = (playing ? "Pause" : "Play") + (l ? " " + VOICE_LABEL[l] : "");
      button.classList.toggle("playing", playing); icon.innerHTML = playing ? I.pause : I.play;
      button.ariaLabel = button.title = label;
    };
    document.querySelectorAll(".hadith [data-h=play].playing").forEach(x => paintRow(x, false));
    document.querySelectorAll('.hadith [data-h="play"]').forEach(b => {
      const n = b.closest(".hadith")?.dataset.n;
      b.disabled = !desktopAudio() && voiceOf(C) === "en" && !englishTrack(C, n);
      if (b.disabled) b.title = "No verified English audio";
    });
    const row = on && secOf()?.querySelector(cur.local ? `[data-h="play"][data-play-lang="${cur.lang}"]` : '[data-h="play"]'); if (row) paintRow(row, true);
    if (!p) return; p.innerHTML = on ? I.pause : I.play; p.disabled = loading; p.setAttribute("aria-label", on ? "Pause" : "Play"); }
  function speaking() {
    document.querySelectorAll(".w.now").forEach(w => w.classList.remove("now"));
    const sec = secOf();
    const reader = main.querySelector(".reader");
    
    document.querySelectorAll(".hadith.seekable").forEach(x => x.classList.remove("seekable"));
    document.querySelectorAll(".hadith.cur").forEach(x => { if (x !== sec) x.classList.remove("cur"); }); sec?.classList.add("cur");
    sec?.querySelectorAll(".v").forEach(v => v.classList.toggle("speak", v.classList.contains(cur.lang)));
    
    const spoken = sec?.querySelector(`.v.${cur.lang} .c`);
    if (spoken && cur.lang === "en") sec.dataset.words = "en";
    else if (spoken && sec.dataset.words !== cur.lang) {
      sec.dataset.words = cur.lang;
      let ts = cur.tokens;
      if (cur.lang === "ur" && ts?.some(t => Number.isFinite(t.start))) {
        ts = timeUrdu(spoken.textContent, cur.rec ||= cur.tokens);
        cur.synced = !!ts?.some(t => Number.isFinite(t.start));
        if (cur.synced) cur.tokens = ts;
      }
      // Untimed tracks must leave the original text readable.
      if (cur.synced && ts?.some(t => Number.isFinite(t.start))) {
        spoken.innerHTML = phrased(ts);
        if (cur.lang === "ar" && glossCollections.has(SLUG) && glossMode() !== "off") annotateGloss(spoken, glossRowsView === st.view ? glossRows?.get(sec.dataset.n) : null, glossMode());
      }
    }
    const timed = !!(sec && cur.synced && cur.tokens?.some(t => Number.isFinite(t.start)));
    if (timed) sec.classList.add("seekable");
    reader?.classList.toggle("following", !!(follow && timed));
    reader?.classList.toggle("gloss-word-focus", !!(follow && timed && glossWordFocus()));
    if (!timed || !follow) document.querySelectorAll(".fbar").forEach(x => x.remove());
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
    if (glossWordFocus()) {
      sec.querySelector(".fbar")?.remove();
      return;
    }
    const v = sec.querySelector(".v.speak"); if (!v) return;
    sec.querySelectorAll(".v:not(.speak) .ph.on").forEach(x => x.classList.remove("on"));
    const all = [...v.querySelectorAll(".ph")], on = cur.synced && all.length ? v.querySelector(`.w[data-i="${Math.max(w, 0)}"]`)?.closest(".ph") : null;
    all.forEach(x => x.classList.toggle("on", on ? x === on : true));
    let bar = sec.querySelector(".fbar"); if (!bar) { document.querySelectorAll(".fbar").forEach(x => x.remove()); bar = document.createElement("i"); bar.className = "fbar"; sec.append(bar); }
    const a = sec.getBoundingClientRect(), vr = v.getBoundingClientRect(), b = (on || v).getBoundingClientRect(), rtl = v.dir === "rtl";
    bar.style.top = b.top - a.top + "px"; bar.style.height = b.height + "px";
    bar.style.left = (rtl ? vr.right - a.left : vr.left - a.left) + "px"; bar.classList.toggle("rtl", rtl);
  }
  // Keep the current word (and its gloss, when present) clear of the header and player.
  // Move only when needed, and do not leave an in-flight smooth scroll when Follow Along is off.
  function followViewport(sec, word, force, changed) {
    if (!follow || !sec || (!force && audio.paused) || (!word && !force && !changed)) return;
    const target = word || sec.querySelector(".v.speak") || sec;
    const box = target.getBoundingClientRect();
    const gloss = word?.querySelector("ruby.word-gloss rt");
    const dock = $("player");
    const upper = Math.max(72, $("top")?.getBoundingClientRect().bottom || 0) + 16;
    const lower = Math.min(innerHeight - 18, !dock.hidden && dock.getBoundingClientRect().top > upper ? dock.getBoundingClientRect().top - 16 : innerHeight - 18);
    if (lower <= upper + 28) return;
    const bottom = Math.max(box.bottom, gloss?.getBoundingClientRect().bottom || 0);
    if (box.top >= upper && (word ? bottom <= lower : box.top <= lower - 30)) return;
    release();
    scrollBy({top: box.top - (upper + (lower - upper) * .36), behavior:"instant"});
  }
  function tick(forceFollow = false) {
    if (!cur) return;
    if (cur.e && audio.currentTime >= cur.e && !audio.paused) { audio.pause(); return finish(); }
    const t = pos(); let w = -1;
    // Timed Arabic highlights do not require viewport following.
    if (cur.synced && (follow || cur.lang === "ar")) cur.tokens.forEach((k, i) => { if (Number.isFinite(k.start) && k.start <= t + .03) w = i; });
    const sec = secOf(); if (sec && (sec.dataset.words !== cur.lang || !sec.classList.contains("cur"))) speaking();
    const el = w >= 0 ? sec?.querySelector(`.v.${cur.lang} .w[data-i="${w}"]`) : null;
    const changed = w !== lastW || (el && !el.classList.contains("now"));
    if (changed) {
      lastW = w; document.querySelectorAll(".w.now").forEach(x => x.classList.remove("now"));
      if (el) el.classList.add("now");
    }
    if (sec && follow) {
      if (cur.synced && w >= 0) markPhrase(sec, w);
      if (forceFollow === true || changed) followViewport(sec, el, forceFollow === true, changed);
    }
    if ($("seek") && document.activeElement !== $("seek")) $("seek").value = len() ? t / len() * 1000 : 0;
    if ($("t0")) { $("t0").textContent = clock(t); $("t1").textContent = clock(len()); }
  }
  const loop = () => { tick(); if (!audio.paused) requestAnimationFrame(loop); };
  audio.onplay = () => { paintPlay(); loop(); }; audio.onpause = paintPlay; audio.onseeked = () => tick(true);
  audio.onseeking=()=>{if(!cur?.local||!cur.e)return;if(audio.currentTime < cur.s-.025)audio.currentTime=cur.s;else if(audio.currentTime > cur.e+.025){audio.pause();audio.currentTime=cur.e;}};
  function finish() { if (ended || !cur) return; if (cur.local) { audio.pause(); if (cur.e) audio.currentTime = Math.min(cur.e,audio.duration); paintPlay(); if (!cur.exact && cur.ended !== true) { cur.ended=true;const i=cur.list.findIndex(h=>h.n===cur.n), j=cur.k.books.findIndex(b=>b.book===cur.book); const next=cur.list[i+1]?.n || (j>=0 ? cur.k.books[j+1]?.ns[0] : null); if(next)listen(next,cur.k,true,false,null,cur.lang); } return; } ended = true; const i = cur.list.findIndex(h => h.n === cur.n), h = cur.list[i + 1]; if (h) listen(h.n, cur.k, true); else { ended = false; paintPlay(); } }
  audio.onended = finish;
  audio.ontimeupdate = () => { if (cur?.e && audio.currentTime >= cur.e) tick(); };   // also ends on time in a hidden tab
  function playHere() {
    const sel = st.page === "read" ? order()[0] : null, here = cur && cur.k.slug === SLUG && cur.book === st.book;
    if (sel && !(here && cur.n === sel)) { if (!loading) { listen(sel, C, false, true); st.sel.clear(); paintCard(); } return; }
    if (cur && !audio.paused) return audio.pause();
    if (cur && (here || st.page !== "read")) { if (cur.local && (audio.ended || (cur.e && audio.currentTime >= cur.e - .05))) goTo(0); return void audio.play().catch(() => {}); }
    if (st.page === "read" && !loading) listen(startN());
  }
  const startN = () => order()[0] || st.n || books.find(b => b.book === st.book).ns[0];

  // ---------- actions ----------
  const DO = {
    side() { setOpt("side", root.dataset.side === "rail" ? "full" : "rail"); frame(); if(window.ipc)document.querySelector("#side [data-do=side]")?.focus({preventScroll:true}); },
    find, picker: () => picker(), cols: pickCols, books: () => $("picker").classList.remove("num"), close: e => e.closest("dialog").close(), retry: route,
    "drop-x": () => { $("drop").hidden = true; }, "menu-x": closeMenu, comp: () => toggleComp(), full: () => setFull(!root.classList.contains("full")),
    // Phone: one button plays and pauses. In a different book it starts what is on the page.
    contextback:()=>{if(history.state?.origin)history.back();},
    desktopgloss:toggleDesktopGloss,
    desktopback(){ if(window.ipc&&st.page==="read"){if(history.state?.desktopBack||history.state?.origin)history.back();else nav("#/collections",true);} },
    desktoptop(){if(window.ipc&&st.page==="read"){scrollTo({top:0,behavior:"instant"});const h=main.querySelector("h1");if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}},
    tp(e) { if (desktopAudio() && st.page === "read") { if (!loading) { if (cur?.local && !cur.exact && cur.k.slug===SLUG) { if(audio.paused){if(audio.ended || (cur.e && audio.currentTime>=cur.e-.05))goTo(0);audio.play().catch(()=>{});} else audio.pause(); } else listen(order()[0]||(cur?.local&&cur.k.slug===SLUG ? cur.n : startN()),C,false,false,e); } } else playHere(); },
    spk() {
      const open = !root.classList.contains("ctl");
      if (open && $("player").hidden) player(`${NAME} ${startN()}`, voiceName(C));
      root.classList.toggle("ctl", open); paintPlay(); tick();
    },
    audio: e => desktopAudio() ? DO.tp(e) : $("player").hidden ? listen(startN()) : stop(), stop, pp: () => playHere(),
    b10: () => goTo(pos() - 10), f10: () => goTo(pos() + 10),
    rate(e) { const a = e.closest("#menu") ? opener : e; if (a !== e) closeMenu(); menu(a, [.75, 1, 1.25, 1.5, 1.75, 2].map(r => `<button class="mi pick" role="menuitemradio" aria-checked="${r === rate}" data-rate="${r}">${r}x</button>`).join("")); },
    narr(e) {
      const a = e.closest("#menu") ? opener : e; if (a !== e) closeMenu();
      const k = cur?.k || C, v = cur?.lang || voiceOf(k), row = (id, t, sub) => `<button class="mi pick two" role="menuitemradio" aria-checked="${v === id}" data-narr="${id}"><span>${t}<small>${sub}</small></span></button>`;
      if (desktopAudio()) return menu(a, Object.entries(VOICE_LABEL).map(([id,label]) => row(id,label,"Plays when downloaded")).join(""));
      menu(a, row("ar", "Arabic", esc(k.en)) + (k.english ? row("en", "English", `${num(Object.keys(k.english).length)} verified recordings`) : "") + (k.ua ? row("ur", "Urdu", `${num(k.ua)} of ${num(k.count)} hadith`) : `<p class="none">No Urdu audio for ${esc(k.en)} yet.</p>`));
    },
    follow(e) { follow = !follow; mem.set("follow", follow); e.innerHTML = follow ? I.follow : I.followOff; e.setAttribute("aria-pressed", follow); speaking(); tick(follow); },
    ver(e) { const c = +e.dataset.col, now = par ? par[c] : shown(ver); menu(e, Object.entries(VERS).filter(([k]) => !par || langs(k).length < 2).map(([k, v]) => `<button class="mi" role="menuitemradio" aria-checked="${k === now}" data-ver="${k}" data-col="${c}"${has(k) ? "" : " disabled"}>${v[1]}${has(k) ? "" : "<small>Not yet in this book</small>"}</button>`).join("")); },
    unpar(e) { const keepV = par[1 - +e.dataset.col]; ver = keepV; mem.set("ver", ver); setPar(null); },
    more(e) { menu(e, (small() && !par ? mi(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", 'data-do="mode"') : "") + mi(I.par, par ? "Close comparison" : "Compare languages", 'data-do="par"') + mi(I.comp, "Explore", 'data-do="comp-m"') + (small() ? "" : mi(I.full, "Full screen", 'data-do="full-m"')) + mi(I.aa, "Settings", 'data-do="settings"') + (small() ? "" : mi(I.keys, "Keyboard shortcuts", 'data-do="keys"'))); },
    par() { closeMenu(); if (!par && C.langs.length < 2) return toast("This collection has no translation yet."); setPar(par ? null : ["ar", ui === "ur" && C.langs.includes("ur") ? "ur" : C.langs.includes("en") ? "en" : "ur"]); }, "comp-m"() { closeMenu(); toggleComp(true); }, "full-m"() { closeMenu(); setFull(true); },
    settings() { const a = opener; settings(a); }, keys() { closeMenu(); keysHelp(); },
    acct(e) { if(window.ipc&&st.page==="read")return settings(e); menu(e, `<a class="mi" href="#/library">${I.mark}Your library</a><a class="mi" href="#/help">${I.info}Help</a>${themes()}`); },
    hl(e) {
      const ns = order(), same = ns.every(n => hl[K(n)] === hl[K(ns[0])]) && hl[K(ns[0])];
      menu(e, `<div class="colors" role="group" aria-label="Highlight colour">${Object.entries(COLORS).map(([k, c]) => `<button style="background:${c}" data-color="${k}" aria-label="${same === k ? "Remove" : "Highlight"} ${k}" aria-pressed="${same === k}"></button>`).join("")}</div>`);
    },
    "card-more"(e) { menu(e, (order().length === 1 ? mi(I.cmp, "Compare", 'data-do="c-compare"') : "") + mi(I.share, "Share", 'data-do="c-share"')); },
    "c-compare"(e) { closeMenu(); DO.compare(e); }, "c-share"(e) { closeMenu(); DO.share(e); },
    mode() { mode = mode === "hadith" ? "book" : "hadith"; mem.set("mode", mode); reread(); },
    lang(e) { menu(e, [["en", "English"], ["ar", "العربية"], ["ur", "اردو"]].map(([k, t]) => `<button class="mi pick" role="menuitemradio" aria-checked="${k === ui}" data-ui="${k}" lang="${k}">${t}</button>`).join("")); },
    unsel() { closeMenu(); st.sel.clear(); paintCard(); }, listen() { listen(startN(), C, false, true); st.sel.clear(); paintCard(); }, copy: copySel, share: () => share(order()[0], refOf(order())),
    compare: () => { nav(`#/compare/${SLUG}/${order()[0]}`); },
    note() { st.tab = "notes"; toggleComp(true); panel(); $("noteT")?.focus(); $("card").hidden = true; },
    async "home-listen"() { const l = last(); try { const k = await openCol(l.c), b = k.books.find(x => x.book === l.b) || k.books[0], n = k.at.has(l.n) ? l.n : b.ns[0]; void nav(readUrl(k.at.get(n).book, n, k.slug)); listen(n, k); } catch { toast("This didn't load. Try again."); } },
  };
  document.addEventListener("click", e => {
    const t = e.target, b = t.closest("button,a");
    if (!t.closest("#menu") && !(opener && opener.contains(t))) closeMenu();
    if (!$("drop").hidden && !t.closest("#drop") && !t.closest('[data-do="find"]') && !t.closest(".homeseek") && Date.now() - (window.homeOpenAt || 0) > 600) $("drop").hidden = true;
    if (t.matches("dialog")) return t.close();
    if (b) {
      const d = b.dataset;
      if (d.h) { const n = b.closest(".hadith").dataset.n; if (d.h !== "play" && d.h !== "save") { st.sel.clear(); st.sel.add(n); } return void H[d.h](n, b); }
      if (d.ui) { closeMenu(); return setUi(d.ui); }
      if (d.do) return void DO[d.do]?.(b);
      if (d.rate) { rate = +d.rate; audio.playbackRate = rate; mem.set("rate", rate); const x = $("player").querySelector('[data-do="rate"]'); closeMenu(); if (x) x.textContent = rate + "x"; return; }
      if (d.narr) {
        closeMenu(); const k = cur?.k || C, n = cur?.n || startN(); narr = d.narr; narrChosen = true; mem.set("narr", narr);
        if (desktopAudio()) { stop(); player(`${k.en} ${n}`, VOICE_LABEL[narr]); return; }
        if (cur) { audio.pause(); cur = null; }
        if (k.slug === SLUG && st.page === "read" && !seen().includes(narr)) {          // show the language that was chosen
          st.n = n;
          if (par) { par = [par[0], narr]; mem.set("par", par); } else { ver = narr === "en" ? "aren" : narr === "ur" || seen().includes("ur") ? "arur" : "aren"; mem.set("ver", ver); }
          reread();
        }
        return void listen(n, k);
      }
      if (d.tab) { st.tab = d.tab; return panel(); }
      if (d.book) return void picker(+d.book, true);
      if (d.colOpen) return void picker(null, false, d.colOpen);
      if (d.opt) { setOpt(d.opt, b.value); b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); return; }
      if (d.ver) { closeMenu(); if (par) { const p = [...par]; p[+d.col] = d.ver; return setPar(p); } ver = d.ver; mem.set("ver", ver); return reread(); }
      if (d.openver) { par = null; mem.set("par", null); ver = d.openver; mem.set("ver", ver); nav(readUrl(bookOf(d.n).book, d.n)); return; }
      if (d.color) { const ns = order(), off = ns.every(n => hl[K(n)] === d.color); ns.forEach(n => { const x = $("h" + n); if (off) { delete hl[K(n)]; delete x.dataset.hl; } else { hl[K(n)] = d.color; x.dataset.hl = d.color; x.style.setProperty("--hl", COLORS[d.color]); } }); mem.set("hl", hl); closeMenu(); return paintCard(); }
      if (d.copy) return void copy(d.copy, "Link copied");
      if (d.share) return share(d.share, `${NAME} ${d.share}`);
      if (d.play) return void listen(d.play);
      if (b.matches("a[data-to]") && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {   // stays in the app; same address again still closes panels
        e.preventDefault(); $("drop").hidden = true; ["picker", "modal"].forEach(x => $(x).open && $(x).close());
        const h = b.dataset.to; if (h === here()) route(); else nav(h);
      }
      return;
    }
    const sec = t.closest(".hadith");
    // Tap a word of the hadith being recited: the recitation goes to that word. (Its number still selects it.)
    const word = sec && sec === secOf() && cur.synced && t.closest(".w"), spoken = word && word.closest(".v.speak");
    if (spoken && !String(getSelection())) { if (seekWord(+word.dataset.i)) return; }
    if (sec && !byHadith() && t.closest(".c, .v") && !t.closest("button, a, input, textarea") && !String(getSelection())) { const n = sec.dataset.n; st.sel.has(n) ? st.sel.delete(n) : st.sel.add(n); paintCard(); }
  });
  document.addEventListener("submit", e => {
    const f = e.target.dataset.form; if (!f) return; e.preventDefault();
    const q = e.target.querySelector("input").value.trim(); if (!q) return;
    const first = f === "find" && $("hits").querySelector(".hit");
    const to = first ? first.dataset.to || first.getAttribute("href") : `#/search/${encodeURIComponent(q)}`;
    $("drop").hidden = true; if (to === here()) route(); else nav(to);
  });
  function findHere(box) {
    window.homeOpenAt = Date.now(); find(); const r = box.getBoundingClientRect(), d = $("drop");
    d.classList.add("athome"); Object.assign(d.style, { top: r.top + scrollY - 8 + "px", left: r.left + scrollX - 8 + "px", width: r.width + 16 + "px" });
  }
  document.addEventListener("focusin", e => { if (e.target.id === "hq") { const v = e.target.value; e.target.value = ""; findHere(e.target.closest(".homeseek")); if (v) { $("fq").value = v; suggest(); } } });
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "fq") suggest();
    else if (t.id === "hq") { const v = t.value; t.value = ""; find(); $("fq").value = v; $("fq").setSelectionRange(v.length, v.length); suggest(); }
    else if (t.id === "seek" && cur) goTo(t.value / 1000 * len());
    else if (t.id === "noteT") { if (t.value.trim()) notes[t.dataset.n] = t.value; else delete notes[t.dataset.n]; mem.set("notes", notes); }
    else if (t.id === "numsT") { mem.set("nums", t.checked); root.classList.toggle("nonum", !t.checked); }
    else if (t.id === "keysT") mem.set("keys", t.checked);
  });
  document.addEventListener("change", e => { if (e.target.id === "desktopControlsS" && window.ipc) { const density=e.target.value==="compact"?"compact":"auto";mem.set("desktopControls",density);root.dataset.desktopControls=density; } if (e.target.id === "desktopGlossSizeS" && window.ipc) {const v=["s","m","l"].includes(e.target.value)?e.target.value:"m"; mem.set("desktopGlossSize",v);root.dataset.desktopGlossSize=v;settle();} if (e.target.id === "glossS") { mem.set("bukhariGlossV1", e.target.value); showGloss(st.view, st.book, true); } if (e.target.id === "arfS") { arKey = e.target.value; mem.set("arf", arKey); arFont(arKey); } if (e.target.id === "seek") e.target.blur(); });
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
  addEventListener("popstate", route);
  addEventListener("hashchange", () => { if (location.hash.startsWith("#/")) nav(location.hash, true); });
  json("/d/collections.json").then(async d => {
    d.forEach(c => { c.en0 = c.en; if (ui !== "en") c.en = c.ar; });
    cols = d; bySlug = Object.fromEntries(d.map(c => [c.slug, c]));
    if (mem.get("recentUi", "en") !== ui) {      // recent book names in the new language
      await Promise.all(recent.filter(x => bySlug[x.c]).map(x => openCol(x.c).then(k => { x.t = titleIn(k, x.b); }).catch(() => {})));
      mem.set("recent", recent); mem.set("recentUi", ui);
    }
    if (location.hash.startsWith("#/")) history.replaceState({ h: location.hash }, "", toPath(location.hash));   // old #/ links
    route(); fixLinks(document);
  }).catch(e => { console.error(e); main.innerHTML = `<div class="page"><p class="state">The offline library did not load. Keep its site folder beside the application.</p></div>`; });
})();
