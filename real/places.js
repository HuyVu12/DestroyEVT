// The countryside and the hills: laid out from the same houses, vehicles and people as the city, with a few things of their own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALS, surface, std, def } from './materials.js';
import { kit, MODELS } from './models.js';
import { turner } from './rocket.js';
import { gfx } from './gfx.js';
import { cut } from './terrain.js';
import { plantKinds, leafTexture, bothSidesLit, tufts, lotus, footbridge, GRASS, TALL, YELLOW, WHITE, REED } from './plants.js';

/** A picture painted by `draw(g, random)`, repeatable. */
function painted(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  let seed = 41;
  draw(c.getContext('2d'), () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const strokes = (g, random, n, w, h, colours, length, width, lean) => {
  for (let i = 0; i < n; i++) {
    const x = random() * w, y = random() * h, a = lean + (random() - 0.5) * 0.7, l = length * (0.5 + random());
    g.strokeStyle = colours[Math.floor(random() * colours.length)];
    g.lineWidth = width * (0.5 + random());
    for (const dx of [-w, 0, w]) { g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x + dx + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }
};

/** A pine bough seen from above: the twig along the middle, needles off both sides, clear around. */
const bough = () => leafTexture(painted(256, 128, (g, random) => {
  g.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const t = random(), x = 6 + t * 238, spread = 58 * (1 - t * t * 0.85), side = random() < 0.5 ? -1 : 1, l = spread * (0.45 + random() * 0.55);
    g.strokeStyle = ['#1f3b22', '#2c5030', '#35603a', '#27452a', '#416b3d'][Math.floor(random() * 5)];
    g.lineWidth = 2.2 + random() * 2;
    g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + l * 0.35, 64 + side * l * 0.55, x + l * 0.55, 64 + side * l); g.stroke();
  }
  g.strokeStyle = '#4a3522'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 64); g.lineTo(232, 64); g.stroke();
}, false).image);

/** Parts of a pine's crown: whorls of boughs, shorter going up, each drooping a little. */
function crown(material) {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list = [];
  for (let tier = 0; tier < 9; tier++) {
    const y = 1.9 + tier * 0.56, long = 2.1 * (1 - tier / 10.5), n = tier > 6 ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + tier * 1.1 + random() * 0.5, l = long * (0.8 + random() * 0.35);
      const g = new THREE.PlaneGeometry(l, l * 0.62, 2, 1).rotateX(-Math.PI / 2).translate(l / 2, 0, 0), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) { const t = p.getX(v) / l; p.setY(v, -t * t * l * 0.3 + (t > 0.6 ? (t - 0.6) * 0.12 : 0)); }
      g.rotateX((random() - 0.5) * 0.5).rotateY(a).translate(0, y + random() * 0.16, 0);
      list.push(g);
    }
  }
  for (const a of [0, Math.PI / 2]) list.push(new THREE.PlaneGeometry(1.5, 0.95).rotateZ(Math.PI / 2).rotateY(a).translate(0, 7.1, 0)); // the tip
  const g = mergeGeometries(list);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

