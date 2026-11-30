"""Add Hadith.to Translation English (translation/<slug>-en/<n // 500>.json) to the reader's search data.

Existing search-data/<slug>.json.gz files keep their Arabic and Urdu; the English field is filled from our
translation where it is empty. Books with no search file yet (the smaller Arabic collections) get one built
from their book files. Run after publishing new translation batches:

    python scripts/add-hadithto-search.py [site root, default: public]
"""

import gzip
import json
import re
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "public"
BOOKS = ("musnad-ahmad", "darimi", "mishkat", "al-ilmam", "bulugh-al-maram", "al-lulu-wal-marjan",
         "al-muntaqa-ibn-al-jarud", "al-adab-al-mufrad", "umdat-al-ahkam")


def load(path):
    raw = path.read_bytes()
    if path.suffix == ".gz":
        raw = gzip.decompress(raw)
    return json.loads(raw.decode("utf-8"))


def english(slug):
    out = {}
    for part in sorted((ROOT / "translation" / f"{slug}-en").glob("*.json")):
        out.update(load(part))
    return out


def number_key(n):
    match = re.match(r"\d+", str(n))
    return (int(match.group()) if match else 0, str(n))


def records_from_books(slug):
    records = {}
    for path in (ROOT / slug).glob("book-*.json*"):
        data = load(path)
        rows = data.get("hadith", data.get("records", []))
        for report in (rows.values() if isinstance(rows, dict) else rows):
            number = str(report["n"])
            text = " ".join(str(t.get("text", "")) for t in report.get("tokens", []))
            records.setdefault(number, [number, text, "", ""])
    return [records[n] for n in sorted(records, key=number_key)]


def build(slug):
    path = ROOT / "search-data" / f"{slug}.json.gz"
    records = load(path) if path.exists() else records_from_books(slug)
    if not records:   # never write an empty index (e.g. a checkout without the synced site data)
        raise SystemExit(f"{slug}: no search index and no book data under {ROOT}; sync the site data first")
    ours = english(slug)
    added = 0
    for record in records:
        text = ours.get(str(record[0]), "")
        if text and not record[2]:
            record[2] = text
            added += 1
    payload = json.dumps(records, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))
    print(f"Search data for {slug}: {len(records):,} passages, {added:,} with Hadith.to English added")


if __name__ == "__main__":
    (ROOT / "search-data").mkdir(exist_ok=True)
    for slug in BOOKS:
        build(slug)
