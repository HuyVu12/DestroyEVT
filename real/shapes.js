// Detailed looks for parts whose physics stays one simple convex solid. A part may carry `look`:
// lathe: { lathe: [[r, y], ...], from, to, seg, o, skin } a profile turned around y | pipe: { pipe: [[x, y, z], ...], r, seg } | group: { group: [parts] }
// skin: [y, height] stretches the picture over that range; inside: [y, height, v0, v1] shows another strip of it on every face but the outer one
import * as THREE from 'three';
import { worldPoints } from './models.js';

const CREASE = Math.cos(0.6);

/** Turn a closed or open profile around the y axis. Corners sharper than 35 degrees stay sharp, the rest is smooth. */
function lathe({ lathe: line, from = 0, to = Math.PI * 2, seg = 24, o = [0, 0, 0], skin, inside, turns = 1, closed, lay }) {
  const pos = [], nor = [], uv = [], n = line.length, edges = closed ? n : n - 1;
  const flat = Array.from({ length: edges }, (_, i) => {
    const a = line[i], b = line[(i + 1) % n], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  });
  const normal = (edge, other) => {
    const a = flat[edge], b = flat[other];
    if (!b || a[0] * b[0] + a[1] * b[1] < CREASE) return a;
    const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y);
    return [x / l, y / l];
  };
  const length = line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);
  const strip = (y) => inside[2] + ((inside[3] - inside[2]) * (y - inside[0])) / inside[1];
  let hidden = false;
  const put = (p, q, a, along) => {
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(p[0] * c, p[1], p[0] * s);
    nor.push(q[0] * c, q[1], q[0] * s);
    uv.push((a / (Math.PI * 2)) * turns, hidden ? strip(p[1]) : skin ? (p[1] - skin[0]) / skin[1] : along / length);
  };
  let along = 0;
  for (let i = 0; i < edges; i++) {
    const p = line[i], q = line[(i + 1) % n], step = Math.hypot(q[0] - p[0], q[1] - p[1]);
    hidden = inside && i !== 1;
    const np = normal(i, closed ? (i + n - 1) % n : i - 1), nq = normal(i, closed ? (i + 1) % n : i + 1);
    for (let k = 0; k < seg; k++) {
      const a = from + ((to - from) * k) / seg, b = from + ((to - from) * (k + 1)) / seg;
      put(p, np, a, along); put(q, nq, a, along + step); put(q, nq, b, along + step);
      put(p, np, a, along); put(q, nq, b, along + step); put(p, np, b, along);
    }
    along += step;
  }
  if (closed && to - from < 6.28) for (const [a, side] of [[from, 1], [to, -1]]) {
    const c = Math.cos(a), s = Math.sin(a);
    for (let i = 1; i < n - 1; i++) for (const p of side > 0 ? [line[0], line[i + 1], line[i]] : [line[0], line[i], line[i + 1]]) {
      pos.push(p[0] * c, p[1], p[0] * s);
      nor.push(s * side, 0, -c * side);
      uv.push((a / (Math.PI * 2)) * turns, inside ? strip(p[1]) : skin ? (p[1] - skin[0]) / skin[1] : 0);
    }
  }
  if (lay) for (const list of [pos, nor]) for (let i = 0; i < list.length; i += 3) [list[i], list[i + 1], list[i + 2]] = [list[i + 1], list[i], -list[i + 2]];
  return made(pos, nor, uv).translate(...o);
}
const made = (pos, nor, uv) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
};
function pipe({ pipe: path, r, seg = 7 }) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, Math.max(4, path.length * 3), r, seg).toNonIndexed();
}
/** `draw` makes the geometry of a plain part. */
function group({ group: parts }, draw) {
  const lists = { position: [], normal: [], uv: [] }, m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (const p of parts) {
    const g = draw(p).applyMatrix4(m.compose(new THREE.Vector3(...p.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.r)), one));
    for (const k in lists) for (const v of g.attributes[k].array) lists[k].push(v);
    g.dispose();
  }
  return made(lists.position, lists.normal, lists.uv);
}
export const lookGeometry = (look, draw) => (look.lathe ? lathe(look) : look.pipe ? pipe(look) : group(look, draw));