/** Kinds of things the city has no use for. `kind`, `scan` and `simpler` come from city.js. */
export function placeKinds(kind, scan, simpler) {
  Object.assign(MATERIALS, {
    straw: def(std(0xffffff, 0.95, 0, { map: painted(256, 256, (g, r) => { g.fillStyle = '#a8873f'; g.fillRect(0, 0, 256, 256); strokes(g, r, 1500, 256, 256, ['#caa95c', '#e0c478', '#8a6a2e', '#b99a52', '#735727'], 26, 2.2, 1.57); }) }), { rho: 90, tough: 1500, hard: 4, burst: 45, bond: 40, sound: 'wood', dust: 0xc8a95c, pieces: 6, jitter: 0.12 }),
    bamboo: def(std(0xb0975a, 0.55), { cut: 'splinter', rho: 650, tough: 14000, hard: 25, burst: 300, bond: 260, sound: 'wood', dust: 0xb59a5a, jitter: 0.12 }),
    clay: def(std(0x5d3a24, 0.28, 0.05), { rho: 1900, tough: 700, hard: 50, burst: 60, bond: 60, sound: 'brick', dust: 0x8a5a3c, pieces: 7 }),
    rock: def(surface('ground', 'jpg', { color: 0xbdb6a8, roughness: 0.97 }), { tile: 1.5, rho: 2600, tough: 60000, hard: 220, burst: 3000, bond: 6000, sound: 'brick', dust: 0xa09a90, pieces: 6 }),
  });
  const simple = (grid) => ({ coarse: (f) => simpler(f.geometry, grid) });
  plantKinds(kind, scan, simpler); // bamboo is defined above

  // village houses: the brick one, and the same with limewashed walls of any colour
  for (const [name, wall] of [['cottage', 'brick'], ['cottageLime', 'stucco']]) {
    const house = MODELS.house(), parts = house.parts.map((p) => (p.m === 'brick' ? { ...p, m: wall } : p));
    kind(name, parts, house.supports, { enter: true, sharp: true, near: 14, tinted: wall === 'stucco' ? MATERIALS.stucco.material : undefined, entrance: parts.find((p) => p.door)?.door, ...simple(0.11) });
  }

  { // a rick of rice straw round its pole
    const { parts, hull, cyl } = kit(), turned = turner(hull);
    for (const profile of [[[1.15, 0], [1.45, 0.45], [1.4, 0.85]], [[1.4, 0.85], [1.18, 1.45], [0.86, 1.95]], [[0.86, 1.95], [0.5, 2.35], [0.08, 2.65]]]) turned('straw', 0, 0, profile, { seg: 18, free: true, closed: false });
    cyl('bamboo', 0, 2.9, 0, 0.045, 0.6, 'y', 8, { free: true });
    kind('haystack', parts, {}, simple(0.14));
  }
  { // water jars
    const { parts, hull } = kit(), turned = turner(hull);
    turned('clay', 0, 0, [[0.2, 0], [0.34, 0.22], [0.37, 0.46], [0.29, 0.68], [0.19, 0.74], [0.22, 0.8]], { seg: 18, free: true });
    kind('jar', parts, {}, simple(0.08));
  }
  { // a brick well with its little roof
    const { parts, hull, box, cyl } = kit(), N = 12;
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < N; i++) {
        const a0 = ((i + (row % 2) / 2) / N) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / N - 0.012;
        hull('brick', [0, 1].flatMap((h) => [[0.62, a0], [0.82, a0], [0.82, a1], [0.62, a1]].map(([r, a]) => [Math.cos(a) * r, row * 0.2 + h * 0.195, Math.sin(a) * r])));
      }
    cyl('blackPlastic', 0, 0.12, 0, 0.6, 0.04, 'y', 16);
    for (const x of [-0.72, 0.72]) box('wood', x, 1.45, 0, 0.1, 1.3, 0.1);
    box('wood', 0, 1.75, 0, 1.6, 0.08, 0.08);
    for (const s of [-1, 1]) box('roof', 0, 2.24, s * 0.3, 1.9, 0.05, 0.68, { r: [s * 0.5, 0, 0] });
    box('wood', 0, 2.08, 0, 1.7, 0.08, 0.1);
    kind('well', parts, {}, simple(0.09));
  }
  { // two metres of bamboo fence
    const { parts, box, cyl } = kit();
    for (const x of [-0.98, 0, 0.98]) cyl('bamboo', x, 0.5, 0, 0.04, 1, 'y', 8);
    for (const y of [0.32, 0.78]) for (const x of [-0.49, 0.49]) cyl('bamboo', x, y, 0.045, 0.025, 0.98, 'x', 6);
    for (let i = 0; i < 10; i++) box('bamboo', -0.9 + i * 0.2, 0.52, 0.08, 0.05, 0.92 + (i % 3) * 0.05, 0.02, { sharp: true });
    kind('fence', parts, {}, simple(0.05));
  }
  for (const [name, size, seed] of [['rock', 0.7, 3], ['boulder', 1.5, 9]]) {
    let s = seed;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647, ball = new THREE.IcosahedronGeometry(1, 2).attributes.position, spots = new Map();
    for (let i = 0; i < ball.count; i++) {
      const key = [ball.getX(i), ball.getY(i), ball.getZ(i)].map((v) => v.toFixed(3)).join();
      if (spots.has(key)) continue;
      const k = size * (0.86 + random() * 0.26);
      spots.set(key, [ball.getX(i) * k * 1.15, Math.max(-0.3 * size, ball.getY(i) * k * 0.72) + size * 0.3, ball.getZ(i) * k * 0.9]);
    }
    const { parts, hull } = kit();
    hull('rock', [...spots.values()], { sharp: true });
    kind(name, parts, {}, simple(0.2));
  }
  { // a pine: a straight trunk and whorls of boughs
    const needles = new THREE.MeshStandardMaterial({ map: bough(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, color: 0xc4d4b8 });
    const trunk = scan(new THREE.Group().add(new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.11, 0.19, 3.4, 9, 2, true).translate(0, 1.7, 0), new THREE.CylinderGeometry(0.03, 0.11, 3.6, 7, 2, true).translate(0, 5.2, 0)]), std(0x4c3726, 0.95, 0, { map: MATERIALS.wood.material.map }))), { m: 'wood', mass: 220, section: 0.05, wall: 0.25, hulls: [1.5, 2] }, (m) => m);
    const boughs = scan(crown(needles), { m: 'plant', mass: 50, section: 1, wall: 0.05, ghost: true, soft: true, hulls: [3, 2] }, (m) => m);
    kind('pine', [trunk, boughs], {}, { box: new THREE.Box3(new THREE.Vector3(-0.22, 0, -0.22), new THREE.Vector3(0.22, 5, 0.22)), ball: [4, 4.5], coarse: (f) => (f.material === needles ? f.geometry : simpler(f.geometry, 0.08)) });
  }
}

