// What makes the streets look lived in: poles under a tangle of wires, motorbikes, stalls on the pavement and traffic.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kit } from './models.js';
import { MATERIALS } from './materials.js';
import { stockGeometry } from './destruction.js';
import { gfx } from './gfx.js';
import { play, sweep, loop } from './sound.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BIKE_PAINT = [0xb8160f, 0x1c56a8, 0x23252b];

// ---------- things ----------
function pole(transformer) {
  const { parts, box, cyl } = kit();
  for (let i = 0; i < 4; i++) cyl('concrete', 0, 1 + i * 2, 0, 0.15 - i * 0.014, 2, 'y', 10);
  box('steelDark', 0, 7.72, 0.12, 1.35, 0.08, 0.08, { sharp: true, wire: true }); // the wires hang from this one
  box('steelDark', 0, 7.2, 0.12, 1.0, 0.06, 0.06, { sharp: true });
  for (const x of [-0.62, -0.32, 0.32, 0.62]) cyl('white', x, 7.81, 0.12, 0.028, 0.1, 'y', 8);
  for (const y of [6.05, 6.45]) cyl('steelDark', 0, y, 0, 0.16, 0.05, 'y', 10);
  box('white', 0.2, 2.3, 0, 0.1, 0.34, 0.26, { tint: 0xb9c0c4 }); // electricity meters
  box('white', -0.2, 2.55, 0, 0.1, 0.3, 0.22, { tint: 0xd6cfae });
  if (transformer) {
    box('steel', 0, 5.2, 0.42, 0.62, 0.78, 0.5);
    for (let i = 0; i < 6; i++) box('steelDark', -0.25 + i * 0.1, 5.2, 0.69, 0.035, 0.66, 0.05, { sharp: true });
    for (const x of [-0.18, 0, 0.18]) cyl('white', x, 5.69, 0.42, 0.04, 0.2, 'y', 8);
    box('steelDark', 0, 4.76, 0.3, 0.7, 0.1, 0.55, { sharp: true });
  }
  return parts;
}

