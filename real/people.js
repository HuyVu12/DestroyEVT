// People: one body for sitting and one for standing, each built once from smooth shapes. Colours, height, hair, hats and the walk swing are per instance,
// set in the shader, so a whole crowd is one draw per level of detail: near (about 3500 triangles) and far (about 1100).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NONE = [0, 0, 0, 0], SHIRT = [1, 0, 0, 0], PANTS = [0, 1, 0, 0], HAIR = [0, 0, 1, 0], SKIN = [0, 0, 0, 1];
/** Bits of a person's `flags`: what they wear. A piece with a bit is drawn only when that bit is set. */
export const WEAR = { helmet: 1, mask: 2, hat: 4, hairShort: 8, hairLong: 16, longSleeves: 32 };
/** Colours to pick from. Shirts, trousers, hair (or the helmet or hat), skin. */
export const PALETTE = {
  shirt: [0xc0392b, 0x2471a3, 0xf4f4f0, 0x2e7d52, 0x6c3483, 0xd9a514, 0x3a3f47, 0xe58fb0, 0x7fb3d5, 0xf5b041, 0x1abc9c, 0xecf0f1, 0x8e5b3a],
  pants: [0x2b3446, 0x3a3f47, 0x5d4e37, 0x1f1f22, 0x8a7a66, 0x27334a, 0x6b6f75],
  hair: [0x1b1412, 0x2b1f18, 0x3d2b20, 0x5c4033, 0x7a7068, 0x1c1a1a],
  helmet: [0xf1eee6, 0xc0392b, 0x2471a3, 0xf4b8c8, 0x25282d, 0xe9c46a],
  hat: [0xd8b56a, 0xc9a25c, 0xb08a4e],
  skin: [0xf4cba8, 0xe0ac7f, 0xc98a62, 0xa8704a, 0x7d5034],
};

// ---------- shapes ----------
// A body is skins stretched over rings, so it has no joints that stick out. Far away every other ring and half the corners go.
/** Ellipsoid: radii and centre. */
const blob = (lod, [rx, ry, rz], [x, y, z]) => new THREE.SphereGeometry(1, lod ? 5 : 8, lod ? 3 : 6).scale(rx, ry, rz).translate(x, y, z);
/** A grid of rows round or across something, as triangles with smooth normals. */
function sheet(rows, closed) {
  const n = rows[0].length, at = [], index = [];
  for (const row of rows) for (const v of row) at.push(v.x, v.y, v.z);
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < (closed ? n : n - 1); j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** A skin over rings, each [x, y, z, half width, half depth], closed at both ends. */
function loft(lod, rings, corners = 8) {
  if (lod) rings = rings.filter((_, i) => i % 2 === 0 || i === rings.length - 1);
  const segs = lod ? Math.max(4, corners >> 1) : corners;
  const mids = rings.map(([x, y, z]) => V3(x, y, z));
  const rows = rings.map(([, , , rx, rz], i) => {
    const way = mids[Math.min(i + 1, mids.length - 1)].clone().sub(mids[Math.max(i - 1, 0)]).normalize();
    const u = V3(1, 0, 0).addScaledVector(way, -way.x).normalize(), v = u.clone().cross(way);
    return Array.from({ length: segs }, (_, j) => {
      const a = (j / segs) * Math.PI * 2;
      return mids[i].clone().addScaledVector(u, Math.cos(a) * rx).addScaledVector(v, Math.sin(a) * rz);
    });
  });
  return sheet([rows[0].map(() => mids[0]), ...rows, rows[0].map(() => mids[mids.length - 1])], true);
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** A round limb through points [x, y, z, radius]. */
const limbOf = (lod, pts, corners = 8) => loft(lod, pts.map(([x, y, z, r]) => [x, y, z, r, r]), corners);

/** The head from chin to crown: [height, centre z, half width, half depth]. */
const HEAD = [[1.512, 0.04, 0.02, 0.024], [1.53, 0.022, 0.05, 0.064], [1.56, 0.008, 0.066, 0.083], [1.6, 0, 0.076, 0.095],
  [1.645, -0.004, 0.08, 0.098], [1.685, -0.008, 0.074, 0.09], [1.718, -0.01, 0.053, 0.064], [1.736, -0.01, 0.012, 0.015]];
function headAt(y) {
  let i = 1;
  while (i < HEAD.length - 1 && HEAD[i][0] < y) i++;
  const a = HEAD[i - 1], b = HEAD[i], t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}
/**
 * What lies on the head (hair, helmet, mask): from `bottom(front)` up to `top`, a little proud of the skin. `front` runs from 1 at
 * the face to -1 at the back. Below the jaw it hangs straight down.
 */
function shell(lod, { bottom, top = 1.736, grow = 1.08, lift = 0.008, wrap = Math.PI }) {
  const rows = lod ? 3 : 6, segs = lod ? 8 : 14, closed = wrap >= Math.PI;
  return sheet(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: closed ? segs : segs + 1 }, (_, j) => {
    const a = -wrap + (j / segs) * wrap * 2, low = bottom(Math.cos(a)), k = i / rows;
    const y = low + (top - low) * (i < rows ? k : 1);
    const [z, rx, rz] = y < 1.56 ? [0.006, 0.072, 0.09] : headAt(y);
    const close = i === rows && top >= 1.736 ? 0.05 : 1; // the crown closes
    return V3(Math.sin(a) * rx * grow * close, y + lift * k * k, z + Math.cos(a) * rz * grow * close);
  })), closed);
}
/** Conical hat, a brim as wide as the shoulders. */
const hat = (lod) => new THREE.LatheGeometry(
  [[0.24, 0], [0.19, 0.035], [0.12, 0.085], [0.05, 0.135], [0.001, 0.17]].map(([r, y]) => new THREE.Vector2(r, y)),
  lod ? 7 : 14,
).translate(0, 1.685, -0.005);

