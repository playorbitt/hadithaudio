"""Plan and run independent Hadith.to release checks. Never deploys."""
import argparse
import fnmatch
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

COMPONENTS=("web","api","content","audio","windows")
RULES={
    "web":("public/*","port/*","releases/web-baseline/assets/*","releases/web-baseline/manifest.json","releases/web-baseline/al-adab*", "releases/web-baseline/hadithto-apex-*","scripts/verify-web-baseline.mjs","scripts/build-al-adab-reader-link.mjs","scripts/build-home-first-content.mjs","scripts/test-home-first-content.mjs","scripts/*header*","scripts/build-single-home-wordmark.mjs","scripts/test-reader-header.mjs","scripts/rehearse-*static*","scripts/rehearse-web-rollback.py"),
    "api":("worker/*","migrations/*","wrangler.jsonc","scripts/sync-site.sh","releases/web-baseline/hadithaudio-static-*","scripts/verify-api-release.*","scripts/verify-api-migrations.py"),
    "content":("releases/content/*","scripts/verify-content-release.mjs","scripts/test-reader-search.py","scripts/test-content-search-builder.py","scripts/lib/release-files.mjs","public/arabic-book-gloss/*","public/shamail/*.json","port/beta/book-notes/*","public/search-data/*","public/translation/*","public/ed/*","public/recitation/*.json","scripts/add-hadithto-search.py","scripts/build-search.py","scripts/*gloss*","scripts/*translation*","scripts/check-corpus-encoding.py"),
    "audio":("releases/audio/*","scripts/verify-audio-release.mjs","scripts/lib/release-files.mjs","generate-recitation.mjs","scripts/*audio*","scripts/*clip*","scripts/*boundar*","worker/urdu.js","public/bukhari-urdu.js","public/recitation/*","public/audio-index/*","public/timings/*"),
    "windows":("desktop/*","releases/windows/*","scripts/*windows*"),
}
ALL_RULES=(".github/*","scripts/release-checks.py","scripts/test-release-checks.py","releases/rehearsal/*","package.json","package-lock.json","Cargo.lock")
SHARED={
    ".github/workflows/windows-desktop.yml":("windows",),
    "scripts/assemble-web-release.py":("web","api"),
    "scripts/restore-web-inputs.py":("web","api"),
    "scripts/test-web-release.py":("web","api"),
    "releases/web-baseline/private-archive-digests.json":("web","api"),
    "releases/web-baseline/runtime-inventory-digests.json":("content","audio"),
    "releases/web-baseline/hadithto-apex-static-inputs.lock.json":("web","content","audio"),
}
MANUAL_NOTE="read-only fixture verification; not deployable or production readiness evidence"

def classify(paths):
    selected=set()
    transitive=set()
    for path in paths:
        if path not in SHARED and any(fnmatch.fnmatchcase(path,p) for p in ALL_RULES):
            selected.update(COMPONENTS)
        else:
            hit=set(SHARED.get(path,()))
            hit.update(k for k,pats in RULES.items() if any(fnmatch.fnmatchcase(path,p) for p in pats))
            if not hit and not (path.startswith("docs/") or path in ("README.md","LICENSE","KNOWN_ISSUES.md","STRUCTURE.md","MEMORY.md","instructions.md")):
                transitive.add(path)
                hit.update(COMPONENTS)
            selected.update(hit)
    return [x for x in COMPONENTS if x in selected],sorted(transitive)

def git(root,*args):
    return subprocess.check_output(["git","-C",str(root),*args],stderr=subprocess.PIPE)

def commit(root,sha):
    if not re.fullmatch(r"[0-9a-f]{40}",sha):
        raise ValueError("Use an exact 40-character lowercase Git SHA")
    actual=git(root,"rev-parse","--verify",sha+"^{commit}").decode().strip()
    if actual!=sha:
        raise ValueError("SHA is not an available commit")
    return sha

