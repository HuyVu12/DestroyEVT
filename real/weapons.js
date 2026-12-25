// First-person weapon models. Barrels point to -z; `muzzle` is where shots leave the model.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { arsenal } from './arsenal.js';
import { relicModels } from './relics.js';
import { guns2Models } from './guns2.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cloth = (name, repeat, color) => {
  const t = new THREE.TextureLoader().load(`assets/${name}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
// worn like service weapons: scratches in the finish, grain in the wood
const worn = (color, roughness, metalness) => Object.assign(std(color, roughness, metalness), { roughnessMap: cloth('metal_rough.jpg', [1, 2]), normalMap: cloth('metal_nor.jpg', [1, 2]), normalScale: new THREE.Vector2(0.35, 0.35) });
const gunmetal = worn(0x34373c, 0.62, 0.85);
const blued = worn(0x1d1f24, 0.5, 0.9);
const steel = worn(0x8a9099, 0.6, 0.9);
const polymer = std(0x1a1b1e, 0.6, 0.1);
const walnut = Object.assign(std(0xb07a4c, 0.7), { map: cloth('wood_col.jpg', [0.35, 1], true), roughnessMap: cloth('wood_rough.jpg', [0.35, 1]), normalMap: cloth('wood_nor.jpg', [0.35, 1]) });
const olive = worn(0x46512f, 0.9, 0.15);
const brass = std(0xc9963e, 0.25, 1);
const glove = Object.assign(std(0x2e2620, 0.62), { normalMap: cloth('room/wall_nor.webp', [3, 3]) });
const sleeve = Object.assign(std(0x59604c, 1), { map: cloth('room/rug_col.webp', [3, 4], true), normalMap: cloth('room/rug_nor.webp', [3, 4]), side: THREE.DoubleSide });
/** Support hand under a barrel: palm up, thumb forward, elbow low and to the left. */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const palmUp = new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, -1), V(-1, 0, 0)).premultiply(new THREE.Matrix4().makeRotationY(0.6));
const UNDER = (r) => ({ r, left: true, turn: palmUp, arm: [-0.35, -0.75, 0.8] });

function add(g, mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
const box = (g, mat, x, y, z, w, h, d, rx, ry, rz) =>
  add(g, mat, new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d, 0.04) * 0.16), x, y, z, rx, ry, rz);
/** Cylinder along z. */
const tube = (g, mat, x, y, z, r, len, r2 = r) =>
  add(g, mat, new THREE.CylinderGeometry(r, r2, len, 20), x, y, z, -Math.PI / 2);

const glb = {};
let handParts;

/** Curl the open hand around a bar of radius `r` that runs through the palm, and freeze it. */
function posedHand(r, trigger) {
  const key = `${r}|${trigger}`;
  if (posedHand[key]) return posedHand[key];
  const root = glb.hand.scene, skin = handParts.skin;
  // a thicker grip leaves the fingers more open
  const open = THREE.MathUtils.clamp((r - 0.014) / 0.024, 0, 1);
  const bend = [1.15 - open * 0.4, 1.35 - open * 0.45, 0.8 - open * 0.25];
  const fingers = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
  const chains = fingers.map((f, i) => [['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((n) => `${f}-${n}`),
    trigger && i === 0 ? [0.25, 0.75, 0.35] : bend, new THREE.Vector3(0, 0, -1)]);
  chains.push([['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'], [0.25, 0.25 - open * 0.1, 0.35], new THREE.Vector3(-0.35, -0.75, 0.2).normalize()]);
  for (const [name, m] of handParts.rest) { const b = root.getObjectByName(name); m.decompose(b.position, b.quaternion, b.scale); }
  // joints are siblings, so bending one moves the rest of its chain by hand
  const q = new THREE.Quaternion();
  for (const [names, angles, axis] of chains) angles.forEach((a, i) => {
    const pivot = root.getObjectByName(names[i]).position.clone();
    q.setFromAxisAngle(axis, a);
    for (const n of names.slice(i)) {
      const b = root.getObjectByName(n);
      b.position.sub(pivot).applyQuaternion(q).add(pivot);
      b.quaternion.premultiply(q);
    }
  });
  root.updateMatrixWorld(true);
  skin.skeleton.update();
  const geo = skin.geometry.clone(), at = geo.attributes.position, v = new THREE.Vector3();
  const out = new Float32Array(at.count * 3);
  // the grip runs through (GRIP.x - r, GRIP.y, GRIP.z); -y (fingers) turns to -z, the thumb side to +y
  for (let i = 0; i < at.count; i++) {
    skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
    v.set(v.x - (0.021 - r), v.y + 0.036, v.z - 0.008);
    out.set([v.x, -v.z, v.y], i * 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  for (const n of ['skinIndex', 'skinWeight']) geo.deleteAttribute(n);
  geo.computeVertexNormals();
  return (posedHand[key] = geo);
}

function mirrored(geo) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, ix = g.index;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); }
  return g;
}

/**
 * Gloved hand closed around a grip through (x, y, z). `turn` (Euler angles or a matrix) starts from an upright grip with
 * the fingers pointing forward; `arm` is where the forearm goes, in weapon space.
 */
function hand(g, x, y, z, { r = 0.02, left = false, trigger = false, turn = [0, 0, 0], arm = [left ? -0.25 : 0.2, -0.45, 1] } = {}) {
  const h = new THREE.Group(), geo = posedHand(r, trigger);
  h.position.set(x, y, z);
  h.add(new THREE.Mesh(left ? mirrored(geo) : geo, glove));
  if (turn.isMatrix4) h.quaternion.setFromRotationMatrix(turn); else h.rotation.set(...turn);
  g.add(h);
  h.updateMatrix();
  const wrist = new THREE.Vector3((left ? -1 : 1) * (0.012 + r), -0.004, 0.098).applyMatrix4(h.matrix);
  const dir = new THREE.Vector3(...arm).normalize(), up = new THREE.Vector3(0, 1, 0);
  const limb = (mat, from, len, r1, r2) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 28, 6), mat);
    m.position.copy(wrist).addScaledVector(dir, from + len / 2);
    m.quaternion.setFromUnitVectors(up, dir);
    m.scale.x = 1.12;
    g.add(m);
  };
  limb(glove, -0.02, 0.06, 0.029, 0.034);
  limb(sleeve, 0.02, 0.022, 0.04, 0.042);
  limb(sleeve, 0.03, 0.45, 0.039, 0.062);
}

/** Scanned gun or tool with its long axis turned to -z. */
function scan(name) {
  const g = glb[name].scene.clone();
  g.rotation.y = Math.PI / 2;
  return g;
}

function pistol() {
  const g = new THREE.Group(), gun = scan('pistol');
  gun.position.set(0, -0.02, 0);
  g.add(gun);
  const part = (n) => gun.getObjectByName(`service_pistol_${n}`);
  part('magazine_loaded').visible = false;
  hand(g, 0, -0.035, 0.022, { r: 0.017, trigger: true, turn: [0.22, 0, 0] });
  hand(g, 0.004, -0.052, 0.012, { r: 0.034, left: true, turn: [0.3, -0.25, 0], arm: [-0.45, -0.5, 1] });
  return { group: g, muzzle: new THREE.Vector3(0, 0.045, -0.18), action: part('slide_a'), eject: new THREE.Vector3(0.02, 0.05, -0.04) };
}

function rifle() {
  const g = new THREE.Group();
  box(g, gunmetal, 0, 0, 0, 0.058, 0.082, 0.34);
  box(g, blued, 0, 0.05, 0.01, 0.052, 0.028, 0.31);
  const bolt = box(g, steel, 0.033, 0.018, -0.02, 0.016, 0.018, 0.05);
  // wooden handguard, gas tube, barrel, muzzle brake
  box(g, walnut, 0, -0.008, -0.28, 0.062, 0.056, 0.19);
  box(g, walnut, 0, 0.044, -0.27, 0.042, 0.034, 0.17);
  for (const z of [-0.19, -0.37]) box(g, blued, 0, 0.012, z, 0.068, 0.092, 0.018);
  tube(g, blued, 0, 0.006, -0.48, 0.013, 0.24);
  tube(g, gunmetal, 0, 0.045, -0.41, 0.01, 0.1);
  box(g, blued, 0, 0.04, -0.5, 0.022, 0.085, 0.022);
  box(g, blued, 0, 0.092, -0.5, 0.006, 0.026, 0.006);
  for (const x of [-0.014, 0.014]) box(g, blued, x, 0.092, -0.5, 0.004, 0.03, 0.012);
  tube(g, blued, 0, 0.006, -0.625, 0.02, 0.06);
  box(g, blued, 0, 0.075, -0.12, 0.034, 0.022, 0.05);
  // curved magazine built from segments
  for (let i = 0; i < 6; i++) box(g, blued, 0, -0.062 - i * 0.031, -0.07 - i * i * 0.0042, 0.036, 0.04, 0.078, i * 0.085);
  box(g, polymer, 0, -0.092, 0.1, 0.042, 0.11, 0.052, 0.34);
  add(g, blued, new THREE.TorusGeometry(0.032, 0.005, 8, 20, Math.PI * 1.15), 0, -0.042, 0.04, 0, Math.PI / 2, 3.4);
  // stock
  box(g, walnut, 0, -0.012, 0.28, 0.048, 0.072, 0.24, 0.1);
  box(g, walnut, 0, -0.05, 0.37, 0.048, 0.1, 0.09, 0.1);
  box(g, blued, 0, -0.04, 0.42, 0.052, 0.135, 0.016, 0.1);
  hand(g, 0, -0.085, 0.1, { r: 0.022, trigger: true, turn: [0.34, 0, 0] });
  hand(g, 0, -0.01, -0.28, UNDER(0.031));
  return { group: g, muzzle: new THREE.Vector3(0, 0.006, -0.66), action: bolt, eject: new THREE.Vector3(0.045, 0.02, -0.02) };
}

function shotgun() {
  const g = new THREE.Group();
  box(g, gunmetal, 0, 0, 0.02, 0.062, 0.088, 0.25);
  tube(g, blued, 0, 0.022, -0.4, 0.022, 0.62);
  tube(g, blued, 0, -0.028, -0.36, 0.02, 0.52);
  box(g, blued, 0, 0.0, -0.6, 0.026, 0.07, 0.02);
  add(g, brass, new THREE.SphereGeometry(0.007, 10, 8), 0, 0.05, -0.7);
  const pump = new THREE.Group();
  tube(pump, walnut, 0, -0.028, -0.33, 0.036, 0.19);
  for (let i = 0; i < 8; i++) tube(pump, polymer, 0, -0.028, -0.41 + i * 0.023, 0.038, 0.007);
  hand(pump, 0, -0.028, -0.33, UNDER(0.036));
  g.add(pump);
  box(g, walnut, 0, -0.07, 0.17, 0.046, 0.1, 0.07, 0.6);
  box(g, walnut, 0, -0.085, 0.31, 0.05, 0.085, 0.24, 0.24);
  box(g, polymer, 0, -0.118, 0.43, 0.054, 0.13, 0.022, 0.2);
  hand(g, 0, -0.07, 0.17, { r: 0.022, trigger: true, turn: [0.6, 0, 0] });
  return { group: g, muzzle: new THREE.Vector3(0, 0.022, -0.72), action: pump, eject: new THREE.Vector3(0.045, 0.01, 0) };
}

function bazooka() {
  const g = new THREE.Group();
  tube(g, olive, 0, 0.06, -0.08, 0.062, 0.86);
  tube(g, blued, 0, 0.06, -0.52, 0.074, 0.045);
  tube(g, olive, 0, 0.06, 0.4, 0.064, 0.14, 0.098);
  for (const z of [-0.25, 0.12]) tube(g, blued, 0, 0.06, z, 0.069, 0.03);
  box(g, walnut, 0, 0.06, 0.02, 0.135, 0.135, 0.2);
  box(g, blued, -0.085, 0.125, -0.12, 0.028, 0.075, 0.11);
  tube(g, blued, -0.085, 0.175, -0.12, 0.022, 0.15);
  box(g, polymer, 0, -0.055, -0.14, 0.04, 0.12, 0.05, 0.2);
  box(g, polymer, 0, -0.05, 0.08, 0.038, 0.11, 0.045, 0.2);
  const warhead = new THREE.Group();
  tube(warhead, olive, 0, 0.06, -0.58, 0.046, 0.08, 0.07);
  tube(warhead, gunmetal, 0, 0.06, -0.66, 0.01, 0.09, 0.046);
  g.add(warhead);
  hand(g, 0, -0.055, -0.14, { r: 0.021, trigger: true, turn: [0.2, 0, 0] });
  hand(g, 0, -0.05, 0.08, { r: 0.021, left: true, turn: [0.2, 0, 0] });
  return { group: g, muzzle: new THREE.Vector3(0, 0.06, -0.72), action: warhead };
}

/** Scanned stick grenade; its handle hangs down. */
export function grenadeModel() {
  return glb.grenade.scene.clone();
}

function grenade() {
  const g = new THREE.Group(), nade = grenadeModel();
  nade.position.set(0, 0.06, 0);
  g.add(nade);
  hand(g, 0, -0.02, 0, { r: 0.014 });
  return { group: g, muzzle: new THREE.Vector3(0, 0.1, -0.1), action: nade };
}

function hammer() {
  const g = new THREE.Group(), swing = new THREE.Group(), tool = scan('hammer');
  tool.position.y = 0.45;
  swing.add(tool);
  hand(swing, 0, 0.02, 0, { r: 0.018 });
  hand(swing, 0, -0.17, 0, { r: 0.018, left: true, arm: [-0.45, -0.3, 1] });
  g.add(swing);
  return { group: g, muzzle: new THREE.Vector3(0, 0.6, -0.1), action: swing };
}

const leather = Object.assign(std(0x6b4a34, 0.6), { normalMap: cloth('room/wall_nor.webp', [2, 2]) });
export const { models, chargeModel, clock } = arsenal({ add, box, tube, hand, under: UNDER, metals: { gunmetal, blued, steel, polymer, walnut, olive, brass, leather } });
const { maul, ...relics } = relicModels({ add, box, tube, hand, metals: { gunmetal, blued, steel, polymer, walnut, olive, brass, leather } });
const guns2 = guns2Models({ add, box, tube, hand, under: UNDER, metals: { gunmetal, blued, steel, polymer, walnut, olive, brass, leather } });
/** The thrown hammer, without a hand on it. */
export const maulModel = maul;
const MODELS = { hammer, pistol, rifle, shotgun, bazooka, grenade, ...models, ...relics, ...guns2 };

/** Fetch the scans, then build every first-person weapon. */
export async function loadWeapons() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(['hand', 'pistol', 'hammer', 'grenade'].map(async (n) => { glb[n] = await loader.loadAsync(`assets/arms/${n}.glb`); }));
  const root = glb.hand.scene;
  root.updateMatrixWorld(true);
  handParts = { rest: new Map() };
  root.traverse((o) => {
    if (o.isSkinnedMesh) handParts.skin = o;
    if (/finger|thumb|wrist/.test(o.name)) { o.updateMatrix(); handParts.rest.set(o.name, o.matrix.clone()); }
  });
  return Object.fromEntries(Object.entries(MODELS).map(([name, build]) => [name, build()]));
}
