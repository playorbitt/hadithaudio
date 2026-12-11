import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

spec = importlib.util.spec_from_file_location("assemble", Path(__file__).with_name("assemble-web-release.py"))
a = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a)

class IntegrityTest(unittest.TestCase):
    def test_clean_builds_and_rollback(self):
        with TemporaryDirectory() as t:
            d = Path(t)
            snapshot = d / "inputs"
            (snapshot/"site/darimi").mkdir(parents=True)
            (snapshot/"darimi").mkdir()
            (snapshot/"site/index.html").write_bytes(b"<main>Release A</main>")
            (snapshot/"site/darimi/stale.json").write_bytes(b"{}")
            (snapshot/"darimi/active.json").write_bytes(b"{}")
            (snapshot/"site/sample.mp3").write_bytes(b"media excluded")
            lock = d/"release-a.json"
            want = a.capture(snapshot, lock)
            self.assertEqual([r["path"] for r in want], ["darimi/active.json", "index.html"])
            version_a = a.build(snapshot, lock, d/"a")
            self.assertEqual(version_a, a.build(snapshot, lock, d/"a-clean"))
            (snapshot/"site/index.html").write_bytes(b"<main>Release B</main>")
            with self.assertRaisesRegex(ValueError, "Input drift"):
                a.build(snapshot, lock, d/"reject")
            self.assertFalse((d/"reject").exists())
            lock_b = d/"release-b.json"
            want_b = a.capture(snapshot, lock_b)
            self.assertNotEqual(version_a, a.build(snapshot, lock_b, d/"b"))
            self.assertEqual(a.check_output(d/"a", want), version_a)
            with self.assertRaisesRegex(ValueError, "Build output drift"):
                a.check_output(d/"b", want)
            (snapshot/"site/index.html").write_bytes(b"<main>Release A</main>")
            self.assertEqual(a.build(snapshot, lock, d/"restored"), version_a)
            (d/"restored/extra.html").write_bytes(b"not part of release")
            with self.assertRaisesRegex(ValueError, "Build output drift"):
                a.check_output(d/"restored", want)
            self.assertNotEqual(want, want_b)

    def test_reject_unsafe_paths(self):
        for p in ("../file", "x/../../y", "/absolute", "x//y", "x\\y", ".git/config", "NUL.txt", "x/normal.", "x/credentials.json"):
            with self.subTest(p=p), self.assertRaises(ValueError):
                a.guard_path(p)

if __name__ == "__main__":
    unittest.main()
