// The city: streets, sleeping buildings and cars. One copy of each kind is drawn many times; real parts appear on first contact.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALS, surface, std, def } from './materials.js';
import { vertexColoured } from './wall.js';
import { STRIDE, extremePoints, cells, sortSolid } from './meshcut.js';
import { partGeometry, stockGeometry, standingShape } from './destruction.js';
import { structure, kit, MODELS } from './models.js';
import { rocketMaterials } from './rocketlook.js';
import { turner, DRUM, CONE } from './rocket.js';
import { growWood } from './tree.js';
import { tyreMaterial, wheelOf, wrapTyres, flakes, printMaterial, PLATE, sticker } from './carlook.js';
import { BUILDINGS } from './buildings.js';
import { solidFrom, unpacked, compileAhead } from './room.js';
import { gfx } from './gfx.js';
import { streetKinds, streetPlan, streetLife, townStreets } from './street.js';
import { PLACES, placeKinds } from './places.js';
import { loadPeople } from './people.js';
import { cut } from './terrain.js';

const BLOCK = 38, STREET = 13, PITCH = BLOCK + STREET, KERB = 0.15, HALF = PITCH * 1.5 + STREET / 2;
const PAINTS = [0x9c0a12, 0xdfe1e3, 0x101216, 0x16356e, 0x868c92, 0xd29a0c], WALLS = [0xe9d9a8, 0xb9d3c4, 0xe6b9a0, 0xf0ece2, 0xa9c3d9, 0xd8c7b0, 0xc9d39c];

// car parts: m how it behaves, mass kg, section m2 that has to crack, wall m a bullet meets
const CAR = {
  paint: { m: 'paintRed', mass: 14, section: 0.004, wall: 0.0009 },
  underside: { m: 'steelDark', mass: 180, section: 0.03, wall: 0.003, anchor: true },
  frame: { m: 'steelDark', mass: 120, section: 0.02, wall: 0.003 },
  skirts: { m: 'blackPlastic', mass: 12, section: 0.01, wall: 0.004 }, roof: { m: 'paintBlack', mass: 12, section: 0.002, wall: 0.0009 },
  seats: { m: 'leather', mass: 60, section: 0.05, wall: 0.1 }, dash: { m: 'blackPlastic', mass: 18, section: 0.02, wall: 0.02 }, steering: { m: 'blackPlastic', mass: 6, section: 0.002, wall: 0.01 },
  cabinFloor: { m: 'rubber', mass: 40, section: 0.03, wall: 0.005 }, engineCover: { m: 'steelDark', mass: 30, section: 0.02, wall: 0.003 }, axles: { m: 'steelDark', mass: 60, section: 0.01, wall: 0.03 },
  glass: { m: 'glass', mass: 9, section: 0.02, wall: 0.005 }, headlights: { m: 'headlight', mass: 3, section: 0.003, wall: 0.004 }, taillights: { m: 'tailLight', mass: 3, section: 0.003, wall: 0.004 },
  mirror: { m: 'blackPlastic', mass: 1.2, section: 0.001, wall: 0.004 }, doorPanel: { m: 'blackPlastic', mass: 8, section: 0.006, wall: 0.006 }, rearInner: { m: 'blackPlastic', mass: 14, section: 0.01, wall: 0.006 }, hoodInner: { m: 'steelDark', mass: 12, section: 0.006, wall: 0.001 },
  rim: { m: 'alu', mass: 10, section: 0.004, wall: 0.01 }, brake: { m: 'steelDark', mass: 9, section: 0.004, wall: 0.02 }, tyre: { m: 'rubber', mass: 11, section: 0.006, wall: 0.012 },
  wipers: { m: 'blackPlastic', mass: 1, section: 0.0005, wall: 0.004 }, pedals: { m: 'steelDark', mass: 2, section: 0.001, wall: 0.005 }, plate: { m: 'alu', mass: 0.4, section: 0.0005, wall: 0.001 },
};
const carKind = (name) => CAR[Object.keys(CAR).find((k) => name.startsWith(k))] || CAR.paint;

/** What hides under the hood and the floor: engine, gearbox, battery, radiator, springs, exhaust, tank. */
function machinery() {
  const { parts, box, cyl } = kit();
  const b = (...a) => { box(...a); parts[parts.length - 1].sharp = true; };
  b('alu', 0, 0.42, 1.86, 0.5, 0.24, 0.42); b('steelDark', 0, 0.27, 1.86, 0.44, 0.06, 0.38); b('steelDark', 0, 0.57, 1.86, 0.46, 0.055, 0.2);
  for (let i = 0; i < 4; i++) { cyl('chrome', -0.165 + i * 0.11, 0.61, 1.86, 0.018, 0.05, 'y', 8); cyl('steel', -0.165 + i * 0.11, 0.46, 2.1, 0.02, 0.07, 'z', 8); cyl('steelDark', -0.165 + i * 0.11, 0.46, 1.62, 0.022, 0.08, 'z', 8); }
  cyl('steel', 0.29, 0.42, 1.9, 0.07, 0.05, 'x', 14); cyl('steel', 0.29, 0.54, 1.78, 0.045, 0.05, 'x', 14); b('rubber', 0.3, 0.48, 1.84, 0.02, 0.18, 0.03); // pulleys and belt
  b('blackPlastic', -0.42, 0.5, 1.72, 0.2, 0.18, 0.17); for (const x of [-0.48, -0.36]) cyl('brass', x, 0.605, 1.72, 0.012, 0.03, 'y', 8); // battery
  b('alu', 0, 0.42, 2.24, 0.8, 0.3, 0.05); cyl('blackPlastic', 0.2, 0.42, 2.19, 0.12, 0.03, 'z', 12); cyl('blackPlastic', -0.2, 0.42, 2.19, 0.12, 0.03, 'z', 12); // radiator, fans
  b('white', 0.46, 0.52, 1.7, 0.13, 0.15, 0.13); // washer tank
  b('alu', -0.37, 0.3, 1.88, 0.24, 0.2, 0.3); b('steelDark', 0, 0.26, -1.3, 0.24, 0.2, 0.26); // gearbox, rear motor
  cyl('steelDark', 0.3, 0.075, 0.1, 0.025, 2.9, 'z', 10); cyl('steelDark', 0.3, 0.17, -1.55, 0.09, 0.4, 'z', 12); cyl('steelDark', 0, 0.2, -1.72, 0.03, 0.9, 'x', 10);
  for (const x of [-0.42, 0.42]) { cyl('steel', x, 0.2, -1.84, 0.042, 0.22, 'z', 20); cyl('blackPlastic', x, 0.2, -1.95, 0.036, 0.004, 'z', 20); } // exhaust
  b('steelDark', -0.3, 0.26, -0.85, 0.5, 0.18, 0.4); // tank
  for (const z of [1.48, -1.31]) for (const x of [-0.7, 0.7]) { cyl('steel', x, 0.5, z, 0.018, 0.4, 'y', 8); for (let k = 0; k < 5; k++) cyl('paintYellow', x, 0.4 + k * 0.05, z, 0.05, 0.016, 'y', 10); b('steelDark', x * 0.85, 0.3, z, 0.22, 0.04, 0.08); }
  return parts.map((p) => ({ ...p, inner: true }));
}

