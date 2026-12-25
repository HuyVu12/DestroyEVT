// The third half of the spell book: a giant of rock, a tornado of fire, acid rain and the bomb. Shapes are made once and reused, like magic2.
// Every spell has layers of sound (windup, travel, impact, tail), a shake and a flash scaled by its charge, and at most three big flashes a second.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { play, rumble, sweep, loop } from './sound.js';
import { flameMaterial, moteMaterial, crackTexture, funnelMaterial, cloudSheetMaterial } from './spellshaders.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const glowing = (color, k, extra) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });
/** The way on along the ground, whatever the aim. */
const flatDir = (dir) => { const f = V(dir.x, 0, dir.z); return f.lengthSq() > 1e-6 ? f.normalize() : V(0, 0, 1); };
const easeOut = (x) => 1 - (1 - x) ** 3;

/** `on`, `add`, `burst`, `blow`, `shockwave`, `pillar`, `cloud`, `sigil`, `headroom`, `floorBelow`, `below`, `replace`, `wait`, `start`, `ringMap`, `now` come from magic.js. */
export function newSpells3({ on, add, burst, blow, shockwave, pillar, cloud, sigil, headroom, floorBelow, below, replace, wait, start, ringMap, now }) {
  const { sprite, chip } = on;
  const m4 = new THREE.Matrix4(), scl = V(), axis = V(), spin = new THREE.Quaternion();

  // Big flashes: at most three a second, so a crowd of casts never strobes. Small ones always pass.
  let lastBig = -9;
  const flash = (n) => { if (n > 0.8) { if (now() - lastBig < 0.34) return; lastBig = now(); } on.flare(n); };

  // ---------- golem ----------
  const stone = new THREE.IcosahedronGeometry(1, 2);
  {
    const p = stone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i), k = 0.8 + 0.2 * Math.sin(v.x * 5.1 + 1.3) * Math.sin(v.y * 4.3) + 0.1 * Math.sin(v.z * 9 + v.x * 2);
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    stone.computeVertexNormals();
  }
  const cracks = crackTexture();
  cracks.wrapS = cracks.wrapT = THREE.RepeatWrapping;
  const rock = new THREE.MeshStandardMaterial({ color: 0x3f3832, roughness: 0.94, flatShading: true, emissive: 0xff4a10, emissiveMap: cracks, emissiveIntensity: 2.2 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa030).multiplyScalar(4) });
  const golem = add(new THREE.Group());
  const body = new THREE.Group();
  golem.add(body);
  const hinge = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g); return g; };
  const arms = [-1, 1].map((s) => hinge(s * 1.25, 3.9));
  const legs = [-1, 1].map((s) => hinge(s * 0.6, 1.8));
  // every rock of one part goes into one merged mesh: few draw calls, and the lumps are kept for the crumble
  const owners = [body, ...arms, ...legs].map((pivot) => ({ pivot, geos: [], lumps: [] }));
  const stoneIn = (o, sx, sy, sz, x, y, z) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)));
    o.geos.push(stone.clone().applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), q, V(sx, sy, sz))));
    o.lumps.push({ at: V(x, y, z), r: Math.max(sx, sy, sz) });
  };
  // a limb of overlapping rocks from a to b: each sinks into the next, so no gap shows at any size
  const chainIn = (o, a, b, r) => {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / (0.5 * r)) + 1);
    for (let i = 0; i < n; i++) { const p = a.clone().lerp(b, n === 1 ? 0 : i / (n - 1)); stoneIn(o, r * rand(0.92, 1.08), r * rand(0.92, 1.12), r * rand(0.92, 1.08), p.x, p.y, p.z); }
  };
  const [torso, armL, armR, legL, legR] = owners;
  // torso: hips, a broad waist and chest, shoulders, neck and a big head
  chainIn(torso, V(-0.5, 1.8, 0), V(0.5, 1.8, 0), 0.85);
  chainIn(torso, V(0, 2.0, 0), V(0, 3.7, 0), 1.05);
  chainIn(torso, V(-0.9, 3.9, 0), V(0.9, 3.9, 0), 0.8);
  chainIn(torso, V(0, 3.7, 0), V(0, 4.5, 0.05), 0.65);
  stoneIn(torso, 0.8, 0.78, 0.8, 0, 5.2, 0.15);
  // arms: thick upper arm, forearm, a huge fist (positions are local to the shoulder)
  for (const a of [armL, armR]) { chainIn(a, V(0, 0, 0), V(0, -1.6, 0), 0.6); chainIn(a, V(0, -1.5, 0), V(0, -2.9, 0.1), 0.5); stoneIn(a, 0.95, 0.9, 0.95, 0, -3.5, 0.25); }
  // legs: thigh, shin, a broad foot (local to the hip)
  for (const l of [legL, legR]) { chainIn(l, V(0, 0, 0), V(0, -1.5, 0), 0.72); chainIn(l, V(0, -1.4, 0), V(0, -2.8, 0), 0.6); stoneIn(l, 0.85, 0.45, 1.25, 0, -3.05, 0.4); }
  for (const o of owners) o.pivot.add(new THREE.Mesh(mergeGeometries(o.geos), rock));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), eyeMat); e.position.set(s * 0.3, 5.35, 1.0); body.add(e); }
  golem.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(golem);
  const lift = -box.min.y, HEIGHT = box.max.y - box.min.y; // feet on the ground, height at scale 1
  body.position.y = lift;
  const CHUNKS = 96, rubble = add(new THREE.InstancedMesh(stone, rock, CHUNKS));
  rubble.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rubble.count = 0;
  const chunks = Array.from({ length: CHUNKS }, () => ({ on: false, p: V(), v: V(), spin: V(), s: 1, life: 0, landed: false, q: new THREE.Quaternion() }));
  const throwChunk = (p, v, s, life) => {
    const c = chunks.find((x) => !x.on);
    if (!c) return;
    Object.assign(c, { on: true, s, life, landed: false });
    c.p.copy(p); c.v.copy(v); c.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)); c.q.identity();
  };
  const rubbleStep = (dt, ground) => {
    let n = 0;
    for (const c of chunks) {
      if (!c.on) continue;
      c.life -= dt;
      if (c.life <= 0) { c.on = false; continue; }
      c.v.y -= 16 * dt;
      c.p.addScaledVector(c.v, dt);
      const floor = ground + c.s * 0.4;
      if (c.p.y < floor) {
        c.p.y = floor;
        if (!c.landed) { c.landed = true; for (let i = 0; i < 3; i++) chip(c.p, 0x8a7d6c, 0.05, rand(2, 6), 0.7, 0, 8); play('brick', { vol: 0.25, rate: rand(0.9, 1.3) }); }
        c.v.y *= -0.3; c.v.x *= 0.55; c.v.z *= 0.55; c.spin.multiplyScalar(0.6);
      }
      const w = c.spin.length();
      if (w > 1e-3) { axis.copy(c.spin).divideScalar(w); spin.setFromAxisAngle(axis, w * dt); c.q.premultiply(spin); }
      m4.compose(c.p, c.q, scl.setScalar(c.s * clamp(c.life / 0.7, 0, 1)));
      rubble.setMatrixAt(n++, m4);
    }
    rubble.count = n;
    rubble.visible = n > 0;
    rubble.instanceMatrix.needsUpdate = true;
  };

  // ---------- firenado ----------
  const funnel = new THREE.CylinderGeometry(1, 1, 1, 36, 24, true);
  // saturated red-orange outside, a yellow heart inside; dark smoke spreads over the top
  const flames = [[1, 0xff3a0a], [0.55, 0xff8a1a]].map(([k, c]) => { const m = add(new THREE.Mesh(funnel, flameMaterial(c))); m.userData.k = k; m.renderOrder = 2; return m; });
  const smoke = add(new THREE.Mesh(funnel, funnelMaterial()));
  smoke.material.uniforms.color.value.set(0x1f1915);
  smoke.renderOrder = 3;
  const emberSeeds = new Float32Array(360 * 3).map(() => Math.random());
  const embers = add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(emberSeeds, 3)), moteMaterial(1, new THREE.Color(2.4, 0.9, 0.3), 0.22)));
  const hearth = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowing(0xff7a2a, 2, { map: ringMap })));
  const screen = new THREE.Vector2();

  // ---------- acid ----------
  const DROPS = 240;
  // lime streaks, not additive (which turns them white where they overlap)
  const drops = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.75, 0.03), new THREE.MeshBasicMaterial({ color: 0xa6ff3a, transparent: true, depthWrite: false }), DROPS));
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.count = 0;
  const spare = Array.from({ length: DROPS }, () => ({ p: V(), v: 0 }));
  const falling = [];
  const puddle = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowing(0x7dff3a, 1, { map: ringMap })));
  // two sheets of dense cloud overhead, one lower and smaller, turning at their own pace
  const sheetGeo = new THREE.CircleGeometry(1, 48).rotateX(Math.PI / 2);
  const sheets = [0x173d12, 0x2d6b22].map((c) => add(new THREE.Mesh(sheetGeo, cloudSheetMaterial(c))));

  // ---------- nuke ----------
  const steel = new THREE.MeshStandardMaterial({ color: 0x6d756d, metalness: 0.75, roughness: 0.38, emissive: 0x2a0e00, emissiveIntensity: 0.6 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xc23a1e, metalness: 0.3, roughness: 0.5 });
  const bodyGeo = new THREE.CylinderGeometry(0.34, 0.34, 2.6, 28), noseGeo = new THREE.ConeGeometry(0.34, 0.9, 28).rotateX(Math.PI);
  const finGeo = new THREE.BoxGeometry(0.05, 0.8, 0.9), bandGeo = new THREE.TorusGeometry(0.345, 0.04, 8, 28).rotateX(Math.PI / 2);
  const bombs = [0, 1].map(() => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(bodyGeo, steel));
    const band = new THREE.Mesh(bandGeo, paint); band.position.y = 0.6; g.add(band);
    const nose = new THREE.Mesh(noseGeo, steel); nose.position.y = -1.75; g.add(nose);
    for (const a of [0, Math.PI / 2]) { const f = new THREE.Mesh(finGeo, steel); f.position.y = 1.6; f.rotation.y = a; g.add(f); }
    g.scale.setScalar(1.4);
    return add(g);
  });

  const spells = {
    /** A giant of rock rises where you aim, walks three steps and smashes down with both fists, then crumbles. */
    golem({ dir, to, big }) {
      replace('golem');
      const world = on.world(), dirF = flatDir(dir), at = floorBelow(to.clone()), ground = at.y, room = headroom(at);
      let sc = clamp(0.8 * big ** 0.55, 0.5, 2);
      if (room < HEIGHT * sc * 1.05) sc = Math.max(0.3, room / (HEIGHT * 1.05));
      const k = clamp((big - 1) / 2.55, 0, 1), H = HEIGHT * sc;
      const RISE = 1, WALK = 1.5, stride = 1.6 * sc, D = 3 * stride, reach = 1.9 * sc;
      const slams = big >= 2.9 ? [RISE + WALK + 0.5, RISE + WALK + 1.7] : [RISE + WALK + 0.5];
      const crumbleAt = slams[slams.length - 1] + 0.9;
      const stand0 = at.clone().addScaledVector(dirF, -(D + reach));
      golem.rotation.y = Math.atan2(dirF.x, dirF.z);
      golem.scale.setScalar(sc);
      golem.visible = true;
      const hit = [];
      let t = 0, crumbled = false, stride0 = 0;
      const mid = V(), tmp = V();

      sigil(at, UP, 3.2 * sc, 'golem', RISE + WALK + 0.5);
      // windup: a low drone under the ground, then a rising groan
      sweep(55, 36, RISE, 0.5 + 0.4 * k, 'sine');
      play('boom', { vol: 0.5, rate: 0.4, wet: 0.6, delay: 0.2 });
      play('brick', { vol: 0.7 + 0.5 * k, rate: 0.36, wet: 1 });
      rumble(0.5 + 0.5 * k);

      const footfall = (leg) => {
        golem.updateMatrixWorld(true);
        const foot = legs[leg].localToWorld(V(0, -3.05, 0.4));
        on.shake(0.2 + 0.2 * k);
        play('brick', { vol: 0.6 + 0.3 * k, rate: rand(0.5, 0.65), wet: 0.8 });
        world.tear(foot, 1.6 * sc, 4, 1e9, () => V(rand(-2, 2), rand(3, 6), rand(-2, 2)));
        for (let i = 0; i < 6; i++) sprite(foot.clone().setY(ground + 0.3), { color: 0xb3a58e, size: rand(0.8, 1.4) * sc, grow: 2.8, life: rand(0.8, 1.6), speed: 2.2, rise: 0.8, opacity: 0.45 });
      };
      const impact = (i) => {
        golem.updateMatrixWorld(true);
        const kk = i === 0 ? 1 : 0.6, fists = arms.map((a) => a.localToWorld(V(0, -3.5, 0.25)));
        mid.copy(fists[0]).add(fists[1]).multiplyScalar(0.5);
        mid.y = ground;
        for (const f of fists) world.explode(f, 0.5 * big ** 1.6 * kk);
        // the crack: a deep boom, a sharp crack on top, and a tail of rumble
        on.shake((0.5 + 0.6 * k) * kk);
        flash(0.25 + 0.5 * k * kk);
        play('boom', { vol: 1.2 * kk, rate: 0.5, wet: 1 });
        play('bazooka', { vol: 0.5 * kk, rate: 0.7 });
        sweep(140, 30, 1.2, 0.7 * kk, 'sine');
        rumble(kk);
        blow(mid.clone().setY(ground + 0.8 * sc), i === 0 ? big : big * 0.6, 0xb9a585);
        shockwave(mid, 12 * sc * kk, 0xd4bb92, 0.6);
        wait(0.1, () => shockwave(mid, 8 * sc * kk, 0xffffff, 0.4));
        world.tear(mid.clone(), 3.4 * sc * kk, 10, 1e9, (p) => { const o = p.pos.clone().sub(mid); o.y = 0; const d = Math.max(0.4, o.length()); return V((o.x / d) * 6 * kk, 4 + rand(0, 4), (o.z / d) * 6 * kk); });
        world.gust(mid.clone().setY(ground + 1), UP, 9 * sc, -2, 1900 * big * kk, 50);
        for (const f of fists) for (let c = 0; c < 4; c++) throwChunk(f, V(rand(-3, 3), rand(3, 8), rand(-3, 3)), 0.3 * sc * rand(0.6, 1.2), 1.6);
        for (let c = 0; c < 14; c++) { const a = rand(0, 6.28), r = rand(1, 8) * sc * kk; sprite(V(mid.x + Math.cos(a) * r, ground + 0.3, mid.z + Math.sin(a) * r), { color: 0xb3a58e, size: rand(0.8, 1.6) * sc, grow: 3.2, life: rand(1, 2), speed: 2.4, rise: 0.5, opacity: 0.4 }); }
      };
      const armAt = (t) => {
        for (const a of slams) {
          if (t < a - 0.5) continue;
          if (t < a) return lerp(0.12, 2.9, smooth(t, a - 0.5, a));
          if (t < a + 0.22) return lerp(2.9, 5.0, ((t - a) / 0.22) ** 2);
          if (t < a + 0.6) return lerp(5.0, 0.12, smooth(t, a + 0.22, a + 0.6));
        }
        return 0.12;
      };
      const crumble = () => {
        golem.updateMatrixWorld(true);
        const c0 = golem.getWorldPosition(V()).setY(ground + H * 0.5);
        golem.visible = false;
        for (const o of owners) for (const l of o.lumps) {
          const p = o.pivot.localToWorld(l.at.clone()), s = l.r * sc * 0.42;
          throwChunk(p.clone(), p.clone().sub(c0).multiplyScalar(0.7).add(V(rand(-1, 1), rand(1, 4), rand(-1, 1))), s * rand(0.7, 1.1), 2.6);
        }
        play('boom', { vol: 0.7, rate: 0.7, wet: 1 });
        rumble(0.6);
        on.shake(0.5 * (0.5 + k));
        for (let c = 0; c < 16; c++) sprite(V(c0.x + rand(-3, 3) * sc, ground + 0.6, c0.z + rand(-3, 3) * sc), { color: 0x9d9182, size: rand(1.2, 2.2) * sc, grow: 3, life: rand(1.5, 2.6), speed: 1.4, rise: 0.8, opacity: 0.4 });
      };

      start({ id: 'golem', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        rubbleStep(dt, ground);
        if (crumbled) return chunks.some((c) => c.on);
        if (t >= crumbleAt) { crumbled = true; crumble(); return chunks.some((c) => c.on); }
        const rise = easeOut(clamp(t / RISE, 0, 1)), w = clamp((t - RISE) / WALK, 0, 1), walking = t > RISE && w < 1, gait = w * 3 * Math.PI;
        golem.position.copy(stand0).addScaledVector(dirF, D * w);
        golem.position.y = ground - (1 - rise) * H * 0.95;
        const swing = walking ? Math.sin(gait) : 0;
        legs[0].rotation.x = 0.5 * swing;
        legs[1].rotation.x = -0.5 * swing;
        const strike = Math.floor(gait / Math.PI);
        while (stride0 < strike) { stride0++; footfall(stride0 % 2); }
        const arm = armAt(t);
        arms[0].rotation.x = arms[1].rotation.x = arm;
        slams.forEach((a, i) => { if (!hit[i] && t >= a + 0.22) { hit[i] = true; impact(i); } });
        if (t < RISE + 0.6) on.glow(tmp.copy(golem.position).setY(ground + 1.5), 30 * sc * rise, 0xff7a2a);
        on.glow(tmp.copy(golem.position).setY(ground + H * 0.6), 18 * sc * (walking ? 1 : 0.3), 0xff7a2a);
        if (walking) loop('pull', 0.4, 0.6);
        return true;
      }, end() {
        golem.visible = false;
        for (const c of chunks) c.on = false;
        rubble.count = 0;
        rubble.visible = false;
      } });
    },

    /** A tall spinning column of fire that wanders, sucks up what is loose, burns it and throws it out at the top. */
    firenado({ dir, to, big }) {
      replace('firenado');
      const world = on.world(), at = floorBelow(to.clone()), room = headroom(at);
      const tall = clamp(Math.min(12 * big ** 0.6, room * 0.85), 2.5, 20), wide = (tall < 6 ? 0.9 : 2.6) * big ** 0.5, reach = (tall < 6 ? 2.8 : 5.6) * big ** 0.5;
      const LIFE = 9 + 2 * (big - 1), k0 = clamp((big - 1) / 2.55, 0, 1);
      let heading = Math.atan2(dir.x, dir.z), t = 0, bite = 0, throwAt = 1.4, scorchAt = 0, igniteAt = 0.6, groundAt = 0;
      const go = V(), v = V(), centre = V(), spot = V();
      // the start: a burst, a rush of wind, then the roar of the column
      burst(at.clone().addScaledVector(UP, 0.6), 4 * big ** 0.5 + 1, 0xff5a1a, 0.5, 1.6);
      on.shake(0.4 + 0.5 * k0);
      play('boom', { vol: 0.6 + 0.5 * k0, rate: 0.9, wet: 1 });
      sweep(180, 600, 1.2, 0.5, 'sawtooth');
      sweep(420, 90, 2.4, 0.3 + 0.3 * k0, 'noise');
      start({ id: 'firenado', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const k = smooth(t, 0, 0.9) * (1 - smooth(t, LIFE - 1.2, LIFE));
        heading += dt * (0.55 * Math.sin(t * 0.7) + 0.22 * Math.sin(t * 2.3));
        go.set(Math.sin(heading), 0, Math.cos(heading));
        const wall = world.raycast(at.clone().addScaledVector(UP, 0.6), go.clone(), true);
        if (wall && !wall.piece && !wall.object && wall.distance < wide * 1.4) heading += 1.2;
        else at.addScaledVector(go, dt * 2.6 * big ** 0.2 * (0.4 + 0.6 * k));
        if ((groundAt -= dt) <= 0) { groundAt = 0.25; at.y = floorBelow(at).y; }
        for (const f of flames) {
          const u = f.material.uniforms;
          f.visible = true;
          f.position.copy(at);
          u.time.value = now(); u.wide.value = wide * f.userData.k * (0.5 + 0.5 * k); u.tall.value = tall * (0.45 + 0.55 * k); u.power.value = k;
        }
        // dark smoke over the top half of the column, thicker where it turns
        smoke.visible = k > 0.05;
        smoke.position.copy(at).addScaledVector(UP, tall * 0.42);
        const su = smoke.material.uniforms;
        su.time.value = now(); su.wide.value = wide * 1.5 * (0.5 + 0.5 * k); su.tall.value = tall * 0.62; su.power.value = 0.9 * k;
        hearth.visible = true;
        hearth.position.copy(at).y += 0.05;
        hearth.scale.setScalar(wide * 1.6 * (0.8 + 0.2 * k));
        hearth.material.color.set(0xff5a1a).multiplyScalar(2 * k);
        embers.visible = true;
        embers.position.copy(at);
        const eu = embers.material.uniforms;
        eu.time.value = now(); eu.power.value = k; eu.reach.value = wide * 1.3; eu.tall.value = tall; on.renderer.getDrawingBufferSize(screen); eu.high.value = screen.y;
        centre.copy(at).addScaledVector(UP, tall * 0.4);
        for (const p of world.loose(centre, Math.max(reach, tall * 0.6), 60)) {
          const x = p.pos.x - at.x, z = p.pos.z - at.z, h = clamp((p.pos.y - at.y) / tall, 0, 1), r = Math.max(0.4, Math.hypot(x, z));
          if (r > reach * 1.1 || p.pos.y > at.y + tall) continue;
          if (h > 0.8) v.set((x / r) * 16 * big ** 0.3, 5, (z / r) * 16 * big ** 0.3); // the top throws it out
          else {
            const spinV = 14 * Math.min(1, r / 1.2) * k, inward = clamp((wide * (0.35 + 0.9 * h) - r) * 3, -7, 7);
            v.set((-z / r) * spinV + (x / r) * inward, 7 * k, (x / r) * spinV + (z / r) * inward);
          }
          world.drag(p, v, 1 - Math.exp(-dt * 5 * k));
          if (Math.random() < dt * 6) chip(p.pos, 0xff6a1a, 0.035, 1.5, 0.6, 5, -1); // burns as it turns
        }
        if ((bite -= dt) <= 0) {
          bite = 0.15;
          const low = V(at.x, at.y + rand(0.4, tall * 0.4), at.z);
          world.tear(low, reach * 0.55, 3, 1e9, (p) => { const o = p.pos.clone().sub(at).setY(0); const d = Math.max(0.5, o.length()); return V((o.x / d) * 8, 5, (o.z / d) * 8); });
        }
        if (Math.random() < dt * 50 * k) {
          const a = rand(0, 6.28), r = wide * rand(0.2, 1.1);
          sprite(spot.set(at.x + Math.cos(a) * r, at.y + rand(0.2, tall * 0.9), at.z + Math.sin(a) * r), { color: 0xff4a0c, size: rand(0.5, 1.1) * wide * 0.5, grow: 1.4, life: rand(0.4, 0.9), speed: 1.2, rise: 2.4, opacity: 0.85 });
        }
        if ((throwAt -= dt) <= 0) { // a pulse of wind out of the top
          throwAt = 1.5;
          world.gust(V(at.x, at.y + tall * 0.75, at.z), UP, reach * 0.9, -2, 900 * big, 40);
          burst(V(at.x, at.y + tall * 0.75, at.z), 2.2 * big ** 0.3, 0xff4a10, 0.3, 0.7);
          play('swing', { vol: 0.5, rate: 0.6 });
          flash(0.3);
          on.shake(0.3 * k);
        }
        if ((scorchAt -= dt) <= 0) { scorchAt = 2.2; on.scorch(at, UP, wide * 1.3); }
        if ((igniteAt -= dt) <= 0) { igniteAt = 2.5; on.ignite(at, 3 + big); }
        on.glow(centre, 40 * k * big ** 0.3, 0xff5a1a);
        loop('wind', 0.9 * k, 1.25);
        loop('pull', 0.4 * k, 1.7);
        on.shake(0.22 * k);
        return t < LIFE;
      }, end() {
        for (const f of flames) f.visible = false;
        smoke.visible = false;
        embers.visible = false;
        hearth.visible = false;
        if (on.world() === world) world.gust(V(at.x, at.y + tall * 0.5, at.z), UP, reach, -2, 1200 * big, 40);
      } });
    },

    /** Green cloud overhead: glowing drops fall, what lies below fizzes and breaks apart. */
    acid({ to, normal, big }) {
      replace('acid');
      const world = on.world(), inside = on.indoors(), at = below(to, normal), ground = at.y, room = headroom(at);
      const k0 = clamp((big - 1) / 2.55, 0, 1);
      const R = (inside ? 2.4 : 5.5) * big ** 0.5, H = inside ? Math.max(1.6, Math.min(4.5, room - 0.5)) : 5 + 1.5 * (big - 1), LIFE = 7 + 2 * (big - 1);
      let t = 0, bite = 0, bubble = 0, rain = 0;
      const p = V();
      sigil(at, UP, R * 1.1, 'acid', 2.4);
      puddle.position.set(at.x, ground + 0.04, at.z);
      // the start: a hiss and a rising whine as the cloud forms
      play('glass', { vol: 0.5 + 0.3 * k0, rate: 0.5, wet: 1 });
      sweep(2600, 1400, 1.4, 0.2 + 0.2 * k0, 'noise');
      flash(0.2 + 0.3 * k0);
      start({ id: 'acid', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const k = smooth(t, 0, 0.8) * (1 - smooth(t, LIFE - 1.4, LIFE));
        puddle.visible = true;
        puddle.scale.setScalar(R * (0.9 + 0.1 * Math.sin(now() * 5)));
        puddle.material.color.set(0x7dff3a).multiplyScalar(0.8 * k);
        sheets.forEach((s, i) => {
          s.visible = true;
          const lower = i === 0 ? 0 : 1.6;
          s.position.set(at.x, ground + H - lower, at.z);
          s.scale.setScalar(R * (i ? 1.2 : 1.7));
          s.material.uniforms.time.value = now() + i * 3.7;
          s.material.uniforms.power.value = k;
        });
        rain = Math.min(rain + dt * 90 * k * big ** 0.4, 2);
        while (rain >= 1 && spare.length) {
          rain -= 1;
          const d = spare.pop(), a = rand(0, 6.28), r = R * Math.sqrt(Math.random());
          d.p.set(at.x + Math.cos(a) * r, ground + H - 1.2, at.z + Math.sin(a) * r);
          d.v = rand(12, 16);
          falling.push(d);
        }
        for (let i = falling.length - 1; i >= 0; i--) {
          const d = falling[i];
          d.p.y -= d.v * dt;
          if (d.p.y > ground + 0.05) continue;
          const last = falling.pop();
          if (i < falling.length) falling[i] = last;
          spare.push(d);
          // where a drop lands: a lime fizz, and a little dark smoke
          sprite(p.set(d.p.x, ground + 0.15, d.p.z), { color: 0x9dff4a, size: 0.5 * big ** 0.3, grow: 2.0, life: 0.4, speed: 0.6, rise: 0.4, opacity: 0.8 });
          if (Math.random() < 0.4) sprite(p.set(d.p.x, ground + 0.3, d.p.z), { color: 0x1f3d16, size: 0.7 * big ** 0.3, grow: 2.2, life: 1.0, speed: 0.5, rise: 0.9, opacity: 0.5 });
          if (Math.random() < 0.3) chip(p.clone(), 0xa6ff4a, 0.03, 2, 0.5, 0, -1);
        }
        let n = 0;
        for (const d of falling) { m4.makeTranslation(d.p.x, d.p.y, d.p.z); drops.setMatrixAt(n++, m4); }
        drops.count = n;
        drops.instanceMatrix.needsUpdate = true;
        drops.visible = true;
        if ((bite -= dt) <= 0 && k > 0.2) { // what lies below breaks, slowly
          bite = 0.22;
          for (let i = 0; i < 2; i++) {
            const a = rand(0, 6.28), r = R * Math.sqrt(Math.random()) * 0.9;
            world.tear(V(at.x + Math.cos(a) * r, ground + 0.6, at.z + Math.sin(a) * r), 1.4 + 0.3 * big, 3, 4500, () => V(rand(-1, 1), rand(1, 3), rand(-1, 1)));
          }
        }
        if ((bubble -= dt) <= 0) { // fizz rising where things break
          bubble = 0.07;
          const a = rand(0, 6.28), r = R * Math.sqrt(Math.random());
          const q = V(at.x + Math.cos(a) * r, ground + 0.2, at.z + Math.sin(a) * r);
          sprite(q, { color: 0xc6ff6a, size: rand(0.18, 0.34) * big ** 0.3, grow: 1.3, life: rand(0.5, 0.9), speed: 0.2, rise: 1.1, opacity: 0.8 });
          if (Math.random() < 0.5) chip(q, 0x9dff4a, 0.02, 1.2, 0.6, 0, -2);
        }
        if (Math.random() < dt * 2) play('glass', { vol: 0.12 + 0.08 * k0, rate: rand(2.2, 2.8), wet: 0.5 });
        on.glow(V(at.x, ground + H * 0.6, at.z), 30 * k * big ** 0.3, 0x9dff4a);
        loop('wind', 0.25 * k, 2.2);
        on.shake(0.12 * k);
        return t < LIFE || falling.length > 0;
      }, end() {
        puddle.visible = false;
        for (const s of sheets) s.visible = false;
        drops.visible = false;
        drops.count = 0;
        for (const d of falling) spare.push(d);
        falling.length = 0;
      } });
    },

    /** A falling bomb, a blinding flash, a shockwave ring and a mushroom cloud. Charge makes the blast wider and louder. */
    nuke({ to, normal, big }) {
      const world = on.world(), inside = on.indoors(), at = below(to, normal), ground = at.y;
      const sc = (inside ? 0.45 : 1) * big ** 0.75, k = clamp((big - 1) / 2.55, 0, 1);
      const FALL = 58, G = 24, T = Math.sqrt((2 * FALL) / G);
      const bomb = bombs.find((b) => !b.visible) || bombs[0];
      bomb.visible = true;
      bomb.position.set(at.x, ground + FALL, at.z);
      sigil(at, UP, (inside ? 2.2 : 5.5) * sc, 'nuke', T + 0.3);
      sweep(2600, 300, T, 0.45, 'sine'); // the whistle of the fall
      play('swing', { vol: 0.4, rate: 0.4, delay: T * 0.6 });
      let t = 0, boomed = false, trail = 0, stalk = 0, stem = false;
      const p = V(), tnt = 9 * big ** 1.6 * (inside ? 0.4 : 1);

      const boom = () => {
        // the flash whites out the picture, the fireball rises, the ring runs out
        flash(inside ? 1.1 : 1.6 + 0.6 * k);
        on.freeze(0.1 + 0.08 * k);
        on.shake(1.2 + 0.4 * k);
        rumble(1.8);
        burst(V(at.x, ground + 1.5, at.z), 24 * sc, 0xffffff, 0.45, 3.4);
        burst(V(at.x, ground + 2, at.z), 13 * sc, 0xffb050, 1.2, 2.3);
        shockwave(at, 56 * sc, 0xffe6b8, 0.9);
        wait(0.12, () => shockwave(at, 40 * sc, 0xffffff, 0.5));
        wait(0.4, () => shockwave(at, 80 * sc, 0xffa050, 1.5));
        on.explode(V(at.x, ground + 0.5, at.z), tnt);
        for (let i = 1; i <= 4; i++) wait(0.05 * i, () => { const a = rand(0, 6.28), r = 4 * sc * i; world.explode(V(at.x + Math.cos(a) * r, ground + 0.5, at.z + Math.sin(a) * r), tnt * (1 - i * 0.16)); });
        world.gust(V(at.x, ground + 1.2, at.z), UP, 36 * sc, -2, 5200 * big ** 1.2, 120);
        world.tear(V(at.x, ground + 0.5, at.z), 11 * sc, 36, 1e9, (q) => { const o = q.pos.clone().sub(at).setY(0), d = Math.max(1, o.length()); return V((o.x / d) * 9, 7, (o.z / d) * 9); });
        on.scorch(V(at.x, ground, at.z), UP, 7 * sc);
        for (let i = 0; i < 36; i++) chip(V(at.x + rand(-3, 3) * sc, ground + rand(0, 3) * sc, at.z + rand(-3, 3) * sc), i % 3 ? 0xffb347 : 0xfff2c0, 0.04, rand(8, 26), rand(0.5, 1.6), 6, 9);
        for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = (2 + rand(0, 3)) * sc; sprite(V(at.x + Math.cos(a) * r, ground + 0.35, at.z + Math.sin(a) * r), { color: 0xb3a58e, size: rand(0.8, 1.5) * sc, grow: 3.2, life: rand(1, 2), speed: 2.4, rise: 0.5, opacity: 0.4 }); }
        play('boom', { vol: 1.7, rate: 0.3, wet: 1 });
        play('bazooka', { vol: 0.8, rate: 0.5 });
        sweep(90, 18, 2.4, 1.0, 'sine');
        sweep(4000, 160, 0.7, 0.6);
        for (let i = 0; i < 4; i++) wait(0.05 + 0.3 * i, () => on.ignite(V(at.x + rand(-2, 2) * sc, ground, at.z + rand(-2, 2) * sc), 5));
      };

      start({ id: 'nuke', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        if (t < T) {
          const y = Math.max(0, FALL - 0.5 * G * t * t); // falls faster and faster
          bomb.position.set(at.x, ground + y, at.z);
          if ((trail -= dt) <= 0) {
            trail = 0.04;
            sprite(p.set(at.x, ground + y + 2.4 * 1.4, at.z), { color: 0xffd08a, size: 1.2 * sc, grow: 2.5, life: 0.7, speed: 0.6, rise: 1.2, glow: 1.6, opacity: 0.6 });
            sprite(p.set(at.x + rand(-0.4, 0.4), ground + y + 4, at.z + rand(-0.4, 0.4)), { color: 0x6a6158, size: 2.2 * sc, grow: 2.8, life: 2.2, speed: 0.5, rise: 1.8, opacity: 0.35, keep: true });
          }
          return true;
        }
        if (!boomed) { boomed = true; bomb.visible = false; boom(); }
        const since = t - T;
        if (!inside && since > 0.25 && since < 3.8) {
          if (!stem) { stem = true; cloud(at.clone(), 9 * sc, 24 * sc, 4.4); pillar(at.clone(), 18 * sc, 3.4 * sc, 0xffb050, 1.4); }
          if ((stalk -= dt) <= 0) {
            stalk = 0.1;
            sprite(p.set(at.x + rand(-1, 1) * 2.4 * sc, ground + rand(0, 14 * sc * Math.min(1, since / 2.5)), at.z + rand(-1, 1) * 2.4 * sc), { color: 0x4a4038, size: rand(2.2, 3.4) * sc, grow: 2.4, life: 3.2, speed: 0.6, rise: 1.6, opacity: 0.4, keep: true });
          }
        }
        if (since < 1.2) on.glow(V(at.x, ground + 2, at.z), 380 * (1 - smooth(since, 0, 1.2)) * (0.6 + 0.4 * k), 0xffd6a0);
        return t < T + 5;
      }, end() {
        bomb.visible = false;
      } });
    },
  };

  return spells;
}
