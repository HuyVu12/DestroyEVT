"""Turn Microsoft Rocketbox avatars (MIT) into the game's crowd: `python tools/assets/people.py <rocketbox> <node_modules>`.

<rocketbox> is a checkout of github.com/microsoft/Microsoft-Rocketbox holding the files listed by `--list`.
<node_modules> holds three@0.180.0 and meshoptimizer. Writes real/assets/people/.

For every person: a near and a far mesh in metres facing +z, about 25 bones (fingers and face bones follow hand and head), and the bone
matrices of each frame of walking, running, standing and sitting on a motorbike, so the game poses a whole crowd in the vertex shader.
One picture per person: clothes, head and hair side by side.
"""
import base64, glob, http.server, io, json, os, shutil, struct, sys, threading, urllib.parse

AVATARS = ['Female_Adult_01', 'Male_Adult_01', 'Female_Adult_02', 'Male_Adult_06', 'Female_Adult_08', 'Male_Adult_08', 'Female_Adult_12', 'Male_Adult_09']
MOTION = 'Assets/Animations/all_animations_max_motextr_'
CLIPS = {s: {'walk': f'{MOTION}xy/{s}_walk_neutral.max.fbx', 'run': f'{MOTION}xy/{s}_run_neutral.max.fbx', 'idle': f'{MOTION}static/{s}_idle_neutral_01.max.fbx'} for s in 'mf'}
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PAGE = """<!DOCTYPE html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from '/node_modules/meshoptimizer/meshopt_simplifier.js';
const loader = new FBXLoader(), V = (x, y, z) => new THREE.Vector3(x, y, z);
const KEPT = /^Bip01(_(Pelvis|Spine[12]?|Neck|Head|[LR]_(Clavicle|UpperArm|Forearm|Hand|Thigh|Calf|Foot|Toe0)))?$/;
const WALK = 24, RUN = 16;
const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

window.convert = async ({ avatar, sex, clips }) => {
  const o = await loader.loadAsync(avatar);
  let mesh; o.traverse((m) => { if (m.isSkinnedMesh) mesh = m; });
  o.updateMatrixWorld(true);
  const bones = mesh.skeleton.bones, byName = {};
  o.traverse((n) => { if (n.name && !n.isMesh && !(n.name in byName)) byName[n.name] = n; }); // the root Bip01 need not be in the skin
  for (const b of bones) byName[b.name] = b;
  const kept = bones.filter((b) => KEPT.test(b.name));
  const slot = bones.map((b) => { let a = b; while (a && !kept.includes(a)) a = a.parent; return Math.max(0, kept.indexOf(a)); });
  const rest = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const reset = () => bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); });
  const update = () => o.updateMatrixWorld(true);
  const at = (name) => byName[name].getWorldPosition(V());

  // the clips move only the bones' turns (and the root), so every person keeps their own proportions
  const load = async (url) => {
    const c = (await loader.loadAsync(url)).animations[0];
    c.tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Bip01.position');
    return c;
  };
  const mixer = new THREE.AnimationMixer(o);
  const pose = (clip, t) => { mixer.stopAllAction(); reset(); mixer.clipAction(clip).play(); mixer.setTime(t); update(); };

  // which way is up and ahead in this file: up from the feet to the head, ahead the way the walk goes
  reset(); update();
  const walk = await load(clips.walk), run = await load(clips.run), idle = await load(clips.idle);
  pose(walk, 0); const a = at('Bip01');
  pose(walk, walk.duration - 1e-4); const b = at('Bip01');
  pose(idle, 0);
  const up = at('Bip01_Head').sub(at('Bip01_L_Foot').add(at('Bip01_R_Foot')).multiplyScalar(0.5));
  const axis = ['x', 'y', 'z'].reduce((p, k) => (Math.abs(up[k]) > Math.abs(up[p]) ? k : p), 'x');
  const upv = V(0, 0, 0); upv[axis] = Math.sign(up[axis]);
  const ahead = b.clone().sub(a); ahead.addScaledVector(upv, -ahead.dot(upv)).normalize();
  const side = upv.clone().cross(ahead);
  const turn = new THREE.Matrix4().makeBasis(side, upv, ahead).transpose(); // file -> (x side, y up, z ahead)

  const geo = mesh.geometry, pos = geo.attributes.position, nrm = geo.attributes.normal;
  const skinned = (i) => { const p = V().fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, p); return p.applyMatrix4(mesh.matrixWorld); };
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < pos.count; i++) { const h = skinned(i).applyMatrix4(turn).y; low = Math.min(low, h); high = Math.max(high, h); }
  const scale = 0.01, pelvis = at('Bip01_Pelvis').applyMatrix4(turn);
  // file world -> game metres: feet on the ground, hips over the origin
  const norm = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-pelvis.x, -low, -pelvis.z)).multiply(turn);
  const back = norm.clone().invert();

  // vertices as they are bound, in game metres
  const bind = norm.clone().multiply(mesh.bindMatrix), around = new THREE.Matrix3().getNormalMatrix(bind);
  const N = pos.count, P = new Float32Array(N * 3), Nn = new Float32Array(N * 3), UV = new Float32Array(N * 2), J = new Float32Array(N * 4), W = new Float32Array(N * 4), M = new Float32Array(N);
  const names = [].concat(mesh.material).map((m) => m.name);
  for (const g of geo.groups) {
    const what = /opacity/.test(names[g.materialIndex]) ? 2 : /head/.test(names[g.materialIndex]) ? 1 : 0;
    for (let i = g.start; i < g.start + g.count; i++) M[i] = what;
  }
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, uv = geo.attributes.uv;
  // one picture for all three parts: clothes 512, head 512, hair 256, side by side in 1280 x 512
  const REGION = [[0, 512, 512], [512, 512, 512], [1024, 256, 256]];
  for (let i = 0; i < N; i++) {
    V().fromBufferAttribute(pos, i).applyMatrix4(bind).toArray(P, i * 3);
    V().fromBufferAttribute(nrm, i).applyMatrix3(around).normalize().toArray(Nn, i * 3);
    const [x0, w, h] = REGION[M[i]], wrap = (v) => (v >= 0 && v <= 1 ? v : v - Math.floor(v));
    UV[i * 2] = (x0 + 1 + wrap(uv.getX(i)) * (w - 2)) / 1280; UV[i * 2 + 1] = (1 + (1 - wrap(uv.getY(i))) * (h - 2)) / 512;
    const sum = {};
    for (let k = 0; k < 4; k++) { const v = sw.getComponent(i, k); if (v > 0) sum[slot[si.getComponent(i, k)]] = (sum[slot[si.getComponent(i, k)]] || 0) + v; }
    const best = Object.entries(sum).sort((p, q) => q[1] - p[1]).slice(0, 4), total = best.reduce((s, e) => s + e[1], 0) || 1;
    best.forEach(([j, v], k) => { J[i * 4 + k] = +j; W[i * 4 + k] = v / total; });
  }
  const whole = new THREE.BufferGeometry();
  for (const [k, v, n] of [['position', P, 3], ['normal', Nn, 3], ['uv', UV, 2], ['joint', J, 4], ['weight', W, 4]]) whole.setAttribute(k, new THREE.BufferAttribute(v, n));
  const near = mergeVertices(whole, 1e-5);

  // far away: the same shape with a sixth of the triangles
  await MeshoptSimplifier.ready;
  const nIndex = Uint32Array.from(near.index.array), nPos = near.attributes.position.array;
  let [small] = MeshoptSimplifier.simplify(nIndex, nPos, 3, 3900, 0.03, []);
  if (small.length > 5400) [small] = MeshoptSimplifier.simplifySloppy(nIndex, nPos, 3, null, 3900, 0.05);

  const pack = (g, index) => {
    const used = new Map(), order = [];
    const idx = Uint16Array.from(index, (i) => { if (!used.has(i)) { used.set(i, order.length); order.push(i); } return used.get(i); });
    const n = order.length, p = new Int16Array(n * 3), q = new Int8Array(n * 4), t = new Uint16Array(n * 2), j = new Uint8Array(n * 4), w = new Uint8Array(n * 4);
    const A = g.attributes;
    order.forEach((i, v) => {
      for (let k = 0; k < 3; k++) { p[v * 3 + k] = Math.round((A.position.array[i * 3 + k] / 2.5) * 32767); q[v * 4 + k] = Math.round(A.normal.array[i * 3 + k] * 127); }
      for (let k = 0; k < 2; k++) t[v * 2 + k] = Math.round(THREE.MathUtils.clamp(A.uv.array[i * 2 + k], 0, 1) * 65535);
      let left = 255;
      for (let k = 3; k >= 0; k--) { j[v * 4 + k] = A.joint.array[i * 4 + k]; const share = k ? Math.round(A.weight.array[i * 4 + k] * 255) : left; w[v * 4 + k] = share; left -= share; }
    });
    return { vertices: n, indices: idx.length, position: b64(p), normal: b64(q), uv: b64(t), joint: b64(j), weight: b64(w), index: b64(idx) };
  };

  // ---------- frames ----------
  const frames = [], m = new THREE.Matrix4();
  const take = (shift = V(0, 0, 0)) => {
    const out = new Float32Array(kept.length * 12);
    kept.forEach((bone, i) => {
      m.copy(new THREE.Matrix4().makeTranslation(shift.x, shift.y, shift.z)).multiply(norm).multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[bones.indexOf(bone)]).multiply(back);
      const e = m.elements; // three rows of a 3x4
      out.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], i * 12);
    });
    frames.push(out);
  };
  const hipsAt = () => at('Bip01_Pelvis').applyMatrix4(norm);
  // a cycle walked on the spot; returns how far one cycle goes
  const cycle = (clip, count) => {
    pose(clip, 0); const from = hipsAt();
    pose(clip, clip.duration - 1e-4); const to = hipsAt();
    for (let f = 0; f < count; f++) {
      const k = f / count;
      pose(clip, k * clip.duration);
      take(V(-(from.x + (to.x - from.x) * k), 0, -(from.z + (to.z - from.z) * k)));
    }
    return Math.hypot(to.x - from.x, to.z - from.z);
  };
  const stride = cycle(walk, WALK), bound = cycle(run, RUN);
  pose(idle, 0); const still = hipsAt(); take(V(-still.x, 0, -still.z));

  // ---------- sitting astride a motorbike, hands on the grips ----------
  pose(idle, 0);
  const world = (v) => v.clone().applyMatrix4(back), inFile = (d) => world(d).sub(world(V(0, 0, 0))).normalize();
  const spin = (name, q) => { // turn a bone by q as seen from the world
    const bone = byName[name], p = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); update();
  };
  const aim = (name, child, goal) => {
    const from = at(name), cur = at(child).sub(from).normalize(), want = world(goal).sub(from).normalize();
    spin(name, new THREE.Quaternion().setFromUnitVectors(cur, want));
  };
  const lean = (name, angle) => spin(name, new THREE.Quaternion().setFromAxisAngle(inFile(V(1, 0, 0)), angle));
  lean('Bip01_Spine', 0.2); lean('Bip01_Spine1', 0.22); lean('Bip01_Neck', -0.22); lean('Bip01_Head', -0.16);
  const seatShift = V(0, 0.94, -0.3).sub(hipsAt()); // hips on the saddle
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    const sign = Math.sign(at(`Bip01_${s}_Thigh`).applyMatrix4(norm).x) || sx;
    const goal = (x, y, z) => V(sign * x, y, z).sub(seatShift); // goals are given where they end up
    aim(`Bip01_${s}_Thigh`, `Bip01_${s}_Calf`, goal(0.13, 0.88, 0.1));
    aim(`Bip01_${s}_Calf`, `Bip01_${s}_Foot`, goal(0.13, 0.45, 0.2));
    aim(`Bip01_${s}_Foot`, `Bip01_${s}_Toe0`, goal(0.13, 0.36, 0.38));
    // elbow between shoulder and grip, out and low
    const S = at(`Bip01_${s}_UpperArm`).applyMatrix4(norm), E0 = at(`Bip01_${s}_Forearm`).applyMatrix4(norm), H0 = at(`Bip01_${s}_Hand`).applyMatrix4(norm);
    const G = goal(0.27, 1.1, 0.4), upper = S.distanceTo(E0), fore = E0.distanceTo(H0), d = Math.min(S.distanceTo(G), upper + fore - 0.005);
    const u = G.clone().sub(S).normalize(), x = (upper * upper - fore * fore + d * d) / (2 * d), h = Math.sqrt(Math.max(0, upper * upper - x * x));
    const out = V(sign * 0.7, -0.7, 0); out.addScaledVector(u, -out.dot(u)).normalize();
    aim(`Bip01_${s}_UpperArm`, `Bip01_${s}_Forearm`, S.clone().addScaledVector(u, x).addScaledVector(out, h));
    aim(`Bip01_${s}_Forearm`, `Bip01_${s}_Hand`, G);
  }
  take(seatShift);
  const head = at('Bip01_Head').applyMatrix4(norm).add(seatShift);

  const all = new Float32Array(frames.length * kept.length * 12);
  frames.forEach((f, i) => all.set(f, i * kept.length * 12));
  return {
    sex, height: (high - low) * scale, bones: kept.length, headSlot: kept.findIndex((b) => b.name === 'Bip01_Head'), frames: frames.length, walk: WALK, run: RUN, stride, bound, seatedHead: head.toArray(),
    near: pack(near, nIndex), far: pack(near, small), matrices: b64(all),
  };
};
window.ready = 1;
</script>
"""


