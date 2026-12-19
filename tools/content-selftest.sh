#!/usr/bin/env bash
# Self-test for tools/content.py against a local folder (no AWS). Needs macOS `sips` and one photo:
#   tools/content-selftest.sh /path/to/any-photo.jpg
set -u
PHOTO="${1:?usage: content-selftest.sh PHOTO.jpg}"
export HERE; HERE="$(cd "$(dirname "$0")/.." && pwd)"; C="$HERE/tools/content.py"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
export ARTZI_LOCAL_DIR="$W/store"; FAILED=0
ok()   { printf 'PASS  %s\n' "$1"; }
bad()  { FAILED=$((FAILED+1)); printf 'FAIL  %s\n' "$1"; }
t()    { local n="$1"; shift; if "$@" >"$W/out" 2>&1; then ok "$n"; else bad "$n"; sed 's/^/        /' "$W/out"; fi; }
f()    { local n="$1"; shift; if "$@" >"$W/out" 2>&1; then bad "$n (expected failure)"; else ok "$n"; fi; }
js()   { python3 -I -c 'import json,sys; d=json.load(open(sys.argv[1])); print(eval(sys.argv[2]))' "$ARTZI_LOCAL_DIR/site.json" "$1"; }

t "seed the repo content" python3 -I "$C" seed "$HERE/content"
[ "$(js 'len(d["works"])')" = 6 ] && ok "six works after seeding" || bad "six works after seeding"
cp "$PHOTO" "$W/p.jpg"
t "add a work" python3 -I "$C" add --image "$W/p.jpg" --title "Blue Hour's Edge" --size "24 by 24 inches" --price '$400'
[ "$(js 'd["works"][-1]["id"]')" = blue-hours-edge ] && ok "id comes from the title" || bad "id comes from the title"
[ -s "$ARTZI_LOCAL_DIR/img/blue-hours-edge.jpg" ] && ok "image stored" || bad "image stored"
if LC_ALL=C grep -q "Exif" "$ARTZI_LOCAL_DIR/img/blue-hours-edge.jpg" "$ARTZI_LOCAL_DIR/img/fecundity.jpg" 2>/dev/null; then bad "no EXIF in stored images"; else ok "no EXIF in stored images"; fi
f "same title again is refused" python3 -I "$C" add --image "$W/p.jpg" --title "Blue Hour's Edge"
t "mark sold" python3 -I "$C" edit blue-hours-edge --sold
[ "$(js 'd["works"][-1]["sold"]')" = True ] && ok "sold flag set" || bad "sold flag set"
t "unsold + new price" python3 -I "$C" edit blue-hours-edge --unsold --price '$450'
[ "$(js 'd["works"][-1]["price"]+str(d["works"][-1]["sold"])')" = '$450False' ] && ok "price changed, flag cleared" || bad "price changed, flag cleared"
t "move to first" python3 -I "$C" move blue-hours-edge 1
[ "$(js 'd["works"][0]["id"]')" = blue-hours-edge ] && ok "moved" || bad "moved"
t "replace image bumps the cache key" python3 -I "$C" replace-image blue-hours-edge --image "$W/p.jpg"
[ "$(js 'd["works"][0]["v"]')" -gt 1000000000 ] && ok "replace sets a fresh cache key" || bad "replace sets a fresh cache key"
t "set a site field" python3 -I "$C" set site.instagram "@artbyzi"
[ "$(js 'd["site"]["instagram"]')" = "@artbyzi" ] && ok "instagram set" || bad "instagram set"
f "set outside the allowed sections is refused" python3 -I "$C" set works.x y
f "edit of an unknown id is refused" python3 -I "$C" edit nope --price 1
t "remove" python3 -I "$C" remove blue-hours-edge
[ "$(js 'len(d["works"])')" = 6 ] && ok "back to six" || bad "back to six"
echo '{"works":[{"id":"Bad Id"}]}' >"$W/bad.json"; mkdir -p "$W/bad/img"; cp "$W/bad.json" "$W/bad/site.json"
f "an invalid site.json is refused on seed" python3 -I "$C" seed "$W/bad"
f "a non-image is refused" python3 -I "$C" add --image "$HERE/README.md" --title "Nope"
[ "$(js 'len(d["works"])')" = 6 ] && ok "failed commands changed nothing" || bad "failed commands changed nothing"
# statement, featured works and search fields
printf 'First paragraph with a {k1|word}.\nsecond line same paragraph.\n\nSecond paragraph.\n' >"$W/st.txt"
t "statement set from a file" python3 -I "$C" statement set --file "$W/st.txt" --closing "Back to the studio."
[ "$(js 'len(d["statement"]["paragraphs"])')" = 2 ] && ok "two paragraphs" || bad "two paragraphs"
[ "$(js 'd["statement"]["paragraphs"][0]')" = "First paragraph with a {k1|word}. second line same paragraph." ] && ok "lines joined within a paragraph" || bad "lines joined within a paragraph"
f "statement set with nothing to change is refused" python3 -I "$C" statement set
t "featured set" python3 -I "$C" featured set fecundity sarasavanam
[ "$(js '",".join(d["featured"])')" = "fecundity,sarasavanam" ] && ok "featured order kept" || bad "featured order kept"
f "featured with an unknown id is refused" python3 -I "$C" featured set nope
t "featured add at position" python3 -I "$C" featured add getting-jiggy --position 1
[ "$(js 'd["featured"][0]')" = "getting-jiggy" ] && ok "added first" || bad "added first"
t "removing a work also unfeatures it" python3 -I "$C" remove getting-jiggy
[ "$(js '",".join(d["featured"])')" = "fecundity,sarasavanam" ] && ok "unfeatured on remove" || bad "unfeatured on remove"
t "featured all" python3 -I "$C" featured all
[ "$(js 'len(d["featured"])')" = 0 ] && ok "all works used" || bad "all works used"
t "seo description" python3 -I "$C" set seo.description "Paintings by Zi."
t "seo keywords" python3 -I "$C" seo keywords "acrylic, collage ,Zi"
[ "$(js '",".join(d["seo"]["keywords"])')" = "acrylic,collage,Zi" ] && ok "keywords split" || bad "keywords split"
f "a non-https site address is refused" python3 -I "$C" set seo.siteUrl "http://x.example"
f "a long description is refused" python3 -I "$C" set seo.description "$(python3 -c 'print("x"*400)')"
# metadata: location data, comments and trailing bytes are removed; phone rotation is applied
python3 -I - "$PHOTO" "$W" <<'PY' && ok "metadata and trailers stripped, rotation applied" || bad "metadata and trailers stripped, rotation applied"
import os, struct, sys
sys.path.insert(0, os.path.join(os.environ["HERE"], "tools")); import content as c
src, w = open(sys.argv[1], "rb").read(), sys.argv[2]
ex = b"Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0"
t = b"GPS 30.1 -90"
j = src[:2] + b"\xff\xe1" + struct.pack(">H", len(ex) + 2) + ex + b"\xff\xfe" + struct.pack(">H", len(t) + 2) + t + src[2:] + b"TRAILER-GPS"
p = os.path.join(w, "rot.jpg"); open(p, "wb").write(j)
w0, h0 = c.sips_dims(sys.argv[1]); data, nw, nh = c.prepare_image(p)
assert (nw, nh) == (h0, w0), (nw, nh)
assert not any(x in data for x in (b"GPS", b"TRAILER", b"Exif")), "metadata left"
PY
[ "$FAILED" = 0 ] && echo "SELFTEST PASS" || { echo "SELFTEST FAIL ($FAILED)"; exit 1; }
