S="$(cd "${WORK:?set WORK to a scratch folder holding the bake output}" && pwd)"; A="$(cd "$(dirname "$0")/../../real/assets/room" && pwd)"
python "$S/pack.py" "$S" $1 "$A" && python "$S/glb.py" "$S" "$S/$1/room.glb" "$A" && mkdir -p "$S/tex" && cp "$S"/texcache/* "$S/tex/" && (cd "$S/gt" && node opt.mjs "$S/raw.glb" "$A/room.glb" | grep -v quantize)