// ---------- laying out ----------
const R = 80; // the diggable square goes this far from the middle
const plane = (w, d, x, y, z, tile) => {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile);
  return g;
};
const sheet = (material, list) => {
  const mesh = new THREE.Mesh(mergeGeometries(list), material);
  mesh.receiveShadow = true;
  return mesh;
};
const tiled = (material, tile, tone) => ({ material, uv: (x, z) => [x / tile, -z / tile], tone });
const inside = ([x0, x1, z0, z1], x, z) => x > x0 && x < x1 && z > z0 && z < z1;

/** A list of what stands where, as city.js writes it. */
function planner(WALLS, height = () => 0) {
  const plan = [];
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const put = (name, x, z, turn = 0, y = height(x, z), colour) => plan.push({ name, x, y, z, turn, colour: colour ?? (name === 'car' || name === 'bike' ? undefined : WALLS[Math.floor(random() * WALLS.length)]) });
  const bike = (x, z, turn) => put('bike', x, z, turn, height(x, z), [0xb8160f, 0x1c56a8, 0x23252b][Math.floor(random() * 3)]);
  const car = (x, z, turn) => put('car', x, z, turn, height(x, z), Math.floor(random() * 6));
  const drum = (x, z) => put(random() < 0.5 ? 'drumRed' : 'drumBlue', x, z, 0, height(x, z));
  return { plan, put, bike, car, drum, random };
}

/** Walls that nobody sees, round the edge of what can be walked. */
const bounds = (half, high) => [[half, 0], [-half, 0], [0, half], [0, -half]].map(([x, z]) => ({ at: [x, high / 2, z], half: [x ? 0.5 : half, high / 2, z ? 0.5 : half] }));

/** Traffic along one road on the x axis and walkers beside it. */
const lane = (half, counts, ways) => ({
  HALF: half, ways, counts, aside: { car: 1.5, bike: 1, pavement: 5 },
  drive: (name, i) => ({ axis: 'x', road: 0, dir: i % 2 ? 1 : -1 }),
});

