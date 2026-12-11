"""Check API schema migrations on a throwaway SQLite DB, not D1."""
import sqlite3
from pathlib import Path

files=sorted(Path("migrations").glob("*.sql"))
if not files:
    raise SystemExit("Missing API migration fixtures")
with sqlite3.connect(":memory:") as db:
    for file in files:
        db.executescript(file.read_text(encoding="utf-8"))
    def columns(table):
        return {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
    assert {"id","status","collection","hadith_number","ip_hash"} <= columns("reports")
    assert {"id","key","status","created_at","requests","last_used"} <= columns("api_keys")
    assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
    db.execute("INSERT INTO api_keys(id,key,created_at) VALUES (?,?,?)",("fixture-id","fixture-key","fixture-date"))
    assert db.execute("SELECT status,requests FROM api_keys WHERE id='fixture-id'").fetchone() == ("pending",0)
print(f"Verified {len(files)} migrations against disposable SQLite; remote D1 unchanged.")
