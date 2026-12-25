import { stressRatio } from './physics.js';

// Every object is a list of small convex parts. Pure data (no three.js) so node can test it.
// Part: { s: 'box' | 'cyl' | 'hull', m: material, p: [x, y, z], r: [rx, ry, rz], size | (rad, h, seg) | pts }

const PI = Math.PI;

export function kit() {
  const parts = [];
  const add = (part) => (parts.push({ r: [0, 0, 0], ...part }), part);
  /** Box given by center and size. */
  const box = (m, x, y, z, w, h, d, extra) => add({ s: 'box', m, p: [x, y, z], size: [w, h, d], ...extra });
  /** Cylinder, axis 'x' | 'y' | 'z'. */
  const cyl = (m, x, y, z, rad, h, axis = 'y', seg = 16, extra) =>
    add({ s: 'cyl', m, p: [x, y, z], rad, h, seg, r: axis === 'x' ? [0, 0, PI / 2] : axis === 'z' ? [PI / 2, 0, 0] : [0, 0, 0], ...extra });
  /** Convex solid from points in world space. */
  const hull = (m, pts, extra) => {
    const c = [0, 1, 2].map((a) => (Math.min(...pts.map((q) => q[a])) + Math.max(...pts.map((q) => q[a]))) / 2);
    return add({ s: 'hull', m, p: c, pts: pts.map((q) => q.map((v, a) => v - c[a])), ...extra });
  };
  /** Extrude a side profile [[x, y], ...] (convex) from z0 to z1. */
  const slab = (m, profile, z0, z1, extra) => hull(m, [z0, z1].flatMap((z) => profile.map(([x, y]) => [x, y, z])), extra);
  return { parts, box, cyl, hull, slab };
}