/** Young rice: three crossed cards of thin blades. */
function rice(fields) {
  const blades = leafTexture(painted(128, 128, (g, random) => {
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = 64 + (random() - 0.5) * 30, tip = x + (random() - 0.5) * 100, top = 8 + random() * 60;
      g.strokeStyle = ['#6f9a2e', '#86ad38', '#5d8526', '#a3bd45', '#7a9c34'][Math.floor(random() * 5)];
      g.lineWidth = 2 + random() * 2;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo((x + tip) / 2, top, tip, top + 18 + random() * 20); g.stroke();
    }
  }, false).image);
  const card = new THREE.PlaneGeometry(0.62, 0.52).translate(0, 0.25, 0);
  const tuft = mergeGeometries([0, 1, 2].map((i) => card.clone().rotateY((i * Math.PI) / 3)));
  for (let i = 0; i < tuft.attributes.normal.count; i++) tuft.attributes.normal.setXYZ(i, 0, 1, 0); // lit as the field is, not as cards
  const material = cut(bothSidesLit(new THREE.MeshStandardMaterial({ map: blades, color: 0xbcc2a6, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 })));
  const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [x0, x1, z0, z1] of fields) {
    const at = [];
    for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.66) for (let z = z0 + 0.5; z < z1 - 0.3; z += 0.5) at.push([x + (random() - 0.5) * 0.14, z + (random() - 0.5) * 0.14]);
    const mesh = new THREE.InstancedMesh(tuft, material, at.length);
    at.forEach(([x, z], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, random() * 3), new THREE.Vector3(1, 1, 1).multiplyScalar(0.62 + random() * 0.34))));
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Scatter tufts where `room(x, z)` says they can grow: `n` tries over a square `half` metres to each side. */
function meadow(n, half, room, height, random) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const x = (random() - 0.5) * 2 * half, z = (random() - 0.5) * 2 * half;
    if (!room(x, z)) continue;
    const patch = wave(x / 7, z / 7), flower = wave(x / 5 + 31, z / 5 + 17);
    const sort = flower > 0.74 && random() < 0.7 ? (wave(x / 13, z / 13) > 0.5 ? YELLOW : WHITE) : patch > 0.66 ? TALL : GRASS;
    list.push([x, height(x, z), z, sort, 0.8 + patch * 0.5]);
  }
  return list;
}

