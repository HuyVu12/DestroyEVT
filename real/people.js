// People: one body for sitting and one for standing, each built once from smooth shapes. Colours, height, hair, hats and the walk swing are per instance,
// set in the shader, so a whole crowd is one draw per level of detail: near (about 2500 triangles) and far (about 450).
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
// Smooth where a part is big, few triangles where it is small. Far away every part is cut down: about a third of the near count.
const res = (lod, r) => (lod ? (r >= 0.08 ? [8, 5] : [4, 3]) : r >= 0.085 ? [12, 8] : r >= 0.04 ? [10, 6] : [6, 4]);
const sized = (r) => Math.max(...r);
/** Ellipsoid: radii and centre. */
const blob = (lod, r, [x, y, z]) => { const [w, h] = res(lod, sized(r)); return new THREE.SphereGeometry(1, w, h).scale(...r).translate(x, y, z); };
/** Top part of an ellipsoid down to `theta` radians from the pole. */
const cap = (lod, r, [x, y, z], theta) => { const [w, h] = res(lod, sized(r)); return new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, theta).scale(...r).translate(x, y, z); };
/** Round-ended tube from a to b. */
function tube(lod, a, b, r) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), way = B.clone().sub(A);
  const g = new THREE.CapsuleGeometry(r, way.length(), lod ? 1 : 2, lod ? 4 : 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  return g.translate(...A.clone().addScaledVector(way, 0.5).toArray());
}
/** Shirt, from waist to neck, rounded; its back is flatter than its chest. */
const torso = (lod) => new THREE.LatheGeometry(
  [[0.001, 0.955], [0.15, 0.965], [0.17, 1.0], [0.16, 1.08], [0.17, 1.17], [0.182, 1.27], [0.176, 1.34], [0.15, 1.4], [0.09, 1.44], [0.001, 1.455]].map(([r, y]) => new THREE.Vector2(r, y)),
  lod ? 6 : 10,
).scale(1, 1, 0.7);
/** Conical hat, a brim as wide as a shoulder's half. */
const hat = (lod) => new THREE.LatheGeometry(
  [[0.001, 0.2], [0.05, 0.16], [0.12, 0.1], [0.19, 0.04], [0.24, 0.0]].map(([r, y]) => new THREE.Vector2(r, y)),
  lod ? 6 : 8,
).translate(0, 1.64, 0);

/** One piece of the body: geometry, base colour, what it is made of (mask) and how it moves (limb). */
const I = (geo, base, mask = NONE, limb = NONE) => ({ geo, base, mask, limb });

/** The head, hair and clothes on it, in standing coordinates. Eyes, brows and mouth are left out far away. */
function upper(lod) {
  const out = [
    I(torso(lod), 0xffffff, SHIRT),
    I(tube(lod, [0, 1.4, 0], [0, 1.53, 0.005], 0.052), 0xffffff, SKIN), // neck
    I(blob(lod, [0.056, 0.055, 0.058], [-0.18, 1.365, 0]), 0xffffff, SHIRT), // shoulders
    I(blob(lod, [0.056, 0.055, 0.058], [0.18, 1.365, 0]), 0xffffff, SHIRT),
    I(blob(lod, [0.088, 0.118, 0.102], [0, 1.6, 0]), 0xffffff, SKIN), // head
    I(cap(lod, [0.094, 0.124, 0.108], [0, 1.607, -0.004], 0.55 * Math.PI), 0xffffff, HAIR, [0, 0, 0, WEAR.hairShort]),
    I(blob(lod, [0.1, 0.16, 0.085], [0, 1.5, -0.07]), 0xffffff, HAIR, [0, 0, 0, WEAR.hairLong]),
    I(cap(lod, [0.1, 0.126, 0.114], [0, 1.61, -0.004], 0.5 * Math.PI), 0xffffff, HAIR, [0, 0, 0, WEAR.helmet]),
    I(hat(lod), 0xffffff, HAIR, [0, 0, 0, WEAR.hat]),
    I(blob(lod, [0.08, 0.062, 0.05], [0, 1.545, 0.072]), 0xe9ecef, NONE, [0, 0, 0, WEAR.mask]), // cloth mask
  ];
  if (!lod) { // the small things show only close up
    out.push(I(blob(lod, [0.026, 0.03, 0.024], [0, 1.575, 0.1]), 0xffffff, SKIN)); // nose
    for (const s of [-1, 1]) {
      out.push(I(blob(lod, [0.021, 0.03, 0.02], [s * 0.089, 1.6, -0.004]), 0xffffff, SKIN)); // ears
      out.push(I(blob(lod, [0.013, 0.009, 0.007], [s * 0.034, 1.615, 0.094]), 0x1d1714)); // eyes
    }
    out.push(I(blob(lod, [0.024, 0.007, 0.011], [0, 1.532, 0.098]), 0x8a4a40)); // mouth
  }
  return out;
}

