// A 66 m two-stage launch vehicle on its pad, at full size. Pure data like the other models; `look` holds the fine shapes.
import { kit } from './models.js';
import { ladder } from './ladder.js';

const PI = Math.PI, TAU = PI * 2;
const tidy = (v) => Math.round(v * 1e4) / 1e4;

const polar = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

/** A profile [[r, y], ...] turned around the vertical through (x, z). One convex solid for the physics. */
export const turner = (hull) => (m, x, z, profile, { from = 0, to = TAU, seg = 24, skin, inside, turns, closed, ...extra } = {}) => {
  const steps = to - from < 6 ? 2 : 10, pts = [];
  for (let i = 0; i <= steps; i++) for (const [r, y] of profile) { const [px, , pz] = polar(Math.max(r, 0.004), from + ((to - from) * i) / steps, 0); pts.push([tidy(x + px), y, tidy(z + pz)]); }
  const part = hull(m, pts, extra);
  part.pts = part.pts.map((q) => q.map(tidy));
  // the drawn copy hangs on the same centre
  part.look = { lathe: profile.map(([r, y]) => [r, tidy(y - part.p[1])]), from, to, seg, closed, o: [tidy(x - part.p[0]), 0, tidy(z - part.p[2])], ...(turns && { turns }), ...(skin && { skin: [tidy(skin[0] - part.p[1]), skin[1]] }), ...(inside && { inside: [tidy(inside[0] - part.p[1]), ...inside.slice(1)] }) };
  return part;
};
/** An oil drum: [radius, height] from the bottom up. */
export const DRUM = [[0.01, 0], [0.29, 0], [0.3, 0.02], [0.285, 0.05], [0.285, 0.28], [0.3, 0.3], [0.285, 0.32], [0.285, 0.58], [0.3, 0.6], [0.285, 0.62], [0.285, 0.85], [0.3, 0.87], [0.28, 0.88], [0.27, 0.86], [0.01, 0.86]];
export const CONE = [[0.2, 0], [0.2, 0.03], [0.15, 0.035], [0.03, 0.68], [0.01, 0.69]];