/** Farmland: a dirt road with the village along it, shops at the crossing, rice fields, a lotus pond and a river with a footbridge. */
function country({ WALLS, city }) {
  const smooth = THREE.MathUtils.smoothstep;
  // the river winds past behind the fields; the pond lies behind the houses
  const bank = (x) => -52 + 3 * Math.sin(x / 17) + 1.4 * Math.sin(x / 7 + 2), wide = (x) => 3.4 + 0.6 * Math.sin(x / 11);
  const POND = { x: -30, z: 40, rx: 10, rz: 7 };
  const base = (x, z) => {
    const d = Math.abs(z - bank(x)), river = 1.35 * (1 - smooth(d, wide(x) - 1.3, wide(x) + 1.7)) * (1 - smooth(Math.abs(x), 62, 74));
    const e = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz), pond = 1.1 * (1 - smooth(e, 0.62, 1.08));
    return -Math.max(river, pond);
  };
  const { plan, put, bike, car, drum, random } = planner(WALLS, base);
  const ROADS = [[-R, R, -3, 3], [-2.4, 2.4, -R, R]];
  // fields of about 9 by 10 metres with earth banks between
  const PADDIES = [];
  for (const [x0, x1] of [[5, 15], [16, 26], [27, 37], [38, 48], [-36, -26], [-25, -15], [-14, -5]]) for (const [z0, z1] of [[-18, -7], [-30, -19], [-41, -31]]) PADDIES.push([x0, x1, z0, z1]);
  const wet = (x, z) => PADDIES.some((f) => inside(f, x, z)), road = (x, z) => ROADS.some((f) => inside(f, x, z));

  const group = new THREE.Group();
  const grass = cut(city('grass', { color: 0xb6c48e })), dirt = cut(surface('ground', 'jpg', { color: 0xc09a6e, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
  const flooded = cut(std(0x5a6648, 0.06, 0, { polygonOffset: true, polygonOffsetFactor: -3 })), mud = cut(surface('ground', 'jpg', { color: 0x8a7350, roughness: 1 }));
  group.add(sheet(grass, [plane(900, 900, 0, 0, 0, 5)]));
  group.add(sheet(dirt, [plane(R * 2, 6, 0, 0.005, 0, 2.2), plane(4.8, R - 3, 0, 0.005, (R + 3) / 2, 2.2), plane(4.8, R - 3, 0, 0.005, -(R + 3) / 2, 2.2)]));
  group.add(sheet(flooded, PADDIES.map(([x0, x1, z0, z1]) => plane(x1 - x0, z1 - z0, (x0 + x1) / 2, 0.008, (z0 + z1) / 2, 4))));
  const banks = [];
  for (const [x0, x1, z0, z1] of PADDIES)
    for (const [w, d, x, z] of [[x1 - x0 + 0.5, 0.45, (x0 + x1) / 2, z0 - 0.2], [x1 - x0 + 0.5, 0.45, (x0 + x1) / 2, z1 + 0.2], [0.45, z1 - z0, x0 - 0.2, (z0 + z1) / 2], [0.45, z1 - z0, x1 + 0.2, (z0 + z1) / 2]]) {
      const g = new THREE.BoxGeometry(w, 0.2, d, Math.ceil(w / 0.4), 1, Math.ceil(d / 0.4)).translate(x, 0.05, z), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.1) p.setXYZ(i, x + (p.getX(i) - x) * (w < d ? 0.55 : 1), p.getY(i) + (random() - 0.5) * 0.05, z + (p.getZ(i) - z) * (d < w ? 0.55 : 1));
      g.computeVertexNormals();
      banks.push(g);
    }
  group.add(sheet(mud, banks), rice(PADDIES));

  // houses along the road, facing it, each with its yard
  const HOUSES = [[12, 11], [27, 11], [43, 11], [-48, 11], [20, 26], [38, 27], [-14, 28], [-48, -11]];
  HOUSES.forEach(([x, z], i) => {
    const face = z > 0 ? 2 : 0, s = face === 0 ? 1 : -1; // which way its door looks, along z
    put(i % 2 ? 'cottage' : 'cottageLime', x, z, face);
    if (i % 3 !== 2) put('haystack', x + 5.4, z - s * 1.6);
    else put('well', x + 5, z + s * 0.6);
    for (let k = 0; k < 3; k++) put('jar', x - 3.6 - (k % 2) * 0.35, z - s * 1.2 + k * 0.85);
    for (let k = -3; k <= 3; k += 2) put('fence', x + k + 0.2 * Math.sign(k), z + s * 4.6, 0);
    put('tree', x - 6, z - s * 4.4, i % 4);
    // bananas and bushes crowd the back of every yard
    for (let k = 0; k < 3; k++) put('banana', x - 3.5 + k * 2.6 + random(), z - s * (4 + random() * 1.4), Math.floor(random() * 4));
    for (let k = -2; k <= 2; k += 4) put('bush', x + k * 1.7, z + s * 3.4, Math.floor(random() * 4));
    if (i % 2) bike(x + 2.6, z + s * 3.2, face === 0 ? 0 : 2);
  });
  // the market at the crossing
  put('shops', -15, 13, 2);
  put('tube3', -30, 14, 2); put('tube3', -36, 14, 2);
  for (const x of [-10, -16.5, -23]) put('stall', x, 5.2, 2);
  for (let k = 0; k < 4; k++) bike(-26 - k * 0.8, 5.6, 2);
  for (const [x, z] of [[-7, 9], [-7.7, 9.4], [-6.6, 9.9], [-41, 9], [-41.6, 9.5], [50, 7], [8, 18]]) drum(x, z);
  car(-21, 20, 1); car(34, 5.6, 1);
  put('bench', 5, 5, 2); put('bench', -5, -4.6, 0); put('well', -6, 19);
  // poles down one side of the road, trees and palms down the other
  for (let x = -56; x <= 56; x += 16) put('pole', x, -4.1, 1);
  for (let x = -52, i = 0; x <= 56; x += 9, i++) if (Math.abs(x) > 4) put(i % 3 === 1 ? 'tree' : 'palm', x + random() * 2, -5.2, Math.floor(random() * 4));
  for (let z = 36; z <= 60; z += 8) { put('palm', 4.6, z, Math.floor(random() * 4)); put('tree', -4.6, z + 3, 2); }
  // round the pond
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.3, x = POND.x + Math.cos(a) * (POND.rx + 2.2), z = POND.z + Math.sin(a) * (POND.rz + 2.2);
    put(['banana', 'palm', 'bush', 'bamboo', 'banana', 'bush'][i % 6], x, z, Math.floor(random() * 4));
  }
  put('bench', POND.x + 4, POND.z - POND.rz - 1.6, 0);
  // bamboo and bushes along both sides of the river
  for (let x = -58; x <= 58; x += 6.5) for (const s of [-1, 1]) {
    const at = x + random() * 4, z = bank(at) + s * (wide(at) + 2.4 + random() * 2);
    if (Math.abs(at) > 4) put(random() < 0.45 ? 'bamboo' : random() < 0.6 ? 'bush' : random() < 0.5 ? 'banana' : 'palm', at, z, Math.floor(random() * 4));
  }
  for (let i = 0; i < 34; i++) { // the hedgerows far out
    const a = (i / 34) * Math.PI * 2, r = 54 + random() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!road(x, z) && !wet(x, z) && base(x, z) === 0) put(i % 3 ? 'tree' : 'bamboo', x, z, Math.floor(random() * 4));
  }
  for (const [x, z] of [[46, 40], [50, -8], [-52, 30], [-12, 46], [24, 44]]) { put('haystack', x, z); put('rock', x + 3, z + 2, 1); }
  for (let i = 0; i < 26; i++) { const x = (random() - 0.5) * 110, z = 30 + random() * 26; if (base(x, z) === 0 && Math.abs(x) > 5) put('bush', x, z, Math.floor(random() * 4)); }

  // grass, flowers and reeds
  const yards = (x, z) => HOUSES.some(([px, pz]) => Math.abs(x - px) < 3.6 && Math.abs(z - pz) < 2.8) || (x > -41 && x < -6 && z > 6 && z < 20);
  const open = (x, z) => !road(x, z) && !PADDIES.some(([a, b, c, d]) => x > a - 0.6 && x < b + 0.6 && z > c - 0.6 && z < d + 0.6) && !yards(x, z) && base(x, z) > -0.08;
  const items = meadow(Math.round(7000 * Math.max(0.6, gfx.trees)), 62, open, base, random);
  for (let i = 0; i < 1500; i++) { // reeds in clumps where the water is shallow
    const x = (random() - 0.5) * 140, pond = i % 6 === 0, a = random() * 7;
    const px = pond ? POND.x + Math.cos(a) * POND.rx * (0.82 + random() * 0.2) : x, pz = pond ? POND.z + Math.sin(a) * POND.rz * (0.82 + random() * 0.2) : bank(x) + (random() < 0.5 ? -1 : 1) * (wide(x) - 0.7 + random() * 0.9);
    const y = base(px, pz);
    if (y < -0.12 && y > -0.62 && Math.abs(px) > 2.6 && wave(px / 3, pz / 3) > 0.58) items.push([px, y, pz, REED, 0.72]);
  }
  const plants = tufts(items);
  const pads = [];
  for (let i = 0; i < 90; i++) {
    const a = random() * 7, r = Math.sqrt(random()) * 0.72, x = POND.x + Math.cos(a) * POND.rx * r, z = POND.z + Math.sin(a) * POND.rz * r;
    if (wave(x / 3.5, z / 3.5) > 0.4 && base(x, z) < -0.45) pads.push([x, z]);
  }
  group.add(plants.group, lotus(pads, -0.2));

  const ways = [];
  for (const z of [3.7, -3.5]) for (const [lo, hi] of [[-44, -6], [6, 44]]) ways.push({ axis: 'x', fixed: z, lo, hi });
  for (const x of [-3.2, 3.2]) ways.push({ axis: 'z', fixed: x, lo: 6, hi: 42 });
  ways.push({ axis: 'x', fixed: 17.5, lo: -40, hi: -6 }, { axis: 'x', fixed: 18, lo: 8, hi: 40 }, { axis: 'x', fixed: -18.6, lo: 6, hi: 46 });

  return {
    plan, group, streets: lane(62, { cars: 2, motos: 7, walkers: 18 }, ways), shadow: 40,
    ground: {
      base,
      surfaces: [tiled(grass, 5, 0x5d6b38), tiled(dirt, 2.2, 0x9a7a55), tiled(flooded, 4, 0x4f4a32)],
      which: (x, z) => (road(x, z) ? 1 : wet(x, z) ? 2 : 0),
      tint: { at: (x, z, y) => smooth(-y + (wave(x * 1.7, z * 1.7) - 0.5) * 0.05, 0.03, 0.22), colour: 0x8a7a58 }, // mud on the banks and bed
      water: [{ level: -0.28, seeds: [-40, 0, 40].map((x) => [x, bank(x)]) }, { level: -0.2, seeds: [[POND.x, POND.z]] }],
    },
    parts: () => footbridge(0, bank(0), wide(0) + 1.9),
    tick: (dt, eye) => plants.tick(eye, 34 + gfx.detail),
    spawn: { x: 5.5, z: -1.2, aimX: 14, aimY: 1.6, aimZ: 10 },
    fences: bounds(62, 12),
  };
}