function computer() {
  const { parts, box, cyl, slab } = kit();
  // desk: five planks on a steel frame
  for (let i = 0; i < 5; i++) box('wood', 0, 0.73, -0.32 + i * 0.16, 1.7, 0.04, 0.159);
  for (const x of [-0.79, 0.79]) {
    for (const z of [-0.33, 0.33]) box('steel', x, 0.355, z, 0.05, 0.71, 0.05);
    box('steel', x, 0.69, 0, 0.05, 0.04, 0.61);
  }
  box('steel', 0, 0.69, -0.33, 1.53, 0.04, 0.03);
  const top = 0.75;
  // monitor: stand, back shell, bezel, LCD split into panes so it cracks apart
  box('blackPlastic', -0.12, top + 0.008, -0.18, 0.24, 0.016, 0.18);
  box('alu', -0.12, top + 0.1, -0.22, 0.05, 0.17, 0.025);
  const mx = -0.12, my = top + 0.34, mz = -0.2;
  for (let i = 0; i < 4; i++) box('blackPlastic', mx - 0.27 + i * 0.18, my, mz - 0.014, 0.179, 0.38, 0.018);
  box('blackPlastic', mx, my + 0.197, mz + 0.004, 0.72, 0.014, 0.022);
  box('blackPlastic', mx, my - 0.203, mz + 0.004, 0.72, 0.026, 0.022);
  for (const s of [-1, 1]) box('blackPlastic', mx + s * 0.353, my, mz + 0.004, 0.014, 0.38, 0.022);
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++)
      box('screen', mx - 0.288 + i * 0.1153, my - 0.1425 + j * 0.095, mz + 0.001, 0.115, 0.095, 0.008, { uv: [i / 6, j / 4, 1 / 6, 1 / 4] });
  // tower: steel case, glass side, visible components
  const tx = 0.56, tz = -0.1, ty = top + 0.24;
  box('paintBlack', tx, top + 0.01, tz, 0.22, 0.02, 0.44);
  box('paintBlack', tx, top + 0.47, tz, 0.22, 0.02, 0.44);
  box('paintBlack', tx + 0.105, ty, tz, 0.01, 0.44, 0.44);
  box('paintBlack', tx, ty, tz - 0.215, 0.2, 0.44, 0.01);
  box('glass', tx - 0.106, ty, tz, 0.008, 0.44, 0.44);
  for (let i = 0; i < 9; i++) box('blackPlastic', tx, top + 0.045 + i * 0.049, tz + 0.214, 0.2, 0.046, 0.012);
  box('led', tx, top + 0.43, tz + 0.222, 0.02, 0.012, 0.006);
  box('pcb', tx + 0.092, ty + 0.03, tz - 0.03, 0.016, 0.34, 0.32);
  box('alu', tx + 0.055, ty + 0.09, tz - 0.06, 0.06, 0.09, 0.09);
  cyl('blackPlastic', tx + 0.02, ty + 0.09, tz - 0.06, 0.042, 0.012, 'x', 14);
  for (let i = 0; i < 4; i++) box('led', tx + 0.06, ty + 0.09, tz + 0.02 + i * 0.022, 0.048, 0.13, 0.009);
  box('pcb', tx + 0.03, ty - 0.03, tz - 0.02, 0.11, 0.012, 0.27);
  box('paintBlack', tx + 0.03, ty - 0.055, tz - 0.02, 0.11, 0.04, 0.27);
  for (const dz of [-0.09, 0.05]) cyl('blackPlastic', tx + 0.03, ty - 0.08, tz + dz, 0.05, 0.012, 'y', 14);
  box('paintBlack', tx, top + 0.07, tz - 0.1, 0.2, 0.1, 0.18);
  for (let i = 0; i < 3; i++) cyl('blackPlastic', tx, top + 0.1 + i * 0.14, tz + 0.193, 0.062, 0.03, 'z', 14);
  // keyboard: tray and individual keycaps
  box('blackPlastic', -0.14, top + 0.01, 0.17, 0.5, 0.02, 0.19);
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 15; col++)
      if (row !== 4 || col < 3 || col > 9) box('keycap', -0.364 + col * 0.032, top + 0.028, 0.104 + row * 0.033, 0.027, 0.016, 0.028);
  box('keycap', -0.172, top + 0.028, 0.236, 0.219, 0.016, 0.028);
  box('blackPlastic', 0.24, top + 0.003, 0.18, 0.2, 0.006, 0.22);
  slab('blackPlastic', [[0.21, top + 0.006], [0.27, top + 0.006], [0.262, top + 0.036], [0.228, top + 0.042]], 0.12, 0.23);
  // mug
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    box('ceramic', -0.62 + Math.cos(a) * 0.045, top + 0.06, 0.12 + Math.sin(a) * 0.045, 0.01, 0.1, 0.032, { r: [0, -a, 0] });
  }
  cyl('ceramic', -0.62, top + 0.008, 0.12, 0.047, 0.016);
  // speakers
  for (const x of [-0.62, 0.3]) {
    box('wood', x, top + 0.13, -0.24, 0.13, 0.26, 0.12);
    cyl('blackPlastic', x, top + 0.085, -0.174, 0.048, 0.014, 'z', 16);
    cyl('alu', x, top + 0.19, -0.174, 0.024, 0.014, 'z', 12);
  }
  // books
  ['bookRed', 'bookBlue', 'bookGreen'].forEach((m, i) => box(m, -0.62, top + 0.02 + i * 0.04, -0.04, 0.2 - i * 0.015, 0.038, 0.14, { r: [0, i * 0.12, 0] }));
  return { parts, scale: 1, spawn: { x: 0.6, z: 2.1, aimY: 0.95 }, shadow: 3 };
}

/** Bricks in running bond along x (len) at fixed z, or rotated along z; `holes` are [from, to, y0, y1]. */
function brickWall(box, { along, at, from, to, y0, rows, holes = [], phase = 0, bear }) {
  const L = 0.42, H = 0.2, T = 0.2;
  for (let row = 0; row < rows; row++) {
    const y = y0 + row * H + H / 2;
    let u = from - ((row + phase) % 2) * (L / 2);
    while (u < to - 0.01) {
      let a = Math.max(u, from), b = Math.min(u + L, to);
      u += L;
      let spans = [[a, b]];
      for (const [h0, h1, hy0, hy1] of holes) {
        if (y < hy0 || y > hy1) continue;
        spans = spans.flatMap(([s, e]) => (e <= h0 || s >= h1 ? [[s, e]] : [[s, Math.min(e, h0)], [Math.max(s, h1), e]]));
      }
      for (const [s, e] of spans) {
        if (e - s < 0.06) continue;
        const mid = (s + e) / 2, len = e - s - 0.008, tag = bear && { bear, band: row };
        if (along === 'x') box('brick', mid, y, at, len, H - 0.006, T, tag);
        else box('brick', at, y, mid, T, H - 0.006, len, tag);
      }
    }
  }
}

