# The main site's older links that the server can't see (#bukhari:1, #bukhari, #search, ?c=bukhari&n=1) open the same place here.
# Runs before the app reads the address. build.py runs this after header.py.
import json as _j
_S = '|'.join(c['slug'] for c in _j.load(open(os.path.join(H, '..', 'hadithto-pages', 'd', 'collections.json'), encoding='utf8')))
swap('index.html', '<script src="data.js', r'''<script>(function(){var h=location.hash,q=new URLSearchParams(location.search),c=q.get("c"),n=q.get("n"),to=null,m;
if(c&&n&&/^[a-z0-9-]+$/i.test(c)&&/^\d+[a-z]?$/i.test(n))to="#/at/"+c.toLowerCase()+"/"+n.toLowerCase();
else if(m=h.match(/^#(__S__):(\d+[a-z]?)$/i))to="#/at/"+m[1].toLowerCase()+"/"+m[2].toLowerCase();
else if(m=h.match(/^#(search|saved|recent)$/i))to=m[1].toLowerCase()==="search"?"#/search":"#/";
else if(m=h.match(/^#(__S__)$/i))to="#/c/"+m[1].toLowerCase();
if(to)history.replaceState(null,"","/"+to);})();</script>
<script src="data.js'''.replace('__S__', _S))
# Muslim numbers with a letter (8a) are Sunnah.com numbers: look them up in d/muslim/sunnah.json, as the main site does.
swap('app.js', '''page === "at" ? inCol(() => { const n = num(b), at = n && C.at.get(n); location.replace(at ? readUrl(at.book, n) : `#/c/${SLUG}`); })''',
     '''page === "at" ? inCol(async () => { let n = num(b), at = n && C.at.get(n);
        if (!at && SLUG === "muslim" && /[a-z]$/.test(n || "")) { n = (await fetch("/d/muslim/sunnah.json").then(r => r.ok ? r.json() : {}).catch(() => ({})))[n]; at = n && C.at.get(n); if (id !== st.view) return; }
        location.replace(at ? readUrl(at.book, n) : `#/c/${SLUG}`); })''')
