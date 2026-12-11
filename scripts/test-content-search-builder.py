"""Exercise the real offline search builder on generated, non-corpus input.
Requires Python 3.10+. No network or repository output.
"""
import gzip
import importlib.util
import json
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("hadith_build_search", here / "build-search.py")
assert spec is not None and spec.loader is not None
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")

def run():
    with tempfile.TemporaryDirectory(prefix="hadith-search-fixture-") as directory:
        root = Path(directory)
        store = root / "darimi"
        store.mkdir()
        (root / "search-data").mkdir()
        build.PUBLIC = root
        def offline(*args, **kwargs):
            raise AssertionError("Fixture cannot use the network")
        build.urlopen = offline
        write(store / "index.json", {"books": [{"book": 2}, {"book": 1}]})
        accented = "\u0628\u0650\u0633\u0652\u0645\u0650"
        write(store / "book-2.json", {"hadith":[{"n":"2a","tokens":[{"text":accented}]},
                                               {"n":1,"tokens":[{"text":"first duplicate"}]}]})
        write(store / "book-1.json", {"hadith":[{"n":1,"tokens":[{"text":"second duplicate"}]}]})
        build.build("darimi")
        out = root / "search-data" / "darimi.json.gz"
        first = out.read_bytes()
        build.build("darimi")
        assert out.read_bytes() == first, "Output varies for the same inputs"
        rows = json.loads(gzip.decompress(first))
        assert rows[0] == ["2a", accented, "", ""], "Arabic or canonical suffix changed"
        # Existing legacy contract; this is a known limitation, NOT a readiness claim.
        assert [r for r in rows if r[0]=="1"] == [["1","first duplicate","",""]], "Legacy duplicate behavior changed; review index migration"
        write(store / "book-2.json", {"hadith":[{"n":"2a", "tokens":[{}]}]})
        try:
            build.build("darimi")
        except KeyError:
            pass
        else:
            raise AssertionError("Malformed token did not fail")
        assert out.read_bytes() == first, "Failed rebuild replaced an existing index"
    print("PASS: real offline search builder, reproducible Arabic bytes and malformed input rejection. LIMIT: duplicate display numbers still collapse under legacy contract.")

if __name__ == "__main__":
    run()