let ready;
/** Loads once; later calls return the same city. */
export const loadCity = (renderer, scene, camera) => (ready ??= build(renderer, scene, camera).catch((e) => { ready = null; throw e; }));

async function build(renderer, scene, camera) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [carFile, propFile, people] = await Promise.all([loader.loadAsync('assets/city/car.glb'), loader.loadAsync('assets/city/props.glb'), loadPeople()]);
  const city = (name, extra) => surface('city/' + name, 'webp', extra);
  const brickLike = { sound: 'brick', cut: undefined };
  Object.assign(MATERIALS, rocketMaterials(), {
    stucco: def(city('stucco'), { tile: 2.4, rho: 1500, tough: 9000, hard: 70, burst: 600, bond: 1400, pieces: 7, dust: 0xd9d4c8, ...brickLike, jitter: 0.02 }),
    precast: def(city('precast', { color: 0xc9cbcc }), { tile: 3, rho: 2200, tough: 14000, hard: 130, burst: 1300, bond: 2500, pieces: 6, dust: 0xbab7b0, ...brickLike }),
    facade: def(city('facade', { color: 0xffe6d8 }), { tile: 1.8, rho: 1800, tough: 8000, hard: 90, burst: 700, bond: 1500, pieces: 7, dust: 0xa8674f, ...brickLike, jitter: 0.05 }),
    shutter: def(city('shutter', { metalness: 0.5 }), { tile: 1.6, rho: 700, tough: 5e5, hard: 700, burst: 300, bond: 700, sheet: 0.001, sound: 'metal' }),
    frame: def(std(0x23272b, 0.45, 0.6), { rho: 900, tough: 3e5, hard: 450, burst: 700, bond: 700, sheet: 0.002, sound: 'metal' }),
    barrierRed: def(std(0xc2281c, 0.45), { rho: 90, tough: 30000, hard: 30, burst: 250, bond: 200, pieces: 6 }), barrierWhite: def(std(0xd9dad8, 0.45), { rho: 90, tough: 30000, hard: 30, burst: 250, bond: 200, pieces: 6 }),
    cityGlass: { ...MATERIALS.glass, material: std(0x27363d, 0.05, 0.25, { transparent: true, opacity: 0.74, envMapIntensity: 1.5 }) },
    curtain: def(std(0xcfc8b8, 0.95), { rho: 100, tough: 20000, hard: 5, burst: 60, bond: 20, jitter: 0.12 }),
    floorTile: def(std(0xffffff, 0.3, 0, { map: tiles() }), { tile: 1.2, rho: 2000, tough: 900, hard: 60, burst: 80, bond: 400, sound: 'brick', dust: 0xd8d2c4 }),
    awning: def(std(0x9c2f28, 0.9), { rho: 120, tough: 20000, hard: 6, burst: 60, bond: 120, jitter: 0.25 }),
    sign: def(std(0xffffff, 0.5, 0, { map: signs() }), { rho: 300, tough: 3000, hard: 40, burst: 60, bond: 200, jitter: 0.01 }),
  });

  // ---------- kinds of things ----------
  const kinds = {};
  /** `far`: what is drawn while it sleeps, one geometry per material. */
  const kind = (name, parts, supports = {}, extra = {}) => {
    const bins = new Map(), put = (m, g) => { if (!bins.has(m)) bins.set(m, []); bins.get(m).push(g); };
    const box = new THREE.Box3();
    for (const p of parts) {
      const at = new THREE.Matrix4().compose(new THREE.Vector3(...p.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.r)), new THREE.Vector3(1, 1, 1));
      const g = p.s === 'mesh' ? null : stockGeometry(extra.sharp ? { ...p, sharp: true } : p).clone().applyMatrix4(at); // `sharp`: no rounded edges while it sleeps
      if (g) { g.computeBoundingBox(); if (!p.inner) box.union(g.boundingBox); } else for (const q of p.pts) box.expandByPoint(new THREE.Vector3(...q).applyMatrix4(at));
      if (extra.far || p.inner) continue;
      if (g && p.tint) { // own shade: baked into the corners
        const { material } = MATERIALS[p.m], c = new THREE.Color(p.tint);
                g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
        put(vertexColoured(material), g);
      } else if (g) put(MATERIALS[p.m].material, g);
      else for (const [m, part] of split(p.solid, p.baked)) put(m, part.applyMatrix4(at));
    }
    const far = extra.far || [...bins].map(([material, list]) => ({ material, geometry: mergeGeometries(list) }));
    const { links, grounded } = structure(parts, 0.02);
    kinds[name] = { name, parts, links, grounded, supports, box, far, ...extra };
  };
  for (const [name, make] of Object.entries(BUILDINGS)) {
    const { parts, supports, ladders } = make();
    kind(name, parts, supports, { enter: true, tinted: MATERIALS.stucco.material, ladders, entrance: parts.find((p) => p.door?.key === 'front')?.door });
  }

  const site = MODELS.rocket();
  kind('launch', site.parts, site.supports, { enter: true, coarse: (f, use) => simpler(f.geometry, use === 'shade' ? 0.3 : 0.16), near: 14, ladders: site.ladders });

  /** A mesh from a file as one breakable part. */
  const scan = (node, how, look, change = (list) => list) => {
    node.updateMatrixWorld(true);
    const list = [];
    node.traverse((o) => { if (o.isMesh) list.push(Object.assign(new THREE.Mesh(unpacked(o.geometry), look(o.material)), { matrixWorld: o.matrixWorld })); });
    const materials = [], made = solidFrom(change(list), materials), solid = prune(sortSolid(made.solid), made.centre, how.prune), broken = MATERIALS[how.m].shardMaterial || MATERIALS[how.m].material;
    let hulls;
    const all = [...materials, broken];
    return { s: 'mesh', name: node.name, p: made.centre.toArray(), r: [0, 0, 0], solid, pts: extremePoints(solid), get cells() { return (hulls ??= cells(solid, ...(how.hulls || []))); }, baked: all, loose: all, ...how };
  };

  // cars: every plain colour sits in the vertices, so six materials draw all of it
  const tone = (roughness, metalness, more) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, ...more });
  const look = {
    trim: tone(0.42, 0.1), metal: tone(0.22, 1), rubber: tone(0.85, 0), glass: tone(0.03, 0.3, { color: 0x1c2529, transparent: true, opacity: 0.62, envMapIntensity: 1.6 }),
    head: tone(0.1, 0.2, { emissive: 0xbfd0ff, emissiveIntensity: 0.7 }), tail: tone(0.15, 0.1, { emissive: 0x500004 }),
  };
  const tread = tyreMaterial();
  const print = printMaterial();
  MATERIALS.plate = def(print, { rho: 1200, tough: 2e5, hard: 300, burst: 500, bond: 150, sheet: 0.001, sound: 'metal', jitter: 0.001 });
  const gloss = (color) => flakes(new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.4, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.04 }));
  const inside = std(0x1b1c1e, 0.8, 0.3, { vertexColors: true });
  const near = PAINTS.map(gloss), white = gloss(0xffffff);
  const nodes = [...carFile.scene.children], shell = [];
  const wheels = [], placed = (m) => m.geometry.clone().applyMatrix4(m.matrixWorld), rear = nodes.find((n) => n.name === 'rear');
  rear.updateMatrixWorld(true);
  const tail = [], behind = new THREE.Vector3(0, 0, 1);
  rear.traverse((o) => { if (o.isMesh) tail.push(Object.assign(new THREE.Mesh(unpacked(o.geometry).applyMatrix4(o.matrixWorld), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))); });
  const name = sticker(tail, { o: new THREE.Vector3(0, 0.7, -4), x: new THREE.Vector3(-0.42, 0, 0), y: new THREE.Vector3(0, 0.05, 0), dir: behind, rect: [0.02, 0.13, 0.96, 0.24] });
  for (const n of nodes) {
    if (n.name === 'far') continue;
    const p = scan(n, { hulls: [0.7, 2], ...carKind(n.name) }, (m) => (m.name === 'paint' ? white : look[m.name]), (list) => {
      if (n === rear) return [...list, new THREE.Mesh(name, print)];
      if (!n.name.startsWith('tyre')) return list;
      return list.map((m) => {
        const g = placed(m);
        wheels.push(wheelOf(g));
        return new THREE.Mesh(wrapTyres(g, wheels.slice(-1))[0], tread);
      });
    });
    p.baked = p.loose = [...p.baked.slice(0, -1), inside];
    shell.push(p);
  }
  for (const p of shell) {
    const corner = /^(tyre|rim|brake)(Front|Rear)([LR])$/.exec(p.name);
    if (!corner) continue;
    // `under`: height of its lowest point; `clearance`: how far the floor of the car can come down
    Object.assign(p, { wheel: (corner[2] === 'Rear' ? 2 : 0) + (corner[3] === 'R' ? 1 : 0), under: Math.max(0, p.p[1] + Math.min(...p.pts.map((q) => q[1]))), clearance: 0.13 });
  }
  const farCar = [];
  nodes.find((n) => n.name === 'far').traverse((o) => { if (o.isMesh) farCar.push({ material: o.material.name === 'paint' ? white : look[o.material.name], geometry: unpacked(o.geometry).applyMatrix4(o.matrixWorld) }); });
  for (const f of [...farCar]) if (f.material === look.rubber) {
    const [round, rest] = wrapTyres(f.geometry, wheels);
    f.geometry = rest;
    farCar.push({ material: tread, geometry: round });
  }
  // number plates: the one at the back covers the blank one of the model, the one in front sits on the bumper
  const tags = kit(), nose = new THREE.Raycaster(new THREE.Vector3(0, 0.33, 5), new THREE.Vector3(0, 0, -1)).intersectObjects(farCar.map((f) => new THREE.Mesh(f.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))), false)[0];
  tags.box('plate', 0, 0.33, nose.point.z + 0.012, 0.47, 0.1, 0.006, { uv: PLATE, sharp: true });
  tags.box('plate', 0, 0.315, -1.925, 0.47, 0.1, 0.006, { uv: PLATE, sharp: true, r: [0, Math.PI, 0] });
  farCar.push({ material: print, geometry: mergeGeometries([name.toNonIndexed(), ...tags.parts.map((p) => { const g = partGeometry(p, 1).rotateY(p.r[1]).translate(...p.p); return g.index ? g.toNonIndexed() : g; })]) });
  kind('car', [...shell, ...machinery(), ...tags.parts].map((p) => Object.assign(p, { nested: true, weld: 0.03 })), {}, { far: farCar, tinted: white, paint: true, coarse: (f) => simpler(f.geometry, 0.07) });
  for (const p of kinds.car.parts) p.blows = 'car';

  // street furniture
  const prop = (name) => propFile.scene.children.find((c) => c.name.startsWith(name)), same = (m) => m;
  const planted = (node, scale = 1) => { const b = new THREE.Box3().setFromObject(node), c = b.getCenter(new THREE.Vector3()); node.scale.multiplyScalar(scale); node.position.set(node.position.x - c.x * scale, (node.position.y - b.min.y) * scale, node.position.z - c.z * scale); return node; };
  const single = (name, file, how, scale) => kind(name, [scan(planted(prop(file), scale), how, same)], {}, { coarse: (f) => simpler(f.geometry, 0.05) });
  single('lamp', 'street_lamp_01', { m: 'steelDark', mass: 90, section: 0.0022, wall: 0.005 }, 1.35);
  single('hydrant', 'fire_hydrant', { m: 'steelDark', mass: 70, section: 0.006, wall: 0.03 });
  single('bin', 'metal_trash_can', { m: 'steel', mass: 12, section: 0.002, wall: 0.001, free: true });
  single('cabinet', 'utility_box_02', { m: 'steel', mass: 60, section: 0.004, wall: 0.002 });
  {
    const node = prop('jacaranda_tree'), wood = node.clone(), leaves = node.clone(), T = 0.5, prune = 2.3; // streets keep their trees clear of people's heads
    const root = new THREE.Vector3(0.15, -0.02, -0.55); // where the trunk leaves the ground, in the file
    const only = (o, test) => { const drop = []; o.traverse((m) => m.isMesh && !test(m.material.name) && drop.push(m)); drop.forEach((m) => m.removeFromParent()); o.scale.multiplyScalar(T); o.position.sub(root).multiplyScalar(T); return o; };
    const crown = scan(only(leaves, (n) => /leaves/.test(n)), { m: 'plant', mass: 60, section: 1, wall: 0.05, ghost: true, soft: true, prune, hulls: [3, 2] }, same);
    // the wood of the scan was thinned out to loose splinters: grow new wood into its crown, with the bark of the scan
    let bark;
    wood.traverse((o) => { if (/branches/.test(o.material?.name)) bark = o.material; });
    const green = new THREE.BufferGeometry(), { data } = crown.solid, spots = new Float32Array((data.length / STRIDE) * 3);
    for (let i = 0; i < data.length / STRIDE; i++) for (let a = 0; a < 3; a++) spots[i * 3 + a] = data[i * STRIDE + a] + crown.p[a];
    green.setAttribute('position', new THREE.BufferAttribute(spots, 3));
    const trunk = scan(new THREE.Group().add(new THREE.Mesh(growWood(green), bark)), { m: 'wood', mass: 260, section: 0.05, wall: 0.25, hulls: [1.5, 2] }, same);
    kind('tree', [trunk, crown], {}, { coarse: (f) => (/leaves/.test(f.material.name) ? sparser(f.geometry, 3) : simpler(f.geometry, 0.07)) });
    kinds.tree.box = new THREE.Box3(new THREE.Vector3(-0.35, 0, -0.35), new THREE.Vector3(0.35, 3, 0.35)); // walk and shoot under the crown
  }
  {
    const { parts, box } = kit();
    for (const x of [-0.7, 0.7]) { box('steelDark', x, 0.21, 0, 0.07, 0.42, 0.45, { sharp: true }); box('steelDark', x, 0.66, -0.22, 0.06, 0.5, 0.05, { sharp: true }); }
    for (let i = 0; i < 4; i++) box('wood', 0, 0.445, -0.17 + i * 0.12, 1.8, 0.045, 0.105, { sharp: true });
    for (let i = 0; i < 2; i++) box('wood', 0, 0.62 + i * 0.18, -0.17, 1.8, 0.13, 0.04, { sharp: true });
    kind('bench', parts);
  }

  streetKinds(kind, simpler);
  placeKinds(kind, scan, simpler);
  for (const p of kinds.bike.parts) p.blows = 'bike';
  for (const [name, m] of [['drumRed', 'paintRed'], ['drumBlue', 'pipeBlue']]) { // fuel drums, left about on the pavements
    const { parts, hull } = kit();
    Object.assign(turner(hull)(m, 0, 0, DRUM, { seg: 20, free: true }), { blows: 'drum' });
    kind(name, parts);
  }

  // ---------- plan ----------
  const plan = [], put = (name, x, z, turn = 0, y = KERB, colour) => plan.push({ name, x, y, z, turn, colour });
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, any = (list) => list[Math.floor(random() * list.length)];
  // rows of houses, each row 34 m or less
  const ROWS = [['flats', 'office'], ['tube4', 'tube3', 'tube4', 'flats'], ['office', 'shops'], ['shops', 'tube3', 'tube4', 'tube3'], ['tube3', 'office', 'tube4', 'tube3'], ['flats', 'shops']];
  let row = 0;
  for (let bx = -1; bx <= 1; bx++) for (let bz = -1; bz <= 1; bz++) {
    const X = bx * PITCH, Z = bz * PITCH;
    if (bx || bz) for (const s of [1, -1]) {
      const names = ROWS[row++ % ROWS.length], wide = names.map((n) => kinds[n].box.max.x - kinds[n].box.min.x), total = wide.reduce((a, b) => a + b, 0) + (names.length - 1) * 0.3;
      let x = X - total / 2;
      names.forEach((n, i) => {
        const depth = n === 'office' ? 14 : n === 'flats' ? 11 : n === 'shops' ? 10 : 12;
        put(n, x + wide[i] / 2, Z + s * (BLOCK / 2 - 3.1 - depth / 2), s > 0 ? 0 : 2, KERB, any(WALLS));
        x += wide[i] + 0.3;
      });
    }
    const e = BLOCK / 2 - 0.7;
    for (const s of [1, -1]) {
      for (const t of [-15, 0, 15]) put('lamp', X + t, Z + s * e, s > 0 ? 0 : 2);
      for (const t of [-8, 8]) put('tree', X + t + random(), Z + s * (e - 0.3), any([0, 1, 2, 3]));
      put('hydrant', X + s * 12, Z + s * e, any([0, 1, 2, 3])); put('bin', X - s * 9.6, Z + s * (e - 0.1), 0); put('cabinet', X + s * 6.2, Z + s * (e - 0.1), s > 0 ? 0 : 2);
      put('bench', X - s * 11.8, Z + s * (e - 0.4), s > 0 ? 0 : 2);
      put('tree', X + s * (e - 0.3), Z + 6 * s, any([0, 1, 2, 3]));
      if (bx || bz) for (const [i, [u, v]] of [[0, 0], [0.66, 0.05], [0.31, -0.57], [1.35, -0.1]].entries()) put((i + bx + bz) % 2 ? 'drumRed' : 'drumBlue', X + s * (9.4 + u), Z + s * (e - 0.15 + v));
    }
  }
  put('launch', 0, 0); // the square in the middle
  streetPlan(put, random, BLOCK, PITCH, KERB);
  // cars along the kerbs and a few in the lanes
  const spots = [];
  for (const k of [-1.5, -0.5, 0.5, 1.5]) for (let u = -70; u <= 70; u += 7.5) for (const s of [1, -1]) {
    if (Math.abs((((u + PITCH * 1.5) % PITCH) + PITCH) % PITCH) < 11 || Math.abs((((u + PITCH * 1.5) % PITCH) + PITCH) % PITCH - PITCH) < 11) continue; // keep crossings free
    spots.push([k, u, s]);
  }
  for (const [k, u, s] of spots) {
    const chance = random(), lane = k * PITCH + s * (STREET / 2 - 1.4), colour = Math.floor(random() * PAINTS.length);
    if (chance < 0.2) put('car', u, lane, s > 0 ? 1 : 3, 0, colour);
    else if (chance < 0.3) put('car', lane, u, s > 0 ? 0 : 2, 0, colour);
  }

  // ---------- ground and skyline ----------
  const shellGroup = new THREE.Group();
  const flat = (w, d, x, z, y, material, tile) => {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile);
    return { material, geometry: g.toNonIndexed() };
  };
  const asphalt = city('asphalt', { color: 0xb4b4b8 }), pave = city('pave'), grass = city('grass', { color: 0xb8c49a }), line = std(0xd6d6d0, 0.8, 0, { polygonOffset: true, polygonOffsetFactor: -2 }), stone = std(0x9a9a97, 0.85);
  for (const m of [asphalt, pave, grass, line, stone]) cut(m); // holes show through what the ground is drawn with
  // blocks stand a kerb above the road; a hole goes down through either
  const paved = (x, z) => [-1, 0, 1].some((b) => Math.abs(x - b * PITCH) < BLOCK / 2 + 0.15) && [-1, 0, 1].some((b) => Math.abs(z - b * PITCH) < BLOCK / 2 + 0.15);
  const tiled = (material, tile, tone) => ({ material, uv: (x, z) => [x / tile, -z / tile], tone });
  const earth = { base: (x, z) => (paved(x, z) ? KERB : 0), surfaces: [tiled(asphalt, 4.5, 0x46474a), tiled(pave, 3, 0x9c968c)], which: (x, z) => (paved(x, z) ? 1 : 0) };
  const sheets = [flat(640, 640, 0, 0, 0, asphalt, 4.5)];
  for (let bx = -1; bx <= 1; bx++) for (let bz = -1; bz <= 1; bz++) {
    const X = bx * PITCH, Z = bz * PITCH;
    sheets.push(flat(BLOCK, BLOCK, X, Z, KERB, pave, 3));
    if (!bx && !bz) for (const [w, d, x, z] of [[2.6, 31, -15.7, 0], [2.6, 31, 15.7, 0], [28.8, 1.4, 0, -14.9], [28.8, 1.4, 0, 14.9]]) sheets.push(flat(w, d, x, z, KERB + 0.012, grass, 5));
    for (const [w, d, x, z] of [[BLOCK + 0.3, 0.16, 0, BLOCK / 2 + 0.07], [BLOCK + 0.3, 0.16, 0, -BLOCK / 2 - 0.07], [0.16, BLOCK, BLOCK / 2 + 0.07, 0], [0.16, BLOCK, -BLOCK / 2 - 0.07, 0]]) sheets.push({ material: stone, geometry: new THREE.BoxGeometry(w, KERB * 2 + 0.01, d).translate(X + x, 0, Z + z).toNonIndexed() });
  }
  for (const k of [-1.5, -0.5, 0.5, 1.5]) for (let u = -HALF; u < HALF; u += 5) {
    const inCross = [-1.5, -0.5, 0.5, 1.5].some((c) => Math.abs(u + 1.2 - c * PITCH) < STREET / 2 + 4);
    if (inCross) continue;
    sheets.push(flat(2.4, 0.14, u + 1.2, k * PITCH, 0.006, line, 1), flat(0.14, 2.4, k * PITCH, u + 1.2, 0.006, line, 1));
  }
  for (const a of [-1.5, -0.5, 0.5, 1.5]) for (const b of [-1.5, -0.5, 0.5, 1.5]) for (const s of [1, -1]) for (let i = 0; i < 9; i++) {
    const o = -STREET / 2 + 1.3 + i * 1.3;
    sheets.push(flat(0.55, 2.6, a * PITCH + o, b * PITCH + s * (STREET / 2 + 1.9), 0.006, line, 1), flat(2.6, 0.55, a * PITCH + s * (STREET / 2 + 1.9), b * PITCH + o, 0.006, line, 1));
  }
  const merge = new Map();
  for (const { material, geometry } of sheets) { if (!merge.has(material)) merge.set(material, []); merge.get(material).push(geometry); }
  for (const [m, list] of merge) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.receiveShadow = true; shellGroup.add(mesh); }
  // houses beyond the edge of the map are only a backdrop
  const tower = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), sky = new THREE.InstancedMesh(tower, std(0xffffff, 0.7, 0.1, { map: windows() }), 64), m4 = new THREE.Matrix4();
  for (let i = 0; i < 64; i++) {
    const side = i % 4, u = -110 + ((i >> 2) / 15) * 220, out = HALF + 14 + random() * 22, [x, z] = [[u, out], [u, -out], [out, u], [-out, u]][side];
    sky.setMatrixAt(i, m4.makeScale(12 + random() * 7, 12 + random() * 26, 12 + random() * 7).setPosition(x, 0, z));
    sky.setColorAt(i, new THREE.Color(any(WALLS)).lerp(new THREE.Color(0x9aa3aa), random()));
  }
  shellGroup.add(sky);
  shellGroup.visible = false;
  scene.add(shellGroup);
  // the car's test ground: a parking lot
  const lot = new THREE.Group();
  {
    const lines = [], L = 34;
    for (let k = -5; k <= 5; k++) lines.push(flat(5.6, 0.12, 0, k * 2.8 + 1.4, 0.006, line, 1), flat(5.6, 0.12, 17, k * 2.8 + 1.4, 0.006, line, 1));
    for (const x of [-2.8, 14.2]) lines.push(flat(0.12, 30.9, x, 0, 0.006, line, 1));
    for (const [material, list] of [[asphalt, [flat(L * 2, L * 2, 0, 0, 0, asphalt, 4.5)]], [line, lines], [grass, [[400, 366, 0, L + 183], [400, 366, 0, -L - 183], [366, L * 2, L + 183, 0], [366, L * 2, -L - 183, 0]].map(([w, d, x, z]) => flat(w * (w === 400 ? 2 : 1), d, x, z, 0, grass, 5))],
      [stone, [[L * 2 + 0.4, 0.2, 0, L + 0.1], [L * 2 + 0.4, 0.2, 0, -L - 0.1], [0.2, L * 2, L + 0.1, 0], [0.2, L * 2, -L - 0.1, 0]].map(([w, d, x, z]) => ({ geometry: new THREE.BoxGeometry(w, 0.24, d).translate(x, 0, z).toNonIndexed() }))]]) {
      const mesh = new THREE.Mesh(mergeGeometries(list.map((f) => f.geometry)), material);
      mesh.receiveShadow = true;
      lot.add(mesh);
    }
  }
  lot.visible = false;
  scene.add(lot);
  /** Things on the lot that break too. */
  const clutter = () => {
    const { parts, box, hull, cyl } = kit(), turned = turner(hull);
    for (let k = -4; k <= 4; k++) for (const x of [2.95, 19.95]) if (k || x > 9) box('concrete', x, 0.07, k * 2.8, 0.18, 0.14, 1.8, { round: 0.03 });
    for (const [x, z] of [[-3.6, 2], [-3.6, -2], [-4.4, 3.4], [-4.6, -3.3], [5.2, 3.6], [5.4, -3.5]]) turned('cone', x, z, CONE, { seg: 20, free: true });
    for (const [x, z, y, m] of [[6.6, -5.6, 0, 'pipeBlue'], [7.25, -5.5, 0, 'paintRed'], [6.95, -6.15, 0, 'pipeBlue'], [6.93, -5.75, 0.885, 'pipeBlue'], [7.7, -6.1, 0, 'pipeBlue']]) Object.assign(turned(m, x, z, DRUM.map(([r, h]) => [r, h + y]), { seg: 24, free: true }), { blows: 'drum', blowsId: `drum ${x} ${z} ${y}` });
    for (const s of [0, 1, 2]) { // water-filled road barriers
      const z = 5.8, x = -2.2 + s * 2.06;
      hull(s % 2 ? 'barrierWhite' : 'barrierRed', [-0.98, 0.98].flatMap((u) => [[-0.24, 0], [0.24, 0], [0.24, 0.16], [-0.24, 0.16], [0.1, 0.42], [-0.1, 0.42], [0.08, 0.86], [-0.08, 0.86]].map(([w, y]) => [x + u, y, z + w])), { free: true });
    }
    cyl('steelDark', 11, 2.6, -7.2, 0.07, 5.2, 'y', 14); box('steelDark', 11, 0.12, -7.2, 0.4, 0.24, 0.4); box('steelDark', 10.4, 5.2, -7.2, 1.3, 0.08, 0.12); box('lamp', 9.95, 5.14, -7.2, 0.5, 0.05, 0.2);
    return parts;
  };

  // ---------- sleeping copies ----------
  // Each kind is drawn up to three times: close by in full, further away simplified, and simplified again for the shadow map.
  // Every list only holds what that pass can see, so what is behind the player costs nothing.
  const fill = (meshes, chosen) => {
    for (const mesh of meshes) {
      chosen.forEach((p, i) => { mesh.setMatrixAt(i, p.at); if (mesh.userData.tinted) mesh.setColorAt(i, p.tint); });
      mesh.count = mesh.userData.count = chosen.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
  let changed = true;

  let copies = 0; // every placed copy has its own ladders, so breaking one ladder does not stop the next
  const objectOf = (p) => {
    const k = kinds[p.name], q = new THREE.Quaternion(), placed = () => p.at ?? new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.turn * Math.PI) / 2), new THREE.Vector3(1, 1, 1));
    const uid = '#' + ++copies, obj = {
      name: p.name, enter: k.enter, count: k.parts.length, box: k.box.clone().applyMatrix4(placed()),
      entrance: k.entrance && new THREE.Vector3(k.entrance.x, 0, k.entrance.z).applyMatrix4(placed()),
      show(on) { p.on = on; changed = true; },
      /** Ladders where this copy stands: the climbing plane, the heights, and the part that holds them. */
      get ladders() {
        const at = placed(), dir = new THREE.Vector3();
        return (k.ladders || []).map((l) => {
          const lo = new THREE.Vector3(l.x, l.bottom, l.z).applyMatrix4(at), hi = new THREE.Vector3(l.x, l.top, l.z).applyMatrix4(at), out = dir.set(Math.sin(l.yaw), 0, Math.cos(l.yaw)).transformDirection(at);
          return { x: lo.x, z: lo.z, yaw: Math.atan2(out.x, out.z), bottom: lo.y, top: hi.y, hold: l.hold + uid, owner: obj };
        });
      },
      unpack() {
        const at = p.lie ? p.lie(placed()) : placed(), id = '#' + this.id, v = new THREE.Vector3(), e = new THREE.Euler(), r = new THREE.Quaternion();
        q.setFromRotationMatrix(at); // where it is now: what drives has moved
        const swap = (list) => (k.paint ? list.map((m) => (m === white ? near[p.colour] : m)) : list);
        const parts = k.parts.map((part) => {
          const own = Object.create(part);
          own.p = v.set(...part.p).applyMatrix4(at).toArray();
          e.setFromQuaternion(r.copy(q).multiply(new THREE.Quaternion().setFromEuler(e.set(...part.r))));
          own.r = [e.x, e.y, e.z];
          if (part.bear) own.bear = part.bear + id;
          if (part.hold) own.hold = part.hold + uid;
          if (part.door) { v.set(part.door.x, 0, part.door.z).applyMatrix4(at); own.door = { key: part.door.key + uid, x: v.x, z: v.z }; }
          if (part.m === 'stucco' || part.coat) own.tint = p.colour;
          if (part.s === 'mesh') { own.baked = swap(part.baked); own.loose = swap(part.loose); }
          return own;
        });
        const supports = {};
        for (const [name, s] of Object.entries(k.supports)) { v.set(s.x, 0, s.z).applyMatrix4(at); supports[name + id] = { ...s, x: v.x, z: v.z, owner: this }; }
        return { parts, links: k.links, grounded: k.grounded, supports };
      },
    };
    return obj;
  };
  const paints = PAINTS.map((c) => new THREE.Color(c));
  /**
   * A laid out place: its copies asleep, what draws them (into `group`) and, where `streets` says so, what moves in it.
   * `plan` lists what stands where, as `put` writes it.
   */
  const stage = (plan, group, streets) => {
    const byKind = new Map(), drawn = [];
    for (const p of plan) { if (!byKind.has(p.name)) byKind.set(p.name, []); byKind.get(p.name).push(p); }
    for (const [name, list] of byKind) {
      const k = kinds[name], of = (thin, use) => k.far.map((f) => {
        const mesh = new THREE.InstancedMesh(thin && k.coarse ? k.coarse(f, use) : f.geometry, f.material, list.length);
        mesh.frustumCulled = false; // sorted out by cull()
        mesh.castShadow = use === 'shade';
        mesh.receiveShadow = true;
        mesh.count = 0;
        mesh.userData.tinted = f.material === k.tinted;
        if (mesh.userData.tinted) for (let i = 0; i < list.length; i++) mesh.setColorAt(i, new THREE.Color(1, 1, 1));
        if (use === 'shade') { mesh.onBeforeShadow = () => { mesh.count = mesh.userData.count; }; mesh.onBeforeRender = () => { mesh.count = 0; }; }
        group.add(mesh);
        return mesh;
      }).filter((m) => use !== 'shade' || !m.material.transparent || (group.remove(m), false));
      drawn.push({ k, list, close: of(false, 'close'), distant: k.coarse && of(true, 'distant'), shade: of(true, 'shade') });
      const ball = k.box.getBoundingSphere(new THREE.Sphere());
      if (name === 'tree') ball.set(new THREE.Vector3(0, 5, 0), 7.5); // its box is only the trunk
      if (k.ball) ball.set(new THREE.Vector3(0, k.ball[0], 0), k.ball[1]);
      for (const p of list) {
        p.at = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.turn * Math.PI) / 2), new THREE.Vector3(1, 1, 1));
        p.ball = ball.clone().applyMatrix4(p.at);
        p.tint = new THREE.Color(k.paint ? PAINTS[p.colour] : p.colour);
      }
    }
    const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), last = new THREE.Matrix4(), lit = new THREE.Vector3(NaN);
    let lastDetail = 0;
    /** Choose what each pass draws. `sun`: centre of the shadow map, `reach`: its half width. */
    const cull = (camera, sun, reach) => {
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const moved = !view.equals(last) || lastDetail !== gfx.detail;
      if (moved || changed) {
        last.copy(view);
        lastDetail = gfx.detail;
        frustum.setFromProjectionMatrix(view);
        const eye = camera.position;
        for (const d of drawn) {
          const near = [], far = [];
          for (const p of d.list) if (p.on && frustum.intersectsSphere(p.ball)) (d.distant && Math.hypot(p.x - eye.x, p.z - eye.z) - (d.k.near ?? p.ball.radius) > gfx.detail ? far : near).push(p);
          fill(d.close, near);
          if (d.distant) fill(d.distant, far);
        }
      }
      if (changed || !lit.equals(sun)) {
        lit.copy(sun);
        // a tall house further out still throws its shadow in
        for (const d of drawn) fill(d.shade, d.list.filter((p) => p.on && Math.hypot(p.ball.center.x - sun.x, p.ball.center.z - sun.z) < reach * 1.42 + p.ball.radius));
      }
      changed = false;
    };
    const objects = plan.map(objectOf);
    const life = streets && streetLife({ kinds, objects, plan, objectOf, group, paints, people, ...streets });
    return { group, objects, life, cull, wake() { changed = true; } };
  };
  const town = stage(plan, shellGroup, townStreets(PITCH, HALF, BLOCK));
  // the other places, laid out from the same kinds of things
  const places = { city: town };
  for (const [name, make] of Object.entries(PLACES)) {
    const place = make({ kinds, WALLS, city, scene });
    places[name] = { ...stage(place.plan, place.group, place.streets), ...place };
    places[name].group.visible = false;
    scene.add(place.group);
  }
  // collision shapes are slow to work out: do it between frames, before the first car is hit
  (async () => {
    for (const k of Object.values(kinds)) for (const p of k.parts) if (p.solid) { await new Promise((r) => setTimeout(r, 20)); standingShape(p.solid, p.pts, p.weld); p.cells; }
  })();
  let current = town;
  const show = (on, place = 'city') => {
    for (const [name, p] of Object.entries(places)) p.group.visible = on && name === place;
    lot.visible = on && place === 'car';
    if (places[place]) { current = places[place]; current.wake(); }
  };

  // shaders for everything that can appear, before the first frame
  const warm = new THREE.Group(), tiny = partGeometry({ s: 'box', m: 'steel', size: [0.01, 0.01, 0.01], sharp: true }, 1);
  const coloured = tiny.clone().setAttribute('color', tiny.attributes.normal);
  const add = (o) => warm.add(Object.assign(o, { castShadow: true, receiveShadow: true, frustumCulled: false }));
  for (const name of new Set([...Object.keys(rocketMaterials()), ...Object.keys(MATERIALS)])) {
    const b = new THREE.BatchedMesh(1, 36, 0, MATERIALS[name].material);
    b.setColorAt(b.addInstance(b.addGeometry(tiny)), new THREE.Color(1, 1, 1));
    add(b); add(new THREE.Mesh(tiny, MATERIALS[name].material));
    add(new THREE.Mesh(coloured, vertexColoured(MATERIALS[name].material))); // welded walls
    if (MATERIALS[name].shardMaterial) add(new THREE.Mesh(tiny, MATERIALS[name].shardMaterial));
  }
  for (const m of new Set([...kinds.car.parts, ...kinds.tree.parts, ...kinds.lamp.parts, ...kinds.hydrant.parts].flatMap((p) => p.loose || []).concat(near))) add(new THREE.Mesh(tiny.clone().setAttribute('color', tiny.attributes.normal), m));
  for (const side of [THREE.FrontSide, THREE.DoubleSide]) add(new THREE.Mesh(tiny, new THREE.MeshStandardMaterial({ side }))); // handles and other plain parts
  for (const p of Object.values(places)) p.group.visible = true;
  lot.visible = true;
  scene.add(warm);

  /** A place with what takes part at this quality: fewer cars and trees on a weaker machine. */
  const take = (place) => {
    const { objects, life } = places[place];
    const of = (name) => objects.filter((o) => o.name === name), thin = (list, share) => list.filter((_, i) => i % 10 >= share * 10);
    const skip = new Set([...thin(of('car'), gfx.cars), ...thin(of('bike'), gfx.cars), ...['tree', 'pine', 'bamboo', 'palm', 'banana', 'bush'].flatMap((n) => thin(of(n), gfx.trees))]);
    objects.forEach((o) => o.show(!skip.has(o)));
    const driving = life ? life.reset() : [];
    return { objects: [...objects.filter((o) => !skip.has(o)), ...driving], ladders: objects.flatMap((o) => o.ladders) };
  };

  return {
    show,
    cull(camera, sun, reach) { current.cull(camera, sun, reach); },
    /** Once a frame out of doors: traffic drives, wires follow their poles. */
    update(dt, world, eye) {
      current.life?.update(dt, world, eye);
      current.tick?.(dt, eye);
    },
    async compile() { await compileAhead(renderer, scene, camera); scene.remove(warm); },
    model(name = 'city') {
      const { objects, ladders } = take(name);
      if (name !== 'city') {
        const { ground, spawn, fences, shadow, parts } = places[name];
        return { parts: parts?.() ?? [], supports: {}, objects, ladders, ground, spawn, fences, shadow, scale: 1, follow: true };
      }
      return {
        parts: [], objects, ladders, ground: earth, scale: 1, shadow: 46, follow: true,
        spawn: { x: PITCH - BLOCK / 2 + 1.6, z: 14, aimX: 0, aimY: 13, aimZ: 0 }, // on the pavement, out of the traffic
        vents: site.vents.map(([x, y, z]) => [x, y + KERB, z]),
        fences: [[HALF, 0], [-HALF, 0], [0, HALF], [0, -HALF]].map(([x, z]) => ({ at: [x, 5, z], half: [x ? 0.5 : HALF, 5, z ? 0.5 : HALF] })),
      };
    },
    /** One car on the test ground. */
    car() {
      const own = { slot: 0, name: 'car', x: 0, y: 0, z: 0, turn: 1, colour: 0 }, { parts } = Object.assign(objectOf(own), { id: 0 }).unpack();
      return { parts: [...parts, ...clutter()], ground: { surfaces: [tiled(asphalt, 4.5, 0x46474a)] }, scale: 1, spawn: { x: 4.1, z: 3.5, aimY: 0.55 }, shadow: 10 };
    },
  };
}

