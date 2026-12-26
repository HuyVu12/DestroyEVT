// Buildings as lists of parts, storey by storey. Pure data like models.js, so node can test it.
import { kit } from './models.js';
import { ladder } from './ladder.js';
import { furnish } from './furnish.js';

/** Stairs: how high and how deep a step is, and how wide a flight. */
const STEP = 0.2, TREAD = 0.27, FLIGHT = 1;

/**
 * w, d: footprint. floors, high: storeys. wall: material. bays: windows on [front, side]. face: what a front bay is.
 * Concrete columns carry everything: enough of one storey's columns gone and what is above comes down.
 */
export function building({ w, d, floors, high, wall, bays, face, side = 'window', back = 'window', ground = 'window', rooms, sets = 4, seed = 1, extras }) {
  const { parts, box: plain, cyl } = kit();
  const box = (m, x, y, z, a, b, c, more) => plain(m, x, y, z, a, b, c, { sharp: true, ...more });
  /** Along a facade: u runs along it, `out` metres outside (+) or inside (-) of its face. */
  const at = (s, u, y, out, len, h, t) =>
    s === 0 ? [u, y, d / 2 + out, len, h, t] : s === 1 ? [-u, y, -d / 2 - out, len, h, t]
      : s === 2 ? [w / 2 + out, y, u, t, h, len] : [-w / 2 - out, y, -u, t, h, len];
  const on = (s, m, u, y, out, len, h, t, more) => box(m, ...at(s, u, y, out, len, h, t), more);
  const T = 0.2, IN = -T / 2;
  /** Several boxes [u, y, out, len, h, t] of a facade as one part. */
  const panel = (s, m, list, more) => {
    const made = list.map((q) => { const [x, y, z, a, b, c] = at(s, ...q); return { s: 'box', m, p: [x, y, z], r: [0, 0, 0], size: [a, b, c], sharp: true }; });
    const span = [0, 1, 2].map((k) => [Math.min(...made.map((q) => q.p[k] - q.size[k] / 2)), Math.max(...made.map((q) => q.p[k] + q.size[k] / 2))]);
    const c = span.map(([lo, hi]) => (lo + hi) / 2);
    parts.push({ s: 'box', m, p: c, r: [0, 0, 0], size: span.map(([lo, hi]) => hi - lo), look: { group: made.map((q) => ({ ...q, p: q.p.map((v, k) => v - c[k]) })) }, ...more });
  };
  /**
   * A door that opens: `u` its middle, `y` its foot. All its parts carry the same `door`: what they swing round
   * (the upright through x, z, at the door's -u edge).
   */
  const door = (s, u, y, width, height, glass, key, out = IN) => {
    const [hx, , hz] = at(s, u - width / 2, 0, out, 0, 0, 0), swing = { key, x: hx, z: hz }, mid = y + height / 2;
    if (glass) {
      panel(s, 'frame', [[u - width / 2 + 0.035, mid, out, 0.07, height, 0.06], [u + width / 2 - 0.035, mid, out, 0.07, height, 0.06],
        [u, y + 0.06, out, width - 0.14, 0.12, 0.06], [u, y + height - 0.035, out, width - 0.14, 0.07, 0.06]], { door: swing });
      on(s, 'cityGlass', u, mid + 0.025, out, width - 0.14, height - 0.19, 0.016, { door: swing });
    } else {
      const rail = (v, h) => [u, v, out, width - 0.16, h, 0.062];
      panel(s, 'wood', [[u, mid, out, width - 0.02, height, 0.045], [u - width / 2 + 0.08, mid, out, 0.13, height - 0.02, 0.062], [u + width / 2 - 0.08, mid, out, 0.13, height - 0.02, 0.062],
        rail(y + 0.11, 0.18), rail(y + height * 0.47, 0.12), rail(y + height - 0.09, 0.15)], { door: swing, tint: [0xe6b684, 0xc58f63, 0xa9cbb4, 0xf0f2f4][(seed + key.length) % 4] });
    }
    panel(s, 'brass', [-1, 1].map((k) => [u + width / 2 - 0.11, y + 1.02, out + k * 0.05, 0.035, 0.16, 0.035]).concat([[u + width / 2 - 0.11, y + 1.02, out, 0.03, 0.03, 0.1]]), { door: swing });
  };
  const nx = Math.max(2, Math.round(w / 5.4) + 1), nz = Math.max(2, Math.round(d / 5.4) + 1);
  const cx = w / 2 - T - 0.21, cz = d / 2 - T - 0.21;
  const glazing = (s, u, y0, len, h, frame = 'frame') => {
    for (const k of [-1, 1]) {
      on(s, frame, u, y0 + (k < 0 ? 0.03 : h - 0.03), IN, len, 0.06, 0.1);
      on(s, frame, u + k * (len / 2 - 0.03), y0 + h / 2, IN, 0.06, h - 0.13, 0.1);
      on(s, 'cityGlass', u + k * (len / 4 - 0.01), y0 + h / 2, IN, len / 2 - 0.1, h - 0.13, 0.016);
    }
    on(s, frame, u, y0 + h / 2, IN, 0.06, h - 0.13, 0.08);
  };
  const bay = (s, kind, u, bw, y, h, i) => {
    if (kind === 'entrance') {
      const glass = ground === 'shop' || ground === 'curtain', len = glass ? Math.min(3.2, bw - 0.5) : 1.1, low = 0.16;
      const top = glass ? h - 0.85 : Math.min(h - 0.6, 2.46), head = Math.min(top, 2.46), pier = (bw - len) / 2, side = (len - 1.1) / 2;
      for (const k of [-1, 1]) on(s, wall, u + k * (len / 2 + pier / 2), y + h / 2, IN, pier - 0.002, h - 0.002, T);
      on(s, wall, u, y + low / 2, IN, len - 0.002, low - 0.002, T);
      on(s, wall, u, y + (top + h) / 2, IN, len - 0.002, h - top - 0.002, T);
      if (side > 0.25) for (const k of [-1, 1]) glazing(s, u + k * (0.55 + side / 2), y + low, side - 0.004, top - low);
      if (top - head > 0.15) glazing(s, u, y + head, 1.096, top - head);
      door(s, u, y + low, 1.09, head - low - 0.01, glass, 'front');
      if (ground === 'shop') {
        on(s, 'sign', u, y + h - 0.42, 0.09, bw - 0.3, 0.7, 0.16, { uv: [0, ((i + floors) % 6) / 6, 1, 1 / 6] });
        for (let k = 0; k < 2; k++) on(s, 'awning', u + (k - 0.5) * (bw / 2 - 0.1), y + h - 0.92, 0.6, bw / 2 - 0.12, 0.05, 1.2);
      }
    } else if (kind === 'wall') {
      const n = Math.ceil(bw / 2.6);
      for (let k = 0; k < n; k++) for (const v of [0.25, 0.75]) on(s, wall, u - bw / 2 + ((k + 0.5) * bw) / n, y + h * v, IN, bw / n - 0.002, h / 2 - 0.002, T);
    } else if (kind === 'curtain') {
      on(s, wall, u, y + 0.4, IN, bw - 0.01, 0.79, T);
      on(s, 'frame', u - bw / 2 + 0.04, y + (h + 0.8) / 2, IN, 0.08, h - 0.81, 0.16);
      for (const k of [-1, 1]) on(s, 'cityGlass', u + 0.04 + k * (bw / 4 - 0.02), y + (h + 0.8) / 2, IN, bw / 2 - 0.06, h - 0.812, 0.02);
    } else {
      const balcony = kind === 'balcony', shop = kind === 'shop' || kind === 'shutter';
      const len = shop ? bw - 0.5 : balcony ? Math.min(1.9, bw * 0.6) : Math.min(2.1, bw * 0.6), low = balcony ? 0.16 : shop ? 0.12 : 0.95, top = shop ? h - 0.85 : h - 0.6;
      const pier = (bw - len) / 2;
      for (const k of [-1, 1]) on(s, wall, u + k * (len / 2 + pier / 2), y + h / 2, IN, pier - 0.002, h - 0.002, T);
      on(s, wall, u, y + low / 2, IN, len - 0.002, low - 0.002, T);
      on(s, wall, u, y + (top + h) / 2, IN, len - 0.002, h - top - 0.002, T);
      if (kind === 'shutter') for (let k = 0; k < 3; k++) on(s, 'shutter', u, y + low + ((k + 0.5) * (top - low)) / 3, IN, len, (top - low) / 3 - 0.004, 0.05);
      else if (balcony && len >= 1.5) {
        // half of it slides no more: it swings, and lets one out onto the balcony
        const frame = wall === 'facade' ? 'white' : 'frame';
        glazing(s, u - len / 4, y + low, len / 2 - 0.004, top - low, frame);
        door(s, u + len / 4, y + low, len / 2 - 0.006, top - low - 0.01, true, `b${s}${Math.round(y)}${i}`);
      } else glazing(s, u, y + low, len, top - low, wall === 'facade' ? 'white' : 'frame');
      if (!balcony && !shop) on(s, 'precast', u, y + low - 0.03, 0.06, len + 0.2, 0.07, 0.16);
      if (!shop && i % 3 !== 1) on(s, 'curtain', u - (balcony || i % 2 === 0 ? len / 4 : -len / 4), y + (low + top) / 2, IN - 0.07, len / 2, top - low, 0.02, { ghost: true });
      if (shop && s === 0) on(s, 'sign', u, y + h - 0.42, 0.09, bw - 0.3, 0.7, 0.16, { uv: [0, ((i + floors) % 6) / 6, 1, 1 / 6] });
      if (kind === 'shop' && s === 0) for (let k = 0; k < 2; k++) on(s, 'awning', u + (k - 0.5) * (bw / 2 - 0.1), y + h - 0.92, 0.6, bw / 2 - 0.12, 0.05, 1.2);
      if (kind === 'balcony') {
        on(s, 'concrete', u, y + 0.06, 0.6, bw - 0.3, 0.14, 1.2);
        on(s, 'frame', u, y + 1.08, 1.16, bw - 0.3, 0.06, 0.06);
        const n = Math.round((bw - 0.3) / 0.36);
        for (let k = 0; k <= n; k++) on(s, 'frame', u - (bw - 0.34) / 2 + (k * (bw - 0.34)) / n, y + 0.59, 1.16, 0.03, 0.92, 0.03);
        for (const k of [-1, 1]) { on(s, 'frame', u + k * (bw - 0.34) / 2, y + 1.08, 0.57, 0.04, 0.05, 1.12); }
      }
    }
  };
  const top = floors * high;
  // stairs run towards the front just inside the left columns, one flight above the other, up to the roof
  const sx = -w / 2 + 0.66, z0 = -d / 2 + 1.5, steps = Math.ceil(high / STEP), run = steps * TREAD;
  const hole = z0 + ((high - 2.55) / high) * run - 0.45; // from here on the flight below needs the headroom (for a step up too)
  /** A floor slab at height y (its underside), leaving out the stair well. */
  const slabs = (y, thick, spanX, spanZ, more) => {
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
      const a = spanX[1] / (nx - 1), b = spanZ[1] / (nz - 1);
      let rects = [[spanX[0] + i * a + 0.001, spanX[0] + (i + 1) * a - 0.001, spanZ[0] + j * b + 0.001, spanZ[0] + (j + 1) * b - 0.001]];
      if (y > 0.5) rects = rects.flatMap(([x0, x1, za, zb]) => {
        const hx0 = sx, hx1 = sx + FLIGHT, hz0 = hole, hz1 = z0 + run;
        if (x1 <= hx0 || x0 >= hx1 || zb <= hz0 || za >= hz1) return [[x0, x1, za, zb]];
        return [[x0, hx0, za, zb], [hx1, x1, za, zb], [Math.max(x0, hx0), Math.min(x1, hx1), za, hz0], [Math.max(x0, hx0), Math.min(x1, hx1), hz1, zb]]
          .filter(([p, q, r, t]) => q - p > 0.04 && t - r > 0.04);
      });
      for (const [x0, x1, za, zb] of rects) {
        const x = (x0 + x1) / 2, z = (za + zb) / 2;
        box('concrete', x, y + thick / 2, z, x1 - x0, thick, zb - za, more);
        if (y < top - 0.5) box('floorTile', x, y + thick + 0.006, z, x1 - x0 - 0.004, 0.012, zb - za - 0.004, { inner: true }); // tiles underfoot
        if (y > 0.5) box('plaster', x, y - 0.006, z, x1 - x0 - 0.004, 0.012, zb - za - 0.004, { inner: true }); // and a ceiling below
      }
    }
  };
  /** One flight from the floor whose top is at `foot`, climbing `rise`, and its handrail. */
  const flight = (foot, rise) => {
    const r = rise / steps, lean = -Math.atan2(rise, run), mx = sx + FLIGHT / 2, rx = sx + FLIGHT + 0.03;
    for (let i = 0; i < steps; i++) box('concrete', mx, foot + (i + 1) * r - (r + 0.03) / 2, z0 + (i + 0.5) * TREAD, FLIGHT, r + 0.03, TREAD + 0.01, { inner: true, tint: 0xcfc4b4 });
    box('wood', rx, foot + rise / 2 + 0.9 + r / 2, z0 + run / 2, 0.06, 0.05, Math.hypot(run, rise), { inner: true, r: [lean, 0, 0], tint: 0x8a6a52 });
    for (const i of [0, Math.floor(steps / 3), Math.floor((2 * steps) / 3), steps - 1]) box('frame', rx, foot + (i + 1) * r + 0.43, z0 + (i + 0.5) * TREAD, 0.04, 0.94, 0.04, { inner: true });
  };
  // what each floor is furnished with: places between the columns, clear of the stairs and the way in
  const places = [];
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
    const colX = (n) => -cx + (n * 2 * cx) / (nx - 1), colZ = (n) => -cz + (n * 2 * cz) / (nz - 1);
    // the places lie between the columns, so along the outer wall they may reach right up to it
    const x0 = Math.max(colX(i) + 0.2, sx + FLIGHT + 0.12), x1 = i === nx - 2 ? w / 2 - T - 0.01 : colX(i + 1) - 0.2, za = colZ(j) + 0.2, zb = colZ(j + 1) - 0.2;
    const across = Math.min(2, Math.floor((x1 - x0) / 2.35)), along = Math.min(2, Math.floor((zb - za) / 2.5));
    for (let a = 0; a < across; a++) for (let b = 0; b < along; b++) {
      const lo = x0 + (a * (x1 - x0)) / across, hi = x0 + ((a + 1) * (x1 - x0)) / across, z = za + ((b + 0.5) * (zb - za)) / along;
      const turn = hi < -0.5 && lo > -w / 2 + 2.5 ? 2 : 0;
      places.push({ x: turn ? lo + 1.18 : hi - 1.2, z, turn });
    }
  }
  for (let f = 0; f < floors; f++) {
    const y = f * high;
    slabs(y, 0.16, [-cx - 0.2, 2 * cx + 0.4], [-cz - 0.2, 2 * cz + 0.4], { tint: 0xd9c6a8 });
    flight(y + 0.16, f === floors - 1 ? high + 0.04 : high);
    if (f) { // a rail along the open side of the well
      for (let z = hole + 0.03; z < z0 + run; z += 0.85) box('frame', sx + FLIGHT + 0.03, y + 0.63, z, 0.04, 0.94, 0.04, { inner: true });
      box('wood', sx + FLIGHT + 0.03, y + 1.11, (hole + z0 + run) / 2, 0.06, 0.05, z0 + run - hole, { inner: true, tint: 0x8a6a52 });
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -cx + (i * 2 * cx) / (nx - 1), z = -cz + (j * 2 * cz) / (nz - 1);
      box('concrete', x, y + 0.16 + (high - 0.16) / 2, z, 0.4, high - 0.165, 0.4, { bear: 'c', band: f });
    }
    const free = places.filter((p) => f || !(p.z > d / 2 - 3.2 && Math.abs(p.x) < 2.2)), program = rooms(f);
    for (let k = 0; k < Math.min(sets, free.length); k++) {
      const p = free[(k * (free.length > sets ? 2 : 1) + f) % free.length];
      furnish(parts, { ...p, kind: program[k % program.length], y: y + 0.16, ceil: high - 0.16, seed: seed * 100 + f * 10 + k });
    }
    if (side === 'wall') for (const z of [-d / 4, d / 4]) { // pictures on the blind walls
      box('wood', w / 2 - T - 0.015, y + 1.7, z, 0.03, 0.55, 0.8, { inner: true, tint: 0x6e5040 });
      box('curtain', w / 2 - T - 0.035, y + 1.7, z, 0.01, 0.45, 0.7, { inner: true, tint: [0x8fb4c9, 0xd9a05b, 0x9bb58a, 0xc97f7f][(f + seed + (z > 0)) % 4] });
    }
    for (let s = 0; s < 4; s++) {
      const long = s < 2, len = long ? w : d - 2 * T - 0.012, n = bays[long ? 0 : 1];
      for (let i = 0; i < n; i++) {
        let kind = s === 0 ? (f ? face : ground) : s === 1 ? back : side;
        if (s === 0 && f === 0 && i === n >> 1) kind = 'entrance';
        bay(s, kind, -len / 2 + ((i + 0.5) * len) / n, len / n, y, high, i + f * 2 + s);
      }
    }
  }
  // a fire escape on the back, bolted to the last pier; where it meets the roof the parapet has a gap
  let escape = null;
  if (back === 'window') {
    const bw = w / bays[0], opening = Math.min(2.1, bw * 0.6), u = -w / 2 + ((bays[0] - 0.5) * w) / bays[0] + opening / 2 + (bw - opening) / 4;
    escape = { x: -u }; // on() runs the back face with x = -u
  }
  slabs(top, 0.2, [-w / 2, w], [-d / 2, d]);
  for (let s = 0; s < 4; s++) {
    const len = s < 2 ? w : d - 2 * T - 0.012, n = Math.ceil(len / 3);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + ((i + 0.5) * len) / n;
      if (s === 1 && escape && Math.abs(-u - escape.x) < len / n / 2 + 1) continue;
      on(s, wall, u, top + 0.2 + 0.4, IN, len / n - 0.002, 0.8, T);
    }
  }
  // on the roof: stair head, water tank on its stand, vents
  {
    // the stair head: a room over the well, with a door at the top step
    const x0 = sx - 0.06, x1 = sx + FLIGHT + 0.12, za = hole - 0.06, zb = z0 + run + 1.06, gap = z0 + run - 0.02, y = top + 0.2 + 1.18;
    for (const z of [za, zb]) box(wall, (x0 + x1) / 2, y, z, x1 - x0 + 0.1, 2.36, 0.1);
    box(wall, x0, y, (za + zb) / 2, 0.1, 2.36, zb - za - 0.1);
    box(wall, x1, y, (za + gap) / 2, 0.1, 2.36, gap - za - 0.1);
    box(wall, x1, top + 2.45, (gap + zb) / 2, 0.1, 0.22, zb - gap - 0.1);
    const hinge = { key: 'roof', x: x1, z: zb - 0.06 };
    box('wood', x1, top + 1.27, (gap + zb) / 2, 0.05, 2.14, zb - gap - 0.12, { door: hinge, tint: 0xc58f63 });
    box('brass', x1 + 0.05, top + 1.25, gap + 0.14, 0.05, 0.16, 0.04, { door: hinge });
    box('concrete', (x0 + x1) / 2, top + 2.63, (za + zb) / 2, x1 - x0 + 0.3, 0.14, zb - za + 0.3);
  }
  const tx = w / 4 - 0.2, tz = -d / 5;
  for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) box('steelDark', tx + a, top + 0.6, tz + b, 0.07, 0.8, 0.07);
  box('steelDark', tx, top + 1.03, tz, 1.1, 0.06, 1.1);
  cyl('chrome', tx, top + 1.78, tz, 0.55, 1.44, 'y', 20);
  const ladders = [];
  if (escape) {
    const fire = ladder({ x: escape.x, z: -d / 2 - 0.75, yaw: Math.PI, bottom: 0.8, top: top + 0.2, levels: Array.from({ length: floors }, (_, f) => f * high + high / 2), m: 'frame', deck: 'frame' }); // 'frame' is what the building already draws: no extra draw calls
    parts.push(...fire.parts);
    ladders.push(fire.ladder);
  }
  if (extras) extras({ box, cyl, on, top });
  // where one comes in, and where each flight is stepped onto and off
  const way = { floors, high, door: [-w / 2 + (((bays[0] >> 1) + 0.5) * w) / bays[0], d / 2 - 0.8], bottom: [sx + FLIGHT / 2, z0 - 0.45], top: [sx + FLIGHT / 2, z0 + run + 0.4] };
  return { parts, supports: { c: { x: 0, z: 0, reach: Math.hypot(w, d) / 2 + 2, safety: 2.6 } }, ladders, way };
}