const rand = (a, b) => a + Math.random() * (b - a);
/** Cut positions between 0 and 1 for `n` pieces, never equal. */
const cuts = (n) => [0, ...Array.from({ length: n - 1 }, (_, i) => (i + 1 + rand(-0.25, 0.25)) / n), 1];
/** Corners that matter for a collider: the farthest point in 26 directions. */
function corners(points) {
  const out = new Set();
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    let best = -Infinity, at = null;
    for (const p of points) { const d = p[0] * x + p[1] * y + p[2] * z; if (d > best) { best = d; at = p; } }
    out.add(at);
  }
  return [...out];
}
const vertices = (geo) => { const a = geo.attributes.position.array, out = []; for (let i = 0; i < a.length; i += 3) out.push([a[i], a[i + 1], a[i + 2]]); return out; };

/**
 * Break a detailed part where such a thing really breaks: a frame between its bars, a hose across, a shell along its height.
 * Returns pieces [{ look, geometry, pts, c }] around their own centres `c`, or null when it cannot be divided.
 */
export function breakLook(look, want, draw) {
  let looks;
  if (look.group) {
    const items = look.group.map((p) => ({ p, pts: worldPoints(p) })), all = items.flatMap((i) => i.pts);
    const lo = [0, 1, 2].map((a) => Math.min(...all.map((q) => q[a]))), size = [0, 1, 2].map((a) => Math.max(...all.map((q) => q[a])) - lo[a]), long = size.indexOf(Math.max(...size));
    // bars longer than half the frame snap in two
    const parts = look.group.flatMap((p) => {
      const axis = p.s === 'box' ? p.size.indexOf(Math.max(...p.size)) : 1, l = p.s === 'box' ? p.size[axis] : p.h;
      if (l < size[long] * 0.5) return [p];
      const step = new THREE.Vector3().setComponent(axis, l / 4).applyEuler(new THREE.Euler(...p.r));
      return [-1, 1].map((s) => ({ ...p, p: p.p.map((v, a) => v + step.getComponent(a) * s), ...(p.s === 'box' ? { size: p.size.map((v, a) => (a === axis ? v / 2 : v)) } : { h: l / 2 }) }));
    });
    if (parts.length < 2) return null;
    const at = cuts(want).map((v) => lo[long] + v * size[long]), bins = Array.from({ length: want }, () => []);
    for (const p of parts) bins[Math.max(0, Math.min(want - 1, at.findIndex((v) => v > p.p[long]) - 1))].push(p);
    looks = bins.filter((b) => b.length).map((group) => ({ group }));
  } else if (look.pipe) {
    const points = new THREE.CatmullRomCurve3(look.pipe.map((p) => new THREE.Vector3(...p))).getPoints(want * 3).map((p) => p.toArray());
    looks = Array.from({ length: want }, (_, i) => ({ ...look, pipe: points.slice(i * 3, i * 3 + 4) }));
  } else {
    const turn = look.to - look.from, whole = turn > 6, around = whole ? Math.max(2, want) : want > 2 ? 2 : 1, up = whole || look.lathe.length !== 4 ? 1 : Math.max(2, Math.round(want / around));
    const a = cuts(around), h = cuts(up), [p, q, r, s] = look.lathe, mix = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
    looks = [];
    for (let i = 0; i < around; i++) for (let k = 0; k < up; k++)
      looks.push({ ...look, from: look.from + turn * a[i], to: look.from + turn * a[i + 1], seg: Math.max(2, Math.ceil(look.seg / around)), ...(up > 1 && { lathe: [mix(p, s, h[k]), mix(q, r, h[k]), mix(q, r, h[k + 1]), mix(p, s, h[k + 1])] }) });
  }
  if (looks.length < 2) return null;
  return looks.map((one) => {
    const pts = corners(one.group ? one.group.flatMap(worldPoints) : vertices(lookGeometry(one, draw)));
    const c = [0, 1, 2].map((a) => (Math.min(...pts.map((q) => q[a])) + Math.max(...pts.map((q) => q[a]))) / 2), less = (q) => q.map((v, a) => v - c[a]);
    const moved = one.group ? { group: one.group.map((p) => ({ ...p, p: less(p.p) })) } : one.pipe ? { ...one, pipe: one.pipe.map(less) } : { ...one, o: less(one.o || [0, 0, 0]) };
    return { look: moved, geometry: lookGeometry(moved, draw), pts: pts.map(less), c };
  });
}
