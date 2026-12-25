// Pure voxel logic (no three.js) so it can be tested with node.

export const key = (x, y, z) => x + ',' + y + ',' + z;

/** Returns attached voxels that no longer connect to the ground (y === 0). */
export function unsupported(voxels) {
  const map = new Map();
  for (const v of voxels) if (v.on) map.set(key(v.i, v.j, v.k), v);
  const stack = [];
  const visit = (id) => {
    const v = map.get(id);
    if (v) { map.delete(id); stack.push(v); }
  };
  for (const v of voxels) if (v.on && v.j === 0) visit(key(v.i, v.j, v.k));
  while (stack.length) {
    const { i, j, k } = stack.pop();
    visit(key(i + 1, j, k)); visit(key(i - 1, j, k));
    visit(key(i, j + 1, k)); visit(key(i, j - 1, k));
    visit(key(i, j, k + 1)); visit(key(i, j, k - 1));
  }
  return [...map.values()];
}

// Each builder paints boxes/cylinders into a grid; later paint wins, color null carves.
function grid() {
  const cells = new Map();
  const set = (i, j, k, c) => (c === null ? cells.delete(key(i, j, k)) : cells.set(key(i, j, k), { i, j, k, c }));
  const box = (x0, x1, y0, y1, z0, z1, c) => {
    for (let i = x0; i <= x1; i++)
      for (let j = y0; j <= y1; j++)
        for (let k = z0; k <= z1; k++) set(i, j, k, c);
  };
  /** Cylinder along `axis` ('x' | 'y' | 'z'), centered at (a, b) on the other two axes. */
  const cyl = (axis, from, to, a, b, r, c) => {
    const n = Math.ceil(r);
    for (let t = from; t <= to; t++)
      for (let u = -n; u <= n; u++)
        for (let w = -n; w <= n; w++) {
          if (u * u + w * w > r * r + r * 0.6) continue;
          if (axis === 'y') set(a + u, t, b + w, c);
          else if (axis === 'z') set(a + u, b + w, t, c);
          else set(t, a + u, b + w, c);
        }
  };
  return { cells, box, cyl };
}

function computer() {
  const { cells, box } = grid();
  const wood = 0x9a6a3f, dark = 0x23262d, metal = 0x8d96a5;
  // desk
  for (const x of [-20, 19]) for (const z of [-8, 7]) box(x, x + 1, 0, 12, z, z + 1, metal);
  box(-21, 21, 13, 14, -9, 10, wood);
  // monitor
  box(-7, 3, 15, 15, -5, 0, dark);
  box(-3, -1, 16, 18, -4, -3, metal);
  box(-14, 10, 18, 33, -3, -2, dark);
  box(-13, 9, 19, 32, -1, -1, 0x2f7df0);
  box(-11, -3, 28, 30, -1, -1, 0xffffff);
  box(-11, 5, 25, 25, -1, -1, 0x9ee6ff);
  box(-11, 1, 22, 22, -1, -1, 0x9ee6ff);
  // tower
  box(13, 19, 15, 30, -6, 4, dark);
  box(14, 18, 28, 28, 5, 5, metal);
  box(14, 18, 26, 26, 5, 5, metal);
  box(16, 16, 18, 19, 5, 5, 0x35ff8a);
  // keyboard, mouse, mug
  box(-12, 4, 15, 15, 3, 8, 0xd7dbe2);
  for (let x = -11; x <= 3; x += 2) for (let z = 4; z <= 7; z += 2) box(x, x, 16, 16, z, z, dark);
  box(7, 9, 15, 15, 4, 7, 0xd7dbe2);
  box(-19, -16, 15, 19, 1, 4, 0xe2483d);
  box(-18, -17, 16, 19, 2, 3, null);
  return { cells, size: 0.1 };
}