/** Arms that hang: the upper arm swings from the shoulder, the forearm from the elbow. Sleeves to the wrist only when worn so. */
function standingArms(lod) {
  const out = [];
  for (const s of [-1, 1]) {
    const S = [s * 0.19, 1.37, 0], E = [s * 0.205, 1.1, 0.01], W = [s * 0.225, 0.84, 0.04];
    out.push(I(tube(lod, S, E, 0.05), 0xffffff, SHIRT, [1, s, 2, 0]));
    out.push(I(tube(lod, E, W, 0.041), 0xffffff, SKIN, [2, s, 2, 0]));
    out.push(I(tube(lod, E, W, 0.052), 0xffffff, SHIRT, [2, s, 2, WEAR.longSleeves]));
    out.push(I(blob(lod, [0.034, 0.07, 0.03], [s * 0.235, 0.79, 0.05]), 0xffffff, SKIN, [2, s, 2, 0]));
  }
  return out;
}
/** Legs for standing: trousers from the hips, the shin swings from the knee, the shoe goes with the shin. */
function standingLegs(lod) {
  const out = [I(blob(lod, [0.17, 0.12, 0.13], [0, 0.9, 0]), 0xffffff, PANTS)];
  for (const s of [-1, 1]) {
    out.push(I(tube(lod, [s * 0.095, 0.9, 0], [s * 0.1, 0.5, 0], 0.085), 0xffffff, PANTS, [1, s, 1, 0]));
    out.push(I(tube(lod, [s * 0.1, 0.5, 0], [s * 0.1, 0.1, 0], 0.06), 0xffffff, PANTS, [2, s, 1, 0]));
    out.push(I(blob(lod, [0.07, 0.05, 0.13], [s * 0.1, 0.05, 0.045]), 0x1c1c21, NONE, [2, s, 1, 0]));
  }
  return out;
}
/** The lean and the sitting place on a bike: the upper body turns forward about the hips. */
const LEAN = new THREE.Matrix4().makeTranslation(0, 0.02, -0.3).multiply(new THREE.Matrix4().makeTranslation(0, 0.9, 0)).multiply(new THREE.Matrix4().makeRotationX(0.45)).multiply(new THREE.Matrix4().makeTranslation(0, -0.9, 0));
/** Arms reaching to the grips of a bike. */
function seatedArms(lod) {
  const out = [];
  for (const s of [-1, 1]) {
    const S = new THREE.Vector3(s * 0.19, 1.37, 0).applyMatrix4(LEAN), G = new THREE.Vector3(s * 0.27, 1.08, 0.42);
    const E = S.clone().lerp(G, 0.5).add(new THREE.Vector3(s * 0.05, -0.07, 0));
    out.push(I(tube(lod, S.toArray(), E.toArray(), 0.05), 0xffffff, SHIRT));
    out.push(I(tube(lod, E.toArray(), G.toArray(), 0.052), 0xffffff, SHIRT));
    out.push(I(blob(lod, [0.034, 0.03, 0.045], [G.x, G.y, G.z + 0.03]), 0xffffff, SKIN));
  }
  return out;
}
/** Legs on the saddle, knees forward, feet on the footboards. */
function seatedLegs(lod) {
  const out = [I(blob(lod, [0.17, 0.12, 0.14], [0, 0.92, -0.3]), 0xffffff, PANTS)];
  for (const s of [-1, 1]) {
    out.push(I(tube(lod, [s * 0.1, 0.92, -0.3], [s * 0.1, 0.9, 0.12], 0.085), 0xffffff, PANTS));
    out.push(I(tube(lod, [s * 0.1, 0.9, 0.12], [s * 0.12, 0.36, 0.2], 0.06), 0xffffff, PANTS));
    out.push(I(blob(lod, [0.065, 0.045, 0.12], [s * 0.12, 0.3, 0.28]), 0x1c1c21));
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
personMaterial.customProgramCacheKey = () => 'people-1';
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