def files(avatar):
    base = f'Assets/Avatars/Adults/{avatar}'
    return [f'{base}/Export/{avatar}.fbx'] + [f'{base}/Textures/*_{k}_color.tga' for k in ('body', 'head', 'opacity')]


def atlas(rocketbox, avatar, out):
    from PIL import Image
    sheet = Image.new('RGBA', (1280, 512), (0, 0, 0, 0))
    for kind, x, size in (('body', 0, 512), ('head', 512, 512), ('opacity', 1024, 256)):
        found = glob.glob(f'{rocketbox}/Assets/Avatars/Adults/{avatar}/Textures/*_{kind}_color.tga')
        if not found:
            continue
        im = Image.open(found[0]).convert('RGBA')
        if kind != 'opacity':
            im.putalpha(255)
        sheet.paste(im.resize((size, size), Image.LANCZOS), (x, 0))
    sheet.save(out, 'WEBP', quality=84, alpha_quality=90, method=6)


def main(rocketbox, modules):
    from playwright.sync_api import sync_playwright
    out = os.path.join(ROOT, 'real', 'assets', 'people')
    os.makedirs(out, exist_ok=True)

    class Serve(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

        def log_message(self, *a):
            pass

        def do_GET(self):
            if self.path == '/':
                self.send_response(200); self.send_header('Content-Type', 'text/html'); self.end_headers(); self.wfile.write(PAGE.encode())
            else:
                super().do_GET()

        def translate_path(self, p):
            p = urllib.parse.unquote(p.split('?')[0])
            if '..' in p:
                return '/nonexistent'
            if p.startswith('/node_modules/'):
                return os.path.abspath(modules) + p[len('/node_modules'):]
            return os.path.join(os.path.abspath(rocketbox), p.lstrip('/'))

    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Serve)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    header, blobs = {'people': []}, []
    size = 0

    def blob(data):
        nonlocal size
        pad = (-len(data)) % 4
        where = [size, len(data)]
        blobs.append(data + b'\0' * pad)
        size += len(data) + pad
        return where

    with sync_playwright() as p:
        exe = '/opt/pw-browsers/chromium' if os.path.exists('/opt/pw-browsers/chromium') else None
        browser = p.chromium.launch(executable_path=exe, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
        page = browser.new_page()
        page.on('pageerror', lambda e: print('page error', e))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.ready', timeout=60000)
        for i, avatar in enumerate(AVATARS):
            sex = 'f' if avatar.startswith('Female') else 'm'
            got = page.evaluate('(a) => convert(a)', {'avatar': '/' + files(avatar)[0], 'sex': sex, 'clips': {k: '/' + v for k, v in CLIPS[sex].items()}})
            for lod in ('near', 'far'):
                for k in ('position', 'normal', 'uv', 'joint', 'weight', 'index'):
                    got[lod][k] = blob(base64.b64decode(got[lod][k]))
            got['matrices'] = blob(base64.b64decode(got['matrices']))
            got['picture'] = f'{i}.webp'
            atlas(rocketbox, avatar, os.path.join(out, got['picture']))
            header['people'].append(got)
            print(avatar, 'near', got['near']['indices'] // 3, 'far', got['far']['indices'] // 3, 'bones', got['bones'], 'height %.2f' % got['height'], 'stride %.2f run %.2f' % (got['stride'], got['bound']))
    head = json.dumps(header, separators=(',', ':')).encode()
    head += b' ' * ((-len(head)) % 4)
    with open(os.path.join(out, 'people.bin'), 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + b''.join(blobs))
    shutil.copy(os.path.join(rocketbox, 'LICENSE.md'), os.path.join(out, 'LICENSE.md'))
    print('people.bin', os.path.getsize(os.path.join(out, 'people.bin')), 'pictures', sum(os.path.getsize(f) for f in glob.glob(out + '/*.webp')))


if __name__ == '__main__':
    if sys.argv[1:] == ['--list']:
        print('\n'.join(['LICENSE.md'] + [f for a in AVATARS for f in files(a)] + [v for c in CLIPS.values() for v in c.values()]))
    else:
        main(sys.argv[1], sys.argv[2])
    sys.stdout.flush()
    os._exit(0)  # the server thread would keep the process alive
