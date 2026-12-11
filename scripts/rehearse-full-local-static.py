import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from hashlib import sha256
from http.client import HTTPConnection
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.parse import quote

SCOPE = "hadithto-apex-public-static"
CONTROL = {"_headers", "_redirects", ".assetsignore"}
EXPECTED_WRANGLER = "4.170.0"
MIB = 1024 * 1024

def pinned_rows(root, lock_path):
    doc = json.loads(lock_path.read_bytes())
    if doc.get("scope") != SCOPE or doc.get("schema") != 1:
        raise ValueError("Expected the v1 apex public static lock")
    rows = doc["files"]
    paths = set()
    for r in rows:
        name = r["path"]
        p = PurePosixPath(name)
        if p.is_absolute() or p.as_posix() != name or any(x in {".", ".."} for x in p.parts) or name in paths:
            raise ValueError("Non-canonical or duplicate locked asset")
        paths.add(name)
    # Verify all inputs before starting any server; never publish any other directory.
    fs = set()
    for f in root.rglob("*"):
        if f.is_symlink():
            raise ValueError("Linked input not permitted")
        if f.is_file():
            fs.add(f.relative_to(root).as_posix())
    if fs != paths | {".assetsignore"}:
        raise ValueError("Unexpected files in apex build")
    if (root / ".assetsignore").read_bytes() != b"*.mp3\n*.m4a\n*.ogg\n":
        raise ValueError("Wrong asset exclusion policy")
    if len(rows) > 20000 or any(r["bytes"] > 25*MIB for r in rows):
        raise ValueError("Do not exceed the Workers Free static asset limits")
    def check(r):
        b = (root / r["path"]).read_bytes()
        if len(b) != r["bytes"] or sha256(b).hexdigest() != r["sha256"]:
            raise ValueError("Wrong local input bytes: " + r["path"])
    with ThreadPoolExecutor(max_workers=8) as pool:
        for _ in pool.map(check,rows):
            pass
    print(f"Verified {len(rows)} locked files on disk; starting the loopback runtime.",flush=True)
    return [r for r in rows if r["path"] not in CONTROL]

@contextmanager
def test_directory():
    path=Path(tempfile.mkdtemp(prefix="hadith-local-assets-"))
    try:
        yield path
    finally:
        for delay in (0.25,0.5,1,2,4,8,None):
            try:
                shutil.rmtree(path)
                break
            except FileNotFoundError:
                break
            except PermissionError:
                if delay is None:
                    raise
                time.sleep(delay)

def phase(root, rows, cli, node):
    with test_directory() as d:
        path = Path(d)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        cfg = {"name":"hadith-static-loopback", "compatibility_date":"2026-12-06",
               "assets":{"directory":str(root), "html_handling":"none",
                         "not_found_handling":"none"}}
        (path/"wrangler.json").write_text(json.dumps(cfg),encoding="utf-8")
        def request(conn, method, url):
            conn.request(method,url,headers={"Accept-Encoding":"identity","User-Agent":"Hadith-local-parity"})
            r=conn.getresponse()
            return r.status,r.read()
        with (path/"wrangler.log").open("w+b") as log:
            command=[node,str(cli),"dev","--local","--ip","127.0.0.1","--port",str(port),"--config",str(path/"wrangler.json")]
            flags=getattr(subprocess,"CREATE_NO_WINDOW",0)
            env={k:v for k,v in os.environ.items() if not k.upper().startswith(('CLOUDFLARE_','CF_','AWS_','R2_'))}
            env.update(CI='1',WRANGLER_SEND_METRICS='false',WRANGLER_SEND_ERROR_REPORTS='false',WRANGLER_NO_SKILLS_UPDATE_PROMPTS='true')
            proc=subprocess.Popen(command,cwd=path,env=env,stdout=log,stderr=subprocess.STDOUT,creationflags=flags)
            try:
                for n in range(240):
                    if proc.poll() is not None:
                        log.seek(0)
                        raise RuntimeError(log.read().decode("utf-8","replace")[-2500:])
                    conn=HTTPConnection("127.0.0.1",port,timeout=3)
                    try:
                        code, b=request(conn,"GET","/index.html")
                        if code==200: break
                    except OSError:
                        pass
                    finally:
                        conn.close()
                    time.sleep(.25)
                else:
                    raise RuntimeError("Local Worker did not become ready")
                def lane(group):
                    conn=HTTPConnection("127.0.0.1",port,timeout=30)
                    count=0
                    size=0
                    try:
                        for r in group:
                            route="/"+quote(r["path"],safe="/")
                            status,b=request(conn,"GET",route)
                            if status!=200 or len(b)!=r["bytes"] or sha256(b).hexdigest()!=r["sha256"]:
                                raise ValueError(f"Byte parity failed: {status} {route}")
                            count+=1
                            size+=len(b)
                    finally:
                        conn.close()
                    return count,size
                lanes=8
                with ThreadPoolExecutor(max_workers=lanes) as pool:
                    sums=list(pool.map(lane,(rows[i::lanes] for i in range(lanes))))
                conn=HTTPConnection("127.0.0.1",port,timeout=3)
                try:
                    for url in ("/_headers","/_redirects","/.assetsignore","/__not_in_static_release"):
                        status,_=request(conn,"GET",url)
                        if status!=404: raise ValueError(f"Unexpected visible control path: {status} {url}")
                finally:
                    conn.close()
                total=[sum(x) for x in zip(*sums)]
                print(f"Local HTTP verified {total[0]} asset bodies / {total[1]} bytes. Stopping test runtime.",flush=True)
                return total
            finally:
                if proc.poll() is None and os.name == "nt":
                    subtree = subprocess.run(["taskkill.exe","/PID",str(proc.pid),"/T","/F"],
                                             capture_output=True,timeout=15,creationflags=flags)
                    if subtree.returncode and proc.poll() is None:
                        raise RuntimeError("Could not stop the local Wrangler process tree")
                elif proc.poll() is None:
                    proc.terminate()
                try: proc.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=5)

def main():
    p=argparse.ArgumentParser(description="Verify every locked public static asset in the local Cloudflare runtime. Never deploys.")
    p.add_argument("--apex-output",required=True,type=Path)
    p.add_argument("--apex-lock",required=True,type=Path)
    p.add_argument("--wrangler",required=True,type=Path)
    a=p.parse_args()
    if a.apex_output.is_symlink() or not a.apex_output.is_dir():
        raise ValueError("Expected an actual build directory")
    root=a.apex_output.resolve()
    node=shutil.which("node")
    cli=a.wrangler.resolve()
    if cli.name == "wrangler.js" and cli.parent.name == "bin":
        cli=cli.parent.parent/"wrangler-dist"/"cli.js"
    if cli.name!="cli.js" or cli.parent.name!="wrangler-dist" or not cli.is_file():
        raise ValueError("Expected the installed pinned Wrangler package entry point")
    version=subprocess.check_output([node,str(cli),"--version"],timeout=30,text=True)
    if not any(EXPECTED_WRANGLER == x.strip("()") for x in version.split()):
        raise ValueError("Expected pinned Wrangler version "+EXPECTED_WRANGLER)
    rows=pinned_rows(root,a.apex_lock)
    count, size=phase(root,rows,cli,node)
    print(json.dumps({"scope":"local Cloudflare exact-path static asset byte parity, not production route behavior",
                      "assetPaths":count,"bytesVerified":size,"excludedControls":sorted(CONTROL),
                      "productionChanged":False,"remoteDeploymentAttempted":False}))

if __name__=="__main__":
    main()
