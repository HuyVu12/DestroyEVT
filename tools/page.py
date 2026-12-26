"""Copy the game into a folder that can be published as one self-contained page: `python tools/page.py <node_modules> <empty folder>`.
<node_modules> holds three@0.180.0 and @dimforge/rapier3d-compat@0.21.0."""
import base64, json, os, re, shutil, sys
root, modules, out = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), sys.argv[1], sys.argv[2]
three = os.path.join(modules, "three")
shutil.copytree(os.path.join(root, "real"), out, dirs_exist_ok=True, ignore=shutil.ignore_patterns("test.mjs"))
def edit(name, *changes):
    path = os.path.join(out, name)
    text = open(path, encoding="utf-8").read()
    for old, new in changes:
        assert text.count(old) == 1, (name, old)
        text = text.replace(old, new)
    open(path, "w", encoding="utf-8").write(text)
# hosts of single pages serve no .glb, .hdr and .bin files: carry their bytes in JSON and hand them out again where the game fetches them
for folder, _, files in os.walk(out):
    for name in files:
        if name.endswith((".glb", ".hdr", ".bin")):
            path = os.path.join(folder, name)
            json.dump({"base64": base64.b64encode(open(path, "rb").read()).decode()}, open(path + ".json", "w"))
            os.remove(path)
sounds = os.path.join(out, "assets/sfx") # one file instead of many small ones
json.dump({n: base64.b64encode(open(os.path.join(sounds, n), "rb").read()).decode() for n in sorted(os.listdir(sounds)) if n.endswith(".wav")}, open(os.path.join(out, "assets/sfx.json"), "w"))
shutil.rmtree(sounds)
FETCH = """<script>
{
  const plain = window.fetch;
  const bytes = (coded) => { const text = atob(coded), out = new Uint8Array(text.length); for (let i = 0; i < out.length; i++) out[i] = text.charCodeAt(i); return new Response(out); };
  let sounds;
  window.fetch = async (what, how) => {
    const url = what.url || String(what);
    if (/[.]wav$/.test(url)) return bytes((await (sounds ??= plain('assets/sfx.json').then((r) => r.json())))[url.split('/').pop()]);
    if (!/[.](glb|hdr|bin)$/.test(url)) return plain(what, how);
    const answer = await plain(url + '.json');
    return answer.ok ? bytes((await answer.json()).base64) : answer;
  };
}
</script>
"""
edit("index.html",
     ('<a class="side" href="../voxel/">Bản khối vuông</a>', ""),
     ('<script type="importmap">', FETCH + '<script type="importmap">'),
     ("</title>", '</title>\n<meta name="claude:search" content="Game 3D góc nhìn thứ nhất: phá căn phòng, thành phố, ngôi nhà, xe hơi, tên lửa bằng mười hai vũ khí và tám phép thuật. Physics destruction sandbox in the browser.">'))
# a worker may not load scripts from other sites
shutil.copy(os.path.join(three, "src/extras/lib/earcut.js"), os.path.join(out, "earcut.js"))
edit("shatter.worker.js", ("https://cdn.jsdelivr.net/npm/three@0.180.0/src/extras/lib/earcut.js", "./earcut.js"))

# the libraries come along, only the modules that are used
jsm, lib = os.path.join(three, "examples/jsm"), os.path.join(out, "lib")
def bring(source, name):
    os.makedirs(os.path.dirname(os.path.join(lib, name)), exist_ok=True)
    shutil.copy(source, os.path.join(lib, name))
for name in ("three.module.js", "three.core.js"):
    bring(os.path.join(three, "build", name), name)
bring(os.path.join(modules, "@dimforge/rapier3d-compat/dist/rapier.mjs"), "rapier.js")
wanted, done = set(), set()
for name in os.listdir(out):
    if name.endswith(".js"):
        wanted |= set(re.findall(r"three/addons/([\w./]+)", open(os.path.join(out, name), encoding="utf-8").read()))
while wanted - done:
    name = (wanted - done).pop()
    done.add(name)
    bring(os.path.join(jsm, name), "jsm/" + name)
    wanted |= {os.path.normpath(os.path.join(os.path.dirname(name), r)) for r in re.findall(r"from\s+'(\.[^']+)'", open(os.path.join(jsm, name), encoding="utf-8").read())}
edit("index.html",
     ("https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js", "./lib/three.module.js"),
     ("https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/", "./lib/jsm/"),
     ("https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/dist/rapier.mjs", "./lib/rapier.js"))
