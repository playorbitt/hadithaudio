"""Restore a private release archive into a new directory after verifying every file."""
import argparse
import hashlib
import importlib.util
from pathlib import Path
import re
import stat
import tempfile
import zipfile

spec = importlib.util.spec_from_file_location("assemble", Path(__file__).with_name("assemble-web-release.py"))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

def restore(archive, expected_sha, lock, out):
    if not re.fullmatch(r"[0-9a-f]{64}",expected_sha) or release.sha(archive) != expected_sha:
        raise ValueError("Archive SHA-256 does not match the recorded digest")
    if out.exists() or out.is_symlink():
        raise ValueError("Restore target must be new")
    rows=release.read_lock(lock)["files"]
    index={r["source"]:r for r in rows}
    with zipfile.ZipFile(archive) as z:
        entries=z.infolist()
        if len(index)!=len(rows) or len(entries)!=len(rows) or {e.filename for e in entries}!=set(index):
            raise ValueError("Archive files do not match the locked source inventory")
        with tempfile.TemporaryDirectory(prefix=".release-restore-",dir=out.parent) as temp:
            scratch=Path(temp)
            for entry in entries:
                record=index[entry.filename]
                rel=release.guard_path(entry.filename)
                kind=stat.S_IFMT(entry.external_attr >> 16)
                if entry.is_dir() or kind not in (0,stat.S_IFREG) or entry.file_size!=record["bytes"]:
                    raise ValueError("Unexpected entry type or size")
                dest=scratch/rel
                dest.parent.mkdir(parents=True,exist_ok=True)
                digest=hashlib.sha256()
                count=0
                with z.open(entry) as source,dest.open("xb") as target:
                    for chunk in iter(lambda:source.read(1024**2),b""):
                        count+=len(chunk)
                        if count>record["bytes"]:raise ValueError("Archive entry exceeds locked size")
                        digest.update(chunk)
                        target.write(chunk)
                if count!=record["bytes"] or digest.hexdigest()!=record["sha256"]:
                    raise ValueError("Archived bytes differ from the locked source")
            if out.exists() or out.is_symlink():
                raise ValueError("Restore target appeared during verification")
            scratch.rename(out)
    print(f"Restored and verified {len(entries)} locked input files")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--archive",type=Path,required=True)
    p.add_argument("--sha256",required=True)
    p.add_argument("--lock",type=Path,required=True)
    p.add_argument("--output",type=Path,required=True)
    args=p.parse_args()
    try:
        restore(args.archive,args.sha256,args.lock,args.output)
    except (OSError,ValueError,zipfile.BadZipFile) as e:
        p.exit(1,"Restore failed: "+str(e)+"\n")

if __name__=="__main__":
    main()