function house() {
  const { parts, box, cyl, slab } = kit();
  const F = 0.1; // floor top
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) box('concrete', -2.75 + i * 1.1, F / 2, -1.8 + j * 1.2, 1.095, F, 1.195);
  const W = 2.9, D = 2.0, rows = 14, wallTop = F + rows * 0.2;
  const front = [[-0.5, 0.5, F, F + 2.0], [-2.3, -1.1, F + 0.8, F + 2.0], [1.1, 2.3, F + 0.8, F + 2.0]];
  const back = [[-2.0, -0.6, F + 0.8, F + 2.0], [0.6, 2.0, F + 0.8, F + 2.0]];
  const side = [[-0.7, 0.7, F + 0.8, F + 2.0]];
  brickWall(box, { along: 'x', at: D - 0.1, from: -W, to: W, y0: F, rows, holes: front, bear: 'walls' });
  brickWall(box, { along: 'x', at: -D + 0.1, from: -W, to: W, y0: F, rows, holes: back, bear: 'walls' });
  for (const x of [-W + 0.1, W - 0.1]) brickWall(box, { along: 'z', at: x, from: -D + 0.2, to: D - 0.2, y0: F, rows, holes: side, phase: 1, bear: 'walls' });
  // lintels, frames, glass panes
  const window_ = (along, at, c, w) => {
    const put = (m, u, y, du, dy, t, extra) =>
      along === 'x' ? box(m, c + u, y, at, du, dy, t, extra) : box(m, at, y, c + u, t, dy, du, extra);
    put('wood', 0, F + 2.04, w + 0.3, 0.09, 0.22);
    put('white', 0, F + 1.96, w, 0.07, 0.12);
    put('white', 0, F + 0.84, w, 0.08, 0.24);
    for (const s of [-1, 1]) put('white', s * (w / 2 - 0.035), F + 1.4, 0.07, 1.05, 0.12);
    put('white', 0, F + 1.4, 0.05, 1.05, 0.08);
    for (const s of [-1, 1])
      for (let k = 0; k < 2; k++) put('glass', s * (w / 4 - 0.015), F + 1.14 + k * 0.52, w / 2 - 0.09, 0.515, 0.02);
  };
  window_('x', D - 0.1, -1.7, 1.2);
  window_('x', D - 0.1, 1.7, 1.2);
  window_('x', -D + 0.1, -1.3, 1.4);
  window_('x', -D + 0.1, 1.3, 1.4);
  window_('z', -W + 0.1, 0, 1.4);
  window_('z', W - 0.1, 0, 1.4);
  // door
  for (let i = 0; i < 5; i++) box('wood', -0.36 + i * 0.18, F + 0.99, D - 0.1, 0.178, 1.98, 0.07);
  cyl('brass', 0.3, F + 1.0, D - 0.04, 0.04, 0.05, 'z', 10);
  box('wood', 0, F + 2.06, D - 0.1, 1.3, 0.12, 0.24);
  // ceiling beams, gable bricks, rafters, tiles
  for (let i = 0; i < 7; i++) box('wood', -2.7 + i * 0.9, wallTop + 0.06, 0, 0.12, 0.12, 2 * D);
  const eave = wallTop + 0.12, rise = 1.5, pitch = Math.atan2(rise, D);
  for (const x of [-W + 0.1, W - 0.1])
    for (let row = 0; row < 7; row++) {
      const half = D * (1 - (row + 1) / 7.6);
      brickWall(box, { along: 'z', at: x, from: -half, to: half, y0: eave - 0.12 + row * 0.2 + (row ? 0 : 0.12), rows: 1, phase: row });
    }
  const slope = Math.hypot(D + 0.25, (rise * (D + 0.25)) / D);
  for (const s of [-1, 1]) {
    const at = (t) => [eave + (rise * (D + 0.25) * t) / D - (rise * 0.25) / D, s * (D + 0.25) * (1 - t)];
    for (let i = 0; i < 7; i++) {
      const [y, z] = at(0.5);
      box('wood', -2.7 + i * 0.9, y - 0.04, z, 0.1, 0.09, slope, { r: [s * pitch, 0, 0] });
    }
    const n = 9;
    for (let row = 0; row < n; row++) {
      const [y, z] = at((row + 0.5) / n);
      for (let i = 0; i < 16; i++)
        box('roof', -3.0 + i * 0.4, y + 0.045, z, 0.395, 0.04, slope / n + 0.06, { r: [s * (pitch - 0.05), 0, 0] });
    }
  }
  for (let i = 0; i < 16; i++) box('roof', -3.0 + i * 0.4, eave + rise + 0.09, 0, 0.395, 0.1, 0.24);
  // chimney
  for (let row = 0; row < 7; row++)
    for (const [dx, dz, w, d] of [[0, 0.17, 0.5, 0.14], [0, -0.17, 0.5, 0.14], [0.18, 0, 0.14, 0.2], [-0.18, 0, 0.14, 0.2]])
      box('brick', 1.7 + dx, eave + 0.75 + row * 0.16, -0.9 + dz, w, 0.158, d);
  // furniture
  const table = (x, z, w, d, h) => {
    box('wood', x, F + h, z, w, 0.06, d);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box('wood', x + a * (w / 2 - 0.07), F + (h - 0.03) / 2, z + b * (d / 2 - 0.07), 0.07, h - 0.03, 0.07);
  };
  table(-1.6, 0, 1.2, 0.8, 0.75);
  for (const s of [-1, 1]) {
    table(-1.6 + s * 0.9, 0, 0.45, 0.45, 0.45);
    box('wood', -1.6 + s * 1.1, F + 0.75, 0, 0.05, 0.55, 0.45);
  }
  cyl('ceramic', -1.6, F + 0.93, 0, 0.1, 0.3);
  table(1.7, -1.2, 1.2, 0.5, 0.5);
  box('blackPlastic', 1.7, F + 0.58, -1.25, 0.3, 0.1, 0.14);
  box('blackPlastic', 1.7, F + 0.95, -1.25, 1.1, 0.64, 0.07);
  box('screen', 1.7, F + 0.95, -1.21, 1.02, 0.56, 0.015);
  box('fabric', 1.7, F + 0.2, 0.4, 1.6, 0.4, 0.7);
  box('fabric', 1.7, F + 0.65, 0.68, 1.6, 0.5, 0.16);
  for (const s of [-1, 1]) box('fabric', 1.7 + s * 0.72, F + 0.5, 0.33, 0.16, 0.2, 0.54);
  return { parts, scale: 1, spawn: { x: 4.5, z: 9.5, aimY: 1.8 }, shadow: 10, supports: { walls: { x: 0, z: 0, reach: 5, safety: 3 } } };
}

