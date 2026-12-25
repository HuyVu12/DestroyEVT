// Magic weapons: bow of light, sword that throws its cut, hammer that comes back, wand, three staffs and a gravity glove.
// `relicModels` builds them in the hand with the parts kit of weapons.js; `makeRelics` is what they do in the world.
import * as THREE from 'three';
import { play, rumble, sweep, loop } from './sound.js';
import { Band, jagged } from './magic.js';

const rand = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const RELICS = ['bow', 'blade', 'thunder', 'wand', 'zap', 'frost', 'drake', 'gauntlet'];
const TINT = { bow: 0xffd36a, blade: 0x55e0ff, thunder: 0x7ea8ff, wand: 0xff6ad0, zap: 0x8fc8ff, frost: 0xaee8ff, drake: 0xff6a14, gauntlet: 0xa860ff };
const lit = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
const glowing = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

/** A hammer head on a short wrapped handle, its grip at the origin. */
function maulModel({ add, box }, { gunmetal, steel, brass, leather }) {
  const g = new THREE.Group(), runes = lit(TINT.thunder, 2.4);
  add(g, leather, new THREE.CylinderGeometry(0.019, 0.019, 0.19, 14), 0, 0.01, 0);
  for (let i = 0; i < 7; i++) add(g, brass, new THREE.TorusGeometry(0.0195, 0.003, 6, 18), 0, -0.07 + i * 0.026, 0, Math.PI / 2, 0.25);
  add(g, brass, new THREE.SphereGeometry(0.027, 14, 10), 0, -0.1, 0);
  add(g, steel, new THREE.CylinderGeometry(0.016, 0.018, 0.2, 14), 0, 0.2, 0);
  box(g, gunmetal, 0, 0.34, 0, 0.11, 0.12, 0.19);
  for (const s of [-1, 1]) {
    box(g, steel, 0, 0.34, s * 0.11, 0.128, 0.138, 0.04);
    box(g, brass, 0, 0.34, s * 0.07, 0.116, 0.126, 0.012);
    for (const [y, z, h, d] of [[0.34, 0, 0.07, 0.008], [0.365, 0.025, 0.007, 0.045], [0.315, -0.025, 0.007, 0.045]]) box(g, runes, s * 0.0562, y, z, 0.002, h, d);
  }
  add(g, brass, new THREE.ConeGeometry(0.022, 0.04, 4), 0, 0.42, 0);
  return g;
}

