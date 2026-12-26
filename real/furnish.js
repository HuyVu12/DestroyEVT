// What is inside the buildings: furniture and everyday things, as plain parts (node can test them).
// A piece of furniture is one part with a grouped look: one collider while it stands, its planks when it breaks.

const TURN = [(x, z) => [x, z], (x, z) => [z, -x], (x, z) => [-x, -z], (x, z) => [-z, x]]; // quarter turns about y

const WOOD = [0xffffff, 0xb98a63, 0xe8c9a0, 0x8a6a52];
const CLOTH = [0x7d93ad, 0xb5574c, 0x6f8f72, 0xd8c7a6, 0x5d5a66, 0xc98f4e];
const BOOKS = [0xb0473c, 0x3f6696, 0x4d7a55, 0xd1a13f, 0x7a4f7d, 0xe4ddcc];
const GOODS = [0xd9534a, 0xf0b840, 0x5aa06a, 0x4f84c4, 0xe8e2d4, 0xc47ac0, 0xe0803a];

/**
 * A set of things around (x, z) on the floor at height y, 2 by 2.5 metres, its back towards +x before `turn`.
 * `ceil` is the free height of the room; `seed` picks colours and small differences.
 */
export function furnish(parts, { kind, x, z, y, turn = 0, ceil, seed }) {
  let n = seed * 7919 + 13;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647, pick = (list) => list[Math.floor(random() * list.length)];
  /**
   * One thing from boxes [x, bottom, z, w, h, d] and cylinders [x, bottom, z, radius, h], in the set's own frame.
   * More than one shape becomes one part with a grouped look.
   */
  const item = (m, shapes, { mass, section = 0.006, free = true, round, ...more } = {}) => {
    const made = shapes.map((s) => {
      const [px, pz] = TURN[turn](s[0], s[2]);
      if (s.length === 5) return { s: 'cyl', m, p: [px, s[1] + s[4] / 2, pz], r: [0, 0, 0], rad: s[3], h: s[4], seg: 12 };
      const [w, h, d] = [s[3], s[4], s[5]];
      return { s: 'box', m, p: [px, s[1] + h / 2, pz], r: [0, 0, 0], size: turn % 2 ? [d, h, w] : [w, h, d], ...(round ? { round } : { sharp: true }) };
    });
    const span = [0, 1, 2].map((a) => {
      const half = (q) => (q.s === 'cyl' ? (a === 1 ? q.h / 2 : q.rad) : q.size[a] / 2);
      return [Math.min(...made.map((q) => q.p[a] - half(q))), Math.max(...made.map((q) => q.p[a] + half(q)))];
    });
    const c = span.map(([lo, hi]) => (lo + hi) / 2);
    const part = made.length === 1 ? made[0] : { s: 'box', m, size: span.map(([lo, hi]) => hi - lo), look: { group: made.map((q) => ({ ...q, p: q.p.map((v, a) => v - c[a]) })) } };
    parts.push({ ...part, p: [x + c[0], y + c[1], z + c[2]], r: [0, 0, 0], inner: true, section, ...(free && { free: true }), ...(mass && { mass }), ...more });
  };

  const wood = () => ({ tint: pick(WOOD) });
  const legs = (cx, cz, w, d, h, t = 0.05) => [-1, 1].flatMap((a) => [-1, 1].map((b) => [cx + a * (w / 2 - t), 0, cz + b * (d / 2 - t), t, h, t]));
  const table = (cx, cz, w, d, h, look = wood()) => item('wood', [[cx, h - 0.045, cz, w, 0.045, d], ...legs(cx, cz, w, d, h - 0.045)], { mass: 6 + w * d * 10, ...look });
  /** `back`: the side of the seat the backrest is on, +1 or -1 along x. */
  const chair = (cx, cz, back, look = wood()) => item('wood', [[cx, 0.42, cz, 0.42, 0.045, 0.42], ...legs(cx, cz, 0.42, 0.42, 0.42, 0.038),
    ...[-1, 1].map((s) => [cx + back * 0.19, 0.465, cz + s * 0.17, 0.035, 0.45, 0.035]), [cx + back * 0.19, 0.74, cz, 0.03, 0.17, 0.4]], { mass: 4.5, section: 0.003, ...look });
  const officeChair = (cx, cz, back) => item('blackPlastic', [[cx, 0.44, cz, 0.46, 0.08, 0.46], [cx + back * 0.22, 0.56, cz, 0.07, 0.52, 0.42], [cx + back * 0.2, 0.46, cz, 0.05, 0.14, 0.06],
    [cx, 0.06, cz, 0.035, 0.38], [cx, 0.03, cz, 0.56, 0.035, 0.06], [cx, 0.03, cz, 0.06, 0.035, 0.56], ...[[-0.26, 0], [0.26, 0], [0, -0.26], [0, 0.26]].map(([a, b]) => [cx + a, 0, cz + b, 0.035, 0.05])], { mass: 8, section: 0.003 });
  const cup = (cx, h, cz) => item('ceramic', [[cx, h, cz, 0.042, 0.1]], { mass: 0.3, section: 0.0005, tint: pick([0xffffff, 0xd9534a, 0x4f84c4, 0xf0d070]) });
  const rug = (cx, cz, w, d) => item('cloth', [[cx, 0, cz, w, 0.014, d]], { mass: 4, ghost: true, tint: pick(CLOTH) });
  const lamp = (cx, cz) => item('lamp', [[cx, ceil - 0.05, cz, 0.17, 0.05], [cx, ceil - 0.09, cz, 0.11, 0.04]], { free: false, section: 0.001 });
  const plant = (cx, cz) => {
    item('clay', [[cx, 0, cz, 0.15, 0.32]], { mass: 6, section: 0.004 });
    const leaf = () => [cx + (random() - 0.5) * 0.3, 0.32 + random() * 0.45, cz + (random() - 0.5) * 0.3, 0.16, 0.07 + random() * 0.14, 0.16];
    item('plant', [[cx, 0.32, cz, 0.04, 0.55, 0.04], ...Array.from({ length: 9 }, leaf)], { mass: 1, ghost: true });
  };
  /** A screen whose picture faces -x, standing on whatever is at height h. */
  const screen = (cx, cz, h, w) => {
    const tall = w * 0.58;
    item('blackPlastic', [[cx, h, cz, 0.18, 0.015, w * 0.34], [cx, h + 0.015, cz, 0.03, 0.09, 0.07], [cx, h + 0.1, cz, 0.035, tall, w]], { mass: 4, section: 0.002 });
    item('screen', [[cx - 0.0235, h + 0.12, cz, 0.012, tall - 0.04, w - 0.04]], { mass: 1, section: 0.001, uv: [0, 0, 1, 1] });
  };
  /** Books standing on a shelf at height h, along z. */
  const books = (cx, h, cz, len) => {
    const row = [];
    for (let at = -len / 2; at < len / 2 - 0.07;) {
      const t = 0.03 + random() * 0.035;
      row.push([cx, h, cz + at + t / 2, 0.17 + random() * 0.05, 0.19 + random() * 0.09, t - 0.004]);
      at += t;
    }
    item('paper', row, { mass: 3, tint: pick(BOOKS), section: 0.002 });
  };
  const shelves = (cx, cz, w, levels, look) => item('wood', [
    ...[-1, 1].map((s) => [cx, 0, cz + s * (w / 2 - 0.015), 0.34, 0.42 * levels + 0.04, 0.03]),
    ...Array.from({ length: levels + 1 }, (_, i) => [cx, 0.42 * i + 0.02, cz, 0.34, 0.025, w - 0.06]),
    [cx + 0.16, 0.02, cz, 0.015, 0.42 * levels, w - 0.06],
  ], { mass: 25, section: 0.008, ...look });

  const sets = {
    living() {
      const colour = pick(CLOTH);
      item('cloth', [[0.55, 0.09, 0, 0.8, 0.26, 1.7], [0.86, 0.35, 0, 0.2, 0.5, 1.7], [0.55, 0.35, -0.8, 0.8, 0.22, 0.18], [0.55, 0.35, 0.8, 0.8, 0.22, 0.18],
        [0.47, 0.35, -0.355, 0.62, 0.13, 0.69], [0.47, 0.35, 0.355, 0.62, 0.13, 0.69]], { mass: 24, tint: colour, round: 0.05, section: 0.01 });
      for (const s of [-1, 1]) item('cloth', [[0.55, 0.09 - 0.09, s * 0.75, 0.08, 0.09, 0.08]], { mass: 0.3, tint: 0x4a3a2c });
      item('cloth', [[0.68, 0.48, -0.5, 0.14, 0.34, 0.36]], { mass: 0.6, tint: pick(CLOTH), round: 0.07 });
      rug(-0.1, 0, 1.5, 2.1);
      table(-0.22, 0, 0.55, 0.95, 0.42);
      cup(-0.25, 0.42, 0.22);
      item('paper', [[-0.18, 0.42, -0.18, 0.21, 0.03, 0.29]], { mass: 0.5, tint: pick(BOOKS) });
      item('wood', [[-0.95, 0, 0, 0.36, 0.42, 1.5], [-0.76, 0.06, -0.37, 0.015, 0.3, 0.66], [-0.76, 0.06, 0.37, 0.015, 0.3, 0.66]], { mass: 22, ...wood() });
      screen(-0.95, 0, 0.42, 1.0);
      plant(0.72, 1.14);
    },
    bedroom() {
      const look = wood();
      item('wood', [[0.02, 0.09, -0.35, 2.0, 0.17, 1.4], [1.05, 0, -0.35, 0.07, 0.95, 1.42], ...legs(0.02, -0.35, 1.96, 1.36, 0.09, 0.07)], { mass: 35, section: 0.012, ...look });
      item('cloth', [[0.01, 0.26, -0.35, 1.94, 0.2, 1.34]], { mass: 18, tint: 0xf2efe6, round: 0.06 });
      item('cloth', [[-0.34, 0.46, -0.35, 1.25, 0.06, 1.38]], { mass: 2, tint: pick(CLOTH), round: 0.03 });
      for (const s of [-1, 1]) item('cloth', [[0.74, 0.46, -0.35 + s * 0.33, 0.36, 0.12, 0.54]], { mass: 0.8, tint: 0xfdfbf4, round: 0.06 });
      item('wood', [[0.83, 0, 0.62, 0.4, 0.48, 0.42], [0.62, 0.27, 0.62, 0.015, 0.16, 0.34]], { mass: 12, ...look });
      item('ceramic', [[0.83, 0.48, 0.62, 0.075, 0.2]], { mass: 1.2, section: 0.001, tint: pick([0xffffff, 0x9fb8c9, 0xd9a070]) });
      item('lamp', [[0.83, 0.68, 0.62, 0.14, 0.17]], { mass: 0.4, section: 0.001 });
      item('wood', [[-0.55, 0, 1.0, 1.0, 2.0, 0.55], [-0.8, 0.06, 0.712, 0.47, 1.86, 0.025], [-0.3, 0.06, 0.712, 0.47, 1.86, 0.025],
        [-0.6, 0.95, 0.688, 0.025, 0.18, 0.025], [-0.5, 0.95, 0.688, 0.025, 0.18, 0.025]], { mass: 60, section: 0.015, ...wood() });
      rug(-0.6, -0.35, 0.8, 1.5);
    },
    kitchen() {
      // one carcass from the floor to the wall cupboards, so the cupboards are carried
      item('white', [[0.68, 0, -0.3, 0.58, 0.86, 1.8], [0.94, 0.86, -0.3, 0.06, 0.66, 1.8], [0.79, 1.52, -0.3, 0.36, 0.56, 1.8],
        ...[-0.9, -0.3, 0.3].flatMap((c) => [[0.38, 0.06, c, 0.015, 0.72, 0.56], [0.6, 1.55, c, 0.015, 0.48, 0.56], [0.36, 0.66, c, 0.02, 0.025, 0.2]])], { mass: 55, free: false, section: 0.01 });
      item('wood', [[0.66, 0.86, -0.3, 0.62, 0.04, 1.84]], { mass: 12, free: false, tint: 0x6e5748 });
      item('chrome', [[0.66, 0.9, -0.72, 0.4, 0.012, 0.46], [0.86, 0.912, -0.72, 0.018, 0.26], [0.79, 1.155, -0.72, 0.16, 0.025, 0.025]], { mass: 3, free: false });
      item('blackPlastic', [[0.66, 0.9, 0.22, 0.46, 0.02, 0.52], ...[-0.12, 0.12].map((c) => [0.66, 0.92, 0.22 + c, 0.09, 0.012])], { mass: 6, free: false });
      item('chrome', [[0.66, 0.93, 0.34, 0.1, 0.13]], { mass: 1.4, section: 0.001 });
      item('white', [[0.66, 0, 0.99, 0.64, 1.82, 0.66], [0.335, 0.04, 0.99, 0.015, 1.14, 0.64], [0.335, 1.22, 0.99, 0.015, 0.57, 0.64], [0.31, 0.75, 0.73, 0.03, 0.36, 0.03], [0.31, 1.3, 0.73, 0.03, 0.26, 0.03]], { mass: 65, section: 0.02, tint: 0xf4f6f8 });
      table(-0.45, 0, 0.75, 0.75, 0.75);
      chair(-0.98, 0, -1);
      chair(-0.45, 0.62, 1);
      for (const s of [-1, 1]) item('ceramic', [[-0.45 + s * 0.17, 0.75, 0.05 * s, 0.11, 0.016]], { mass: 0.4, section: 0.0005 });
      cup(-0.33, 0.75, -0.22);
    },
    study() {
      const look = wood();
      table(0.6, -0.4, 0.68, 1.4, 0.75, look);
      screen(0.74, -0.4, 0.75, 0.56);
      item('keycap', [[0.44, 0.75, -0.42, 0.15, 0.022, 0.42]], { mass: 0.8 });
      item('blackPlastic', [[0.44, 0.75, -0.08, 0.1, 0.028, 0.065]], { mass: 0.1 });
      cup(0.62, 0.75, 0.16);
      officeChair(-0.05, -0.4, -1);
      shelves(0.72, 0.82, 0.85, 4, look);
      for (let i = 0; i < 4; i++) books(0.7, 0.42 * i + 0.045, 0.82, 0.76);
      plant(-0.7, 0.95);
    },
    office() {
      for (const cz of [-0.62, 0.66]) {
        table(0.55, cz, 0.66, 1.2, 0.74, { tint: 0xe8c9a0 });
        screen(0.7, cz - 0.05, 0.74, 0.52);
        item('keycap', [[0.4, 0.74, cz - 0.05, 0.14, 0.022, 0.4]], { mass: 0.8 });
        item('paper', [[0.46, 0.74, cz + 0.4, 0.22, 0.04, 0.3]], { mass: 1, tint: pick([0xffffff, 0xf0e4c0, 0xc4d8ee]) });
        officeChair(-0.08, cz, -1);
      }
      item('steelDark', [[-0.8, 0, -1.0, 0.46, 1.25, 0.4], ...[0, 1, 2, 3].map((i) => [-0.8, 0.06 + i * 0.3, -0.79, 0.4, 0.27, 0.02])], { mass: 30, section: 0.004 });
      item('white', [[-0.82, 0, 0.92, 0.34, 0.95, 0.34], [-0.64, 0.7, 0.92, 0.04, 0.05, 0.1]], { mass: 12 });
      item('glass', [[-0.82, 0.95, 0.92, 0.135, 0.4]], { mass: 6 });
    },
    meeting() {
      item('wood', [[0, 0.7, 0, 1.0, 0.055, 2.0], [0, 0, -0.62, 0.5, 0.7, 0.07], [0, 0, 0.62, 0.5, 0.7, 0.07]], { mass: 45, section: 0.015, tint: 0x8a6a52 });
      for (const cz of [-0.6, 0.05, 0.7]) for (const s of [-1, 1]) officeChair(s * 0.78, cz, s);
      item('paper', [[0.1, 0.755, -0.4, 0.21, 0.02, 0.3]], { mass: 0.4 });
      cup(-0.18, 0.755, 0.3);
      item('white', [[0.2, 0.9, 1.16, 1.3, 0.9, 0.035], [-0.42, 0, 1.16, 0.04, 0.9, 0.04], [0.82, 0, 1.16, 0.04, 0.9, 0.04], [-0.42, 0, 1.16, 0.04, 0.03, 0.4], [0.82, 0, 1.16, 0.04, 0.03, 0.4]], { mass: 14, section: 0.003 });
    },
    shop() {
      for (const cz of [-0.62, 0.66]) {
        shelves(0.74, cz, 1.2, 4, { tint: 0xd8d2c4 });
        for (let i = 0; i < 4; i++) {
          const row = [], bottles = i % 2 === 1, colour = pick(GOODS);
          for (let at = -0.5; at < 0.46; at += bottles ? 0.13 : 0.2) row.push(bottles ? [0.7, 0.42 * i + 0.045, cz + at, 0.045, 0.2 + random() * 0.08] : [0.7, 0.42 * i + 0.045, cz + at + 0.05, 0.22, 0.14 + random() * 0.14, 0.17]);
          item(bottles ? 'ceramic' : 'paper', row, { mass: 4, tint: colour, section: 0.002 });
        }
      }
      item('wood', [[-0.55, 0, 0.2, 0.55, 0.95, 1.4], [-0.55, 0.95, 0.2, 0.66, 0.045, 1.5]], { mass: 45, section: 0.012, ...wood() });
      item('blackPlastic', [[-0.55, 0.995, 0.55, 0.32, 0.09, 0.36], [-0.45, 1.085, 0.55, 0.03, 0.2, 0.3]], { mass: 4 });
      item('screen', [[-0.468, 1.11, 0.55, 0.008, 0.15, 0.25]], { mass: 0.4, uv: [0, 0, 1, 1] });
      for (let i = 0; i < 3; i++) item('paper', [[-0.55, 0.995, -0.35 + i * 0.22, 0.24, 0.1 + 0.05 * i, 0.16]], { mass: 0.6, tint: pick(GOODS) });
    },
    corner() {
      shelves(0.72, 0, 0.9, 4, wood());
      for (let i = 0; i < 4; i++) books(0.7, 0.42 * i + 0.045, 0, 0.8);
      plant(0.7, -0.75);
      rug(-0.35, 0.1, 1.1, 1.5);
    },
    lounge() {
      const colour = pick(CLOTH);
      for (const s of [-1, 1]) item('cloth', [[0.45, 0.08, s * 0.65, 0.66, 0.28, 0.66], [0.73, 0.36, s * 0.65, 0.16, 0.46, 0.66], [0.45, 0.36, s * 0.65 - 0.27, 0.66, 0.18, 0.12], [0.45, 0.36, s * 0.65 + 0.27, 0.66, 0.18, 0.12],
        [0.45, 0, s * 0.65, 0.5, 0.08, 0.5]], { mass: 18, tint: colour, round: 0.04, section: 0.008 });
      table(-0.35, 0, 0.6, 0.6, 0.45);
      item('paper', [[-0.36, 0.45, 0.02, 0.26, 0.03, 0.2]], { mass: 0.3, tint: pick(BOOKS) });
      cup(-0.2, 0.45, -0.15);
      rug(0, 0, 1.7, 2.2);
      plant(-0.75, 1.0);
      plant(-0.75, -1.0);
    },
  };
  sets[kind]();
  lamp(0, 0);
}