/** One piece of the body: geometry, base colour, what it is made of (mask) and how it moves (limb). */
const I = (geo, base, mask = NONE, limb = NONE) => ({ geo, base, mask, limb });

/** Chest, hips, neck and head, with hair and what is worn on it, in standing coordinates. The face is left out far away. */
function upper(lod) {
  const level = (rows) => loft(lod, rows.map(([y, rx, rz, z = 0]) => [0, y, z, rx, rz]), 14);
  const helmet = (f) => 1.615 + 0.05 * Math.max(0, f);
  const out = [
    I(level([[0.985, 0.142, 0.1], [1.06, 0.13, 0.09], [1.15, 0.14, 0.098], [1.25, 0.164, 0.112, 0.006], [1.33, 0.184, 0.106, 0.004],
      [1.385, 0.194, 0.088], [1.425, 0.172, 0.076], [1.455, 0.11, 0.068], [1.478, 0.052, 0.052]]), 0xffffff, SHIRT),
    I(loft(lod, [[0, 1.45, -0.004, 0.05, 0.05], [0, 1.5, 0.002, 0.043, 0.045], [0, 1.555, 0.002, 0.038, 0.04]], 10), 0xffffff, SKIN), // neck
    I(loft(lod, HEAD.map(([y, z, rx, rz]) => [0, y, z, rx, rz]), 16), 0xffffff, SKIN),
    I(shell(lod, { bottom: (f) => 1.62 + 0.072 * f + (f < 0 ? 0.03 * f : 0) }), 0xffffff, HAIR, [0, 0, 0, WEAR.hairShort]),
    I(shell(lod, { bottom: (f) => (f > 0.55 ? 1.688 : 1.45 + 0.09 * Math.max(0, f) + 0.04 * f * f * (f < 0 ? -1 : 1)), grow: 1.13 }), 0xffffff, HAIR, [0, 0, 0, WEAR.hairLong]),
    I(shell(lod, { bottom: helmet, grow: 1.25, lift: 0.032 }), 0xffffff, HAIR, [0, 0, 0, WEAR.helmet]),
    I(hat(lod), 0xffffff, HAIR, [0, 0, 0, WEAR.hat]),
    I(shell(lod, { bottom: () => 1.522, top: 1.6, grow: 1.12, lift: 0, wrap: 1.3 }), 0xdfe6ea, NONE, [0, 0, 0, WEAR.mask]), // cloth mask
  ];
  if (!lod) { // the small things show only close up
    out.push(I(loft(0, [[0, 1.632, 0.09, 0.006, 0.005], [0, 1.608, 0.096, 0.009, 0.01], [0, 1.588, 0.099, 0.015, 0.012], [0, 1.58, 0.09, 0.01, 0.006]], 7), 0xffffff, SKIN)); // nose
    for (const s of [-1, 1]) {
      out.push(I(blob(0, [0.012, 0.028, 0.019], [s * 0.078, 1.605, -0.006]), 0xffffff, SKIN)); // ears
      out.push(I(blob(0, [0.011, 0.0065, 0.005], [s * 0.029, 1.624, 0.0905]), 0x1d1714)); // eyes
      out.push(I(blob(0, [0.019, 0.0045, 0.006], [s * 0.031, 1.644, 0.092]), 0x33241c)); // brows
    }
    out.push(I(blob(0, [0.022, 0.006, 0.007], [0, 1.558, 0.09]), 0x8a4a40)); // mouth
  }
  return out;
}
/** Trousers from the crotch to the belt. */
const hips = (lod, z = 0, up = 0) => loft(lod, [[0.83, 0.02, 0.03], [0.87, 0.07, 0.07], [0.93, 0.142, 0.1], [0.975, 0.145, 0.102], [1.0, 0.142, 0.1]].map(([y, rx, rz]) => [0, y + up, z, rx, rz]), 14);
/** A hand hanging from the wrist, or closed round a grip. */
const hand = (lod, [x, y, z], s) => [
  loft(lod, [[x, y + 0.012, z, 0.018, 0.026], [x, y - 0.035, z + 0.004, 0.02, 0.042], [x, y - 0.08, z + 0.008, 0.015, 0.034], [x, y - 0.11, z + 0.008, 0.007, 0.014]], 7),
  limbOf(lod, [[x - s * 0.004, y - 0.015, z + 0.028, 0.012], [x - s * 0.01, y - 0.055, z + 0.05, 0.008]], 5),
];