/** A step-through motorbike, facing +z. */
function bike() {
  const { parts, box, cyl, hull } = kit(), coat = { coat: true }; // painted: each bike has its own colour
  /** A side view [[z, y]] given thickness, its edges rounded off. */
  const side = (m, profile, half, x = 0, extra) => {
    const cz = profile.reduce((a, q) => a + q[0], 0) / profile.length, cy = profile.reduce((a, q) => a + q[1], 0) / profile.length;
    return hull(m, [[-1, 0.72], [-0.62, 1], [0.62, 1], [1, 0.72]].flatMap(([u, k]) => profile.map(([z, y]) => [x + u * half, cy + (y - cy) * k, cz + (z - cz) * k])), extra);
  };
  for (const z of [0.63, -0.6]) {
    cyl('rubber', 0, 0.28, z, 0.28, 0.085, 'x', 24);
    cyl('chrome', 0, 0.28, z, 0.19, 0.09, 'x', 24);
    cyl('steelDark', 0, 0.28, z, 0.163, 0.096, 'x', 24);
    for (const a of [0, 1.05, 2.1]) box('chrome', 0, 0.28, z, 0.104, 0.022, 0.34, { r: [a, 0, 0], sharp: true });
    cyl('chrome', 0, 0.28, z, 0.045, 0.17, 'x', 10);
  }
  box('steelDark', 0, 0.32, 0.01, 0.2, 0.18, 0.36, { round: 0.05 }); // engine
  cyl('chrome', 0.11, 0.31, -0.02, 0.085, 0.035, 'x', 16);
  // the body under the seat, swelling towards the tail
  side('white', [[-0.93, 0.7], [-0.72, 0.56], [-0.42, 0.46], [-0.16, 0.45], [0.02, 0.58], [-0.02, 0.72], [-0.3, 0.76], [-0.84, 0.79]], 0.13, 0, coat);
  for (const s of [-1, 1]) box('chrome', s * 0.131, 0.64, -0.42, 0.006, 0.022, 0.5);
  box('blackPlastic', 0, 0.31, 0.25, 0.28, 0.05, 0.32, { round: 0.015 }); // foot board
  side('white', [[0.36, 0.3], [0.48, 0.3], [0.56, 0.62], [0.57, 0.86], [0.5, 0.97], [0.44, 0.9], [0.4, 0.6]], 0.17, 0, coat); // leg shield
  side('blackPlastic', [[0.37, 0.4], [0.41, 0.42], [0.46, 0.84], [0.42, 0.86]], 0.11); // glove box behind it
  side('white', [[0.4, 0.96], [0.5, 0.91], [0.64, 0.95], [0.62, 1.04], [0.5, 1.12], [0.41, 1.09]], 0.12, 0, coat); // handlebar cowl
  cyl('chrome', 0, 1.005, 0.632, 0.062, 0.02, 'z', 18);
  cyl('headlight', 0, 1.005, 0.642, 0.052, 0.012, 'z', 18);
  side('white', [[0.36, 0.5], [0.45, 0.6], [0.64, 0.62], [0.86, 0.52], [0.93, 0.42], [0.82, 0.47], [0.64, 0.555], [0.47, 0.53]], 0.07, 0, coat); // front mudguard
  side('leather', [[-0.74, 0.79], [-0.7, 0.85], [-0.36, 0.86], [-0.14, 0.83], [0, 0.73], [-0.1, 0.72], [-0.68, 0.76]], 0.11); // saddle
  cyl('steelDark', 0, 1.085, 0.47, 0.016, 0.6, 'x', 10);
  for (const s of [-1, 1]) {
    cyl('rubber', s * 0.32, 1.085, 0.47, 0.024, 0.11, 'x', 10); // grips
    cyl('steelDark', s * 0.2, 1.17, 0.47, 0.006, 0.14, 'y', 6, { r: [0, 0, -s * 0.45] });
    cyl('blackPlastic', s * 0.235, 1.235, 0.47, 0.048, 0.025, 'z', 14); // mirrors
    cyl('chrome', s * 0.235, 1.235, 0.455, 0.036, 0.006, 'z', 14);
    box('tailLight', s * 0.105, 1.0, 0.565, 0.035, 0.035, 0.05, { tint: 0xffa21a }); // turn signals
    side('chrome', [[0.62, 0.26], [0.66, 0.29], [0.52, 0.93], [0.48, 0.91]], 0.018, s * 0.075); // fork
    side('steelDark', [[-0.63, 0.27], [-0.57, 0.29], [-0.36, 0.6], [-0.42, 0.61]], 0.016, s * 0.095); // rear spring
    cyl('chrome', s * 0.085, 0.86, -0.82, 0.011, 0.22, 'z', 8); // rack
  }
  cyl('chrome', 0, 0.86, -0.93, 0.011, 0.19, 'x', 8);
  cyl('chrome', 0.15, 0.29, -0.55, 0.05, 0.56, 'z', 14, { r: [1.64, 0, 0] });
  cyl('steelDark', 0.15, 0.27, -0.84, 0.035, 0.06, 'z', 12);
  cyl('steelDark', 0.14, 0.34, -0.12, 0.018, 0.36, 'z', 8, { r: [1.75, 0, 0] });
  box('tailLight', 0, 0.71, -0.93, 0.12, 0.055, 0.035, { round: 0.012 });
  box('white', 0, 0.56, -0.93, 0.17, 0.12, 0.012);
  side('white', [[-0.93, 0.5], [-0.8, 0.56], [-0.66, 0.6], [-0.66, 0.56], [-0.8, 0.51]], 0.07, 0, coat); // rear mudguard
  return parts.map((p) => Object.assign(p, { nested: true, weld: 0.03 }));
}

/** A bread cart with its parasol, low tables and plastic stools. */
function stall() {
  const { parts, box, cyl, hull } = kit();
  const RED = { tint: 0xc8321f }, BLUE = { tint: 0x2167c2 };
  box('white', 0, 0.68, 0, 1.3, 0.46, 0.62, RED);
  box('white', 0, 0.93, 0, 1.34, 0.05, 0.66, { tint: 0xd8dcdf });
  for (const x of [-0.45, 0.45]) { cyl('rubber', x, 0.22, 0.27, 0.22, 0.06, 'z', 14); box('steel', x, 0.34, -0.22, 0.05, 0.68, 0.05); box('steel', x, 0.4, 0.2, 0.06, 0.12, 0.08); }
  for (const x of [-0.64, 0.64]) for (const z of [-0.3, 0.3]) box('steel', x, 1.33, z, 0.028, 0.76, 0.028, { sharp: true });
  box('glass', 0, 1.21, 0.3, 1.25, 0.5, 0.008);
  for (const x of [-0.64, 0.64]) box('glass', x, 1.21, 0, 0.008, 0.5, 0.57);
  box('glass', 0, 1.47, 0, 1.3, 0.008, 0.62);
  for (let i = 0; i < 9; i++) cyl('white', -0.46 + (i % 5) * 0.2 + (i > 4 ? 0.1 : 0), i > 4 ? 1.07 : 0.999, -0.02, 0.043, 0.3, 'z', 8, { tint: 0xd99a4a, free: true }); // loaves
  box('sign', 0, 1.8, 0.3, 1.34, 0.24, 0.035, { uv: [0, 5 / 6, 1, 1 / 6] });
  for (const x of [-0.64, 0.64]) box('steel', x, 1.69, 0.3, 0.03, 0.06, 0.03, { sharp: true });
  // parasol beside the cart
  cyl('steel', 0.95, 1.2, -0.12, 0.022, 2.4, 'y', 8);
  cyl('concrete', 0.95, 0.06, -0.12, 0.2, 0.12, 'y', 12);
  const rim = (r, y) => Array.from({ length: 8 }, (_, i) => [0.95 + Math.cos((i / 8) * 6.2832) * r, y, -0.12 + Math.sin((i / 8) * 6.2832) * r]);
  hull('awning', [...rim(1.15, 2.26), ...rim(1.1, 2.3), [0.95, 2.66, -0.12]]);
  cyl('white', 0.95, 2.69, -0.12, 0.05, 0.06, 'y', 8);
  const stool = (x, z, c) => {
    box('white', x, 0.27, z, 0.27, 0.035, 0.27, { ...c, free: true });
    for (const u of [-0.1, 0.1]) for (const w of [-0.1, 0.1]) box('white', x + u, 0.126, z + w, 0.035, 0.252, 0.035, { ...c, free: true, sharp: true });
  };
  for (const [x, z, c] of [[-1.55, 0.05, BLUE], [1.75, 0.2, RED]]) {
    box('white', x, 0.46, z, 0.52, 0.035, 0.52, { ...c, free: true });
    for (const u of [-0.2, 0.2]) for (const w of [-0.2, 0.2]) box('white', x + u, 0.222, z + w, 0.04, 0.444, 0.04, { ...c, free: true, sharp: true });
    stool(x - 0.48, z, c === RED ? BLUE : RED);
    stool(x + 0.48, z, c === RED ? BLUE : RED);
    stool(x, z + 0.5, c);
  }
  return parts;
}

