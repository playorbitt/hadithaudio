"""Pin exact external inputs and assemble a local static release. Never deploys."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import sys

ASSETSIGNORE = b"*.mp3\n*.m4a\n*.ogg\n"
MEDIA = {".mp3", ".m4a", ".ogg"}
ROOTS = ("site", "darimi")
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
            found.append(dict(path=dest, source=f"{lane}/{rel}", bytes=p.stat().st_size, sha256=sha(p)))
            seen += 1
        if not seen:
            raise ValueError(f"Empty {lane} input directory")
    return sorted(found, key=lambda x: x["path"])

def stringify(content):
    return (json.dumps(content, ensure_ascii=True, sort_keys=True, separators=(",", ":")) + "\n").encode()

def capture(snapshot, lock):
    data = dict(schema=1, scope="hadithaudio-static-r2-inputs", files=entries(snapshot))
    with lock.open("xb") as f:
        f.write(stringify(data))
    return data["files"]

def check_inputs(snapshot, lock):
    data = json.loads(lock.read_bytes())
    if data.get("schema") != 1 or data.get("scope") != "hadithaudio-static-r2-inputs":
        raise ValueError("Unknown release lock")
    want = data["files"]
    got = entries(snapshot)
    if got != want:
        a, b = ({r["path"]: r for r in group} for group in (want, got))
        changed = sorted(p for p in a.keys() & b.keys() if a[p] != b[p])
        raise ValueError(f"Input drift. Missing {len(a.keys()-b.keys())}, extra {len(b.keys()-a.keys())}, changed {len(changed)}")
    return want

def check_output(out, want):
    expected = {r["path"]: (r["bytes"], r["sha256"]) for r in want}
    expected[".assetsignore"] = (len(ASSETSIGNORE), hashlib.sha256(ASSETSIGNORE).hexdigest())
    actual = {}
    for p in out.rglob("*"):
        if p.is_symlink():
            raise ValueError("Linked output is not allowed")
        if p.is_file():
            actual[p.relative_to(out).as_posix()] = (p.stat().st_size, sha(p))
    if actual != expected:
        raise ValueError("Build output drift")
    fingerprint = hashlib.sha256(stringify(expected)).hexdigest()
    return len(actual), fingerprint

def build(snapshot, lock, out):
    want = check_inputs(snapshot, lock)
    out.mkdir(parents=False, exist_ok=False)
    for r in want:
        p = out / guard_path(r["path"])
        p.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(snapshot / guard_path(r["source"]), p)
    (out / ".assetsignore").write_bytes(ASSETSIGNORE)
    return check_output(out, want)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=("capture", "verify-inputs", "build", "verify-output"))
    p.add_argument("--snapshot", type=Path)
    p.add_argument("--lock", required=True, type=Path)
    p.add_argument("--output", type=Path)
    args=p.parse_args()
    if args.action != "verify-output" and args.snapshot is None:
        p.error("--snapshot is required")
    if args.action in ("build", "verify-output") and args.output is None:
        p.error("--output is required")
    try:
        if args.action == "capture":
            rows = capture(args.snapshot, args.lock)
            print(f"Locked {len(rows)} source objects, {sum(x['bytes'] for x in rows)} bytes")
        elif args.action == "verify-inputs":
            print(f"Verified {len(check_inputs(args.snapshot, args.lock))} source objects")
        elif args.action == "build":
            count, digest = build(args.snapshot, args.lock, args.output)
            print(f"Verified {count} output assets, tree SHA256 {digest}")
        else:
            data = json.loads(args.lock.read_bytes())
            if data.get("schema") != 1 or data.get("scope") != "hadithaudio-static-r2-inputs":
                raise ValueError("Unknown release lock")
            count, digest = check_output(args.output, data["files"])
            print(f"Verified {count} output assets, tree SHA256 {digest}")
    except (OSError, ValueError) as e:
        print(f"Release integrity check failed: {e}", file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
