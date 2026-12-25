// CarConcept -> parts with plain colours, contact shadow in the vertices, no textures (they hold the logos)
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'; import fs from 'fs';
const [src, aoFile, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src), ao = fs.readFileSync(aoFile), clamp = (v) => Math.min(1023, Math.max(0, v | 0));
const LOOK = { Glass: ['glass'], 'Paint 1 Carmine': ['paint'], 'Paint 2 Carmine': ['trim', [0.02, 0.02, 0.022]], Hardware: ['metal', [0.55, 0.55, 0.56]], Mirror: ['metal', [0.9, 0.9, 0.92]], Rim2: ['metal', [0.75, 0.76, 0.78]], Disc: ['metal', [0.5, 0.5, 0.52]],
  Rim1: ['trim', [0.03, 0.03, 0.034]], Brake: ['trim', [0.6, 0.02, 0.02]], Mechanical: ['trim', [0.07, 0.07, 0.075]], Tireside: ['rubber', [0.022, 0.022, 0.023]], Tiretread: ['rubber', [0.015, 0.015, 0.016]], License: ['trim', [0.75, 0.75, 0.72]],
  'Interior 3 Carmine': ['rubber', [0.2, 0.09, 0.045]], 'Interior 2': ['rubber', [0.03, 0.028, 0.027]], 'Interior 1': ['rubber', [0.03, 0.03, 0.032]], Floormat: ['rubber', [0.03, 0.03, 0.032]], 'Panel Sides': ['rubber', [0.03, 0.03, 0.032]], Dashboard: ['trim', [0.02, 0.02, 0.022]],
  Signallight: ['tail', [1, 0.45, 0.05]], Brakelight: ['tail', [1, 0.03, 0.03]], Headlight: ['head', [1, 1, 1]] };