/** Heights every 1.6 m, flat between them the same way the ground mesh splits its squares, so coarse and fine drawing meet. */
function grid(height) {
  const STEP = 1.6, N = (R * 2) / STEP, S = N + 1, h = new Float32Array(S * S);
  for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) h[i * S + j] = height(-R + j * STEP, -R + i * STEP);
  return (x, z) => {
    const u = THREE.MathUtils.clamp((x + R) / STEP, 0, N - 1e-4), v = THREE.MathUtils.clamp((z + R) / STEP, 0, N - 1e-4), j = Math.floor(u), i = Math.floor(v), a = u - j, b = v - i, k = i * S + j;
    return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + S] - h[k]) * b : h[k + S + 1] + (h[k + S] - h[k + S + 1]) * (1 - a) + (h[k + 1] - h[k + S + 1]) * (1 - b);
  };
}

const noise = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, 0..1. */
function wave(x, z) {
  const j = Math.floor(x), i = Math.floor(z), a = x - j, b = z - i, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return (noise(i, j) * (1 - u) + noise(i, j + 1) * u) * (1 - v) + (noise(i + 1, j) * (1 - u) + noise(i + 1, j + 1) * u) * v;
}

/** A valley with a road along it, wooded slopes either side and houses on levelled ledges. */
function hills({ WALLS, city }) {
  const PADS = [[-18, 13], [9, 16], [34, 14], [-40, -17], [-6, -22], [24, -19], [44, -34], [-30, 34]];
  const smooth = THREE.MathUtils.smoothstep;
  const wild = (x, z) => {
    const rise = smooth(Math.abs(z), 6, 36) * (1 - smooth(Math.max(Math.abs(x), Math.abs(z)), 64, 78));
    return rise * (2 + 8 * wave(x / 23 + 9, z / 23 + 4) + 3 * wave(x / 9, z / 9 + 7) + 0.6 * wave(x / 3.5, z / 3.5));
  };
  const levels = PADS.map(([x, z]) => wild(x, z) * 0.75);
  const shaped = (x, z) => {
    let h = wild(x, z);
    PADS.forEach(([px, pz], i) => { const d = Math.max(Math.abs(x - px) - 1, Math.abs(z - pz)); h += (levels[i] - h) * (1 - smooth(d, 6, 13)); });
    return h;
  };
  const height = grid(shaped), steep = (x, z) => Math.hypot(height(x + 0.8, z) - height(x - 0.8, z), height(x, z + 0.8) - height(x, z - 0.8)) / 1.6;
  const { plan, put, bike, car, drum, random } = planner(WALLS, height);

  const group = new THREE.Group();
  const grass = city('grass', { color: 0xaebb86 }), dirt = surface('ground', 'jpg', { color: 0xb89368, roughness: 1 });
  // the land beyond the square that can be dug
  group.add(sheet(grass, [plane(900, 410, 0, 0, R + 205, 5), plane(900, 410, 0, 0, -R - 205, 5), plane(410, R * 2, R + 205, 0, 0, 5), plane(410, R * 2, -R - 205, 0, 0, 5)]));

  PADS.forEach(([x, z], i) => {
    const face = z > 0 ? 2 : 0, s = z > 0 ? -1 : 1; // the door looks down to the road
    put(i % 3 ? 'cottage' : 'cottageLime', x, z, face);
    if (i % 2) put('haystack', x + 5.6, z - s * 1.4);
    else put('well', x + 5.2, z);
    for (let k = 0; k < 2; k++) put('jar', x - 3.7, z - s * 1.2 + k * 0.9);
    for (let k = -3; k <= 3; k += 2) if (Math.abs(k) > 1) put('fence', x + k + 0.2 * Math.sign(k), z + s * 4.4, 0);
    if (i % 3 === 0) bike(x + 2.7, z + s * 2.9, face === 0 ? 0 : 2);
    if (i % 3 === 1) { drum(x - 4.4, z + 2); drum(x - 4.2, z + 2.7); }
  });
  car(-27, 4.4, 1); car(17, -4.4, 3);
  put('stall', 0, 5.4, 2); put('bench', 4, 5, 2); put('bench', -4, -4.8, 0);
  for (let x = -56; x <= 56; x += 16) put('pole', x, -4.1, 1);

  // woods and rocks wherever there is no house and no road
  const free = (x, z, room) => Math.abs(z) > 6.5 && PADS.every(([px, pz]) => Math.hypot(x - px, z - pz) > room);
  const taken = [];
  const scatter = (name, count, room, apart, sink) => {
    for (let tries = 0, n = 0; n < count && tries < count * 30; tries++) {
      const x = (random() - 0.5) * 128, z = (random() - 0.5) * 120;
      if (!free(x, z, room) || taken.some(([a, b]) => Math.hypot(x - a, z - b) < apart)) continue;
      taken.push([x, z]);
      put(name, x, z, Math.floor(random() * 4), height(x, z) - sink);
      n++;
    }
  };
  scatter('boulder', 14, 9, 7, 0.55);
  scatter('rock', 34, 8, 3, 0.25);
  scatter('pine', 110, 8.5, 3.6, 0.15);
  scatter('tree', 16, 9, 6, 0.1);
  scatter('bush', 80, 6, 2.2, 0.05);
  scatter('bamboo', 9, 9, 6, 0.1);
  scatter('banana', 10, 8, 4, 0.05);
  for (const [x, z] of PADS) for (let k = 0; k < 2; k++) put('banana', x - 2 + k * 3.6, z + (z > 0 ? 4.6 : -4.6), k, height(x, z));
  const grows = (x, z) => Math.abs(z) > 3.6 && PADS.every(([px, pz]) => Math.abs(x - px) > 3.6 || Math.abs(z - pz) > 2.8) && steep(x, z) < 0.85;
  const plants = tufts(meadow(Math.round(8500 * Math.max(0.6, gfx.trees)), 66, grows, height, random));
  group.add(plants.group);

  const ways = [];
  for (const z of [3.6, -3.4]) for (const [lo, hi] of [[-46, -2], [2, 46]]) ways.push({ axis: 'x', fixed: z, lo, hi });
  for (const [x, z] of PADS.slice(0, 6)) ways.push({ axis: 'x', fixed: z + (z > 0 ? -3.2 : 3.2), lo: x - 5, hi: x + 5 });

  const which = (x, z) => (Math.abs(z) < 3.2 ? 1 : 0);
  // rock shows through where it is steep, thinning out at the edges
  const tint = { at: (x, z) => (Math.abs(z) < 3.2 ? 0 : THREE.MathUtils.smoothstep(steep(x, z) + (wave(x / 2.5, z / 2.5) - 0.5) * 0.35, 0.65, 1.15)), colour: 0x8d877d };
  return {
    plan, group, streets: lane(62, { cars: 1, motos: 5, walkers: 12 }, ways), shadow: 44,
    ground: { base: height, full: true, surfaces: [tiled(grass, 5, 0x5d6b38), tiled(dirt, 2.2, 0x9a7a55)], which, tint },
    spawn: { x: -8, z: 1, aimX: 9, aimY: 4, aimZ: 14 },
    fences: bounds(66, 40),
    tick: (dt, eye) => plants.tick(eye, 34 + gfx.detail),
  };
}

export const PLACES = { country, hills };