export function relicModels(kit) {
  const { add, box, tube, hand, metals } = kit, { gunmetal, blued, steel, polymer, walnut, brass, leather } = metals;
  const crystal = (color, k = 0.9) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.15, metalness: 0.2, flatShading: true });
  const view = (name, group, muzzle, action, rest) => ({ group, muzzle, action, tint: new THREE.Color(TINT[name]), away: false, ...rest });

  function bow() {
    const g = new THREE.Group(), limbs = new THREE.Group();
    for (const s of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, s * 0.11, -0.022), V(0, s * 0.23, 0.004), V(0, s * 0.31, 0.066), V(0, s * 0.355, 0.05)]);
      add(limbs, walnut, new THREE.TubeGeometry(path, 30, 0.012, 8), 0, 0, 0);
      add(limbs, brass, new THREE.ConeGeometry(0.014, 0.06, 8), 0, s * 0.375, 0.04, s > 0 ? -0.5 : Math.PI + 0.5);
      for (const y of [0.075, 0.2]) add(limbs, brass, new THREE.TorusGeometry(0.014, 0.004, 6, 16), 0, s * y, y < 0.1 ? -0.018 : -0.004, Math.PI / 2);
      add(limbs, crystal(TINT.bow), new THREE.OctahedronGeometry(0.017), 0, s * 0.14, -0.026);
    }
    add(limbs, leather, new THREE.CylinderGeometry(0.017, 0.017, 0.1, 12), 0, 0, 0);
    g.add(limbs);
    hand(g, 0, 0, 0, { r: 0.017, left: true, arm: [-0.55, -0.6, 1] });
    const string = [0, 1].map(() => add(g, lit(TINT.bow, 2), new THREE.CylinderGeometry(0.0016, 0.0016, 1, 5), 0, 0, 0));
    const pull = new THREE.Group(), arrow = new THREE.Group();
    tube(arrow, lit(0xfff0c0, 2.2), 0, 0, -0.24, 0.005, 0.5);
    add(arrow, lit(TINT.bow, 4), new THREE.ConeGeometry(0.016, 0.07, 8), 0, 0, -0.52, -Math.PI / 2);
    for (let i = 0; i < 3; i++) { const f = add(arrow, glowing(TINT.bow, 1.4), new THREE.PlaneGeometry(0.03, 0.08), 0, 0, -0.03, -Math.PI / 2, 0, (i / 3) * Math.PI); f.geometry.translate(0.015, 0, 0); }
    pull.add(arrow);
    hand(pull, 0.004, -0.004, 0.004, { r: 0.008, turn: [0.1, 0.1, -1.35], arm: [0.55, -0.5, 0.8] });
    g.add(pull);
    const tips = [V(0, 0.355, 0.05), V(0, -0.355, 0.05)], nock = V(), way = V();
    let back = 0;
    return view('bow', g, V(0, 0, -0.5), pull, {
      update(dt, t, since, power, level = 0) {
        back += ((since < 0.3 ? 0 : 0.25 + 0.75 * level) - back) * (since < 0.3 ? 1 : 1 - Math.exp(-dt * 14));
        nock.set(0, 0, 0.05 + back * 0.16 + (since < 0.25 ? Math.sin(since * 90) * 0.02 * (1 - since * 4) : 0));
        pull.position.copy(nock);
        arrow.visible = since > 0.3;
        string.forEach((m, i) => {
          way.subVectors(tips[i], nock);
          m.scale.y = way.length();
          m.position.copy(nock).addScaledVector(way, 0.5);
          m.quaternion.setFromUnitVectors(UP, way.normalize());
        });
        g.rotation.z += -0.32;
        g.rotation.y += 0.06;
        if (level >= 1) { g.position.x += (Math.random() - 0.5) * 0.002; g.position.y += (Math.random() - 0.5) * 0.002; }
      },
    });
  }

  function blade() {
    const g = new THREE.Group(), swing = new THREE.Group(), sword = new THREE.Group(), TURN = [-0.8, 0.1, 0.12];
    sword.rotation.set(...TURN);
    add(sword, leather, new THREE.CylinderGeometry(0.015, 0.017, 0.17, 12), 0, -0.01, 0);
    add(sword, brass, new THREE.SphereGeometry(0.024, 14, 10), 0, -0.11, 0);
    box(sword, brass, 0, 0.09, 0, 0.035, 0.024, 0.19);
    for (const s of [-1, 1]) add(sword, crystal(TINT.blade), new THREE.OctahedronGeometry(0.018), 0, 0.09, s * 0.1);
    const shape = new THREE.Shape();
    [[-0.03, 0], [-0.024, 0.42], [0, 0.53], [0.024, 0.42], [0.03, 0]].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.002, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }).rotateY(Math.PI / 2);
    add(sword, new THREE.MeshStandardMaterial({ color: 0xdfe9f2, metalness: 1, roughness: 0.16, emissive: TINT.blade, emissiveIntensity: 0.12 }), plate, -0.001, 0.1, 0);
    const edge = lit(TINT.blade, 2.6);
    for (const s of [-1, 1]) box(sword, edge, s * 0.0062, 0.31, 0, 0.001, 0.38, 0.006);
    const aura = add(sword, glowing(TINT.blade, 0.25), new THREE.PlaneGeometry(0.13, 0.56), 0, 0.37, 0, 0, Math.PI / 2);
    swing.add(sword);
    hand(swing, 0, 0, 0, { r: 0.017, turn: TURN, arm: [0.35, -0.55, 1] });
    g.add(swing);
    let side = 1, last = 9;
    return view('blade', g, V(0, 0, -0.3).add(V(-0.15, 0.3, 0)), swing, {
      update(dt, t, since, power, level = 0) {
        if (since < last) side = -side;
        last = since;
        const s = since < 0.34 ? Math.sin((since / 0.34) * Math.PI) : 0;
        swing.rotation.set(level * 0.4 - s * 0.75, s * 0.45 * side, -level * 0.35 + s * 0.85 * side);
        aura.material.color.set(TINT.blade).multiplyScalar(0.12 + 0.9 * level + 0.05 * Math.sin(t * 7));
        edge.color.set(TINT.blade).multiplyScalar(2 + 4 * level + s * 3);
      },
    });
  }

  function thunder() {
    const g = new THREE.Group(), swing = new THREE.Group(), maul = maulModel(kit, metals), TURN = [-0.55, 0.15, 0.28];
    maul.rotation.set(...TURN);
    swing.add(maul);
    hand(swing, 0, 0, 0, { r: 0.02, turn: TURN, arm: [0.35, -0.55, 1] });
    g.add(swing);
    const sparks = [0, 1].map(() => { const b = new Band(TINT.thunder, 16); maul.add(b.mesh); return b; });
    let next = 0;
    return view('thunder', g, V(0, 0.3, -0.18), swing, {
      update(dt, t, since, power, level = 0) {
        maul.visible = !this.away;
        const s = since < 0.3 ? Math.sin((since / 0.3) * Math.PI) : 0;
        swing.rotation.set(level * 0.5 - s * 1.1, 0, -level * 0.2);
        if ((next -= dt) <= 0) {
          next = level > 0 ? 0.04 : 0.09;
          for (const b of sparks) {
            const from = V(rand(-0.06, 0.06), 0.34 + rand(-0.07, 0.07), rand(-0.11, 0.11));
            b.draw([{ points: jagged(from, from.clone().add(V(rand(-0.09, 0.09), rand(-0.09, 0.09), rand(-0.09, 0.09))), 3, 0.4), width: 0.004 + 0.006 * level }]);
            b.mesh.visible = !this.away && (level > 0 || Math.random() < 0.4);
          }
        }
      },
    });
  }

  function wand() {
    const g = new THREE.Group(), flick = new THREE.Group(), rod = new THREE.Group(), TURN = [-1.2, 0.1, 0.25];
    rod.rotation.set(...TURN);
    add(rod, walnut, new THREE.CylinderGeometry(0.005, 0.014, 0.4, 10), 0, 0.14, 0);
    add(rod, leather, new THREE.CylinderGeometry(0.015, 0.016, 0.11, 10), 0, -0.02, 0);
    for (const y of [-0.08, 0.04, 0.1]) add(rod, brass, new THREE.TorusGeometry(y < 0.05 ? 0.015 : 0.012, 0.003, 6, 16), 0, y, 0, Math.PI / 2);
    const star = add(rod, lit(TINT.wand, 4), new THREE.OctahedronGeometry(0.017), 0, 0.36, 0);
    const halo = add(rod, glowing(TINT.wand, 1.2), new THREE.TorusGeometry(0.032, 0.002, 6, 24), 0, 0.36, 0);
    flick.add(rod);
    hand(flick, 0, 0, 0, { r: 0.015, turn: TURN, arm: [0.35, -0.55, 1] });
    g.add(flick);
    const muzzle = V(0, 0.36, 0).applyEuler(rod.rotation);
    return view('wand', g, muzzle, flick, {
      update(dt, t, since) {
        const s = Math.max(0, 1 - since * 9);
        flick.rotation.set(-s * 0.22, s * 0.05 * Math.sin(t * 60), 0);
        star.rotation.set(t * 3, t * 4, 0);
        star.scale.setScalar(1 + s * 0.8 + 0.12 * Math.sin(t * 8));
        halo.rotation.set(t * 2.2, t * 1.4, 0);
      },
    });
  }

  /** A long staff held forward; `crown(head)` builds what sits on top and returns how it moves. */
  function staff(name, wood, crown) {
    const g = new THREE.Group(), rod = new THREE.Group(), head = new THREE.Group(), TURN = [-0.92, 0.05, -0.02];
    rod.rotation.set(...TURN);
    add(rod, wood, new THREE.CylinderGeometry(0.014, 0.018, 0.68, 12), 0, 0.09, 0);
    add(rod, leather, new THREE.CylinderGeometry(0.019, 0.019, 0.13, 12), 0, 0, 0);
    for (const y of [-0.24, -0.075, 0.075, 0.41]) add(rod, brass, new THREE.TorusGeometry(0.018, 0.0045, 6, 18), 0, y, 0, Math.PI / 2);
    head.position.set(0, 0.43, 0);
    const move = crown(head);
    rod.add(head);
    g.add(rod);
    hand(g, 0, 0, 0, { r: 0.018, turn: TURN, arm: [0.35, -0.55, 1] });
    const muzzle = V(0, 0.5, 0).applyEuler(rod.rotation);
    return view(name, g, muzzle, rod, {
      update(dt, t, since) {
        const s = Math.max(0, 1 - since * 8);
        if (s) { g.position.x += (Math.random() - 0.5) * 0.004 * s; g.position.y += (Math.random() - 0.5) * 0.004 * s; g.position.z += 0.012 * s; }
        move(t, s);
      },
    });
  }
  const zap = () => staff('zap', blued, (head) => {
    for (const s of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([V(0, -0.05, 0), V(s * 0.06, -0.01, 0), V(s * 0.068, 0.07, 0), V(s * 0.03, 0.13, 0)]);
      add(head, steel, new THREE.TubeGeometry(path, 16, 0.008, 6), 0, 0, 0);
      add(head, brass, new THREE.SphereGeometry(0.012, 10, 8), s * 0.03, 0.13, 0);
    }
    const orb = add(head, lit(TINT.zap, 3), new THREE.IcosahedronGeometry(0.03, 1), 0, 0.06, 0);
    const arcs = [0, 1].map(() => { const b = new Band(TINT.zap, 16); head.add(b.mesh); return b; });
    let beat = 0;
    return (t, s) => {
      orb.scale.setScalar(1 + 0.2 * Math.sin(t * 23) + s * 0.5);
      if (t < beat) return;
      beat = t + 0.05;
      arcs.forEach((b, i) => b.draw([{ points: jagged(orb.position.clone(), V((i ? 1 : -1) * 0.03, 0.13, 0), 3, 0.35), width: 0.004 + s * 0.008 }]));
    };
  });
  const frost = () => staff('frost', steel, (head) => {
    const ice = crystal(0x9fdcff, 0.55), spikes = new THREE.Group();
    add(head, ice, new THREE.OctahedronGeometry(0.038), 0, 0.07, 0).scale.y = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, m = add(spikes, ice, new THREE.OctahedronGeometry(0.016), Math.cos(a) * 0.045, 0.02 + (i % 2) * 0.02, Math.sin(a) * 0.045, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      m.scale.y = 2.6;
    }
    head.add(spikes);
    add(head, brass, new THREE.CylinderGeometry(0.032, 0.018, 0.04, 8), 0, -0.02, 0);
    return (t, s) => { spikes.rotation.y = t * (0.8 + s * 6); ice.emissiveIntensity = 0.45 + 0.15 * Math.sin(t * 4) + s; };
  });
  const drake = () => staff('drake', walnut, (head) => {
    const scale = new THREE.MeshStandardMaterial({ color: 0x8a1f10, roughness: 0.35, metalness: 0.55, flatShading: true }), horn = new THREE.MeshStandardMaterial({ color: 0xe8d8b0, roughness: 0.5 });
    const eye = lit(0xffd040, 5), throat = lit(TINT.drake, 2), jaw = new THREE.Group();
    add(head, scale, new THREE.IcosahedronGeometry(0.048, 1), 0, 0.04, 0.008);
    add(head, scale, new THREE.ConeGeometry(0.032, 0.11, 6), 0, 0.11, 0.006);
    add(jaw, scale, new THREE.ConeGeometry(0.022, 0.09, 5), 0, 0.045, 0);
    for (const s of [-1, 1]) {
      add(jaw, horn, new THREE.ConeGeometry(0.004, 0.016, 4), s * 0.01, 0.05, 0.016, 1.3);
      add(head, horn, new THREE.ConeGeometry(0.004, 0.018, 4), s * 0.016, 0.12, -0.02, -1.3);
      add(head, horn, new THREE.ConeGeometry(0.01, 0.09, 6), s * 0.038, -0.005, 0.02, 2.5, 0, s * 0.35);
      add(head, eye, new THREE.SphereGeometry(0.0085, 8, 6), s * 0.03, 0.075, -0.026);
    }
    for (let i = 0; i < 3; i++) add(head, scale, new THREE.ConeGeometry(0.008, 0.035, 4), 0, 0.07 - i * 0.035, 0.052 - i * 0.004, 1.9);
    jaw.position.set(0, 0.04, -0.034);
    head.add(jaw);
    const ember = add(head, throat, new THREE.SphereGeometry(0.018, 10, 8), 0, 0.085, -0.028);
    return (t, s) => { jaw.rotation.x = -0.25 - s * 0.45; throat.color.set(TINT.drake).multiplyScalar(1.5 + s * 5 + 0.4 * Math.sin(t * 9)); ember.scale.setScalar(1 + s * 0.6); };
  });

  function gauntlet() {
    const g = new THREE.Group(), glove = new THREE.Group(), turn = new THREE.Euler(0.35, 0.5, -0.35), arm = V(0.35, -0.6, 1);
    hand(glove, 0, 0, 0, { r: 0.05, turn: [turn.x, turn.y, turn.z], arm: arm.toArray() });
    const wrist = V(0.062, -0.004, 0.098).applyEuler(turn), dir = arm.clone().normalize(), along = new THREE.Quaternion().setFromUnitVectors(UP, dir);
    const around = (mat, from, len, r1, r2) => { const m = add(glove, mat, new THREE.CylinderGeometry(r2, r1, len, 10, 1), 0, 0, 0); m.position.copy(wrist).addScaledVector(dir, from + len / 2); m.quaternion.copy(along); return m; };
    around(brass, -0.012, 0.022, 0.043, 0.04);
    around(gunmetal, 0.012, 0.085, 0.052, 0.043);
    around(brass, 0.099, 0.014, 0.056, 0.054);
    around(gunmetal, 0.115, 0.1, 0.064, 0.055);
    around(brass, 0.217, 0.02, 0.07, 0.066);
    const core = lit(TINT.gauntlet, 3);
    for (const d of [0.055, 0.165]) around(core, d, 0.006, 0.066 - (d < 0.1 ? 0.012 : 0), 0.066 - (d < 0.1 ? 0.012 : 0));
    const back = add(glove, gunmetal, new THREE.IcosahedronGeometry(0.034, 0), 0, 0, 0);
    back.position.copy(wrist).multiplyScalar(0.45).add(V(0.02, 0.02, 0));
    back.scale.set(1.1, 0.6, 1.3);
    const gem = add(glove, core, new THREE.OctahedronGeometry(0.015), 0, 0, 0);
    gem.position.copy(back.position).add(V(0.008, 0.024, 0));
    const orb = Object.assign(new THREE.Group(), { name: 'orb' }), seed = add(orb, lit(TINT.gauntlet, 2.5), new THREE.IcosahedronGeometry(0.022, 1), 0, 0, 0);
    const rings = [0.045, 0.062].map((r) => add(orb, glowing(TINT.gauntlet, 1.6), new THREE.TorusGeometry(r, 0.0022, 6, 40), 0, 0, 0));
    orb.position.set(-0.03, 0.055, -0.09);
    glove.add(orb);
    glove.position.set(0.02, 0, 0);
    g.add(glove);
    let spin = 0;
    return view('gauntlet', g, V(-0.01, 0.055, -0.11), glove, {
      update(dt, t, since, power, level = 0) {
        const push = since < 0.4 ? Math.sin(Math.min(1, since / 0.25) * Math.PI) : 0;
        glove.position.set(0.02 - push * 0.05, push * 0.02, -push * 0.14 + level * 0.04);
        spin += dt * (1 + level * 9);
        rings.forEach((r, i) => r.rotation.set(spin * (i ? 1.3 : 0.7) + i, spin * (i ? -0.8 : 1.1), 0));
        orb.scale.setScalar(1 + level * 0.8 + push * 0.6 + 0.06 * Math.sin(t * 6));
        seed.rotation.y = spin;
        core.color.set(TINT.gauntlet).multiplyScalar(2 + level * 5 + 0.3 * Math.sin(t * 5));
      },
    });
  }

  return { bow, blade, thunder, wand, zap, frost, drake, gauntlet, maul: () => maulModel(kit, metals) };
}

