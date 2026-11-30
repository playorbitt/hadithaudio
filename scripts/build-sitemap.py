"""Build sitemap.xml (an index) and one sitemap-<collection>.xml per collection listing every hadith page
(https://hadith.to/<collection>/<number>), plus the site's other pages.

    python scripts/build-sitemap.py [site root, default: public]
"""

import gzip
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "public"
ORIGIN = "https://hadith.to"
COLLECTIONS = ("bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "malik", "darimi", "musnad-ahmad",
               "mishkat", "riyad", "al-ilmam", "bulugh-al-maram", "al-lulu-wal-marjan", "al-muntaqa-ibn-al-jarud",
               "al-adab-al-mufrad", "umdat-al-ahkam")
OTHER = ("/", "/about/", "/jami/", "/shamail/", "/arabic-book.html?book=aqidah-tahawiyyah", "/arabic-book.html?book=alfiyyah-ibn-malik",
         "/ibn-khuzaymah.html")
LIMIT = 50000


def load(path):
    raw = path.read_bytes()
    return json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)


def numbers(slug):
    index = next((p for p in (ROOT / slug / "index.json", ROOT / slug / "index.json.gz") if p.exists()), None)
    if index is None:
        raise SystemExit(f"{slug}: no index under {ROOT}; sync the site data first")
    data = load(index)
    if data.get("reportBook"):
        found = list(data["reportBook"])
    else:
        found = [str(n) for b in data["books"] for n in range(b["from"], b["to"] + 1)]
    key = lambda n: (int(re.match(r"\d+", n).group()), n)
    return sorted(set(found), key=key)


def urlset(urls):
    body = "".join(f"<url><loc>{u}</loc></url>\n" for u in urls)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}</urlset>\n'


if __name__ == "__main__":
    today = time.strftime("%Y-%m-%d")
    files = []
    (ROOT / "sitemap-pages.xml").write_text(urlset(ORIGIN + p.replace("&", "&amp;") for p in OTHER), encoding="utf-8")
    files.append("sitemap-pages.xml")
    total = 0
    for slug in COLLECTIONS:
        ns = numbers(slug)
        for i in range(0, len(ns), LIMIT):
            name = f"sitemap-{slug}{'' if i == 0 else '-' + str(i // LIMIT + 1)}.xml"
            (ROOT / name).write_text(urlset(f"{ORIGIN}/{slug}/{n}" for n in ns[i:i + LIMIT]), encoding="utf-8")
            files.append(name)
        total += len(ns)
        print(f"{slug}: {len(ns):,} pages")
    entries = "".join(f"<sitemap><loc>{ORIGIN}/{f}</loc><lastmod>{today}</lastmod></sitemap>\n" for f in files)
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{entries}</sitemapindex>\n', encoding="utf-8")
    print(f"sitemap.xml: {len(files)} files, {total:,} hadith pages")
