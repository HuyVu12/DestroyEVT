// The second half of the spell book. Built on the parts magic.js hands over (`kit`); shapes are made once and reused.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { play, rumble, sweep, loop } from './sound.js';
import { columnMaterial, waterMaterial, lavaMaterial, crackTexture, domeMaterial } from './spellshaders.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const smooth = THREE.MathUtils.smoothstep;
const glowing = (color, k, extra) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });

export function newSpells({ on, add, burst, blow, shockwave, pillar, cloud, sigil, headroom, floorBelow, below, replace, comet, wait, start, now, ringMap }) {
  const { sprite, chip } = on;
  const flat = (dir) => dir.clone().setY(0).normalize();

  // ---------- shapes ----------
  // a column of light: a hot core in a wider shell
  const tube = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
  const column = [[0xffa82a, 1], [0xffe9b0, 0.4]].map(([tint, k]) => { const m = add(new THREE.Mesh(tube, columnMaterial(tint))); m.userData.k = k; return m; });
  const spot = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowing(0xffd27a, 3, { map: ringMap })));
  // cracks in the ground, dark with fire underneath
  const cracks = crackTexture(), plate = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const split = add(new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ map: cracks, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 })));
  const magma = add(new THREE.Mesh(plate, glowing(0xff6a1a, 1, { map: cracks, polygonOffset: true, polygonOffsetFactor: -8 })));
  // a wall of water, its crest curling forward
  const sheet = new THREE.PlaneGeometry(1, 1, 48, 16);
  {
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), v = p.getY(i) + 0.5, side = 1 - (2 * Math.abs(x)) ** 12;
      p.setXYZ(i, x, Math.sin(v * Math.PI * 0.62) * 1.07 * side, (v * v * 0.75 - (1 - v) * 0.5) * side);
    }
    sheet.computeVertexNormals();
  }
  const water = add(new THREE.Mesh(sheet, waterMaterial()));
  water.renderOrder = 2;
  // the dragon: head with jaws, horns and eyes, and a body of scales that follows it
  const fire = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const hide = (() => { // rows of overlapping plates: dark in the middle, fire at their rims
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d');
    g.fillStyle = '#ffb060';
    g.fillRect(0, 0, 256, 256);
    for (let row = -1; row <= 9; row++) for (let col = -1; col <= 9; col++) {
      const x = col * 32 + (row % 2 ? 16 : 0), y = row * 28, shade = g.createRadialGradient(x, y - 4, 2, x, y, 24);
      shade.addColorStop(0, '#1c0602');
      shade.addColorStop(0.7, '#5a1404');
      shade.addColorStop(1, '#e8641c');
      g.fillStyle = shade;
      g.beginPath();
      g.moveTo(x - 17, y - 8);
      g.quadraticCurveTo(x - 15, y + 17, x, y + 24);
      g.quadraticCurveTo(x + 15, y + 17, x + 17, y - 8);
      g.quadraticCurveTo(x, y - 18, x - 17, y - 8);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const scaly = (glow) => new THREE.MeshStandardMaterial({ color: 0xc0583a, map: hide, emissive: 0xff5a10, emissiveMap: hide, emissiveIntensity: glow * 1.7, roughness: 0.45, metalness: 0.35 });
  const head = new THREE.Group(), skin = scaly(0.75), bright = fire(0xffc04a, 2.4);
  {
    const part = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); head.add(m); return m; };
    part(new THREE.SphereGeometry(0.5, 20, 14), skin, 0, 0.05, 0).scale.set(0.9, 0.75, 1.1);
    part(new THREE.ConeGeometry(0.34, 0.95, 16), skin, 0, 0.1, 0.78, Math.PI / 2);
    part(new THREE.ConeGeometry(0.25, 0.8, 14), skin, 0, -0.3, 0.62, Math.PI / 2 + 0.3);
    part(new THREE.ConeGeometry(0.16, 0.5, 6), bright, 0, -0.12, 0.6, Math.PI / 2); // the glow in its throat
    for (const s of [-1, 1]) {
      part(new THREE.ConeGeometry(0.11, 0.95, 5), bright, s * 0.3, 0.45, -0.45, -1.05, -s * 0.25);
      part(new THREE.ConeGeometry(0.07, 0.6, 5), bright, s * 0.45, 0.15, -0.3, -1.25, -s * 0.7);
      part(new THREE.SphereGeometry(0.055, 10, 8), fire(0xffc020, 6), s * 0.26, 0.24, 0.42);
      for (let k = 0; k < 4; k++) part(new THREE.ConeGeometry(0.035, 0.16, 4), fire(0xfff1d0, 4), s * (0.19 - k * 0.028), -0.07, 0.55 + k * 0.18, Math.PI);
    }
  }
  add(head);
  const SCALES = 46;
  const scale = mergeGeometries([new THREE.SphereGeometry(0.34, 12, 9).scale(1, 0.92, 1.3), new THREE.ConeGeometry(0.09, 0.5, 6).translate(0, 0.45, 0).rotateX(-0.5).toNonIndexed()].map((g) => (g.index ? g.toNonIndexed() : g)));
  const body = add(new THREE.InstancedMesh(scale, scaly(1.15), SCALES));
  // a hammer of the gods: gold light with bright edges, held at the end of its haft
  const giant = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xffc14a, metalness: 1, roughness: 0.22, emissive: 0x552a00, transparent: true }), edge = new THREE.LineBasicMaterial({ color: new THREE.Color(0xffe9a8).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  {
    const part = (geo, y, z = 0) => { const m = new THREE.Mesh(geo, gold), l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edge); m.position.set(0, y, z); l.position.copy(m.position); giant.add(m, l); };
    part(new THREE.CylinderGeometry(0.22, 0.26, 7, 12), 3.5);
    part(new THREE.BoxGeometry(2, 2, 3.4), 7.6);
    for (const s of [-1, 1]) { part(new THREE.BoxGeometry(2.3, 2.3, 0.4), 7.6, s * 1.75); part(new THREE.BoxGeometry(1.4, 1.4, 0.35), 7.6, s * 2.1); }
    part(new THREE.OctahedronGeometry(0.5), -0.3);
    part(new THREE.TorusGeometry(0.42, 0.1, 8, 20), 6.4);
  }
  add(giant);
  // swords of light
  const SWORDS = 100;
  const blade = mergeGeometries([
    new THREE.ConeGeometry(0.085, 1.05, 4).rotateX(Math.PI).translate(0, 0.5, 0).scale(1, 1, 0.28),
    new THREE.BoxGeometry(0.38, 0.06, 0.07).translate(0, 1.06, 0),
    new THREE.CylinderGeometry(0.028, 0.028, 0.28, 8).translate(0, 1.23, 0),
    new THREE.OctahedronGeometry(0.06).translate(0, 1.41, 0),
  ].map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { g.deleteAttribute('uv'); return g; }));
  const rain = add(new THREE.InstancedMesh(blade, glowing(0x55c8ff, 1.7), SWORDS));
  // a volcano that grows out of the ground
  const cone = new THREE.CylinderGeometry(0.42, 1.5, 1, 14, 3, true).translate(0, 0.5, 0);
  {
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.22 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 5 + p.getY(i) * 7); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
    cone.computeVertexNormals();
  }
  const mount = add(new THREE.Mesh(cone, new THREE.MeshStandardMaterial({ color: 0x4a3a32, roughness: 1, flatShading: true, side: THREE.DoubleSide })));
  const veins = add(new THREE.Mesh(cone, lavaMaterial()));
  veins.renderOrder = 1;
  const lava = add(new THREE.Mesh(plate, glowing(0xff5a10, 3.5, { map: ringMap })));
  const bombGeo = new THREE.IcosahedronGeometry(1, 0), bombs = Array.from({ length: 40 }, () => add(new THREE.Mesh(bombGeo, fire(0xff6a14, 3))));
  // the star before it bursts, and the sphere in which time stands
  const star = add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), fire(0xfff4dc, 6)));
  const halo = add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), domeMaterial(0xffc070)));
  const frozen = add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), domeMaterial(0x9fd0ff)));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), size = V(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  return {
    /** A shaft of light from the sky that goes where you look, and burns through what it passes. */
    ray({ to, normal, big }) {
      replace('ray');
      const at = below(to, normal), inside = on.indoors(), R = (inside ? 0.35 : 0.85) * big ** 1.1, LIFE = 3.5 * big ** 0.5;
      sigil(at, UP, R * 3, 'ray', 0.9);
      sweep(5000, 500, 0.8, 0.5);
      sweep(220, 880, 0.9, 0.3, 'sine');
      let t = 0, bite = 0, mark = 0, landed = false;
      start({ id: 'ray', step(dt) {
        const world = on.world();
        t += dt;
        const k = smooth(t, 0.45, 0.7) * (1 - smooth(t, LIFE - 0.4, LIFE));
        const goal = floorBelow(on.aim().clone(), 0.6), go = goal.sub(at).setY(0), far = go.length();
        if (far > 0.05) at.addScaledVector(go.divideScalar(far), Math.min(far, dt * 6.5));
        at.y += (floorBelow(at.clone(), 1.2).y - at.y) * Math.min(1, dt * 8);
        const tall = Math.max(2.4, Math.min(60, headroom(at)));
        for (const c of column) {
          c.visible = true;
          c.position.copy(at);
          const thin = t < 0.45 ? 0.08 : 0.08 + 0.92 * k; // a thread of light first
          c.scale.set(R * c.userData.k * thin * (1 + 0.07 * Math.sin(now() * 31)), tall, R * c.userData.k * thin);
          c.material.uniforms.time.value = now();
          c.material.uniforms.power.value = t < 0.45 ? 0.7 : Math.max(0.05, k);
        }
        spot.visible = true;
        spot.position.copy(at).y += 0.06;
        spot.scale.setScalar(R * (2 + 0.3 * Math.sin(now() * 17)) * Math.max(0.1, k));
        if (k <= 0.05) return t < LIFE;
        if (!landed) { landed = true; burst(at, R * 4, 0xffe2a0, 0.4, 2); shockwave(at, R * 7, 0xffd27a); on.flare(0.5); on.freeze(0.05); play('boom', { vol: 1.2, rate: 0.8, wet: 1 }); }
        on.glow(at.clone().addScaledVector(UP, 1.5), 90 * k * big, 0xffd88a);
        on.shake(0.35 * k * Math.min(1, big / 1.6));
        loop('laser', 0.8 * k, 0.35);
        loop('wind', 0.5 * k, 1.4);
        for (let i = 0; i < 3; i++) chip(at.clone().add(V(rand(-R, R), 0.1, rand(-R, R))), i ? 0xffd27a : 0xffffff, 0.02, rand(3, 9), rand(0.3, 0.8), 7, 6);
        if (Math.random() < dt * 14) sprite(at.clone().add(V(rand(-R, R), 0.3, rand(-R, R))), { color: 0x6a625a, size: R, grow: 3, life: 1.6, speed: 1.2, rise: 1.8, opacity: 0.4 });
        if (big > 1.5 && !inside && Math.random() < dt * 9 * (big - 1)) {
          const a = rand(0, 6.3), near = floorBelow(at.clone().add(V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(R * rand(1.6, 4))), 1.5);
          pillar(near, 45, R * rand(0.22, 0.4), 0xffdc90, 0.45);
          shockwave(near, R * 1.8, 0xffd27a, 0.4);
          wait(0.1, () => on.explode(near, 0.25 * big));
        }
        if ((bite -= dt) <= 0) {
          bite = 0.11;
          const h = at.clone().addScaledVector(UP, rand(0.3, Math.min(tall, 9)));
          world.tear(h, R * 1.6, 5, 1e9, () => V(rand(-4, 4), rand(-2, 4), rand(-4, 4)));
          world.explode(at.clone().addScaledVector(UP, rand(0.2, 2)), 0.05 * big ** 2);
        }
        if ((mark -= dt) <= 0) {
          mark = 0.16;
          const hit = world.raycast(at.clone().addScaledVector(UP, 0.8), DOWN.clone(), true);
          if (hit && !hit.piece) on.scorch(hit.point, hit.normal, R * 0.9);
          if (Math.random() < 0.3) on.ignite(at, 4);
        }
        if (t < LIFE - 0.4) return true;
        if (big > 1.45) blow(at.clone().addScaledVector(UP, 0.8), big, 0xffd27a);
        return false;
      }, end() { for (const c of column) c.visible = false; spot.visible = false; } });
    },

    /** The ground splits, throws what stands on it, and pillars of rock break through. */
    quake({ to, normal, big }) {
      replace('quake');
      const at = below(to, normal), inside = on.indoors(), R = (inside ? 3 : 8) * big ** 0.75, LIFE = 3 * big ** 0.55;
      const room = headroom(at), parts = [];
      for (let i = 0, n = Math.round(11 * big); i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), r = rand(0.25, 0.95) * R, base = floorBelow(at.clone().add(V(Math.cos(a) * r, 0.6, Math.sin(a) * r)));
        const h = Math.min(rand(0.5, 1.5) * big ** 0.6, room * 0.5), w = h * rand(0.22, 0.4) + 0.08, pts = [];
        for (let k = 0; k < 6; k++) { const b = (k / 6) * Math.PI * 2 + rand(-0.3, 0.3); pts.push([Math.cos(b) * w * rand(0.7, 1.35), -0.15 * h, Math.sin(b) * w * rand(0.7, 1.35)], [Math.cos(b) * w * rand(0.5, 1.15), h * rand(0.3, 0.75), Math.sin(b) * w * rand(0.5, 1.15)]); }
        for (let k = 0; k < 2; k++) pts.push([rand(-w, w) * 0.6, h * rand(0.75, 1), rand(-w, w) * 0.6]);
        parts.push({ s: 'hull', m: 'concrete', p: base.toArray(), r: [Math.sin(a) * rand(0.1, 0.45), rand(0, 6), -Math.cos(a) * rand(0.1, 0.45)], pts });
      }
      const world = on.world(), made = world.raise(parts), batch = made[0].batch;
      for (const p of made) batch.setMatrixAt(p.id, hidden);
      for (const c of [split, magma]) { c.position.copy(at); c.position.y += c === magma ? 0.035 : 0.025; c.rotation.y = rand(0, 6); }
      blow(at.clone().addScaledVector(UP, 0.5), big, 0xff9a3a);
      play('brick', { vol: 1.2, rate: 0.4, wet: 1 });
      let t = 0, bite = 0, jolt = 0, thud = 0;
      const grown = new Set();
      start({ id: 'quake', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const k = 1 - smooth(t, LIFE, LIFE + 2.5), spread = smooth(t, 0, 0.7), rage = 1 - smooth(t, LIFE - 0.5, LIFE);
        split.visible = magma.visible = k > 0;
        split.scale.setScalar(Math.max(0.1, R * spread));
        magma.scale.copy(split.scale);
        split.material.opacity = k;
        magma.material.color.set(0xff4a08).multiplyScalar((0.35 + 0.9 * rage + 0.25 * Math.sin(now() * 13)) * k);
        for (let i = 0; i < made.length; i++) {
          const p = made[i], up = Math.min(1, (t - i * 0.06) / 0.18), sink = 1 - smooth(t, LIFE + 3, LIFE + 5);
          if (p.gone || !p.standing || up <= 0) continue;
          if (up < 1 || !grown.has(i) || sink < 1) batch.setMatrixAt(p.id, m4.compose(p.pos, p.quat, size.set(Math.max(0.01, sink), Math.max(0.01, up * sink), Math.max(0.01, sink))));
          if (up >= 1 && !grown.has(i)) { grown.add(i); play('brick', { vol: 0.8, rate: rand(0.5, 0.8), gap: 0.06 }); for (let c = 0; c < 4; c++) chip(p.pos, 0x8a7a68, 0.06, rand(3, 7), 0.9); }
        }
        if (t < LIFE) {
          on.shake(0.75 * rage);
          loop('pull', 0.9 * rage, 0.7);
          if ((thud -= dt) <= 0) { thud = rand(0.25, 0.5); rumble(0.9); play('boom', { vol: 0.6, rate: rand(0.35, 0.55), wet: 1 }); }
          const any = () => { const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * R * spread; return at.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)); };
          if (Math.random() < dt * 40) { const p = any(); sprite(p.setY(at.y + 0.2), { color: 0x9a8a72, size: rand(0.7, 1.6), grow: 2.8, life: rand(1, 2), speed: 1.2, rise: 1.2, opacity: 0.45 }); }
          for (let i = 0; i < 2; i++) chip(any().setY(at.y + 0.1), 0x6f6255, rand(0.03, 0.08), rand(3, 9), rand(0.5, 1.1));
          if ((bite -= dt) <= 0) {
            bite = 0.09;
            const p = any().add(V(0, rand(0.3, 1.6), 0));
            world.tear(p, 1.6 * big ** 0.4, 5, 9000 * big, () => V(rand(-3, 3), rand(2, 7), rand(-3, 3)));
            world.explode(p, 0.035 * big ** 2);
          }
          if ((jolt -= dt) <= 0) {
            jolt = 0.3;
            for (const p of world.loose(at, R, 160)) world.drag(p, V(rand(-2.5, 2.5), rand(2, 6) * big ** 0.3, rand(-2.5, 2.5)), 0.7);
          }
        }
        return t < LIFE + 5 && (k > 0 || made.some((p) => p.standing));
      }, end() { split.visible = magma.visible = false; if (on.world() === world) world.vanish(made); } });
    },

    /** A wall of water that rolls away from the caster and takes everything along. */
    wave({ eye, dir, big }) {
      replace('wave');
      const world = on.world(), inside = on.indoors(), way = flat(dir), side = V(-way.z, 0, way.x);
      const at = floorBelow(eye.clone().addScaledVector(way, 1.6), 0), W = (inside ? 3.6 : 11) * big ** 0.75, H = Math.min((inside ? 1.4 : 2.8) * big ** 0.8, headroom(at) * 0.75);
      const FAR = (inside ? 7 : 30) * big ** 0.5, speed = inside ? 6 : 12;
      water.quaternion.setFromUnitVectors(V(0, 0, 1), way);
      sweep(200, 1400, 1.2, 0.6);
      play('boom', { vol: 0.9, rate: 0.5, wet: 1 });
      let t = 0, gone = 0, bite = 0;
      start({ id: 'wave', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const rise = smooth(t, 0, 0.45), end = smooth(gone, FAR - speed * 0.7, FAR), h = Math.max(0.05, H * rise * (1 - end));
        gone += speed * dt * (0.4 + 0.6 * rise);
        const front = at.clone().addScaledVector(way, gone);
        const wall = world.raycast(front.clone().addScaledVector(UP, 0.5), way.clone(), true);
        if (wall && !wall.piece && !wall.object && wall.distance < 0.8) gone = Math.max(gone, FAR - speed * 0.3);
        water.visible = true;
        water.position.copy(front);
        water.scale.set(W, h, h * 0.75);
        water.material.uniforms.time.value = now();
        water.material.uniforms.power.value = rise * (1 - end);
        loop('wind', 1.3 * rise * (1 - end), 1.5);
        loop('pull', 0.6 * rise * (1 - end), 1.5);
        on.shake(0.4 * rise * (1 - end));
        for (let i = 0; i < (inside ? 2 : 6); i++) {
          const p = front.clone().addScaledVector(side, rand(-0.45, 0.45) * W).addScaledVector(way, rand(0, h * 0.5)).setY(front.y + h * rand(0.75, 1.1));
          if (Math.random() < 0.5) sprite(p, { color: 0xeaf8ff, size: rand(0.25, 0.7) * big ** 0.5, grow: 2.2, life: rand(0.4, 0.9), speed: 2.2, rise: -0.4, opacity: 0.55 });
          chip(p, 0xcdeeff, 0.02, rand(2, 7), rand(0.3, 0.8), 1.5);
        }
        for (const p of world.loose(front, Math.max(W / 2, h) + 1.2)) {
          const x = p.pos.x - front.x, z = p.pos.z - front.z, along = x * way.x + z * way.z, off = x * side.x + z * side.z;
          if (along < -2.2 || along > 0.9 || Math.abs(off) > W / 2 || p.pos.y > front.y + h + 0.6) continue;
          world.drag(p, V(way.x * speed * 1.15, p.pos.y < front.y + h * 0.7 ? 4 : 0, way.z * speed * 1.15), 1 - Math.exp(-dt * 9));
        }
        if ((bite -= dt) <= 0 && end < 0.5) {
          bite = 0.08;
          for (let i = 0, n = Math.ceil(W / 3); i < n; i++) {
            const p = front.clone().addScaledVector(side, ((i + rand(0.1, 0.9)) / n - 0.5) * W).setY(front.y + rand(0.2, h));
            world.tear(p, 1.3 * big ** 0.4, 5, 2600 * big, () => V(way.x * speed, rand(0.5, 3), way.z * speed));
            world.explode(p, 0.025 * big ** 2);
          }
        }
        if (gone < FAR) return true;
        for (let i = 0; i < 30; i++) sprite(front.clone().addScaledVector(side, rand(-0.5, 0.5) * W).setY(front.y + 0.3), { color: 0xdff2ff, size: rand(0.5, 1.2), grow: 2.4, life: rand(0.6, 1.3), speed: 3, rise: 0.4, opacity: 0.45 });
        if (big > 1.45) blow(front.clone().addScaledVector(UP, 1), big, 0x7fd4ff);
        return false;
      }, end() { water.visible = false; } });
    },

    /** A dragon of fire: out of the hand, twice around the target while it climbs, then down into it. */
    dragon({ hand, to, big }) {
      replace('dragon');
      const inside = on.indoors(), s = (inside ? 0.32 : 0.8) * big ** 0.8, target = to.clone();
      const from = hand.clone(), toward = flat(target.clone().sub(from)), a0 = Math.atan2(-toward.z, -toward.x) + 1.5;
      const ring = Math.min((inside ? 1.6 : 3.4) * big ** 0.45, Math.hypot(target.x - from.x, target.z - from.z) * 0.45), high = Math.min((inside ? 1.6 : 3.6) * big ** 0.4, headroom(floorBelow(target)) * 0.7);
      const entry = target.clone().add(V(Math.cos(a0) * ring, 1, Math.sin(a0) * ring));
      const IN = 0.9, AROUND = 2.6, DIVE = 0.55, trail = [from.clone()], at = from.clone(), was = V(), goal = V();
      const path = (t, out) => {
        if (t < IN) {
          const k = t / IN;
          out.lerpVectors(from, entry, k * k * (3 - 2 * k));
          out.y += Math.sin(k * Math.PI) * high * 0.5;
          out.addScaledVector(V(-toward.z, 0, toward.x), Math.sin(k * Math.PI * 3) * ring * 0.25 * (1 - k));
        } else if (t < IN + AROUND) {
          const k = (t - IN) / AROUND, a = a0 + k * Math.PI * 4, r = ring * (0.8 + 0.35 * Math.sin(k * 19));
          out.set(target.x + Math.cos(a) * r, target.y + 0.4 + k * high + Math.sin(k * 23) * s * 0.6, target.z + Math.sin(a) * r);
        } else {
          const k = (t - IN - AROUND) / DIVE, a = a0 + Math.PI * 4;
          out.set(target.x + Math.cos(a) * ring, target.y + 0.4 + high, target.z + Math.sin(a) * ring).lerp(target, k * k);
          out.y += Math.sin(Math.min(1, k) * Math.PI) * high * 0.45;
        }
        return out;
      };
      let t = 0, bite = 0, done = false, tail = 0;
      sweep(140, 700, 0.8, 0.5, 'sawtooth');
      sweep(500, 2400, 0.9, 0.5);
      play('boom', { vol: 1, rate: 1.1, wet: 1 });
      start({ id: 'dragon', step(dt) {
        const world = on.world();
        t += dt;
        was.copy(at);
        if (!done) {
          path(Math.min(t, IN + AROUND + DIVE), at);
          if (at.distanceTo(trail[0]) > 0.02) trail.unshift(at.clone());
          if (trail.length > 400) trail.pop();
          head.visible = true;
          head.position.copy(at);
          head.scale.setScalar(s * 1.25 * smooth(t, 0, 0.25));
          if (at.distanceTo(was) > 1e-4) head.lookAt(goal.copy(at).multiplyScalar(2).sub(was));
        } else tail += dt * 60; // the body pours into the blast
        body.visible = true;
        const gap = s * 0.3;
        let k = Math.floor(tail), walked = 0, next = gap * 1.6;
        for (let i = 0; i < SCALES; i++) {
          while (k < trail.length - 1 && walked + trail[k].distanceTo(trail[k + 1]) < next) { walked += trail[k].distanceTo(trail[k + 1]); k++; }
          if (k >= trail.length - 1) { body.setMatrixAt(i, hidden); continue; }
          const a = trail[k], b = trail[k + 1], step = a.distanceTo(b) || 1;
          goal.lerpVectors(a, b, Math.min(1, (next - walked) / step));
          q.setFromUnitVectors(V(0, 0, 1), size.copy(a).sub(b).normalize());
          body.setMatrixAt(i, m4.compose(goal, q, size.setScalar(s * (1.05 - (0.8 * i) / SCALES) * (1 + 0.12 * Math.sin(now() * 22 - i * 0.7)))));
          if (Math.random() < dt * 5) sprite(goal.clone(), { color: i % 2 ? 0xff7a1a : 0xffb23a, size: s * 0.9, grow: 1.2, life: rand(0.25, 0.55), speed: 0.6, rise: 1.6, glow: 2.6, opacity: 0.7 });
          next += gap;
        }
        body.instanceMatrix.needsUpdate = true;
        body.computeBoundingSphere();
        if (done) return tail < trail.length && t < IN + AROUND + DIVE + 0.6;
        on.glow(at, 70 * big, 0xff7a20);
        for (let i = 0; i < 2; i++) chip(at, 0xffa030, 0.015 + 0.02 * s, rand(2, 7), rand(0.3, 0.7), 6, 4);
        loop('wind', 0.7, 0.55);
        if (t > IN * 0.8 && (bite -= dt) <= 0) {
          bite = 0.09;
          world.tear(at.clone(), s * 2.2, 4, 3200 * big, () => V(rand(-3, 3), rand(0, 4), rand(-3, 3)));
          world.explode(at.clone(), 0.04 * big ** 2);
          if (Math.random() < 0.16) on.ignite(floorBelow(at.clone(), 0), 5);
        }
        if (t < IN + AROUND + DIVE) return true;
        done = true;
        head.visible = false;
        on.explode(target.clone(), 1.6 * big ** 2);
        on.ignite(target, 8 * big);
        burst(target, 4 * big, 0xff6a20, 0.45, 2);
        blow(target.clone(), big, 0xff7a22);
        for (let i = 0; i < 24; i++) sprite(target.clone(), { color: i % 2 ? 0xff6a14 : 0xffb03a, size: rand(1, 2.2) * s, grow: 2.4, life: rand(0.5, 1.1), speed: 7, rise: 2.5, glow: 2.8, opacity: 0.85 });
        return true;
      }, end() { head.visible = body.visible = false; } });
    },

    /** A hammer of light as tall as a house comes down on the spot. */
    giant({ eye, to, normal, big }) {
      replace('giant');
      const at = below(to, normal), inside = on.indoors(), room = headroom(at), s = Math.min(0.62 * big ** 0.85, room / 9.5);
      const facing = flat(at.clone().sub(eye)), way = V(-facing.z, 0, facing.x), pivot = at.clone().addScaledVector(way, -7.6 * s); // it swings across the view
      pivot.y += 1.1 * s;
      const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), way), tip = new THREE.Quaternion(), side = V(1, 0, 0);
      sigil(at, UP, 3.4 * s, 'giant', 1.1);
      sweep(300, 1400, 0.6, 0.35, 'triangle');
      sweep(600, 2800, 0.7, 0.25, 'sine');
      let t = 0, hit = false;
      start({ id: 'giant', step(dt) {
        t += dt;
        const grow = smooth(t, 0, 0.35), swing = THREE.MathUtils.clamp((t - 0.55) / 0.3, 0, 1), fade = 1 - smooth(t, 1.3, 2);
        giant.visible = true;
        giant.position.copy(pivot);
        giant.scale.setScalar(Math.max(0.01, s * grow));
        // drawn back over the shoulder, then all the way down
        const angle = THREE.MathUtils.lerp(-0.55 - 0.25 * smooth(t, 0.25, 0.55), Math.PI / 2, swing ** 3);
        giant.quaternion.copy(turn).multiply(tip.setFromAxisAngle(side, angle));
        gold.opacity = fade;
        gold.emissiveIntensity = 1 + 0.5 * Math.sin(now() * 25);
        edge.opacity = fade;
        on.glow(at.clone().addScaledVector(UP, 4 * s), 30 * grow * fade, 0xffc850);
        if (!hit && swing >= 1) {
          hit = true;
          const world = on.world(), up = at.clone().addScaledVector(UP, 0.5);
          on.explode(up, 1.4 * big ** 2);
          for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, p = at.clone().add(V(Math.cos(a) * 2.6 * s, 0.6, Math.sin(a) * 2.6 * s)); wait(0.02 + i * 0.015, () => world.explode(p, 0.25 * big ** 1.5)); }
          world.tear(up, 3.4 * s + 1, 14, 1e9, (p) => p.pos.clone().sub(at).setY(0).normalize().multiplyScalar(9).setY(4));
          on.scorch(at, UP, 2.4 * s);
          on.freeze(0.09);
          on.punch(7);
          on.shake(1);
          shockwave(at, 8 * s + 4, 0xffc850);
          burst(up, 5 * s + 1, 0xffd870, 0.4, 2);
          blow(up, big, 0xffc040);
          play('metal', { vol: 1.3, rate: 0.35, wet: 1 });
          play('boom', { vol: 1.5, rate: 0.5, wet: 1 });
          rumble(1);
        }
        return t < 2;
      }, end() { giant.visible = false; } });
    },

    /** Swords of light fall on the spot, stick in what they hit and burst. */
    swords({ to, normal, big }) {
      replace('swords');
      const at = below(to, normal), inside = on.indoors(), R = (inside ? 1.6 : 4.5) * big ** 0.75, n = Math.min(SWORDS, Math.round(34 * big ** 1.2));
      const high = Math.min(22, headroom(at.clone().addScaledVector(normal, 0.3)) - 0.2), speed = inside ? 16 : 38, s = inside ? 0.6 : 0.8 + 0.25 * big;
      sigil(at.clone().addScaledVector(UP, high + 0.4), DOWN, R * 1.15, 'swords', 1.8);
      sigil(at, UP, R, 'swords', 2);
      sweep(2000, 5200, 0.8, 0.25, 'triangle');
      const lean = V(rand(-0.12, 0.12), -1, rand(-0.12, 0.12)).normalize();
      const list = Array.from({ length: n }, (_, i) => {
        const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * R;
        const spot = at.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
        return { at: spot.addScaledVector(lean, -high / -lean.y), wait: 0.45 + (i / n) * 1.4 + rand(0, 0.12), stuck: 0, roll: rand(0, 6.28), gone: false };
      });
      const up = lean.clone().negate(), quat = new THREE.Quaternion().setFromUnitVectors(UP, up), roll = new THREE.Quaternion();
      let t = 0;
      rain.count = n;
      start({ id: 'swords', step(dt) {
        const world = on.world();
        t += dt;
        let left = 0;
        list.forEach((w, i) => {
          if (w.gone || t < w.wait) { rain.setMatrixAt(i, hidden); if (!w.gone) left++; return; }
          left++;
          if (!w.stuck) {
            const step = speed * dt, hit = world.raycast(w.at.clone(), lean.clone());
            const there = hit && hit.distance <= step;
            w.at.addScaledVector(lean, there ? hit.distance : step);
            if (there) {
              w.stuck = t;
              w.piece = hit.piece;
              if (hit.piece) world.hit(hit.piece, hit.point, lean.clone(), { E: 2.5e4 * big, p: 250 });
              else on.scorch(hit.point, hit.normal, 0.35);
              if (i % 3 === 0) world.explode(hit.point.clone().addScaledVector(UP, 0.2), 0.06 * big ** 2);
              for (let k = 0; k < 6; k++) chip(hit.point, k % 2 ? 0x9fe8ff : 0xffffff, 0.014, rand(3, 8), rand(0.2, 0.5), 7);
              sprite(hit.point, { color: 0x6fd4ff, size: 0.6 * s, grow: 1.8, life: 0.18, glow: 4, opacity: 0.9 });
              play('metal', { vol: 0.45, rate: rand(1.3, 2), gap: 0.05 });
              on.shake(0.25);
            } else if (w.at.y < -1) w.gone = true;
            if (Math.random() < 0.5) sprite(w.at.clone().addScaledVector(up, s), { color: 0x5ab8ff, size: 0.25 * s, grow: 0.6, life: 0.14, glow: 2.5, opacity: 0.6 });
          } else if (t - w.stuck > 1.6 || (w.piece && (w.piece.gone || !w.piece.standing))) {
            w.gone = true;
            const p = w.at.clone().addScaledVector(up, 0.5 * s);
            sprite(p, { color: 0x8fe0ff, size: 0.9 * s, grow: 2, life: 0.22, glow: 4, opacity: 0.9 });
            for (let k = 0; k < 5; k++) chip(p, 0xbfeeff, 0.012, 4, 0.4, 7);
          }
          // the blade stands `w.at` at its point
          rain.setMatrixAt(i, m4.compose(w.at, roll.setFromAxisAngle(up, w.roll).multiply(quat), size.setScalar(w.gone ? 0 : s)));
        });
        rain.visible = true;
        rain.instanceMatrix.needsUpdate = true;
        rain.computeBoundingSphere();
        if (t < 2.4) on.glow(at.clone().addScaledVector(UP, 1.5), 24, 0x7fd8ff);
        if (big > 1.45 && t > 2.05 && !list.done) { list.done = true; blow(at.clone().addScaledVector(UP, 0.6), big, 0x8fe4ff); }
        return left > 0 && t < 6;
      }, end() { rain.visible = false; } });
    },

    /** A mountain of fire breaks out of the ground and throws burning rock all around. */
    volcano({ to, normal, big }) {
      replace('volcano');
      const at = below(to, normal), inside = on.indoors(), s = (inside ? 0.4 : 0.85) * big ** 0.55, LIFE = 4.5 * big ** 0.4;
      const mouth = at.clone().addScaledVector(UP, 1.6 * s), flying = [];
      for (const c of [mount, lava]) c.rotation.y = rand(0, 6);
      sigil(at, UP, 2.6 * s, 'volcano', 1);
      on.explode(at.clone().addScaledVector(UP, 0.4), 0.8 * big ** 2);
      blow(at.clone().addScaledVector(UP, 0.8), big, 0xff5a14);
      let t = 0, spit = 0.5, puff = 0;
      start({ id: 'volcano', step(dt) {
        const world = on.world();
        t += dt;
        const rise = smooth(t, 0, 0.6), sink = 1 - smooth(t, LIFE + 0.6, LIFE + 1.8), live = t < LIFE;
        mount.visible = lava.visible = sink > 0;
        mount.position.copy(at);
        mount.scale.set(s * 1.1, Math.max(0.01, 1.6 * s * rise * sink), s * 1.1);
        veins.visible = sink > 0;
        veins.position.copy(at);
        veins.rotation.y = mount.rotation.y;
        veins.scale.copy(mount.scale).multiplyScalar(1.012);
        veins.material.uniforms.time.value = now();
        veins.material.uniforms.power.value = sink;
        lava.position.copy(at).y += 0.05;
        lava.scale.setScalar(s * (3 + 0.4 * Math.sin(now() * 9)) * rise * sink);
        if (live) {
          on.glow(mouth, 70 * big + 20 * Math.sin(now() * 21), 0xff6a18);
          on.shake(0.3);
          loop('pull', 0.7, 1.1);
          loop('wind', 0.6, 0.5);
          if ((puff -= dt) <= 0) {
            puff = 0.05;
            sprite(mouth.clone(), { color: Math.random() < 0.5 ? 0xff6a14 : 0xffb02a, size: rand(0.6, 1.2) * s, grow: 1.6, life: rand(0.4, 0.8), speed: 1.4, rise: 6 * s, glow: 3, opacity: 0.85 });
            sprite(mouth.clone().add(V(0, 1.4 * s, 0)), { color: 0x241f1d, size: rand(1, 1.8) * s, grow: 3.4, life: rand(2, 3.6), speed: 0.8, rise: 3 * s, opacity: 0.5 });
            for (let i = 0; i < 3; i++) chip(mouth, 0xff8a20, 0.025, rand(4, 11), rand(0.5, 1), 6, 9);
          }
          if ((spit -= dt) <= 0) {
            spit = 0.17 / big;
            const m = bombs.find((b) => !b.visible);
            if (m) {
              const a = rand(0, 6.28), out = rand(1.5, inside ? 3 : 7.5) * big ** 0.4, lift = inside ? rand(2, 4) : rand(7, 13);
              m.visible = true;
              m.position.copy(mouth);
              m.scale.setScalar(rand(0.09, 0.2) * s);
              flying.push({ m, v: V(Math.cos(a) * out, lift, Math.sin(a) * out), life: 4 });
              play('boom', { vol: 0.45, rate: rand(1.1, 1.5), gap: 0.12 });
            }
          }
        }
        for (let i = flying.length - 1; i >= 0; i--) {
          const b = flying[i];
          b.v.y -= 9.81 * dt;
          b.life -= dt;
          const step = b.v.length() * dt, hit = world.raycast(b.m.position.clone(), b.v.clone().normalize());
          if (hit && hit.distance <= step + 0.1) {
            on.explode(hit.point.clone(), 0.12 * big ** 2);
            if (Math.random() < 0.35) on.ignite(hit.point, 6);
            if (!hit.piece) on.scorch(hit.point, hit.normal, 0.8);
          } else if (b.life > 0 && b.m.position.y > -1) {
            b.m.position.addScaledVector(b.v, dt);
            b.m.rotation.x += dt * 7;
            sprite(b.m.position.clone(), { color: 0xff7a1a, size: b.m.scale.x * 3, grow: 0.5, life: 0.2, glow: 2.5, opacity: 0.8 });
            continue;
          }
          b.m.visible = false;
          flying.splice(i, 1);
        }
        return live || flying.length > 0 || sink > 0;
      }, end() { mount.visible = lava.visible = veins.visible = false; for (const b of flying) b.m.visible = false; flying.length = 0; } });
    },

    /** A star draws everything in, then bursts. The biggest thing in the book. */
    nova({ to, normal, big }) {
      replace('nova');
      const ground = below(to, normal), inside = on.indoors(), room = headroom(ground);
      const at = ground.clone().addScaledVector(UP, Math.min(inside ? 1.4 : 5, room * 0.55)), reach = (inside ? 4 : 11) * big ** 0.6, GATHER = 1.5;
      sigil(ground, UP, reach * 0.7, 'nova', GATHER);
      sweep(60, 2600, GATHER, 0.5, 'sawtooth');
      sweep(200, 6000, GATHER, 0.45);
      let t = 0, burstAt = 0;
      start({ id: 'nova', step(dt) {
        const world = on.world();
        t += dt;
        if (!burstAt) {
          const k = Math.min(1, t / GATHER);
          star.visible = halo.visible = true;
          star.position.copy(at);
          star.scale.setScalar((0.12 + 0.5 * k) * big ** 0.6 * (1 + 0.15 * Math.sin(t * (30 + 60 * k))) * (inside ? 0.6 : 1));
          halo.position.copy(at);
          halo.scale.setScalar(reach * (1 - (t * 1.6) % 1) + 0.1); // rings that fall into it
          halo.material.uniforms.time.value = now();
          halo.material.uniforms.power.value = 0.35 + 0.7 * k;
          on.glow(at, 30 + 170 * k, 0xffe0b0);
          on.shake(0.5 * k);
          loop('pull', 0.9 * k, 1 + k);
          for (let i = 0; i < 5; i++) {
            const dir = V(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).normalize(), p = at.clone().addScaledVector(dir, reach * rand(0.3, 0.8));
            sprite(p, { color: 0xffc878, size: 0.18, grow: 0.3, life: 0.22, glow: 4, opacity: 0.9 });
          }
          for (const p of world.loose(at, reach)) world.drag(p, at.clone().sub(p.pos).normalize().multiplyScalar(5 + 9 * k), 1 - Math.exp(-dt * 3 * k));
          if (t < GATHER) return true;
          burstAt = t;
          star.visible = halo.visible = false;
          on.freeze(0.16 + 0.05 * big);
          on.flare(2.6);
          on.punch(16);
          on.shake(1);
          on.explode(at.clone(), 4 * big ** 2);
          on.explode(ground.clone().addScaledVector(UP, 1), 3 * big ** 2);
          for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28 * 2, r = reach * (i < 7 ? 0.24 : 0.5), p = ground.clone().add(V(Math.cos(a) * r, 0.9, Math.sin(a) * r)); wait(0.05 + i * 0.02, () => on.explode(p, 1.1 * big ** 2)); }
          wait(0.2, () => world.tear(ground.clone().addScaledVector(UP, 1.5), reach * 0.7, Math.round(40 * big), 1e9, (p) => p.pos.clone().sub(ground).normalize().multiplyScalar(14).setY(6)));
          world.gust(at.clone(), UP.clone(), reach * 1.7, -2, 3200 * big);
          burst(at, reach * 1.8, 0xffb060, 1, 2.2);
          burst(at, reach, 0xffffff, 0.45, 3);
          shockwave(ground, reach * 3, 0xffd090, 0.9);
          wait(0.12, () => shockwave(ground, reach * 2.3, 0xff8a40, 0.9));
          wait(0.26, () => shockwave(ground, reach * 1.7, 0xffffff, 0.7));
          pillar(ground, inside ? 3 : 55, inside ? 0.7 : 4.5 * big ** 0.6, 0xffd9a0, 1.1);
          for (let i = 0; i < 150; i++) chip(at, i % 3 ? 0xffa040 : 0xfff0d0, 0.04, rand(9, 34), rand(0.4, 1.6), 7, 9);
          on.scorch(ground, UP, Math.min(5, reach * 0.4));
          play('boom', { vol: 1.6, rate: 0.35, wet: 1 });
          play('boom', { vol: 1.3, rate: 0.6, wet: 1, delay: 0.18 });
          sweep(90, 20, 2.4, 1, 'sine');
          rumble(1);
          cloud(ground, reach * (inside ? 0.25 : 0.55), inside ? room * 0.6 : 5 + reach * 1.3, 2.4);
          return true;
        }
        const u = t - burstAt;
        on.glow(ground.clone().addScaledVector(UP, inside ? 2 : 8), 260 * (1 - smooth(u, 0, 2.4)), 0xff9040);
        return u < 2.4;
      }, end() { star.visible = halo.visible = false; } });
    },

    /** Time stands: everything loose hangs where it is. Shoot it, then let it all fall. */
    still({ eye, to, big }) {
      replace('still');
      // never so wide that the one casting stands inside it and sees nothing
      const inside = on.indoors(), R = Math.min((inside ? 4.5 : 11) * big ** 0.6, Math.max(inside ? 4.5 : 9, to.distanceTo(eye) * 0.85)), LIFE = 5 * big ** 0.6, at = to.clone().lerp(eye, to.distanceTo(eye) < R * 0.7 ? 0 : 0.12);
      const world = on.world(), held = new Set();
      sweep(3000, 90, 0.9, 0.5, 'sine');
      sweep(1500, 200, 0.8, 0.35);
      play('glass', { vol: 0.8, rate: 0.4, wet: 1 });
      on.flare(0.6);
      on.freeze(0.12);
      sigil(floorBelow(at), UP, R * 0.9, 'still', LIFE);
      shockwave(floorBelow(at), R, 0x9fd0ff, 0.5);
      for (let i = 0, n = Math.round(45 * big); i < n; i++) { // motes that hang where they are
        const spot = V(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(R * rand(0.25, 0.95)).add(at);
        sprite(spot, { color: i % 4 ? 0x8fc8ff : 0xffffff, size: rand(0.07, 0.22), grow: 0.2, life: LIFE * rand(0.8, 1), glow: 3.5, opacity: 0.95, keep: true });
      }
      // some of what stands comes apart, so that there is something to hang in the air
      world.tear(at.clone(), R * 0.6, Math.round(36 * big), 2400 * big, (p) => p.pos.clone().sub(at).normalize().multiplyScalar(rand(2, 5)).setY(rand(1.5, 4.5)));
      world.gust(at.clone(), UP.clone(), R * 0.6, -2, 650 * big);
      let t = 0, bite = 0.25;
      start({ id: 'still', step(dt) {
        if (on.world() !== world) return false;
        t += dt;
        const k = smooth(t, 0, 0.35) * (1 - smooth(t, LIFE - 0.4, LIFE));
        frozen.visible = true;
        frozen.position.copy(at);
        frozen.scale.setScalar(Math.max(0.01, R * smooth(t, 0, 0.4)));
        frozen.material.uniforms.time.value = now() * 0.15;
        frozen.material.uniforms.power.value = 0.9 * k;
        on.glow(at, 12 * k, 0x9fd0ff);
        if ((bite -= dt) <= 0 && t < 1.5) { bite = 0.18; world.tear(at.clone(), R * 0.6, Math.round(6 * big), 2000 * big, (p) => p.pos.clone().sub(at).normalize().multiplyScalar(rand(1.5, 4)).setY(rand(1, 4))); }
        if (t < LIFE - 0.05) {
          const calm = Math.exp(-dt * 1.5);
          for (const p of world.loose(at, R, 320)) {
            if (!held.has(p)) { held.add(p); p.body.setGravityScale(0, true); }
            const v = p.body.linvel(), w = p.body.angvel();
            p.body.setLinvel({ x: v.x * calm, y: v.y * calm, z: v.z * calm }, true);
            p.body.setAngvel({ x: w.x * calm, y: w.y * calm, z: w.z * calm }, true);
          }
          if (Math.random() < dt * 30) sprite(at.clone().add(V(rand(-1, 1), rand(-0.5, 1), rand(-1, 1)).multiplyScalar(R * 0.6)), { color: 0xbfe0ff, size: 0.09, grow: 0.5, life: 1.2, glow: 3, opacity: 0.9 });
          return true;
        }
        play('boom', { vol: 0.8, rate: 0.55, wet: 1 });
        sweep(90, 2000, 0.3, 0.5, 'sine');
        shockwave(floorBelow(at), R * 1.2, 0x9fd0ff);
        on.shake(0.7);
        return false;
      }, end() {
        frozen.visible = false;
        if (on.world() === world) for (const p of held) if (!p.gone && p.body) { p.body.setGravityScale(1, true); p.born = world.time; p.limit = 40; } // another place: those bodies are gone
      } });
    },
  };
}
