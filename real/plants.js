// What grows: bananas, bamboo, coconut palms and bushes that can be knocked about, and grass, flowers, reeds and lotus that only
// stand there. All pictures are painted here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { std } from './materials.js';
import { kit } from './models.js';
import { cut } from './terrain.js';

/**
 * A texture of leaves from a canvas. Where nothing is painted it keeps the leaves' own colour under the clear: the small copies the card
 * uses far off are averages, and averaging in black turned distant grass black.
 */
export function leafTexture(canvas) {
  const { width: w, height: h } = canvas, data = canvas.getContext('2d').getImageData(0, 0, w, h).data, out = new Uint8Array(data.length), cell = Math.min(w, 256);
  for (let from = 0; from < w; from += cell) {
    const to = Math.min(w, from + cell), sum = [0, 0, 0];
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = from; x < to; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 200) continue;
      sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2];
      n++;
    }
    for (let y = 0; y < h; y++) for (let x = from; x < to; x++) {
      const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; // the rows of a data texture run upwards
      for (let c = 0; c < 3; c++) out[o + c] = data[i + 3] ? data[i + c] : sum[c] / (n || 1);
      out[o + 3] = data[i + 3];
    }
  }
  const t = new THREE.DataTexture(out, w, h);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Cards of leaves are lit by the normals they are given from both sides; turned round, half of every tuft was lit from under the ground. */
export function bothSidesLit(material) {
  material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif');
  };
  return material;
}

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  let seed = 77;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.lineCap = 'round';
  draw(g, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  return leafTexture(c);
}
const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pickOf = (random, list) => list[Math.floor(random() * list.length)];
/** A pointed leaf from (x, y), `length` long at angle `a`. */
function leaf(g, x, y, a, length, width, colour) {
  const ex = x + Math.cos(a) * length, ey = y + Math.sin(a) * length, mx = (x + ex) / 2, my = (y + ey) / 2, nx = -Math.sin(a) * width, ny = Math.cos(a) * width;
  g.fillStyle = colour;
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx + nx, my + ny, ex, ey); g.quadraticCurveTo(mx - nx, my - ny, x, y); g.fill();
}

const bananaLeaf = () => painted(512, 192, (g, r) => {
  for (let i = 0; i < 90; i++) { // blades either side of the midrib, torn apart here and there
    const x = 30 + (i % 45) * 10.2, side = i < 45 ? -1 : 1, reach = 88 * Math.sin(Math.min(1, x / 480) * Math.PI * 0.86 + 0.24);
    if (r() < 0.07) continue;
    g.strokeStyle = pickOf(r, ['#5c8f2c', '#679a31', '#548329', '#70a337']);
    g.lineWidth = 11.5;
    g.beginPath(); g.moveTo(x, 96); g.quadraticCurveTo(x + 14, 96 + side * reach * 0.6, x + 30, 96 + side * reach); g.stroke();
  }
  g.strokeStyle = '#b9cc6a'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(0, 96); g.lineTo(486, 96); g.stroke();
});
const bambooSpray = () => painted(256, 160, (g, r) => {
  g.strokeStyle = '#8b8a3c'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 80); g.quadraticCurveTo(120, 60, 220, 90); g.stroke();
  for (let i = 0; i < 46; i++) { const x = 10 + r() * 190; leaf(g, x, 76 + (r() - 0.5) * 24, (r() - 0.5) * 2.2 + 0.35, 42 + r() * 34, 9, pickOf(r, ['#6d9431', '#7fa63a', '#5c8229', '#93b447'])); }
});
const frond = () => painted(512, 160, (g, r) => {
  for (let i = 0; i < 120; i++) {
    const t = (i % 60) / 60, x = 20 + t * 450, side = i < 60 ? -1 : 1;
    leaf(g, x, 80, side * (0.95 - t * 0.45) + (r() - 0.5) * 0.12, 82 * (1 - t * 0.6), 6, pickOf(r, ['#4f7d2a', '#5b8a2e', '#3f6b24', '#6f9a37']));
  }
  g.strokeStyle = '#9aa043'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(0, 80); g.lineTo(480, 80); g.stroke();
});
const bushLeaves = () => painted(256, 256, (g, r) => {
  for (let i = 0; i < 330; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    leaf(g, x, y, r() * 7, 18 + r() * 12, 8, pickOf(r, ['#3e6a2b', '#4d7d31', '#5e8c36', '#355a27', '#739a40']));
  }
});