def glob_require(root, pattern):
    found=sorted(root.glob(pattern))
    if not found:
        raise ValueError("Missing required release fixture: "+pattern)
    return [p.relative_to(root).as_posix() for p in found]

def entrypoints(root, component):
    if component=="web":
        tasks=[["node","scripts/verify-web-baseline.mjs"],["node","scripts/build-al-adab-reader-link.mjs"],
               [sys.executable,"scripts/test-web-release.py"]]
        tasks.extend([sys.executable,"scripts/assemble-web-release.py","verify-lock","--lock",p]
                     for p in glob_require(root,"releases/web-baseline/hadithto-apex-*.lock.json"))
        if any((root/p).is_file() for p in ("scripts/build-home-first-content.mjs","scripts/test-home-first-content.mjs")):
            tasks.append(["node","scripts/test-home-first-content.mjs"])
        if any((root/p).is_file() for p in ("scripts/build-single-home-wordmark.mjs","scripts/test-reader-header.mjs")):
            tasks.append(["node","scripts/test-reader-header.mjs"])
        return tasks
    if component=="api":
        tasks=[["node","--test","scripts/verify-api-release.mjs"],[sys.executable,"scripts/verify-api-migrations.py"],
               [sys.executable,"scripts/test-web-release.py"]]
        tasks.extend([sys.executable,"scripts/assemble-web-release.py","verify-lock","--lock",p]
                     for p in glob_require(root,"releases/web-baseline/hadithaudio-static-*.lock.json"))
        return tasks
    if component in ("content","audio"):
        return [["node",f"scripts/verify-{component}-release.mjs","--fixture"]]+([[sys.executable,"scripts/test-reader-search.py"],[sys.executable,"-B","scripts/test-content-search-builder.py"]] if component=="content" else [])
    if component=="windows":
        # The launcher is both the CI entry point and the Windows owner's local smoke command.
        return [[sys.executable,"desktop/windows/tools/verify-desktop.py","--build"]]
    raise ValueError("Unknown component")

def strip_env():
    # No deployment tokens, credentials, or private media inputs are used for any fixture.
    prefixes=("CLOUDFLARE_","CF_","AWS_","R2_","SPERO_","GITHUB_TOKEN","GH_TOKEN","ACTIONS_","GITHUB_ENV","GITHUB_OUTPUT","GITHUB_PATH","GITHUB_STEP_SUMMARY","GITHUB_STATE")
    return {k:v for k,v in os.environ.items() if not k.upper().startswith(prefixes)}

def classify_diff(root,before,sha):
    raw=git(root,"diff","--no-renames","--name-only","-z",before,sha)
    paths=raw.decode("utf-8","replace").strip("\0").split("\0")
    return classify([path for path in paths if path])

def check(root, component):
    c=git(root,"rev-parse","HEAD").decode().strip()
    pristine=not git(root,"status","--porcelain","--untracked-files=no").strip()
    checked=[]
    tasks=entrypoints(root,component)
    for command in tasks:
        f=next((arg for arg in command[1:] if arg.startswith(("scripts/","desktop/windows/tools/"))),None)
        if not f or not (root/f).is_file():
            raise ValueError("Missing required release verifier: "+str(f))
        subprocess.run(command,cwd=root,env=strip_env(),timeout=1500 if component=="windows" else 360,check=True)
        checked.append(command[1:])
    return {"schema":1,"component":component,"source_sha":c,"mode":"isolated-fixture","status":"passed",
            "checks":checked,"working_tree_clean":pristine,"limits":MANUAL_NOTE}