/** For things far away: corners closer than `grid` become one, triangles that vanish are dropped. Looks the same once `grid` is a pixel. */
function simpler(geometry, grid) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, pos = g.attributes.position, spots = new Map(), at = new Int32Array(pos.count), keep = [], seen = new Set();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) / grid)},${Math.round(pos.getY(i) / grid)},${Math.round(pos.getZ(i) / grid)}`;
    if (!spots.has(key)) spots.set(key, i);
    at[i] = spots.get(key);
  }
  for (let i = 0; i < pos.count; i += 3) {
    const t = [at[i], at[i + 1], at[i + 2]];
    if (t[0] === t[1] || t[1] === t[2] || t[2] === t[0]) continue;
    const key = [...t].sort((a, b) => a - b).join();
    if (!seen.has(key)) { seen.add(key); keep.push(i, i + 1, i + 2); }
  }
  return pick(g, keep, (i, v) => v.fromBufferAttribute(pos, at[i]));
}

/** Foliage: one triangle in `n`, each larger, so the crown stays as full. */
function sparser(geometry, n) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, pos = g.attributes.position, keep = [], c = new THREE.Vector3(), q = new THREE.Vector3(), k = Math.sqrt(n);
  for (let i = 0; i < pos.count; i += 3 * n) keep.push(i, i + 1, i + 2);
  return pick(g, keep, (i, v) => {
    const t = i - (i % 3);
    c.set(0, 0, 0);
    for (let a = 0; a < 3; a++) c.add(q.fromBufferAttribute(pos, t + a));
    return v.fromBufferAttribute(pos, i).sub(c.multiplyScalar(1 / 3)).multiplyScalar(k).add(c);
  });
}
function pick(g, keep, place) {
  const out = new THREE.BufferGeometry(), v = new THREE.Vector3();
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize, d = new Float32Array(keep.length * n);
    keep.forEach((i, o) => { if (name === 'position') place(i, v).toArray(d, o * 3); else for (let c = 0; c < n; c++) d[o * n + c] = a.getComponent(i, c); });
    out.setAttribute(name, new THREE.BufferAttribute(d, n));
  }
  return out;
}

/** Cut away what hangs lower than `height`, except around the trunk. */
function prune(solid, centre, height) {
  if (!height) return solid;
  const T = STRIDE * 3, d = solid.data, keep = solid.mat.map((_, t) => t).filter((t) => {
    let low = Infinity, out = 0;
    for (let v = 0; v < 3; v++) { const o = t * T + v * STRIDE; low = Math.min(low, d[o + 1] + centre.y); out = Math.max(out, Math.hypot(d[o] + centre.x, d[o + 2] + centre.z)); }
    return low > height || out < 0.8;
  }), data = new Float32Array(keep.length * T);
  keep.forEach((t, i) => data.set(d.subarray(t * T, t * T + T), i * T));
  return { data, mat: keep.map((t) => solid.mat[t]) };
}

/** One drawable geometry per material of a scanned solid. */
function split(solid, materials) {
  const T = STRIDE * 3, out = [];
  for (let from = 0, t = 0; t < solid.mat.length; t++) if (solid.mat[t + 1] !== solid.mat[t]) {
    const d = solid.data, n = (t + 1 - from) * 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const o = from * T + i * STRIDE; for (let a = 0; a < 3; a++) { pos[i * 3 + a] = d[o + a]; nor[i * 3 + a] = d[o + 3 + a]; } uv[i * 2] = d[o + 6]; uv[i * 2 + 1] = d[o + 7]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.push([materials[solid.mat[t]], g]);
    from = t + 1;
  }
  return out;
}

function picture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Floor tiles, four to a picture, with their joints. */
const tiles = () => {
  const t = picture(256, 256, (g) => {
    g.fillStyle = '#8f887b';
    g.fillRect(0, 0, 256, 256);
    ['#d3c8b5', '#cabfac', '#cfc4b1', '#d7cdbb'].forEach((shade, i) => {
      g.fillStyle = shade;
      g.fillRect((i % 2) * 128 + 2, (i >> 1) * 128 + 2, 124, 124);
    });
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const signs = () => picture(1024, 1024, (g) => {
  [['PHỞ BÒ', '#8f1d18', '#ffe9b8'], ['CÀ PHÊ', '#2d1f16', '#f1e3cf'], ['TẠP HOÁ', '#14508c', '#ffffff'], ['NHÀ THUỐC', '#e9f1ea', '#11713a'], ['SỬA XE', '#d9a514', '#1a1a1a'], ['BÁNH MÌ', '#c4541c', '#fff4dc']].forEach(([t, back, ink], i) => {
    const y = 1024 - ((i + 1) * 1024) / 6;
    g.fillStyle = back; g.fillRect(0, y, 1024, 171);
    g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(14, y + 13, 996, 145);
    g.fillStyle = ink; g.font = '800 112px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 512, y + 90);
  });
});
const windows = () => picture(256, 512, (g) => {
  g.fillStyle = '#d5d3cd'; g.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { g.fillStyle = `hsl(205 18% ${22 + Math.random() * 20}%)`; g.fillRect(12 + x * 49, 16 + y * 62, 32, 38); g.fillStyle = '#a9a7a1'; g.fillRect(8 + x * 49, 55 + y * 62, 40, 4); }
});