/**
 * The look of a sleeping copy in as few draws as possible: what has no picture and no see-through shares two
 * materials, one dull and one shiny, with its colour in the corners.
 */
let dull, shiny, painted;
function fewDraws(parts) {
  painted ??= new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.35 }); // coloured copy by copy
  dull ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
  shiny ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.9 });
  const bins = new Map();
  for (const p of parts) {
    const own = MATERIALS[p.m].material, plain = !p.coat && !own.map && !own.transparent, into = p.coat ? painted : plain ? (own.metalness > 0.7 ? shiny : dull) : own;
    let g = stockGeometry(p).clone().applyMatrix4(new THREE.Matrix4().compose(V(...p.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.r)), V(1, 1, 1)));
    if (plain || p.coat) {
      g = g.index ? g.toNonIndexed() : g;
      g.deleteAttribute('uv');
    }
    if (plain) {
      const c = own.color.clone().multiply(new THREE.Color(p.tint ?? 0xffffff));
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    }
    if (!bins.has(into)) bins.set(into, []);
    bins.get(into).push(g);
  }
  return [...bins].map(([material, list]) => ({ material, geometry: mergeGeometries(list) }));
}

/** `kind` comes from city.js. */
export function streetKinds(kind, simpler) {
  const add = (name, parts, extra) => kind(name, parts, {}, { far: fewDraws(parts), coarse: (f) => simpler(f.geometry, 0.06), ...extra });
  add('pole', pole(false));
  add('poleT', pole(true));
  const two = bike(), far = fewDraws(two);
  kind('bike', two, {}, { far, tinted: painted, coarse: (f) => simpler(f.geometry, 0.06) });
  add('stall', stall());
}

/** Where they stand. `put(name, x, z, turn, y, colour)` as in city.js; blocks are `BLOCK` wide, `PITCH` apart. */
export function streetPlan(put, random, BLOCK, PITCH, KERB) {
  let n = 0;
  for (let bx = -1; bx <= 1; bx++) for (let bz = -1; bz <= 1; bz++) {
    const X = bx * PITCH, Z = bz * PITCH;
    for (const s of [1, -1]) {
      for (const t of [-17.4, -2.5, 10.4]) put(n++ % 5 === 2 ? 'poleT' : 'pole', X + s * t, Z + s * (BLOCK / 2 - 0.35), 1); // between lamps, trees and the rest
      const park = (t, many) => { for (let i = 0; i < many; i++) if (random() < 0.85) put('bike', X + t + i * 0.78, Z + s * (BLOCK / 2 - 2.1 + random() * 0.15), s > 0 ? 0 : 2, KERB, BIKE_PAINT[Math.floor(random() * 3)]); };
      park(s * 2.2, 4);
      park(-s * 14.6, 3);
      if (bx || bz) put('stall', X - s * 4.6, Z + s * (BLOCK / 2 - 2), s > 0 ? 0 : 2);
    }
  }
}

