// Cuts any triangle mesh in two and closes the wound, so scanned objects break without losing their texture.
// Solid: { data: Float32Array, mat: number[] } - three vertices per triangle, STRIDE floats per vertex:
// position 3, normal 3, uv 2, baked light rgb 3. mat holds one material index per triangle.
export const STRIDE = 11;
export const INSIDE = 255; // material index of freshly broken surfaces

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Smooth noise that bends a cut, so a break looks torn instead of sawn. */
const ripple = (x, y, z, seed) =>
  Math.sin(x * 61 + y * 43 + seed) * 0.5 + Math.sin(y * 97 - z * 71 + seed * 2) * 0.3 + Math.sin(z * 157 + x * 131 + seed * 3) * 0.2;

/** Halve the longest edge until every edge is below `grain`, then hand each triangle to `emit`. */
function refineTriangle(a, b, c, grain, emit, depth = 0) {
  const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a), longest = Math.max(ab, bc, ca);
  if (longest <= grain || depth > 8) return emit(a, b, c);
  if (ab === longest) { const q = mix(a, b, 0.5); refineTriangle(a, q, c, grain, emit, depth + 1); return refineTriangle(q, b, c, grain, emit, depth + 1); }
  if (bc === longest) { const q = mix(b, c, 0.5); refineTriangle(a, b, q, grain, emit, depth + 1); return refineTriangle(a, q, c, grain, emit, depth + 1); }
  const q = mix(c, a, 0.5); refineTriangle(a, b, q, grain, emit, depth + 1); refineTriangle(q, b, c, grain, emit, depth + 1);
}

/** Untouched triangles are copied in bulk, new ones appended. */
function assemble(solid, kept, extra) {
  const T = STRIDE * 3, data = new Float32Array(kept.length * T + extra.data.length);
  kept.forEach((t, i) => data.set(solid.data.subarray(t * T, t * T + T), i * T));
  data.set(extra.data, kept.length * T);
  return { data, mat: kept.map((t) => solid.mat[t]).concat(extra.mat) };
}

/**
 * Split along the plane n·p = d. Returns [front, back].
 * `rough`: height of the tear in metres. `grain`: longest edge allowed where the cut passes, so the torn outline has enough points.
 * `triangulate(points2d)` returns index triples; the wound is left open without it.
 */
export function cutSolid(solid, n, d, { rough = 0, grain = 0.06, triangulate, seed = 1 } = {}) {
  const { data, mat } = solid;
  const kept = [[], []], out = [{ data: [], mat: [] }, { data: [], mat: [] }], segments = [];
  const push = (k, m, ...verts) => {
    for (const v of verts) for (let i = 0; i < STRIDE; i++) out[k].data.push(v[i]);
    out[k].mat.push(m);
  };
  const where = (v) => {
    const s = n[0] * v[0] + n[1] * v[1] + n[2] * v[2] - d + (rough && rough * ripple(v[0], v[1], v[2], seed));
    return Math.abs(s) < 1e-6 ? 1e-6 : s; // never exactly on the plane
  };
  const split = (a, b, c, sa, sb, sc, m) => { // a is alone on its side
    const p = mix(a, b, sa / (sa - sb)), q = mix(a, c, sa / (sa - sc));
    const alone = sa > 0 ? 0 : 1;
    push(alone, m, a, p, q);
    push(1 - alone, m, p, b, c);
    push(1 - alone, m, p, c, q);
    segments.push([p, q]);
  };
  const clip = (m) => (a, b, c) => {
    const sa = where(a), sb = where(b), sc = where(c);
    if (sa > 0 && sb > 0 && sc > 0) return push(0, m, a, b, c);
    if (sa < 0 && sb < 0 && sc < 0) return push(1, m, a, b, c);
    if (sa > 0 === sc > 0) return split(b, c, a, sb, sc, sa, m);
    if (sb > 0 === sa > 0) return split(c, a, b, sc, sa, sb, m);
    split(a, b, c, sa, sb, sc, m);
  };
  const T = STRIDE * 3, margin = rough + 1e-6, s = [0, 0, 0];
  for (let t = 0; t < mat.length; t++) {
    for (let k = 0; k < 3; k++) { const i = t * T + k * STRIDE; s[k] = n[0] * data[i] + n[1] * data[i + 1] + n[2] * data[i + 2] - d; }
    if (s[0] > margin && s[1] > margin && s[2] > margin) { kept[0].push(t); continue; }
    if (s[0] < -margin && s[1] < -margin && s[2] < -margin) { kept[1].push(t); continue; }
    const v = [0, 1, 2].map((k) => Array.from(data.subarray(t * T + k * STRIDE, t * T + (k + 1) * STRIDE)));
    if (rough) refineTriangle(...v, grain, clip(mat[t]));
    else clip(mat[t])(...v);
  }
  if (triangulate) for (const loop of loops(segments)) cap(loop, n, push, triangulate);
  return out.map((extra, k) => assemble(solid, kept[k], extra));
}

