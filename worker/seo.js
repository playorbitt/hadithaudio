// Clean hadith pages: hadith.to/<collection>/<number>.
// Serves the reader (index.html) with that hadith's own title, description, canonical link, social tags, structured
// data and its text (Arabic + English when we have it) in the HTML, so search engines can index every hadith.
// The reader script then opens the same hadith; the server-rendered block is removed when it does.

export const COLLECTIONS = {
  'bukhari': 'Sahih al-Bukhari', 'muslim': 'Sahih Muslim', 'abudawud': 'Sunan Abi Dawud', 'tirmidhi': 'Jami at-Tirmidhi',
  'nasai': "Sunan an-Nasa'i", 'ibnmajah': 'Sunan Ibn Majah', 'malik': 'Muwatta Malik', 'darimi': 'Sunan al-Darimi',
  'musnad-ahmad': 'Musnad Ahmad', 'mishkat': 'Mishkat al-Masabih', 'riyad': 'Riyad as-Salihin',
  'al-ilmam': 'Al-Ilmam bi-Ahadith al-Ahkam', 'bulugh-al-maram': 'Bulugh al-Maram', 'al-lulu-wal-marjan': 'Al-Lulu wal-Marjan',
  'al-muntaqa-ibn-al-jarud': 'Al-Muntaqa Ibn al-Jarud', 'al-adab-al-mufrad': 'Al-Adab al-Mufrad', 'umdat-al-ahkam': 'Umdat al-Ahkam',
};
// Collections the reader opens by number but that have no server-rendered page yet: serve the reader as is.
export const READER_ONLY = new Set(['ibn-khuzaymah', 'nawawi40', 'qudsi40', 'shahwaliullah40']);
const OUR_EN = new Set(['musnad-ahmad', 'darimi', 'mishkat', 'al-ilmam', 'bulugh-al-maram', 'al-lulu-wal-marjan',
  'al-muntaqa-ibn-al-jarud', 'al-adab-al-mufrad', 'umdat-al-ahkam']);
const API_EN = new Set(['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'malik']);
const SITE = 'hadithaudio/site/';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clip = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

async function json(env, key) {
  const obj = await env.MEDIA.get(key);
  if (!obj) return null;
  if (!key.endsWith('.gz')) return obj.json();
  return new Response(obj.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
async function first(env, keys) { for (const k of keys) { const d = await json(env, k); if (d) return d; } return null; }

async function findHadith(env, slug, n) {
  const base = slug === 'darimi' ? 'hadithaudio/darimi/' : SITE + slug + '/';
  const index = await first(env, [base + 'index.json', base + 'index.json.gz']);
  if (!index) return null;
  let book = index.reportBook?.[n];
  if (book == null) {
    const num = parseInt(n, 10);
    book = (index.books || []).find(b => b.from <= num && num <= b.to)?.book;
  }
  if (book == null) return null;
  const data = await first(env, [`${base}book-${book}.json`, `${base}book-${book}.json.gz`]);
  const rows = data?.hadith || data?.records || [];
  const h = (Array.isArray(rows) ? rows : Object.values(rows)).find(x => String(x.n) === String(n));
  if (!h) return null;
  return { arabic: (h.tokens || []).map(t => t.text).join(' ').replace(/\s+/g, ' ').trim() };
}

async function english(env, slug, n) {
  try {
    if (OUR_EN.has(slug)) {
      const part = await json(env, `${SITE}translation/${slug}-en/${Math.floor(parseInt(n, 10) / 500)}.json`);
      if (part?.[n]) return part[n];
    }
    if (slug === 'riyad') {
      const r = await json(env, SITE + 'translation/riyad.json');
      return r?.translations?.find(x => String(x.n) === String(n))?.en || '';
    }
    if (API_EN.has(slug) && /^\d+$/.test(n)) {
      const res = await fetch(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/eng-${slug}/${n}.json`,
        { cf: { cacheTtl: 604800, cacheEverything: true } });
      if (res.ok) { const t = (await res.json())?.hadiths?.[0]?.text; if (t) return t; }
      if (slug === 'muslim' || slug === 'nasai') return (await json(env, `${SITE}translation/${slug}-en.json`))?.[n]?.en || '';
    }
  } catch {}
  return '';
}

export async function hadithPage(request, env, url, slug, n) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const pageObj = await env.MEDIA.get(SITE + 'index.html');
  if (!pageObj) return new Response('Not found', { status: 404 });
  let html = await pageObj.text();
  // Muslim numbers with a letter (8a) are Sunnah.com numbers: show the matching hadith; canonical is the site number.
  if (slug === 'muslim' && /[a-z]$/i.test(n)) {
    const refs = await json(env, SITE + 'muslim/urdu/references.json.gz');
    const site = refs && Object.keys(refs).find(k => String(refs[k]?.sunnah).toLowerCase() === n.toLowerCase());
    if (site) return Response.redirect(`${url.origin}/muslim/${site}`, 301);
  }
  if (READER_ONLY.has(slug)) {
    html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="https://hadith.to/${slug}/${n}">`);
    return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300, must-revalidate' } });
  }
  const h = await findHadith(env, slug, n);
  const name = COLLECTIONS[slug];
  const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300, must-revalidate' };
  if (!h) {
    html = html.replace('<head>', '<head>\n<meta name="robots" content="noindex">');
    return new Response(request.method === 'HEAD' ? null : html, { status: 404, headers });
  }
  const en = await english(env, slug, n);
  const title = `${name} ${n} — hadith.to`;
  const canonical = `https://hadith.to/${slug}/${n}`;
  const desc = clip(en || h.arabic, 158);
  const ld = { '@context': 'https://schema.org', '@type': 'CreativeWork', name: `${name} ${n}`, url: canonical,
    inLanguage: en ? ['ar', 'en'] : ['ar'], isPartOf: { '@type': 'Book', name }, text: clip(h.arabic, 1200),
    ...(en ? { description: clip(en, 300) } : {}), publisher: { '@type': 'Organization', name: 'hadith.to', url: 'https://hadith.to/' } };
  const swap = (re, to) => { html = html.replace(re, to); };
  swap(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  swap(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`);
  swap(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${canonical}">`);
  swap(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(`${name} ${n}`)}">`);
  swap(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`);
  swap(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${canonical}">`);
  swap(/<meta property="og:type" content="[^"]*">/, '<meta property="og:type" content="article">');
  swap('</head>', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  const block = `<article id="ssrHadith" class="ssr-hadith" aria-label="${esc(name)} ${esc(n)}">`
    + `<h1>${esc(name)} ${esc(n)}</h1><p lang="ar" dir="rtl">${esc(h.arabic)}</p>`
    + (en ? `<p lang="en">${esc(en)}</p>` : '') + '</article>';
  html = html.replace(/<body([^>]*)>/, `<body$1>\n${block}`);
  // One H1 per page: on a hadith page it is the hadith's name, so the site logo is not a heading there.
  html = html.replace(/<h1 class="hero-calligraphy">[\s\S]*?<\/h1>/, '<div class="hero-calligraphy" aria-hidden="true"></div>');
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers });
}
