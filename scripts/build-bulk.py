"""Build the API's bulk downloads: one gzipped JSON-lines file per collection.

    python scripts/build-bulk.py WORK_DIR            # download records and build
    python scripts/build-bulk.py WORK_DIR --upload   # ...and publish to R2

Reads  r2:hadith-audio/hadith-to/records/ (never modified).
Writes r2:hadith-audio/hadithaudio/bulk/, served at https://api.hadith.to/v1/bulk.
Each line is one source record. Corrections made in /admin are not included.
WORK_DIR needs about 2 GB; re-running it only downloads what changed.
"""
import datetime
import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import sys

BUCKET = "r2:hadith-audio"
HUMAN = {"nawawi40"}  # same override as worker/api.js


def rclone(*args):
    subprocess.run(["rclone", *map(str, args)], check=True)


def remote_count(path):
    out = subprocess.run(["rclone", "size", "--json", path], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)["count"]


def build(folder, target):
    files = sorted(folder.glob("*.json"), key=lambda p: int(p.stem))
    with target.open("wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as out:
        for path in files:
            record = json.loads(path.read_text(encoding="utf-8"))
            name, number = folder.name, int(path.stem)
            if record.get("collection") != name or record.get("record") != number:
                raise ValueError(f"{path}: record does not match its file name")
            # The backup's links all point at musnad-ahmad; write the right ones.
            record["links"] = {
                "website": f"https://hadith.to/#{name}:{number}",
                "self": f"/v1/hadith/{name}/{number}",
            }
            if name in HUMAN:
                record.pop("synthesisDisclosure", None)
                record["synthetic"] = False
                if record.get("wordTimings"):
                    record["wordTimings"]["synthetic"] = False
            out.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n")
    return len(files)


def main():
    if len(sys.argv) < 2 or sys.argv[1].startswith("-"):
        sys.exit(__doc__)
    work = Path(sys.argv[1]).resolve()
    records, output = work / "records", work / "bulk"
    output.mkdir(parents=True, exist_ok=True)
    source = f"{BUCKET}/hadith-to/records"
    rclone("sync", source, records, "--transfers", 32, "--checkers", 32, "--fast-list")

    entries = []
    for folder in sorted(p for p in records.iterdir() if p.is_dir()):
        target = output / f"{folder.name}.jsonl.gz"
        count = build(folder, target)
        expected = remote_count(f"{source}/{folder.name}")
        if count != expected:
            raise ValueError(f"{folder.name}: built {count} records, R2 has {expected}")
        data = target.read_bytes()
        entries.append({
            "collection": folder.name, "records": count, "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "url": f"https://api.hadith.to/v1/bulk/{target.name}",
        })
        print(f"{folder.name}: {count:,} records, {len(data) / 1e6:.1f} MB", flush=True)
    if len(entries) != 12:
        raise ValueError(f"expected 12 collections, found {len(entries)}")

    manifest = {
        "generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "format": "gzipped JSON lines, one source record per line; admin corrections not included",
        "files": entries,
    }
    manifest_path = output / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"total: {sum(e['records'] for e in entries):,} records")
    if "--upload" in sys.argv[2:]:
        # Data first, manifest last, so the list never names a missing file.
        rclone("copy", output, f"{BUCKET}/hadithaudio/bulk", "--include", "*.jsonl.gz", "--s3-no-check-bucket")
        rclone("copyto", manifest_path, f"{BUCKET}/hadithaudio/bulk/manifest.json", "--s3-no-check-bucket")
        print("uploaded")


if __name__ == "__main__":
    main()
