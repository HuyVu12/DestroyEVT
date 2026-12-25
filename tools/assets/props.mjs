// scanned street things: pick nodes, thin them out, one glb
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'; import fs from 'fs';
const [dir, out] = process.argv.slice(2); await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const LIST = [['street_lamp_01', /./, 3000], ['fire_hydrant', /^(?!.*aged)/, 2500], ['metal_trash_can', /^(?!.*rust)/, 2200], ['utility_box_02', /./, 1500], ['exterior_aircon_unit', /^(?!.*rust)/, 2500], ['jacaranda_tree', /./, 5000]];
const made = new Document(), buf = made.createBuffer(), scene = made.createScene(), rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
const mul = (m, [x, y, z], w) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + w * m[12 + r]);
for (const [name, pick, want] of LIST) {
  const doc = await io.read(`${dir}/${name}/${name}.gltf`), prims = [];
  const visit = (n) => { if (n.getMesh() && pick.test(n.getName())) for (const p of n.getMesh().listPrimitives()) prims.push([p, n.getWorldMatrix()]); n.listChildren().forEach(visit); };
  doc.getRoot().listScenes()[0].listChildren().forEach(visit);
  const tris = (p) => p.getIndices().getCount() / 3, hard = prims.filter(([p]) => !/leaves/.test(p.getMaterial().getName())), all = hard.reduce((n, [p]) => n + tris(p), 0);
  const groups = new Map();
  for (const [p, M] of prims) {
    const mat = p.getMaterial(), key = mat.getName(), leaves = /leaves/.test(key), P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), n = P.getCount(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pos.set(mul(M, P.getElement(i, []), 1), i * 3); const q = mul(M, N.getElement(i, []), 0), l = Math.hypot(...q) || 1; nor.set(q.map((v) => v / l), i * 3); uv.set(T.getElement(i, []), i * 2); }
    let ix = Uint32Array.from(p.getIndices().getArray());
    if (leaves) { // keep every n-th leaf card, but bigger
      const root = Uint32Array.from({ length: n }, (_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
      for (let t = 0; t < ix.length; t += 3) { root[find(ix[t + 1])] = find(ix[t]); root[find(ix[t + 2])] = find(ix[t]); }
      const cards = new Map(); for (let t = 0; t < ix.length; t += 3) { const r = find(ix[t]); if (!cards.has(r)) cards.set(r, []); cards.get(r).push(ix[t], ix[t + 1], ix[t + 2]); }
      const keep = 4200 / cards.size, grow = 3.8, P2 = [], N2 = [], U2 = [], I2 = [];
      for (const c of cards.values()) {
        if (rnd() > keep) continue;
        const vs = [...new Set(c)], k = vs.length, mean = (f) => vs.reduce((s, v) => s + f(v), 0) / k, U = (v) => uv[v * 2], V = (v) => uv[v * 2 + 1];
        const mu = mean(U), mv = mean(V), uu = mean((v) => (U(v) - mu) ** 2), vv = mean((v) => (V(v) - mv) ** 2), cross = mean((v) => (U(v) - mu) * (V(v) - mv)), det = uu * vv - cross * cross;
        if (det < 1e-9) continue;
        const mid = [0, 1, 2].map((a) => mean((v) => pos[v * 3 + a])), fit = [0, 1, 2].map((a) => { const pu = mean((v) => (U(v) - mu) * (pos[v * 3 + a] - mid[a])), pv = mean((v) => (V(v) - mv) * (pos[v * 3 + a] - mid[a])); return [(pu * vv - pv * cross) / det, (pv * uu - pu * cross) / det]; });
        const u0 = Math.min(...vs.map(U)), u1 = Math.max(...vs.map(U)), v0 = Math.min(...vs.map(V)), v1 = Math.max(...vs.map(V)), b = P2.length / 3;
        for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { P2.push(...mid.map((m, a) => m + (fit[a][0] * (u - mu) + fit[a][1] * (v - mv)) * grow)); U2.push(u, v); }
        const out = [mid[0], 0.6 * (mid[1] - 9), mid[2]], l = Math.hypot(...out) || 1; for (let q = 0; q < 4; q++) N2.push(...out.map((x) => x / l)); // lit like one round crown
        I2.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const G = { mat, pos: P2, nor: N2, uv: U2, ix: I2 }; groups.set(key, G); console.log(name, cards.size, 'cards ->', I2.length / 6); continue;
    } else if (name === 'jacaranda_tree') ix = MeshoptSimplifier.simplifySloppy(ix, pos, 3, null, Math.floor(ix.length / 3 * want / all) * 3, 1)[0];
    else if (all > want) ix = MeshoptSimplifier.simplifyWithAttributes(ix, pos, 3, uv, 2, [0.3, 0.3], null, Math.max(24, Math.floor(ix.length / 3 * want / all) * 3), 0.03, [])[0];
    if (!groups.has(key)) groups.set(key, { mat, pos: [], nor: [], uv: [], ix: [] });
    const g = groups.get(key), map = new Map();
    for (const i of ix) { if (!map.has(i)) { map.set(i, g.pos.length / 3); g.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); g.nor.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); g.uv.push(uv[i * 2], uv[i * 2 + 1]); } g.ix.push(map.get(i)); }
  }
  const mesh = made.createMesh(name); let sum = 0;
  for (const [key, g] of groups) {
    const m = made.createMaterial(key).setRoughnessFactor(1).setMetallicFactor(1), copy = (t) => t && made.createTexture(key).setImage(t.getImage()).setMimeType(t.getMimeType());
    if (/leaves/.test(key)) { m.setBaseColorTexture(made.createTexture('leaves').setImage(fs.readFileSync(`${dir}/${name}/textures/leaves.png`)).setMimeType('image/png')).setAlphaMode('MASK').setAlphaCutoff(0.35).setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(0.8); }
    else if (/glass|bulb|aircon_unit_02/.test(key)) m.setBaseColorFactor(/02/.test(key) ? [0.05, 0.05, 0.05, 1] : [0.9, 0.88, 0.8, 1]).setMetallicFactor(0).setRoughnessFactor(0.3);
    else { const arm = copy(g.mat.getMetallicRoughnessTexture()); m.setBaseColorTexture(copy(g.mat.getBaseColorTexture())).setMetallicRoughnessTexture(arm).setOcclusionTexture(arm); if (!/jacaranda/.test(key)) m.setNormalTexture(copy(g.mat.getNormalTexture())); }
    const acc = (a, t) => made.createAccessor().setType(t).setArray(a).setBuffer(buf); sum += g.ix.length / 3;
    mesh.addPrimitive(made.createPrimitive().setMaterial(m).setIndices(acc(Uint32Array.from(g.ix), 'SCALAR')).setAttribute('POSITION', acc(Float32Array.from(g.pos), 'VEC3')).setAttribute('NORMAL', acc(Float32Array.from(g.nor), 'VEC3')).setAttribute('TEXCOORD_0', acc(Float32Array.from(g.uv), 'VEC2')));
  }
  scene.addChild(made.createNode(name).setMesh(mesh)); console.log(name, sum, [...groups.keys()].join(' '));
}
await made.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 8 }));
await io.write(out, made); console.log((fs.statSync(out).size / 1e6).toFixed(2), 'MB');
