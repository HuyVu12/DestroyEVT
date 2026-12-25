// Fire-escape and tower ladders as plain parts, like the other models (node can test them).
// Own frame: the climbing plane is the plane through the centre (x, z); the ladder faces `yaw`, the way the
// player stands. Its rails and rungs are one ghost cluster, so nothing blocks a climber; the brackets and the
// landing are solid. Every part carries `hold`: when one of them breaks, the ladder is out of use.
import { kit } from './models.js';

const RAIL = 0.07, RUNG = 0.3, REACH = 0.75, LANDING = 0.6, BRACKET = 0.8;

/**
 * x, z: centre of the climbing plane. yaw: where the ladder faces (outwards), as the player's yaw looks at it.
 * bottom, top: heights of the lowest rung and of the landing surface. levels: heights of the brackets on the wall.
 * The wall is REACH behind the plane, the landing reaches LANDING in front of it.
 */
export function ladder({ x, z, yaw, bottom, top, levels = [], width = 0.6, hold = 'ladder', m = 'steelDark', deck = 'grating' }) {
  const H = top - bottom, mid = (bottom + top) / 2, o = [Math.sin(yaw), Math.cos(yaw)];
  const g = kit();
  for (const s of [-1, 1]) g.box(m, (s * width) / 2, 0, 0, RAIL, H, RAIL, { sharp: true }); // rails, centred on `mid`
  for (let y = bottom + RUNG; y <= top - 0.1; y += RUNG) g.box(m, 0, y - mid, 0, width, 0.04, 0.05, { sharp: true });
  const parts = [{ s: 'box', m, p: [x, mid, z], r: [0, yaw, 0], size: [width + 0.2, H, 0.3], look: { group: g.parts }, ghost: true, hold }];
  for (const y of levels) parts.push({ s: 'box', m, p: [x - (o[0] * REACH) / 2, y, z - (o[1] * REACH) / 2], r: [0, yaw, 0], size: [BRACKET, 0.08, REACH], sharp: true, hold });
  const c = (LANDING - REACH) / 2; // the deck runs from the wall to LANDING in front of the plane
  parts.push({ s: 'box', m: deck, p: [x + o[0] * c, top - 0.025, z + o[1] * c], r: [0, yaw, 0], size: [width + 0.8, 0.05, REACH + LANDING], sharp: true, hold });
  return { parts, ladder: { x, z, yaw, bottom, top, hold } };
}
