// Fusion spells: two elements cast as one, bigger than either. Every shape is made once in newFusions and reused
// (pooled, shown and hidden); each fusion has its own silhouette and a layered sound (windup, loop, impact, tail).
// Registered into magic.js's cast table, not its SPELLS list.
import * as THREE from 'three';
import { play, rumble, sweep, loop } from './sound.js';
import { moteMaterial, domeMaterial, funnelMaterial, crackTexture } from './spellshaders.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;
const css = (hex) => `#${new THREE.Color(hex).getHexString()}`;
const glowing = (color, k, extra) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });
const solid = (color, opacity, extra) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...extra });
const flat = (d) => { const v = V(d.x, 0, d.z); return v.lengthSq() > 1e-6 ? v.normalize() : V(0, 0, 1); };

/** The five elements. `emblem` is the id of its picture in arsenal.js EMBLEMS. */
export const ELEMENTS = [
  { id: 'fire', name: 'Lửa', color: 0xff7a22, emblem: 'fire', desc: 'Cháy và nổ' },
  { id: 'ice', name: 'Băng', color: 0x7fe3ff, emblem: 'ice', desc: 'Lạnh, đóng và vỡ' },
  { id: 'bolt', name: 'Sét', color: 0x67b4ff, emblem: 'bolt', desc: 'Điện giật và lan' },
  { id: 'wind', name: 'Gió', color: 0xa9d3b4, emblem: 'storm', desc: 'Cuốn, đẩy và xoáy' },
  { id: 'earth', name: 'Đất', color: 0xc98a4a, emblem: 'quake', desc: 'Rung, nứt và đè' },
];

// [a, b, name, desc, colour, every (seconds between casts)]
const PAIRS = [
  ['fire', 'wind', 'Bão lửa', 'Vòi rồng lửa cuốn mọi thứ đi', 0xff8a3a, 2.6],
  ['fire', 'ice', 'Hơi nước nổ', 'Mây hơi trắng rồi nổ tung', 0xdff4ff, 2.4],
  ['fire', 'earth', 'Dung nham phun', 'Đất nứt, dung nham vọt lên trời', 0xff5a1a, 2.8],
  ['fire', 'bolt', 'Cầu plasma', 'Quả cầu sét lửa khổng lồ, bay chậm', 0xd9a6ff, 2.6],
  ['ice', 'wind', 'Bão tuyết', 'Đóng băng mọi thứ rồi làm vỡ tan', 0xbfeaff, 2.8],
  ['ice', 'bolt', 'Rừng pha lê', 'Gai pha lê mọc lên rồi phóng điện', 0x9ff4ff, 2.6],
  ['ice', 'earth', 'Tường băng', 'Bức tường băng dựng lên rồi đổ sập', 0x6fd6ff, 2.8],
  ['bolt', 'wind', 'Bão sấm', 'Mây giông giáng sét khắp nơi', 0x9fb8ff, 2.8],
  ['bolt', 'earth', 'Từ trường nghiền', 'Hút vật vào tâm rồi nghiền nát', 0x8f7cff, 2.6],
  ['wind', 'earth', 'Bão cát', 'Tường cát cuốn qua mặt đất', 0xd9b36a, 2.8],
];
/** Every pair, once: { id: 'fu_<a>_<b>', name, desc, color, a, b, every }. */
export const FUSIONS = PAIRS.map(([a, b, name, desc, color, every]) => ({ id: `fu_${a}_${b}`, name, desc, color, a, b, every }));
export const FUSE_ID = 'fuse';
export const isFusion = (id) => typeof id === 'string' && id.startsWith('fu_');
/** The fusion of two elements, in either order. */
export const fusionOf = (a, b) => FUSIONS.find((f) => (f.a === a && f.b === b) || (f.a === b && f.b === a));

// ---------- wheel items ----------
let rainbow;
/** The item that starts a fusion on the spell wheel: a ring of all colours. */
export function fuseChoice() {
  rainbow ??= (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d'), grad = g.createConicGradient(0, 64, 64);
    const hues = ['#ff5e7e', '#ffb14a', '#f6ff6a', '#6dffb0', '#5ec8ff', '#b07cff', '#ff5e7e'];
    hues.forEach((h, i) => grad.addColorStop(i / (hues.length - 1), h));
    g.fillStyle = grad; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill();
    g.fillStyle = '#15181d'; g.beginPath(); g.arc(64, 64, 30, 0, 7); g.fill();
    return c.toDataURL();
  })();
  return { id: FUSE_ID, name: 'Hợp thể', desc: 'Ghép hai nguyên tố thành một phép lớn hơn', color: '#ff9ef0', icon: rainbow };
}
/** First wheel: the five elements. `picture(emblemId, hex)` gives the icon. */
export const elementChoices = (picture) => ELEMENTS.map((e) => ({ id: e.id, name: e.name, desc: e.desc, color: css(e.color), icon: picture(e.emblem, e.color) }));
/** Second wheel: the other four, each showing the fusion it makes. */
export const pairChoices = (first, picture) => ELEMENTS.filter((e) => e.id !== first).map((e) => {
  const f = fusionOf(first, e.id);
  return { id: e.id, name: f.name, desc: f.desc, color: css(f.color), icon: picture(e.emblem, e.color) };
});

/**
 * `on`: as for magic.js (sprite, chip, explode, glow, shake, flare, freeze, indoors, world, renderer, scorch).
 * The rest are magic.js's helpers. `big` is 1 for a quick cast, 2.5 fully charged, up to 3.55 with the extra stages.
 */
/** A dark patch with a ragged, soft edge, for scorched ground. */
function blotch() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * 7, d = Math.sqrt(Math.random()) * 84, r = 22 + Math.random() * 22;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, fade = g.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, 'rgba(255,255,255,0.85)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return new THREE.CanvasTexture(c);
}