function car() {
  const { parts, box, cyl, slab } = kit();
  // chassis rails and floor
  for (const z of [-0.6, 0.6]) box('steelDark', 0, 0.36, z, 3.9, 0.12, 0.12);
  for (const x of [-1.7, -0.6, 0.55, 1.7]) box('steelDark', x, 0.36, 0, 0.12, 0.1, 1.08);
  for (let i = 0; i < 3; i++) box('paintRed', -0.75 + i * 0.7, 0.44, 0, 0.695, 0.04, 1.6);
  // axles and wheels
  for (const x of [-1.35, 1.35]) {
    cyl('steelDark', x, 0.36, 0, 0.05, 1.55, 'z', 10);
    for (const s of [-1, 1]) {
      const z = s * 0.84;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        box('rubber', x + Math.cos(a) * 0.31, 0.36 + Math.sin(a) * 0.31, z, 0.1, 0.19, 0.22, { r: [0, 0, a], round: 0.04 });
      }
      cyl('alu', x, 0.36, z, 0.258, 0.14, 'z', 20);
      cyl('steelDark', x, 0.36, z + s * 0.08, 0.17, 0.03, 'z', 20);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        box('alu', x + Math.cos(a) * 0.1, 0.36 + Math.sin(a) * 0.1, z + s * 0.1, 0.19, 0.05, 0.03, { r: [0, 0, a] });
      }
      cyl('chrome', x, 0.36, z + s * 0.12, 0.05, 0.04, 'z', 12);
    }
  }
  const sides = (fn) => [-1, 1].forEach(fn);
  // body sides: fenders, doors, sills
  sides((s) => {
    const z0 = s * 0.74, z1 = s * 0.82;
    box('paintRed', 0, 0.44, s * 0.78, 1.95, 0.1, 0.09);
    for (const x of [-0.49, 0.49]) {
      box('paintRed', x, 0.72, s * 0.78, 0.965, 0.46, 0.06, { dent: true });
      box('chrome', x + 0.3, 0.86, s * 0.825, 0.13, 0.03, 0.03);
    }
    slab('paintRed', [[0.98, 0.7], [1.0, 0.95], [1.3, 0.92], [1.3, 0.76]], z0, z1);
    slab('paintRed', [[1.3, 0.76], [1.3, 0.92], [1.72, 0.88], [1.72, 0.72]], z0, z1);
    slab('paintRed', [[1.72, 0.4], [1.72, 0.88], [2.08, 0.8], [2.08, 0.44]], z0, z1);
    slab('paintRed', [[0.98, 0.4], [0.98, 0.7], [1.06, 0.52], [1.02, 0.4]], z0, z1);
    slab('paintRed', [[-1.3, 0.76], [-1.3, 0.95], [-0.98, 0.95], [-0.98, 0.7]], z0, z1);
    slab('paintRed', [[-1.72, 0.72], [-1.72, 0.95], [-1.3, 0.95], [-1.3, 0.76]], z0, z1);
    slab('paintRed', [[-2.08, 0.44], [-2.08, 0.92], [-1.72, 0.95], [-1.72, 0.4]], z0, z1);
    slab('paintRed', [[-0.98, 0.4], [-0.98, 0.7], [-1.06, 0.52], [-1.02, 0.4]], z0, z1);
    // pillars and side glass
    slab('paintRed', [[0.95, 0.95], [1.03, 0.95], [0.62, 1.45], [0.55, 1.45]], s * 0.72, s * 0.79);
    box('paintRed', 0, 1.2, s * 0.755, 0.08, 0.5, 0.07);
    slab('paintRed', [[-1.3, 0.95], [-1.05, 0.95], [-0.75, 1.45], [-0.88, 1.45]], s * 0.72, s * 0.79);
    slab('glass', [[0.04, 0.95], [0.95, 0.95], [0.55, 1.45], [0.04, 1.45]], s * 0.745, s * 0.765);
    slab('glass', [[-1.05, 0.95], [-0.04, 0.95], [-0.04, 1.45], [-0.75, 1.45]], s * 0.745, s * 0.765);
    box('steelDark', 0.93, 0.98, s * 0.85, 0.06, 0.04, 0.14);
    box('paintRed', 0.93, 1.02, s * 0.95, 0.09, 0.11, 0.17);
  });
  // roof, windshields, hood, trunk
  for (let i = 0; i < 3; i++) box('paintRed', -0.63 + i * 0.49, 1.475, 0, 0.485, 0.05, 1.57, { dent: true });
  for (const s of [-1, 1]) {
    slab('glass', [[1.0, 0.95], [1.025, 0.96], [0.61, 1.45], [0.585, 1.44]], s < 0 ? -0.72 : 0.005, s < 0 ? -0.005 : 0.72);
    slab('glass', [[-1.2, 0.95], [-1.175, 0.94], [-0.79, 1.44], [-0.815, 1.45]], s < 0 ? -0.72 : 0.005, s < 0 ? -0.005 : 0.72);
    slab('paintRed', [[1.0, 0.91], [1.03, 0.96], [2.06, 0.82], [2.06, 0.77]], s < 0 ? -0.76 : 0.004, s < 0 ? -0.004 : 0.76, { dent: true });
    box('paintRed', -1.65, 0.945, s * 0.37, 0.82, 0.045, 0.735, { dent: true });
  }
  // bumpers, grille, lights, plates
  box('steelDark', 2.14, 0.52, 0, 0.13, 0.22, 1.66, { round: 0.05 });
  box('steelDark', -2.14, 0.52, 0, 0.13, 0.22, 1.66, { round: 0.05 });
  for (let i = 0; i < 4; i++) box('chrome', 2.09, 0.655 + i * 0.036, 0, 0.03, 0.02, 0.8);
  box('blackPlastic', 2.06, 0.71, 0, 0.04, 0.17, 0.86);
  for (const s of [-1, 1]) {
    box('headlight', 2.09, 0.71, s * 0.6, 0.05, 0.13, 0.27);
    box('tailLight', -2.09, 0.79, s * 0.6, 0.05, 0.14, 0.3);
    box('paintRed', 2.05, 0.71, s * 0.45, 0.06, 0.17, 0.04);
  }
  box('paintRed', -2.06, 0.76, 0, 0.05, 0.36, 0.9);
  box('white', -2.215, 0.52, 0, 0.02, 0.12, 0.45);
  // engine
  box('steelDark', 1.45, 0.55, 0, 0.5, 0.28, 0.46);
  for (let i = 0; i < 4; i++) {
    cyl('alu', 1.28 + i * 0.115, 0.72, 0, 0.05, 0.09, 'y', 10);
    cyl('steel', 1.28 + i * 0.115, 0.7, 0.3, 0.025, 0.18, 'z', 8);
  }
  box('blackPlastic', 1.45, 0.79, 0, 0.46, 0.05, 0.2);
  box('alu', 1.85, 0.6, 0, 0.07, 0.36, 0.7);
  box('blackPlastic', 1.2, 0.6, -0.5, 0.25, 0.22, 0.18);
  box('steelDark', 1.2, 0.45, -0.5, 0.3, 0.08, 0.3);
  // interior
  for (const x of [0.15, -0.8])
    for (const z of [-0.38, 0.38]) {
      box('steelDark', x, 0.5, z, 0.35, 0.08, 0.35);
      box('leather', x, 0.59, z, 0.48, 0.11, 0.52, { round: 0.05 });
      box('leather', x - 0.24, 0.92, z, 0.12, 0.6, 0.5, { r: [0, 0, 0.14], round: 0.05 });
      box('leather', x - 0.3, 1.29, z, 0.09, 0.16, 0.24, { round: 0.04 });
    }
  box('blackPlastic', 0.88, 0.86, 0, 0.24, 0.2, 1.48);
  box('blackPlastic', 0.88, 0.61, 0, 0.15, 0.3, 0.2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box('leather', 0.72, 0.96 + Math.sin(a) * 0.15, 0.38 + Math.cos(a) * 0.15, 0.035, 0.035, 0.085, { r: [-a + Math.PI / 2, 0, 0] });
  }
  box('steel', 0.73, 0.96, 0.38, 0.04, 0.03, 0.3);
  cyl('steel', 0.81, 0.93, 0.38, 0.022, 0.18, 'x', 8);
  return { parts, scale: 1.05, spawn: { x: 3.2, z: 5.2, aimY: 0.8 }, shadow: 7 };
}

