// Three more guns: a bolt-action sniper rifle whose one heavy round goes through a line of things, a flamethrower that
// sets things alight and burns through them, and a railgun that charges in three stages. Barrels point to -z.
// `guns2Models` builds them in the hand with the parts kit of weapons.js; `makeGuns2` is what they do in the world.
import * as THREE from 'three';
import { play, rumble, sweep, loop } from './sound.js';
import { ARMS, energy } from './physics.js';
import { Band } from './magic.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const GUNS2 = ['sniper', 'flamer', 'railgun'];
const TINT = { sniper: 0xffc46a, flamer: 0xff7a1a, railgun: 0x7fd8ff };
const lit = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
const glowing = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const smooth = (x) => x * x * (3 - 2 * x);
const between = (t, a, b) => smooth(THREE.MathUtils.clamp((t - a) / (b - a), 0, 1));
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2); // unit length along z, shared by every beam

/** Lay a unit cylinder from a to b with the given width. */
function place(mesh, a, b, width) {
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.lookAt(b);
  mesh.scale.set(width, width, a.distanceTo(b));
  mesh.visible = true;
}

/** Rewrites `out` as a jagged line from a to b: no new points are made. */
function zig(out, a, b, rough) {
  const n = out.length - 1;
  for (let i = 0; i <= n; i++) {
    out[i].lerpVectors(a, b, i / n);
    if (i && i < n) out[i].x += rand(-rough, rough), out[i].y += rand(-rough, rough), out[i].z += rand(-rough, rough);
  }
}

