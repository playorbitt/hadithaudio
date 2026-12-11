"""Verify only the Windows component, offline except for Cargo dependency setup."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import os
from pathlib import Path, PurePosixPath
import re
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
TARGET = "x86_64-pc-windows-msvc"
EXE = "Hadith.to Desktop.exe"
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
SMOKE = ("PASS: fresh app-only shell, no bundled text or audio, "
         "installed library initialization")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_files():
    require(re.fullmatch(r"\d{1,5}\.\d{1,5}\.\d{1,5}", VERSION), "invalid VERSION")
    paths = json.loads((ROOT / "assets/site-files.json").read_text(encoding="utf-8"))
    require(isinstance(paths, list), "invalid site allowlist")
    for name in paths:
        p = PurePosixPath(name)
        require(p.parts[:1] == ("site",) and p.as_posix() == name
                and all(":" not in part and "\\" not in part and part != ".." for part in p.parts),
                "unsafe site allowlist entry")
    require(len({name.casefold() for name in paths}) == len(paths), "duplicate site path")
    require({"site/index.html", "site/desktop-downloads.js", "site/desktop-sync.js",
             "site/allowed-downloads.json"}.issubset(paths), "incomplete desktop allowlist")
    require(not any(PurePosixPath(name).parts[1:2] in {("d",), ("s",), ("audio",)} for name in paths),
            "bundled text or audio is not allowed")
    site = ROOT / "portable/site"
    actual = set()
    for p in site.rglob("*"):
        require(not p.is_symlink() and not (hasattr(p, "is_junction") and p.is_junction()),
                "linked site files are not allowed")
        if p.is_file():
            actual.add(p.relative_to(ROOT / "portable").as_posix())
    require(actual == set(paths), "unexpected or missing site sources")
    return {p: (ROOT / "portable" / p).read_bytes() for p in paths}


def is_x64_pe(data):
    if len(data) < 64 or data[:2] != b"MZ":
        return False
    offset = struct.unpack_from("<I", data, 0x3C)[0]
    return (64 <= offset <= len(data) - 6
            and data[offset:offset + 6] == b"PE\x00\x00\x64\x86")


def verify_package(z, site):
    expected = set(site) | {EXE, "README.txt"}
    names = z.namelist()
    require(set(names) == expected | {"manifest.json"} and len(names) == len(expected) + 1,
            "unexpected, missing or duplicate archive path")
    require(z.getinfo("manifest.json").file_size < 64 * 1024, "manifest larger than expected")
    manifest = json.loads(z.read("manifest.json"))
    require(manifest["version"] == f"{VERSION}-win-x64-sync"
            and manifest["architecture"] == "x64" and manifest["signed"] is False
            and manifest["booksBundled"] == manifest["audioBundled"] == 0,
            "invalid version, architecture or packaging metadata")
    files = manifest["files"]
    require(len(files) == len(expected) and {r["path"] for r in files} == expected,
            "bad archive manifest coverage")
    for row in files:
        name = row["path"]
        require(z.getinfo(name).file_size == row["bytes"] and 0 < row["bytes"] < 50 * 1024 * 1024,
                "invalid file length: " + name)
        data = z.read(name)
        require(sha256(data).hexdigest() == row["sha256"], "checksum mismatch: " + name)
        if name in site:
            require(site[name] == data, "archive differs from checkout: " + name)
        elif name == EXE:
            require(is_x64_pe(data), "archive does not contain a Windows x64 PE")


def fixture_checks(tmp, site):
    # Synthetic PE header for checking package validation only; never executed.
    pe = b"MZ" + b"\x00" * 58 + b"\x40\x00\x00\x00" + b"PE\x00\x00\x64\x86"
    payload = site | {EXE: pe, "README.txt": b"fixture"}
    meta = dict(version=f"{VERSION}-win-x64-sync", architecture="x64", signed=False,
                booksBundled=0, audioBundled=0,
                files=[dict(path=n, bytes=len(b), sha256=sha256(b).hexdigest())
                       for n, b in sorted(payload.items())])
    for mode in ("ok", "changed-bytes", "unexpected-file"):
        archive = tmp / (mode + ".zip")
        with ZipFile(archive, "w") as z:
            for n, b in payload.items():
                z.writestr(n, b"fIxture" if mode == "changed-bytes" and n == "README.txt" else b)
            z.writestr("manifest.json", json.dumps(meta))
            if mode == "unexpected-file":
                z.writestr("site/unexpected.txt", "fixture")
        with ZipFile(archive) as z:
            try:
                verify_package(z, site)
            except ValueError as error:
                prefixes = {"changed-bytes": "checksum mismatch:", "unexpected-file": "unexpected,"}
                if mode == "ok" or not str(error).startswith(prefixes[mode]):
                    raise
            else:
                require(mode == "ok", "bad archive unexpectedly accepted: " + mode)


def run(args, env=None, timeout=None, cwd=ROOT, hide_window=False):
    subprocess.run(args, check=True, cwd=cwd, env=env, timeout=timeout,
                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0) if hide_window else 0)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true", help="Run locked Rust tests, package and smoke-test the Windows x64 ZIP")
    parser.add_argument("--makensis", type=Path, help="Additionally build the unsigned setup EXE using an installed NSIS compiler")
    args = parser.parse_args()
    require(not args.makensis or args.build, "--makensis requires --build")
    site = source_files()
    with TemporaryDirectory(prefix="hadith-windows-ci-") as d:
        tmp = Path(d)
        fixture_checks(tmp, site)
        print(f"PASS: {len(site)} site sources and three package fixtures", flush=True)
        if not args.build:
            return
        require(os.name == "nt", "--build requires Windows x64 with MSVC")
        env = os.environ.copy()
        for key in ("HADITH_DESKTOP_UPDATE_PUBKEY", "HADITH_DESKTOP_EMBEDDED_VERSION", "HADITH_TEST_CANDIDATE"):
            env.pop(key, None)
        run(["cargo", "test", "--locked", "--target", TARGET], env=env)
        run([sys.executable, str(ROOT / "tools/build-portable.py")], env=env)
        archive = ROOT / "dist" / f"Hadith.to-Desktop-v{VERSION}-win-x64-sync.zip"
        unpacked = tmp / "app"
        with ZipFile(archive) as z:
            verify_package(z, site)
            z.extractall(unpacked)
        run([str(unpacked / EXE), "--check"], env=env, timeout=60, cwd=unpacked, hide_window=True)
        require((unpacked / "desktop-smoke.txt").read_text(encoding="utf-8").strip() == SMOKE,
                "native smoke test did not pass")
        print("PASS: verified portable ZIP and unpacked executable --check", flush=True)
        if args.makensis:
            run([sys.executable, str(ROOT / "tools/build-installer.py"), str(archive),
                 "--makensis", str(args.makensis.resolve())], env=env)


if __name__ == "__main__":
    main()
