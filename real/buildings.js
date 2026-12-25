// Buildings as lists of parts, storey by storey. Pure data like models.js, so node can test it.
import { kit } from './models.js';
import { ladder } from './ladder.js';

/**
 * w, d: footprint. floors, high: storeys. wall: material. bays: windows on [front, side]. face: what a front bay is.
 * Concrete columns carry everything: enough of one storey's columns gone and what is above comes down.
 */
export function building({ w, d, floors, high, wall, bays, face, side = 'window', back = 'window', ground = 'window', extras }) {
  const { parts, box: plain, cyl } = kit();
  const box = (m, x, y, z, a, b, c, more) => plain(m, x, y, z, a, b, c, { sharp: true, ...more });
  /** Along a facade: u runs along it, `out` metres outside (+) or inside (-) of its face. */
  const on = (s, m, u, y, out, len, h, t, more) =>
    s === 0 ? box(m, u, y, d / 2 + out, len, h, t, more) : s === 1 ? box(m, -u, y, -d / 2 - out, len, h, t, more)
      : s === 2 ? box(m, w / 2 + out, y, u, t, h, len, more) : box(m, -w / 2 - out, y, -u, t, h, len, more);
  const T = 0.2, IN = -T / 2;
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
    if (kind === 'wall') {
      const n = Math.ceil(bw / 2.6);
      for (let k = 0; k < n; k++) for (const v of [0.25, 0.75]) on(s, wall, u - bw / 2 + ((k + 0.5) * bw) / n, y + h * v, IN, bw / n - 0.002, h / 2 - 0.002, T);
    } else if (kind === 'curtain') {
      on(s, wall, u, y + 0.4, IN, bw - 0.01, 0.79, T);
      on(s, 'frame', u - bw / 2 + 0.04, y + (h + 0.8) / 2, IN, 0.08, h - 0.81, 0.16);
      for (const k of [-1, 1]) on(s, 'cityGlass', u + 0.04 + k * (bw / 4 - 0.02), y + (h + 0.8) / 2, IN, bw / 2 - 0.06, h - 0.812, 0.02);
    } else {
      const door = kind === 'balcony' || kind === 'door', shop = kind === 'shop' || kind === 'shutter';
      const len = shop ? bw - 0.5 : door ? Math.min(1.9, bw * 0.6) : Math.min(2.1, bw * 0.6), low = door || shop ? 0.12 : 0.95, top = shop ? h - 0.85 : h - 0.6;
      const pier = (bw - len) / 2;
      for (const k of [-1, 1]) on(s, wall, u + k * (len / 2 + pier / 2), y + h / 2, IN, pier - 0.002, h - 0.002, T);
      on(s, wall, u, y + low / 2, IN, len - 0.002, low - 0.002, T);
      on(s, wall, u, y + (top + h) / 2, IN, len - 0.002, h - top - 0.002, T);
      if (kind === 'shutter') for (let k = 0; k < 3; k++) on(s, 'shutter', u, y + low + ((k + 0.5) * (top - low)) / 3, IN, len, (top - low) / 3 - 0.004, 0.05);
      else if (kind === 'door') { on(s, 'wood', u, y + low + (top - low) / 2, IN, len, top - low, 0.06); on(s, 'brass', u + len / 2 - 0.15, y + 1.1, 0, 0.05, 0.16, 0.12); }
      else glazing(s, u, y + low, len, top - low, wall === 'facade' ? 'white' : 'frame');
      if (!door && !shop) on(s, 'precast', u, y + low - 0.03, 0.06, len + 0.2, 0.07, 0.16);
      if (!shop && kind !== 'door' && i % 3 !== 1) on(s, 'curtain', u + (i % 2 ? len / 4 : -len / 4), y + (low + top) / 2, IN - 0.07, len / 2, top - low, 0.02, { ghost: true });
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
  for (let f = 0; f < floors; f++) {
    const y = f * high;
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
      const a = (2 * cx + 0.4) / (nx - 1), b = (2 * cz + 0.4) / (nz - 1);
      box('concrete', -cx - 0.2 + (i + 0.5) * a, y + 0.08, -cz - 0.2 + (j + 0.5) * b, a - 0.002, 0.16, b - 0.002);
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -cx + (i * 2 * cx) / (nx - 1), z = -cz + (j * 2 * cz) / (nz - 1);
      box('concrete', x, y + 0.16 + (high - 0.16) / 2, z, 0.4, high - 0.165, 0.4, { bear: 'c', band: f });
      if (i < nx - 1 && f + 1 < floors && j % 2 === f % 2) box('wood', x + cx / (nx - 1), y + 0.55, z * 0.72, 1.3, 0.78, 0.6, { inner: true }); // furniture
    }
    for (let s = 0; s < 4; s++) {
      const long = s < 2, len = long ? w : d - 2 * T - 0.012, n = bays[long ? 0 : 1];
      for (let i = 0; i < n; i++) {
        let kind = s === 0 ? (f ? face : ground) : s === 1 ? back : side;
        if (s === 0 && f === 0 && ground !== 'shop' && ground !== 'curtain' && i === n >> 1) kind = 'door';
        bay(s, kind, -len / 2 + ((i + 0.5) * len) / n, len / n, y, high, i + f * 2 + s);
      }
    }
  }
  const top = floors * high;
  // a fire escape on the back, bolted to the last pier; where it meets the roof the parapet has a gap
  let escape = null;
  if (back === 'window') {
    const bw = w / bays[0], opening = Math.min(2.1, bw * 0.6), u = -w / 2 + ((bays[0] - 0.5) * w) / bays[0] + opening / 2 + (bw - opening) / 4;
    escape = { x: -u }; // on() runs the back face with x = -u
  }
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) box('concrete', -w / 2 + ((i + 0.5) * w) / (nx - 1), top + 0.1, -d / 2 + ((j + 0.5) * d) / (nz - 1), w / (nx - 1) - 0.002, 0.2, d / (nz - 1) - 0.002);
  for (let s = 0; s < 4; s++) {
    const len = s < 2 ? w : d - 2 * T - 0.012, n = Math.ceil(len / 3);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + ((i + 0.5) * len) / n;
      if (s === 1 && escape && Math.abs(-u - escape.x) < len / n / 2 + 1) continue;
      on(s, wall, u, top + 0.2 + 0.4, IN, len / n - 0.002, 0.8, T);
    }
  }
  // on the roof: stair head, water tank on its stand, vents
  box(wall, -w / 4, top + 1.35, -d / 4, 2.4, 2.3, 2.4); box('concrete', -w / 4, top + 2.57, -d / 4, 2.7, 0.14, 2.7);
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
  return { parts, supports: { c: { x: 0, z: 0, reach: Math.hypot(w, d) / 2 + 2, safety: 2.6 } }, ladders };
}

export const BUILDINGS = {
  tube3: () => building({ w: 5, d: 12, floors: 3, high: 3.4, wall: 'stucco', bays: [1, 3], face: 'balcony', side: 'wall', ground: 'shutter' }),
  tube4: () => building({ w: 5, d: 12, floors: 4, high: 3.4, wall: 'stucco', bays: [1, 3], face: 'balcony', side: 'wall', ground: 'shop' }),
  flats: () => building({ w: 16, d: 11, floors: 5, high: 3.1, wall: 'facade', bays: [4, 2], face: 'window' }),
  office: () => building({ w: 16, d: 14, floors: 7, high: 3.5, wall: 'precast', bays: [5, 4], face: 'curtain', side: 'curtain', back: 'curtain', ground: 'curtain' }),
  shops: () => building({ w: 14, d: 10, floors: 2, high: 3.8, wall: 'stucco', bays: [3, 2], face: 'window', ground: 'shop' }),
};
