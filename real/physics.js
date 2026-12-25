// Real-world formulas in SI units. Pure functions, tested by test.mjs.

/** Muzzle data of the real weapons. d = calibre. tnt = kg of TNT equivalent. */
export const ARMS = {
  hammer: { m: 4.5, v: 9 }, // 10 lb sledge, full swing
  pistol: { m: 0.008, v: 360, d: 0.009 }, // 9x19 mm
  rifle: { m: 0.0079, v: 715, d: 0.00762 }, // 7.62x39 mm
  shotgun: { m: 0.0035, v: 400, d: 0.0084 }, // one of nine 00 buckshot pellets
  bazooka: { tnt: 3 }, // RPG-7 with a thermobaric TBG-7V warhead
  grenade: { tnt: 0.24 }, // M67
  sniper: { m: 0.0162, v: 880, d: 0.00859 }, // .338 Lapua Magnum, 16.2 g
  railgun: { m: 0.05, d: 0.02 }, // slug of a rail gun; its speed comes from the charge
  minigun: { m: 0.0095, v: 850, d: 0.00762 }, // 7.62x51 mm
  launcher: { tnt: 0.09 }, // 40 mm high explosive
  charge: { tnt: 0.76 }, // one block of C4, 0.57 kg
  laser: { E: 2600 }, // per tick of 1/20 s; a real 50 kW cutting beam
  saw: { E: 700 }, // per tick
};

export const energy = (m, v) => 0.5 * m * v * v;
export const speedOf = (E, m) => Math.sqrt((2 * E) / m);

/** Air drag: dv/dx = -k v with k = rho Cd A / 2m, so speed decays exponentially with distance. */
export function speedAfter({ m, v, d }, distance) {
  const k = (1.2 * 0.3 * Math.PI * d * d) / 4 / (2 * m);
  return v * Math.exp(-k * distance);
}

/** Work of punching a calibre-wide hole: strength (MPa) x bullet area x thickness. Returns what the wall takes and what flies on. */
export function penetrate(E, d, strength, thickness) {
  const work = strength * 1e6 * ((Math.PI * d * d) / 4) * thickness;
  return work >= E ? { absorbed: E, left: 0 } : { absorbed: work, left: E - work };
}

/** Griffith: a crack through the section costs toughness (J/m2) x area. */
export const crackEnergy = (toughness, area) => toughness * area;

/** More energy than one crack needs makes more cracks. */
export const shardCount = (E, crack, most) => Math.max(2, Math.min(most, Math.round(2 + 2 * Math.sqrt(E / Math.max(crack, 1e-6)))));

/**
 * Free-air blast, Sadovsky's fit on Hopkinson-Cranz scaled distance Z = r / W^(1/3).
 * pressure: peak overpressure in kPa. impulse: reflected impulse in Pa s.
 */
export function blast(tnt, r) {
  const cube = Math.cbrt(tnt), Z = Math.max(r, 0.12) / cube;
  return { pressure: 84 / Z + 270 / Z ** 2 + 700 / Z ** 3, impulse: (2.5 * 200 * cube * cube) / Math.max(r, 0.25) };
}

/** Distance at which the peak overpressure drops to `kPa`. */
export function blastReach(tnt, kPa) {
  let lo = 0.1, hi = 200;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (blast(tnt, mid).pressure > kPa) lo = mid; else hi = mid;
  }
  return hi;
}

/** Plastic work of denting a plate of thickness t: E = pi * yield * t * depth^2 / sqrt(3). */
export const dentDepth = (E, yieldMPa, t) => Math.sqrt((E * Math.sqrt(3)) / (Math.PI * yieldMPa * 1e6 * t));

/**
 * Column check for a ring of supports, as a multiple of the healthy stress: axial N/A plus bending M c / I
 * from the load now standing off-centre. `points` are the supports still there, [x, z] from the axis.
 */
export function stressRatio(points, total) {
  if (!points.length) return Infinity;
  const n = points.length;
  const cx = points.reduce((s, p) => s + p[0], 0) / n, cz = points.reduce((s, p) => s + p[1], 0) / n;
  const e = Math.hypot(cx, cz);
  if (e < 1e-6) return total / n;
  const ux = cx / e, uz = cz / e;
  let inertia = 0, c = 0;
  for (const [x, z] of points) {
    const a = (x - cx) * ux + (z - cz) * uz; // distance from the neutral axis
    inertia += a * a;
    c = Math.max(c, -a); // the edge next to the hole is squeezed most
  }
  return total / n + (inertia > 1e-9 ? (total * e * c) / inertia : Infinity);
}