/** Triangles grouped by material, ready to be drawn as they are. */
export function sortSolid({ data, mat }) {
  const T = STRIDE * 3, order = mat.map((m, t) => t).sort((a, b) => mat[a] - mat[b]), out = new Float32Array(data.length);
  order.forEach((t, i) => out.set(data.subarray(t * T, t * T + T), i * T));
  return { data: out, mat: order.map((t) => mat[t]) };
}

/** Push the surface in around `centre`: metal bends instead of breaking. */
export function dentSolid(solid, centre, dir, radius, depth) {
  const T = STRIDE * 3, kept = [], extra = { data: [], mat: [] };
  const bend = (v) => {
    const r = dist(v, centre);
    if (r >= radius) return v;
    const k = 1 - r / radius, slope = (2 * depth * k) / radius, q = v.slice();
    for (let i = 0; i < 3; i++) {
      q[i] = v[i] + dir[i] * depth * k * k;
      q[3 + i] = v[3 + i] - (slope * (v[i] - centre[i])) / Math.max(r, 1e-4);
    }
    const l = Math.hypot(q[3], q[4], q[5]) || 1;
    q[3] /= l; q[4] /= l; q[5] /= l;
    return q;
  };
  for (let t = 0; t < solid.mat.length; t++) {
    const v = [0, 1, 2].map((k) => Array.from(solid.data.subarray(t * T + k * STRIDE, t * T + (k + 1) * STRIDE)));
    const mid = [0, 1, 2].map((i) => (v[0][i] + v[1][i] + v[2][i]) / 3);
    if (dist(mid, centre) - Math.max(...v.map((p) => dist(p, mid))) > radius) { kept.push(t); continue; }
    refineTriangle(...v, radius / 4, (a, b, c) => {
      for (const p of [a, b, c]) extra.data.push(...bend(p));
      extra.mat.push(solid.mat[t]);
    });
  }
  return assemble(solid, kept, extra);
}

/** The surface with corners closer than `grid` welded: a collision shape with a tenth of the triangles. Corners stay on the real surface. */
export function weld({ data }, grid) {
  const ids = new Map(), vertices = [], indices = [], corner = (i) => {
    const key = `${Math.round(data[i] / grid)},${Math.round(data[i + 1] / grid)},${Math.round(data[i + 2] / grid)}`;
    let id = ids.get(key);
    if (id === undefined) { ids.set(key, (id = vertices.length / 3)); vertices.push(data[i], data[i + 1], data[i + 2]); }
    return id;
  }, seen = new Set();
  for (let i = 0; i < data.length; i += STRIDE * 3) {
    const a = corner(i), b = corner(i + STRIDE), c = corner(i + STRIDE * 2);
    if (a === b || b === c || c === a) continue;
    const key = [a, b, c].sort((x, y) => x - y).join();
    if (!seen.has(key)) { seen.add(key); indices.push(a, b, c); }
  }
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) };
}

/** Convex pieces that together follow a hollow or branching shape (a desk is not its bounding box); at most `most` along each side. */
export function cells({ data }, size = 0.3, most = 4) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < data.length; i += STRIDE) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], data[i + a]); hi[a] = Math.max(hi[a], data[i + a]); }
  const count = lo.map((v, a) => Math.max(1, Math.min(most, Math.round((hi[a] - v) / size))));
  const step = lo.map((v, a) => (hi[a] - v) / count[a] || 1);
  const bins = new Map();
  const drop = (p) => {
    const k = p.map((v, a) => Math.min(count[a] - 1, Math.floor((v - lo[a]) / step[a]))).join();
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(p[0], p[1], p[2], 0, 0, 0, 0, 0, 0, 0, 0);
  };
  const at = (i) => [data[i], data[i + 1], data[i + 2]];
  for (let i = 0; i < data.length; i += STRIDE * 3)
    refineTriangle(at(i), at(i + STRIDE), at(i + STRIDE * 2), size / 2, (a, b, c) => { drop(a); drop(b); drop(c); });
  return [...bins.values()].map((d) => extremePoints({ data: d }));
}