/** Arms that hang: the upper arm swings from the shoulder, the forearm from the elbow. Sleeves to the wrist only when worn so. */
function standingArms(lod) {
  const out = [];
  for (const s of [-1, 1]) {
    const x = (v) => s * v, high = [1, s, 2, 0], low = [2, s, 2, 0];
    out.push(I(limbOf(lod, [[x(0.15), 1.415, 0, 0.02], [x(0.18), 1.395, 0, 0.042], [x(0.198), 1.34, 0, 0.048], [x(0.21), 1.22, 0.004, 0.041], [x(0.215), 1.1, 0.01, 0.037], [x(0.215), 1.075, 0.01, 0.02]], 10), 0xffffff, SHIRT, high));
    out.push(I(limbOf(lod, [[x(0.215), 1.12, 0.01, 0.02], [x(0.217), 1.09, 0.012, 0.035], [x(0.222), 1.0, 0.022, 0.036], [x(0.229), 0.9, 0.035, 0.025], [x(0.23), 0.84, 0.04, 0.022]]), 0xffffff, SKIN, low));
    out.push(I(limbOf(lod, [[x(0.215), 1.12, 0.01, 0.022], [x(0.217), 1.09, 0.012, 0.039], [x(0.222), 0.99, 0.022, 0.04], [x(0.229), 0.875, 0.036, 0.033], [x(0.229), 0.865, 0.036, 0.022]]), 0xffffff, SHIRT, [2, s, 2, WEAR.longSleeves]));
    for (const g of hand(lod, [x(0.231), 0.84, 0.042], s)) out.push(I(g, 0xffffff, SKIN, low));
  }
  return out;
}
/** A shoe from the heel to the toe, lifted `y` off the ground. */
const shoe = (lod, x, y, z) => loft(lod, [[0.035, -0.07, 0.026, 0.026], [0.05, -0.045, 0.047, 0.047], [0.048, 0.02, 0.05, 0.044], [0.035, 0.1, 0.05, 0.031], [0.027, 0.14, 0.03, 0.019]]
  .map(([h, dz, rx, ry]) => [x, y + h, z + dz, rx, ry]), 9);