/** A 62 m launch vehicle at full size, with its tower and pad. */
function rocket() {
  const { parts, box, cyl, hull } = kit();
  const R = 2.6, N = 18, PAD = 0.5, BASE = 3.7, RING = 2, RINGS = 23;
  const TAU = PI * 2;
  const polar = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  /** Ring of curved panels between two heights. */
  const ring = (m, y0, y1, r0, r1, t, n, extra) => {
    for (let i = 0; i < n; i++) {
      const pts = [];
      for (const [y, r] of [[y0, r0], [y1, r1]])
        for (const k of [i, i + 0.5, i + 1])
          for (const rr of [r, Math.max(r - t, 0.05)]) pts.push(polar(rr, (k / n) * TAU, y));
      hull(m, pts, extra);
    }
  };
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) box('concrete', -10 + i * 4, PAD / 2, -10 + j * 4, 3.99, PAD, 3.99);

  // launch mount: four pillars carry the whole vehicle
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4;
    const [x, , z] = polar(2.9, a, 0);
    box('steelDark', x, (PAD + BASE) / 2, z, 1, BASE - PAD, 1, { bear: 'hull', band: -1 });
  }
  cyl('steel', 0, BASE + 0.15, 0, 2.5, 0.3, 'y', 24);
  // nine engines
  for (let e = 0; e < 9; e++) {
    const [x, , z] = e ? polar(1.75, ((e - 1) / 8) * TAU, 0) : [0, 0, 0];
    const bell = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      bell.push([x + Math.cos(a) * 0.6, 1.9, z + Math.sin(a) * 0.6], [x + Math.cos(a) * 0.27, 3.3, z + Math.sin(a) * 0.27]);
    }
    hull('steelDark', bell);
    cyl('alu', x, 3.5, z, 0.3, 0.4, 'y', 12);
  }

  // hull, stiffening frames, two conduits
  for (let k = 0; k < RINGS; k++) {
    const y = BASE + k * RING;
    const m = k === 14 || k === 15 ? 'paintBlack' : k === 6 || k === 20 ? 'paintRed' : 'white';
    ring(m, y, y + RING - 0.01, R, R, 0.16, N, { bear: 'hull', band: k });
    if (k % 2) ring('steel', y - 0.09, y + 0.09, R - 0.15, R - 0.15, 0.22, 12);
    for (const a of [0.6, 3.9]) {
      const [x, , z] = polar(R + 0.08, a, 0);
      box('steel', x, y + RING / 2, z, 0.18, RING - 0.02, 0.26, { r: [0, -a, 0] });
    }
  }
  const top = BASE + RINGS * RING;

  // propellant tanks
  for (let k = 0; k < 13; k++) cyl('tank', 0, BASE + 1.3 + k * 2, 0, 1.95, 1.99, 'y', 18);
  cyl('steel', 0, BASE + 26.5, 0, 2.45, 0.4, 'y', 24);
  for (let k = 0; k < 9; k++) cyl('tank', 0, BASE + 27.7 + k * 2, 0, 1.95, 1.99, 'y', 18);
  cyl('steel', 0, top - 0.35, 0, 2.45, 0.4, 'y', 24);

  // nose cone and antenna
  const radii = [2.6, 2.45, 2.15, 1.72, 1.15, 0.55];
  for (let i = 0; i < radii.length - 1; i++)
    ring(i < 3 ? 'white' : 'paintRed', top + i * 1.8, top + (i + 1) * 1.8 - 0.01, radii[i], radii[i + 1], 0.16, N);
  cyl('paintRed', 0, top + 9.4, 0, 0.55, 0.8, 'y', 16);
  cyl('chrome', 0, top + 11.2, 0, 0.07, 2.8, 'y', 8);
  for (let i = 0; i < 5; i++) cyl('glass', ...polar(R + 0.02, 1.2 + i * 0.3, top - 3), 0.3, 0.08, 'x', 16, { r: [PI / 2, 0, -(1.2 + i * 0.3) + PI / 2] });

  // four tail fins in two halves, four grid fins higher up
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const at = (r, y, t) => [Math.cos(a) * r - Math.sin(a) * t, y, Math.sin(a) * r + Math.cos(a) * t];
    const plate = (profile) => hull('paintRed', [-0.12, 0.12].flatMap((t) => profile.map(([r, y]) => at(r, y, t))));
    plate([[R - 0.05, BASE], [4.9, BASE], [4.6, BASE + 2.4], [R - 0.05, BASE + 2.4]]);
    plate([[R - 0.05, BASE + 2.4], [4.6, BASE + 2.4], [3.3, BASE + 5.8], [R - 0.05, BASE + 5.8]]);
    const b = a + PI / 4, y = BASE + 27;
    const fin = (r, dy, t, w, h, d) =>
      box('steelDark', Math.cos(b) * r - Math.sin(b) * t, y + dy, Math.sin(b) * r + Math.cos(b) * t, w, h, d, { r: [0, -b, 0] });
    for (const t of [-0.7, -0.23, 0.23, 0.7]) fin(R + 0.7, 0, t, 1.4, 0.16, 0.07);
    for (const r of [R + 0.1, R + 0.75, R + 1.4]) fin(r, 0, 0, 0.09, 0.18, 1.47);
  }

  // launch tower with platforms and service arms
  const gx = -7.5, H = 3;
  for (let k = 0; k < 21; k++) {
    const y0 = PAD + k * H;
    for (const x of [gx - 1.5, gx + 1.5]) for (const z of [-1.5, 1.5]) box('paintYellow', x, y0 + H / 2, z, 0.28, H - 0.01, 0.28, { bear: 'tower', band: k });
    for (const z of [-1.5, 1.5]) {
      box('paintYellow', gx, y0 + H - 0.12, z, 2.72, 0.22, 0.2);
      box('paintYellow', gx, y0 + H / 2 - 0.1, z, 0.16, 3.9, 0.1, { r: [0, 0, k % 2 ? 0.76 : -0.76] });
    }
    for (const x of [gx - 1.5, gx + 1.5]) box('paintYellow', x, y0 + H - 0.12, 0, 0.2, 0.22, 2.72);
    if (k % 3 === 2) for (const z of [-0.69, 0.69]) box('steelDark', gx, y0 + H + 0.04, z, 2.7, 0.08, 1.36);
  }
  for (const y of [PAD + 17.9, PAD + 35.9, PAD + 50.9]) {
    for (const z of [-0.6, 0.6]) box('paintYellow', -4.3, y, z, 3.5, 0.3, 0.25);
    box('steelDark', -4.3, y + 0.2, 0, 3.5, 0.08, 1.2);
  }

  // things of familiar size at the foot, so the scale reads at a glance
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) cyl(j === 1 ? 'paintRed' : 'paintBlack', 6.5 + i * 0.7, PAD + 0.45, 8 + j * 0.7, 0.3, 0.9, 'y', 14);
  for (const [x, y, z] of [[9.6, 0.5, 7.2], [10.7, 0.5, 7.2], [10.15, 1.5, 7.2], [9.8, 0.5, 8.6]]) box('wood', x, PAD + y, z, 1, 1, 1);
  for (const z of [-9, -5]) {
    cyl('white', 9, PAD + 2.1, z, 1.4, 6, 'x', 20);
    for (const x of [7, 11]) box('steelDark', x, PAD + 0.4, z, 0.4, 0.8, 2);
  }
  return {
    parts, scale: 1, spawn: { x: 17, z: 40, aimY: 24 }, shadow: 45,
    supports: { hull: { x: 0, z: 0, reach: 5.3, safety: 2.5 }, tower: { x: gx, z: 0, reach: 2.4, safety: 4 } },
  };
}