const RATIO = { BodyWindshieldWipers: 0.03 }, SKIP = /Emblem/;
// which node goes into which breakable part
const PART = (path) => {
  const n = path.find((p) => /^(BodyDoor[LR]Color1|BodyHood|BodyRearPanelsColor1|Wheel\w+[LR])$/.test(p)), me = path[path.length - 1];
  const side = /[LR]Color1$/.test(n || '') ? n[8] : '';
  if (side) return /Window$/.test(me) ? 'glassDoor' + side : /Mirror/.test(me) ? 'mirror' + side : /^Interior/.test(me) ? 'doorPanel' + side : 'door' + side;
  if (n === 'BodyHood') return /Headlights/.test(me) ? 'headlights' : /Interior|Under/.test(me) ? 'hoodInner' : 'hood';
  if (n === 'BodyRearPanelsColor1') return /Rearwindow/.test(me) ? 'glassRear' : /WindowsRearSides/.test(me) ? 'glassRearSide' : /light|signal/i.test(me) ? 'taillights' : /^Interior/.test(me) ? 'rearInner' : 'rear';
  if (n) return (/Rim/.test(me) ? 'rim' : /Brake/.test(me) ? 'brake' : 'tyre') + n.slice(5);
  if (/WindshieldWip/.test(me)) return 'wipers'; if (/Windshield$/.test(me)) return 'glassFront';
  if (/Seats/.test(me)) return 'seats'; if (/Steering/.test(me)) return 'steering'; if (/Pedal/.test(me)) return 'pedals'; if (/Dash/.test(me)) return 'dash';
  if (/InteriorFloor|InteriorMid/.test(me)) return 'cabinFloor'; if (/RoofPanel/.test(me)) return 'roof'; if (/License/.test(me)) return 'plate';
  if (/Engine/.test(me)) return 'engineCover'; if (/Axles/.test(me)) return 'axles'; if (/Pillar|Cage|Gasket/.test(me)) return 'frame'; if (/PanelsColor2/.test(me)) return 'skirts'; if (/Underside/.test(me)) return 'underside';
  return 'frame';
};
const bins = new Map(), far = new Map(); let total = 0, lowT = 0;
const mul = (m, [x, y, z], w) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + w * m[12 + r]);
const put = (map, key, look, d) => { const k = key + '|' + look; if (!map.has(k)) map.set(k, { pos: [], nor: [], col: [], ix: [] }); const o = map.get(k), base = o.pos.length / 3; o.pos.push(...d.pos); o.nor.push(...d.nor); o.col.push(...d.col); for (const i of d.ix) o.ix.push(base + i); };
const visit = (node, path) => {
  const here = [...path, node.getName() || 'tyre'], mesh = node.getMesh(), M = node.getWorldMatrix();
  if (mesh && !SKIP.test(node.getName())) for (const p of mesh.listPrimitives()) {
    const [look, base = [1, 1, 1]] = LOOK[p.getMaterial()?.getName()] || ['trim', [0.03, 0.03, 0.03]];
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_1'), n = P.getCount(), pos = [], nor = [], col = [];
    for (let i = 0; i < n; i++) {
      pos.push(...mul(M, P.getElement(i, []), 1)); const q = mul(M, N.getElement(i, []), 0), l = Math.hypot(...q) || 1; nor.push(...q.map((v) => v / l));
      let a = 1; if (T && !/glass|paint|head|tail/.test(look)) { const [u, v] = T.getElement(i, []); a = 0.35 + 0.65 * ao[clamp(v * 1024) * 1024 + clamp(u * 1024)] / 255; }
      col.push(...base.map((c) => c * a));
    }
    const flip = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0;
    const cut = (ratio, err) => {
      const src = Uint32Array.from(p.getIndices().getArray()), f = Float32Array.from(pos);
      let ix = ratio < 1 ? MeshoptSimplifier.simplifyWithAttributes(src, f, 3, Float32Array.from(nor), 3, [0.4, 0.4, 0.4], null, Math.max(12, Math.floor(src.length * ratio / 3) * 3), err, [])[0] : src;
      const map = new Map(), d = { pos: [], nor: [], col: [], ix: [] };
      for (const i of ix) { if (!map.has(i)) { map.set(i, map.size); for (const [a, b] of [[d.pos, pos], [d.nor, nor], [d.col, col]]) a.push(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]); } d.ix.push(map.get(i)); }
      if (flip) for (let i = 0; i < d.ix.length; i += 3) [d.ix[i], d.ix[i + 1]] = [d.ix[i + 1], d.ix[i]];
      return d;
    };
    const part = PART(here), near = cut(RATIO[node.getName()] || (src_t(p) > 900 ? 0.38 : 0.7), 0.004), low = cut(src_t(p) > 300 ? 0.09 : 0.4, 0.03);
    put(bins, part, look, near); total += near.ix.length / 3;
    if (!/pedals|brake|hoodInner|engineCover|axles|wipers|rearInner|cabinFloor|steering|dash/.test(part)) { put(far, 'far', look, low); lowT += low.ix.length / 3; }
  }
  node.listChildren().forEach((c) => visit(c, here));
};
function src_t(p) { return p.getIndices().getCount() / 3; }
doc.getRoot().listScenes()[0].listChildren().forEach((c) => visit(c, []));
const made = new Document(), buf = made.createBuffer(), scene = made.createScene(), mats = new Map();
const nodes = new Map();
for (const map of [bins, far]) for (const [k, d] of map) {
  const [part, look] = k.split('|'); if (!mats.has(look)) mats.set(look, made.createMaterial(look));
  if (!nodes.has(part)) { const m = made.createMesh(part); nodes.set(part, m); scene.addChild(made.createNode(part).setMesh(m)); }
  const acc = (a, t) => made.createAccessor().setType(t).setArray(a).setBuffer(buf);
  nodes.get(part).addPrimitive(made.createPrimitive().setMaterial(mats.get(look)).setIndices(acc(Uint32Array.from(d.ix), 'SCALAR')).setAttribute('POSITION', acc(Float32Array.from(d.pos), 'VEC3')).setAttribute('NORMAL', acc(Float32Array.from(d.nor), 'VEC3')).setAttribute('COLOR_0', acc(Float32Array.from(d.col), 'VEC3')));
}
await made.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
await io.write(out, made);
console.log(total, 'triangles near', lowT, 'far', nodes.size, 'parts', (fs.statSync(out).size / 1e6).toFixed(2), 'MB', [...nodes.keys()].join(' '));