const leafy = (map, color = 0xccd2bc) => bothSidesLit(new THREE.MeshStandardMaterial({ map, color, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82 }));
/** A card `length` long from its stem at the origin, arching by `rise` and falling by `droop` towards its tip. */
function blade(length, width, rise, droop, segments = 6) {
  const g = new THREE.PlaneGeometry(length, width, segments, 1).rotateX(-Math.PI / 2).translate(length / 2, 0, 0), p = g.attributes.position;
  for (let v = 0; v < p.count; v++) { const t = p.getX(v) / length; p.setY(v, length * (rise * t - droop * t * t)); }
  return g;
}
const whole = (list) => { const g = mergeGeometries(list); g.computeVertexNormals(); return g; };

/** Plants that are things: they sleep until disturbed and then break. */
export function plantKinds(kind, scan, simpler) {
  const same = (m) => m, one = (geometry, material, how) => scan(new THREE.Group().add(new THREE.Mesh(geometry, material)), how, same);
  const leaves = (mass) => ({ m: 'plant', mass, section: 1, wall: 0.05, ghost: true, soft: true, hulls: [3, 2] });
  const add = (name, parts, box, ball) => {
    const flat = new Set(parts.flatMap((p) => p.baked).filter((m) => m.alphaTest));
    kind(name, parts, {}, { box: new THREE.Box3(new THREE.Vector3(-box[0], 0, -box[0]), new THREE.Vector3(box[0], box[1], box[0])), ball, coarse: (f) => (flat.has(f.material) ? f.geometry : simpler(f.geometry, 0.07)) });
  };

  { // a banana plant
    const r = rng(12), list = [];
    for (let i = 0; i < 11; i++) {
      const up = i / 11, long = 1.25 + r() * 0.55;
      list.push(blade(long, 0.5 + r() * 0.12, 0.5 + up * 0.75, 0.75 + r() * 0.3).rotateX((r() - 0.5) * 0.35).rotateY(i * 2.4).translate(0, 1.5 + up * 0.55, 0));
    }
    const stem = one(mergeGeometries([new THREE.CylinderGeometry(0.075, 0.13, 1.9, 9, 3).translate(0, 0.95, 0), new THREE.CylinderGeometry(0.05, 0.075, 1.2, 8, 1).translate(0.5, 0.6, 0.3)]), std(0x77853f, 0.75), { m: 'wood', mass: 45, section: 0.02, wall: 0.2, hulls: [1.5, 2] });
    add('banana', [stem, one(whole(list), leafy(bananaLeaf()), leaves(12))], [0.3, 2], [1.6, 2]);
  }
  { // a clump of bamboo
    const r = rng(29), culms = [], sprays = [];
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, d = 0.15 + r() * 0.55, h = 4.4 + r() * 2.8, lean = 0.04 + r() * 0.16, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const tip = (y) => new THREE.Vector3(x + Math.cos(a) * lean * y * (y / h), y, z + Math.sin(a) * lean * y * (y / h));
      for (let k = 0; k < 4; k++) {
        const from = tip((h * k) / 4), to = tip((h * (k + 1)) / 4), way = to.clone().sub(from), len = way.length();
        culms.push(new THREE.CylinderGeometry(0.02 + 0.008 * (3 - k), 0.028 + 0.008 * (3 - k), len * 1.01, 6, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2));
      }
      for (let k = 0; k < 7; k++) {
        const at = tip(h * (0.42 + (k / 7) * 0.58));
        sprays.push(blade(0.85 + r() * 0.5, 0.55, 0.25, 0.6, 3).rotateX((r() - 0.5) * 1.1).rotateY(r() * 7).translate(at.x, at.y, at.z));
      }
    }
    add('bamboo', [one(mergeGeometries(culms), std(0x9aa04a, 0.5), { m: 'bamboo', mass: 90, section: 0.012, wall: 0.1, hulls: [1.5, 2] }), one(whole(sprays), leafy(bambooSpray()), leaves(20))], [0.55, 3], [3.8, 4.2]);
  }
  { // a coconut palm, its trunk bent
    const r = rng(53), H = 6.4, at = (y) => new THREE.Vector3(1.1 * (y / H) ** 2, y, 0), trunk = [], fronds = [];
    for (let k = 0; k < 14; k++) {
      const from = at((H * k) / 14), to = at((H * (k + 1)) / 14), way = to.clone().sub(from), len = way.length();
      trunk.push(new THREE.CylinderGeometry(0.15 - k * 0.0052, 0.172 - k * 0.0052, len, 9, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, 0));
    }
    const top = at(H);
    for (let i = 0; i < 4; i++) trunk.push(new THREE.SphereGeometry(0.13, 9, 7).translate(top.x + Math.cos(i * 1.7) * 0.2, H - 0.2, Math.sin(i * 1.7) * 0.2));
    for (let i = 0; i < 13; i++) {
      const young = i / 13;
      fronds.push(blade(2.4 + r() * 0.6, 0.8, 0.15 + young * 0.95, 0.6 + r() * 0.25, 8).rotateX((r() - 0.5) * 0.4).rotateY(i * 2.4).translate(top.x, H + young * 0.15, 0));
    }
    const stem = one(mergeGeometries(trunk), std(0x8a765a, 0.95), { m: 'wood', mass: 260, section: 0.06, wall: 0.3, hulls: [1.5, 2] });
    add('palm', [stem, one(whole(fronds), leafy(frond()), leaves(45))], [0.22, 5], [4, 4.5]);
  }
  { // a bush
    const r = rng(8), list = [];
    for (let i = 0; i < 22; i++) {
      const a = r() * 7, d = Math.sqrt(r()) * 0.45, y = 0.36 + r() * 0.45;
      list.push(new THREE.PlaneGeometry(0.62, 0.62).rotateX((r() - 0.5) * 1.8).rotateY(r() * 7).translate(Math.cos(a) * d, y, Math.sin(a) * d));
    }
    list.push(new THREE.PlaneGeometry(0.9, 0.55).translate(0, 0.27, 0), new THREE.PlaneGeometry(0.9, 0.55).rotateY(Math.PI / 2).translate(0, 0.27, 0));
    const g = whole(list), p = g.attributes.position;
    for (let v = 0; v < p.count; v++) if (p.getY(v) < 0) p.setY(v, 0);
    for (let v = 0; v < p.count; v++) g.attributes.normal.setXYZ(v, p.getX(v) * 0.8, 1, p.getZ(v) * 0.8); // lit as one mound
    add('bush', [one(g, leafy(bushLeaves()), leaves(10))], [0.3, 0.8], [0.5, 1]);
  }
}