/** Chain loose segments into closed outlines. Scans are not watertight, so small gaps are bridged. */
function loops(segments) {
  const cell = 0.002, buckets = new Map();
  const key = (p) => Math.round(p[0] / cell) + ',' + Math.round(p[1] / cell) + ',' + Math.round(p[2] / cell);
  segments.forEach((s, i) => s.forEach((p, e) => {
    const k = key(p);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push([i, e]);
  }));
  const used = new Uint8Array(segments.length), out = [];
  const next = (p) => {
    const c = p.slice(0, 3).map((v) => Math.round(v / cell));
    let best = null, near = cell * 1.5;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++)
      for (const [i, e] of buckets.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) || []) {
        if (used[i]) continue;
        const d = dist(segments[i][e], p);
        if (d < near) { near = d; best = [i, e]; }
      }
    return best;
  };
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const loop = [segments[i][0], segments[i][1]];
    for (let hop; (hop = next(loop[loop.length - 1])); ) {
      used[hop[0]] = 1;
      loop.push(segments[hop[0]][1 - hop[1]]);
    }
    if (loop.length > 3 && dist(loop[0], loop[loop.length - 1]) < cell) loop.pop();
    if (loop.length >= 3) out.push(loop);
  }
  return out;
}

function cap(loop, n, push, triangulate) {
  const u = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]];
  const lu = Math.hypot(...u);
  u.forEach((v, i) => (u[i] = v / lu));
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const flat = loop.map((p) => [p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * w[0] + p[1] * w[1] + p[2] * w[2]]);
  const vertex = (i, s) => [loop[i][0], loop[i][1], loop[i][2], n[0] * s, n[1] * s, n[2] * s, flat[i][0], flat[i][1], loop[i][8], loop[i][9], loop[i][10]];
  for (const [a, b, c] of triangulate(flat)) {
    const area = (flat[b][0] - flat[a][0]) * (flat[c][1] - flat[a][1]) - (flat[b][1] - flat[a][1]) * (flat[c][0] - flat[a][0]);
    const [i, j] = area > 0 ? [b, c] : [c, b]; // counter-clockwise seen from +n, which is outside the back half
    push(1, INSIDE, vertex(a, 1), vertex(i, 1), vertex(j, 1));
    push(0, INSIDE, vertex(a, -1), vertex(j, -1), vertex(i, -1));
  }
}

/** Signed volume; correct for closed meshes. */
export function volumeOf({ data }) {
  let v = 0;
  for (let i = 0; i < data.length; i += STRIDE * 3) {
    const [a, b, c] = [i, i + STRIDE, i + STRIDE * 2];
    v += data[a] * (data[b + 1] * data[c + 2] - data[b + 2] * data[c + 1]) - data[a + 1] * (data[b] * data[c + 2] - data[b + 2] * data[c]) + data[a + 2] * (data[b] * data[c + 1] - data[b + 1] * data[c]);
  }
  return v / 6;
}

// evenly spread directions on a sphere
const DIRECTIONS = Array.from({ length: 42 }, (_, i) => {
  const y = 1 - (2 * i + 1) / 42, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) DIRECTIONS.push([x, y, z]); // box corners

const DIR = Float32Array.from(DIRECTIONS.flat());
/** The outermost points: enough for a convex collider and for bounds. */
export function extremePoints({ data }) {
  const n = DIRECTIONS.length, best = new Float64Array(n).fill(-Infinity), where = new Int32Array(n);
  // triangles share their corners about six times over, so a dense mesh can be sampled
  const step = STRIDE * Math.ceil(data.length / STRIDE / 5000);
  for (let i = 0; i < data.length; i += step) {
    const x = data[i], y = data[i + 1], z = data[i + 2];
    for (let k = 0, d = 0; k < n; k++, d += 3) {
      const s = x * DIR[d] + y * DIR[d + 1] + z * DIR[d + 2];
      if (s > best[k]) { best[k] = s; where[k] = i; }
    }
  }
  return [...new Set(where)].map((i) => [data[i], data[i + 1], data[i + 2]]);
}
