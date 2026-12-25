// Wood that fits a given crown: a trunk with roots, limbs that fork towards every clump of leaves, each as thick as what it feeds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BARK = 0.8; // metres of trunk per picture

/** `leaves`: geometry of the crown in metres, ground at y = 0. Returns one geometry. */
export function growWood(leaves, { clumps = 30, fork = 2.5, clear = 2.4 } = {}) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rand = (a, b) => a + random() * (b - a);
  const pos = leaves.attributes.position, V = (x, y, z) => new THREE.Vector3(x, y, z), spots = [];
  const count = leaves.index ? leaves.index.count : pos.count, at = (k) => (leaves.index ? leaves.index.getX(k) : k);
  for (let k = 0; k < count; k += 9) { const v = V(0, 0, 0).fromBufferAttribute(pos, at(k)); if (v.y > clear + 0.3) spots.push(v); }
  // middles of the clumps: a few rounds of k-means
  let hubs = Array.from({ length: clumps }, () => spots[Math.floor(random() * spots.length)].clone());
  for (let round = 0; round < 8; round++) {
    const sums = hubs.map(() => [V(0, 0, 0), 0]);
    for (const s of spots) { let best = 0, near = Infinity; hubs.forEach((h, i) => { const d = h.distanceToSquared(s); if (d < near) { near = d; best = i; } }); sums[best][0].add(s); sums[best][1]++; }
    hubs = hubs.map((h, i) => (sums[i][1] ? sums[i][0].divideScalar(sums[i][1]) : h));
  }
  // joints: every one knows its parent; the trunk first
  const joints = [];
  const joint = (p, parent) => { joints.push({ p, parent, far: parent ? parent.far + p.distanceTo(parent.p) : 0, load: 0, kids: 0 }); return joints[joints.length - 1]; };
  let last = null;
  for (let i = 0; i <= 6; i++) { const y = (i / 6) * fork; last = joint(V(Math.sin(y * 1.1) * 0.07, y, Math.sin(y * 0.8 + 1) * 0.06 - 0.05), last); }
  const crotch = last, branches = [joints.slice()];
  hubs.sort((a, b) => a.distanceTo(crotch.p) - b.distanceTo(crotch.p));
  for (const hub of hubs) {
    let from = crotch, cost = Infinity;
    for (const j of joints) {
      if (j.p.y < fork - 0.01) continue;
      const c = j.p.distanceTo(hub) + j.far * 0.45 + j.kids * 0.5;
      if (c < cost) { cost = c; from = j; }
    }
    from.kids++;
    const reach = from.p.distanceTo(hub), n = Math.max(3, Math.round(reach / 0.55)), way = from.parent ? from.p.clone().sub(from.parent.p).normalize() : V(0, 1, 0);
    const bend = from.p.clone().addScaledVector(way, reach * 0.3).add(V(rand(-0.12, 0.12) * reach, reach * 0.16, rand(-0.12, 0.12) * reach)), curve = new THREE.QuadraticBezierCurve3(from.p, bend, hub), line = [from];
    let j = from;
    for (let i = 1; i <= n; i++) {
      const p = curve.getPoint(i / n);
      if (i < n) p.add(V(rand(-1, 1), rand(-0.5, 0.5), rand(-1, 1)).multiplyScalar(0.05));
      p.y = Math.max(p.y, clear);
      line.push((j = joint(p, j)));
    }
    for (let q = j; q; q = q.parent) q.load++;
    branches.push(line);
  }
  // pipe model: the cross-section of a limb is the sum of what it feeds
  const radius = (j) => 0.036 * Math.pow(Math.max(1, j.load), 0.55);
  const parts = branches.map((line, b) => {
    const trunk = b === 0, sides = trunk ? 14 : line[1].load > 3 ? 8 : 5, P = [], N = [], T = [], I = [];
    const start = radius(line[Math.min(1, line.length - 1)]), round = Math.max(1, Math.round((2 * Math.PI * start) / BARK));
    let side = V(1, 0, 0), run = 0;
    line.forEach((j, i) => {
      const a = line[Math.max(0, i - 1)].p, z = line[Math.min(line.length - 1, i + 1)].p, dir = z.clone().sub(a).normalize();
      side = side.addScaledVector(dir, -side.dot(dir)).normalize();
      const up = dir.clone().cross(side), end = !trunk && i === line.length - 1;
      if (i) run += j.p.distanceTo(line[i - 1].p);
      const r = end ? 0.008 : trunk ? radius(line[line.length - 1]) * (1.02 + 0.12 * (1 - i / 6)) : i === 0 ? start * 1.12 : radius(j) * (1 - 0.35 * (i / line.length));
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * Math.PI * 2, root = trunk ? Math.max(0, 1 - run / 0.55) ** 2 * (0.45 + 0.5 * Math.max(0, Math.sin(t * 5 + 1))) : 0, rough = trunk ? 1 + 0.045 * Math.sin(t * 5 + 1 + run) + 0.03 * Math.sin(t * 3 + run * 2) : 1;
        const out = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t));
        P.push(...j.p.clone().addScaledVector(out, r * rough * (1 + root)).toArray()); N.push(...out.toArray()); T.push((k / sides) * round, run / BARK);
      }
      if (i) for (let k = 0; k < sides; k++) { const o = i * (sides + 1) + k, u = o - sides - 1; I.push(u, u + 1, o, o, u + 1, o + 1); }
    });
    const g = new THREE.BufferGeometry().setIndex(I);
    for (const [name, list, size] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    return g;
  });
  return mergeGeometries(parts);
}