// ---------- what only stands there ----------
/** Width and height of each sort of tuft, in the order they are painted. */
const TUFTS = [[0.55, 0.3], [0.75, 0.7], [0.6, 0.42], [0.6, 0.42], [0.8, 1.45]];
export const [GRASS, TALL, YELLOW, WHITE, REED] = [0, 1, 2, 3, 4];
const tuftPictures = () => painted(1280, 256, (g, r) => {
  const blades = (cell, n, colours, low, high, width, spread) => {
    for (let i = 0; i < n; i++) {
      const x = cell * 256 + 128 + (r() - 0.5) * spread, tip = THREE.MathUtils.clamp(x + (r() - 0.5) * 130, cell * 256 + 6, cell * 256 + 250), top = high + r() * (low - high);
      g.strokeStyle = pickOf(r, colours);
      g.lineWidth = width * (0.6 + r() * 0.8);
      g.beginPath(); g.moveTo(x, 258); g.quadraticCurveTo((x + tip) / 2, top, tip, top + 14 + r() * 30); g.stroke();
    }
  };
  const green = ['#5f8a2c', '#76993a', '#4f7727', '#8ca646', '#a3a852'];
  blades(0, 90, green, 190, 40, 6, 120);
  blades(1, 70, green, 120, 10, 5, 90);
  for (let i = 0; i < 16; i++) { const x = 256 + 30 + r() * 196, y = 14 + r() * 80; for (let k = 0; k < 9; k++) leaf(g, x + (r() - 0.5) * 8, y + k * 5, -1.57 + (r() - 0.5), 12, 4, '#c9b36a'); }
  for (const [cell, petals] of [[2, ['#f4cf2a', '#f7dc4e', '#eeb916']], [3, ['#f2f2ee', '#e9e6f4', '#b58ad8', '#d9d2ee']]]) {
    blades(cell, 50, green, 200, 90, 5, 110);
    for (let i = 0; i < 16; i++) {
      const x = cell * 256 + 28 + r() * 200, y = 40 + r() * 120;
      g.strokeStyle = '#55792a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cell * 256 + 128 + (r() - 0.5) * 60, 256); g.quadraticCurveTo(x, 200, x, y); g.stroke();
      const colour = pickOf(r, petals);
      for (let k = 0; k < 6; k++) leaf(g, x, y, (k / 6) * 6.283, 15 + r() * 5, 8, colour);
      g.fillStyle = '#c8861a'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
    }
  }
  blades(4, 46, ['#6f8f3a', '#87a04a', '#5c7d30', '#a9a25a'], 110, 8, 6, 80);
  for (let i = 0; i < 7; i++) {
    const x = 4 * 256 + 48 + r() * 160, y = 16 + r() * 60;
    g.strokeStyle = '#8a8c4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 256); g.lineTo(x, y); g.stroke();
    g.strokeStyle = '#5a3a1e'; g.lineWidth = 13; g.beginPath(); g.moveTo(x, y + 16); g.lineTo(x, y + 62); g.stroke();
  }
});

/**
 * Tufts at `items`: `[x, y, z, sort, scale]`. They are joined into one mesh per 20 m square, so that what is behind or far off costs
 * nothing. `tick(eye, far)` hides squares beyond `far` metres.
 */