// ---------- wires ----------
const PIECES = 10;
function wiring(objects, plan, group) {
  const poles = plan.map((p, i) => ({ p, object: objects[i] })).filter((x) => x.p.name.startsWith('pole'));
  const spans = [], wire = () => ({ a: V(), b: V(), sag: 0 });
  const span = (A, B, list) => {
    const wires = list.map(([x, y, sag]) => {
      const w = wire();
      // local to the pole, which is turned a quarter: its x runs across the street
      w.a.set(A.p.x + 0.12, A.p.y + y, A.p.z - x);
      w.b.set(B.p.x + 0.12, B.p.y + y + rand(-0.12, 0.12), B.p.z - x + rand(-0.05, 0.05));
      w.sag = sag;
      return w;
    });
    spans.push({ ends: [A, B], wires });
  };
  const along = () => [
    ...[-0.62, -0.32, 0.32, 0.62].map((x) => [x, 7.83, rand(0.18, 0.4)]),
    ...Array.from({ length: 7 }, () => [rand(-0.2, 0.2), rand(5.9, 6.6), rand(0.25, 1.05)]), // the telephone and cable tangle
  ];
  const lines = new Map();
  for (const x of poles) { const key = x.p.z.toFixed(1); if (!lines.has(key)) lines.set(key, []); lines.get(key).push(x); }
  for (const list of lines.values()) {
    list.sort((a, b) => a.p.x - b.p.x);
    for (let i = 1; i < list.length; i++) if (list[i].p.x - list[i - 1].p.x < 30) span(list[i - 1], list[i], along());
  }
  // a few bundles over the road
  for (const A of poles) for (const B of poles) if (Math.abs(A.p.x - B.p.x) < 0.1 && B.p.z - A.p.z > 4 && B.p.z - A.p.z < 16 && Math.random() < 0.45) span(A, B, Array.from({ length: 3 }, () => [rand(-0.15, 0.15), rand(6, 6.5), rand(0.15, 0.6)]));

  const count = spans.reduce((n, s) => n + s.wires.length, 0) * PIECES * 2 * 2;
  const geo = new THREE.BufferGeometry(), at = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x0c0c0e }));
  mesh.frustumCulled = false;
  group.add(mesh);
  let from = 0;
  for (const s of spans) { s.from = from; from += s.wires.length * PIECES * 2 * 2 * 3; }

  const a = V(), b = V(), p = V(), q = V();
  /** Where an end is now: it rides on the crossarm, or lies on the ground if that is gone. */
  function end(rest, object, out) {
    const h = object.hang;
    out.copy(rest);
    if (!h) return out;
    if (h.piece.gone) return out.setY(0.2);
    out.sub(h.pos).applyQuaternion(h.back).applyQuaternion(h.piece.quat).add(h.piece.pos);
    return out.setY(Math.max(0.2, out.y));
  }
  function draw(s) {
    let o = s.from;
    for (const w of s.wires) {
      end(w.a, s.ends[0].object, a);
      end(w.b, s.ends[1].object, b);
      const sag = w.sag + Math.max(0, w.a.distanceTo(w.b) - a.distanceTo(b)) * 0.5; // slack when a pole goes over
      for (const lift of [0, 0.014]) for (let i = 0; i < PIECES; i++) for (const k of [i / PIECES, (i + 1) / PIECES]) {
        p.lerpVectors(a, b, k);
        p.y = Math.max(0.12, p.y - 4 * sag * k * (1 - k)) + lift;
        p.toArray(at, o);
        o += 3;
      }
    }
  }
  const redraw = () => { for (const s of spans) draw(s); geo.attributes.position.needsUpdate = true; };
  redraw();
  return {
    reset() { for (const { object } of poles) object.hang = null; redraw(); },
    update(world) {
      const moved = new Set();
      for (const { object } of poles) {
        if (!object.awake) continue;
        if (!object.hang) {
          const piece = world.pieces.find((x) => x.owner === object && x.part.wire);
          if (piece) object.hang = { piece, pos: piece.pos.clone(), back: piece.quat.clone().invert(), last: piece.pos.clone(), gone: false };
          continue;
        }
        const h = object.hang;
        if (h.gone !== !!h.piece.gone || h.last.distanceToSquared(h.piece.pos) > 1e-4) { h.gone = !!h.piece.gone; h.last.copy(h.piece.pos); moved.add(object); }
      }
      if (!moved.size) return;
      for (const s of spans) if (moved.has(s.ends[0].object) || moved.has(s.ends[1].object)) draw(s);
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// ---------- traffic ----------
const tinted = (g, color) => {
  const c = new THREE.Color(color);
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};
const limb = (from, to, r, color) => {
  const way = V(...to).sub(V(...from)), g = new THREE.CapsuleGeometry(r, way.length(), 4, 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), way.clone().normalize()));
  g.translate(...V(...from).addScaledVector(way, 0.5).toArray());
  return tinted(g, color);
};
const ball = (r, x, y, z, color, sx = 1, sy = 1, sz = 1) => tinted(new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz).translate(x, y, z), color);
const SKIN = 0xc98a62, PANTS = 0x2b3446, SHOE = 0x17181c;
/** A head with eyes and the cloth mask everyone rides in. */
const head = (y, z) => [
  ball(0.108, 0, y, z, SKIN, 0.95, 1.08, 1),
  ball(0.093, 0, y - 0.035, z + 0.028, 0x6f7681, 1.04, 0.72, 1),
  ...[-1, 1].map((s) => ball(0.014, s * 0.037, y + 0.022, z + 0.103, 0x1a1210)),
  limb([0, y - 0.19, z - 0.01], [0, y - 0.09, z], 0.045, SKIN),
];
/** A person on the saddle, or on their feet; the shirt apart, its colour differs from one to the next. */
function personGeometry() {
  const seated = { shirt: [limb([0, 0.97, -0.28], [0, 1.34, -0.14], 0.14, 0xffffff), ball(0.16, 0, 1.3, -0.15, 0xffffff, 1.2, 0.75, 0.85)], rest: head(1.58, -0.05) };
  const standing = { shirt: [limb([0, 0.98, 0], [0, 1.3, 0], 0.14, 0xffffff), ball(0.16, 0, 1.3, 0, 0xffffff, 1.2, 0.75, 0.85)], rest: [...head(1.64, 0), ball(0.145, 0, 0.94, 0, PANTS, 1.05, 0.75, 0.8)] };
  for (const s of [-1, 1]) {
    seated.shirt.push(limb([s * 0.19, 1.32, -0.14], [s * 0.26, 1.13, 0.1], 0.055, 0xffffff), limb([s * 0.26, 1.13, 0.1], [s * 0.29, 1.09, 0.36], 0.042, 0xffffff));
    seated.rest.push(
      ball(0.045, s * 0.305, 1.085, 0.45, SKIN, 1, 0.8, 1.2), limb([s * 0.29, 1.09, 0.36], [s * 0.3, 1.085, 0.43], 0.03, SKIN),
      limb([s * 0.1, 0.92, -0.3], [s * 0.15, 0.86, 0.12], 0.08, PANTS), limb([s * 0.15, 0.86, 0.12], [s * 0.12, 0.45, 0.24], 0.062, PANTS),
      limb([s * 0.12, 0.39, 0.22], [s * 0.12, 0.38, 0.36], 0.048, SHOE),
    );
    standing.shirt.push(limb([s * 0.21, 1.32, 0], [s * 0.27, 1.08, 0], 0.055, 0xffffff), limb([s * 0.27, 1.08, 0], [s * 0.29, 0.9, 0.04], 0.042, 0xffffff));
    standing.rest.push(ball(0.045, s * 0.295, 0.82, 0.06, SKIN, 0.9, 1.2, 1));
  }
  const merge = (o) => ({ shirt: mergeGeometries(o.shirt), rest: mergeGeometries(o.rest) });
  // one leg, hanging from the hip
  const leg = mergeGeometries([limb([0, -0.02, 0], [0, -0.44, 0.02], 0.078, PANTS), limb([0, -0.44, 0.02], [0, -0.84, 0], 0.06, PANTS), limb([0, -0.89, -0.03], [0, -0.89, 0.11], 0.048, SHOE)]);
  // the helmet sits about the middle of the head
  const helmet = mergeGeometries([
    tinted(new THREE.SphereGeometry(0.138, 18, 12, 0, 6.3, 0, 1.72).translate(0, 0.022, -0.012), 0xffffff),
    tinted(new THREE.TorusGeometry(0.134, 0.012, 6, 24).rotateX(1.72).translate(0, 0.01, -0.012), 0x55585e),
  ]);
  return { seated: merge(seated), standing: merge(standing), leg, helmet };
}