/** Legs for standing: trousers from the hips, the shin swings from the knee, the shoe goes with the shin. */
function standingLegs(lod) {
  const out = [I(hips(lod), 0xffffff, PANTS), I(belt(lod), 0x26201c)];
  for (const s of [-1, 1]) {
    out.push(I(limbOf(lod, [[s * 0.06, 0.99, 0, 0.05], [s * 0.074, 0.93, 0, 0.078], [s * 0.082, 0.84, 0, 0.073], [s * 0.092, 0.7, 0.002, 0.062], [s * 0.098, 0.54, 0, 0.05], [s * 0.1, 0.49, 0, 0.049], [s * 0.1, 0.455, 0, 0.025]], 10), 0xffffff, PANTS, [1, s, 1, 0]));
    out.push(I(limbOf(lod, [[s * 0.1, 0.545, 0, 0.025], [s * 0.1, 0.51, 0, 0.048], [s * 0.1, 0.39, -0.008, 0.052], [s * 0.1, 0.22, -0.004, 0.039], [s * 0.1, 0.1, 0, 0.036], [s * 0.1, 0.075, 0, 0.038]], 10), 0xffffff, PANTS, [2, s, 1, 0]));
    out.push(I(shoe(lod, s * 0.1, 0, 0.01), 0x1c1c21, NONE, [2, s, 1, 0]));
  }
  return out;
}
/** A belt. */
function belt(lod) { return loft(lod, [[0, 0.985, 0, 0.14, 0.098], [0, 0.992, 0, 0.145, 0.103], [0, 1.01, 0, 0.143, 0.101], [0, 1.016, 0, 0.135, 0.094]], 14); }
/** The lean and the sitting place on a bike: the upper body turns forward about the hips. */
const LEAN = new THREE.Matrix4().makeTranslation(0, 0.02, -0.3).multiply(new THREE.Matrix4().makeTranslation(0, 0.9, 0)).multiply(new THREE.Matrix4().makeRotationX(0.45)).multiply(new THREE.Matrix4().makeTranslation(0, -0.9, 0));
/** Arms reaching to the grips of a bike. */
function seatedArms(lod) {
  const out = [];
  for (const s of [-1, 1]) {
    const S = V3(s * 0.19, 1.385, 0).applyMatrix4(LEAN), G = V3(s * 0.27, 1.08, 0.42);
    const E = S.clone().lerp(G, 0.5).add(V3(s * 0.05, -0.07, 0)), at = (a, b, t, r) => [...a.clone().lerp(b, t).toArray(), r];
    out.push(I(limbOf(lod, [at(S, E, -0.14, 0.015), at(S, E, 0, 0.048), at(S, E, 0.4, 0.047), at(S, E, 1, 0.038), at(S, E, 1.1, 0.02)], 10), 0xffffff, SHIRT));
    out.push(I(limbOf(lod, [at(E, G, -0.1, 0.02), at(E, G, 0.05, 0.04), at(E, G, 0.4, 0.04), at(E, G, 0.95, 0.027), at(E, G, 1, 0.02)]), 0xffffff, SHIRT));
    out.push(I(loft(lod, [[G.x, G.y, G.z - 0.01, 0.022, 0.018], [G.x, G.y + 0.004, G.z + 0.035, 0.04, 0.024], [G.x, G.y - 0.016, G.z + 0.075, 0.032, 0.012]], 7), 0xffffff, SKIN));
  }
  return out;
}
/** Legs on the saddle, knees forward, feet on the footboards. */
function seatedLegs(lod) {
  const out = [I(hips(lod, -0.3, 0.02), 0xffffff, PANTS)];
  for (const s of [-1, 1]) {
    out.push(I(limbOf(lod, [[s * 0.08, 0.92, -0.33, 0.05], [s * 0.095, 0.915, -0.23, 0.078], [s * 0.105, 0.9, -0.05, 0.065], [s * 0.11, 0.895, 0.11, 0.05], [s * 0.11, 0.89, 0.15, 0.025]], 10), 0xffffff, PANTS));
    out.push(I(limbOf(lod, [[s * 0.11, 0.93, 0.11, 0.025], [s * 0.11, 0.89, 0.12, 0.049], [s * 0.115, 0.74, 0.13, 0.052], [s * 0.12, 0.5, 0.18, 0.039], [s * 0.12, 0.35, 0.205, 0.037]], 10), 0xffffff, PANTS));
    out.push(I(shoe(lod, s * 0.12, 0.27, 0.23), 0x1c1c21));
  }
  return out;
}