function house() {
  const { cells, box } = grid();
  const wall = 0xf1dfb8, roof = 0xc0432f, glass = 0x7fd0f5, frame = 0xffffff, wood = 0x7a4a2a, brick = 0x9c5a48;
  box(-13, 13, 0, 0, -10, 10, 0x8f8f96);
  box(-11, 11, 1, 13, -8, 8, wall);
  box(-10, 10, 1, 13, -7, 7, null);
  box(-10, 10, 7, 7, -7, 7, wood); // upper floor
  // gable roof
  for (let s = 0; s <= 9; s++) {
    const y = 14 + s, d = 10 - s;
    box(-12, 12, y, y, -d, -d + 1, roof);
    box(-12, 12, y, y, d - 1, d, roof);
    if (d > 1) for (const x of [-11, 11]) box(x, x, y, y, -d + 2, d - 2, wall);
  }
  box(5, 7, 15, 25, -5, -3, brick);
  // door and windows
  box(-2, 2, 1, 6, 8, 8, wood);
  box(1, 1, 3, 3, 9, 9, 0xffd23f);
  const win = (x, y, z) => { box(x - 1, x + 4, y - 1, y + 4, z, z, frame); box(x, x + 3, y, y + 3, z, z, glass); };
  for (const z of [8, -8]) { win(-9, 9, z); win(5, 9, z); win(-9, 2, z); win(5, 2, z); }
  for (const x of [11, -11]) for (const y of [2, 9]) { box(x, x, y - 1, y + 4, -3, 2, frame); box(x, x, y, y + 3, -2, 1, glass); }
  return { cells, size: 0.3 };
}

function car() {
  const { cells, box, cyl } = grid();
  const paint = 0xe8362f, glass = 0x8fd8ff, tire = 0x1c1c20, hub = 0xc9ced8;
  box(-20, 20, 4, 10, -8, 8, paint);
  box(-20, -19, 4, 5, -8, 8, 0x55585f);
  box(19, 20, 4, 5, -8, 8, 0x55585f);
  box(-11, 7, 11, 17, -8, 8, paint);
  box(-10, 6, 11, 16, -8, 8, glass);
  box(-2, -1, 11, 16, -8, 8, paint);
  box(-9, 5, 11, 16, -6, 6, null);
  for (const x of [-7, 1]) box(x, x + 3, 11, 13, -5, 5, 0x40332c); // seats
  for (const x of [-13, 13]) {
    box(x - 6, x + 6, 4, 8, -8, 8, null); // wheel arches
    box(x, x, 4, 8, -7, 7, 0x55585f); // axle block
    cyl('z', 8, 10, x, 5, 5, tire);
    cyl('z', -10, -8, x, 5, 5, tire);
    cyl('z', 11, 11, x, 5, 2, hub);
    cyl('z', -11, -11, x, 5, 2, hub);
    cyl('z', -7, 7, x, 5, 1, 0x55585f);
  }
  for (const z of [-6, 4]) { box(21, 21, 7, 8, z, z + 2, 0xfff3a0); box(-21, -21, 7, 8, z, z + 2, 0xff8c1a); }
  return { cells, size: 0.17 };
}

function rocket() {
  const { cells, box, cyl } = grid();
  const white = 0xeef1f6, red = 0xe0402f, dark = 0x3a3f4a;
  box(-13, 13, 0, 1, -13, 13, 0x777c86); // launch pad
  cyl('y', 2, 5, 0, 0, 3, dark);
  cyl('y', 6, 38, 0, 0, 6, white);
  cyl('y', 7, 37, 0, 0, 4.5, null);
  for (const y of [14, 15, 30, 31]) cyl('y', y, y, 0, 0, 6, red);
  cyl('z', 6, 6, 0, 23, 2.5, 0x66c8ff);
  for (let s = 0; s <= 11; s++) cyl('y', 39 + s, 39 + s, 0, 0, 6 - s * 0.55, red);
  for (let s = 0; s <= 8; s++) {
    const y = 6 + s, r = 13 - s;
    box(6, r, y, y, -1, 0, red); box(-r, -6, y, y, -1, 0, red);
    box(-1, 0, y, y, 6, r, red); box(-1, 0, y, y, -r, -6, red);
  }
  for (const x of [-13, -9]) box(x, x, 2, 40, -9, -9, 0xd99a1e); // gantry
  for (let y = 4; y <= 40; y += 4) box(-13, -9, y, y, -9, -9, 0xd99a1e);
  return { cells, size: 0.18 };
}

export const TARGETS = { computer, house, car, rocket };