export function newFusions({ on, add, Band, jagged, burst, blow, shockwave, pillar, sigil, headroom, floorBelow, below, replace, wait, start, now }) {
  const { sprite, chip } = on;
  const size2 = new THREE.Vector2();
  const high = () => on.renderer.getDrawingBufferSize(size2).y;

  // ---------- shapes: made once, here ----------
  const seeds = new Float32Array(1800).map(() => Math.random());
  /** Motes on their own paths (see moteMaterial). Shown and moved with `swarm`. */
  const motes = (n, mode, color, size, soft = false) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seeds.slice(0, n * 3), 3));
    return add(new THREE.Points(g, moteMaterial(mode, color, size, soft)));
  };
  const swarm = (m, at, power, reach, tall = 0) => {
    m.visible = power > 0.005;
    m.position.copy(at);
    const u = m.material.uniforms;
    u.time.value = now(); u.power.value = power; u.reach.value = reach; u.high.value = high();
    if (tall) u.tall.value = tall;
  };
  const sphere = new THREE.SphereGeometry(1, 28, 20);
  const dome = (color) => add(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 22), domeMaterial(color)));
  const bands = (n, color, most = 64) => Array.from({ length: n }, () => { const b = new Band(color, most); add(b.mesh); return b; });
  const plate = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const cracks = crackTexture();
  const ringMap = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, v] of [[0, 0], [0.5, 0], [0.78, 0.25], [0.9, 1], [0.97, 0.5], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${v})`);
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 40, 22, true);
  // sheet curled like a wall of water (here for sand)
  const wavy = (() => {
    const g = new THREE.PlaneGeometry(1, 1, 48, 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), v = p.getY(i) + 0.5, side = 1 - (2 * Math.abs(x)) ** 12;
      p.setXYZ(i, x, Math.sin(v * Math.PI * 0.62) * 1.07 * side, (v * v * 0.75 - (1 - v) * 0.5) * side);
    }
    g.computeVertexNormals();
    return g;
  })();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), size = V();
  const coneGeo = new THREE.ConeGeometry(1, 1, 5, 1).translate(0, 0.5, 0);
  // a crystal of the ice fusions: hull points for world.raise
  const crystal = (at, h, r) => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, k = rand(0.85, 1.1);
      pts.push([Math.cos(a) * r * k, -0.15 * h, Math.sin(a) * r * k], [Math.cos(a) * r * 0.6 * k, h * 0.5, Math.sin(a) * r * 0.6 * k]);
    }
    pts.push([rand(-1, 1) * r * 0.2, h, rand(-1, 1) * r * 0.2]);
    return { s: 'hull', m: 'ice', p: at.toArray(), r: [rand(-0.25, 0.25), rand(0, 6.28), rand(-0.25, 0.25)], pts };
  };

  // Lửa + Gió
  const funnels = [[0xff8a2a, 1], [0xffd08a, 0.5]].map(([tint, k]) => { const f = add(new THREE.Mesh(tube, funnelMaterial())); f.material.uniforms.color.value.set(tint); f.userData.k = k; f.renderOrder = 2; return f; });
  const whirl = motes(360, 1, 0xff9a40, 0.1), embers = motes(260, 0, 0xffb060, 0.07);
  // Lửa + Băng: a fiery core inside churning puffs (sprites), a soft haze and a fast ring
  const core = dome(0xff7a22), steamHaze = motes(200, 3, 0xf4fbff, 1.5, true);
  // Lửa + Đất: dark crust with glowing cracks, a lake of molten rock, globs that fly up, a plume of sparks and smoke
  const crust = add(new THREE.Mesh(plate, solid(0x1e0703, 0.92, { map: blotch() }))), magma = add(new THREE.Mesh(plate, glowing(0xff3a06, 1.3, { map: cracks, polygonOffset: true, polygonOffsetFactor: -8 })));
  const lake = add(new THREE.Mesh(plate, glowing(0xff4a0a, 0.8, { map: ringMap })));
  const globGeo = new THREE.IcosahedronGeometry(1, 1);
  const globs = Array.from({ length: 36 }, () => {
    // a molten core in a haze of heat
    const g = add(new THREE.Group()), outer = new THREE.Mesh(globGeo, glowing(0x8a1a02, 0.6)), inner = new THREE.Mesh(globGeo, solid(0xff5a0a, 1));
    inner.material.color.multiplyScalar(1.7); inner.scale.set(0.62, 0.8, 0.62); g.add(outer, inner);
    return { g, v: V(), bounces: 0 };
  });
  const sparks = motes(300, 1, 0xff4a10, 0.16), smoke = motes(220, 3, 0x2a1c16, 1.8, true);
  // Lửa + Sét
  const orb = add(new THREE.Mesh(sphere, glowing(0xf0dcff, 2.2))), halo = add(new THREE.Mesh(sphere, domeMaterial(0xa070ff)));
  const arcs = bands(3, 0xd8b8ff, 96), ring = bands(4, 0xc8a0ff, 96);
  // Băng + Gió
  const frost = dome(0xbfeaff), snow = motes(420, 2, 0xffffff, 0.22, true), drift = motes(200, 3, 0xdff6ff, 1.3, true);
  // Băng + Sét
  const zap = bands(2, 0xbff8ff, 180);
  // Băng + Đất: a jagged glacier of spikes in two rows, each rising at its own time, with frosty highlights
  const SPIKES = 30, frostMat = solid(0x8fdcff, 0.8), glint = glowing(0xe8fbff, 0.9);
  const spikes = Array.from({ length: SPIKES }, () => ({ m: add(new THREE.Mesh(coneGeo, frostMat)), glint: null, h: 1, delay: 0 }));
  const glacier = add(new THREE.Group()), crest = new THREE.Group();
  glacier.add(crest);
  for (const s of spikes) { crest.add(s.m); s.m.visible = true; }
  const glints = Array.from({ length: SPIKES }, () => { const m = new THREE.Mesh(coneGeo, glint); crest.add(m); return m; });
  const ringFrost = add(new THREE.Mesh(plate, glowing(0x9fe6ff, 2, { map: ringMap })));
  // Sét + Gió
  const cloudMat = solid(0x2c3442, 0.85), clouds = Array.from({ length: 7 }, () => add(new THREE.Mesh(sphere, cloudMat)));
  const rain = motes(360, 2, 0xbcd6ff, 0.06, true), strikes = bands(4, 0xcfe0ff, 96);
  // Sét + Đất
  const rings = Array.from({ length: 3 }, () => add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 56), glowing(0x7a5cff, 1.3))));
  const pull = dome(0x9a84ff), shell = add(new THREE.Mesh(sphere, domeMaterial(0x8f7cff))), field = bands(4, 0xb0a0ff, 96);
  // Gió + Đất
  const sheet = add(new THREE.Mesh(wavy, solid(0x9c6b35, 0.12)));
  const puffs = [0xc9a064, 0xb88a4c, 0xe0c08a];
  const dust = motes(260, 1, 0xc49a5c, 0.5, true), dustLow = motes(200, 3, 0xc49a5c, 1.4, true);
  const swirlA = motes(160, 1, 0xd9b070, 0.6, true), swirlB = motes(160, 1, 0xd9b070, 0.6, true);

  // ---------- the spells: they only show, move and hide the shapes above ----------
  return {
    // ---- Lửa + Gió: a tornado of fire that wanders and carries off what it reaches ----
    fu_fire_wind({ to, normal, dir, big }) {
      replace('fu_fire_wind');
      const base = below(to, normal), room = headroom(base), tall = Math.min(15 * big ** 0.5, room * 0.9), R = 2.8 * big ** 0.55, LIFE = 7 + 1.5 * (big - 1);
      const at = base.clone(), way = flat(dir), go = V();
      sigil(base, UP, R * 2.2, 'storm', 1.2);
      sweep(180, 900, 0.9, 0.35, 'sine');
      play('swing', { vol: 0.5, rate: 0.6 });
      const v = V(), centre = V();
      let t = 0, bite = 0, fire = 0, roar = 0;
      start({ id: 'fu_fire_wind', step(dt) {
        const world = on.world(), k = smooth(t, 0.2, 1.1) * (1 - smooth(t, LIFE - 1.2, LIFE));
        t += dt;
        go.copy(way).applyAxisAngle(UP, Math.sin(t * 0.6) * 0.8);
        at.addScaledVector(go, dt * (1.1 + 0.4 * k));
        for (const f of funnels) {
          f.visible = true; f.position.copy(at);
          const u = f.material.uniforms;
          u.time.value = now() * (f.userData.k < 1 ? 1.4 : 1); u.power.value = k; u.wide.value = R * f.userData.k * (0.5 + 0.5 * k); u.tall.value = tall * (0.4 + 0.6 * k);
        }
        swarm(whirl, at, 0.9 * k, R * 1.3, tall * 0.9);
        swarm(embers, at, k, R * 0.7, tall * 0.5);
        loop('wind', 0.9 * k, 0.9 + 0.2 * Math.sin(t * 2));
        if ((roar -= dt) <= 0 && k > 0.5) { roar = 0.55; sweep(420, 140, 0.5, 0.2 * k); }
        on.shake(0.22 * k);
        centre.copy(at).addScaledVector(UP, tall * 0.35);
        for (const p of world.loose(centre, Math.max(R * 1.6, tall * 0.6))) {
          const x = p.pos.x - at.x, z = p.pos.z - at.z, h = THREE.MathUtils.clamp((p.pos.y - at.y) / tall, 0, 1), r = Math.max(0.3, Math.hypot(x, z));
          if (r > R * 1.8 || h >= 1) continue;
          const spin = 12 * Math.min(1, r / 1.2) * k, inward = THREE.MathUtils.clamp((R * (0.4 + 0.8 * h) - r) * 2.5, -6, 6);
          v.set((-z / r) * spin + (x / r) * inward, (h < 0.85 ? 7 : 1.5) * k, (x / r) * spin + (z / r) * inward);
          world.drag(p, v, 1 - Math.exp(-dt * 5 * k));
          if (Math.random() < dt * 2) chip(p.pos, 0xff8a3a, 0.03, 3, 0.6, 5, 2);
        }
        if (Math.random() < dt * 18) sprite(at.clone().add(V(rand(-R, R), 0.3, rand(-R, R))), { color: 0xffa040, size: 0.5 * big ** 0.4, grow: 0.8, life: 1.2, speed: 2.5, rise: 2, glow: 2.4, opacity: 0.8 });
        if ((fire -= dt) <= 0) { fire = 0.5; on.ignite(at.clone().add(V(rand(-R, R), 0, rand(-R, R))), 4 * big ** 0.5); }
        if ((bite -= dt) <= 0) {
          bite = 0.14;
          const low = at.clone().addScaledVector(UP, rand(0.8, tall * 0.5));
          world.tear(low, R * 0.7, 3, 1100, (p) => { const o = p.pos.clone().sub(at).setY(0).normalize(); return V(-o.z * 8, 5, o.x * 8); });
        }
        if (t < LIFE) return true;
        blow(at.clone().addScaledVector(UP, 1), big, 0xff8a3a);
        burst(at.clone().addScaledVector(UP, 1), R * 2.2 * big ** 0.4, 0xff9a40, 0.5, 2);
        on.explode(at, 0.5 * big ** 1.5);
        sweep(160, 40, 2.4, 0.5, 'sine', 0.05);
        play('boom', { vol: 1.1, rate: 0.6, wet: 1 });
        rumble(0.9);
        return false;
      }, end() { for (const f of funnels) f.visible = false; whirl.visible = embers.visible = false; } });
    },

    // ---- Lửa + Băng: churning puffs boil up around a fiery core, then blow out in a steam burst (no shell, no glare) ----
    fu_fire_ice({ to, normal, big }) {
      replace('fu_fire_ice');
      const at = below(to, normal), room = headroom(at), R = Math.max(1.2, Math.min(2.6 * big ** 0.6, room * 0.4)), WINDUP = 1.3, LIFE = 3.6 + 0.6 * (big - 1);
      sigil(at, UP, R * 1.6, 'ice', WINDUP);
      sweep(4200, 1100, WINDUP, 0.32, 'noise');
      let t = 0, bite = 0, boomed = false, ring = 0;
      start({ id: 'fu_fire_ice', step(dt) {
        t += dt;
        const grow = smooth(t, 0, WINDUP), gone = smooth(t, WINDUP + 0.4, LIFE), k = t < WINDUP ? grow : 1 - gone;
        core.visible = t < LIFE;
        core.position.copy(at).addScaledVector(UP, R * 0.25);
        core.scale.setScalar(Math.max(0.01, R * 0.4 * grow * (1 - gone)));
        core.material.uniforms.time.value = now(); core.material.uniforms.power.value = 1.6 * grow * (1 - gone);
        swarm(steamHaze, at.clone().addScaledVector(UP, 0.4), 0.18 * k, R * 0.9);
        if (t < WINDUP) {
          loop('wind', 0.6 * grow, 1.8);
          // churning: puffs keep appearing in a ring and climb, so the cloud boils rather than swells
          for (let i = 0; i < 2; i++) if (Math.random() < dt * 30) {
            const a = rand(0, 6.28), r = R * rand(0.2, 0.8);
            sprite(at.clone().add(V(Math.cos(a) * r, rand(0.2, 0.6) * R * 0.5, Math.sin(a) * r)), { color: Math.random() < 0.6 ? 0xf4fbff : 0xc8d2d8, size: R * rand(0.25, 0.45), grow: 1.4, life: rand(1.2, 2), speed: 1, rise: rand(1.5, 3), opacity: 0.32 * grow, keep: false });
          }
          if ((bite -= dt) <= 0) { bite = 0.09; sprite(at.clone().add(V(rand(-R, R) * 0.4, 0.3, rand(-R, R) * 0.4)), { color: 0xff8a2a, size: R * 0.3, grow: 0.6, life: 0.25, glow: 2.4, opacity: 0.8 }); }
          on.glow(at.clone().addScaledVector(UP, 0.8), 30 * grow, 0xff9a55);
        }
        if (!boomed && t >= WINDUP) {
          boomed = true;
          on.explode(at, 0.35 * big ** 1.6);
          on.shake(0.8);
          shockwave(at, R * 2.4 * big ** 0.3, 0xf4fbff, 0.3); // a fast ring on the ground
          wait(0.12, () => shockwave(at, R * 1.6 * big ** 0.3, 0xffe0b0, 0.45));
          pillar(at, 8 * big ** 0.5, R * 0.4, 0xeaf8ff, 1.2);
          for (let i = 0; i < Math.round(22 * big); i++) { // the steam bursts out in puffs
            const a = rand(0, 6.28), r = R * rand(0.2, 0.9);
            sprite(at.clone().add(V(Math.cos(a) * r, rand(0.3, 1) * R * 0.3, Math.sin(a) * r)), { color: 0xf4fbff, size: R * rand(0.25, 0.45), grow: 2, life: rand(2, 3.5), speed: 4 * big ** 0.3, rise: rand(1, 2.5), opacity: 0.3, keep: true });
          }
          for (let i = 0; i < 10; i++) sprite(at.clone().addScaledVector(UP, 0.4), { color: 0xffa040, size: R * 0.45, grow: 1.5, life: 0.35, speed: 6, glow: 2.6, opacity: 0.9 });
          play('boom', { vol: 1.2, rate: 0.9, wet: 1 });
          sweep(2600, 300, 0.5, 0.7);
          rumble(0.8);
        }
        if (t >= WINDUP && (ring -= dt) <= 0 && t < LIFE - 1) { ring = 0.5; sprite(at.clone().add(V(rand(-R, R) * 0.6, 0.3, rand(-R, R) * 0.6)), { color: 0xf4fbff, size: R * 0.6, grow: 1.6, life: 2.4, speed: 1, rise: 1, opacity: 0.25 * (1 - gone), keep: true }); }
        if (t >= WINDUP) loop('wind', 0.5 * (1 - gone), 1.2);
        if (t < LIFE) return true;
        sweep(900, 180, 2.5, 0.25, 'noise', 0.1);
        return false;
      }, end() { core.visible = false; steamHaze.visible = false; } });
    },

    // ---- Lửa + Đất: dark crust cracks and glows, molten globs fly up and roll down, a plume of sparks and smoke rises ----
    fu_fire_earth({ to, normal, big }) {
      replace('fu_fire_earth');
      const at = below(to, normal), room = headroom(at), R = Math.min(4.5 * big ** 0.7, Math.max(2.5, room * 0.8)), H = Math.min(12 * big ** 0.55, room * 0.9), LIFE = 4 + (big - 1);
      sigil(at, UP, R * 1.4, 'quake', 1.2);
      play('brick', { vol: 1.1, rate: 0.4, wet: 1 });
      sweep(55, 130, 1.1, 0.5, 'sine');
      let t = 0, spawn = 0, thud = 0, bite = 0;
      start({ id: 'fu_fire_earth', step(dt) {
        const world = on.world();
        t += dt;
        const up = smooth(t, 0, 0.5), out = smooth(t, 0, 0.9), k = 1 - smooth(t, LIFE, LIFE + 3), live = t < LIFE ? up : 0;
        crust.visible = magma.visible = lake.visible = t < LIFE + 3;
        crust.position.copy(at); magma.position.copy(at).y += 0.03; lake.position.copy(at).y += 0.05;
        crust.scale.setScalar(Math.max(0.01, R * out)); magma.scale.copy(crust.scale); lake.scale.setScalar(Math.max(0.01, R * 0.55 * out * (1 + 0.04 * Math.sin(now() * 9))));
        crust.material.opacity = 0.92 * k; magma.material.color.set(0xff3a06).multiplyScalar((0.9 + 0.35 * Math.sin(now() * 13)) * k);
        lake.material.color.set(0xff4a0a).multiplyScalar(0.8 * k);
        swarm(sparks, at.clone().addScaledVector(UP, 0.5), 0.9 * live, R * 0.6, H * up);
        swarm(smoke, at.clone().addScaledVector(UP, 0.5), 0.7 * live, R * 0.8, H * 1.4 * up);
        if (t < LIFE) {
          loop('pull', 0.7 * up, 0.8);
          loop('wind', 0.4, 0.6);
          on.shake(0.6);
          on.glow(at.clone().addScaledVector(UP, 1), 40 * up, 0xff5a1a);
          if ((spawn -= dt) <= 0) {
            spawn = 0.05;
            for (let i = 0; i < 4; i++) { // the fountain at the heart of it: molten rock thrown straight up
              sprite(at.clone().add(V(rand(-0.3, 0.3) * R * 0.4, rand(0.2, H * 0.3), rand(-0.3, 0.3) * R * 0.4)), { color: i ? 0xd8280a : 0xff8a10, size: R * rand(0.14, 0.3), grow: 1.7, life: rand(0.35, 0.65), speed: 1.2, rise: H * rand(0.6, 1.2), glow: i ? 0 : 1.4, opacity: i ? 0.85 : 0.7 });
            }
            for (let i = 0; i < Math.ceil(big); i++) {
              const g = globs.find((x) => !x.g.visible);
              if (!g) break;
              g.g.visible = true; g.bounces = 0; g.g.position.copy(at).addScaledVector(UP, 0.8);
              g.v.set(rand(-4, 4), rand(9, 13) * big ** 0.3, rand(-4, 4));
              g.g.scale.setScalar(rand(0.2, 0.55) * big ** 0.25);
            }
          }
          if ((thud -= dt) <= 0) { thud = rand(0.3, 0.5); rumble(0.6); play('boom', { vol: 0.6, rate: rand(0.45, 0.6), wet: 1 }); }
          if ((bite -= dt) <= 0) { bite = 0.12; world.tear(at, R * 0.9, 4, 900, (p) => { const o = p.pos.clone().sub(at).setY(0).normalize(); return V(o.x * 5, rand(2, 5), o.z * 5); }); }
        }
        for (const g of globs) {
          if (!g.g.visible) continue;
          g.v.y -= 16 * dt;
          g.g.position.addScaledVector(g.v, dt);
          g.g.rotation.x += dt * 5;
          if (g.g.position.y <= at.y + 0.25 && g.v.y < 0) {
            g.bounces++;
            g.g.position.y = at.y + 0.25;
            sprite(g.g.position, { color: 0xff6a20, size: 0.7, grow: 2, life: 0.5, speed: 1, rise: 0.5, glow: 2, opacity: 0.7 });
            g.v.y *= -0.35; g.v.x *= 0.6; g.v.z *= 0.6;
            if (g.bounces > 2 || Math.random() < 0.3) g.g.visible = false;
          }
        }
        if (t < LIFE) return true;
        blow(at.clone().addScaledVector(UP, 0.5), big, 0xff5a1a);
        on.explode(at, 0.4 * big ** 1.6);
        shockwave(at, R * 1.5, 0xff6a20, 0.7);
        play('boom', { vol: 1, rate: 0.5, wet: 1 });
        sweep(90, 30, 3, 0.4, 'sine', 0.3);
        rumble(0.8);
        return t < LIFE + 3;
      }, end() { crust.visible = magma.visible = lake.visible = false; sparks.visible = smoke.visible = false; for (const g of globs) g.g.visible = false; } });
    },

    // ---- Lửa + Sét: a plasma orb flies slowly, crackling, and bursts with arcs ----
    fu_fire_bolt({ hand, to, normal, big }) {
      replace('fu_fire_bolt');
      const world = on.world(), goal = below(to, normal), R = 0.4 * big ** 0.8, speed = 22 / big ** 0.25;
      const at = hand.clone(), dir = goal.clone().sub(hand).normalize();
      sweep(260, 1100, 0.8, 0.3, 'sine');
      play('swing', { vol: 0.6, rate: 0.5 });
      let t = 0, trail = 0, flick = 0, landed = null, after = 0;
      start({ id: 'fu_fire_bolt', step(dt) {
        if (on.world() !== world) return false;
        if (!landed) {
          t += dt;
          const step = speed * dt, hit = world.raycast(at.clone(), dir.clone());
          if (hit && hit.distance <= step + R * 0.5) landed = hit.point.clone();
          else at.addScaledVector(dir, step);
          if (!landed && t > 6) landed = at.clone();
          if (landed) {
            on.explode(landed, 0.45 * big ** 2);
            blow(landed.clone(), big, 0xc8a0ff);
            burst(landed.clone(), R * 5 * big ** 0.3, 0xd8b8ff, 0.5, 2);
            shockwave(floorBelow(landed), 6 * big ** 0.5, 0xc8a0ff);
            play('boom', { vol: 1.3, rate: 1, wet: 1 });
            play('rifle', { vol: 0.8, rate: 0.5 });
            sweep(6000, 200, 0.5, 0.6);
            rumble(1);
            sweep(420, 60, 2.0, 0.35, 'sine', 0.15);
          }
        }
        const centre = landed ?? at;
        orb.visible = halo.visible = !landed || after < 0.6;
        orb.position.copy(centre); orb.scale.setScalar(R * (1 + 0.08 * Math.sin(now() * 40)));
        halo.position.copy(centre); halo.scale.setScalar(R * 2.4);
        halo.material.uniforms.time.value = now(); halo.material.uniforms.power.value = 0.7;
        on.glow(centre, landed ? 160 * Math.max(0, 1 - after) : 70 * big, 0xc8a0ff);
        if (!landed) loop('laser', 0.45, 1.3);
        if ((flick -= dt) <= 0) {
          flick = landed ? 0.04 : 0.05;
          if (!landed) {
            arcs.forEach((b) => {
              const q = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(R * rand(1.5, 2.6)).add(centre);
              b.draw([{ points: jagged(centre, q, 2, 0.2), width: 0.05 * big ** 0.5, thin: 0.5 }]);
            });
          } else {
            const reach = 3.5 * big ** 0.5 + after * 4;
            ring.forEach((b) => {
              const a = rand(0, 6.28), q = V(Math.cos(a) * reach, rand(-0.5, 1.5), Math.sin(a) * reach).add(centre);
              b.draw([{ points: jagged(centre, q, 3, 0.15), width: 0.12 * big ** 0.5, thin: 0.4 }]);
              b.mesh.material.uniforms.power.value = Math.max(0, 1 - after * 1.6);
            });
          }
        }
        if (!landed && (trail -= dt) <= 0) { trail = 0.03; sprite(at.clone(), { color: 0xb890ff, size: R * 2.2, grow: 0.6, life: 0.3, glow: 2.4, opacity: 0.8 }); }
        if (landed) { after += dt; return after < 0.8; }
        return t < 6;
      }, end() {
        orb.visible = halo.visible = false;
        for (const b of [...arcs, ...ring]) b.mesh.visible = false;
      } });
    },

    // ---- Băng + Gió: snow and frost over an area; loose things freeze, then the frost breaks them apart ----
    fu_ice_wind({ to, normal, dir, big }) {
      replace('fu_ice_wind');
      const world = on.world(), at = below(to, normal), room = headroom(at), R = 5.5 * big ** 0.6, HIGH = Math.min(14 * big ** 0.5, room * 0.9);
      const way = flat(dir), SHATTER = 3.2 + 0.5 * (big - 1), LIFE = SHATTER + 1.2;
      const held = new Set();
      sigil(at, UP, R * 1.8, 'ice', 1.2);
      sweep(4000, 900, 1.0, 0.25, 'noise');
      play('glass', { vol: 0.4, rate: 0.5 });
      let t = 0, cracks2 = 0, chilled = 0, shattered = false;
      start({ id: 'fu_ice_wind', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const k = smooth(t, 0, 0.8) * (1 - smooth(t, LIFE - 0.4, LIFE));
        frost.visible = true; frost.position.copy(at).addScaledVector(UP, HIGH * 0.2);
        frost.scale.setScalar(Math.max(0.01, R * (0.6 + 0.4 * k)));
        frost.material.uniforms.time.value = now(); frost.material.uniforms.power.value = 0.45 * k;
        swarm(snow, at.clone().addScaledVector(UP, HIGH * 0.5), 0.9 * k, R * 1.1, HIGH);
        swarm(drift, at, 0.8 * k, R * 1.2);
        loop('wind', 0.9 * k, 1.1 + 0.2 * Math.sin(t * 2));
        on.shake(0.15 * k);
        if ((chilled -= dt) <= 0) { chilled = 0.25; world.chill(at, R * 0.9 * k); } // frost creeps over what stands here
        if (t < SHATTER) {
          for (const p of world.loose(at, R)) {
            if (!held.has(p)) { held.add(p); p.body.setGravityScale(0, true); }
            const lv = p.body.linvel(), calm = Math.exp(-dt * 3);
            p.body.setLinvel({ x: lv.x * calm + way.x * 6 * dt, y: lv.y * calm, z: lv.z * calm + way.z * 6 * dt }, true);
          }
        } else if (!shattered && (cracks2 -= dt) <= 0) { cracks2 = 0.12; play('glass', { vol: 0.35, rate: rand(0.8, 1.4), gap: 0.08 }); }
        if (t >= SHATTER && !shattered) {
          shattered = true;
          world.tear(at, R * 0.9, 8, 2500, (p) => p.pos.clone().sub(at).setY(0).normalize().multiplyScalar(rand(4, 9)).setY(rand(3, 6)));
          for (const p of held) if (!p.gone) for (let i = 0; i < 3; i++) chip(p.pos, i % 2 ? 0xe6f8ff : 0xffffff, 0.04, rand(4, 8), rand(0.5, 1.2), 6, 10);
          blow(at.clone().addScaledVector(UP, 0.8), big, 0xbfeaff);
          shockwave(floorBelow(at), R * 1.6, 0xdff6ff, 0.5);
          play('glass', { vol: 1.4, rate: 0.5, wet: 1 });
          play('boom', { vol: 1, rate: 1.4, wet: 1 });
          sweep(4000, 300, 0.6, 0.6);
          for (const p of held) if (!p.gone && p.body) p.body.setGravityScale(1, true);
          held.clear();
        }
        return t < LIFE;
      }, end() {
        frost.visible = snow.visible = drift.visible = false;
        if (on.world() === world) for (const p of held) if (!p.gone && p.body) { p.body.setGravityScale(1, true); p.born = world.time; p.limit = 40; }
        held.clear();
      } });
    },

    // ---- Băng + Sét: crystals grow in a ring, then the charge jumps from one to the next and they shatter ----
    fu_ice_bolt({ to, normal, big }) {
      replace('fu_ice_bolt');
      const world = on.world(), end = below(to, normal), room = headroom(end), R = Math.min(3.6 * big ** 0.5, 9), H = Math.min(3.2 * big ** 0.4, room * 0.7);
      const N = Math.round(6 + 3 * big), parts = [], delays = [], tips = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + rand(-0.15, 0.15), r = (i % 4 === 0 ? 0.3 : R) * rand(0.85, 1.1), h = H * rand(0.7, 1.25) * (i % 4 === 0 ? 1.5 : 1);
        const base = floorBelow(end.clone().add(V(Math.cos(a) * r, 0.5, Math.sin(a) * r)));
        parts.push(crystal(base, h, Math.max(0.12, h * 0.12)));
        tips.push(base.clone().addScaledVector(UP, h));
        delays.push(i * 0.05);
      }
      const made = world.raise(parts), batch = made[0].batch;
      for (const p of made) batch.setMatrixAt(p.id, hidden);
      sigil(end, UP, R * 1.8, 'ice', 1.6);
      sweep(900, 3000, 0.9, 0.25, 'sine');
      loop('charge', 0.6, 1.2);
      const DISCHARGE = 1.2 + 0.05 * N, hub = end.clone().addScaledVector(UP, H * 0.5);
      let t = 0, flick = 0, done = false;
      start({ id: 'fu_ice_bolt', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        for (let i = 0; i < made.length; i++) {
          const p = made[i], k = Math.min(1, (t - delays[i]) / 0.25), fade = 1 - smooth(t, DISCHARGE, DISCHARGE + 0.5);
          if (p.gone || !p.standing || k <= 0) continue;
          batch.setMatrixAt(p.id, m4.compose(p.pos, p.quat, size.set(0.6 + 0.4 * k, k * (1.18 - 0.18 * k), 0.6 + 0.4 * k).multiplyScalar(Math.max(0.01, fade))));
        }
        if (t < DISCHARGE) {
          loop('charge', 0.6 + 0.3 * (t / DISCHARGE), 1.2 + t * 0.2);
          if ((flick -= dt) <= 0) { // the charge runs from each crystal to the next, and from the hub to one at random
            flick = 0.05;
            const lines = [];
            for (let i = 0; i < N; i++) {
              const j = (i + 1) % N;
              if (t > delays[i] + 0.25 && t > delays[j] + 0.25) lines.push({ points: jagged(tips[i], tips[j], 2, 0.1), width: 0.04 * big ** 0.5, thin: 0.6 });
            }
            zap[0].draw(lines.length ? lines : [{ points: jagged(hub, tips[0], 2, 0.2), width: 0.04, thin: 0.5 }]);
            zap[1].draw([{ points: jagged(hub, tips[(Math.random() * N) | 0], 2, 0.2), width: 0.02, thin: 0.5 }]);
          }
        } else if (!done) {
          done = true;
          on.flare(0.6);
          on.explode(end, 0.2 * big ** 1.5);
          blow(hub, big, 0x9ff4ff);
          shockwave(floorBelow(end), R * 2, 0xbff8ff, 0.5);
          for (const p of made) if (!p.gone) for (let i = 0; i < 3; i++) chip(p.pos, 0xbff6ff, 0.05, rand(4, 9), rand(0.5, 0.9), 6, 10);
          world.tear(hub, R * 1.1, 10, 2200, () => V(rand(-3, 3), rand(3, 7), rand(-3, 3)));
          play('glass', { vol: 1, rate: 0.6, wet: 1 });
          play('boom', { vol: 1, rate: 1.6, wet: 1 });
          sweep(5200, 240, 0.5, 0.6);
          rumble(0.8);
          sweep(1200, 200, 2, 0.25, 'sine', 0.3);
        }
        if (t > DISCHARGE) {
          const fade = 1 - smooth(t, DISCHARGE, DISCHARGE + 0.5);
          zap.forEach((b) => { b.mesh.material.uniforms.power.value = fade * rand(0.6, 1); });
          if ((flick -= dt) <= 0) { flick = 0.05; zap[0].draw([{ points: jagged(hub, tips[(Math.random() * N) | 0], 2, 0.2), width: 0.05, thin: 0.5 }]); }
        }
        return t < DISCHARGE + 0.7;
      }, end() {
        for (const b of zap) b.mesh.visible = false;
        if (on.world() === world) world.vanish(made);
      } });
    },

    // ---- Băng + Đất: a jagged glacier of many spikes rises out of the ground, creaks, and topples forward ----
    fu_ice_earth({ to, normal, dir, big }) {
      replace('fu_ice_earth');
      const world = on.world(), at = below(to, normal), room = headroom(at), W = 7 * big ** 0.5, H = Math.min(6 * big ** 0.5, room * 0.8);
      const way = flat(dir), yaw = Math.atan2(way.x, way.z);
      glacier.visible = true; glacier.position.copy(at); glacier.rotation.y = yaw;
      crest.rotation.set(0, 0, 0);
      const cols = SPIKES / 2;
      spikes.forEach((s, i) => { // two staggered rows, the middle tallest; each spike its own height, lean and time
        const row = i % 2, col = Math.floor(i / 2), x = -W / 2 + (col + 0.5) * (W / cols) + rand(-0.3, 0.3), mid = 1 - Math.abs(col / (cols - 1) - 0.5) * 1.1;
        s.h = H * rand(0.55, 1) * mid; s.delay = col * 0.05 + rand(0, 0.2); s.x = x; s.z = row ? 0.45 : -0.3;
        const rw = (W / cols) * rand(0.45, 0.7);
        s.m.position.set(x, 0, s.z); s.m.scale.set(rw, 0.01, rw); s.m.rotation.set(rand(-0.22, 0.22), rand(0, 6.28), rand(-0.22, 0.22));
        s.m.visible = true;
        const g = glints[i];
        g.position.set(x + rand(-0.1, 0.1), 0, s.z); g.scale.set(rw * 0.35, 0.01, rw * 0.35); g.rotation.set(s.m.rotation.x, s.m.rotation.y, s.m.rotation.z); g.visible = true;
      });
      ringFrost.visible = true; ringFrost.position.copy(at).y += 0.03;
      sigil(at, UP, W * 0.9, 'ice', 1.6);
      sweep(70, 150, 1.2, 0.5, 'sine');
      play('brick', { vol: 0.8, rate: 0.6 });
      const RISE = 1.2, CRASH = RISE + 1.0, LIFE = CRASH + 2.6;
      for (let i = 0; i < 5; i++) wait(RISE * 0.3 + i * 0.22, () => play('glass', { vol: 0.5, rate: rand(0.5, 0.9), gap: 0.05 }));
      let t = 0, struck = false, creak = 0;
      start({ id: 'fu_ice_earth', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const fall = smooth((t - CRASH) / 0.45, 0, 1), k = 1 - smooth(t, LIFE - 1, LIFE), theta = fall * fall * (Math.PI / 2);
        glacier.visible = t < LIFE;
        crest.rotation.x = theta + (t < RISE ? Math.sin(t * 40) * 0.004 * (1 - smooth(t, 0, RISE)) : 0);
        spikes.forEach((s, i) => {
          const rise = smooth(t - s.delay, 0, RISE), h = Math.max(0.01, s.h * rise);
          s.m.scale.y = h; glints[i].scale.y = h * 1.05;
        });
        frostMat.opacity = 0.8 * k; glint.color.set(0xe8fbff).multiplyScalar(0.9 * k);
        ringFrost.scale.setScalar(Math.max(0.01, W * 1.2 * smooth(t, 0, RISE)));
        ringFrost.material.color.set(0x9fe6ff).multiplyScalar(2 * k);
        if (t < CRASH) {
          loop('pull', 0.5 * smooth(t, 0, RISE), 0.9);
          on.glow(at.clone().addScaledVector(UP, 1), 60 * smooth(t, 0, RISE), 0x9fe6ff);
          if ((creak -= dt) <= 0 && t > RISE) { creak = 0.4; play('glass', { vol: 0.5, rate: rand(0.4, 0.7), gap: 0.05 }); }
        }
        if (!struck && fall >= 1) {
          struck = true;
          const impact = at.clone().addScaledVector(way, H * 0.85);
          world.tear(impact, 2.8, 8, 3000, (p) => { const o = p.pos.clone().sub(impact).normalize(); return V(way.x * 6 + o.x * 3, rand(2, 5), way.z * 6 + o.z * 3); });
          for (const p of world.loose(impact, H * 0.8)) world.drag(p, V(way.x * 14, 4, way.z * 14), 0.8);
          world.explode(impact, 0.15 * big ** 2);
          shockwave(floorBelow(impact), 4 * big ** 0.5, 0xdff6ff, 0.6);
          pillar(impact, 3 + 2 * big ** 0.5, 1.6, 0xdff6ff, 0.5); // a spray of ice up from the crash, no dome
          for (let i = 0; i < Math.round(10 * big); i++) sprite(impact.clone().add(V(rand(-2, 2) * big ** 0.4, rand(0.3, 1.2), rand(-2, 2) * big ** 0.4)), { color: 0xcfeeff, size: rand(0.8, 1.4), grow: 2.5, life: rand(1, 1.8), speed: 3, rise: 1, opacity: 0.35, keep: true });
          for (let i = 0; i < 20; i++) chip(impact.clone().addScaledVector(UP, rand(0.2, 1.2)), 0xbff6ff, 0.06, rand(4, 9), rand(0.6, 1.2), 6, 10);
          play('brick', { vol: 1.3, rate: 0.35, wet: 1 });
          play('glass', { vol: 1.2, rate: 0.45, wet: 1 });
          rumble(1);
          sweep(140, 30, 1.4, 0.9, 'sine');
          on.shake(1);
          for (let i = 0; i < 6; i++) wait(0.2 + i * 0.18, () => play('glass', { vol: 0.5, rate: rand(0.7, 1.3), gap: 0.04 }));
          sweep(90, 30, 2.6, 0.3, 'sine', 0.2);
        }
        return t < LIFE;
      }, end() { glacier.visible = false; ringFrost.visible = false; for (let i = 0; i < SPIKES; i++) glints[i].visible = false; } });
    },

    // ---- Sét + Gió: a storm cloud overhead, rain under it, strikes that wander and a wind that throws things ----
    fu_bolt_wind({ to, normal, big }) {
      replace('fu_bolt_wind');
      const world = on.world(), at = below(to, normal), room = headroom(at), sky = Math.max(3.5, Math.min(4 + 1.5 * big, room - 0.8)), cloudY = at.y + sky, RS = 5.5 * big ** 0.6, LIFE = 6 + 1.2 * (big - 1);
      const shape = clouds.map((m, i) => {
        const a = (i / 7) * Math.PI * 2;
        m.position.set(at.x + Math.cos(a) * 3 * big ** 0.5 * (i ? 1 : 0), cloudY + (i % 2) * 0.5, at.z + Math.sin(a) * 3 * big ** 0.5 * (i ? 1 : 0));
        m.userData.s = V(rand(3, 4.5), 1.1, rand(3, 4.5)).multiplyScalar(big ** 0.5);
        return m;
      });
      const rainR = (cloudY - at.y) / 1.6, rainAt = at.clone().addScaledVector(UP, (cloudY - at.y) / 2); // rain falls from the cloud to the ground
      sweep(40, 90, 1.4, 0.45, 'sine');
      let t = 0, next = 0.9, bi = 0, bite = 0;
      const strike = (from, to2, power) => {
        const band = strikes[bi++ % strikes.length], token = (band.token = {}), main = jagged(from, to2, 5, 0.09);
        on.glow(to2.clone().addScaledVector(UP, 1), 130 * power, 0xcfe0ff);
        on.flare(0.3 * power);
        play('boom', { vol: 0.7 * power, rate: rand(1.1, 1.4), wet: 1 });
        if (Math.random() < 0.5) play('rifle', { vol: 0.5, rate: 0.6 });
        world.explode(to2.clone(), 0.05 * big ** 2 * power);
        for (let i = 0; i < 8; i++) chip(to2, i % 3 ? 0xbfe0ff : 0xffe2a0, 0.012, rand(3, 9), rand(0.2, 0.6), 7);
        if (Math.random() < 0.4) on.scorch(to2, UP, 1.1);
        let life = 0.22;
        start({ step(dt) {
          if (band.token !== token) return false;
          life -= dt;
          band.draw([{ points: main, width: 0.2 * power ** 0.5 * big ** 0.4, thin: 0.6 }]);
          band.mesh.material.uniforms.power.value = Math.max(0, life / 0.22) * rand(0.6, 1);
          return life > 0;
        }, end() { if (band.token === token) band.mesh.visible = false; } });
      };
      start({ id: 'fu_bolt_wind', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const grow = smooth(t, 0, 1.2), k = grow * (1 - smooth(t, LIFE - 1.2, LIFE));
        for (const m of shape) { m.visible = true; m.scale.copy(m.userData.s).multiplyScalar(grow); }
        cloudMat.opacity = 0.85 * k;
        swarm(rain, rainAt, 0.8 * k, rainR);
        loop('wind', 0.7 * k, 1.1);
        on.shake(0.12 * k);
        if (t > 0.9 && (next -= dt) <= 0) {
          next = rand(0.12, 0.3) / (1 + 0.3 * (big - 1));
          const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * RS, spot = at.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
          strike(V(spot.x + rand(-2, 2), cloudY - 1, spot.z + rand(-2, 2)), floorBelow(spot, 1), 1);
        }
        const centre = at.clone().addScaledVector(UP, 3);
        for (const p of world.loose(centre, RS * 1.2)) {
          const x = p.pos.x - at.x, z = p.pos.z - at.z, r = Math.max(0.3, Math.hypot(x, z));
          world.drag(p, V((-z / r) * 9 * k, 4 * k, (x / r) * 9 * k), 1 - Math.exp(-dt * 4 * k));
        }
        if ((bite -= dt) <= 0 && t > 1) { bite = 0.2; world.tear(at.clone().addScaledVector(UP, 1.5), RS * 0.6, 3, 1000, () => V(rand(-4, 4), rand(2, 5), rand(-4, 4))); }
        if (t < LIFE) return true;
        blow(at.clone().addScaledVector(UP, 1), big, 0xcfe0ff);
        strike(V(at.x, cloudY - 1, at.z), floorBelow(at, 1), 1.6 * big ** 0.3);
        on.explode(at, 0.35 * big ** 1.5);
        sweep(90, 30, 3, 0.45, 'sine', 0.2);
        wait(0.4, () => rumble(0.7));
        return false;
      }, end() { for (const m of shape) m.visible = false; rain.visible = false; } });
    },

    // ---- Sét + Đất: rings pull everything loose into one point, crush it, then the field lets go ----
    fu_bolt_earth({ to, normal, big }) {
      replace('fu_bolt_earth');
      const world = on.world(), base = below(to, normal), room = headroom(base), C = base.clone().addScaledVector(UP, Math.min(2, room * 0.5)), R = Math.min(4.2 * big ** 0.6, Math.max(1.5, room * 0.9)), LIFE = 5 + 1.5 * (big - 1);
      sigil(base, UP, R * 1.4, 'bolt', 1.4);
      sweep(260, 2400, 1.3, 0.3, 'sine');
      let t = 0, bite = 0, arc = 0, crushed = 0, pulled = false;
      const v = V(), to2 = V(), side = V();
      start({ id: 'fu_bolt_earth', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const k = smooth(t, 0, 0.8) * (1 - smooth(t, LIFE - 0.5, LIFE));
        rings.forEach((m, i) => {
          const f = (t * 0.6 + i / 3) % 1;
          m.visible = k > 0.01;
          m.position.copy(C);
          m.scale.setScalar(Math.max(0.01, R * (1 - 0.65 * f) * k));
          m.rotation.x += dt * (0.5 + i * 0.3); m.rotation.y += dt * (0.7 + i * 0.2);
        });
        pull.visible = true; pull.position.copy(C); pull.scale.setScalar(Math.max(0.01, 0.6 * k)); pull.material.uniforms.time.value = now(); pull.material.uniforms.power.value = 1.5 * k;
        shell.visible = k > 0.01; shell.position.copy(C); shell.scale.setScalar(Math.max(0.01, R * 0.35 * k)); shell.material.uniforms.time.value = now(); shell.material.uniforms.power.value = 0.5 * k;
        loop('pull', 0.8 * k, 1 + t * 0.12);
        on.shake(0.25 * k);
        on.glow(C, 40 * k, 0xa48cff);
        if ((arc -= dt) <= 0) {
          arc = 0.05;
          field.forEach((b) => {
            const a = rand(0, 6.28), r = R * rand(0.6, 1), q = V(Math.cos(a) * r, rand(-0.6, 0.6), Math.sin(a) * r).add(C);
            b.draw([{ points: jagged(q, C, 2, 0.12), width: 0.05, thin: 0.5 }]);
            b.mesh.material.uniforms.power.value = k * rand(0.7, 1);
          });
        }
        for (const p of world.loose(C, R)) {
          to2.subVectors(C, p.pos);
          const d = Math.max(0.2, to2.length());
          if (d < 1.1) { // crushed: sparks, then it is gone
            world.dispose(p); crushed++;
            if (crushed % 3 === 0) for (let i = 0; i < 4; i++) chip(C, i % 2 ? 0xc0b0ff : 0xffffff, 0.02, rand(4, 9), rand(0.2, 0.5), 7);
            continue;
          }
          to2.divideScalar(d);
          side.crossVectors(UP, to2).normalize();
          v.copy(to2).multiplyScalar(Math.min(18, 4 + 14 / d)).addScaledVector(side, Math.min(7, 10 / d));
          world.drag(p, v, 1 - Math.exp(-dt * (2 + 6 / d)));
        }
        if ((bite -= dt) <= 0 && t < LIFE - 0.6) { bite = 0.2; world.tear(C, R * 0.8, 3, 1000, () => V(rand(-2, 2), rand(0, 2), rand(-2, 2))); }
        if (t < LIFE) return true;
        if (!pulled) {
          pulled = true;
          on.explode(C, 0.25 * big ** 2);
          blow(C.clone(), big, 0xa48cff);
          burst(C.clone(), R * 1.4, 0xb0a0ff, 0.5, 2);
          shockwave(floorBelow(C), R * 1.3, 0xb0a0ff, 0.6);
          world.gust(C.clone(), UP.clone(), R * 1.2, 0.4, 1800 * big);
          play('boom', { vol: 1.1, rate: 0.7, wet: 1 });
          rumble(1);
          sweep(1200, 60, 0.8, 0.7);
          sweep(300, 40, 2.4, 0.3, 'sine', 0.2);
        }
        return t < LIFE + 0.6;
      }, end() {
        for (const m of rings) m.visible = false;
        pull.visible = shell.visible = false;
        for (const b of field) b.mesh.visible = false;
      } });
    },

    // ---- Gió + Đất: a thick sand wall of puffs and streaks rolls across the ground, with swirls inside it ----
    fu_wind_earth({ eye, dir, big }) {
      replace('fu_wind_earth');
      const world = on.world(), way = flat(dir), side = V(-way.z, 0, way.x), at = floorBelow(eye.clone().addScaledVector(way, 1.6), 0), inside = on.indoors();
      const W = (inside ? 3.2 : 10) * big ** 0.7, H = Math.min((inside ? 1.8 : 4.2) * big ** 0.75, headroom(at) * 0.8), FAR = (inside ? 6 : 26) * big ** 0.5, speed = inside ? 5 : 10;
      sheet.quaternion.setFromUnitVectors(V(0, 0, 1), way);
      sweep(150, 520, 1.2, 0.4, 'noise');
      play('hit', { vol: 0.3, rate: 0.6 });
      let gone = 0, t = 0, bite = 0, grit = 0;
      start({ id: 'fu_wind_earth', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const rise = smooth(t, 0, 0.6), end = smooth(gone, FAR - speed * 0.8, FAR), h = Math.max(0.05, H * rise * (1 - end)), live = rise * (1 - end);
        gone += speed * dt * (0.5 + 0.5 * rise);
        const front = at.clone().addScaledVector(way, gone);
        const wall = world.raycast(front.clone().addScaledVector(UP, 0.5), way.clone(), true);
        if (wall && !wall.piece && !wall.object && wall.distance < 0.8) gone = Math.max(gone, FAR - speed * 0.3);
        sheet.visible = live > 0.01; sheet.position.copy(front); sheet.scale.set(W, h, h * 0.75);
        sheet.material.opacity = 0.12 * live;
        // the body of the wall: puffs in many depths along and across it, each carried forward with the front
        for (let i = 0; i < 3; i++) if (Math.random() < dt * 60 * live) {
          const p = front.clone().addScaledVector(side, rand(-0.5, 0.5) * W).addScaledVector(way, rand(-1.6, 1.6)).addScaledVector(UP, rand(0.1, Math.max(0.2, h * 0.9)));
          sprite(p, { color: puffs[(Math.random() * 3) | 0], size: rand(0.9, 1.8) * big ** 0.3, grow: 1.8, life: rand(1, 2), speed: 2.5, rise: 0.6, opacity: 0.55 * live });
        }
        // streaks of grit, close to the ground and high up in the front
        if ((grit -= dt) <= 0 && live > 0.3) {
          grit = 0.06;
          sprite(front.clone().addScaledVector(side, rand(-0.5, 0.5) * W).addScaledVector(UP, rand(0.2, h)), { color: 0xe0c08a, size: 0.35, grow: 1.2, life: 0.6, speed: 6, rise: 0.2, opacity: 0.7 });
        }
        // swirls turn inside the wall, one on each side of its middle
        swarm(swirlA, front.clone().addScaledVector(side, -W * 0.25).addScaledVector(UP, h * 0.4), 0.9 * live, W * 0.22, h);
        swarm(swirlB, front.clone().addScaledVector(side, W * 0.25).addScaledVector(UP, h * 0.4), 0.9 * live, W * 0.22, h);
        swarm(dust, front.clone().addScaledVector(UP, h * 0.3), 0.7 * live, W * 0.5, h);
        swarm(dustLow, front, 0.6 * live, W * 0.6);
        loop('wind', 1.1 * live, 0.8);
        loop('pull', 0.3 * live, 1.8);
        on.shake(0.25 * live);
        for (const p of world.loose(front, Math.max(W / 2, h) + 1.2)) {
          const x = p.pos.x - front.x, z = p.pos.z - front.z, along = x * way.x + z * way.z, off = x * side.x + z * side.z;
          if (along < -2.2 || along > 0.9 || Math.abs(off) > W / 2 || p.pos.y > front.y + h + 0.6) continue;
          world.drag(p, V(way.x * speed * 1.15, p.pos.y < front.y + h * 0.7 ? 3 : 0, way.z * speed * 1.15), 1 - Math.exp(-dt * 9));
        }
        if ((bite -= dt) <= 0 && end < 0.5) {
          bite = 0.1;
          for (let i = 0, n = Math.ceil(W / 3); i < n; i++) {
            const p = front.clone().addScaledVector(side, ((i + rand(0.1, 0.9)) / n - 0.5) * W).setY(front.y + rand(0.2, Math.max(0.3, h)));
            world.tear(p, 1.2 * big ** 0.4, 4, 2000 * big, () => V(way.x * speed, rand(0.5, 2.5), way.z * speed));
          }
        }
        if (gone < FAR) return true;
        for (let i = 0; i < 30; i++) sprite(front.clone().addScaledVector(side, rand(-0.5, 0.5) * W).setY(front.y + 0.3), { color: puffs[i % 3], size: rand(0.6, 1.4), grow: 2.2, life: rand(0.8, 1.6), speed: 3, rise: 0.4, opacity: 0.45 });
        if (big > 1.45) blow(front.clone().addScaledVector(UP, 1), big, 0xd9b878);
        play('boom', { vol: 0.7, rate: 0.7, wet: 1 });
        sweep(300, 80, 1.6, 0.4, 'noise');
        sweep(220, 60, 2.2, 0.25, 'sine', 0.2);
        return false;
      }, end() { sheet.visible = false; dust.visible = false; dustLow.visible = false; swirlA.visible = swirlB.visible = false; } });
    },
  };
}