export function tufts(items) {
  const TILE = 20, group = new THREE.Group(), squares = new Map(), random = rng(61);
  const material = cut(leafy(tuftPictures(), 0xaab292), true);
  for (const item of items) {
    const key = Math.floor(item[0] / TILE) + ',' + Math.floor(item[2] / TILE);
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key).push(item);
  }
  for (const list of squares.values()) {
    const at = new Float32Array(list.length * 36), uv = new Float32Array(list.length * 24), normal = new Float32Array(list.length * 36), index = [];
    list.forEach(([x, y, z, sort, scale], n) => {
      const [w, h] = TUFTS[sort], turn = random() * 3.14, size = scale * (0.75 + random() * 0.5);
      for (let c = 0; c < 3; c++) {
        const a = turn + (c * Math.PI) / 3, dx = (Math.cos(a) * w * size) / 2, dz = (Math.sin(a) * w * size) / 2, v = n * 12 + c * 4;
        at.set([x - dx, y - 0.03, z - dz, x + dx, y - 0.03, z + dz, x - dx, y + h * size, z - dz, x + dx, y + h * size, z + dz], v * 3);
        const u0 = (sort + 0.01) / 5, u1 = (sort + 0.99) / 5;
        uv.set([u0, 0, u1, 0, u0, 1, u1, 1], v * 2);
        for (let k = 0; k < 4; k++) normal.set([0, 1, 0], (v + k) * 3); // lit as the ground is
        index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group,
    tick(eye, far) { for (const m of group.children) m.visible = m.geometry.boundingSphere.center.distanceTo(eye) < far + m.geometry.boundingSphere.radius; },
  };
}

/** Lotus pads and a few flowers on still water at height `level`, at `spots`: `[x, z]`. */
export function lotus(spots, level) {
  const random = rng(17), pads = [], petals = [], stalks = [];
  for (const [x, z] of spots) {
    const r = 0.2 + random() * 0.24;
    pads.push(new THREE.CircleGeometry(r, 16, random() * 6, 5.9).rotateX(-Math.PI / 2).translate(x, level + 0.012 + random() * 0.006, z));
    if (random() > 0.22) continue;
    const fx = x + r * 0.8, fz = z + r * 0.5, high = level + 0.16 + random() * 0.2;
    stalks.push(new THREE.CylinderGeometry(0.012, 0.012, high - level + 0.2, 5).translate(fx, (high + level - 0.2) / 2, fz));
    for (let k = 0; k < 11; k++) {
      const open = k < 7 ? 0.9 : 0.35, a = (k / (k < 7 ? 7 : 4)) * 6.283 + k;
      petals.push(new THREE.SphereGeometry(1, 7, 5).scale(0.085, 0.02, 0.042).translate(0.07, 0, 0).rotateZ(1.4 - open).rotateY(a).translate(fx, high, fz));
    }
    petals.push(new THREE.CylinderGeometry(0.028, 0.02, 0.03, 8).translate(fx, high + 0.015, fz));
  }
  const group = new THREE.Group();
  for (const [list, material] of [[pads, new THREE.MeshStandardMaterial({ color: 0x4c7a38, roughness: 0.5, side: THREE.DoubleSide })], [petals, std(0xe98fb4, 0.55)], [stalks, std(0x5d7a34, 0.8)]]) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** A plank footbridge along z at `x`, its middle at `z`, `half` metres to each end. It is built of parts: it can be broken. */
export function footbridge(x, z, half) {
  const { parts, box } = kit(), W = 1.8;
  for (const s of [-1, 1]) box('concrete', x, -0.15, z + s * (half + 0.1), 2.3, 0.34, 0.8);
  const spans = Math.ceil((half * 2) / 2.4), L = (half * 2) / spans;
  for (let i = 0; i < spans; i++) for (const s of [-1, 1]) box('wood', x + s * 0.74, 0.1, z - half + (i + 0.5) * L, 0.14, 0.16, L - 0.01);
  for (let i = 1; i < spans; i++) for (const s of [-1, 1]) box('wood', x + s * 0.74, -0.75, z - half + i * L, 0.16, 1.54, 0.16);
  const planks = Math.round((half * 2 + 0.6) / 0.34);
  for (let i = 0; i < planks; i++) box('wood', x, 0.21, z - half - 0.3 + (i + 0.5) * 0.34, W, 0.06, 0.325);
  for (const s of [-1, 1]) {
    for (let i = 0; i <= spans; i++) box('wood', x + s * 0.86, 0.71, z - half + i * L, 0.08, 0.94, 0.08);
    for (let i = 0; i < spans; i++) box('wood', x + s * 0.86, 1.2, z - half + (i + 0.5) * L, 0.07, 0.07, L - 0.01);
  }
  return parts;
}