const HOME = ['living', 'kitchen', 'bedroom', 'study'];
const turned = (list, by) => list.map((_, i) => list[(i + by) % list.length]);
export const BUILDINGS = {
  tube3: () => building({ w: 5, d: 12, floors: 3, high: 3.4, wall: 'stucco', bays: [1, 3], face: 'balcony', side: 'wall', ground: 'shutter', sets: 3, seed: 1, rooms: (f) => (f ? turned(HOME, f - 1) : ['living', 'kitchen']) }),
  tube4: () => building({ w: 5, d: 12, floors: 4, high: 3.4, wall: 'stucco', bays: [1, 3], face: 'balcony', side: 'wall', ground: 'shop', sets: 3, seed: 2, rooms: (f) => (f ? turned(HOME, f) : ['shop']) }),
  flats: () => building({ w: 16, d: 11, floors: 5, high: 3.1, wall: 'facade', bays: [4, 2], face: 'window', seed: 3, rooms: (f) => (f ? turned(HOME, f) : ['lounge', 'living', 'kitchen']) }),
  office: () => building({ w: 16, d: 14, floors: 7, high: 3.5, wall: 'precast', bays: [5, 4], face: 'curtain', side: 'curtain', back: 'curtain', ground: 'curtain', seed: 4, rooms: (f) => (f ? turned(['office', 'office', 'meeting', 'lounge'], f) : ['lounge', 'lounge', 'office']) }),
  shops: () => building({ w: 14, d: 10, floors: 2, high: 3.8, wall: 'stucco', bays: [3, 2], face: 'window', ground: 'shop', seed: 5, rooms: (f) => (f ? ['lounge', 'office', 'meeting', 'study'] : ['shop']) }),
};
