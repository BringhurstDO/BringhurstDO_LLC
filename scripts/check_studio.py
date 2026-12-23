import json, sys, tempfile, zipfile, copy, warnings
from pathlib import Path
from studio_import import ingest, read_zip, validate

source = Path(sys.argv[1])
raw = source.read_bytes()
files = read_zip(raw)
manifest = validate(files)
assert (len(manifest["drafts"]),len(manifest["assets"])) == (6,9)


def reject(fn):
    try:
        fn()
    except (ValueError, zipfile.BadZipFile):
        return
    raise AssertionError("Unexpected acceptance")


with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    dest, fresh = ingest(source, root)
    assert fresh and ingest(source, root) == (dest,False)
    before = (dest/"index.html").read_bytes()
    for update in [{"brand":"other"}, {"revision":True}, {"version":2}, {"status":"approved"},
                   {"schedule":"tomorrow"}, {"synthetic":False}, {"account":"live"}]:
        m = dict(manifest, **update)
        reject(lambda: validate({**files,"manifest.json":json.dumps(m).encode()}))
    for group,field,value in [("drafts","media",["bad"]),("drafts","approved",True),
                              ("assets","bytes",2),("assets","sha256","a"*64),
                              ("assets","id","copy")]:
        m = copy.deepcopy(manifest)
        m[group][0][field] = value
        reject(lambda: validate({**files,"manifest.json":json.dumps(m).encode()}))
    reject(lambda: read_zip(raw[:-4]))
    reject(lambda: validate({**files,"extra.png":b"x"}))
    other = root/"new.zip"
    for name in ["../bad.png","/bad.png","nested.zip","manifest.json","link.png"]:
        with warnings.catch_warnings(), zipfile.ZipFile(other,"w") as z:
            warnings.simplefilter("ignore")
            z.writestr("manifest.json","{}")
            entry = zipfile.ZipInfo(name)
            if name=="link.png":
                entry.external_attr=0o120777<<16
            z.writestr(entry,"x")
        reject(lambda: read_zip(other.read_bytes()))
    manifest["drafts"][0]["body"]="Updated <script>alert(1)</script>"
    for revision in [1,2]:
        manifest["revision"]=revision
        with zipfile.ZipFile(other,"w") as z:
            for k,v in files.items():
                z.writestr(k,json.dumps(manifest) if k=="manifest.json" else v)
        if revision==1:
            reject(lambda: ingest(other,root))
        else:
            new,created=ingest(other,root)
            html=(new/"index.html").read_text(encoding="utf8")
            assert created and "drafts / demo" in html and "<script>alert" not in html
    assert (dest/"index.html").read_bytes()==before
    assert {p.name for p in dest.iterdir()}==set(files)|{"index.html","digest"}
    print("Studio v1 fixture, rejection cases, replay, conflict, revision diff and isolation passed")
