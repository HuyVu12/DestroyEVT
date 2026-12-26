// Spells. Each one is a few shapes from spellshaders.js, made once and reused, plus real forces on real pieces.
import * as THREE from 'three';
import { play, rumble, sweep, loop } from './sound.js';
import { TOUCH } from './gfx.js';
import { newSpells } from './magic2.js';
import { newSpells3 } from './magic3.js';
import { newFusions } from './fusion.js';
import { holeMaterial, headMaterial, tailMaterial, domeMaterial, funnelMaterial, moteMaterial, bandMaterial, circleMaterial, circleTexture } from './spellshaders.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;

/** every: seconds between casts. */
export const SPELLS = [
  { id: 'fire', name: 'Cầu lửa', color: 0xff7a22, every: 0.45 },
  { id: 'hole', name: 'Hố đen', color: 0x8f5bff, every: 1.5 },
  { id: 'meteor', name: 'Thiên thạch', color: 0xff4a1c, every: 1.6 },
  { id: 'bolt', name: 'Sấm sét', color: 0x67b4ff, every: 0.8 },
  { id: 'ice', name: 'Băng giá', color: 0x7fe3ff, every: 0.9 },
  { id: 'storm', name: 'Lốc xoáy', color: 0xa9d3b4, every: 1.5 },
  { id: 'float', name: 'Vô trọng lực', color: 0xe26bff, every: 1.5 },
  { id: 'shock', name: 'Sóng xung kích', color: 0xffd970, every: 0.7 },
  { id: 'ray', name: 'Thiên quang', color: 0xffd27a, every: 1.6 },
  { id: 'quake', name: 'Động đất', color: 0xc98a4a, every: 1.8 },
  { id: 'wave', name: 'Sóng thần', color: 0x3fb6e8, every: 1.4 },
  { id: 'dragon', name: 'Rồng lửa', color: 0xff5530, every: 2 },
  { id: 'giant', name: 'Búa thần', color: 0xffc22e, every: 1.5 },
  { id: 'swords', name: 'Mưa kiếm', color: 0x8fe4ff, every: 1.3 },
  { id: 'volcano', name: 'Núi lửa', color: 0xff6a18, every: 2 },
  { id: 'nova', name: 'Siêu tân tinh', color: 0xfff0d0, every: 3 },
  { id: 'still', name: 'Ngưng đọng', color: 0x9fc4ff, every: 1.5 },
  { id: 'golem', name: 'Khổng lồ đá', color: 0xb0a088, every: 4 },
  { id: 'firenado', name: 'Lốc lửa', color: 0xff6a1c, every: 2.4 },
  { id: 'acid', name: 'Mưa axit', color: 0x7dff3a, every: 2.4 },
  { id: 'nuke', name: 'Bom nguyên tử', color: 0xfff0b0, every: 5 },
];

/** A line of up to `most` points drawn as a glowing band. */
export class Band {
  constructor(color, most = 64) {
    const n = most * 2, g = new THREE.BufferGeometry(), index = [];
    this.at = new Float32Array(n * 3); this.ahead = new Float32Array(n * 3); this.side = new Float32Array(n * 2);
    for (const [name, data, size] of [['position', this.at, 3], ['ahead', this.ahead, 3], ['side', this.side, 2]]) g.setAttribute(name, new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < most - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    this.most = most;
    this.mesh = new THREE.Mesh(g, bandMaterial(color));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** A straight beam of even width. */
  beam(from, to, width) {
    const way = to.clone().sub(from).normalize();
    [from, from, to, to].forEach((p, j) => { p.toArray(this.at, j * 3); way.toArray(this.ahead, j * 3); this.side[j * 2] = j % 2 ? 1 : -1; this.side[j * 2 + 1] = width; });
    for (const a of Object.values(this.mesh.geometry.attributes)) a.needsUpdate = true;
  }
  /** `lines`: lists of points, each with a width at its start that thins out towards the end. */
  draw(lines) {
    let i = 0;
    const way = V();
    for (const { points, width, thin = 0.4 } of lines)
      for (let k = 0; k < points.length && i < this.most; k++, i++) {
        way.subVectors(points[Math.min(k + 1, points.length - 1)], points[Math.max(0, k - 1)]).normalize();
        // the last point of a line gets no width, so lines in one band stay apart
        const w = k === points.length - 1 || k === 0 ? 0 : width * (1 - (1 - thin) * (k / points.length));
        for (const s of [0, 1]) {
          const j = i * 2 + s;
          points[k].toArray(this.at, j * 3);
          way.toArray(this.ahead, j * 3);
          this.side[j * 2] = s ? 1 : -1;
          this.side[j * 2 + 1] = w;
        }
      }
    const { attributes } = this.mesh.geometry;
    for (const a of Object.values(attributes)) a.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, i - 1) * 6);
    this.mesh.visible = true;
  }
}

/** Jagged path: the middle of each stretch is pushed aside, again and again. */
export function jagged(from, to, rounds, rough) {
  let list = [from.clone(), to.clone()], d = from.distanceTo(to) * rough;
  for (let r = 0; r < rounds; r++, d *= 0.55) list = list.flatMap((p, i) => (i ? [list[i - 1].clone().add(p).multiplyScalar(0.5).add(V(rand(-d, d), rand(-d, d) * 0.5, rand(-d, d))), p] : [p]));
  return list;
}

/**
 * `on`: what the game offers. scene, renderer, world() the world in play, sprite, chip, explode(at, tnt), ignite(at) lasting flames,
 * glow(at, power, color) the one lamp for effects, scorch(at), indoors(), shake(n), flare(n) light up the whole picture.
 */
