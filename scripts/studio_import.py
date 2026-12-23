"""Local, draft-only Studio exchange. No application credentials or DB access."""
import hashlib, io, json, os, re, shutil, stat, struct, subprocess, sys, tempfile, zipfile, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / ".studio-review"
MB = 1024**2


def check(ok, reason="Invalid Studio v1 package"):
    if not ok:
        raise ValueError(reason)


def fields(obj, keys):
    check(type(obj) is dict and set(obj) == set(keys.split()), "Unexpected or missing fields")


def unique(pairs):
    check(len(dict(pairs)) == len(pairs), "Duplicate JSON key")
    return dict(pairs)


def slug(s):
    check(type(s) is str and re.fullmatch("[a-z][a-z0-9_-]{0,63}", s))


def text(s, limit):
    check(type(s) is str and s.strip() and len(s) <= limit and "\0" not in s)
    s.encode()


def read_zip(raw):
    check(len(raw) <= 64*MB and raw[-22:-18] == b"PK\x05\x06")
    disk, start, n, total, size, offset, comment = struct.unpack_from("<4H2IH", raw, len(raw)-18)
    check(disk == start == comment == 0 and n == total and 1 <= n <= 33)
    check(offset + size == len(raw)-22 and size <= 65536)
    files = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        entries = sorted(archive.infolist(), key=lambda f: f.header_offset)
        check(len(entries) == n and sum(f.file_size for f in entries) <= 96*MB)
        cursor = 0
        for f in entries:
            name = f.orig_filename
            check(re.fullmatch(r"manifest\.json|[a-z0-9_-]{1,80}\.(png|mp4)", name) and name not in files)
            check(stat.S_IFMT(f.external_attr >> 16) in (0, stat.S_IFREG))
            check(f.flag_bits & ~0x808 == 0 and f.compress_type in (0, 8))
            check(0 < f.file_size <= (131072 if name == "manifest.json" else 32*MB))
            check(cursor == f.header_offset)
            with archive.open(f):
                pass  # also checks local name and overlap
            flags, method = struct.unpack_from("<HH", raw, cursor+6)
            check((flags, method) == (f.flag_bits, f.compress_type))
            length, extra = struct.unpack_from("<HH", raw, cursor+26)
            begin = cursor+30+length+extra
            end = begin+f.compress_size
            check(end <= offset)
            payload = raw[begin:end]
            if method:
                inflater = zlib.decompressobj(-15)
                payload = inflater.decompress(payload, f.file_size+1)
                check(inflater.eof and not inflater.unused_data)
            check(len(payload) == f.file_size and zlib.crc32(payload) == f.CRC)
            if flags & 8:
                check(struct.unpack_from("<4I", raw, end) == (0x08074b50, f.CRC, f.compress_size, f.file_size))
                cursor = end+16
            else:
                check(struct.unpack_from("<3I", raw, cursor+14) == (f.CRC, f.compress_size, f.file_size))
                cursor = end
            files[name] = payload
        check(cursor == offset)
    return files


def validate(files):
    m = json.loads(files["manifest.json"].decode(), object_pairs_hook=unique)
    fields(m, "version brand packageId revision status synthetic assets drafts")
    check(type(m["version"]) is int and m["version"] == 1 and m["brand"] == "themela-health")
    check(m["status"] == "draft" and m["synthetic"] is True)
    check(type(m["revision"]) is int and 0 < m["revision"] < 2**31)
    slug(m["packageId"])
    for key in ("assets", "drafts"):
        check(type(m[key]) is list and len(m[key]) <= 32)
    check(m["drafts"])
    assets, names, ids, used = {}, {"manifest.json"}, set(), set()
    for a in m["assets"]:
        fields(a, "id file mime width height bytes sha256 alt")
        slug(a["id"])
        text(a["alt"], 1000)
        name = a["file"]
        check(name in files and name not in names and a["id"] not in assets)
        names.add(name)
        data = files[name]
        check(type(a["bytes"]) is int and len(data) == a["bytes"])
        check(hashlib.sha256(data).hexdigest() == a["sha256"])
        check(all(type(a[k]) is int and 0 < a[k] <= 4096 for k in ("width","height")))
        if name.endswith(".png"):
            check(a["mime"] == "image/png" and data.startswith(b"\x89PNG\r\n\x1a\n") and data.endswith(b"IEND\xaeB`\x82"))
            check(struct.unpack_from(">II", data, 16) == (a["width"], a["height"]))
        else:
            check(a["mime"] == "video/mp4" and data[4:8] == b"ftyp")
        assets[a["id"]] = a
    check(names == set(files))
    for d in m["drafts"]:
        fields(d, "id body media")
        slug(d["id"])
        text(d["body"], 5000)
        check(d["id"] not in ids)
        ids.add(d["id"])
        media = d["media"]
        check(type(media) is list and all(type(k) is str and k in assets for k in media))
        check(len(set(media)) == len(media))
        used.update(media)
    check(used == set(assets))
    return m


def decode(path, a):
    # Force demuxer and restrict input to the local pipe. Decode all frames.
    fmt = "png_pipe" if a["mime"] == "image/png" else "mov"
    proc = subprocess.run([os.getenv("STUDIO_FFMPEG", "ffmpeg"), "-nostdin", "-xerror",
        "-max_alloc", "67108864", "-protocol_whitelist", "pipe", "-f", fmt,
        "-i", "pipe:0", "-map", "0:v:0", "-f", "null", "-"],
        input=path.read_bytes(), stderr=subprocess.PIPE, timeout=30)
    match = re.search(rb"Video: [^\r\n]*?, (\d+)x(\d+)\b", proc.stderr)
    check(proc.returncode == 0 and match and tuple(map(int, match.groups())) ==
          (a["width"], a["height"]), "Media decode or dimensions failed")


def ingest(path, root=ROOT):
    with path.open("rb") as stream:
        raw = stream.read(64*MB+1)
    files = read_zip(raw)
    m = validate(files)
    digest = hashlib.sha256(raw).hexdigest()
    base = root / m["brand"] / ("pkg-"+m["packageId"])
    dest = base / str(m["revision"])
    if dest.exists():
        check((dest/"digest").read_text() == digest, "Revision conflict")
        return dest, False
    base.mkdir(parents=True, exist_ok=True)
    previous = max((int(p.name) for p in base.iterdir() if p.name.isdecimal()), default=0)
    check(m["revision"] > previous, "Use a newer revision")
    changes = []
    if previous:
        old = json.loads((base/str(previous)/"manifest.json").read_bytes())
        for key in ("assets","drafts"):
            left, right = ({i["id"]:i for i in doc[key]} for doc in (old,m))
            for k in sorted(left.keys() | right.keys()):
                if left.get(k) != right.get(k):
                    changes.append(key+" / "+k+" — "+("added" if k not in left else "removed" if k not in right else "changed"))
    tmp = Path(tempfile.mkdtemp(dir=base))
    try:
        for name, data in files.items():
            (tmp/name).write_bytes(data)
        for a in m["assets"]:
            decode(tmp/a["file"], a)
        (tmp/"digest").write_text(digest)
        template = Path(__file__).with_name("studio-review.html").read_text(encoding="utf8")
        payload = json.dumps([m,digest,previous,changes]).replace("<", r"\u003c")
        (tmp/"index.html").write_text(template.replace("/*DATA*/", payload), encoding="utf8")
        tmp.rename(dest)
    finally:
        if tmp.exists():
            shutil.rmtree(tmp)
    return dest, True


if __name__ == "__main__":
    directory, created = ingest(Path(sys.argv[1]))
    print("Imported" if created else "Already imported", directory/"index.html")