export function guns2Models(kit) {
  const { add, box, tube, hand, under, metals } = kit, { gunmetal, blued, steel, polymer, walnut, olive, brass } = metals;
  const view = (name, group, muzzle, action, rest) => ({ group, muzzle, action, tint: new THREE.Color(TINT[name]), away: false, ...rest });

  function sniper() {
    const g = new THREE.Group(), bolt = new THREE.Group(), base = V(0.03, 0.01, -0.02), glass = lit(0x9fd8ff, 1.5);
    // receiver, long barrel that tapers to a brake, and a scope on a top mount
    box(g, gunmetal, 0, 0, 0, 0.058, 0.084, 0.34);
    box(g, blued, 0, 0.05, 0, 0.05, 0.018, 0.3);
    tube(g, blued, 0, 0.004, -0.41, 0.016, 0.5, 0.026);
    box(g, blued, 0, 0.004, -0.75, 0.04, 0.042, 0.07);
    for (const x of [-0.012, 0.012]) box(g, gunmetal, x, 0.004, -0.745, 0.004, 0.026, 0.06);
    add(g, brass, new THREE.TorusGeometry(0.018, 0.003, 6, 16), 0, 0.004, -0.6);
    tube(g, gunmetal, 0, 0.1, -0.2, 0.024, 0.34);
    for (const z of [-0.1, -0.3]) box(g, gunmetal, 0, 0.07, z, 0.03, 0.03, 0.03);
    for (const z of [-0.12, -0.28]) add(g, gunmetal, new THREE.TorusGeometry(0.027, 0.004, 6, 18), 0, 0.1, z);
    add(g, glass, new THREE.CircleGeometry(0.02, 14), 0, 0.1, -0.375, 0, Math.PI, 0);
    add(g, glass, new THREE.CircleGeometry(0.014, 14), 0, 0.1, -0.03);
    add(g, brass, new THREE.CylinderGeometry(0.006, 0.006, 0.02, 8), 0, 0.128, -0.2);
    // bolt: the handle on the right lifts and the bolt slides back; the knob is polymer
    add(bolt, steel, new THREE.CylinderGeometry(0.0065, 0.0065, 0.05, 10), 0.0, 0, 0, 0, 0, Math.PI / 2);
    add(bolt, steel, new THREE.CylinderGeometry(0.004, 0.004, 0.03, 8), 0.024, 0, 0, 0, 0, Math.PI / 2);
    add(bolt, polymer, new THREE.SphereGeometry(0.01, 12, 10), 0.042, 0, 0);
    bolt.position.copy(base);
    g.add(bolt);
    // stock with a cheek piece and a butt pad, detachable-looking magazine, trigger guard and a folded bipod
    box(g, walnut, 0, -0.015, 0.3, 0.05, 0.08, 0.28, 0.04);
    box(g, walnut, 0, 0.04, 0.22, 0.052, 0.03, 0.18);
    box(g, polymer, 0, -0.02, 0.46, 0.056, 0.1, 0.02);
    box(g, polymer, 0, -0.09, 0.1, 0.042, 0.11, 0.05, 0.25);
    box(g, blued, 0, -0.1, -0.02, 0.05, 0.06, 0.1);
    box(g, blued, 0, -0.05, 0.05, 0.012, 0.012, 0.06);
    box(g, walnut, 0, -0.02, -0.3, 0.062, 0.058, 0.26);
    box(g, blued, 0, -0.07, -0.44, 0.014, 0.07, 0.014, 0.2);
    hand(g, 0, -0.085, 0.1, { r: 0.022, trigger: true, turn: [0.34, 0, 0] });
    hand(g, 0, -0.01, -0.36, under(0.031));
    return view('sniper', g, V(0, 0.01, -0.8), bolt, {
      update(dt, t, since) {
        const lift = between(since, 0.12, 0.3) - between(since, 0.45, 0.72); // handle up while the bolt is back
        bolt.rotation.z = lift * 0.9;
        bolt.position.set(base.x, base.y, base.z + lift * 0.07);
      },
    });
  }

  function flamer() {
    const g = new THREE.Group(), valve = new THREE.Group(), pilot = lit(0xff8a2a, 3), core = lit(0xfff0a0, 4), lamp = lit(0xff3a10, 2.2);
    // shrouded nozzle with a pilot flame at its tip, tank on the left with its hose
    tube(g, steel, 0, 0, -0.36, 0.012, 0.62);
    tube(g, polymer, 0, 0, -0.34, 0.03, 0.44);
    for (let i = 0; i < 5; i++) add(g, gunmetal, new THREE.TorusGeometry(0.031, 0.003, 6, 16), 0, 0, -0.14 - i * 0.08);
    add(g, brass, new THREE.TorusGeometry(0.015, 0.003, 6, 14), 0, 0, -0.66);
    const flame = add(g, pilot, new THREE.ConeGeometry(0.02, 0.07, 8), 0, 0, -0.7, -Math.PI / 2);
    add(g, core, new THREE.SphereGeometry(0.013, 10, 8), 0, 0, -0.66);
    tube(g, olive, -0.1, -0.03, 0.12, 0.05, 0.36);
    for (const z of [-0.06, 0.3]) add(g, olive, new THREE.SphereGeometry(0.05, 16, 10), -0.1, -0.03, z);
    add(g, brass, new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), -0.1, 0.03, 0.12);
    add(g, lit(0xffb040, 1.6), new THREE.SphereGeometry(0.009, 8, 6), -0.1, 0.07, 0.2);
    const hose = new THREE.CatmullRomCurve3([V(-0.1, -0.08, -0.04), V(-0.08, -0.12, -0.14), V(-0.04, -0.1, -0.24), V(0, -0.06, -0.3)]);
    add(g, polymer, new THREE.TubeGeometry(hose, 20, 0.009, 8), 0, 0, 0);
    // housing, grip, the ignition lamp and a handguard
    box(g, gunmetal, 0, 0, 0.1, 0.07, 0.1, 0.24);
    box(g, polymer, 0, -0.1, 0.16, 0.04, 0.12, 0.05, 0.3);
    box(g, blued, 0, -0.06, 0.05, 0.012, 0.02, 0.05);
    box(g, lamp, 0.037, 0.02, 0.1, 0.004, 0.025, 0.04);
    box(g, polymer, 0, -0.01, -0.22, 0.066, 0.074, 0.12);
    add(valve, brass, new THREE.BoxGeometry(0.02, 0.012, 0.02), 0.0, 0.058, 0.02);
    g.add(valve);
    hand(g, 0, -0.1, 0.16, { r: 0.022, trigger: true, turn: [0.3, 0, 0] });
    hand(g, 0, -0.02, -0.3, under(0.03));
    return view('flamer', g, V(0, 0, -0.68), valve, {
      update(dt, t, since) {
        const firing = since < 0.1 ? 1 : 0;
        flame.scale.setScalar(1 + 0.25 * Math.sin(t * 31) + firing * 0.4);
        pilot.color.set(0xff8a2a).multiplyScalar(2.2 + 1.2 * firing + 0.5 * Math.sin(t * 23));
        valve.position.z = firing * -0.01;
      },
    });
  }

  function railgun() {
    const g = new THREE.Group(), rail = new THREE.Group(), coils = lit(TINT.railgun, 2), energyLine = lit(TINT.railgun, 2.5);
    const lamps = [0, 1, 2].map(() => lit(TINT.railgun, 0.3)), arc = new Band(TINT.railgun, 8), pts = Array.from({ length: 8 }, () => V());
    g.add(arc.mesh);
    // receiver with a capacitor bank on the side and three stage lamps on top
    box(g, gunmetal, 0, 0, 0.1, 0.09, 0.1, 0.3);
    for (let i = 0; i < 4; i++) box(g, blued, -0.07, -0.005, 0.2 - i * 0.07, 0.04, 0.08, 0.05);
    lamps.forEach((m, i) => add(g, m, new THREE.SphereGeometry(0.01, 8, 6), -0.03 + i * 0.03, 0.058, 0.2));
    // barrel with glowing coils, the two rails on its sides and a muzzle block
    tube(rail, blued, 0, 0, -0.4, 0.02, 0.82, 0.024);
    for (let i = 0; i < 9; i++) add(rail, coils, new THREE.TorusGeometry(0.038, 0.005, 6, 20), 0, 0, -0.12 - i * 0.07);
    for (const x of [-0.05, 0.05]) box(rail, steel, x, 0, -0.4, 0.016, 0.03, 0.78);
    box(rail, gunmetal, 0, 0, -0.84, 0.08, 0.08, 0.05);
    add(rail, energyLine, new THREE.TorusGeometry(0.024, 0.004, 6, 18), 0, 0, -0.865);
    g.add(rail);
    // stock, grip and shoulder pad
    box(g, polymer, 0, -0.1, 0.2, 0.05, 0.13, 0.06, 0.25);
    box(g, polymer, 0, -0.03, 0.36, 0.09, 0.13, 0.16);
    box(g, gunmetal, 0, -0.02, 0.45, 0.1, 0.15, 0.03);
    hand(g, 0, -0.1, 0.2, { r: 0.022, trigger: true, turn: [0.3, 0, 0] });
    hand(g, 0, -0.02, -0.4, under(0.032));
    let prev = 0, arcing = 0;
    const aP = V(), bP = V();
    return view('railgun', g, V(0, 0, -0.9), rail, {
      update(dt, t, since, power, level = 0) {
        rail.position.z = 0.05 * Math.max(0, 1 - since * 4); // the barrel slides back on the shot and runs home
        lamps.forEach((m, i) => m.color.set(TINT.railgun).multiplyScalar(level >= [1, 1.35, 1.7][i] - 0.001 ? 5 : 0.3));
        coils.color.set(TINT.railgun).multiplyScalar(1.6 + 2.2 * level + 0.3 * Math.sin(t * 20));
        energyLine.color.set(TINT.railgun).multiplyScalar(2 + 3 * level);
        if (level >= 1 && prev < 1) play('metal', { vol: 0.5, rate: 2.1, delay: 0.02 });
        if (level >= 1.35 && prev < 1.35) play('boom', { vol: 0.35, rate: 2, wet: 0.6 });
        if (level >= 1.7 && prev < 1.7) play('hit', { vol: 0.6, rate: 1.7 });
        prev = level;
        if (level > 0.2 && (arcing -= dt) <= 0) { // short arcs jump from rail to rail while it charges
          arcing = 0.05;
          const z = -0.25 - rand(0, 0.45);
          zig(pts, aP.set(-0.05, rand(-0.02, 0.02), z), bP.set(0.05, rand(-0.02, 0.02), z + rand(-0.03, 0.03)), 0.012);
          arc.draw([{ points: pts, width: 0.002 + 0.006 * level }]);
          arc.mesh.visible = true;
        } else if (level <= 0.2) arc.mesh.visible = false;
      },
    });
  }

  return { sniper, flamer, railgun };
}

