// Detailed looks for parts whose physics stays one simple convex solid. A part may carry `look`:
// lathe: { lathe: [[r, y], ...], from, to, seg, o, skin } a profile turned around y | pipe: { pipe: [[x, y, z], ...], r, seg } | group: { group: [parts] }
import * as THREE from 'three';

const CREASE = Math.cos(0.6);

/** Turn a closed or open profile around the y axis. Corners sharper than 35 degrees stay sharp, the rest is smooth. */
function lathe({ lathe: line, from = 0, to = Math.PI * 2, seg = 24, o = [0, 0, 0], skin, closed, lay }) {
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
  const put = (p, q, a, along) => {
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(p[0] * c, p[1], p[0] * s);
    nor.push(q[0] * c, q[1], q[0] * s);
    uv.push(a / (Math.PI * 2), skin ? (p[1] - skin[0]) / skin[1] : along / length);
  };
  let along = 0;
  for (let i = 0; i < edges; i++) {
    const p = line[i], q = line[(i + 1) % n], step = Math.hypot(q[0] - p[0], q[1] - p[1]);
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
      uv.push(a / (Math.PI * 2), skin ? (p[1] - skin[0]) / skin[1] : 0);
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
function pipe({ pipe: path, r, seg = 8 }) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, Math.max(4, path.length * 4), r, seg).toNonIndexed();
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