export function createMagic(on) {
  const { scene, sprite, chip } = on;
  const color = Object.fromEntries(SPELLS.map((s) => [s.id, s.color]));
  const all = [];
  const add = (mesh) => { mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh); all.push(mesh); return mesh; };

  // ---------- shapes ----------
  const hole = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), holeMaterial(TOUCH ? 36 : 64)));
  hole.renderOrder = 3;
  const seeds = new Float32Array(420 * 3).map(() => Math.random());
  const motes = (n, ...look) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seeds.slice(0, n * 3), 3));
    return add(new THREE.Points(g, moteMaterial(...look)));
  };
  const spiral = motes(320, 0, new THREE.Color(1.8, 0.75, 0.25), 0.07), whirl = motes(420, 1, 0x7b7060, 0.32, true), rising = motes(300, 2, new THREE.Color(1.6, 0.6, 2.2), 0.09), mist = motes(110, 3, 0xd5f0fb, 1.1, true);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 40, 22, true);
  const funnels = [1, 0.55].map((k) => { const m = add(new THREE.Mesh(tube, funnelMaterial())); m.userData.k = k; m.renderOrder = 2; return m; });
  const domes = [0, 1, 2].map(() => add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), domeMaterial(0xffffff))));
  const rune = circleTexture(), circles = [0, 1, 2].map(() => add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), circleMaterial(rune))));
  const bands = [0, 1, 2, 3].map(() => { const b = new Band(color.bolt); add(b.mesh); return b; });
  const pillars = [0, 1, 2, 3, 4, 5].map(() => { const b = new Band(0xffffff, 2); b.mesh.material.uniforms.heart.value = 1.1; b.mesh.material.uniforms.soft.value = 3.2; add(b.mesh); return b; });
  // a bright ring that runs out over the ground
  const ringMap = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, v] of [[0, 0], [0.5, 0], [0.78, 0.25], [0.9, 1], [0.97, 0.5], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${v})`);
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const waves = [0, 1, 2, 3].map(() => add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), circleMaterial(ringMap))));
  // comets: a head and a tail; fireballs and meteors
  const rockGeo = new THREE.IcosahedronGeometry(1, 3), rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) { // same push for corners at the same place, so the crust stays closed
    const v = V().fromBufferAttribute(rp, i), k = 0.86 + 0.16 * Math.sin(v.x * 4 + 1) * Math.sin(v.y * 5) + 0.12 * Math.sin(v.z * 7 + v.x * 3);
    rp.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  rockGeo.computeVertexNormals();
  const tailGeo = new THREE.CylinderGeometry(0.12, 1.05, 1, 20, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  { const { uv, position } = tailGeo.attributes; for (let i = 0; i < uv.count; i++) uv.setY(i, position.getZ(i)); }
  const looks = [[new THREE.SphereGeometry(1, 20, 14), headMaterial(0), tailMaterial(0xff5a12)], [rockGeo, headMaterial(1), tailMaterial(0xff3a08)]];
  // 2: a rock kept for the meteor spell's great one, which the small ones before it must not use up
  const comets = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2].map((rock) => {
    const [geo, head, tail] = looks[Math.min(rock, 1)], c = { rock, busy: false, head: add(new THREE.Mesh(geo, head)), tail: add(new THREE.Mesh(tailGeo, tail)) };
    return c;
  });

  let time = 0, active = [], later = [];
  const wait = (t, run) => later.push({ t, run });
  const start = (effect) => active.push(effect);
  /** One of a pool: a free one, or else the oldest. */
  const next = (pool) => { const m = pool.find((x) => !x.visible) || pool[0]; pool.push(...pool.splice(pool.indexOf(m), 1)); return m; };
  const hue = (id) => new THREE.Color(color[id]);

  /** Dome that grows to `reach` and fades. */
  function burst(at, reach, tint, life, power = 1.6) {
    const m = next(domes), u = m.material.uniforms;
    m.position.copy(at);
    m.visible = true;
    u.color.value.set(tint);
    let t = 0;
    const token = (m.userData.token = {});
    start({ step(dt) {
      if (m.userData.token !== token) return false;
      t += dt / life;
      m.scale.setScalar(Math.max(0.01, reach * (1 - (1 - t) ** 3)));
      u.time.value = time;
      u.power.value = power * (1 - t) ** 1.5;
      return t < 1;
    }, end() { if (m.userData.token === token) m.visible = false; } });
  }
  /** A ring that runs out to `reach` metres just above `at`. */
  function shockwave(at, reach, tint, life = 0.55) {
    const m = next(waves), token = (m.userData.token = {});
    m.position.copy(at).y += 0.12;
    m.visible = true;
    let t = 0;
    start({ step(dt) {
      if (m.userData.token !== token) return false;
      t += dt / life;
      m.scale.setScalar(Math.max(0.05, reach * (1 - (1 - t) ** 3)));
      m.material.color.set(tint).multiplyScalar(3.5 * Math.max(0, 1 - t) ** 1.4);
      return t < 1;
    }, end() { if (m.userData.token === token) m.visible = false; } });
  }
  /** A column of light over a spot, thinning out. */
  function pillar(at, tall, wide, tint, life = 0.5) {
    const band = next(pillars.map((b) => b.mesh)), b = pillars.find((x) => x.mesh === band), token = (b.token = {}), top = at.clone().addScaledVector(UP, tall);
    b.mesh.material.uniforms.color.value.set(tint);
    b.mesh.visible = true;
    let t = 0;
    start({ step(dt) {
      if (b.token !== token) return false;
      t += dt / life;
      b.beam(at, top, wide * (1 - t * 0.8) * (1 + 0.1 * Math.sin(t * 40)));
      b.mesh.material.uniforms.power.value = 0.6 * Math.max(0, 1 - t) ** 1.2;
      return t < 1;
    }, end() { if (b.token === token) b.mesh.visible = false; } });
  }
  /** A cloud that climbs on its stalk and rolls out at the top, fire first and smoke after. `wide`: half its cap. */
  function cloud(ground, wide, tall, time = 2.2) {
    let t = 0, due = 0, ring = 0;
    start({ step(dt) {
      t += dt;
      if (t > time) return false;
      if ((due -= dt) > 0) return true;
      due = 0.09;
      const hot = t < 0.8, w = wide * (0.4 + 0.6 * smooth(t, 0, time)), top = tall * (0.3 + 0.7 * smooth(t, 0, time * 0.9));
      const puff = (x, y, z, size, color, life, rise, keep = true) => sprite(ground.clone().add(V(x, y, z)), { color: hot ? color[0] : color[1], size, grow: 1.6, life: hot ? life * 0.4 : life, speed: 0.5, rise, glow: hot ? 1.9 : 0, opacity: hot ? 0.8 : 0.75, keep });
      puff(rand(-0.2, 0.2) * w, rand(0.15, 0.85) * top, rand(-0.2, 0.2) * w, w * 0.65, [0xff7a22, 0x514840], 2.6, 1.3);
      for (let i = 0; i < 3; i++) {
        const a = (ring += 2.4), r = w * rand(0.25, 0.9);
        puff(Math.cos(a) * r, top + rand(-0.2, 0.3) * w, Math.sin(a) * r, w * rand(0.75, 1.15), [0xffa838, i ? 0x5e544b : 0x83776a], rand(2.4, 3.2), 0.8);
      }
      if (t < 0.8) for (let i = 0; i < 2; i++) { // dust running out along the ground
        const a = rand(0, 6.3), r = w * (0.6 + t * 1.6);
        sprite(ground.clone().add(V(Math.cos(a) * r, 0.4, Math.sin(a) * r)), { color: 0xa89b86, size: w * 0.45, grow: 2.4, life: 1.8, speed: 2, rise: 0.4, opacity: 0.55, keep: true });
      }
      return true;
    }, end() {} });
  }
  /**
   * The blow a gathered spell lands on top of what it does anyway: the picture jumps and stands for a moment,
   * a wave runs out, everything around is thrown. `big` as cast: nothing happens for a quick one.
   */
  function blow(at, big, tint) {
    const k = (big - 1) / 1.5;
    if (k <= 0.3) return;
    const world = on.world(), ground = floorBelow(at), inside = on.indoors();
    on.freeze(0.04 + 0.1 * k);
    on.flare(0.4 + 1.1 * k);
    on.punch(11 * k);
    on.shake(1);
    burst(at, (inside ? 3 : 9) * k + 2, tint, 0.6, 2.4);
    burst(at, inside ? 2 : 5, 0xffffff, 0.28, 2.2);
    shockwave(ground, (inside ? 6 : 18) * k, tint);
    wait(0.09, () => shockwave(ground, (inside ? 4 : 12) * k, 0xffffff, 0.45));
    pillar(ground, inside ? 3 : 34 * k, (inside ? 0.35 : 2.4) * k, tint, 0.6);
    on.glow(at, 300 * k, tint);
    for (let i = 0; i < 70 * k; i++) chip(at, i % 3 ? tint : 0xffffff, 0.03, rand(7, 24), rand(0.3, 1.1), 7, 8);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = (inside ? 1.4 : 4) * k + rand(-0.3, 0.6);
      sprite(ground.clone().add(V(Math.cos(a) * r, 0.35, Math.sin(a) * r)), { color: 0xb3a58e, size: rand(0.8, 1.5) * (inside ? 0.5 : 1), grow: 3.2, life: rand(1, 2), speed: 2.4, rise: 0.5, opacity: 0.4 });
    }
    world.gust(at.clone(), UP.clone(), (inside ? 3.5 : 11) * k, -2, 1500 * k);
    play('boom', { vol: 1.5 * k, rate: 0.45, wet: 1, delay: 0.05 });
    sweep(70, 24, 1.3, 0.8 * k, 'sine');
    sweep(5200, 240, 0.9, 0.45 * k);
    rumble(1);
  }
  /** Runes on the ground (or below a ceiling) that announce where it will happen. */
  function sigil(at, normal, size, id, life) {
    const m = next(circles), token = (m.userData.token = {});
    m.position.copy(at).addScaledVector(normal, 0.03);
    m.quaternion.setFromUnitVectors(V(0, 0, 1), normal);
    m.visible = true;
    let t = 0;
    start({ step(dt) {
      if (m.userData.token !== token) return false;
      t += dt;
      m.rotateZ(dt * 0.9);
      m.scale.setScalar(size * smooth(t, 0, 0.3) * (1 + 0.03 * Math.sin(time * 7)));
      m.material.color.copy(hue(id)).multiplyScalar(2.6 * smooth(t, 0, 0.15) * (1 - smooth(t, life * 0.7, life)));
      return t < life;
    }, end() { if (m.userData.token === token) m.visible = false; } });
  }
  /** Free height above a spot. Outside it is the sky, whatever roof stands in between: that will not last. */
  const headroom = (at) => !on.indoors() ? 60 : on.world().raycast(at.clone().addScaledVector(UP, 0.4), UP.clone(), true)?.distance ?? 60;
  const floorBelow = (at, up = 0.5) => {
    const from = at.clone().addScaledVector(UP, up);
    for (let i = 0; i < 60 && from.y > -3; i++, from.y -= 0.2) {
      const hit = on.world().raycast(from.clone(), V(0, -1, 0), true);
      if (!hit) break;
      if (hit.distance > 1e-3) return hit.point; // otherwise it started inside something: go down through it
    }
    return at.clone().setY(on.world().ground?.height(at.x, at.z) ?? 0);
  };
  /** Ground in front of the spot that was aimed at: at the foot of a wall, not on the roof above it. */
  const below = (to, normal) => (normal.y > 0.5 ? to.clone() : floorBelow(to.clone().addScaledVector(normal, 0.35), 0.05));
  /** Reuse of the same spell: the shapes of the big ones exist once. */
  const replace = (id) => { for (const e of active) if (e.id === id) { e.end(); e.over = true; } };

  function comet(rock, from, to, size, speed, land) {
    const c = comets.find((x) => x.rock === rock && !x.busy);
    if (!c) return;
    c.busy = true;
    const dir = to.clone().sub(from).normalize(), at = from.clone(), spin = V(rand(-3, 3), rand(-3, 3), rand(-3, 3));
    c.tail.quaternion.setFromUnitVectors(V(0, 0, 1), dir.clone().negate());
    c.head.scale.setScalar(size);
    let life = 6, puff = 0, long = 0;
    start({ step(dt) {
      const step = speed * dt, hit = on.world().raycast(at.clone(), dir.clone());
      life -= dt;
      long = Math.min(size * (rock ? 11 : 6), long + step);
      const there = hit && hit.distance <= step + size * 0.5;
      at.addScaledVector(dir, there ? Math.max(0, hit.distance - 0.15) : step);
      c.head.visible = c.tail.visible = true;
      c.head.position.copy(at);
      if (!rock && size > 0.35) sprite(at, { color: 0xff8a20, size: size * 5, grow: 0.5, life: 0.09, glow: 2.2, opacity: 0.85, keep: true }); // a gathered one burns like a small sun
      c.tail.position.copy(at);
      c.tail.scale.set(size, size, Math.max(0.1, long));
      c.head.rotation.x += spin.x * dt; c.head.rotation.y += spin.y * dt;
      on.glow(at, rock ? 60 * size : 22, 0xff7a30);
      if ((puff -= dt) <= 0) {
        puff = rock && size < 0.6 ? 0.05 : 0.028;
        const back = at.clone().addScaledVector(dir, -size * 1.5);
        sprite(back, { color: 0x322b28, size: size * 1.3, grow: 3.2, life: rock ? 1.5 : 0.8, speed: 0.4, rise: 0.6, opacity: 0.42 });
        sprite(back, { color: 0xff8a2c, size: size * 1.1, grow: 0.5, life: 0.28, speed: size * 2, glow: 3, opacity: 0.8 });
        chip(back, 0xffa040, 0.02 + size * 0.02, 3, rand(0.3, 0.7), 6, 5);
      }
      if (there) { land(at.clone(), hit); return false; }
      return life > 0;
    }, end() { c.head.visible = c.tail.visible = c.busy = false; } });
  }

  // ---------- spells ----------
  // `big` is 1 for a quick cast and grows to 2.5 when fully charged
  const cast = {
    fire({ hand, to, big }) {
      sweep(300, 900, 0.35, 0.5);
      play('swing', { vol: 0.4, rate: 0.7 });
      comet(0, hand, to, 0.2 * big ** 1.2, 34 - 5 * big, (at) => {
        on.explode(at, 0.7 * big ** 2.2);
        on.ignite(at, 5 * big);
        burst(at, 3.2 * big, 0xff6a20, 0.35);
        blow(at, big, 0xff7a22);
        if (big > 1.8 && !on.indoors()) cloud(floorBelow(at), 1.3 * big, 4 * big);
        for (let i = 0; i < (big - 1) * 6; i++) { const near = at.clone().add(V(rand(-1.5, 1.5) * big, rand(0, 1), rand(-1.5, 1.5) * big)); wait(0.06 + i * 0.05, () => on.explode(near, 0.3)); }
      });
    },

    hole({ to, normal, big }) {
      replace('hole');
      const at = to.clone().addScaledVector(normal, 1.6), LIFE = 6.5 + (big - 1) * 2, REACH = 9.5 * big ** 0.6;
      const room = headroom(floorBelow(at)); // stay between floor and ceiling
      const ground = floorBelow(at).y;
      at.y = THREE.MathUtils.clamp(at.y, ground + Math.min(2.6, room * 0.55), Math.max(ground + 1, ground + room - 1));
      const size = (room < 5 ? 0.3 : 0.55) * big ** (room < 5 ? 0.3 : 0.8);
      let t = 0, bite = 0, taken = 0, tide = 0;
      sweep(900, 40, 1.4, 0.7);
      sweep(200, 30, 2, 0.6, 'sine');
      start({ id: 'hole', step(dt) {
        const world = on.world(), k = smooth(t, 0, 0.8) * (1 - smooth(t, LIFE - 0.3, LIFE));
        t += dt;
        const u = hole.material.uniforms, s = size * k * (1 + Math.min(0.35, taken * 0.004));
        u.time.value = time; u.power.value = Math.max(0.01, s);
        hole.position.copy(at); hole.visible = true;
        spiral.position.copy(at); spiral.visible = true;
        Object.assign(spiral.material.uniforms.time, { value: time }); spiral.material.uniforms.power.value = k; spiral.material.uniforms.reach.value = REACH * 0.7;
        on.glow(at, 45 * k, 0xff9a55);
        on.shake(0.22 * k);
        loop('pull', 0.75 * k, 0.8 + t * 0.08);
        const reach = REACH * smooth(t, 0, 2.5), to = V(), side = V();
        for (const p of world.loose(at, reach + 1)) {
          to.subVectors(at, p.pos);
          const d = Math.max(0.2, to.length());
          if (d < s * 1.6 + 0.35) { world.dispose(p); taken++; continue; }
          to.divideScalar(d);
          side.crossVectors(UP, to).normalize();
          const v = to.multiplyScalar(Math.min(17, 3 + 16 / d)).addScaledVector(side, Math.min(9, 14 / d));
          world.drag(p, v, 1 - Math.exp(-dt * (2 + 9 / d)));
          if (d < 2 && p.mass > 60 && world.queue.length < 8 && (!p.solid || (tide -= dt) <= 0)) world.queue.push({ piece: p, at: p.pos.clone(), velocity: V(), E: world.crack(p) * 6 }), (tide = 0.4); // torn apart by the tide
        }
        if ((bite -= dt) <= 0) {
          bite = 0.09;
          world.tear(at, reach * 0.85, on.indoors() ? 2 : 4, 1e9, (p) => at.clone().sub(p.pos).normalize().multiplyScalar(5));
        }
        if (t >= LIFE) {
          burst(at, 11 * big ** 0.5, 0xb89aff, 0.6, 2.4);
          blow(at, big, 0xa477ff);
          on.glow(at, 260, 0xc9b0ff);
          on.shake(0.9);
          rumble(1);
          play('boom', { vol: 1.1, rate: 0.6, wet: 1 });
          for (let i = 0; i < 40; i++) chip(at, i % 2 ? 0xffb066 : 0xb79bff, 0.025, rand(6, 16), rand(0.4, 1), 6, 3);
          world.gust(at, UP, 9, -2, 900);
          return false;
        }
        return true;
      }, end() { hole.visible = spiral.visible = false; } });
    },

    meteor({ to, normal, big }) {
      const ground = below(to, normal), high = headroom(ground.clone().addScaledVector(normal, 0.3)), inside = high < 12;
      sigil(ground, UP, inside ? 1.4 : 5, 'meteor', 2.6);
      if (inside) sigil(ground.clone().addScaledVector(UP, high + 0.3), V(0, -1, 0), 1.2, 'meteor', 2.6);
      sweep(2600, 240, 1.5, 0.5);
      const slant = V(rand(-1, 1), 0, rand(-1, 1)).normalize();
      const drop = (spot, size, tnt) => {
        const from = inside ? spot.clone().addScaledVector(UP, high - 0.2) : spot.clone().addScaledVector(UP, 62).addScaledVector(slant, 34);
        comet(size > 1 ? 2 : 1, from, spot, size, inside ? 9 : 62, (at, hit) => {
          on.explode(at, tnt);
          burst(at, 2.5 + size * 4, 0xff7a30, 0.3, 0.8);
          if (size > 0.3) on.ignite(at, size > 1 ? 9 : 5);
          if (size > 1) { blow(at, big, 0xff5a1c); if (!inside) cloud(floorBelow(at), 1.9 * big ** 0.7, 7 * big ** 0.8); }
          for (let i = 0; i < 12; i++) chip(at, 0x2b2523, size * 0.09, rand(4, 11), rand(0.6, 1.4));
          if (!hit.piece) on.scorch(at, hit.normal, Math.min(4.5, 1 + size * 2.6));
        });
      };
      const around = (r) => ground.clone().add(V(rand(-r, r), 0, rand(-r, r)));
      if (inside) for (let i = 0; i < 5 * big; i++) wait(0.5 + i * 0.3, () => drop(around(1.3), 0.13, 0.05));
      else {
        for (let i = 0; i < 6 * big; i++) wait(0.35 + i * 0.27 / big, () => drop(around(8 * big ** 0.6), rand(0.25, 0.45) * big ** 0.3, 0.35));
        wait(1, () => drop(ground.clone(), 1.7 * big ** 0.7, 3.5 * big ** 1.3));
      }
    },

    bolt({ hand, to, normal, big }) {
      const ground = to.clone().addScaledVector(normal, 0.05), inside = headroom(ground.clone().addScaledVector(normal, 0.3)) < 14;
      sigil(ground, normal, inside ? 0.8 : 2.2, 'bolt', 1);
      const strike = (spot, first) => {
        const world = on.world(), band = bands[first % bands.length], token = (band.token = {});
        const from = inside ? hand : spot.clone().add(V(rand(-9, 9), 55, rand(-9, 9)));
        const hit = inside ? null : world.raycast(from.clone(), spot.clone().sub(from).normalize());
        const end = hit ? hit.point : spot, targets = [end], jumps = [];
        // it jumps on to metal nearby
        const metal = [...world.within(end, 6)].filter((p) => ['metal'].includes(on.def(p.mat).sound) && p.pos.distanceTo(end) > 1.5).sort((a, b) => a.pos.distanceTo(end) - b.pos.distanceTo(end));
        for (let i = 0; i < 3 && metal.length; i++) { const p = metal.splice((metal.length * Math.random() ** 2) | 0, 1)[0]; world.measure(p); jumps.push(p); targets.push(p.pos.clone()); }
        let t = 0, flick = 0;
        start({ step(dt) {
          if (band.token !== token) return false;
          t += dt;
          if ((flick -= dt) <= 0) { // the channel lights up several times, each time a little different
            flick = 0.045;
            const main = jagged(from, end, 5, 0.09), lines = [{ points: main, width: (inside ? 0.05 : 0.22) * big, thin: 0.6 }];
            for (let i = 0; i < 2; i++) { const s = main[4 + ((Math.random() * 20) | 0)]; lines.push({ points: jagged(s, s.clone().add(V(rand(-5, 5), rand(-8, -2), rand(-5, 5)).multiplyScalar(inside ? 0.12 : 1)), 2, 0.16), width: inside ? 0.02 : 0.08, thin: 0.1 }); }
            for (const m of targets.slice(1)) lines.push({ points: jagged(end, m, 2, 0.16), width: 0.05, thin: 0.5 });
            band.draw(lines);
          }
          band.mesh.material.uniforms.power.value = (t < 0.1 ? 1 : 1 - smooth(t, 0.1, 0.34)) * rand(0.6, 1);
          on.glow(end.clone().addScaledVector(UP, 0.8), 160 * (1 - smooth(t, 0.05, 0.3)), 0x9cc8ff);
          return t < 0.34;
        }, end() { if (band.token === token) band.mesh.visible = false; } });
        on.flare(inside ? 0.25 : 0.7);
        if (first === 0) blow(end.clone(), big, 0x7fc0ff);
        on.shake(0.55);
        play('boom', { vol: 1.2, rate: 1.5, wet: 1 });
        play('rifle', { vol: 1, rate: 0.6, wet: 1 });
        sweep(5000, 200, 0.5, 0.7);
        rumble(0.8);
        if (hit && !hit.piece || !hit) on.scorch(end, normal, 1.2);
        world.explode(end.clone(), (inside ? 0.1 : first ? 0.15 : 0.5) * big ** 2);
        for (const m of targets) {
          for (let i = 0; i < 9; i++) chip(m, i % 3 ? 0xbfe0ff : 0xffe2a0, 0.012, rand(3, 9), rand(0.2, 0.6), 7);
          sprite(m, { color: 0x86bcff, size: 0.9, grow: 1.6, life: 0.16, glow: 4, opacity: 1 });
        }
        jumps.forEach((p, i) => wait(0.04 + i * 0.05, () => { if (!p.gone && on.world() === world) world.hit(p, p.pos.clone(), p.pos.clone().sub(end).normalize(), { E: world.crack(p) * 1.2, p: 60 }); }));
      };
      wait(0.18, () => strike(ground, 0));
      if (!inside) for (let i = 1; i < 4 * big ** 1.3; i++) wait(0.18 + i * 0.22 / big ** 0.6, () => strike(floorBelow(ground.clone().add(V(rand(-5, 5) * big, 1, rand(-5, 5) * big))), i));
      else for (let i = 1; i < big * 1.6; i++) wait(0.18 + i * 0.27, () => strike(ground, i));
    },

    ice({ hand, to, normal, big }) {
      const world = on.world(), end = below(to, normal), begin = floorBelow(hand), way = end.clone().sub(begin).setY(0), far = Math.min(16 * big ** 0.5, way.length()), tall = big ** 0.55;
      way.normalize();
      const side = V(-way.z, 0, way.x), room = headroom(end), parts = [], delays = [];
      const spike = (x, off, tall, lean) => {
        const at = floorBelow(begin.clone().addScaledVector(way, x).addScaledVector(side, off).setY(Math.max(begin.y, end.y) + 0.4));
        const h = Math.min(tall, room * 0.7), r = h * rand(0.11, 0.17) + 0.05, pts = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3, k = rand(0.85, 1.1);
          pts.push([Math.cos(a) * r * k, -0.3 * h * 0.5, Math.sin(a) * r * k], [Math.cos(a) * r * 0.72 * k, h * 0.45, Math.sin(a) * r * 0.72 * k]);
        }
        pts.push([rand(-1, 1) * r * 0.2, h, rand(-1, 1) * r * 0.2]);
        const tilt = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, UP.clone().addScaledVector(side, lean * 0.5).addScaledVector(way, rand(0.1, 0.45)).normalize()));
        parts.push({ s: 'hull', m: 'ice', p: at.toArray(), r: [tilt.x, tilt.y, tilt.z], pts });
        delays.push(x * 0.035);
      };
      for (let x = 1.8, i = 0; x < far - 1; x += 0.5, i++) spike(x, (i % 2 ? 1 : -1) * rand(0.05, 0.5) * big, (0.45 + (x / far) * 1.1 + rand(0, 0.5)) * tall, (i % 2 ? 1 : -1) * rand(0.2, 1));
      for (let i = 0, n = Math.round(17 * big ** 0.8); i < n; i++) { const a = (i / n) * 6.28, r = (i % 3 ? 1.5 : 0.55) * big ** 0.7; spike(far + Math.cos(a) * r, Math.sin(a) * r, (i % 3 ? rand(1, 1.9) : rand(2.4, 3.6)) * tall, Math.sin(a) * (i % 3 ? 1.1 : 0.3)); }
      const made = world.raise(parts), batch = made[0].batch, m = new THREE.Matrix4(), size = V(), hidden = m.clone().makeScale(0, 0, 0);
      const grown = new Set();
      for (const p of made) batch.setMatrixAt(p.id, hidden);
      sweep(1800, 6500, 0.7, 0.9);
      sweep(3200, 5200, 0.5, 0.07, 'triangle', 0.1);
      play('glass', { vol: 0.9, rate: 0.55, wet: 1 });
      sigil(end, UP, 2.2, 'ice', 1.4);
      let t = 0, frost = 0;
      const middle = begin.clone().addScaledVector(way, far);
      start({ step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        for (let i = 0; i < made.length; i++) {
          const p = made[i], k = Math.min(1, (t - delays[i]) / 0.16), melt = 1 - smooth(t, 15, 19);
          if (p.gone || !p.standing || k <= 0) continue;
          if (k < 1 || !grown.has(i) || melt < 1) batch.setMatrixAt(p.id, m.compose(p.pos, p.quat, size.setScalar(Math.max(0.01, melt)).multiply(V(0.6 + 0.4 * k, k * (1.18 - 0.18 * k), 0.6 + 0.4 * k))));
          if (k >= 1 && !grown.has(i)) {
            grown.add(i);
            play('glass', { vol: 0.7, rate: rand(0.55, 0.9), gap: 0.05 });
            for (let n = 0; n < 3; n++) chip(p.pos, 0xe6f8ff, 0.025, 4, 0.6);
          }
        }
        while (frost <= Math.min(1, t / (far * 0.035 + 0.1)) && frost <= 1) { world.chill(begin.clone().addScaledVector(way, far * frost).setY(end.y + 0.5), 1.2 + frost * 2.2); frost += 0.2; }
        if (t - dt < delays.at(-1) + 0.1 && t >= delays.at(-1) + 0.1) {
          for (const p of world.loose(middle, 2.6)) if (!p.ice) world.drag(p, V(rand(-2, 2), 6, rand(-2, 2)), 0.9);
          world.tear(middle.clone().setY(end.y + 1), 2.4, 6, 2500, () => V(rand(-3, 3), rand(3, 6), rand(-3, 3)));
          world.chill(middle.clone().setY(end.y + 1), 3.6);
          on.shake(0.4);
          blow(middle.clone().setY(end.y + 1), big, 0x8fe8ff);
        }
        const u = mist.material.uniforms;
        if (mist.userData.token === made) {
          mist.visible = t < 7;
          mist.position.copy(middle);
          u.time.value = time; u.reach.value = 3.4; u.power.value = 0.16 * smooth(t, 0.2, 0.8) * (1 - smooth(t, 3, 7));
        }
        if (t < 0.8) on.glow(middle.clone().setY(end.y + 1.2), 30, 0x9fe6ff);
        return t < 19 && made.some((p) => p.standing);
      }, end() {
        if (mist.userData.token === made) mist.visible = false;
        if (on.world() === world) world.vanish(made);
      } });
      mist.userData.token = made;
    },

    storm({ hand, to, normal, big }) {
      replace('storm');
      const at = below(to.clone().addScaledVector(normal, normal.y > 0.5 ? 0 : 1.6), normal), way = at.clone().sub(hand).setY(0).normalize(), tall = Math.min(17 * big ** 0.6, headroom(at)), wide = (tall < 6 ? 0.9 : 3.8) * big ** (tall < 6 ? 0.3 : 0.7), reach = (tall < 6 ? 2.6 : 6.5) * big ** 0.6, LIFE = 10 + (big - 1) * 3;
      let t = 0, bite = 0;
      sigil(at, UP, wide * 1.2, 'storm', 1.2);
      blow(at.clone().addScaledVector(UP, 1), big, 0xbfeccb);
      start({ id: 'storm', step(dt) {
        const world = on.world(), k = smooth(t, 0, 0.9) * (1 - smooth(t, LIFE - 1.4, LIFE));
        t += dt;
        const turn = Math.sin(t * 0.7) * 0.9, go = way.clone().applyAxisAngle(UP, turn);
        const wall = world.raycast(at.clone().addScaledVector(UP, 0.6), go.clone(), true);
        if (!(wall && !wall.piece && !wall.object && wall.distance < wide)) at.addScaledVector(go, dt * (tall < 6 ? 0.4 : 1.3));
        else way.negate();
        for (const f of funnels) {
          const u = f.material.uniforms;
          f.visible = true;
          f.position.copy(at);
          u.time.value = time * (f.userData.k < 1 ? 1.5 : 1); u.power.value = k; u.wide.value = wide * f.userData.k * (0.5 + 0.5 * k); u.tall.value = tall * (0.4 + 0.6 * k);
        }
        whirl.visible = true; whirl.position.copy(at);
        const u = whirl.material.uniforms;
        u.time.value = time; u.power.value = 0.42 * k; u.reach.value = wide * 1.15; u.tall.value = tall * 0.9; u.size.value = tall < 6 ? 0.12 : 0.34;
        if (Math.random() < dt * 22) sprite(at.clone().add(V(rand(-1, 1) * wide * 0.6, 0.3, rand(-1, 1) * wide * 0.6)), { color: 0x8a7f6d, size: wide * 0.35, grow: 2.6, life: 1.3, speed: 3, rise: 0.8, opacity: 0.35 * k });
        on.shake(0.2 * k);
        loop('wind', 0.9 * k, 0.8 + 0.3 * Math.sin(t * 2.1));
        const v = V(), centre = at.clone().addScaledVector(UP, tall * 0.35);
        for (const p of world.loose(centre, Math.max(reach, tall * 0.62))) {
          const x = p.pos.x - at.x, z = p.pos.z - at.z, h = THREE.MathUtils.clamp((p.pos.y - at.y) / tall, 0, 1), r = Math.max(0.3, Math.hypot(x, z)), wish = wide * (0.35 + 0.9 * h);
          if (r > reach || h >= 1) continue;
          const spin = 13 * Math.min(1, r / 1.2) * k, inwards = THREE.MathUtils.clamp((wish - r) * 3, -7, 7);
          v.set((-z / r) * spin + (x / r) * inwards, (h < 0.8 ? 6.5 : 1) * k, (x / r) * spin + (z / r) * inwards);
          world.drag(p, v, 1 - Math.exp(-dt * 5 * k));
        }
        if ((bite -= dt) <= 0) {
          bite = 0.12;
          const low = at.clone().addScaledVector(UP, rand(0.8, tall * 0.55));
          world.tear(low, reach * 0.62, 3, 1100, (p) => { const o = p.pos.clone().sub(at).setY(0).normalize(); return V(-o.z * 8, 5, o.x * 8); });
        }
        return t < LIFE;
      }, end() { for (const f of funnels) f.visible = false; whirl.visible = false; } });
    },

    float({ to, normal, big }) {
      replace('float');
      const at = to.clone().addScaledVector(normal, 0.6), ground = floorBelow(at).y, room = headroom(floorBelow(at)), REACH = (room < 5 ? 3 : 7) * big ** (room < 5 ? 0.3 : 0.7), LIFE = 6 + (big - 1) * 2, top = Math.min(5 * big ** 0.5, room * 0.6), dome = next(domes), token = (dome.userData.token = {});
      dome.visible = true;
      dome.position.copy(at);
      dome.material.uniforms.color.value.set(color.float);
      sigil(floorBelow(at), UP, REACH * 0.75, 'float', LIFE);
      sweep(120, 700, 1.2, 0.35, 'sine');
      let t = 0, bite = 0;
      start({ id: 'float', step(dt) {
        const world = on.world(), k = smooth(t, 0, 0.7);
        t += dt;
        if (dome.userData.token === token) { dome.scale.setScalar(REACH * k + 0.01); dome.material.uniforms.time.value = time; dome.material.uniforms.power.value = 0.75 + 0.15 * Math.sin(time * 4); }
        rising.visible = true; rising.position.copy(at);
        const u = rising.material.uniforms;
        u.time.value = time; u.power.value = k; u.reach.value = REACH * 0.95;
        on.glow(at.clone().addScaledVector(UP, 1), 16 * k, 0xd890ff);
        loop('float', 0.5 * k, 1 + 0.05 * Math.sin(t * 3));
        const v = V();
        for (const p of world.loose(at, REACH)) {
          const phase = (p.born0 ??= rand(0, 6.28)), wish = ground + top * (0.35 + 0.65 * Math.abs(Math.sin(phase * 3)));
          v.set(Math.sin(t * 0.8 + phase) * 0.7, THREE.MathUtils.clamp((wish - p.pos.y) * 1.4, -1.5, 3), Math.cos(t * 0.7 + phase) * 0.7);
          world.drag(p, v, 1 - Math.exp(-dt * 4));
          const now = p.body.linvel(); // half of what gravity adds this frame is given back, the drag does the rest
          p.body.setLinvel({ x: now.x, y: now.y + 9.81 * dt * 0.9, z: now.z }, true);
          p.prevSpeed = 0;
        }
        if ((bite -= dt) <= 0) { bite = 0.16; world.tear(at, REACH * 0.8, 3, 750, () => V(rand(-1, 1), 2.5, rand(-1, 1))); }
        if (t < LIFE) return true;
        // the weight comes back all at once
        for (const p of world.loose(at, REACH + 1)) p.body.setLinvel({ x: rand(-1, 1), y: -17, z: rand(-1, 1) }, true);
        on.shake(0.8);
        rumble(1);
        play('boom', { vol: 0.9, rate: 0.5, wet: 1 });
        burst(at, REACH * 1.5, color.float, 0.5, 2);
        blow(at, big, color.float);
        return false;
      }, end() { rising.visible = false; if (dome.userData.token === token) dome.visible = false; } });
    },

    shock({ eye, dir, big }) {
      // a gathered one shows further out: right at the eye its light would hide everything
      const from = eye.clone().addScaledVector(dir, 0.6), seen = eye.clone().addScaledVector(dir, 0.6 + (big - 1) * 5);
      burst(seen, 13 * big ** 0.5, color.shock, 0.55, 1.5);
      blow(eye.clone().addScaledVector(dir, 15), big, color.shock);
      wait(0.07, () => burst(seen, 9 * big ** 0.5, 0xffffff, 0.45, 0.7));
      on.world().gust(from, dir, 14 * big ** 0.6, 0.55 - (big - 1) * 0.2, 2600 * big ** 1.3, Math.round(160 * big ** 2));
      on.shake(0.85);
      play('boom', { vol: 1.1, rate: 0.85, wet: 1 });
      sweep(1200, 90, 0.5, 0.8);
      rumble(0.9);
      const floor = floorBelow(from);
      for (let i = 0; i < 16; i++) {
        const at = floor.clone().addScaledVector(dir.clone().setY(0).normalize().applyAxisAngle(UP, rand(-0.8, 0.8)), rand(1.5, 8));
        sprite(at.setY(floor.y + 0.25), { color: 0xb7aa94, size: rand(0.5, 1), grow: 3, life: rand(0.7, 1.4), speed: 3, rise: 0.6, opacity: 0.35 });
      }
    },
  };

  Object.assign(cast, newSpells({ on, add, burst, blow, shockwave, pillar, cloud, sigil, headroom, floorBelow, below, replace, comet, wait, start, ringMap, now: () => time }));
  Object.assign(cast, newSpells3({ on, add, burst, blow, shockwave, pillar, cloud, sigil, headroom, floorBelow, below, replace, wait, start, ringMap, now: () => time }));
  // the fusions of two elements: in the cast table, not in SPELLS (the bag and the book do not list them)
  Object.assign(cast, newFusions({ on, add, Band, jagged, burst, blow, shockwave, pillar, sigil, headroom, floorBelow, below, replace, wait, start, now: () => time }));

  const screen = new THREE.Vector2();
  return {
    /** What other magic may use. */
    fx: { blow, shockwave, pillar, burst },
    /** `hand`: where it leaves, `eye` and `dir`: where the caster looks. */
    cast(id, hand, eye, dir, big = 1) {
      const hit = on.world().raycast(eye.clone(), dir.clone(), true), far = 55;
      const to = hit && hit.distance < far ? hit.point : eye.clone().addScaledVector(dir, id === 'hole' || id === 'float' ? 16 : far);
      cast[id]({ hand, eye, dir, to, big, normal: hit && hit.distance < far ? hit.normal : UP.clone() });
    },
    update(dt) {
      time += dt;
      if (active.length) {
        const high = on.renderer.getDrawingBufferSize(screen).y;
        for (const m of [spiral, whirl, rising, mist]) m.material.uniforms.high.value = high;
        for (const [, head, tail] of looks) head.uniforms.time.value = tail.uniforms.time.value = time;
      }
      for (const w of later.splice(0)) if ((w.t -= dt) <= 0) w.run(); else later.push(w);
      const running = active;
      active = [];
      for (const e of running) if (!e.over) { if (e.step(dt)) active.push(e); else e.end(); }
    },
    /** Another level: nothing of the old one goes on. */
    clear() {
      later = [];
      const running = active;
      active = [];
      for (const e of running) e.end();
    },
    /** Show everything once so that its shaders are ready before the first cast. */
    warm(yes) { for (const m of all) m.visible = yes; },
    get busy() { return active.length + later.length; },
  };
}
