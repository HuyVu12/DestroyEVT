// What gathering power looks like, at the business end of whatever is in hand: a small hard core of light, sparks pulled
// into it, arcs that crackle off it, one turning ring for every stage reached and a shock ring when a stage is reached.
// Everything lives in the view scene, so it sits on the weapon; a few sprites and two small buffers.
import * as THREE from 'three';

const canvas = (size, draw) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const fade = (stops) => canvas(64, (g, r) => {
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [at, a] of stops) grad.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, r * 2, r * 2);
});
/** A spell circle: two thin rings with short strokes between them. */
const circle = (strokes) => canvas(256, (g, r) => {
  g.translate(r, r);
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  for (const k of [0.94, 0.76]) { g.beginPath(); g.arc(0, 0, r * k, 0, Math.PI * 2); g.stroke(); }
  for (let i = 0; i < strokes; i++) {
    g.save();
    g.rotate((i / strokes) * Math.PI * 2);
    g.lineWidth = i % 3 ? 3 : 7;
    g.beginPath();
    g.moveTo(r * 0.78, 0);
    g.lineTo(r * 0.92, (i % 2 ? 1 : -1) * r * 0.05);
    g.stroke();
    g.restore();
  }
});

const SPARKS = 90, ARCS = 6, JOINTS = 5, WHITE = new THREE.Color(1, 1, 1);
const rand = (a, b) => a + Math.random() * (b - a);

export function makeChargeFx(scene) {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 10;
  scene.add(group);
  const glowing = { blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true };
  const sprite = (map) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, ...glowing }));
    group.add(s);
    return s;
  };
  const halo = sprite(fade([[0, 0.55], [0.35, 0.22], [1, 0]]));
  const core = sprite(fade([[0, 1], [0.22, 0.95], [0.42, 0.25], [1, 0]]));
  const rings = [circle(12), circle(18), circle(24)].map(sprite);
  const shock = sprite(canvas(128, (g, r) => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(r, r, r - 6, 0, Math.PI * 2); g.stroke(); }));

  const buffer = (count) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    return geo;
  };
  const dots = buffer(SPARKS), bolts = buffer(ARCS * JOINTS * 2);
  const points = new THREE.Points(dots, new THREE.PointsMaterial({ map: fade([[0, 1], [0.4, 0.8], [1, 0]]), size: 0.014, vertexColors: true, ...glowing }));
  const lines = new THREE.LineSegments(bolts, new THREE.LineBasicMaterial({ vertexColors: true, ...glowing }));
  for (const o of [points, lines]) { o.frustumCulled = false; group.add(o); }
  // each spark comes in from somewhere around, swirling, faster the closer it gets
  const sparks = Array.from({ length: SPARKS }, () => ({ t: Math.random(), a: 0, b: 0, speed: 1 }));
  const fresh = (s) => Object.assign(s, { a: rand(0, Math.PI * 2), b: rand(-0.7, 0.7), speed: rand(1.1, 2.2) });
  sparks.forEach(fresh);

  const color = new THREE.Color(), tmp = new THREE.Color();
  let shockAge = 1, clock = 0, rearc = 0;

  return {
    /** A stage has been reached: a ring runs outwards. */
    burst() { shockAge = 0; },
    clear() { group.visible = false; shockAge = 1; },
    /**
     * at: where, in the view scene. p: 0..1 of the whole charge. level: the strength reached. stage: rings earned.
     * hex: the colour of what is in hand.
     */
    update(dt, at, p, level, stage, hex) {
      group.visible = true;
      group.position.copy(at);
      clock += dt;
      color.set(hex);
      const beat = 1 + 0.14 * Math.sin(clock * (18 + 30 * p));
      core.material.color.copy(color).lerp(WHITE, 0.55).multiplyScalar(1.2 + 1.6 * p);
      core.scale.setScalar((0.025 + 0.05 * p + 0.008 * stage) * beat);
      halo.material.color.copy(color).multiplyScalar(0.9 + p);
      halo.scale.setScalar((0.09 + 0.14 * p) * (2 - beat));

      rings.forEach((ring, i) => {
        ring.visible = stage > i;
        if (!ring.visible) return;
        ring.material.color.copy(color).multiplyScalar(1.6);
        ring.material.opacity = 0.85 - 0.18 * i;
        ring.material.rotation = clock * (i % 2 ? -1 : 1) * (1.4 + i + 2 * p);
        ring.scale.setScalar(0.11 + 0.048 * i + 0.006 * Math.sin(clock * 9 + i * 2));
      });
      shockAge += dt / 0.32;
      shock.visible = shockAge < 1;
      if (shock.visible) {
        shock.material.color.copy(color).lerp(WHITE, 0.3).multiplyScalar(2);
        shock.material.opacity = 0.6 * (1 - shockAge);
        shock.scale.setScalar(0.05 + 0.55 * (1 - (1 - shockAge) ** 3));
      }

      const n = Math.min(SPARKS, Math.round(26 + 64 * p)), reach = 0.13 + 0.12 * p;
      const pos = dots.attributes.position.array, col = dots.attributes.color.array;
      for (let i = 0; i < n; i++) {
        const s = sparks[i];
        s.t += dt * s.speed * (0.7 + 1.5 * p);
        if (s.t >= 1) { fresh(s); s.t %= 1; }
        const r = reach * (1 - s.t * s.t) + 0.008, a = s.a + s.t * 2.6, c = Math.cos(s.b);
        pos.set([Math.cos(a) * c * r, Math.sin(a) * c * r, Math.sin(s.b) * r], i * 3);
        tmp.copy(color).lerp(WHITE, s.t * s.t * 0.7).multiplyScalar(0.35 + 2 * s.t);
        col.set([tmp.r, tmp.g, tmp.b], i * 3);
      }
      dots.setDrawRange(0, n);
      dots.attributes.position.needsUpdate = dots.attributes.color.needsUpdate = true;

      // arcs jump to a new shape thirty times a second
      const arcs = Math.min(ARCS, stage * 2 + (level > 0.5 ? 1 : 0));
      lines.visible = arcs > 0;
      if (arcs && (rearc -= dt) <= 0) {
        rearc = 1 / 30;
        const v = bolts.attributes.position.array, w = bolts.attributes.color.array, long = 0.07 + 0.025 * stage;
        let o = 0;
        for (let i = 0; i < arcs; i++) {
          const a = rand(0, Math.PI * 2), z = rand(-0.5, 0.5);
          let x0 = 0, y0 = 0, z0 = 0;
          for (let j = 1; j <= JOINTS; j++) {
            const r = (long * j) / JOINTS;
            const x1 = Math.cos(a) * r + rand(-0.018, 0.018), y1 = Math.sin(a) * r + rand(-0.018, 0.018), z1 = z * r + rand(-0.012, 0.012);
            v.set([x0, y0, z0, x1, y1, z1], o);
            tmp.copy(color).lerp(WHITE, 0.5).multiplyScalar(2.4 * (1 - (j - 1) / JOINTS));
            w.set([tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b], o);
            o += 6;
            x0 = x1; y0 = y1; z0 = z1;
          }
        }
        bolts.setDrawRange(0, o / 3);
        bolts.attributes.position.needsUpdate = bolts.attributes.color.needsUpdate = true;
      }
    },
  };
}