def stage(root, component, before, candidate, target):
    if target!="isolated-local":
        raise ValueError("Only the isolated local fixture target is approved")
    before,candidate=commit(root,before),commit(root,candidate)
    if before==candidate:
        raise ValueError("Rehearsal needs two distinct revisions")
    stages=[]
    failure=None
    with tempfile.TemporaryDirectory(prefix="hadith-isolated-stage-") as directory:
        directory=Path(directory)
        checkout={}
        try:
            for n,sha in (("baseline",before),("candidate",candidate)):
                dest=directory/n
                git(root,"worktree","add","--detach",str(dest),sha)
                checkout[sha]=dest
            pointer=directory/"active.json"
            def phase(name,sha):
                # Switch the active isolated fixture slot atomically and record the revision exercised.
                temp=directory/"active.next"
                temp.write_text(json.dumps({"sha":sha}),encoding="utf-8")
                temp.replace(pointer)
                target_sha=json.loads(pointer.read_text(encoding="utf-8"))["sha"]
                current=check(checkout[target_sha],component)
                if current["source_sha"]!=sha:
                    raise ValueError("The staged version does not match the requested SHA")
                current.update(phase=name,active_pointer_sha256=hashlib.sha256(pointer.read_bytes()).hexdigest())
                stages.append(current)
            phase("before",before)
            try:
                phase("candidate",candidate)
            except (ValueError,OSError,subprocess.SubprocessError) as error:
                failure=type(error).__name__
                stages.append({"phase":"candidate","source_sha":candidate,"status":"failed","failure_type":failure})
            finally:
                phase("rollback",before)
            if stages[0]["active_pointer_sha256"]!=stages[-1]["active_pointer_sha256"]:
                raise ValueError("Rollback did not restore the exact baseline")
        finally:
            for dest in checkout.values():
                git(root,"worktree","remove","--force",str(dest))
    return {"schema":1,"component":component,"target":target,"status":"failed" if failure else "passed",
            "phases":stages,"limits":MANUAL_NOTE,"remote_deployment":False}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command", required=True)
    plan=sub.add_parser("plan")
    plan.add_argument("--mode",choices=("pr","push","manual"),required=True)
    plan.add_argument("--before",default="")
    plan.add_argument("--component",choices=("all",*COMPONENTS),default="all")
    checks=sub.add_parser("check")
    checks.add_argument("--component",choices=COMPONENTS,required=True)
    checks.add_argument("--report",type=Path,required=True)
    rehearse=sub.add_parser("stage")
    rehearse.add_argument("--component",choices=COMPONENTS,required=True)
    rehearse.add_argument("--before",required=True)
    rehearse.add_argument("--candidate",required=True)
    rehearse.add_argument("--target",choices=("isolated-local",),required=True)
    rehearse.add_argument("--report",type=Path,required=True)
    a=p.parse_args()
    root=Path.cwd()
    sha=git(root,"rev-parse","HEAD").decode().strip()
    if a.command=="plan":
        unknown=[]
        if a.mode=="manual":
            items=list(COMPONENTS) if a.component=="all" else [a.component]
        else:
            try:
                before=commit(root,a.before)
                if a.mode=="pr":
                    before=git(root,"merge-base",before,sha).decode().strip()
                items,unknown=classify_diff(root,before,sha)
            except (ValueError,subprocess.SubprocessError):
                # New/force-pushed branches should not silently skip CI.
                items=list(COMPONENTS)
        matrix={"include":[{"component":c,"runner":"windows-2025" if c=="windows" else "ubuntu-24.04"} for c in items]}
        print(json.dumps({"source_sha":sha,"matrix":matrix,"unknown_count":len(unknown)}))
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as f:
                print("source_sha="+sha,file=f)
                print("matrix="+json.dumps(matrix),file=f)
                print("execute="+str(bool(items)).lower(),file=f)
        return
    try:
        result=check(root,a.component) if a.command=="check" else stage(root,a.component,a.before,a.candidate,a.target)
    except (ValueError,OSError,subprocess.SubprocessError) as error:
        result={"schema":1,"component":a.component,"mode":a.command,"source_sha":sha,"status":"failed","reason":str(error),"limits":MANUAL_NOTE}
    a.report.parent.mkdir(parents=True,exist_ok=True)
    a.report.write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
    if result["status"]!="passed":
        print(result.get("reason","Candidate failed; inspect rehearsal report."),file=sys.stderr)
        raise SystemExit(1)

if __name__=="__main__":
    main()
