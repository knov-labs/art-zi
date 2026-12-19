#!/usr/bin/env python3
"""Update Art by Zi content (site.json and the painting images) without touching the site.

  content.py list
  content.py add --image FILE --title T [--size S] [--medium M] [--price P] [--id ID]
                 [--word W --phrase P] [--alt A] [--sold]
  content.py edit ID [--title T] [--size S] [--medium M] [--price P] [--sold|--unsold]
                     [--word W] [--phrase P] [--alt A]
  content.py replace-image ID --image FILE
  content.py move ID POSITION            (1 = first)
  content.py remove ID                   (the image stays in storage; old versions of site.json are kept for 90 days)
  content.py set PATH VALUE              (a line of text: site.instagram, statement.heading, seo.description ...)
  content.py statement show
  content.py statement set [--file TEXT] [--heading H] [--closing C] [--signature S]
                                         (TEXT: paragraphs separated by a blank line; wrap a word as {k1|word},
                                          {k2|word} or {k3|word} to give it the coloured highlight)
  content.py featured show
  content.py featured set ID [ID ...]    (the works shown in the top banner and behind the statement, in order)
  content.py featured add ID [--position N]  |  featured remove ID  |  featured all   (all = use every work)
  content.py seo show                    (search and sharing text: change it with set seo.title, seo.description,
                                          seo.shareTitle, seo.shareImage (a work id), seo.siteUrl, seo.artistName)
  content.py seo keywords "a, b, c"
  content.py seed DIR                    upload a content folder (site.json and img/) as it is

Where it writes: the S3 bucket in ARTZI_BUCKET (profile ARTZI_PROFILE, default art-zi), or
a local folder when ARTZI_LOCAL_DIR is set. Images go up first and site.json last, so the
site never points at an image that is not there yet. Location and camera data are stripped
from every image. Only the standard library and the macOS `sips` tool are used.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time

MAX_EDGE = 2400
PRESETS = [[.22, .3, 1.0, .74, .72, 1.55], [.4, .08, 1.0, .62, .92, 1.3], [.6, .9, 1.05, .4, .1, 1.4],
           [.72, .25, 1.55, .3, .75, 1.0], [.25, .75, 1.4, .75, .25, 1.0], [.5, .1, 1.0, .42, .9, 1.5]]
ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def die(msg):
    print("content: " + msg, file=sys.stderr)
    sys.exit(1)


# ---------- storage ----------
class LocalStore:
    def __init__(self, root):
        self.root = os.path.abspath(root)

    def _p(self, key):
        return os.path.join(self.root, key)

    def get(self, key):
        try:
            return open(self._p(key), "rb").read()
        except FileNotFoundError:
            return None

    def put(self, key, data, ctype, cache):
        path = self._p(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)

    def exists(self, key):
        return os.path.exists(self._p(key))


class S3Store:
    def __init__(self, bucket, profile):
        self.bucket, self.profile = bucket, profile

    def _aws(self, *args, data=None):
        cmd = ["aws", "--profile", self.profile, "--no-cli-pager"] + list(args)
        return subprocess.run(cmd, input=data, capture_output=True)

    def get(self, key):
        r = self._aws("s3", "cp", "s3://%s/%s" % (self.bucket, key), "-")
        if r.returncode == 0:
            return r.stdout
        if b"404" in r.stderr or b"Not Found" in r.stderr or b"NoSuchKey" in r.stderr:
            return None
        die("could not read %s: %s" % (key, r.stderr.decode(errors="replace").strip()))

    def put(self, key, data, ctype, cache):
        r = self._aws("s3", "cp", "-", "s3://%s/%s" % (self.bucket, key), "--content-type", ctype,
                      "--cache-control", cache, data=data)
        if r.returncode != 0:
            die("could not write %s: %s" % (key, r.stderr.decode(errors="replace").strip()))

    def exists(self, key):
        r = self._aws("s3api", "head-object", "--bucket", self.bucket, "--key", key)
        return r.returncode == 0


def store():
    if os.environ.get("ARTZI_LOCAL_DIR"):
        return LocalStore(os.environ["ARTZI_LOCAL_DIR"])
    bucket = os.environ.get("ARTZI_BUCKET")
    if not bucket:
        die("set ARTZI_BUCKET (or ARTZI_LOCAL_DIR for a local folder)")
    return S3Store(bucket, os.environ.get("ARTZI_PROFILE", "art-zi"))


# ---------- images ----------
def strip_jpeg(data):
    """Rebuild a JPEG from an allow-list: keep the image segments, the JFIF header, the Adobe colour
    flag and any ICC colour profile; drop everything else (EXIF/GPS, XMP, maker notes, comments,
    thumbnails) and anything after the end-of-image marker. None if the data is not a valid JPEG."""
    if data[:2] != b"\xff\xd8":
        return None
    out, i, n_data = bytearray(b"\xff\xd8"), 2, len(data)
    while i + 2 <= n_data:
        if data[i] != 0xFF:
            return None
        m = data[i + 1]
        if m == 0xFF:  # fill byte
            i += 1; continue
        if m == 0xD9:  # end of image: nothing after it is kept
            return bytes(out + b"\xff\xd9")
        if m == 0x01 or 0xD0 <= m <= 0xD8:
            out += data[i:i + 2]; i += 2; continue
        if i + 4 > n_data:
            return None
        n = int.from_bytes(data[i + 2:i + 4], "big")
        if n < 2 or i + 2 + n > n_data:
            return None
        seg = data[i:i + 2 + n]
        keep = not (0xE0 <= m <= 0xEF or m == 0xFE)  # image segments are kept
        if m == 0xE0 and seg[4:9] == b"JFIF\x00":
            keep = True
        elif m == 0xEE and seg[4:9] == b"Adobe":
            keep = True
        elif m == 0xE2 and seg[4:16] == b"ICC_PROFILE\x00":
            keep = True
        if keep:
            out += seg
        i += 2 + n
        if m == 0xDA:  # scan data runs to the next real marker (FF00 and RSTn are data)
            j = i
            while j + 1 < n_data:
                if data[j] == 0xFF and data[j + 1] != 0x00 and not (0xD0 <= data[j + 1] <= 0xD7) \
                        and data[j + 1] != 0xFF:
                    break
                j += 1
            else:
                return None
            out += data[i:j]
            i = j
    return None


def exif_orientation(data):
    """The EXIF Orientation value (1-8) of a JPEG, or 1 when there is none."""
    i = 2
    while data[:2] == b"\xff\xd8" and i + 4 <= len(data) and data[i] == 0xFF:
        m = data[i + 1]
        if m == 0xDA or m == 0xD9:
            break
        n = int.from_bytes(data[i + 2:i + 4], "big")
        if m == 0xE1 and data[i + 4:i + 10] == b"Exif\x00\x00":
            t = data[i + 10:i + 2 + n]
            if t[:2] not in (b"II", b"MM"):
                return 1
            e = "little" if t[:2] == b"II" else "big"
            off = int.from_bytes(t[4:8], e)
            if off + 2 > len(t):
                return 1
            for k in range(int.from_bytes(t[off:off + 2], e)):
                ent = t[off + 2 + 12 * k: off + 14 + 12 * k]
                if len(ent) == 12 and int.from_bytes(ent[:2], e) == 0x0112:
                    v = int.from_bytes(ent[8:10], e)
                    return v if 1 <= v <= 8 else 1
            return 1
        if n < 2:
            break
        i += 2 + n
    return 1


SIPS_ORIENT = {2: ["-f", "horizontal"], 3: ["-r", "180"], 4: ["-f", "vertical"],
               5: ["-f", "horizontal", "-r", "270"], 6: ["-r", "90"], 7: ["-f", "horizontal", "-r", "90"],
               8: ["-r", "270"]}


def sips_dims(path):
    r = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", path], capture_output=True, text=True)
    w = re.search(r"pixelWidth:\s*(\d+)", r.stdout); h = re.search(r"pixelHeight:\s*(\d+)", r.stdout)
    if r.returncode != 0 or not w or not h:
        die("could not read the image (%s). Use a JPEG, PNG or HEIC photo." % os.path.basename(path))
    return int(w.group(1)), int(h.group(1))


def prepare_image(path):
    """Return (clean jpeg bytes, width, height): converted to JPEG, scaled down if huge, metadata removed."""
    if not os.path.isfile(path):
        die("no such file: " + path)
    with tempfile.TemporaryDirectory() as td:
        src = os.path.join(td, "in")
        shutil.copyfile(path, src)
        w, h = sips_dims(src)
        raw = open(src, "rb").read()
        orient = exif_orientation(raw) if raw[:2] == b"\xff\xd8" else 1
        if raw[:2] != b"\xff\xd8" or max(w, h) > MAX_EDGE or orient != 1:
            out = os.path.join(td, "out.jpg")
            args = ["sips", "-s", "format", "jpeg", "-s", "formatOptions", "90"]
            if max(w, h) > MAX_EDGE:
                args += ["-Z", str(MAX_EDGE)]
            args += SIPS_ORIENT.get(orient, [])
            r = subprocess.run(args + [src, "--out", out], capture_output=True)
            if r.returncode != 0:
                die("could not convert the image")
            src = out
            w, h = sips_dims(src)
        clean = strip_jpeg(open(src, "rb").read())
        if clean is None:
            die("the image is not a valid JPEG after conversion")
        return clean, w, h


# ---------- content ----------
def load(st):
    raw = st.get("site.json")
    if raw is None:
        die("site.json is not there yet; run `seed` first")
    return json.loads(raw)


def validate(d):
    errs = []
    if not isinstance(d.get("works"), list):
        return ["works must be a list"]
    seen = set()
    for i, a in enumerate(d["works"]):
        t = "works[%d]" % i
        if not isinstance(a, dict):
            errs.append(t + " must be an object"); continue
        if not isinstance(a.get("id"), str) or not ID_RE.match(a["id"]):
            errs.append(t + ": id must be lowercase letters, digits and hyphens"); continue
        if a["id"] in seen:
            errs.append(t + ": duplicate id " + a["id"])
        seen.add(a["id"])
        if not str(a.get("title", "")).strip():
            errs.append(t + ": title is empty")
        for k in ("w", "h"):
            if not isinstance(a.get(k), int) or isinstance(a[k], bool) or a[k] < 1:
                errs.append("%s: %s must be a whole number" % (t, k))
        b = a.get("bgp")
        if not (isinstance(b, list) and len(b) == 6 and all(isinstance(x, (int, float)) for x in b)):
            errs.append(t + ": bgp must be six numbers")
        if not re.match(r"^#[0-9a-fA-F]{6}$", str(a.get("tint", ""))):
            errs.append(t + ": tint must look like #e8d9b5")
        for k in ("title", "size", "medium", "price", "word", "phrase", "alt", "v"):
            if not isinstance(a.get(k, ""), str):
                errs.append("%s: %s must be text" % (t, k))
        if not isinstance(a.get("sold", False), bool):
            errs.append(t + ": sold must be true or false")
    for k in ("site", "contact", "statement", "seo"):
        if not isinstance(d.get(k, {}), dict):
            errs.append(k + " must be an object")
    ids = {a.get("id") for a in d["works"] if isinstance(a, dict)}
    ft = d.get("featured", [])
    if not (isinstance(ft, list) and all(isinstance(x, str) for x in ft)):
        errs.append("featured must be a list of work ids")
    else:
        for x in ft:
            if x not in ids:
                errs.append("featured: no work with id '%s'" % x)
        if len(set(ft)) != len(ft):
            errs.append("featured lists a work twice")
    sq = d.get("seo", {})
    if isinstance(sq, dict):
        for k in ("title", "description", "shareTitle", "siteUrl", "artistName", "shareImage"):
            if not isinstance(sq.get(k, ""), str):
                errs.append("seo.%s must be text" % k)
        if sq.get("shareImage") and sq["shareImage"] not in ids:
            errs.append("seo.shareImage: no work with id '%s'" % sq["shareImage"])
        if sq.get("siteUrl") and not re.match(r"^https://[A-Za-z0-9.-]+(/.*)?$", sq["siteUrl"]):
            errs.append("seo.siteUrl must start with https://")
        kw = sq.get("keywords", [])
        if not (isinstance(kw, list) and all(isinstance(x, str) for x in kw)):
            errs.append("seo.keywords must be a list of text")
        if len(sq.get("description", "")) > 320:
            errs.append("seo.description is longer than 320 characters; search engines cut it off")
    st = d.get("statement", {})
    if isinstance(st, dict):
        ps = st.get("paragraphs", [])
        if not (isinstance(ps, list) and all(isinstance(x, str) for x in ps)):
            errs.append("statement.paragraphs must be a list of text")
        for k in ("heading", "closing", "signature"):
            if not isinstance(st.get(k, ""), str):
                errs.append("statement.%s must be text" % k)
    return errs


def save(st, d):
    errs = validate(d)
    if errs:
        die("not saved, site.json would be invalid:\n  " + "\n  ".join(errs))
    st.put("site.json", (json.dumps(d, indent=1, ensure_ascii=False) + "\n").encode(),
           "application/json", "no-cache")


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower().replace("’", "").replace("'", "")).strip("-")
    return s or "untitled"


def find(d, wid):
    for a in d["works"]:
        if a["id"] == wid:
            return a
    die("no work with id '%s' (try: list)" % wid)


def put_image(st, wid, path):
    data, w, h = prepare_image(path)
    st.put("img/%s.jpg" % wid, data, "image/jpeg", "public, max-age=31536000")
    return w, h


def apply_fields(a, args):
    for k in ("title", "size", "medium", "price", "word", "phrase", "alt"):
        v = getattr(args, k, None)
        if v is not None:
            a[k] = v
    if getattr(args, "sold", None) is True:
        a["sold"] = True
    if getattr(args, "unsold", None) is True:
        a["sold"] = False


def cmd_list(st, args):
    d = load(st)
    for i, a in enumerate(d["works"], 1):
        print("%2d  %-26s %-34s %-24s %s%s" % (i, a["id"], a.get("title", ""), a.get("size", ""), a.get("price", ""),
                                               "  SOLD" if a.get("sold") else ""))


def cmd_add(st, args):
    d = load(st)
    wid = args.id or slug(args.title)
    if any(a["id"] == wid for a in d["works"]):
        die("a work with id '%s' already exists; pass --id to choose another" % wid)
    if not ID_RE.match(wid):
        die("id must be lowercase letters, digits and hyphens")
    w, h = put_image(st, wid, args.image)  # image first
    a = {"id": wid, "v": str(int(time.time())), "w": w, "h": h, "title": args.title, "size": "", "medium": "Multi-media acrylic collage",
         "price": "", "sold": False, "word": "", "phrase": "", "tint": "#e8d9b5",
         "bgp": PRESETS[len(d["works"]) % len(PRESETS)], "alt": args.title}
    apply_fields(a, args)
    d["works"].append(a)
    save(st, d)
    print("added %s (%dx%d)" % (wid, w, h))


def cmd_edit(st, args):
    d = load(st)
    a = find(d, args.id)
    apply_fields(a, args)
    save(st, d)
    print("updated " + args.id)


def cmd_replace(st, args):
    d = load(st)
    a = find(d, args.id)
    a["w"], a["h"] = put_image(st, args.id, args.image)
    a["v"] = str(int(time.time()))  # new cache key
    save(st, d)
    print("replaced the image for %s" % args.id)


def cmd_move(st, args):
    d = load(st)
    a = find(d, args.id)
    d["works"].remove(a)
    d["works"].insert(max(0, min(len(d["works"]), args.position - 1)), a)
    save(st, d)
    print("moved %s to position %d" % (args.id, d["works"].index(a) + 1))


def cmd_remove(st, args):
    d = load(st)
    d["works"].remove(find(d, args.id))
    d["featured"] = [x for x in d.get("featured", []) if x != args.id]
    if d.get("seo", {}).get("shareImage") == args.id:
        d["seo"]["shareImage"] = ""
    save(st, d)
    print("removed %s from the site" % args.id)


def cmd_set(st, args):
    d = load(st)
    parts = args.path.split(".")
    if len(parts) != 2 or parts[0] not in ("site", "contact", "statement", "seo"):
        die("PATH must look like site.instagram, contact.intro, statement.closing or seo.description")
    cur = d.setdefault(parts[0], {}).get(parts[1], "")
    if not isinstance(cur, str):
        die("%s is not a single line of text and cannot be set this way" % args.path)
    d[parts[0]][parts[1]] = args.value
    save(st, d)
    print("set " + args.path)


def cmd_statement(st, args):
    d = load(st)
    s = d.setdefault("statement", {})
    if args.action == "show":
        print("# %s\n" % s.get("heading", ""))
        print("\n\n".join(s.get("paragraphs", [])))
        print("\n%s\n\n-- %s" % (s.get("closing", ""), s.get("signature", "")))
        return
    if args.file:
        text = open(args.file, encoding="utf-8").read().strip()
        paras = [re.sub(r"\s*\n\s*", " ", p).strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
        if not paras:
            die("the file has no text")
        s["paragraphs"] = paras
    for k in ("heading", "closing", "signature"):
        if getattr(args, k) is not None:
            s[k] = getattr(args, k)
    if not (args.file or args.heading is not None or args.closing is not None or args.signature is not None):
        die("nothing to change: pass --file, --heading, --closing or --signature")
    save(st, d)
    print("statement updated")


def cmd_featured(st, args):
    d = load(st)
    ids = [a["id"] for a in d["works"]]
    ft = list(d.get("featured") or [])
    for x in (args.ids or []):
        if x not in ids:
            die("no work with id '%s' (try: list)" % x)
    if args.action == "show":
        print(", ".join(ft) if ft else "(every work is used)")
        return
    if args.action == "set":
        if not args.ids:
            die("give at least one work id, or use: featured all")
        ft = list(dict.fromkeys(args.ids))
    elif args.action == "all":
        ft = []
    elif args.action == "add":
        if len(args.ids) != 1:
            die("add takes one id")
        x = args.ids[0]
        if x in ft:
            die("%s is already featured" % x)
        ft.insert(max(0, min(len(ft), (args.position or len(ft) + 1) - 1)), x)
    elif args.action == "remove":
        if len(args.ids) != 1 or args.ids[0] not in ft:
            die("give the id of a featured work")
        ft.remove(args.ids[0])
    d["featured"] = ft
    save(st, d)
    print("featured: " + (", ".join(ft) if ft else "(every work is used)"))


def cmd_seo(st, args):
    d = load(st)
    s = d.setdefault("seo", {})
    if args.action == "show":
        print(json.dumps(s, indent=1, ensure_ascii=False))
        return
    s["keywords"] = [k.strip() for k in args.value.split(",") if k.strip()]
    save(st, d)
    print("keywords: " + ", ".join(s["keywords"]))


def cmd_seed(st, args):
    root = args.dir
    d = json.load(open(os.path.join(root, "site.json")))
    errs = validate(d)
    if errs:
        die("site.json is invalid:\n  " + "\n  ".join(errs))
    for a in d["works"]:
        p = os.path.join(root, "img", a["id"] + ".jpg")
        if not os.path.isfile(p):
            die("missing image " + p)
        clean = strip_jpeg(open(p, "rb").read())
        if clean is None:
            die("not a JPEG: " + p)
        st.put("img/%s.jpg" % a["id"], clean, "image/jpeg", "public, max-age=31536000")
        a.setdefault("v", str(int(time.time())))
    save(st, d)
    print("seeded %d works" % len(d["works"]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def fields(p, add=False):
        p.add_argument("--title", required=add); p.add_argument("--size"); p.add_argument("--medium")
        p.add_argument("--price"); p.add_argument("--word"); p.add_argument("--phrase"); p.add_argument("--alt")
        p.add_argument("--sold", action="store_true", default=None)
        if not add:
            p.add_argument("--unsold", action="store_true", default=None)
    sub.add_parser("list")
    p = sub.add_parser("add"); p.add_argument("--image", required=True); p.add_argument("--id"); fields(p, True)
    p = sub.add_parser("edit"); p.add_argument("id"); fields(p)
    p = sub.add_parser("replace-image"); p.add_argument("id"); p.add_argument("--image", required=True)
    p = sub.add_parser("move"); p.add_argument("id"); p.add_argument("position", type=int)
    p = sub.add_parser("remove"); p.add_argument("id")
    p = sub.add_parser("set"); p.add_argument("path"); p.add_argument("value")
    p = sub.add_parser("seed"); p.add_argument("dir")
    p = sub.add_parser("statement"); p.add_argument("action", choices=["show", "set"])
    p.add_argument("--file"); p.add_argument("--heading"); p.add_argument("--closing"); p.add_argument("--signature")
    p = sub.add_parser("featured"); p.add_argument("action", choices=["show", "set", "add", "remove", "all"])
    p.add_argument("ids", nargs="*"); p.add_argument("--position", type=int)
    p = sub.add_parser("seo"); p.add_argument("action", choices=["show", "keywords"]); p.add_argument("value", nargs="?", default="")
    args = ap.parse_args()
    fn = {"list": cmd_list, "add": cmd_add, "edit": cmd_edit, "replace-image": cmd_replace, "move": cmd_move,
          "remove": cmd_remove, "set": cmd_set, "seed": cmd_seed, "statement": cmd_statement,
          "featured": cmd_featured, "seo": cmd_seo}[args.cmd]
    fn(store(), args)


if __name__ == "__main__":
    main()
