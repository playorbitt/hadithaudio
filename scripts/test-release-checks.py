import importlib.util
import json
import os
import shutil
import textwrap
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("release_checks",Path(__file__).with_name("release-checks.py"))
release=importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

class Routing(unittest.TestCase):
    def test_independence(self):
        for path, scope in [
            ("worker/api.js","api"),("migrations/002.sql","api"),("releases/web-baseline/assets/app.css","web"),
            ("releases/content/one/index.json","content"),("releases/audio/one/index.json","audio"),
            ("desktop/windows/tools/verify-desktop.py","windows"),("scripts/verify-api-migrations.py","api"),
        ]:
            self.assertEqual(release.classify([path]),([scope],[]))
    def test_shared(self):
        self.assertEqual(release.classify(["scripts/lib/release-files.mjs"])[0],["content","audio"])
        self.assertEqual(release.classify(["scripts/assemble-web-release.py"])[0],["web","api"])
        self.assertEqual(release.classify([".github/workflows/rehearse-release-component.yml"])[0],list(release.COMPONENTS))
        self.assertEqual(release.classify(["public/shamail/shamail-hadiths.json"])[0],["web","content"])
        self.assertEqual(release.classify(["public/bukhari-urdu.js"])[0],["web","audio"])
        self.assertEqual(release.classify(["worker/urdu.js"])[0],["api","audio"])
        self.assertEqual(release.classify(["docs/notes.md"])[0],[])
    def test_unknown_routes_all(self):
        self.assertEqual(release.classify(["new/tool"]),(list(release.COMPONENTS),["new/tool"]))
    def test_stage_rejects_external(self):
        with self.assertRaisesRegex(ValueError,"Only the isolated"):
            release.stage(Path("."),"web","a"*40,"b"*40,"https://hadith.to/")

