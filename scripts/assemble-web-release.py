"""Pin exact external inputs and assemble a local static release. Never deploys."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import sys

ASSETSIGNORE = b"*.mp3\n*.m4a\n*.ogg\n"
MEDIA = {".mp3", ".m4a", ".ogg"}
ROOTS = ("site", "darimi")
API_SCOPE = "hadithaudio-static-r2-inputs"
APEX_SCOPE = "hadithto-apex-public-static"
APEX_DIRECTORIES = set("abudawud al-adab-al-mufrad al-ilmam al-lulu-wal-marjan al-muntaqa-ibn-al-jarud arabic-book-gloss arabic-text audio-index bukhari bulugh-al-maram d darimi ed fonts ibn-khuzaymah ibnmajah malik mishkat muslim musnad-ahmad nasai nawawi40 qudsi40 riyad s shahwaliullah40 shamail tirmidhi umdat-al-ahkam verse word-gloss-v1".split())
APEX_SUFFIXES = set(".js .css .html .json .xml .svg .png .ico .webmanifest .woff2 .woff .ttf .txt .gz .webp .jpg .jpeg".split())
APEX_SPECIAL = {"_headers","_redirects"}
APEX_OMIT = {"worker.mjs","wrangler.jsonc","wrangler.static.jsonc","clips.json"}

SAFE_SEGMENT = re.compile(r"^[a-zA-Z0-9 _.,+()'@=-]+$")

def sha(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def guard_path(path):
    pp = PurePosixPath(path)
    if pp.is_absolute() or pp.as_posix() != path or not pp.parts:
        raise ValueError(f"Invalid asset path: {path}")
    for component in pp.parts:
        if component in (".", "..") or component.startswith(".") or not SAFE_SEGMENT.fullmatch(component) or component.rstrip(" .") != component:
            raise ValueError(f"Invalid asset name: {path}")
        if re.match(r"(?i)^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)", component):
            raise ValueError(f"Nonportable asset name: {path}")
        if re.search(r"(?i)(?:private[_-]?key|credentials?|secrets?)(?:[._-]|$)", component):
            raise ValueError("Possible private asset; inspect before capturing")
    return pp

def rows_with_hash(records):
    def row(record):
        dest, src, p = record
        size = p.stat().st_size
        digest = sha(p)
        if p.stat().st_size != size:
            raise ValueError(f"File changed while hashing: {dest}")
        return dict(path=dest, source=src, bytes=size, sha256=digest)
    with ThreadPoolExecutor(max_workers=8) as pool:
        return sorted(pool.map(row, records), key=lambda x: x["path"])

def entries(snapshot):
    found = []
    folded = set()
    for lane in ROOTS:
        src = snapshot / lane
        if not src.is_dir() or src.is_symlink():
            raise ValueError(f"Missing or linked {lane} input directory")
        seen = 0
        for p in sorted(src.rglob("*")):
            if p.is_symlink():
                raise ValueError("Linked inputs are not allowed")
            if not p.is_file():
                continue
            rel = p.relative_to(src).as_posix()
            if p.suffix.lower() in MEDIA:
                continue
            if lane == "site" and (rel == ".assetsignore" or rel.startswith("darimi/")):
                continue
            guard_path(rel)
            dest = rel if lane == "site" else "darimi/" + rel
            if dest.casefold() in folded:
                raise ValueError(f"Case-insensitive path collision: {dest}")
            folded.add(dest.casefold())
            found.append((dest, f"{lane}/{rel}", p))
            seen += 1
        if not seen:
            raise ValueError(f"Empty {lane} input directory")
    return rows_with_hash(found)

def apex_entries(snapshot):
    if not snapshot.is_dir() or snapshot.is_symlink():
        raise ValueError("Missing or linked apex input directory")
    result = []
    folded = set()
    for top in sorted(snapshot.iterdir()):
        if top.is_symlink():
            raise ValueError("Linked apex inputs are not allowed")
        if top.is_dir():
            if top.name not in APEX_DIRECTORIES:
                continue
            sequence = sorted(top.rglob("*"))
        else:
            sequence = [top]
        for p in sequence:
            if p.is_symlink():
                raise ValueError("Linked apex inputs are not allowed")
            if not p.is_file() or p.name.startswith(".") or p.name in APEX_OMIT:
                continue
            if p.suffix.lower() not in APEX_SUFFIXES and p.name not in APEX_SPECIAL:
                continue
            rel = p.relative_to(snapshot).as_posix()
            guard_path(rel)
            if rel.casefold() in folded:
                raise ValueError(f"Case-insensitive path collision: {rel}")
            folded.add(rel.casefold())
            result.append((rel, rel, p))
    if not {"index.html","app.css","data.js","s/meta.json"}.issubset(folded):
        raise ValueError("Apex inputs are missing required files")
    return rows_with_hash(result)

def locked_entries(snapshot, scope):
    if scope == APEX_SCOPE:
        return apex_entries(snapshot)
    if scope == API_SCOPE:
        return entries(snapshot)
    raise ValueError("Unknown release scope")

def stringify(content):
    return (json.dumps(content, ensure_ascii=True, sort_keys=True, separators=(",", ":")) + "\n").encode()

def capture(snapshot, lock, scope=API_SCOPE):
    data = dict(schema=1, scope=scope, files=locked_entries(snapshot, scope))
    with lock.open("xb") as f:
        f.write(stringify(data))
    return data["files"]

def read_lock(lock):
    data = json.loads(lock.read_bytes())
    if data.get("schema") != 1 or data.get("scope") not in (API_SCOPE, APEX_SCOPE):
        raise ValueError("Unknown release lock")
    rows = data.get("files")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Empty release lock")
    keys = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {"path", "source", "bytes", "sha256"}:
            raise ValueError("Invalid lock entry")
        for k in ("path", "source"):
            if not isinstance(row[k], str):
                raise ValueError("Malformed locked file path")
            guard_path(row[k])
        dest, src = row["path"], row["source"]
        valid_map = src == dest if data["scope"] == APEX_SCOPE else src == "site/" + dest or (dest.startswith("darimi/") and src == dest)
        if not valid_map or dest.casefold() in keys:
            raise ValueError("Invalid or duplicate destination in release lock")
        keys.add(dest.casefold())
        if type(row["bytes"]) is not int or row["bytes"] < 0 or not isinstance(row["sha256"], str) or not re.fullmatch("[0-9a-f]{64}", row["sha256"]):
            raise ValueError("Invalid size or digest in release lock")
    if rows != sorted(rows,key=lambda x:x["path"]):
        raise ValueError("Release lock is not sorted")
    return data

def check_inputs(snapshot, lock):
    data = read_lock(lock)
    want = data["files"]
    got = locked_entries(snapshot, data["scope"])
    if got != want:
        a, b = ({r["path"]: r for r in group} for group in (want, got))
        changed = sorted(p for p in a.keys() & b.keys() if a[p] != b[p])
        raise ValueError(f"Input drift. Missing {len(a.keys()-b.keys())}, extra {len(b.keys()-a.keys())}, changed {len(changed)}")
    return want

def check_output(out, want):
    expected = {r["path"]: (r["bytes"], r["sha256"]) for r in want}
    expected[".assetsignore"] = (len(ASSETSIGNORE), hashlib.sha256(ASSETSIGNORE).hexdigest())
    paths = []
    for p in out.rglob("*"):
        if p.is_symlink():
            raise ValueError("Linked output is not allowed")
        if p.is_file():
            rel = p.relative_to(out).as_posix()
            paths.append((rel,rel,p))
    actual = {r["path"]: (r["bytes"],r["sha256"]) for r in rows_with_hash(paths)}
    if actual != expected:
        raise ValueError("Build output drift")
    fingerprint = hashlib.sha256(stringify(expected)).hexdigest()
    return len(actual), fingerprint

def build(snapshot, lock, out):
    want = check_inputs(snapshot, lock)
    out.mkdir(parents=False, exist_ok=False)
    def copy_one(r):
        p = out / guard_path(r["path"])
        p.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(snapshot / guard_path(r["source"]), p)
    with ThreadPoolExecutor(max_workers=8) as pool:
        for _ in pool.map(copy_one,want):
            pass
    (out / ".assetsignore").write_bytes(ASSETSIGNORE)
    return check_output(out, want)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=("capture", "verify-lock", "verify-inputs", "build", "verify-output"))
    p.add_argument("--snapshot", type=Path)
    p.add_argument("--scope", choices=(API_SCOPE, APEX_SCOPE), default=API_SCOPE, help="Scope when capturing a new lock")
    p.add_argument("--lock", required=True, type=Path)
    p.add_argument("--output", type=Path)
    args=p.parse_args()
    if args.action not in ("verify-output", "verify-lock") and args.snapshot is None:
        p.error("--snapshot is required")
    if args.action in ("build", "verify-output") and args.output is None:
        p.error("--output is required")
    try:
        if args.action == "capture":
            rows = capture(args.snapshot, args.lock, args.scope)
            print(f"Locked {len(rows)} source objects, {sum(x['bytes'] for x in rows)} bytes")
        elif args.action == "verify-lock":
            print(f"Verified lock schema for {len(read_lock(args.lock)['files'])} objects")
        elif args.action == "verify-inputs":
            print(f"Verified {len(check_inputs(args.snapshot, args.lock))} source objects")
        elif args.action == "build":
            count, digest = build(args.snapshot, args.lock, args.output)
            print(f"Verified {count} output assets, tree SHA256 {digest}")
        else:
            data = read_lock(args.lock)
            count, digest = check_output(args.output, data["files"])
            print(f"Verified {count} output assets, tree SHA256 {digest}")
    except (OSError, ValueError) as e:
        print(f"Release integrity check failed: {e}", file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