function traffic({ kinds, objectOf, group, paints, PITCH, HALF }) {
  const ROADS = [-1.5, -0.5, 0.5, 1.5], SHIRTS = [0xc0392b, 0x2471a3, 0xf4f4f0, 0x2e7d52, 0x6c3483, 0xd9a514, 0x3a3f47, 0xe58fb0];
  const HELMET = [0xf1eee6, 0xc0392b, 0x2471a3, 0xf4b8c8, 0x25282d, 0xe9c46a];
  const list = [];
  const make = (name, i, of) => {
    const lane = (i * 5 + (name === 'car' ? 0 : 3)) % 16, axis = lane < 8 ? 'x' : 'z', road = ROADS[(lane >> 1) % 4] * PITCH, dir = lane % 2 ? 1 : -1;
    const p = { name, x: 0, y: 0, z: 0, turn: 0, colour: name === 'car' ? i % paints.length : BIKE_PAINT[i % 3], at: new THREE.Matrix4() };
    const tint = name === 'car' ? paints[p.colour] : new THREE.Color(p.colour);
    const v = { name, p, tint, axis, road, dir, lane: name === 'car' ? 2.25 : 1.6 + (i % 3) * 0.5, helmet: HELMET[i % HELMET.length], start: -HALF + ((i + 0.37) / of) * HALF * 2, cruise: name === 'car' ? rand(4.5, 6.5) : rand(4.5, 8), shirt: SHIRTS[i % SHIRTS.length] };
    v.object = objectOf(p);
    // with no one on it, a bike that is hit goes over on its side
    if (name !== 'car') p.lie = (at) => at.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.19, 0)).multiply(new THREE.Matrix4().makeRotationZ(i % 2 ? 1.36 : -1.36));
    v.object.traffic = true;
    v.object.show = (on) => { v.on = on; };
    const size = kinds[name].box.getSize(V());
    v.front = size.z / 2;
    list.push(v);
  };
  const CARS = 6, MOTOS = 16;
  for (let i = 0; i < CARS; i++) make('car', i, CARS);
  for (let i = 0; i < MOTOS; i++) make('bike', i, MOTOS);

  // what is drawn: the sleeping look of each kind, moved along
  const draw = {};
  for (const name of ['car', 'bike']) {
    const n = list.filter((v) => v.name === name).length;
    draw[name] = kinds[name].far.map((f) => {
      const mesh = new THREE.InstancedMesh(kinds[name].coarse ? kinds[name].coarse(f) : f.geometry, f.material, n);
      mesh.userData.tinted = f.material === kinds[name].tinted;
      if (mesh.userData.tinted) for (let i = 0; i < n; i++) mesh.setColorAt(i, new THREE.Color(1, 1, 1));
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    });
  }
  const body = personGeometry(), cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.2 });
  const instanced = (g, m, n) => {
    const mesh = new THREE.InstancedMesh(g, m, n);
    for (let i = 0; i < n; i++) mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const riding = [instanced(body.seated.shirt, cloth, MOTOS), instanced(body.seated.rest, cloth, MOTOS)];
  const afoot = [instanced(body.standing.shirt, cloth, MOTOS), instanced(body.standing.rest, cloth, MOTOS)];
  const legs = instanced(body.leg, cloth, MOTOS * 2), helmets = instanced(body.helmet, shell, MOTOS * 2);
    // a soft shadow under each, instead of redrawing the sun's shadows every frame
  const blob = document.createElement('canvas');
  blob.width = blob.height = 64;
  const bg = blob.getContext('2d'), grad = bg.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.62)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  bg.fillStyle = grad;
  bg.fillRect(0, 0, 64, 64);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 }), list.length);
  shade.frustumCulled = false;
  group.add(shade);

  const q = new THREE.Quaternion(), one = V(1, 1, 1), up = V(0, 1, 0), pos = V(), m = new THREE.Matrix4(), size = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), color = new THREE.Color();
  function place(v) {
    const { p, axis, road, dir, off } = v;
    // keep to the right of the road
    p.x = axis === 'x' ? v.u : road - dir * off;
    p.z = axis === 'x' ? road + dir * off : v.u;
    const yaw = (axis === 'x' ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI) - v.steer;
    p.at.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(up, yaw), one);
    p.turn = (yaw / Math.PI) * 2;
    v.object.box.copy(kinds[v.name].box).applyMatrix4(p.at);
  }

  // whoever is knocked off their bike picks themselves up and makes off to the pavement
  const fallen = [], euler = new THREE.Euler(), body4 = new THREE.Matrix4(), part = new THREE.Matrix4(), turn = new THREE.Quaternion();
  function unseat(v) {
    v.ridden = false;
    const heading = V(v.axis === 'x' ? v.dir : 0, 0, v.axis === 'z' ? v.dir : 0), side = V(-heading.z, 0, heading.x);
    fallen.push({
      t: 0, down: 0, shirt: v.shirt, helmet: v.helmet, at: V(v.p.x, 0.4, v.p.z),
      vel: heading.clone().multiplyScalar(v.speed * 0.5).addScaledVector(side, rand(-2.5, 2.5)).setY(rand(3.5, 5)),
      spin: rand(5, 9) * (Math.random() < 0.5 ? -1 : 1), tip: 0, yaw: Math.atan2(heading.x, heading.z),
      // the nearer kerb
      goal: v.axis === 'x' ? V(v.p.x + rand(-4, 4), 0, v.road + v.dir * 8.2) : V(v.road - v.dir * 8.2, 0, v.p.z + rand(-4, 4)),
    });
    if (fallen.length > MOTOS) fallen.shift();
  }
  function fall(dt) {
    for (let i = fallen.length - 1; i >= 0; i--) {
      const f = fallen[i];
      f.t += dt;
      if (f.vel) { // through the air
        f.vel.y -= 9.8 * dt;
        f.at.addScaledVector(f.vel, dt);
        f.tip += f.spin * dt;
        if (f.at.y <= 0.14 && f.vel.y < 0) { f.at.y = 0.14; f.vel = null; f.tip = -1.5; f.t = 0; play('hit', { vol: 0.25, rate: 0.7 }); }
      } else if (f.t < 1.1) f.tip = -1.5; // flat on their back
      else if (f.t < 1.6) { f.tip = -1.5 * (1 - (f.t - 1.1) / 0.5); f.at.y = 0.14 * (1 - (f.t - 1.1) / 0.5); }
      else {
        const dx = f.goal.x - f.at.x, dz = f.goal.z - f.at.z, left = Math.hypot(dx, dz);
        f.tip = 0.14;
        f.yaw = Math.atan2(dx, dz);
        const step = Math.min(left, 4.2 * dt);
        if (left > 0.05) { f.at.x += (dx / left) * step; f.at.z += (dz / left) * step; }
        else f.down += dt;
        f.at.y = Math.max(0, f.at.z === f.goal.z && f.at.x === f.goal.x ? 0.15 : 0) + Math.abs(Math.sin(f.t * 11)) * 0.06;
        if (f.down > 0.6) fallen.splice(i, 1);
      }
    }
  }

  function show() {
    const used = {};
    let riders = 0, helmeted = 0;
    list.forEach((v, i) => {
      const moving = v.on && !v.object.awake;
      shade.setMatrixAt(i, moving ? m.copy(v.p.at).multiply(size.makeScale(v.name === 'car' ? 2.8 : 1.1, 1, v.name === 'car' ? 5.6 : 2.4).setPosition(0, 0.02, 0)) : none);
      if (!moving) return;
      if (v.name !== 'car') {
        for (const r of riding) r.setMatrixAt(riders, v.p.at);
        riding[0].setColorAt(riders, color.set(v.shirt));
        riders++;
        helmets.setMatrixAt(helmeted, m.copy(v.p.at).multiply(part.makeTranslation(0, 1.58, -0.05)));
        helmets.setColorAt(helmeted++, color.set(v.helmet));
      }
      const n = (used[v.name] = (used[v.name] || 0) + 1) - 1;
      for (const mesh of draw[v.name]) {
        mesh.setMatrixAt(n, v.p.at);
        if (mesh.userData.tinted) mesh.setColorAt(n, v.tint);
      }
    });
    fallen.forEach((f, i) => {
      const running = !f.vel && f.t >= 1.6, swing = running ? Math.sin(f.t * 11) * 0.8 : f.vel ? 0.5 : 0.08;
      // tumbling and lying turn about the hips
      body4.compose(pos.set(f.at.x, f.at.y, f.at.z), q.setFromEuler(euler.set(0, f.yaw, 0)), one);
      const hips = f.vel || f.t < 1.6 ? 0.9 * Math.min(1, Math.abs(f.tip)) : 0;
      body4.multiply(part.makeTranslation(0, 0.9 - hips, 0)).multiply(m.makeRotationFromQuaternion(turn.setFromEuler(euler.set(f.tip, 0, 0)))).multiply(part.makeTranslation(0, -0.9, 0));
      for (const x of afoot) x.setMatrixAt(i, body4);
      afoot[0].setColorAt(i, color.set(f.shirt));
      for (const s of [-1, 1]) legs.setMatrixAt(i * 2 + (s > 0), m.copy(body4).multiply(part.compose(pos.set(s * 0.1, 0.92, 0), turn.setFromEuler(euler.set(s * swing, 0, 0)), one)));
      helmets.setMatrixAt(helmeted, m.copy(body4).multiply(part.makeTranslation(0, 1.64, 0)));
      helmets.setColorAt(helmeted++, color.set(f.helmet));
    });
    for (const r of riding) r.count = riders;
    for (const x of afoot) x.count = fallen.length;
    legs.count = fallen.length * 2;
    helmets.count = helmeted;
    for (const name in draw) for (const mesh of draw[name]) { mesh.count = used[name] || 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    for (const x of [...riding, ...afoot, legs, helmets, shade]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
  }

  let honk = 3;
  const eyeAhead = V(), heading = V();
  return {
    /** Back to where they start; returns those that take part at this quality. */
    reset() {
      let car = 0, moto = 0;
      const out = [];
      fallen.length = 0;
      for (const v of list) {
        v.u = v.start;
        v.speed = v.cruise;
        v.wait = v.look = v.steer = 0;
        v.off = v.target = v.lane;
        v.clear = true;
        v.honked = false;
        const taking = v.name === 'car' ? car++ < Math.round(CARS * gfx.cars) : moto++ < Math.round(MOTOS * gfx.cars);
        v.on = false;
        v.ridden = taking && v.name !== 'car';
        place(v);
        if (taking) out.push(v.object);
      }
      show();
      return out;
    },
    update(dt, world, eye) {
      let near = Infinity, pitch = 1;
      honk -= dt;
      for (const v of list) {
        const o = v.object;
        if (o.awake && v.ridden) unseat(v);
        if (!v.on || o.awake || !o.collider) continue;
        heading.set(v.axis === 'x' ? v.dir : 0, 0, v.axis === 'z' ? v.dir : 0);
        // a person on the road ahead: a car waits for them, a motorbike weaves round
        const ahead = eyeAhead.copy(eye).sub(pos.set(v.p.x, eye.y, v.p.z)).dot(heading);
        const across = (v.axis === 'x' ? eye.z - v.road : v.road - eye.x) * v.dir; // where they stand, measured like `off`
        let person = false, weaving = false;
        if (eye.y < 4 && ahead > 0 && ahead < v.front + 8 && across > -1 && across < 7) {
          if (v.name === 'car') person = ahead < v.front + 5 && Math.abs(across - v.off) < 1.7;
          else {
            if (Math.abs(across - v.target) < 1.6) {
              v.target = across + (v.lane >= across ? 1.7 : -1.7);
              if (v.target < 0.4 || v.target > 5.8) v.target = across + (v.lane >= across ? -1.7 : 1.7);
            }
            weaving = Math.abs(across - v.off) < 1.2;
            person = weaving && ahead < v.front + 1.6;
          }
        } else v.target = v.lane;
        const shift = THREE.MathUtils.clamp(v.target - v.off, -2.6 * dt, 2.6 * dt) * Math.min(1, v.speed / 3);
        v.off += shift;
        v.steer += ((dt > 0 && v.speed > 0.5 ? Math.atan(shift / dt / v.speed) : 0) - v.steer) * Math.min(1, dt * 8);
        if ((v.look -= dt) <= 0) {
          v.look = 0.18 + Math.random() * 0.06;
          const hit = world.raycast(V(v.p.x, 0.55, v.p.z).addScaledVector(heading, v.front + 0.3), heading.clone(), true);
          // at a crossing two may wait for each other for ever: after a while one goes
          v.clear = !hit || hit.distance > 2 + v.speed * 0.45 || (hit.object?.traffic && v.wait > 3.5);
        }
        const go = v.clear && !person;
        v.wait = go ? Math.max(0, v.wait - dt * 0.5) : v.wait + dt;
        v.speed += ((go ? v.cruise * (weaving ? 0.45 : 1) : 0) - v.speed) * Math.min(1, dt * (go ? 1.2 : 7));
        // one toot at whoever is in the way, not for as long as they stay
        if (!person && !weaving) v.honked = false;
        else if (!v.honked && honk <= 0) { v.honked = true; honk = 2.5; sweep(520, 510, 0.2, 0.14, 'square'); sweep(660, 650, 0.2, 0.1, 'square', 0.02); }
        v.u += v.speed * v.dir * dt;
        if (v.u * v.dir > HALF + 4) v.u = -v.dir * (HALF + 4);
        place(v);
        // stuck behind a wreck, and nobody near enough to see it go: come round again
        if (v.wait > 9 && Math.hypot(v.p.x - eye.x, v.p.z - eye.z) > 30) { v.u = -v.dir * (HALF + 4); v.wait = 0; place(v); }
        const c = o.box.getCenter(pos);
        o.collider.setTranslation({ x: c.x, y: c.y, z: c.z });
        const d = Math.hypot(v.p.x - eye.x, v.p.z - eye.z);
        if (v.name !== 'car' && d < near) { near = d; pitch = 0.6 + v.speed / 9; }
      }
      fall(dt);
      show();
      if (near < 30) loop('bike', 0.22 * (1 - near / 30), pitch);
      loop('city', 0.09, 1);
      if (honk <= 0) {
        honk = rand(2.5, 9);
        const v = Math.random() < 0.5 ? 440 : 610; // someone, somewhere down the street
        sweep(v, v * 0.98, rand(0.08, 0.3), rand(0.015, 0.045), 'square');
        if (Math.random() < 0.3) play('metal', { vol: 0.06, rate: rand(0.6, 1.4), wet: 1 });
      }
    },
  };
}

/** `objects[i]` is what stands at `plan[i]`. */
export function streetLife(city) {
  const wires = wiring(city.objects, city.plan, city.group), cars = traffic(city);
  return {
    reset() { wires.reset(); return cars.reset(); },
    update(dt, world, eye) { wires.update(world); cars.update(dt, world, eye); },
  };
}