/** One geometry from pieces: every vertex carries its base colour, its mask (shirt, trousers, hair, skin) and its limb (segment, side, kind, wear bit). */
function bake(items) {
  const list = items.map(({ geo, base, mask, limb }) => {
    const h = geo.index ? geo.toNonIndexed() : geo;
    h.deleteAttribute('uv');
    const n = h.attributes.position.count, c = new THREE.Color(base);
    const b = new Float32Array(n * 3), m = new Float32Array(n * 4), l = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { b.set([c.r, c.g, c.b], i * 3); m.set(mask, i * 4); l.set(limb, i * 4); }
    h.setAttribute('aBase', new THREE.BufferAttribute(b, 3));
    h.setAttribute('aMask', new THREE.BufferAttribute(m, 4));
    h.setAttribute('aLimb', new THREE.BufferAttribute(l, 4));
    return h;
  });
  return mergeGeometries(list);
}

let models = null;
/** `{ standing: {near, far}, seated: {near, far} }`, built on first use. */
export function personModels() {
  if (models) return models;
  const build = (lod, sitting) => (sitting
    ? bake([...upper(lod).map((it) => ({ ...it, geo: it.geo.applyMatrix4(LEAN) })), ...seatedArms(lod), ...seatedLegs(lod)])
    : bake([...upper(lod), ...standingArms(lod), ...standingLegs(lod)]));
  models = {
    standing: { near: build(false, false), far: build(true, false) },
    seated: { near: build(false, true), far: build(true, true) },
  };
  return models;
}