class RealGitFixtures(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo=Path(self.tmp.name)
        self.cmd("init","-q")
        self.cmd("config","user.name","Release fixture")
        self.cmd("config","user.email","fixture@example.invalid")
    def cmd(self,*args):
        return subprocess.check_output(["git",*args],cwd=self.repo,text=True).strip()
    def rev(self, code):
        p=self.repo/"scripts"/"verify-content-release.mjs"
        p.parent.mkdir(exist_ok=True)
        p.write_text(code,encoding="utf-8")
        (p.parent/"test-content-search-builder.py").write_text("print('builder fixture')\n",encoding="utf-8")
        (p.parent/"test-reader-search.py").write_text("print('offline fixture')\n",encoding="utf-8")
        self.cmd("add","-A")
        self.cmd("commit","-qm","fixture")
        return self.cmd("rev-parse","HEAD")
    def test_fixture_reverts_after_failure(self):
        first=self.rev("console.log('baseline');")
        second=self.rev("process.exit(1);")
        r=release.stage(self.repo,"content",first,second,"isolated-local")
        self.assertEqual(r["status"],"failed")
        self.assertEqual([p["source_sha"] for p in r["phases"]],[first,second,first])
        self.assertEqual([p["status"] for p in r["phases"]],["passed","failed","passed"])
        self.assertEqual(r["phases"][0]["active_pointer_sha256"],r["phases"][2]["active_pointer_sha256"])
    def test_renames_and_deletes_cover_both_old_and_new_lanes(self):
        for name in ("worker/old.js","releases/content/deleted.json"):
            p=self.repo/name; p.parent.mkdir(parents=True,exist_ok=True); p.write_text(name,encoding="utf-8")
        a=self.rev("console.log('fixture');")
        (self.repo/"public").mkdir()
        self.cmd("mv","worker/old.js","public/new.js")
        self.cmd("rm","releases/content/deleted.json")
        self.cmd("commit","-qm","rename and deletion")
        self.assertEqual(release.classify_diff(self.repo,a,self.cmd("rev-parse","HEAD"))[0],["web","api","content"])
    def test_missing_verifier_is_not_green(self):
        self.rev("console.log('fixture');")
        receipt=release.check(self.repo,"audio")
        self.assertEqual(receipt["status"],"failed")
        self.assertEqual(receipt["failure"],{"category":"required-verifier-unavailable","verifier":"scripts/verify-audio-release.mjs"})
    def test_all_five_real_git_diffs_plus_shared_unknown_and_docs(self):
        paths={
            "public/reader-ui.css":["web"],"worker/api.js":["api"],
            "releases/content/catalog.json":["content"],"releases/audio/metadata.json":["audio"],
            "desktop/windows/src/downloads.rs":["windows"],"public/shamail/shamail-gloss.json":["web","content"],
            "worker/urdu.js":["api","audio"],"scripts/lib/release-files.mjs":["content","audio"],
            "unknown/runtime.asset":list(release.COMPONENTS),"docs/pure-docs.md":[],
        }
        prior=self.rev("console.log('fixture');")
        verifier=str(Path(release.__file__).resolve())
        env={k:v for k,v in os.environ.items() if k!="GITHUB_OUTPUT"}
        for path, expected in paths.items():
            with self.subTest(path=path):
                p=self.repo/path; p.parent.mkdir(parents=True,exist_ok=True)
                p.write_text("fixture change",encoding="utf-8")
                self.cmd("add","-A")
                self.cmd("commit","-qm",path)
                planned=json.loads(subprocess.check_output(
                    [sys.executable,verifier,"plan","--mode","pr","--before",prior], cwd=self.repo,env=env,text=True))
                self.assertEqual([x["component"] for x in planned["matrix"]["include"]],expected)
                self.assertEqual(planned["source_sha"],self.cmd("rev-parse","HEAD"))
                prior=planned["source_sha"]

    def test_prospective_merge_only_selects_changes_relative_to_new_base(self):
        self.rev("console.log('fixture');")
        primary=self.cmd("branch","--show-current")
        self.cmd("checkout","-qb","proposal")
        w=self.repo/"public"/"reader-ui.css"
        w.parent.mkdir()
        w.write_text("/* proposed UI */",encoding="utf-8")
        self.cmd("add","-A"); self.cmd("commit","-qm","proposed web")
        head=self.cmd("rev-parse","HEAD")
        self.cmd("checkout","-q",primary)
        a=self.repo/"worker"/"api.js"
        a.parent.mkdir()
        a.write_text("// already in updated base",encoding="utf-8")
        self.cmd("add","-A"); self.cmd("commit","-qm","updated API base")
        base=self.cmd("rev-parse","HEAD")
        self.cmd("merge","--no-ff","-qm","prospective merge","proposal")
        merge, p1, p2=self.cmd("show","-s","--format=%H %P","HEAD").split()
        self.assertEqual((p1,p2),(base,head))
        env={k:v for k,v in os.environ.items() if k!="GITHUB_OUTPUT"}
        planned=json.loads(subprocess.check_output(
            [sys.executable,str(Path(release.__file__).resolve()),"plan","--mode","pr","--before",base],
            cwd=self.repo,env=env,text=True))
        self.assertEqual(planned["source_sha"],merge)
        self.assertEqual([x["component"] for x in planned["matrix"]["include"]],["web"])

    def test_failure_receipt_retains_completed_checks_and_no_child_secret(self):
        from unittest.mock import patch
        typed="FAKE_UNKNOWN_CREDENTIAL"
        # A failing child must not receive even arbitrarily named credentials.
        self.rev(f"if (process.env.{typed} || process.env.GITHUB_TOKEN) process.exit(19);")
        p=self.repo/"scripts/test-reader-search.py"
        p.write_text("raise SystemExit(37)",encoding="utf-8")
        self.cmd("add","-A"); self.cmd("commit","-qm","failing phase")
        actual=self.cmd("rev-parse","HEAD")
        with tempfile.TemporaryDirectory() as d:
            output=Path(d)/"release-check-report.json"
            with patch.dict(os.environ,{typed:"must-not-leak", "GITHUB_TOKEN":"second-secret"}):
                proc=subprocess.run([sys.executable,str(Path(release.__file__).resolve()),"check","--component","content",
                                     "--expected-sha",actual,"--report",str(output)],cwd=self.repo,capture_output=True,text=True)
            self.assertEqual(proc.returncode,1)
            receipt=json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(receipt["source_sha"],actual)
            self.assertEqual(receipt["expected_sha"],actual)
            self.assertEqual(receipt["checks"],[["scripts/verify-content-release.mjs","--fixture"]])
            self.assertEqual(receipt["failure"],{"category":"verifier-exit","verifier":"scripts/test-reader-search.py","exit_code":37})
            self.assertNotIn("must-not-leak",output.read_text(encoding="utf-8")+proc.stdout+proc.stderr)
            self.assertNotIn("second-secret",output.read_text(encoding="utf-8")+proc.stdout+proc.stderr)

    def test_sha_mismatch_has_receipt_without_running_a_verifier(self):
        actual=self.rev("throw new Error('must not run mismatched checkout');")
        receipt=release.check(self.repo,"content","a"*40)
        self.assertEqual(receipt["source_sha"],actual)
        self.assertEqual(receipt["expected_sha"],"a"*40)
        self.assertEqual(receipt["checks"],[])
        self.assertEqual(receipt["failure"]["category"],"source-sha-mismatch")
        invalid=release.check(self.repo,"content","untrusted-value-not-valid-sha")
        self.assertIsNone(invalid["expected_sha"])
        self.assertNotIn("untrusted-value-not-valid-sha",json.dumps(invalid))

    def test_corrupted_candidate_is_rejected_and_baseline_restored(self):
        code="import fs from 'node:fs'; if(fs.readFileSync('fixture.bin','utf8')!=='locked v1') process.exit(23);"
        (self.repo/"fixture.bin").write_text("locked v1",encoding="utf-8")
        first=self.rev(code)
        (self.repo/"fixture.bin").write_text("corrupted v1",encoding="utf-8")
        self.cmd("add","-A"); self.cmd("commit","-qm","corrupt simulated input")
        second=self.cmd("rev-parse","HEAD")
        report=release.stage(self.repo,"content",first,second,"isolated-local")
        self.assertEqual(report["status"],"failed")
        self.assertTrue(report["rollback_verified"])
        self.assertEqual(report["phases"][1]["failure"]["exit_code"],23)
        self.assertEqual(report["phases"][-1]["source_sha"],first)
        self.assertFalse(report["remote_deployment"])

class HostedGateFixture(unittest.TestCase):
    def test_required_gate_truth_table_from_deployed_workflow_source(self):
        root=Path(release.__file__).resolve().parents[1]
        workflow=(root/".github/workflows/verify-release-components.yml").read_text(encoding="utf-8")
        gated=workflow.split("- name: Fail closed on a failed or missing planned check",1)[1]
        shell=textwrap.dedent(gated.split("run: |",1)[1]).strip()
        bash=shutil.which("bash")
        if os.name=="nt":
            for base in (os.environ.get("PROGRAMFILES"),os.environ.get("PROGRAMFILES(X86)")):
                p=Path(base or str(root))/"Git/bin/bash.exe"
                if p.is_file():
                    bash=str(p)
                    break
        if not bash:
            self.skipTest("Bash is required for the hosted workflow truth table")
        for plan, matrix, execute, green in (
            ("success","success","true",True), ("success","failure","true",False),
            ("success","skipped","true",False), ("success","","true",False),
            ("success","cancelled","true",False), ("success","skipped","false",True),
            ("success","success","false",False), ("success","skipped","",False),
            ("failure","success","true",False), ("cancelled","skipped","false",False),
            ("skipped","skipped","false",False), ("","skipped","false",False),
        ):
            with self.subTest(plan=plan, matrix=matrix, execute=execute):
                env={**os.environ,"PLAN":plan,"VERIFY":matrix,"EXECUTE":execute}
                r=subprocess.run([bash,"--noprofile","--norc","-c",shell],env=env,capture_output=True)
                self.assertEqual(r.returncode==0,green)
        self.assertIn("if-no-files-found: error",workflow)
        self.assertIn("--expected-sha",workflow)

if __name__=="__main__":
    unittest.main()
