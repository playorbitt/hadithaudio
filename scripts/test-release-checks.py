import importlib.util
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
        with self.assertRaisesRegex(ValueError,"Missing required release verifier"):
            release.check(self.repo,"audio")
if __name__=="__main__":
    unittest.main()
