"""Tiny offline fixtures for the existing search and augmentation builders."""
import gzip
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

def load(name):
    p=Path(__file__).with_name(name+".py")
    spec=importlib.util.spec_from_file_location(name,p)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

with tempfile.TemporaryDirectory() as stage:
    root=Path(stage)
    def put(rel,obj):
        p=root/rel
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(json.dumps(obj),encoding="utf-8")
    put("darimi/index.json",{"books":[{"book":1}]})
    put("darimi/book-1.json",{"hadith":[{"n":1,"tokens":[{"text":"علم"},{"text":"اختبار"}]}]})
    (root/"search-data").mkdir()
    builder=load("build-search")
    builder.PUBLIC=root
    with patch.object(builder,"urlopen",side_effect=AssertionError("Fixture unexpectedly called a remote source")):
        builder.build("darimi")
    idx=root/"search-data/darimi.json.gz"
    pristine=idx.read_bytes()
    items=json.loads(gzip.decompress(pristine))
    assert items==[["1","علم اختبار","",""]]
    put("translation/darimi-en/0.json",{"1":"Synthetic test translation."})
    with patch.object(sys,"argv",["add-hadithto-search",str(root)]):
        addon=load("add-hadithto-search")
    addon.build("darimi")
    after=idx.read_bytes()
    assert json.loads(gzip.decompress(after))==[["1","علم اختبار","Synthetic test translation.",""]]
    put("translation/darimi-en/0.json",{"1":"Replacement must not overwrite existing translation."})
    addon.build("darimi")
    assert idx.read_bytes()==after
print("Search build, translation augmentation and no-overwrite contracts passed offline.")