/**
 * `on`: scene, soft (round dot), world(), aim() the ray under the crosshair, muzzle(), sprite, chip, explode, glow, ignite, scorch,
 * shake, punch, maul() a hammer to throw, fx (blow, shockwave, pillar, burst of the spell book).
 */
export function makeRelics(on) {
  const { scene, sprite, chip } = on;
  const add = (mesh) => { mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh); return mesh; };
  const next = (pool) => { const x = pool.find((p) => !p.busy) || pool[0]; pool.push(...pool.splice(pool.indexOf(x), 1)); x.busy = true; return x; };
  let time = 0;

  /** Where the crosshair points, at most `far` away. */
  function target(far) {
    const { origin, direction } = on.aim(), world = on.world();
    const hit = world.raycast(origin.clone(), direction.clone());
    return hit && hit.distance < far ? { at: hit.point, normal: hit.normal, hit } : { at: origin.clone().addScaledVector(direction, far), normal: null, hit: null };
  }
  /** Strike everything that touches the ball, each thing once per `done`. */
  function knock(at, reach, dir, E, speed, done, most = 40) {
    const world = on.world();
    world.stir(at, reach);
    let n = 0;
    for (const piece of world.within(at, reach)) {
      if (n >= most) break;
      if (piece.gone || piece.ice || done?.has(piece)) continue;
      done?.add(piece);
      world.measure(piece);
      world.hit(piece, piece.pos.clone(), dir.clone(), { E, p: Math.min(piece.mass, 600) * speed });
      n++;
    }
    return n;
  }

  // ---------- puffs that fly where they are sent: fire and frost ----------
  const puffs = Array.from({ length: 120 }, () => ({ s: add(new THREE.Sprite(new THREE.SpriteMaterial({ map: on.soft, depthWrite: false, transparent: true }))), vel: V(), from: new THREE.Color(), to: new THREE.Color(), life: 0 }));
  let nextPuff = 0;
  function puff(at, vel, size, grow, life, from, to, k, opacity) {
    const p = puffs[nextPuff++ % puffs.length];
    p.s.position.copy(at);
    p.s.material.blending = k > 1 ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.s.material.rotation = rand(0, 6.3);
    p.s.visible = true;
    p.vel.copy(vel);
    p.from.set(from).multiplyScalar(k);
    p.to.set(to).multiplyScalar(k);
    Object.assign(p, { life, max: life, size, grow, opacity });
  }

  // ---------- bow: arrows of light that go through things ----------
  const shaft = new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8).rotateX(Math.PI / 2), point = new THREE.ConeGeometry(0.08, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.65);
  const arrows = Array.from({ length: 10 }, () => {
    const m = add(new THREE.Group()), trail = new Band(TINT.bow, 2);
    m.add(new THREE.Mesh(shaft, lit(0xfff2c8, 3)), new THREE.Mesh(point, lit(TINT.bow, 5)));
    scene.add(trail.mesh);
    return { m, trail, busy: false, dir: V(), from: V() };
  });
  function loose(from, dir, level, side) {
    const a = next(arrows);
    a.m.position.copy(from);
    a.from.copy(from);
    a.dir.copy(dir).normalize();
    a.m.lookAt(from.clone().add(a.dir));
    a.m.scale.setScalar(side ? 0.8 : 1 + level * 1.4);
    a.m.visible = true;
    Object.assign(a, { level, side, left: 90, through: side ? 2 : 2 + Math.round(level * 8), done: new Set() });
  }
  function arrowEnd(a, at) {
    a.busy = a.m.visible = a.trail.mesh.visible = false;
    const k = a.level;
    if (!at) return;
    on.explode(at.clone(), a.side ? 0.12 : 0.02 + k * k * 0.9);
    on.fx.burst(at.clone(), 1 + k * 3.5, TINT.bow, 0.45, 2);
    if (!a.side && k > 0.6) on.fx.blow(at.clone(), 1 + 1.5 * k, TINT.bow);
  }
  function fly(a, dt) {
    const world = on.world();
    let step = 85 * dt;
    const at = a.m.position;
    while (step > 0 && a.busy) {
      const hit = world.raycast(at.clone(), a.dir.clone());
      if (!hit || hit.distance > step) { at.addScaledVector(a.dir, step); a.left -= step; break; }
      step -= hit.distance + 0.05;
      a.left -= hit.distance;
      at.copy(hit.point);
      if (!hit.piece) return arrowEnd(a, hit.point); // the ground stops it
      knock(at, 0.3 + a.level * 0.5, a.dir, 2500 + 16000 * a.level, 4 + 8 * a.level, a.done, 12);
      for (let i = 0; i < 8; i++) chip(at, TINT.bow, 0.018, 6, 0.4, 6, 4);
      on.glow(at, 40 + 80 * a.level, TINT.bow);
      at.addScaledVector(a.dir, 0.05);
      if (--a.through < 0) return arrowEnd(a, at);
    }
    a.trail.beam(at.clone().addScaledVector(a.dir, -Math.min(5 + a.level * 6, at.distanceTo(a.from))), at, 0.07 + a.level * 0.28);
    a.trail.mesh.visible = true;
    sprite(at, { color: TINT.bow, size: 0.18 + a.level * 0.5, grow: 0.4, life: 0.2, speed: 0.3, glow: 3, opacity: 0.8 });
    if (a.left <= 0) arrowEnd(a, a.level > 0.6 ? at : null);
  }

  // ---------- sword: the cut goes on through the air ----------
  function crescent(width) {
    const N = 28, pos = [], index = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = Math.PI * (0.05 + 0.9 * u), w = width * Math.sin(u * Math.PI) + 0.004, z = 0.45 * Math.sin(u * Math.PI);
      for (const r of [1 - w, 1]) pos.push(Math.cos(a) * r, Math.sin(a) * r - 0.62, z);
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    return g;
  }
  const wide = crescent(0.36), thin = crescent(0.12);
  const cuts = Array.from({ length: 6 }, () => {
    const m = add(new THREE.Group());
    m.add(new THREE.Mesh(wide, glowing(TINT.blade, 1.5)), new THREE.Mesh(thin, glowing(0xeaffff, 3.5)));
    return { m, busy: false, dir: V() };
  });
  let cutSide = 1;
  function slash(from, dir, level) {
    const c = next(cuts);
    c.m.position.copy(from);
    c.dir.copy(dir).normalize();
    c.m.lookAt(from.clone().add(c.dir));
    cutSide = -cutSide;
    c.m.rotateZ(level >= 1 ? rand(-0.12, 0.12) : cutSide * rand(0.3, 0.75));
    c.m.visible = true;
    Object.assign(c, { level, t: 0, life: 0.55 + level * 0.7, radius: 1.1 + level * 3.6, done: new Set(), bite: 0 });
  }
  function carry(c, dt) {
    c.t += dt;
    const speed = 30 - c.level * 6, k = c.t / c.life, r = c.radius * (0.35 + 0.65 * Math.min(1, c.t * 5));
    c.m.position.addScaledVector(c.dir, speed * dt);
    c.m.scale.setScalar(r);
    c.m.children.forEach((x, i) => x.material.color.set(i ? 0xeaffff : TINT.blade).multiplyScalar((i ? 3.5 : 1.6) * (1 - k * k)));
    c.m.updateMatrixWorld(true);
    if ((c.bite -= dt) <= 0) {
      c.bite = 0.025;
      const n = 5 + Math.round(c.level * 8);
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.1 + (0.8 * i) / (n - 1)), p = c.m.localToWorld(V(Math.cos(a) * 0.9, Math.sin(a) * 0.9 - 0.62, 0.3 * Math.sin(a)));
        if (p.y < 0.05) continue;
        if (knock(p, 0.28 + c.level * 0.3, c.dir, 4000 + 14000 * c.level, 5 + 6 * c.level, c.done, 6)) {
          for (let j = 0; j < 3; j++) chip(p, j ? 0xeaffff : TINT.blade, 0.016, 7, 0.4, 6, 6);
          play('metal', { vol: 0.35, rate: 1.9, gap: 0.07 });
        }
      }
    }
    if (c.level > 0.5) on.glow(c.m.position, 90 * (1 - k), TINT.blade);
    if (c.t >= c.life) c.busy = c.m.visible = false;
  }

  // ---------- hammer: out, lightning, back ----------
  let thrown = null;
  const flying = add(new THREE.Group());
  const sky = new Band(TINT.thunder, 160);
  scene.add(sky.mesh);
  let flash = 0;
  const strikes = [];
  function lightning(at) {
    const top = at.clone().add(V(rand(-4, 4), 30, rand(-4, 4))), lines = [{ points: jagged(top, at, 5, 0.1), width: 0.5, thin: 0.7 }];
    for (let i = 0; i < 3; i++) {
      const from = lines[0].points[(8 + i * 7) % lines[0].points.length];
      lines.push({ points: jagged(from, from.clone().add(V(rand(-5, 5), rand(-7, -2), rand(-5, 5))), 3, 0.18), width: 0.16 });
    }
    sky.draw(lines);
    flash = 0.22;
    on.glow(at, 300, TINT.thunder);
    play('boom', { vol: 1, rate: 1.5, wet: 1 });
    sweep(6000, 200, 0.4, 0.6);
    on.shake(0.5);
  }
  function hurl(level) {
    if (!flying.children.length) { const m = on.maul(); m.position.y = -0.2; m.scale.setScalar(1); flying.add(m); }
    const from = on.muzzle(), { at, normal } = target(45);
    if (normal) at.addScaledVector(normal, 0.25);
    flying.position.copy(from);
    flying.scale.setScalar(1.3 + level * 1.4);
    flying.visible = true;
    thrown = { level, from, to: at, t: 0, time: Math.max(0.16, from.distanceTo(at) / 38), back: false, done: new Set() };
    play('swing', { vol: 0.8, rate: 0.7 });
  }
  function land() {
    const { level, to } = thrown, at = to.clone(), big = 1 + 1.5 * level;
    lightning(at);
    on.explode(at.clone(), 0.15 + level * level * 1.6);
    on.fx.shockwave(at.clone().setY(Math.max(0, at.y - 0.3)), 3 + level * 9, TINT.thunder);
    on.fx.blow(at.clone(), big, TINT.thunder);
    on.punch(3);
    for (let i = 0, n = Math.round(level * 6); i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), r = rand(2, 5.5);
      strikes.push({ t: 0.12 + i * 0.11, at: at.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)) });
    }
  }
  function swingBack(dt) {
    const h = thrown;
    h.t += dt / h.time;
    const k = Math.min(1, Math.max(0, h.t)), end = h.back ? on.muzzle() : h.to; // below 0 while it still sticks where it struck
    flying.position.lerpVectors(h.from, end, h.back ? k * k : k);
    if (!h.back) flying.position.y += Math.sin(k * Math.PI) * 0.4;
    else flying.position.addScaledVector(V(-(end.z - h.from.z), 0, end.x - h.from.x).normalize(), Math.sin(k * Math.PI) * 2);
    flying.rotation.x -= dt * 24;
    flying.rotation.y = Math.atan2(h.from.x - h.to.x, h.from.z - h.to.z);
    knock(flying.position, 0.35 + h.level * 0.4, h.to.clone().sub(h.from).normalize(), 3000 + 8000 * h.level, 6, h.done, 8);
    sprite(flying.position, { color: TINT.thunder, size: 0.35 + h.level * 0.3, grow: 0.3, life: 0.18, glow: 3, opacity: 0.7 });
    on.glow(flying.position, 25, TINT.thunder);
    loop('spin', 0.25, 0.5 + 0.2 * Math.sin(time * 30));
    if (k < 1) return;
    if (!h.back) {
      land();
      thrown = { ...h, back: true, from: h.to.clone(), t: -0.25 / h.time, time: h.time * 1.1, done: new Set() };
    } else {
      thrown = null;
      flying.visible = false;
      play('metal', { vol: 0.8, rate: 0.6 });
      play('hit', { vol: 0.6, rate: 0.8 });
      on.shake(0.35);
    }
  }

  // ---------- wand: a stream of sparks, every sixth one bursts ----------
  const bead = new THREE.IcosahedronGeometry(0.06, 1), colors = [0xff6ad0, 0x6ae0ff, 0xffe066, 0x8cff8a];
  const bolts = Array.from({ length: 24 }, () => ({ m: add(new THREE.Mesh(bead, lit(0xffffff, 1))), busy: false, dir: V() }));
  let shot = 0;
  function spark() {
    const b = next(bolts), from = on.muzzle(), { at } = target(60);
    b.color = colors[shot % colors.length];
    b.star = shot++ % 6 === 5;
    b.m.position.copy(from);
    b.dir.copy(at).sub(from).normalize().add(V(rand(-0.025, 0.025), rand(-0.025, 0.025), rand(-0.025, 0.025))).normalize();
    b.m.material.color.set(b.color).multiplyScalar(4);
    b.m.scale.setScalar(b.star ? 2 : 1);
    b.m.visible = true;
    b.left = 2;
    sweep(rand(1100, 1500), 500, 0.12, 0.12, 'triangle');
    play('step', { vol: 0.12, rate: 2.4, gap: 0.08 });
  }
  function dart(b, dt) {
    const world = on.world(), step = 42 * dt, hit = world.raycast(b.m.position.clone(), b.dir.clone());
    if (!hit || hit.distance > step) {
      b.m.position.addScaledVector(b.dir, step);
      sprite(b.m.position, { color: b.color, size: b.star ? 0.22 : 0.11, grow: 0.3, life: 0.22, speed: 0.35, glow: 3, opacity: 0.8 });
      if ((b.left -= dt) <= 0) b.busy = b.m.visible = false;
      return;
    }
    const at = hit.point;
    b.busy = b.m.visible = false;
    knock(at, b.star ? 0.6 : 0.22, b.dir, b.star ? 6000 : 1400, b.star ? 7 : 2.5, null, b.star ? 16 : 3);
    if (b.star) { on.explode(at.clone().addScaledVector(hit.normal, 0.15), 0.05); on.fx.burst(at.clone(), 1.6, b.color, 0.35, 2); }
    for (let i = 0; i < (b.star ? 30 : 9); i++) chip(at, i % 3 ? b.color : 0xffffff, 0.014, rand(3, 9), rand(0.25, 0.7), 6, 6);
    sprite(at, { color: b.color, size: b.star ? 1.2 : 0.45, grow: 2, life: 0.16, glow: 4, opacity: 0.9 });
    on.glow(at, b.star ? 90 : 30, b.color);
  }

  // ---------- staff of lightning: holds on and jumps from thing to thing ----------
  const arc = new Band(TINT.zap, 420);
  scene.add(arc.mesh);
  let zapping = 0, jolt = 0;
  function zapTick() {
    const world = on.world(), from = on.muzzle(), { at, hit } = target(30), lines = [{ points: jagged(from, at, 4, 0.07), width: 0.13, thin: 0.9 }, { points: jagged(from, at, 5, 0.11), width: 0.05, thin: 0.9 }];
    zapping = 0.11;
    jolt++;
    if (hit) {
      const near = [];
      world.stir(at, 2);
      for (const piece of world.within(at, 2.4)) if (!piece.gone && !piece.ice) near.push([piece.pos.distanceTo(at) * rand(0.5, 1.5), piece]);
      near.sort((a, b) => a[0] - b[0]);
      let last = at;
      const chain = [hit.piece, ...near.filter(([, p]) => p !== hit.piece && p.pos.distanceTo(at) > 0.4).slice(0, 5).map(([, p]) => p)].filter(Boolean);
      chain.forEach((piece, i) => {
        if (piece.gone) return;
        const to = i ? piece.pos.clone() : at;
        if (i) lines.push({ points: jagged(last, to, 3, 0.2), width: 0.05 });
        const dir = to.clone().sub(i ? last : from).normalize();
        world.measure(piece);
        world.hit(piece, to.clone(), dir, { E: 2200, p: Math.min(piece.mass, 200) * (jolt % 3 ? 0.4 : 3), slow: jolt % 3 !== 0 });
        if (i < 3) for (let j = 0; j < 2; j++) chip(to, 0xdff0ff, 0.009, 6, 0.3, 6, 8);
        last = to;
      });
      on.glow(at, 90, TINT.zap);
      sprite(at, { color: TINT.zap, size: rand(0.4, 0.8), grow: 1.4, life: 0.09, glow: 4, opacity: 0.9 });
      if (jolt % 5 === 0) { on.scorch(at, hit.normal); sprite(at, { color: 0x3a3836, size: 0.2, grow: 4, life: 1, rise: 0.6, opacity: 0.35 }); }
    }
    for (let i = 0; i < 2; i++) { const k = lines[0].points[(3 + Math.floor(rand(0, 10))) % lines[0].points.length]; lines.push({ points: jagged(k, k.clone().add(V(rand(-0.8, 0.8), rand(-0.8, 0.8), rand(-0.8, 0.8))), 3, 0.25), width: 0.025 }); }
    arc.draw(lines);
    on.shake(0.18);
    play('metal', { vol: 0.12, rate: 2.2, gap: 0.09 });
    if (jolt % 4 === 0) sweep(rand(2500, 5000), 300, 0.12, 0.2);
  }

  // ---------- staffs of frost and fire: a cone in front ----------
  let spraying = 0, spent = 0;
  function spray(kind) {
    const fire = kind === 'drake', from = on.muzzle(), { at, normal, hit } = target(fire ? 11 : 12), dir = at.clone().sub(from).normalize(), far = from.distanceTo(at);
    spraying = 0.12;
    spent++;
    for (let i = 0; i < (fire ? 6 : 5); i++) {
      const v = dir.clone().add(V(rand(-0.12, 0.12), rand(-0.09, 0.12), rand(-0.12, 0.12))).multiplyScalar(rand(13, 19));
      const life = Math.min(0.62, (far + 0.6) / v.length()), p = from.clone().addScaledVector(v, rand(0, 0.07)); // spread over the time between two ticks: one unbroken stream
      if (fire) puff(p, v, 0.14, rand(8, 12), life, 0xffc040, 0xd8260a, i ? 2.6 : 4, 0.85);
      else puff(p, v, 0.1, rand(7, 11), life, 0xf0fbff, 0x8fcdf2, i ? 1 : 1.8, i ? 0.55 : 0.7);
    }
    for (let i = 0; i < 2; i++) chip(from.clone().addScaledVector(dir, rand(0.4, 2)), fire ? 0xffb030 : 0xd8f4ff, 0.012, 5, rand(0.2, 0.5), 6, fire ? -3 : 9);
    on.glow(from.clone().addScaledVector(dir, Math.min(3, far * 0.6)), fire ? 70 : 30, TINT[kind]);
    if (spent % 2) sweep(fire ? rand(260, 420) : rand(3200, 4200), fire ? 120 : 1800, 0.18, fire ? 0.32 : 0.14);
    if (fire) rumble(0.12);
    if (!hit) return;
    const world = on.world(), reach = 0.45 + far * 0.07;
    if (fire) {
      knock(at, reach, dir, 1100, 1.6, null, 8);
      if (spent % 7 === 0) { on.ignite(at.clone().addScaledVector(normal, 0.15), 3); on.scorch(at, normal, 1.6); }
      sprite(at, { color: 0xff8420, size: reach, grow: 2, life: 0.25, speed: 0.8, rise: 1.4, glow: 3, opacity: 0.8 });
      if (spent % 3 === 0) sprite(at, { color: 0x2c2825, size: 0.4, grow: 4, life: 1.5, rise: 1.2, opacity: 0.35 });
    } else {
      world.chill(at, reach + 0.5);
      if (spent % 3 === 0) knock(at, reach, dir, 900, 2, null, 6); // what is iced over breaks at a touch
      sprite(at, { color: 0xe4f6ff, size: reach, grow: 2, life: 0.6, speed: 0.6, opacity: 0.4 });
      for (let i = 0; i < 3; i++) chip(at, 0xcfefff, 0.02, 5, 0.5, 2, 10);
    }
  }

  // ---------- glove: push, or gather and throw ----------
  const held = new Map(); // piece -> place in the cloud
  let grab = null, holder = null;
  function drop(velocity) {
    const world = on.world();
    if (holder === world) for (const [piece, slot] of held) {
      if (piece.gone || !piece.body) continue;
      piece.body.setGravityScale(1, true);
      if (!velocity) continue;
      const v = velocity(piece, slot);
      piece.body.setLinvel(v, true);
      Object.assign(piece, { born: world.time, calm: 0, limit: 40, prevSpeed: v.length() });
    }
    held.clear();
    grab = null;
  }
  /** While the button is held: what is looked at comes loose and floats before you. */
  function gather(dt, level) {
    const world = on.world(), { origin, direction } = on.aim();
    if (holder !== world) { held.clear(); grab = null; holder = world; }
    grab ??= { at: target(30).at.clone(), due: 0 };
    const hover = origin.clone().addScaledVector(direction, 4.2 + level * 1.5).add(V(0, 0.5, 0));
    hover.y = Math.max(1.2, hover.y);
    if ((grab.due -= dt) <= 0) {
      grab.due = 0.11;
      const reach = 2 + level * 2.4, most = Math.round(45 + level * 110); // a whole armful of the street at the top stage
      if (held.size < most) {
        world.tear(grab.at.clone(), reach, 8 + Math.round(level * 14), 2600 + 6000 * level, (p) => hover.clone().sub(p.pos).setLength(5));
        for (const piece of world.loose(grab.at.clone(), reach + 0.4, 260)) {
          if (held.size >= most) break;
          if (held.has(piece) || piece.gone || !piece.body) continue;
          const n = held.size, a = n * 2.4, r = 0.3 + Math.sqrt(n) * 0.19;
          held.set(piece, V(Math.cos(a) * r, Math.sin(a * 0.7) * r * 0.6, Math.sin(a) * r));
          piece.body.setGravityScale(0, true);
        }
      }
    }
    const pull = 1 - Math.exp(-dt * 7), turn = time * 1.6;
    for (const [piece, slot] of held) {
      if (piece.gone || !piece.body) { held.delete(piece); continue; }
      const to = hover.clone().add(V(slot.x * Math.cos(turn) - slot.z * Math.sin(turn), slot.y, slot.x * Math.sin(turn) + slot.z * Math.cos(turn)));
      world.drag(piece, to.sub(piece.pos).multiplyScalar(5).clampLength(0, 16), pull);
      Object.assign(piece, { born: world.time, calm: 0, limit: 40, prevSpeed: 0 }); // carried: a bump on the way is no blow
      if (Math.random() < dt * 3) sprite(piece.pos, { color: TINT.gauntlet, size: 0.3, grow: 0.5, life: 0.3, glow: 2.5, opacity: 0.6 });
    }
    on.glow(hover, 30 + 60 * level, TINT.gauntlet);
    loop('pull', 0.2 + 0.3 * level, 0.8 + level);
  }
  function fling(level) {
    const { at } = target(45), { origin, direction } = on.aim();
    if (held.size) {
      const speed = 24 + level * 16;
      drop((piece) => at.clone().sub(piece.pos).normalize().add(V(rand(-0.05, 0.05), rand(-0.03, 0.07), rand(-0.05, 0.05))).multiplyScalar(speed * rand(0.85, 1.1)));
      if (level > 0.6) on.fx.blow(at.clone(), 1 + level, TINT.gauntlet);
    } else { // a shove of the open hand
      drop();
      const world = on.world(), from = origin.clone().addScaledVector(direction, 0.5);
      world.gust(from, direction.clone(), 9, 0.75, 700 + 900 * level);
      knock(at, 0.9, direction, 5000, 8, null, 20);
      on.fx.shockwave(at.clone().setY(Math.max(0, at.y - 0.6)), 3.5, TINT.gauntlet, 0.4);
    }
    on.fx.burst(origin.clone().addScaledVector(direction, 1.6), 1.4 + level, TINT.gauntlet, 0.3, 1.2);
    play('boom', { vol: 0.6 + level * 0.5, rate: 1.4 - level * 0.5, wet: 1 });
    sweep(300, 40, 0.6, 0.7, 'sine');
    on.shake(0.5 + level * 0.4);
    on.punch(3 + level * 6);
  }

  return {
    /** Attack with `name`, gathered to `level` (0..1). */
    fire(name, level) {
      const from = on.muzzle();
      if (name === 'bow') {
        const { at } = target(60), dir = at.sub(from).normalize();
        loose(from, dir, level, false);
        if (level >= 1) { // full draw: four more beside it
          const across = V().crossVectors(dir, UP).normalize();
          for (const [a, b] of [[-0.09, 0], [0.09, 0], [-0.045, 0.05], [0.045, 0.05]]) loose(from, dir.clone().addScaledVector(across, a).addScaledVector(UP, b), level, true);
        }
        play('swing', { vol: 0.6, rate: 1.7 });
        sweep(1800, 400, 0.35, 0.25 + level * 0.3, 'triangle');
        on.shake(0.15 + level * 0.3);
      } else if (name === 'blade') {
        const { at } = target(30), { origin, direction } = on.aim();
        slash(origin.clone().addScaledVector(direction, 1.3), at.sub(origin), level);
        play('swing', { vol: 0.8, rate: 1.25 - level * 0.4 });
        sweep(3500, 700, 0.28 + level * 0.3, 0.25 + level * 0.3);
        on.shake(0.2 + level * 0.5);
        if (level >= 1) { on.punch(7); sweep(120, 30, 0.8, 0.6, 'sine'); }
      } else if (name === 'thunder') hurl(level);
      else if (name === 'wand') spark();
      else if (name === 'zap') zapTick();
      else if (name === 'gauntlet') fling(level);
      else spray(name);
    },
    /** True while the thrown hammer is not back yet. */
    away: () => !!thrown,
    /** Once a frame. `holding`: the glove is in hand and gathering, with this strength. */
    update(dt, weapon, level) {
      time += dt;
      for (const a of arrows) if (a.busy) fly(a, dt);
      for (const c of cuts) if (c.busy) carry(c, dt);
      for (const b of bolts) if (b.busy) dart(b, dt);
      if (thrown) swingBack(dt);
      for (let i = strikes.length - 1; i >= 0; i--) {
        if ((strikes[i].t -= dt) > 0) continue;
        const { at } = strikes.splice(i, 1)[0];
        const down = on.world().raycast(at.clone().setY(at.y + 12), V(0, -1, 0));
        if (down) at.copy(down.point);
        lightning(at);
        on.explode(at.clone(), 0.2);
      }
      flash = Math.max(0, flash - dt);
      sky.mesh.visible = flash > 0;
      if (flash > 0) sky.mesh.material.uniforms.power.value = Math.min(1, flash * 6) * (0.7 + 0.3 * Math.sin(time * 90));
      zapping = Math.max(0, zapping - dt);
      arc.mesh.visible = zapping > 0 && weapon === 'zap';
      if (arc.mesh.visible) loop('laser', 0.4, 1.5 + rand(-0.3, 0.3));
      spraying = Math.max(0, spraying - dt);
      if (spraying > 0 && (weapon === 'drake' || weapon === 'frost')) loop('wind', weapon === 'drake' ? 0.45 : 0.3, weapon === 'drake' ? 0.8 : 2.2);
      if (weapon === 'gauntlet' && level > 0) gather(dt, level);
      else if (weapon !== 'gauntlet' && (grab || held.size)) drop(() => V());
      for (const p of puffs) {
        if (!p.s.visible) continue;
        if ((p.life -= dt) <= 0) { p.s.visible = false; continue; }
        const k = 1 - p.life / p.max;
        p.vel.multiplyScalar(Math.exp(-dt * 2.2));
        p.s.position.addScaledVector(p.vel, dt);
        p.s.position.y += k * dt * 1.2;
        p.s.scale.setScalar(p.size * (1 + (p.grow - 1) * Math.sqrt(k)));
        p.s.material.color.lerpColors(p.from, p.to, k);
        p.s.material.opacity = p.opacity * (1 - k * k);
      }
    },
    /** Another place: nothing of the old one is left. */
    clear() {
      for (const x of [...arrows, ...cuts, ...bolts]) x.busy = x.m.visible = false;
      for (const a of arrows) a.trail.mesh.visible = false;
      for (const p of puffs) p.s.visible = false;
      thrown = null;
      flying.visible = sky.mesh.visible = arc.mesh.visible = false;
      strikes.length = 0;
      flash = zapping = spraying = 0;
      held.clear();
      grab = null;
    },
  };
}