// ---------- look and motion, per instance ----------
const VERT_HEAD = `
attribute vec3 aBase;
attribute vec4 aMask;
attribute vec4 aLimb;
attribute vec4 aPose;
attribute vec3 aShirt;
attribute vec3 aPants;
attribute vec3 aHair;
attribute vec3 aSkin;
varying vec3 vPal;
vec3 turnX(vec3 d, float a) { float c = cos(a), s = sin(a); return vec3(d.x, c * d.y - s * d.z, s * d.y + c * d.z); }
`;
// aPose: x walk phase, y swing (0 = still), z worn flags. aLimb: x segment (0 body, 1 upper, 2 lower), y side, z kind (1 leg, 2 arm), w wear bit.
const VERT_BODY = `
vec3 objectNormal = vec3(normal);
vec3 transformed = vec3(position);
float wear = aLimb.w;
if (wear > 0.5 && mod(floor(aPose.z / wear), 2.0) < 1.0) { transformed = vec3(0.0); objectNormal = vec3(0.0, 1.0, 0.0); }
else if (aLimb.x > 0.5) {
  float side = aLimb.y;
  bool arm = aLimb.z > 1.5;
  float amp = aPose.y * (arm ? 0.7 : 1.0);
  float ph = aPose.x + ((arm == (side < 0.0)) ? 0.0 : 3.14159265);
  float th = -amp * sin(ph);
  float kn = (arm ? -0.5 : 0.9) * amp * (0.5 - 0.5 * cos(ph));
  vec3 hip = arm ? vec3(side * 0.19, 1.37, 0.0) : vec3(side * 0.095, 0.9, 0.0);
  vec3 knee = arm ? vec3(side * 0.205, 1.1, 0.01) : vec3(side * 0.1, 0.5, 0.0);
  if (aLimb.x > 1.5) { transformed = knee + turnX(transformed - knee, kn); objectNormal = turnX(objectNormal, kn); }
  transformed = hip + turnX(transformed - hip, th); objectNormal = turnX(objectNormal, th);
}
vPal = aBase * max(0.0, 1.0 - dot(aMask, vec4(1.0))) + aShirt * aMask.x + aPants * aMask.y + aHair * aMask.z + aSkin * aMask.w;
`;

export const personMaterial = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
personMaterial.customProgramCacheKey = () => 'people-2';
personMaterial.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
    .replace('#include <beginnormal_vertex>', VERT_BODY)
    .replace('#include <begin_vertex>', '');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPal;')
    .replace('#include <color_fragment>', 'diffuseColor.rgb = vPal;');
};

/** What one person looks like: colours as three rgb triples (shirt, trousers, hair, skin) and the worn flags. */
export function person({ shirt, pants, hair, skin, flags = 0 }) {
  const cols = new Float32Array(12);
  for (const [i, hex] of [shirt, pants, hair, skin].entries()) {
    const c = new THREE.Color(hex);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  return { cols, flags };
}

/**
 * A group of people drawn with one instanced mesh per level of detail. `add` takes a matrix, a person, whether it is far, and the walk
 * (phase and swing); `begin` and `end` bracket each frame.
 */
export function crowd(group, { near, far }, capacity) {
  const lods = [near, far].map((source) => {
    const geo = source.clone();
    const attr = (name, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      geo.setAttribute(name, a);
      return a;
    };
    const l = { pose: attr('aPose', 4), shirt: attr('aShirt', 3), pants: attr('aPants', 3), hair: attr('aHair', 3), skin: attr('aSkin', 3), n: 0, cap: capacity };
    l.mesh = new THREE.InstancedMesh(geo, personMaterial, capacity);
    l.mesh.count = 0;
    l.mesh.frustumCulled = false;
    l.mesh.receiveShadow = true;
    group.add(l.mesh);
    return l;
  });
  return {
    begin() { for (const l of lods) l.n = 0; },
    add(matrix, p, far, phase = 0, amp = 0) {
      const l = lods[far ? 1 : 0];
      if (l.n >= l.cap) return;
      const i = l.n++, c = p.cols;
      l.mesh.setMatrixAt(i, matrix);
      l.pose.array.set([phase, amp, p.flags, 0], i * 4);
      l.shirt.array.set(c.subarray(0, 3), i * 3);
      l.pants.array.set(c.subarray(3, 6), i * 3);
      l.hair.array.set(c.subarray(6, 9), i * 3);
      l.skin.array.set(c.subarray(9, 12), i * 3);
    },
    end() {
      for (const l of lods) {
        l.mesh.count = l.n;
        l.mesh.instanceMatrix.needsUpdate = true;
        for (const k of ['pose', 'shirt', 'pants', 'hair', 'skin']) l[k].needsUpdate = true;
      }
    },
  };
}