export const MODELS = { computer, house, car, rocket };

/** Local corner points of a part, used for colliders, fracture and adjacency. */
export function localPoints(part) {
  if (part.s === 'hull' || part.s === 'mesh') return part.pts;
  if (part.s === 'box') {
    const [w, h, d] = part.size.map((v) => v / 2);
    return [-w, w].flatMap((x) => [-h, h].flatMap((y) => [-d, d].map((z) => [x, y, z])));
  }
  const pts = [];
  for (let i = 0; i < part.seg; i++) {
    const a = (i / part.seg) * PI * 2;
    pts.push([Math.cos(a) * part.rad, -part.h / 2, Math.sin(a) * part.rad], [Math.cos(a) * part.rad, part.h / 2, Math.sin(a) * part.rad]);
  }
  return pts;
}

/** Rotate by XYZ euler angles (same order as three.js) and translate. */
export function worldPoints(part) {
  const [a, b, c] = part.r;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return localPoints(part).map(([x, y, z]) => {
    const x1 = x * cc - y * sc, y1 = x * sc + y * cc;
    const x2 = x1 * cb + z * sb, z2 = -x1 * sb + z * cb;
    return [x2 + part.p[0], y1 * ca - z2 * sa + part.p[1], y1 * sa + z2 * ca + part.p[2]];
  });
}