/**
 * `on`: scene, soft (round dot), sprite, chip, explode, glow, ignite, scorch, shake, punch, fx (burst, shockwave),
 * world(), aim() the ray under the crosshair, muzzle(), spot(local) a point on the held model, and what is hit by a shot.
 */
export function makeGuns2(on) {
  const { scene, soft, sprite, chip } = on;
  const add = (mesh) => { mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh); return mesh; };
  const next = (pool) => { const x = pool.find((p) => !p.busy) || pool[0]; pool.push(...pool.splice(pool.indexOf(x), 1)); x.busy = true; return x; };
  const tmp0 = V(), tmp1 = V();
  let time = 0, eject = 0, spraying = 0, spent = 0;

  /** Strike everything within reach of `at`, a few at most. */
  function knock(at, reach, dir, E, speed, most) {
    const world = on.world();
    world.stir(at, reach);
    let n = 0;
    for (const piece of world.within(at, reach)) {
      if (n >= most) break;
      if (piece.gone || piece.ice) continue;
      world.measure(piece);
      world.hit(piece, piece.pos.clone(), dir.clone(), { E, p: Math.min(piece.mass, 600) * speed });
      n++;
    }
    return n;
  }

  // ---------- sniper: the round leaves a streak that thins out behind it ----------
  const streakOuter = glowing(TINT.sniper, 3), streakCore = glowing(0xffffff, 4);
  const streaks = Array.from({ length: 8 }, () => ({ outer: add(new THREE.Mesh(CYL, streakOuter)), core: add(new THREE.Mesh(CYL, streakCore)), busy: false, a: V(), b: V(), t: 0, dur: 0.5, w: 0.02 }));
  function shoot() {
    const world = on.world(), { origin, direction } = on.aim(), from = on.muzzle(), m = ARMS.sniper;
    const dir = direction.clone(), at = origin.clone();
    let E = energy(m.m, m.v), end = null;
    for (let i = 0; i < 9 && E > 60; i++) {
      const hit = world.raycast(at.clone(), dir.clone());
      if (!hit) break;
      end = hit.point.clone();
      sprite(hit.point, { color: 0xffe2a0, size: 0.5, grow: 2.5, life: 0.09, glow: 4, opacity: 0.9 });
      for (let k = 0; k < 8; k++) chip(hit.point, k % 3 ? 0xcdbfa6 : TINT.sniper, 0.014, rand(3, 8), rand(0.4, 0.8), 3, 8);
      if (!hit.piece) { E = 0; break; } // ground and walls stop it
      const v = Math.sqrt((2 * E) / m.m);
      E = world.hit(hit.piece, hit.point, dir, { E, p: m.m * v, d: m.d });
      at.copy(hit.point).addScaledVector(dir, 0.03);
    }
    end ??= origin.clone().addScaledVector(dir, 300);
    const s = next(streaks);
    Object.assign(s, { busy: true, t: 0, dur: 0.5, w: 0.035 });
    s.a.copy(from);
    s.b.copy(end);
    on.glow(from, 60, TINT.sniper);
    sprite(from, { color: 0xffd080, size: 0.45, grow: 3, life: 0.08, glow: 6, opacity: 1 });
    play('rifle', { vol: 1.5, rate: 0.6, wet: 1 });
    play('boom', { vol: 0.5, rate: 1.7, wet: 0.7 });
    sweep(1600, 160, 0.4, 0.4, 'noise');
    play('metal', { vol: 0.45, rate: 1.4, delay: 0.32 }); // bolt lifted
    play('metal', { vol: 0.5, rate: 1, delay: 0.5 }); // bolt sent home
    rumble(0.7);
    on.shake(0.55);
    on.punch(6);
    eject = 0.2;
  }
  function streakStep(s, dt) {
    s.t += dt;
    const k = s.t / s.dur;
    if (k >= 1) { s.busy = s.outer.visible = s.core.visible = false; return; }
    const head = Math.min(1, s.t / 0.06), tail = Math.min(1, Math.max(0, (s.t - 0.06) / 0.3));
    tmp0.lerpVectors(s.a, s.b, tail);
    tmp1.lerpVectors(s.a, s.b, head);
    if (tmp0.distanceTo(tmp1) < 0.01) { s.outer.visible = s.core.visible = false; return; }
    const w = s.w * (1 - 0.6 * k);
    place(s.outer, tmp0, tmp1, w);
    place(s.core, tmp0, tmp1, w * 0.4);
  }

  // ---------- flamer: a stream of fire and smoke, every hit ignites and burns ----------
  const puffPool = (n, blending) => ({ at: 0, items: Array.from({ length: n }, () => ({ s: add(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, depthWrite: false, transparent: true, blending }))), vel: V(), from: new THREE.Color(), to: new THREE.Color(), life: 0, max: 1, size: 1, grow: 1, opacity: 1, drag: 1, buoy: 0 })) });
  const flames = puffPool(160, THREE.AdditiveBlending), smokes = puffPool(70, THREE.NormalBlending);
  function emit(pool, at, vel, o) {
    const p = pool.items[pool.at++ % pool.items.length];
    p.s.position.copy(at);
    p.s.material.rotation = rand(0, 6.3);
    p.s.visible = true;
    p.vel.copy(vel);
    p.from.set(o.from).multiplyScalar(o.bright ?? 1);
    p.to.set(o.to).multiplyScalar(o.bright ?? 1);
    Object.assign(p, { life: o.life, max: o.life, size: o.size, grow: o.grow, opacity: o.opacity, drag: o.drag ?? 1.2, buoy: o.buoy ?? 0 });
  }
  function ageAll(pool, dt) {
    for (const p of pool.items) {
      if (!p.s.visible) continue;
      if ((p.life -= dt) <= 0) { p.s.visible = false; continue; }
      const k = 1 - p.life / p.max;
      p.vel.multiplyScalar(Math.exp(-dt * p.drag));
      p.s.position.addScaledVector(p.vel, dt);
      p.s.position.y += p.buoy * dt;
      p.s.scale.setScalar(p.size * (1 + (p.grow - 1) * Math.sqrt(k)));
      p.s.material.color.lerpColors(p.from, p.to, k);
      p.s.material.opacity = p.opacity * (1 - k * k);
    }
  }
  function spray() {
    const world = on.world(), { origin, direction } = on.aim(), from = on.muzzle();
    const hit = world.raycast(origin.clone(), direction.clone());
    const at = hit && hit.distance < 14 ? hit.point.clone() : origin.clone().addScaledVector(direction, 14);
    const dir = at.clone().sub(from).normalize(), far = from.distanceTo(at);
    spraying = 0.12;
    spent++;
    for (let i = 0; i < 6; i++) {
      const v = dir.clone().add(V(rand(-0.1, 0.1), rand(-0.08, 0.1), rand(-0.1, 0.1))).multiplyScalar(rand(15, 19));
      const life = Math.min(0.9, (far + 0.6) / v.length());
      const p = from.clone().addScaledVector(v, rand(0, 0.05));
      if (i < 4) emit(flames, p, v, { size: 0.24, grow: rand(5, 8), life, from: 0xffe38a, to: 0xc8320c, bright: 2.4, opacity: 0.9, drag: 1.2 });
      else emit(flames, p, v, { size: 0.22, grow: rand(4, 6), life: life * 0.7, from: 0xffffff, to: 0xffb030, bright: 2.2, opacity: 0.7, drag: 1.6 });
    }
    if (spent % 3 === 0) sweep(rand(260, 420), 120, 0.18, 0.32);
    if (spent % 4 === 0) rumble(0.12);
    on.glow(from.clone().addScaledVector(dir, Math.min(3, far * 0.6)), 40, TINT.flamer);
    if (!hit || hit.distance >= 14) return;
    const reach = 0.8 + far * 0.06;
    knock(at, reach, dir, 1500, 1.8, 8);
    if (spent % 6 === 0) { on.ignite(at.clone().addScaledVector(hit.normal, 0.15), 3.5); on.scorch(at, hit.normal, 1.4); }
    emit(flames, at, hit.normal.clone().multiplyScalar(2).add(V(rand(-1, 1), rand(0, 1), rand(-1, 1))), { size: 0.7, grow: 2.5, life: 0.3, from: 0xffd060, to: 0xc02a08, bright: 2.4, opacity: 0.8, drag: 2 });
    if (spent % 2 === 0) emit(smokes, at, V(rand(-0.4, 0.4), rand(0.3, 0.8), rand(-0.4, 0.4)), { size: 0.5, grow: 4, life: rand(1.4, 2.2), from: 0x3a3634, to: 0x25221f, opacity: 0.4, drag: 0.8, buoy: 0.9 });
    on.glow(at, 60, TINT.flamer);
  }

  // ---------- railgun: one bright beam through a line of things, and a blast where it ends ----------
  const beams = Array.from({ length: 4 }, () => ({ halo: add(new THREE.Mesh(CYL, glowing(TINT.railgun, 1))), core: add(new THREE.Mesh(CYL, glowing(0xffffff, 1))), busy: false, a: V(), b: V(), t: 0, dur: 0.45, w: 0.1, k: 1 }));
  function rail(level) {
    const world = on.world(), { origin, direction } = on.aim(), from = on.muzzle(), m = ARMS.railgun;
    const v = 1000 + 900 * Math.min(level, 1.7), dir = direction.clone(), at = origin.clone(); // m/s: the slug is faster the longer it was charged
    let E = energy(m.m, v), end = null, n = 0;
    const most = 6 + Math.round(level * 10);
    while (n++ < most && E > 60) {
      const hit = world.raycast(at.clone(), dir.clone());
      if (!hit) break;
      end = hit.point.clone();
      if (!hit.piece) { E = 0; break; }
      E = world.hit(hit.piece, hit.point, dir, { E, p: m.m * v, d: m.d });
      for (let k = 0; k < 6; k++) chip(hit.point, k % 2 ? 0xffffff : TINT.railgun, 0.02, rand(4, 10), rand(0.3, 0.7), 4, 6);
      sprite(hit.point, { color: TINT.railgun, size: 0.6 + 0.8 * level, grow: 2, life: 0.12, glow: 4, opacity: 0.9 });
      at.copy(hit.point).addScaledVector(dir, 0.03);
    }
    end ??= origin.clone().addScaledVector(dir, 300);
    const b = next(beams);
    // the radius of the beam grows with each stage: 0.07, then about 0.19, then 0.3 m
    Object.assign(b, { busy: true, t: 0, dur: 0.3 + 0.2 * level, w: level > 1 ? 0.07 + (level - 1) * 0.33 : 0.02 + 0.05 * level, k: level });
    b.a.copy(from);
    b.b.copy(end);
    // a blast where the beam ends, bigger with each stage
    const tnt = 0.25 + 1.3 * level * level;
    on.explode(end.clone(), tnt);
    on.fx.burst(end.clone(), 1 + 1.4 * level, TINT.railgun, 0.4, 2);
    on.fx.shockwave(end.clone().setY(Math.max(0, end.y - 0.3)), 2 + 2.5 * level, TINT.railgun);
    on.glow(end, 100 + 120 * level, TINT.railgun);
    on.glow(from, 60 + 60 * level, TINT.railgun);
    sprite(from, { color: 0xc8f2ff, size: 0.3 + 0.4 * level, grow: 3, life: 0.1, glow: 6, opacity: 1 });
    play('boom', { vol: 1.2 + 0.4 * level, rate: 1.6 - 0.3 * level, wet: 1 });
    play('metal', { vol: 0.7, rate: 2.2, delay: 0.03 });
    sweep(3000, 90, 0.5, 0.5 + 0.2 * level, 'sine');
    rumble(0.6 + 0.3 * level);
    on.shake(0.5 + 0.4 * level);
    on.punch(4 + 4 * level);
  }
  function beamStep(b, dt) {
    b.t += dt;
    const k = b.t / b.dur;
    if (k >= 1) { b.busy = b.halo.visible = b.core.visible = false; return; }
    const fade = 1 - k, wob = 1 + 0.12 * Math.sin(b.t * 90);
    place(b.halo, b.a, b.b, b.w * fade * wob);
    place(b.core, b.a, b.b, b.w * 0.4 * fade * wob);
    b.halo.material.color.set(TINT.railgun).multiplyScalar((1 + 2 * b.k) * fade);
    b.core.material.color.setScalar((2 + 3 * b.k) * fade);
  }

  return {
    /** Attack with `name`, gathered to `level`. */
    fire(name, level = 0) {
      if (name === 'sniper') shoot();
      else if (name === 'flamer') spray();
      else if (name === 'railgun') rail(level);
    },
    /** Once a frame: what is still in the air, burning or glowing. `weapon` tells what is held. */
    update(dt, weapon) {
      time += dt;
      for (const s of streaks) if (s.busy) streakStep(s, dt);
      for (const b of beams) if (b.busy) beamStep(b, dt);
      if (eject > 0 && (eject -= dt) <= 0 && weapon === 'sniper') {
        on.chip(on.spot(V(0.04, 0.02, -0.05)), 0xd4a24a, 0.008, 2.2, 0.8, 0, 9);
      }
      ageAll(flames, dt);
      ageAll(smokes, dt);
      spraying = Math.max(0, spraying - dt);
      if (spraying > 0 && weapon === 'flamer') loop('wind', 0.5, 0.8 + 0.1 * Math.sin(time * 9));
    },
    /** Another place: nothing of the old one is left. */
    clear() {
      for (const s of streaks) s.busy = s.outer.visible = s.core.visible = false;
      for (const b of beams) b.busy = b.halo.visible = b.core.visible = false;
      for (const p of [...flames.items, ...smokes.items]) p.s.visible = false;
      eject = spraying = 0;
    },
  };
}