export function rocket() {
  const { parts, box, cyl, hull } = kit();
  const R = 2.2, WIDE = 2.75, N = 18, PAD = 0.5, BASE = 4.6, RING = 2, RINGS = 23, SKIN = [BASE, 60];
  const turned = turner(hull);
  /** A curved panel ring: `n` sheets of thickness `t`. */
  const ring = (m, y0, y1, r0, r1, t, n, extra = {}) => {
    for (let i = 0; i < n; i++)
      turned(m, 0, 0, [[r0 - t, y0], [r0, y0], [r1, y1], [Math.max(r1 - t, 0.02), y1]], { from: (i / n) * TAU, to: ((i + 1) / n) * TAU, seg: Math.max(2, Math.round(72 / n)), closed: true, ...(m === 'rocketSkin' && { inside: [y0, y1 - y0, 58.3 / 60, 59.8 / 60] }), ...extra });
  };
  /** One breakable box that is drawn as many small pieces. `make` receives a fresh kit in the box's own frame. */
  const cluster = (m, x, y, z, w, h, d, make, extra) => {
    const k = kit(), part = box(m, x, y, z, w, h, d, extra);
    make({
      box: (...a) => { k.box(m, ...a); k.parts.at(-1).sharp = true; }, cyl: (...a) => k.cyl(m, ...a),
      /** Straight bar between two points. */
      bar: (a, b, r, seg = 5) => { const v = b.map((q, i) => q - a[i]), l = Math.hypot(...v); k.cyl(m, ...a.map((q, i) => (q + b[i]) / 2), r, l, 'y', seg); Object.assign(k.parts.at(-1), { r: aim(v, l), sharp: true }); },
    });
    part.look = { group: k.parts };
    return part;
  };
  const hose = (m, path, r, extra) => {
    const part = hull(m, path.flatMap(([x, y, z]) => [-r, r].flatMap((e) => [[x + e, y, z], [x, y + e, z], [x, y, z + e]])), extra);
    part.look = { pipe: path.map((q) => q.map((v, a) => tidy(v - part.p[a]))), r };
    return part;
  };

  // ---------- pad ----------
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const x = -12 + i * 4, z = -12 + j * 4, soot = Math.max(0.32, Math.min(1, Math.hypot(x, z) / 11));
    box('concrete', x, PAD / 2, z, 3.985, PAD, 3.985, { tint: Math.round(soot * 255) * 0x10101 });
  }
  // steel wedge that turns the flames sideways
  for (const s of [-1, 1]) hull('scorched', [-1.9, 1.9].flatMap((z) => [[0, PAD, z], [0, 1.75, z], [s * 0.9, 1.05, z], [s * 2.1, PAD, z], [s * 2.1, PAD + 0.08, z]]));

  // launch table: four legs, a square of girders, four clamps that hold the skirt
  const table = BASE - 0.55;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4, [x, , z] = polar(3.6, a, 0), h = table - 0.35 - PAD, w = 0.95;
    cluster('gantry', x, PAD + h / 2, z, w, h, w, ({ box: b, bar }) => {
      const e = w / 2 - 0.09, half = h / 2;
      for (const px of [-e, e]) for (const pz of [-e, e]) b(px, 0, pz, 0.17, h, 0.17);
      for (const y of [-half + 0.06, 0, half - 0.06]) for (const s of [-e, e]) { b(0, y, s, w - 0.2, 0.12, 0.1); b(s, y, 0, 0.1, 0.12, w - 0.2); }
      for (const s of [-e, e]) for (const y of [-half / 2, half / 2]) { bar([-e, y - half / 2 + 0.1, s], [e, y + half / 2 - 0.1, s], 0.035); bar([s, y + half / 2 - 0.1, -e], [s, y - half / 2 + 0.1, e], 0.035); }
      b(0, -half + 0.03, 0, w + 0.25, 0.06, w + 0.25);
    }, { bear: 'hull', band: -1 });
    cluster('gantry', ...polar(R + 0.38, (i / 4) * TAU, table + 0.35), 0.8, 1.2, 0.6, ({ box: b, cyl: c }) => {
      for (const s of [-0.2, 0.2]) { b(0.1, -0.2, s, 0.5, 0.75, 0.06); b(-0.12, 0.3, s, 0.42, 0.3, 0.06); }
      c(0.1, 0.05, 0, 0.08, 0.52, 'z', 10); c(0.12, -0.35, 0, 0.1, 0.4, 'y', 10); b(-0.3, 0.42, 0, 0.12, 0.16, 0.5);
    }, { r: [0, -(i / 4) * TAU, 0] });
  }
  for (const s of [-1, 1]) for (const along of [0, 1]) {
    const L = along ? 5.06 : 6.2, D = 0.55;
    cluster('gantry', along ? s * 2.85 : 0, table - 0.05, along ? 0 : s * 2.85, along ? D : L, 0.6, along ? L : D, ({ box: b }) => {
      const put = (u, y, v, l, h, t) => (along ? b(v, y, u, t, h, l) : b(u, y, v, l, h, t));
      put(0, 0.27, 0, L, 0.06, D); put(0, -0.27, 0, L, 0.06, D); put(0, 0, 0, L, 0.5, 0.06);
      for (let k = 0; k < 9; k++) put(-L / 2 + (L * (k + 0.5)) / 9, 0, 0, 0.03, 0.5, D - 0.06);
    });
  }
  for (const s of [-1, 1]) for (const q of [-1, 1]) cyl('gantry', s * 2.62, table + 0.3, q * 1.25, 0.05, 0.12, 'y', 8);
  for (const [r, p] of [[4.3, 0.09], [4.55, 0.06]]) for (let i = 0; i < 4; i++) { // deluge water main around the mount
    const a = (i / 4) * TAU;
    hose('pipeBlue', [0, 1, 2, 3, 4].map((k) => polar(r, a + (k / 16) * TAU, PAD + p)), p);
  }

  // ---------- nine engines ----------
  const bell = [[0.46, 2.85], [0.44, 3.05], [0.39, 3.3], [0.31, 3.55], [0.2, 3.76], [0.13, 3.87]];
  for (let e = 0; e < 9; e++) {
    const [x, , z] = e ? polar(1.38, ((e - 1) / 8) * TAU, 0) : [0, 0, 0], out = e ? ((e - 1) / 8) * TAU : 0;
    turned('nozzle', x, z, [...bell, ...bell.map(([r, y]) => [r - 0.018, y]).reverse()], { seg: 28, closed: true });
    turned('copper', x, z, [[0.12, 3.86], [0.2, 3.94], [0.21, 4.18], [0.24, 4.2], [0.24, 4.27], [0.17, 4.3], [0.17, 4.42], [0.1, 4.45]], { seg: 20 });
    turned('steelDark', x, z, [[0.33, 3.42], [0.39, 3.45], [0.4, 3.5], [0.36, 3.54], [0.31, 3.52]], { seg: 28, closed: true }); // coolant ring
    cluster('braid', x + Math.cos(out) * 0.3, 4.12, z + Math.sin(out) * 0.3, 0.3, 0.66, 0.5, ({ cyl: c, bar }) => {
      c(0.03, 0.05, 0, 0.1, 0.42, 'y', 12); c(0.03, 0.29, 0, 0.065, 0.1, 'y', 10); c(0.03, -0.2, 0, 0.07, 0.1, 'y', 10);
      bar([0.03, -0.24, 0], [-0.1, -0.3, 0.2], 0.035); bar([0.03, 0.1, 0], [-0.13, 0.16, -0.2], 0.03); bar([-0.1, -0.3, 0.2], [-0.13, 0.3, 0.22], 0.022);
      for (const s of [-1, 1]) bar([0.1, -0.31, s * 0.12], [0.06, 0.32, s * 0.2], 0.018);
    }, { r: [0, -out, 0] });
  }
  turned('scorched', 0, 0, [[0.01, 4.46], [2.02, 4.46], [2.02, 4.62], [0.01, 4.62]], { seg: 48 });

  // ---------- body ----------
  /** T-section of a stiffening frame against the skin at radius r. */
  const frame = (r, y) => [[r - 0.13, y - 0.012], [r - 0.012, y - 0.012], [r - 0.012, y - 0.06], [r, y - 0.06], [r, y + 0.06], [r - 0.012, y + 0.06], [r - 0.012, y + 0.012], [r - 0.13, y + 0.012]];
  for (let k = 0; k < RINGS; k++) {
    const y = BASE + k * RING;
    ring(k === 15 || k === 16 ? 'carbon' : 'rocketSkin', y, y + RING, R, R, 0.1, N, { bear: 'hull', band: k, skin: SKIN });
    if (k % 2) for (let i = 0; i < 6; i++) turned('alloy', 0, 0, frame(R - 0.1, y), { from: (i / 6) * TAU, to: ((i + 1) / 6) * TAU, seg: 12, closed: true, inner: true });
    for (const [a, w] of [[0.62, 0.3], [3.93, 0.2]]) { // cable and feed line covers
      const [x, , z] = polar(R + 0.06, a, 0);
      box('white', x, y + RING / 2, z, 0.16, RING - 0.004, w, { r: [0, -a, 0], sharp: true });
    }
  }
  const top = BASE + RINGS * RING;
  // ---------- inside: thin welded tanks between ring frames ----------
  const T = 1.94, DOME = 1.05;
  const dome = (y, up) => { // an elliptic end cap, `up` or down
    const line = [];
    for (let i = 0; i <= 8; i++) { const t = (i / 8) * (PI / 2); line.push([Math.max(0.01, T * Math.cos(t)), y + up * DOME * Math.sin(t)]); }
    const inner = line.map(([r, v]) => [Math.max(0.005, r - 0.03), v - up * 0.03]).reverse();
    turned('dome', 0, 0, up > 0 ? [...line, ...inner] : [...line, ...inner].reverse(), { seg: 40, closed: true, fuel: true, inner: true });
  };
  const tank = (from, to) => {
    const n = Math.round((to - from) / 2.4), h = (to - from) / n;
    for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) {
      const y = from + k * h, turn = (k % 2) * (PI / 3); // seams are staggered, as on a real one
      turned('tankSkin', 0, 0, [[T - 0.03, y], [T, y], [T, y + h], [T - 0.03, y + h]], { from: turn + (i / 3) * TAU, to: turn + ((i + 1) / 3) * TAU, seg: 14, closed: true, turns: 9, skin: [y, h * 2], inside: [y, h, 0.5, 1], fuel: true, inner: true });
    }
    dome(from, -1); dome(to, 1);
  };
  tank(BASE + 1.4, BASE + 8.6); // kerosene
  tank(BASE + 12.6, BASE + 27); // oxygen
  tank(BASE + 35.4, BASE + 38.2); tank(BASE + 41, BASE + 44.4);
  // the oxygen line runs down through the kerosene tank to the engines
  for (let k = 0; k < 4; k++) cyl('braid', 0, BASE + 0.35 + (k + 0.5) * 2.8, 0, 0.17, 2.79, 'y', 16, { inner: true });
  for (let k = 0; k < 4; k++) turned('alloy', 0, 0, [[0.17, BASE + 0.3 + k * 2.8], [0.25, BASE + 0.3 + k * 2.8], [0.25, BASE + 0.38 + k * 2.8], [0.17, BASE + 0.38 + k * 2.8]], { seg: 20, closed: true, inner: true });
  // floors of radial beams carry the engine of the upper stage and the payload
  for (const y of [BASE + 10.2, BASE + 29.75, BASE + 39.7, top - 0.2]) {
    cluster('alloy', 0, y, 0, 4.1, 0.3, 4.1, ({ box: b }) => {
      b(0, 0.13, 0, 0.9, 0.04, 0.9);
      for (let i = 0; i < 4; i++) for (const [dy, w, h] of [[0.13, 0.16, 0.03], [0, 0.03, 0.26], [-0.13, 0.16, 0.03]]) b(0, dy, 0, 4.1, h, w, { r: [0, (i * PI) / 4, 0] });
    }, { inner: true });
    // round these floors: pressure bottles, avionics, wiring
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26, [x, , z] = polar(1.45, a, 0);
      if (i % 2) turned('bottle', x, z, Array.from({ length: 11 }, (_, t) => { const q = (t / 10) * PI - PI / 2; return [Math.max(0.01, 0.3 * Math.cos(q)), y + 0.49 + 0.34 * Math.sin(q)]; }), { seg: 24, inner: true });
      else cluster('avionics', x, y + 0.34, z, 0.5, 0.38, 0.4, ({ box: b, cyl: c }) => { b(0, 0, 0, 0.5, 0.34, 0.36); for (let t = 0; t < 7; t++) b(-0.21 + t * 0.07, 0.18, 0, 0.012, 0.03, 0.34); for (const t of [-0.15, 0, 0.15]) c(t, 0, 0.19, 0.03, 0.04, 'z', 10); }, { r: [0, -a, 0], inner: true });
    }
  }
  // cable looms and pressure lines in the gap between tank and skin
  for (const [a, m, r] of [[0.9, 'rubber', 0.028], [2.2, 'copper', 0.018], [3.4, 'rubber', 0.028], [5.2, 'steel', 0.022]]) for (let k = 0; k < 11; k++) {
    if (k === 7) continue; // the interstage is empty
    const y = BASE + 0.4 + k * 4;
    hose(m, [0, 1, 2, 3].map((t) => polar(2.02, a + [0, 0.012, -0.012, 0][t], y + t * 1.333)), r, { inner: true });
  }
  // second-stage engine inside the interstage
  turned('nozzle', 0, 0, [[1.25, BASE + 30.2], [1.1, BASE + 31], [0.8, BASE + 32], [0.4, BASE + 32.9], [0.2, BASE + 33.3]], { seg: 32 });
  turned('copper', 0, 0, [[0.2, BASE + 33.3], [0.3, BASE + 33.5], [0.3, BASE + 34], [0.12, BASE + 34.4]], { seg: 20 });

  // payload fairing: adapter cone, barrel, ogive
  const shape = [[R, 0], [WIDE, 1.4], [WIDE, 3.4], [WIDE, 5.4], [2.62, 7], [2.3, 8.5], [1.78, 9.9], [1.1, 11], [0.42, 11.65]];
  for (let i = 0; i < shape.length - 1; i++) ring('rocketSkin', top + shape[i][1], top + shape[i + 1][1], shape[i][0], shape[i + 1][0], 0.07, i > 5 ? 9 : N, { skin: SKIN });
  turned('rocketSkin', 0, 0, [[0.43, top + 11.64], [0.36, top + 11.72], [0.22, top + 11.8], [0.01, top + 11.84]], { seg: 24, skin: SKIN });
  // the satellite nobody sees until the fairing cracks
  turned('alloy', 0, 0, [[1.2, top - 0.02], [0.8, top + 1.2], [0.01, top + 1.2]], { seg: 24 });
  box('foil', 0, top + 2.75, 0, 1.9, 3.1, 1.9);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box('solar', s * (0.98 + k * 0.06), top + 2.75, 0, 0.05, 2.8, 1.7);
  turned('white', 0, 0, [[0.12, top + 4.3], [0.5, top + 4.45], [0.95, top + 4.85], [0.97, top + 4.88], [0.45, top + 4.52], [0.02, top + 4.42]], { seg: 28 });

  // four landing legs folded against the hull, four titanium grid fins folded under the interstage
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.2;
    const at = (r, y, t) => [Math.cos(a) * r - Math.sin(a) * t, y, Math.sin(a) * r + Math.cos(a) * t];
    for (const [y0, y1, w0, w1, d0, d1] of [[0.6, 3.2, 0.95, 0.85, 0.42, 0.4], [3.2, 6, 0.85, 0.62, 0.4, 0.33], [6, 9, 0.62, 0.3, 0.33, 0.14]])
      hull('carbon', [[y0, w0, d0], [y1 - 0.004, w1, d1]].flatMap(([y, w, d]) => [[-w, -0.14], [-w * 0.8, d * 0.6], [-w * 0.35, d], [w * 0.35, d], [w * 0.8, d * 0.6], [w, -0.14]].map(([t, r]) => at(R + r, BASE + y, t))));
    cyl('titan', ...at(R + 0.1, BASE + 0.45, 0), 0.11, 1.3, 'y', 12, { r: [PI / 2, 0, a] });
    const b = a + PI / 4, fin = polar(R + 0.2, b, BASE + 28.6);
    const lattice = cluster('titan', ...fin, 0.2, 1.9, 1.5, ({ box: g }) => {
      for (const s of [-0.72, 0.72]) g(0, 0, s, 0.2, 1.9, 0.05);
      for (const y of [-0.92, 0.92]) g(0, y, 0, 0.2, 0.05, 1.5);
    }, { r: [0, -b, 0] });
    lattice.look.group.push(...finBlades());
    box('titan', ...polar(R + 0.12, b, BASE + 29.75), 0.24, 0.36, 0.7, { r: [0, -b, 0] });
    cluster('white', ...polar(R + 0.12, b + 0.45, BASE + 29.6), 0.24, 0.7, 0.5, ({ box: g, cyl: c }) => { g(0, 0, 0, 0.22, 0.7, 0.5); for (const s of [-0.13, 0.13]) c(0.12, 0.18, s, 0.05, 0.04, 'x', 10); }, { r: [0, -(b + 0.45), 0] }); // cold gas thrusters
  }

  // ---------- tower ----------
  const gx = -7.6, H = 3, LEVELS = 20, half = 1.5;
  for (let k = 0; k < LEVELS; k++) {
    const y0 = PAD + k * H, mid = y0 + H / 2;
    for (const x of [-half, half]) for (const z of [-half, half]) box('gantry', gx + x, mid, z, 0.24, H - 0.004, 0.24, { bear: 'tower', band: k, sharp: true });
    for (const z of [-half, half]) cluster('gantry', gx, mid, z, 2.76, H - 0.02, 0.16, ({ box: b, bar }) => {
      b(0, H / 2 - 0.12, 0, 2.76, 0.2, 0.14);
      bar([-1.38, -H / 2 + 0.05, 0], [0, H / 2 - 0.2, 0], 0.05); bar([1.38, -H / 2 + 0.05, 0], [0, H / 2 - 0.2, 0], 0.05); bar([-0.69, 0, 0], [0.69, 0, 0], 0.035);
    });
    for (const x of [-half, half]) cluster('gantry', gx + x, mid, 0, 0.16, H - 0.02, 2.76, ({ box: b, bar }) => {
      b(0, H / 2 - 0.12, 0, 0.14, 0.2, 2.76);
      if (x < 0) { bar([0, -H / 2 + 0.05, -1.38], [0, H / 2 - 0.2, 0], 0.05); bar([0, -H / 2 + 0.05, 1.38], [0, H / 2 - 0.2, 0], 0.05); }
    });
    // one flight of stairs per level, turning at every landing
    const s = k % 2 ? 1 : -1;
    cluster('gantry', gx, mid, s * 0.62, 2.7, H, 0.7, ({ box: b, bar }) => {
      for (let t = 0; t < 12; t++) b(s * (-1.05 + (t * 2.1) / 11), -H / 2 + 0.16 + (t * (H - 0.2)) / 11, 0, 0.24, 0.035, 0.62);
      for (const z of [-0.33, 0.33]) { bar([s * -1.15, -H / 2 + 0.02, z], [s * 1.15, H / 2 - 0.04, z], 0.04); bar([s * -1.15, -H / 2 + 0.9, z], [s * 0.6, H / 2 - 0.02, z], 0.02); }
    });
    box('gantry', gx + s * 1.18, y0 + H + 0.02, 0, 0.36, 0.05, 2.7, { sharp: true });
    if (k % 3 === 2) { // platform outside, with railings
      box('grating', gx, y0 + H + 0.03, half + 0.62, 4.1, 0.06, 1.1, { sharp: true });
      cluster('safety', gx, y0 + H + 0.6, half + 1.14, 4.1, 1.12, 0.06, ({ box: b, bar }) => {
        for (let t = 0; t < 5; t++) b(-2 + t, 0, 0, 0.045, 1.12, 0.045);
        for (const y of [0.53, 0.05]) bar([-2.03, y, 0], [2.03, y, 0], 0.024);
        b(0, -0.48, 0, 4.1, 0.14, 0.015);
      });
      box('lamp', gx + 1.75, y0 + H - 0.045, half + 0.62, 0.3, 0.09, 0.16);
    }
    box('white', gx - 0.7, mid, half + 0.13, 0.5, H - 0.004, 0.1, { sharp: true }); // cable tray
    for (const x of [0.9, 1.12]) cyl(x > 1 ? 'pipeBlue' : 'steel', gx + x, mid, -half - 0.16, 0.08, H - 0.004, 'y', 12);
  }
  const roofY = PAD + LEVELS * H;
  box('grating', gx, roofY + 0.05, 0, 3.4, 0.1, 3.4, { sharp: true });
  for (const [y, h, r] of [[0, 3.2, 0.1], [3.2, 2.9, 0.06]]) cyl('gantry', gx, roofY + 0.1 + y + h / 2, 0, r, h, 'y', 10);
  for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) cyl('beacon', gx + x, roofY + 0.22, z, 0.1, 0.24, 'y', 12);
  // a ladder up the far side of the tower, from the pad to the top grating; brackets at every level
  const climb = ladder({ x: gx - 1.58 - 0.75, z: 0, yaw: -PI / 2, bottom: 1, top: roofY + 0.1, width: 0.6, levels: Array.from({ length: LEVELS }, (_, k) => PAD + k * H + H / 2) });
  parts.push(...climb.parts);
  // service arms with hoses
  for (const [y, n] of [[PAD + 11.9, 2], [PAD + 29.9, 3], [PAD + 44.9, 3]]) {
    const from = gx + half + 0.12, to = -R - 0.02, len = to - from, cx = (from + to) / 2;
    for (const s of [-1, 1]) cluster('gantry', cx, y, s * 0.55, len, 1.1, 0.12, ({ bar }) => {
      for (const h of [-0.5, 0.5]) bar([-len / 2, h, 0], [len / 2, h, 0], 0.05);
      for (let t = 0; t < 4; t++) { const u = -len / 2 + (t * len) / 4; bar([u + 0.03, -0.5, 0], [u + len / 8, 0.5, 0], 0.03); bar([u + len / 8, 0.5, 0], [u + len / 4, -0.5, 0], 0.03); }
    });
    box('grating', cx, y - 0.56, 0, len, 0.05, 1.2, { sharp: true });
    box('white', to + 0.02 - 0.18, y + 0.1, 0, 0.36, 0.7, 0.8, { sharp: true }); // umbilical plate
    for (let t = 0; t < n; t++) {
      const z = -0.36 + t * 0.36, drop = 1.5 + t * 0.25;
      hose(t % 2 ? 'rubber' : 'braid', [0, 1, 2, 3, 4, 5, 6].map((q) => { const u = q / 6; return [from + 0.1 + (len - 0.4) * u, y - 0.6 + 0.5 * u - drop * 4 * u * (1 - u), z]; }), 0.055 + t * 0.012);
    }
  }

  // ---------- around the pad ----------
  // cryogenic tanks on saddles, pipes to the tower
  for (const [z, m] of [[-9.2, 'white'], [-5.4, 'white']]) {
    const x = 9.2, end = [[0.01, -3.7], [0.75, -3.6], [1.25, -3.3], [1.42, -2.9]], line = [...end, ...end.map(([r, y]) => [r, -y]).reverse()];
    const t = turned(m, x, z, line.map(([r, y]) => [r, y + PAD + 2.1]), { seg: 36 });
    const swap = (q) => [q[1], q[0], -q[2]]; // lay it on its side
    t.pts = t.pts.map(swap); t.look = { ...t.look, lay: true };
    for (const s of [-1.9, 1.9]) cluster('gantry', x + s, PAD + 0.5, z, 0.4, 1, 2.3, ({ box: b }) => { b(0, -0.46, 0, 0.4, 0.08, 2.3); b(0, -0.1, 0, 0.12, 0.7, 1.7); for (const q of [-0.8, 0.8]) b(0, 0.1, q, 0.34, 0.8, 0.12); });
    cluster('steel', x - 4.05, PAD + 1, z, 0.6, 2, 0.8, ({ cyl: c, bar }) => { c(0, 0, 0.2, 0.07, 2, 'y', 10); c(0, -0.3, -0.2, 0.05, 1.4, 'y', 10); bar([0, 0.9, 0.2], [0.3, 0.9, 0.2], 0.07); bar([0, 0.4, -0.2], [0.3, 0.4, -0.2], 0.05); for (const y of [0.5, -0.4]) { c(-0.12, y, 0.2, 0.14, 0.03, 'x', 14); c(-0.06, y, 0.2, 0.02, 0.12, 'x', 6); } });
    for (let k = 0; k < 3; k++) cyl('steel', x - 4.05 - (k + 0.5) * 3.6, PAD + 0.14, z + 0.2, 0.09, 3.59, 'x', 12);
  }
  // water tower for the deluge system
  const wx = -12, wz = -11;
  for (const s of [-1, 1]) for (const q of [-1, 1]) for (let k = 0; k < 3; k++) box('white', wx + s * 1.7, PAD + 2.5 + k * 5, wz + q * 1.7, 0.3, 4.99, 0.3, { bear: 'water', band: k, sharp: true });
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const web = (b, along) => { const p = (u, y) => (along ? [0, y, u] : [u, y, 0]); b(p(-1.5, -2.3), p(1.5, 2.3), 0.04); b(p(1.5, -2.3), p(-1.5, 2.3), 0.04); b(p(-1.5, 2.35), p(1.5, 2.35), 0.07); };
    cluster('white', wx, PAD + 2.5 + k * 5, wz + s * 1.7, 3.1, 4.9, 0.12, ({ bar }) => web(bar, false));
    cluster('white', wx + s * 1.7, PAD + 2.5 + k * 5, wz, 0.12, 4.9, 3.1, ({ bar }) => web(bar, true));
  }
  cyl('pipeBlue', wx, PAD + 7.5, wz, 0.28, 14.99, 'y', 16);
  turned('white', wx, wz, [[0.3, PAD + 15], [1.9, PAD + 15.3], [2.8, PAD + 16.3], [2.9, PAD + 17.4], [2.9, PAD + 19.6], [2.5, PAD + 20.3], [1.3, PAD + 20.9], [0.01, PAD + 21.1]], { seg: 40 });
  // flood lights
  for (const [x, z] of [[12.5, 12.5], [-12.5, 12.5], [12.5, -12.8]]) {
    for (let k = 0; k < 3; k++) cluster('gantry', x, PAD + 2 + k * 4, z, 0.5, 3.99, 0.5, ({ bar }) => {
      const c = [[-0.22, -0.22], [0.22, -0.22], [0.22, 0.22], [-0.22, 0.22]];
      c.forEach(([u, v], i) => { const [p, q] = c[(i + 1) % 4]; bar([u, -2, v], [u, 2, v], 0.03); for (let t = 0; t < 4; t++) bar([u, -2 + t, v], [p, -1 + t, q], 0.015, 4); });
    });
    const turn = Math.atan2(x, z);
    cluster('steelDark', x, PAD + 12.6, z, 2.2, 1.2, 0.3, ({ box: b }) => { for (const y of [-0.3, 0.3]) for (const u of [-0.7, 0, 0.7]) b(u, y, 0, 0.56, 0.5, 0.22); b(0, 0, 0.12, 2.2, 0.1, 0.08); }, { r: [0, turn, 0] });
    for (const y of [-0.3, 0.3]) for (const u of [-0.7, 0, 0.7]) box('lamp', x + Math.cos(turn) * u - Math.sin(turn) * 0.13, PAD + 12.6 + y, z - Math.sin(turn) * u - Math.cos(turn) * 0.13, 0.48, 0.42, 0.04, { r: [0, turn, 0] });
  }
  // things of familiar size, so the scale reads at a glance
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) turned(j === 1 ? 'paintRed' : 'pipeBlue', 7.2 + i * 0.66, 8.2 + j * 0.66, DRUM.map(([r, y]) => [r, y + PAD]), { seg: 20 });
  for (const [x, y, z] of [[10.8, 0.5, 7.2], [11.9, 0.5, 7.2], [11.35, 1.5, 7.2], [11, 0.5, 8.6]]) cluster('wood', x, PAD + y, z, 1, 1, 1, ({ box: b }) => {
    b(0, 0, 0, 0.94, 0.94, 0.94);
    for (const u of [-0.45, 0.45]) for (const s of [-0.48, 0.48]) { b(u, 0, s, 0.1, 1, 0.04); b(0, u, s, 0.8, 0.1, 0.04); b(s, 0, u, 0.04, 1, 0.1); b(s, u, 0, 0.04, 0.1, 0.8); }
  });
  for (let i = 0; i < 5; i++) turned('cone', 5 + i * 1.7, 11.5, CONE.map(([r, y]) => [r, y + PAD]), { seg: 16 });

  return {
    parts, scale: 1, spawn: { x: 15, z: 30, aimY: 22 }, shadow: 45, ladders: [climb.ladder],
    vents: [[...polar(R + 0.2, 1.4, BASE + 28)], [...polar(R + 0.2, 1.1, BASE + 45)], [5.2, PAD + 2.1, -9]],
    supports: { hull: { x: 0, z: 0, reach: 5.3, safety: 8, core: 3.3, barrel: 9 }, tower: { x: gx, z: 0, reach: 2.6, safety: 4, core: 2.6, barrel: 9 }, water: { x: wx, z: wz, reach: 3.2, safety: 4, core: 3.2, barrel: 9 } },
  };
}

/** Diagonal lattice of a grid fin, clipped to its frame. */
function finBlades() {
  const k = kit();
  for (let q = -4; q <= 4; q++) for (const tilt of [-1, 1]) {
    const c = q * 0.36, lo = Math.max(-0.72, -0.92 - c), hi = Math.min(0.72, 0.92 - c);
    if (hi - lo > 0.1) k.box('titan', 0, (lo + hi) / 2 + c, (tilt * (lo + hi)) / 2, 0.17, 0.022, (hi - lo) * Math.SQRT2, { r: [(-tilt * PI) / 4, 0, 0], sharp: true });
  }
  return k.parts;
}

/** Euler angles (XYZ) that turn the y axis onto `v`. */
function aim([x, y, z], l) {
  const c = Math.asin(Math.max(-1, Math.min(1, -x / l)));
  return [Math.atan2(z, y), 0, c];
}