/** Adjacency by touching bounding boxes, plus which parts rest on the ground. */
export function structure(parts, gap = 0.015) {
  const boxes = parts.map((p) => {
    const pts = worldPoints(p);
    return [0, 1, 2].map((a) => [Math.min(...pts.map((q) => q[a])), Math.max(...pts.map((q) => q[a]))]);
  });
  const links = parts.map(() => []);
  const order = boxes.map((_, i) => i).sort((i, j) => boxes[i][0][0] - boxes[j][0][0]);
  for (let n = 0; n < order.length; n++) {
    const i = order[n], A = boxes[i];
    for (let m = n + 1; m < order.length; m++) {
      const j = order[m], B = boxes[j];
      if (B[0][0] > A[0][1] + gap) break;
      if (A[1][0] <= B[1][1] + gap && B[1][0] <= A[1][1] + gap && A[2][0] <= B[2][1] + gap && B[2][0] <= A[2][1] + gap) {
        links[i].push(j);
        links[j].push(i);
      }
    }
  }
  const grounded = boxes.map((b, i) => b[1][0] < gap || !!parts[i].anchor); // anchor: fixed to a wall or ceiling
  return { links, grounded };
}

/** Indices of standing parts that no longer connect to the ground. */
export function floating(links, grounded, standing) {
  const seen = new Uint8Array(links.length);
  const stack = [];
  for (let i = 0; i < links.length; i++) if (grounded[i] && standing(i)) { seen[i] = 1; stack.push(i); }
  while (stack.length)
    for (const j of links[stack.pop()]) if (!seen[j] && standing(j)) { seen[j] = 1; stack.push(j); }
  const out = [];
  for (let i = 0; i < links.length; i++) if (!seen[i] && standing(i)) out.push(i);
  return out;
}

/**
 * Levels that can no longer carry what stands on them: the remaining supports, squeezed by the weight and by the
 * bending from its now off-centre load, are stressed beyond the safety factor the structure was built with.
 * Everything from `y` upwards within `reach` of the axis comes down, leaning towards the missing side.
 */
export function weakLevels(parts, supports, standing) {
  const out = [];
  for (const [name, axis] of Object.entries(supports || {})) {
    const bands = new Map();
    parts.forEach((p, i) => {
      if (p.bear !== name) return;
      const b = bands.get(p.band) || { total: 0, left: [], y: p.p[1] };
      b.total++;
      if (standing(i)) b.left.push([p.p[0] - axis.x, p.p[2] - axis.z]);
      bands.set(p.band, b);
    });
    for (const [, b] of [...bands].sort((a, z) => a[0] - z[0])) {
      if (b.left.length === b.total || stressRatio(b.left, b.total) < axis.safety) continue;
      const x = -b.left.reduce((n, p) => n + p[0], 0), z = -b.left.reduce((n, p) => n + p[1], 0), len = Math.hypot(x, z);
      out.push({ ...axis, y: b.y, lean: len > 0.01 ? [x / len, z / len] : [1, 0] });
      break;
    }
  }
  return out;
}
