"""Rehearse the public reader script handoff on loopback. No Cloudflare changes."""
import argparse
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
from urllib.request import urlopen

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--apex-output", type=Path, required=True)
    p.add_argument("--apex-lock", type=Path, required=True)
    p.add_argument("--browser-baseline", type=Path, default=Path("releases/web-baseline"))
    args = p.parse_args()
    public = args.apex_output
    lock = json.loads(args.apex_lock.read_bytes())
    if lock.get("scope") != "hadithto-apex-public-static":
        raise ValueError("Expected the apex static lock")
    entries = {r["path"]: r for r in lock["files"]}
    manifest = json.loads((args.browser_baseline / "manifest.json").read_bytes())
    current = next(x for x in manifest["files"] if x["id"] == "reader")
    name = Path(current["path"]).name
    old = (public / name).read_bytes()
    new = (args.browser_baseline / "assets" / name).read_bytes()
    checks = {"/": "index.html", "/s/meta.json": "s/meta.json", "/app.css": "app.css"}
    stable = {url: (public / rel).read_bytes() for url,rel in checks.items()}
    digest = lambda b: sha256(b).hexdigest()
    if any(digest(stable[url]) != entries[rel]["sha256"] for url,rel in checks.items()):
        raise ValueError("Apex output has changed")
    if name.encode() not in stable["/"] or digest(old) != entries[name]["sha256"] or digest(new) != current["sha256"] or old == new:
        raise ValueError("Reader scope or bytes do not match the locked releases")
    selection = {"bytes": old}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass
        def do_GET(self):
            b = selection["bytes"] if self.path == "/" + name else stable.get(self.path)
            if b is None:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Length", str(len(b)))
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            self.wfile.write(b)

    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        th = threading.Thread(target=server.serve_forever,daemon=True)
        th.start()
        host = f"http://127.0.0.1:{server.server_port}"
        read = lambda path: urlopen(host + path,timeout=5).read()
        try:
            for phase,expected in (("before",old),("candidate",new),("rollback",old)):
                selection["bytes"] = expected
                if digest(read("/" + name)) != digest(expected):
                    raise ValueError("Wrong reader asset in " + phase)
                for url,body in stable.items():
                    if digest(read(url)) != digest(body):
                        raise ValueError("Unrelated response changed")
                print(f"{phase}: reader {digest(expected)}; home, search metadata and CSS unchanged")
        finally:
            server.shutdown()
            th.join(timeout=5)

if __name__ == "__main__":
    main()
