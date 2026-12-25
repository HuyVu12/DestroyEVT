// Breaks a scanned mesh into shards. Runs in workers, because one sofa takes longer than a frame.
import { cutSolid, extremePoints, sortSolid, STRIDE } from './meshcut.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const middle = (pts) => [0, 1, 2].map((a) => pts.reduce((n, p) => n + p[a], 0) / pts.length);
/** Bounding-box volume, good enough to share out the mass. */
const span = (pts) => [0, 1, 2].reduce((v, a) => v * Math.max(0.002, Math.max(...pts.map((p) => p[a])) - Math.min(...pts.map((p) => p[a]))), 1);

/** Small shards near `hit`, big ones further away. Returns shards around their own centre `c`, `share` of the mass each. */
export function shatter({ solid, pts, hit, want, cut, long }, triangulate) {
  const rough = cut === 'radial' ? 0 : cut === 'splinter' ? 0.016 : 0.007;
  const chunks = [{ solid, pts }];
  for (let tries = 0; chunks.length < want && tries < want * 2; tries++) {
    const weight = (k) => {
      const c = middle(k.pts);
      return Math.cbrt(span(k.pts)) / (0.12 + Math.hypot(c[0] - hit[0], c[1] - hit[1], c[2] - hit[2]));
    };
    let pick = 0;
    chunks.forEach((c, i) => { if (weight(c) > weight(chunks[pick])) pick = i; });
    const chunk = chunks[pick], c = middle(chunk.pts), n = [rand(-1, 1), rand(-1, 1), rand(-1, 1)];
    if (cut === 'splinter') {
      if (tries % 3 === 0) { n.forEach((v, a) => (n[a] = v * 0.35)); n[long] = 1; } // snap across the grain
      else n[long] *= 0.12; // splinter along it
    }
    const l = Math.hypot(...n);
    if (l < 1e-2) continue;
    n.forEach((v, a) => (n[a] = v / l));
    const size = Math.cbrt(span(chunk.pts));
    const through = c.map((v, a) => v + (tries < want / 2 ? clamp(hit[a] - v, -size * 0.3, size * 0.3) : 0) + rand(-0.12, 0.12) * size);
    const d = n[0] * through[0] + n[1] * through[1] + n[2] * through[2];
    const halves = cutSolid(chunk.solid, n, d, { rough: Math.min(rough, size * 0.05), grain: Math.max(0.03, size * 0.12), triangulate, seed: rand(0, 99) });
    if (halves.some((h) => h.mat.length < 4)) continue;
    const made = halves.map((h) => ({ solid: h, pts: extremePoints(h) }));
    if (made.some((m) => m.pts.length < 4)) continue;
    chunks.splice(pick, 1, ...made);
  }
  if (chunks.length < 2) return [];
  const bulk = chunks.reduce((n, c) => n + span(c.pts), 0);
  return chunks.map((k) => {
    const c = middle(k.pts), s = sortSolid(k.solid);
    for (let i = 0; i < s.data.length; i += STRIDE) for (let a = 0; a < 3; a++) s.data[i + a] -= c[a];
    return { c, solid: s, pts: k.pts.map((p) => p.map((v, a) => v - c[a])), share: span(k.pts) / bulk };
  });
}
