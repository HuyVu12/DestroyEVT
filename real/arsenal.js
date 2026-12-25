// More first-person weapons, built with the parts kit of weapons.js. Barrels point to -z.
import * as THREE from 'three';
import { SPELLS } from './magic.js';
import { circleMaterial, circleTexture } from './spellshaders.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// ---------- pages of the spell book ----------
/** Emblem of a spell in a circle of radius 1. */
const EMBLEMS = {
  fire(g) { g.beginPath(); g.moveTo(0, -0.62); g.bezierCurveTo(0.12, -0.2, 0.55, -0.1, 0.42, 0.34); g.bezierCurveTo(0.34, 0.66, -0.34, 0.66, -0.42, 0.34); g.bezierCurveTo(-0.5, 0.05, -0.2, 0, -0.22, -0.24); g.bezierCurveTo(-0.05, -0.18, 0.02, -0.4, 0, -0.62); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(0, 0.36, 0.13, 0.2, 0, 0, 7); g.fill(); },
  hole(g) { g.beginPath(); g.arc(0, 0, 0.26, 0, 7); g.fill(); for (let i = 0; i < 3; i++) { g.beginPath(); for (let k = 0; k <= 30; k++) { const a = (i / 3) * TAU + k * 0.13, r = 0.32 + k * 0.0125; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); } },
  meteor(g) { g.beginPath(); g.arc(-0.24, 0.26, 0.26, 0, 7); g.fill(); for (const [a, b, l] of [[0, -0.06, 0.62], [0.2, 0.12, 0.5], [-0.2, -0.24, 0.5]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(a + l * 0.7, b - l * 0.7); g.stroke(); } },
  bolt(g) { g.beginPath(); for (const [x, y] of [[0.16, -0.66], [-0.32, 0.08], [-0.03, 0.08], [-0.18, 0.66], [0.34, -0.12], [0.05, -0.12]]) g.lineTo(x, y); g.closePath(); g.fill(); },
  ice(g) { for (let i = 0; i < 6; i++) { g.save(); g.rotate((i / 6) * TAU); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.62); for (const y of [-0.28, -0.44]) { g.moveTo(-0.14, y - 0.12); g.lineTo(0, y); g.lineTo(0.14, y - 0.12); } g.stroke(); g.restore(); } },
  storm(g) { for (let i = 0; i < 6; i++) { const w = 0.56 - i * 0.085; g.beginPath(); g.ellipse(Math.sin(i * 1.3) * 0.07, -0.5 + i * 0.2, w, 0.075, 0, 0.5, TAU + 0.1); g.stroke(); } },
  float(g) { for (const [x, y, s] of [[0, -0.32, 0.17], [-0.34, 0.02, 0.12], [0.34, 0.02, 0.12]]) { g.save(); g.translate(x, y); g.rotate(0.6 + x); g.strokeRect(-s, -s, s * 2, s * 2); g.restore(); } for (const x of [-0.3, 0, 0.3]) { g.beginPath(); g.moveTo(x, 0.62); g.lineTo(x, 0.32); g.moveTo(x - 0.09, 0.42); g.lineTo(x, 0.32); g.lineTo(x + 0.09, 0.42); g.stroke(); } },
  shock(g) { g.beginPath(); g.arc(-0.42, 0, 0.12, 0, 7); g.fill(); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-0.42, 0, 0.3 + i * 0.22, -0.75, 0.75); g.stroke(); } },
  ray(g) { g.beginPath(); g.moveTo(-0.13, -0.66); g.lineTo(0.13, -0.66); g.lineTo(0.2, 0.32); g.lineTo(-0.2, 0.32); g.fill(); g.beginPath(); g.ellipse(0, 0.42, 0.56, 0.17, 0, 0, 7); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.34, -0.42); g.lineTo(s * 0.34, 0.08); g.stroke(); } },
  quake(g) { g.beginPath(); g.moveTo(-0.66, 0.12); g.lineTo(-0.16, 0.12); g.lineTo(0, 0.34); g.lineTo(-0.1, 0.5); g.lineTo(0.04, 0.66); g.moveTo(0, 0.34); g.lineTo(0.18, 0.12); g.lineTo(0.66, 0.12); g.stroke(); for (const [x, h, w] of [[-0.36, 0.42, 0.16], [0.02, 0.7, 0.2], [0.42, 0.34, 0.14]]) { g.beginPath(); g.moveTo(x - w, 0.02); g.lineTo(x, 0.02 - h); g.lineTo(x + w, 0.02); g.fill(); } },
  wave(g) { g.beginPath(); g.moveTo(-0.66, 0.34); g.bezierCurveTo(-0.3, 0.3, -0.4, -0.55, 0.16, -0.55); g.bezierCurveTo(0.56, -0.55, 0.62, -0.1, 0.34, -0.06); g.bezierCurveTo(0.14, -0.04, 0.12, -0.28, 0.28, -0.28); g.stroke(); g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(-0.66 + i * 0.055, 0.5 + Math.sin(i * 0.8) * 0.08); g.stroke(); },
  dragon(g) { g.beginPath(); for (const [x, y] of [[0.62, -0.18], [0.2, -0.26], [0.1, -0.64], [-0.06, -0.3], [-0.34, -0.6], [-0.3, -0.18], [-0.6, 0.1], [-0.42, 0.5], [0.06, 0.66], [-0.12, 0.34], [0.02, 0.14], [0.3, 0.22], [0.58, 0.14], [0.2, 0.02], [0.62, -0.02]]) g.lineTo(x, y); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0.08, -0.12, 0.07, 0, 7); g.fill(); },
  giant(g) { g.save(); g.rotate(0.6); g.fillRect(-0.42, -0.62, 0.84, 0.4); g.fillRect(-0.08, -0.22, 0.16, 0.86); g.fillRect(-0.13, 0.54, 0.26, 0.12); g.restore(); for (const a of [-2.6, -2.1, -1.6]) { g.beginPath(); g.moveTo(Math.cos(a) * 0.56, Math.sin(a) * 0.56); g.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72); g.stroke(); } },
  swords(g) { for (const [x, y, s] of [[0, 0.04, 1], [-0.38, -0.14, 0.72], [0.38, -0.14, 0.72]]) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(0, 0.64); g.lineTo(-0.11, 0.42); g.lineTo(-0.08, -0.28); g.lineTo(0.08, -0.28); g.lineTo(0.11, 0.42); g.fill(); g.fillRect(-0.24, -0.38, 0.48, 0.1); g.fillRect(-0.05, -0.62, 0.1, 0.24); g.restore(); } },
  volcano(g) { g.beginPath(); for (const [x, y] of [[-0.66, 0.62], [-0.22, -0.08], [-0.08, 0.06], [0.06, -0.1], [0.22, -0.06], [0.66, 0.62]]) g.lineTo(x, y); g.closePath(); g.fill(); for (const [x, y, r] of [[0, -0.34, 0.11], [-0.34, -0.46, 0.08], [0.36, -0.4, 0.09], [0.12, -0.6, 0.06]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } },
  nova(g) { g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 0.2 : i % 4 ? 0.46 : 0.68; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.beginPath(); g.arc(0, 0, 0.56, 0.5, 1.1); g.stroke(); g.beginPath(); g.arc(0, 0, 0.56, 3.6, 4.2); g.stroke(); },
  golem(g) { g.fillRect(-0.3, -0.3, 0.6, 0.5); g.fillRect(-0.44, -0.12, 0.16, 0.3); for (const x of [-0.2, -0.07, 0.07, 0.2]) { g.beginPath(); g.arc(x, -0.4, 0.09, 0, 7); g.fill(); } g.beginPath(); g.moveTo(-0.3, 0.42); g.lineTo(-0.1, 0.5); g.lineTo(-0.16, 0.66); g.moveTo(0.05, 0.6); g.lineTo(0.3, 0.42); g.stroke(); },
  firenado(g) { for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(Math.sin(i * 1.7) * 0.07, -0.56 + i * 0.3, 0.52 - i * 0.11, 0.1, 0, 0.35, TAU + 0.05 - 0.35); g.stroke(); } g.beginPath(); g.arc(0, 0.5, 0.12, 0, 7); g.fill(); },
  acid(g) { g.beginPath(); g.moveTo(0, -0.66); g.bezierCurveTo(0.12, -0.36, 0.44, -0.08, 0.44, 0.16); g.bezierCurveTo(0.44, 0.44, 0.22, 0.6, 0, 0.6); g.bezierCurveTo(-0.22, 0.6, -0.44, 0.44, -0.44, 0.16); g.bezierCurveTo(-0.44, -0.08, -0.12, -0.36, 0, -0.66); g.fill(); for (const [x, y, r] of [[-0.56, -0.3, 0.08], [0.56, -0.42, 0.06], [0.5, 0.5, 0.05]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); } },
  nuke(g) { g.beginPath(); g.ellipse(0, -0.15, 0.5, 0.3, 0, Math.PI, 2 * Math.PI); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-0.12, -0.12); g.lineTo(-0.2, 0.5); g.lineTo(0.2, 0.5); g.lineTo(0.12, -0.12); g.fill(); g.fillRect(-0.4, 0.5, 0.8, 0.07); },
  still(g) { g.beginPath(); g.arc(0, 0, 0.62, 0, 7); g.stroke(); g.beginPath(); for (const [x, y] of [[-0.24, -0.34], [0.24, -0.34], [-0.24, 0.34], [0.24, 0.34]]) g.lineTo(x, y); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-0.3, -0.36); g.lineTo(0.3, -0.36); g.moveTo(-0.3, 0.36); g.lineTo(0.3, 0.36); g.stroke(); },
};
/** The same emblem as a picture for the menus. */
export function emblem(id, color, size = 128) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d');
  g.translate(size / 2, size / 2); g.scale(size * 0.68, size * 0.68);
  g.strokeStyle = g.fillStyle = color; g.lineWidth = 0.085; g.lineCap = g.lineJoin = 'round';
  EMBLEMS[id](g);
  return c.toDataURL();
}
const css = (hex, k = 1) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

/** Two old pages: text on the left, emblem and name on the right. Returns [ink on paper, glowing ink]. */
function pages(spell, i) {
  const W = 1024, H = 640, canvas = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const paper = canvas(), ink = canvas(), p = paper.getContext('2d'), g = ink.getContext('2d');
  let seed = 31 + i * 17;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const base = p.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 640);
  base.addColorStop(0, '#e6d3a4'); base.addColorStop(0.7, '#cdb27c'); base.addColorStop(1, '#8a6a3c');
  p.fillStyle = base; p.fillRect(0, 0, W, H);
  for (let k = 0; k < 70; k++) { const x = random() * W, y = random() * H, r = 10 + random() * 70, s = p.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(94,62,24,${0.03 + random() * 0.09})`); s.addColorStop(1, 'rgba(94,62,24,0)'); p.fillStyle = s; p.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let k = 0; k < 2600; k++) { p.fillStyle = random() < 0.5 ? 'rgba(80,54,22,.12)' : 'rgba(255,244,214,.14)'; p.fillRect(random() * W, random() * H, 1 + random() * 5, 1); }
  const fold = p.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0);
  fold.addColorStop(0, 'rgba(50,30,10,0)'); fold.addColorStop(0.5, 'rgba(40,24,8,.62)'); fold.addColorStop(1, 'rgba(50,30,10,0)');
  p.fillStyle = fold; p.fillRect(W / 2 - 90, 0, 180, H);
  // left: a drop capital and lines of a made-up hand
  p.strokeStyle = '#3b2412'; p.lineCap = 'round';
  p.strokeRect(44, 40, W / 2 - 120, H - 80);
  p.font = 'italic 700 92px Georgia, "Times New Roman", serif'; p.fillStyle = css(spell.color, 0.45); p.fillText(spell.name[0], 66, 136);
  for (let row = 0; row < 13; row++) {
    let x = row < 2 ? 168 : 66;
    const y = 88 + row * 40, end = W / 2 - 100 - random() * 50;
    p.lineWidth = 2.6;
    while (x < end) { const n = 2 + ((random() * 5) | 0); p.beginPath(); p.moveTo(x, y); for (let k = 0; k < n; k++) { x += 9; p.quadraticCurveTo(x - 7, y - 6 - random() * 16, x, y + (random() - 0.5) * 5); } p.stroke(); x += 14; }
  }
  // right: emblem inside a ring, name below
  const draw = (c, tone, thick) => {
    c.save();
    c.translate(W * 0.755, H * 0.43);
    c.strokeStyle = c.fillStyle = tone; c.lineCap = c.lineJoin = 'round';
    const R = 178;
    for (const [r, w] of [[1, 5], [0.93, 2]]) { c.lineWidth = w * thick; c.beginPath(); c.arc(0, 0, R * r, 0, 7); c.stroke(); }
    for (let k = 0; k < 24; k++) { c.save(); c.rotate((k / 24) * TAU); c.lineWidth = 2 * thick; c.beginPath(); c.moveTo(0, -R * 1.02); c.lineTo(0, -R * (k % 3 ? 1.07 : 1.14)); c.stroke(); c.restore(); }
    const mark = canvas(), m = mark.getContext('2d'); // apart, since an emblem may cut holes
    m.translate(W / 2, H / 2); m.scale(R, R); m.strokeStyle = m.fillStyle = tone; m.lineWidth = 0.055 * thick; m.lineCap = m.lineJoin = 'round';
    EMBLEMS[spell.id](m);
    c.drawImage(mark, -W / 2, -H / 2);
    c.font = 'italic 700 54px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.fillText(spell.name, 0, R + 92);
    c.restore();
  };
  draw(p, '#2c190b', 1.25);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.shadowColor = '#fff'; g.shadowBlur = 16;
  draw(g, '#fff', 0.8);
  const map = new THREE.CanvasTexture(paper), glow = new THREE.CanvasTexture(ink);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = glow.anisotropy = 4;
  return { map, glow };
}

/** `kit` comes from weapons.js: add, box, tube, hand, under and the metals. */
export function arsenal({ add, box, tube, hand, under, metals: { gunmetal, blued, steel, polymer, walnut, olive, brass, leather } }) {
  const paint = (color, roughness = 0.42) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.3, roughnessMap: gunmetal.roughnessMap, normalMap: gunmetal.normalMap, normalScale: new THREE.Vector2(0.15, 0.15) });
  const lit = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

  function book() {
    const g = new THREE.Group(), tome = new THREE.Group(), W = 0.25, H = 0.31;
    tome.position.set(-0.27, 0.005, -0.06);
    tome.scale.setScalar(0.86);
    tome.rotation.set(0.72, 0.16, 0.05);
    g.add(tome);
    const cover = Object.assign(leather.clone(), { color: new THREE.Color(0x4a1c18) }), edge = new THREE.MeshStandardMaterial({ color: 0xcbb282, roughness: 0.95 });
    for (const s of [-1, 1]) {
      const board = box(tome, cover, s * (W / 2 + 0.012), -0.024, 0, W + 0.012, 0.012, H + 0.02);
      board.rotation.z = s * 0.05;
      for (const z of [-1, 1]) { // brass corners and a clasp
        const c = box(tome, brass, s * (W - 0.012), -0.017, z * (H / 2 - 0.012), 0.05, 0.016, 0.05);
        c.rotation.z = s * 0.05;
      }
      add(tome, brass, new THREE.SphereGeometry(0.008, 10, 8), s * (W - 0.02), -0.008, z0(s) * 0.12);
    }
    function z0(s) { return s * 0.6; }
    tube(tome, cover, 0, -0.026, 0, 0.018, H + 0.02);
    for (const z of [-0.11, 0, 0.11]) tube(tome, brass, 0, -0.026, z, 0.0195, 0.008);
    // the open block of pages: rises from the fold and falls to the edge
    const lift = (u) => { const x = Math.abs(u); return 0.03 * Math.sin(Math.min(1, x * 2.6) * Math.PI * 0.5) * (1 - 0.55 * x) - 0.004; };
    const sheet = (from, to, n) => {
      const geo = new THREE.PlaneGeometry(1, H - 0.008, n, 1).rotateX(-Math.PI / 2), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) { const u = from + (p.getX(i) + 0.5) * (to - from); p.setX(i, u * (W - 0.008)); p.setY(i, lift(u)); uv.setX(i, (u + 1) / 2); }
      geo.computeVertexNormals();
      return geo;
    };
    const made = [], spread = (i) => (made[i] ??= pageFor(SPELLS[i], i)), open = new THREE.Mesh(sheet(-1, 1, 40), spread(0));
    tome.add(open);
    for (const s of [-1, 1]) { // cut edges of the pages
      const block = new THREE.PlaneGeometry(1, 1, 20, 1), p = block.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5; p.setXYZ(i, u * 2 * (W - 0.008) - (W - 0.008), p.getY(i) > 0 ? lift(u * 2 - 1) : -0.018, (s * (H - 0.008)) / 2); }
      block.computeVertexNormals();
      tome.add(new THREE.Mesh(block, Object.assign(edge, { side: THREE.DoubleSide })));
      box(tome, edge, s * (W - 0.009), -0.012, 0, 0.002, 0.016, H - 0.01);
    }
    const leaf = new THREE.Group(), page = new THREE.Mesh(sheet(0, 1, 16), Object.assign(new THREE.MeshStandardMaterial({ color: 0xd8c08c, roughness: 0.95 }), { side: THREE.DoubleSide }));
    leaf.add(page);
    leaf.visible = false;
    tome.add(leaf);
    hand(tome, -0.13, -0.055, 0.1, { r: 0.034, left: true, turn: [-1.35, 0.35, 0.5], arm: [-0.1, -0.75, 1] });
    // the casting hand: fingers half open, runes turning in front of the palm
    const caster = new THREE.Group();
    caster.position.set(0.2, 0.02, 0.02);
    g.add(caster);
    hand(caster, 0, 0, 0, { r: 0.05, turn: [0.35, 0.5, -0.35], arm: [0.35, -0.6, 1] });
    const rune = circleTexture(256), rings = [0.095, 0.055].map((r, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), circleMaterial(rune)); m.position.set(-0.035, 0.055 + i * 0.01, -0.13 - i * 0.05); caster.add(m); return m; });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial());
    orb.position.set(-0.035, 0.055, -0.13);
    caster.add(orb);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), circleMaterial(rune));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.075;
    halo.scale.setScalar(0.42);
    tome.add(halo);
    let turning = 1, back = 1, shown = 0, tone = new THREE.Color(SPELLS[0].color);
    return {
      group: g, muzzle: V(0.165, 0.075, -0.18), action: caster, tint: tone,
      /** Turn to another spell. */
      show(i, dir = 1) {
        if (i === shown) return;
        shown = i; back = dir; turning = 0;
        tone.set(SPELLS[i].color);
      },
      update(dt, t, since) {
        if (turning < 1) {
          turning = Math.min(1, turning + dt * 3.2);
          leaf.visible = turning < 1;
          const k = back > 0 ? turning : 1 - turning;
          leaf.rotation.z = k * Math.PI;
          leaf.position.y = Math.sin(k * Math.PI) * 0.012 + 0.002;
          if (turning > 0.45) open.material = spread(shown);
        }
        const push = since < 0.5 ? Math.sin(Math.min(1, since / 0.28) * Math.PI) : 0, beat = 1 + 0.12 * Math.sin(t * 5), hot = 1 + Math.max(0, 1 - since * 2.5) * 2.5;
        caster.position.set(0.2 - push * 0.05, 0.02 + push * 0.035, 0.02 - push * 0.14);
        caster.rotation.x = push * -0.35;
        rings.forEach((r, i) => { r.rotation.z = t * (i ? -1.6 : 0.8) * (1 + hot * 0.3); r.scale.setScalar((0.85 + 0.15 * hot) * (i ? beat : 1)); r.material.color.copy(tone).multiplyScalar(0.8 * hot); });
        orb.material.color.copy(tone).multiplyScalar(3 * hot).addScalar(0.6);
        orb.scale.setScalar(0.7 * beat * (0.7 + 0.3 * hot));
        halo.rotation.z = t * 0.5;
        halo.material.color.copy(tone).multiplyScalar(0.1 * beat * hot);
        open.material.emissive.copy(tone);
        open.material.emissiveIntensity = 1.1 * beat * (0.7 + 0.3 * hot);
        tome.position.y = 0.005 + Math.sin(t * 1.6) * 0.004;
      },
    };
  }
  function pageFor(spell, i) {
    const { map, glow } = pages(spell, i);
    return new THREE.MeshStandardMaterial({ map, color: 0x9a8f80, emissive: spell.color, emissiveMap: glow, roughness: 0.92 });
  }

  function minigun() {
    const g = new THREE.Group(), barrels = new THREE.Group();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; tube(barrels, blued, Math.cos(a) * 0.04, Math.sin(a) * 0.04, -0.44, 0.0125, 0.68); tube(barrels, polymer, Math.cos(a) * 0.04, Math.sin(a) * 0.04, -0.781, 0.007, 0.004); }
    for (const z of [-0.2, -0.46, -0.72]) { tube(barrels, gunmetal, 0, 0, z, 0.06, 0.022); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; tube(barrels, steel, Math.cos(a) * 0.053, Math.sin(a) * 0.053, z, 0.005, 0.027); } }
    tube(barrels, steel, 0, 0, -0.45, 0.014, 0.62);
    g.add(barrels);
    tube(g, gunmetal, 0, 0, -0.03, 0.075, 0.2);
    tube(g, blued, 0, 0, -0.135, 0.08, 0.02);
    box(g, gunmetal, 0, 0.0, 0.12, 0.12, 0.13, 0.14);
    tube(g, olive, 0.075, 0.055, 0.08, 0.034, 0.17); // electric motor
    for (let i = 0; i < 5; i++) tube(g, blued, 0.075, 0.055, 0.02 + i * 0.03, 0.036, 0.006);
    // feed chute: a curved ladder of links with rounds in it, down to a box
    for (let i = 0; i < 9; i++) { const a = i * 0.17, x = -0.09 - Math.sin(a) * 0.2, y = 0.02 - (1 - Math.cos(a)) * 0.24; box(g, blued, x, y, 0.03, 0.022, 0.014, 0.1, 0, 0, a); tube(g, brass, x, y + 0.011, 0.02, 0.0065, 0.075); }
    box(g, olive, -0.31, -0.25, 0.04, 0.17, 0.16, 0.22);
    box(g, blued, -0.31, -0.165, 0.04, 0.178, 0.014, 0.228);
    // carrying handle and rear grip
    for (const z of [-0.09, 0.05]) box(g, gunmetal, 0, 0.1, z, 0.018, 0.08, 0.018);
    tube(g, polymer, 0, 0.145, -0.02, 0.017, 0.19);
    box(g, polymer, 0, -0.09, 0.17, 0.04, 0.12, 0.05, 0.25);
    hand(g, 0, -0.09, 0.17, { r: 0.021, trigger: true, turn: [0.25, 0, 0] });
    hand(g, 0, 0.145, -0.02, { r: 0.018, left: true, turn: new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0)), arm: [-1, -0.7, 0.5] });
    const heat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    tube(g, heat, 0, 0, -0.7, 0.056, 0.16);
    let angle = 0, warmth = 0;
    return {
      group: g, muzzle: V(0, 0.02, -0.82), action: barrels, eject: V(0.08, -0.05, 0.02),
      update(dt, t, since, power) {
        angle += power * dt * 60;
        barrels.rotation.z = angle;
        warmth += ((since < 0.1 ? 1 : 0) - warmth) * (1 - Math.exp(-dt * (since < 0.1 ? 0.5 : 0.35)));
        heat.color.setRGB(1.3 * warmth, 0.22 * warmth, 0.02 * warmth);
        g.rotation.x += 0.07; g.rotation.y += 0.1;
        if (since < 0.05) g.position.x += (Math.random() - 0.5) * 0.004;
      },
    };
  }

  function launcher() {
    const g = new THREE.Group(), drum = new THREE.Group();
    tube(g, gunmetal, 0, 0.03, -0.36, 0.031, 0.26);
    tube(g, blued, 0, 0.03, -0.49, 0.035, 0.02);
    tube(g, polymer, 0, 0.03, -0.501, 0.024, 0.004);
    drum.position.set(0, 0, -0.12);
    tube(drum, gunmetal, 0, 0, 0, 0.078, 0.2);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 2; tube(drum, polymer, Math.cos(a) * 0.046, Math.sin(a) * 0.046, -0.1015, 0.0215, 0.002); tube(drum, brass, Math.cos(a) * 0.046, Math.sin(a) * 0.046, 0.101, 0.0215, 0.006); const b = a + TAU / 12; tube(drum, blued, Math.cos(b) * 0.075, Math.sin(b) * 0.075, 0, 0.011, 0.19); }
    g.add(drum);
    for (const z of [-0.235, -0.008]) tube(g, blued, 0, 0, z, 0.08, 0.018);
    box(g, blued, 0, 0.088, -0.12, 0.03, 0.014, 0.25);
    box(g, polymer, 0, 0.135, -0.1, 0.04, 0.06, 0.09); // reflex sight
    add(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3020).multiplyScalar(3) }), new THREE.SphereGeometry(0.0025, 8, 6), 0, 0.142, -0.053);
    box(g, gunmetal, 0, 0, 0.05, 0.05, 0.1, 0.12);
    box(g, polymer, 0, -0.092, 0.08, 0.042, 0.12, 0.05, 0.3);
    box(g, polymer, 0, -0.055, -0.33, 0.036, 0.1, 0.038);
    for (const y of [0.02, -0.03]) tube(g, blued, 0, y, 0.2, 0.011, 0.22);
    box(g, polymer, 0, -0.015, 0.32, 0.045, 0.14, 0.03);
    hand(g, 0, -0.085, 0.08, { r: 0.022, trigger: true, turn: [0.3, 0, 0] });
    hand(g, 0, -0.055, -0.33, { r: 0.019, left: true, arm: [-0.45, -0.6, 0.9] });
    let to = 0, at = 0;
    return {
      group: g, muzzle: V(0, 0.03, -0.53), action: drum,
      fired() { to += TAU / 6; },
      update(dt, t, since) { if (since > 0.08) at += (to - at) * (1 - Math.exp(-dt * 16)); drum.rotation.z = at; },
    };
  }

  function laser() {
    const g = new THREE.Group(), shell = paint(0xd9dde2), dark = polymer, beam = lit(0x36ff9a, 1.6), coils = new THREE.Group();
    box(g, shell, 0, 0.012, 0.04, 0.074, 0.1, 0.36);
    box(g, dark, 0, -0.03, 0.02, 0.078, 0.03, 0.34);
    box(g, shell, 0, 0.022, -0.26, 0.058, 0.066, 0.26);
    for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) box(g, gunmetal, s * 0.031, 0.022, -0.36 + i * 0.024, 0.012, 0.056, 0.008); box(g, beam, s * 0.0378, 0.03, 0.05, 0.002, 0.007, 0.24); }
    tube(g, blued, 0, 0.022, -0.43, 0.036, 0.09);
    for (let i = 0; i < 4; i++) tube(coils, brass, 0, 0.022, -0.4 - i * 0.02, 0.0385, 0.008);
    g.add(coils);
    tube(g, gunmetal, 0, 0.022, -0.48, 0.04, 0.022, 0.034);
    const lens = tube(g, beam.clone(), 0, 0.022, -0.488, 0.025, 0.01);
    box(g, dark, 0, 0.088, 0.02, 0.028, 0.05, 0.1);
    tube(g, blued, 0, 0.128, -0.0, 0.024, 0.2);
    tube(g, new THREE.MeshPhysicalMaterial({ color: 0x18304a, roughness: 0.03, metalness: 0.7 }), 0, 0.128, 0.101, 0.02, 0.002);
    box(g, dark, 0, -0.1, 0.13, 0.042, 0.12, 0.052, 0.28);
    box(g, dark, 0, -0.075, -0.24, 0.044, 0.05, 0.13);
    box(g, olive, 0, -0.098, -0.02, 0.058, 0.11, 0.1); // battery
    for (let i = 0; i < 4; i++) box(g, beam, 0.03, -0.07 - i * 0.018, -0.02, 0.002, 0.009, 0.05);
    box(g, shell, 0, -0.012, 0.29, 0.05, 0.1, 0.16, 0.08);
    box(g, dark, 0, -0.02, 0.375, 0.054, 0.13, 0.018, 0.08);
    hand(g, 0, -0.095, 0.13, { r: 0.022, trigger: true, turn: [0.28, 0, 0] });
    hand(g, 0, -0.07, -0.24, under(0.028));
    return {
      group: g, muzzle: V(0, 0.022, -0.5), action: coils,
      update(dt, t, since, power) {
        lens.material.color.set(0x36ff9a).multiplyScalar(0.8 + power * 9);
        beam.color.set(0x36ff9a).multiplyScalar(0.8 + power * (2.5 + Math.sin(t * 40)));
        if (power > 0.5) { g.position.x += (Math.random() - 0.5) * 0.0016; g.position.y += (Math.random() - 0.5) * 0.0016; }
      },
    };
  }

  function charge() {
    const g = new THREE.Group(), block = chargeModel();
    block.position.set(0, 0.06, -0.03);
    block.rotation.set(0.5, 0.25, 0);
    g.add(block);
    hand(g, 0.03, 0.0, 0.02, { r: 0.04, turn: [0.6, 0, 0.2] });
    return { group: g, muzzle: V(0, 0.08, -0.12), action: block };
  }
  /** Three blocks of plastic explosive, tape, detonator and a clock that shows `n` seconds. */
  let block;
  function chargeModel() {
    block ??= buildCharge();
    const g = block.clone(), [face, led] = ['face', 'led'].map((n) => g.getObjectByName(n));
    led.material = led.material.clone(); // blinks on its own; all the rest is shared
    g.userData = { face, led };
    return g;
  }
  function buildCharge() {
    const g = new THREE.Group(), putty = new THREE.MeshStandardMaterial({ color: 0xb9ad86, roughness: 0.75 }), tape = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.35 });
    for (let i = -1; i <= 1; i++) box(g, putty, i * 0.056, 0, 0, 0.054, 0.045, 0.2);
    for (const z of [-0.055, 0.055]) box(g, tape, 0, 0, z, 0.172, 0.049, 0.024);
    box(g, polymer, 0, 0.035, 0, 0.1, 0.03, 0.075);
    const face = add(g, clock(4), new THREE.PlaneGeometry(0.07, 0.035), 0, 0.0506, 0.012, -Math.PI / 2);
    const led = add(g, new THREE.MeshBasicMaterial({ color: 0x300000 }), new THREE.SphereGeometry(0.006, 10, 8), 0.034, 0.051, -0.024);
    for (const [x, c] of [[-0.03, 0xb02018], [-0.015, 0x1f4fb0], [0, 0xd8b020]]) {
      const path = new THREE.CatmullRomCurve3([V(x, 0.045, -0.03), V(x * 1.4, 0.075, -0.06), V(x * 2.4, 0.05, -0.09), V(x * 2.6, 0.018, -0.092)]);
      add(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }), new THREE.TubeGeometry(path, 12, 0.0028, 6), 0, 0, 0);
    }
    face.name = 'face'; led.name = 'led';
    return g;
  }
  const clocks = {};
  function clock(n) {
    if (clocks[n]) return clocks[n];
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 64 }), x = c.getContext('2d');
    x.fillStyle = '#120202'; x.fillRect(0, 0, 128, 64);
    x.font = '700 46px "Courier New", monospace'; x.textAlign = 'center'; x.fillStyle = '#ff3a24'; x.shadowColor = '#ff2010'; x.shadowBlur = 10;
    x.fillText(`00:0${n}`.slice(-4), 64, 48);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return (clocks[n] = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.8, 1.8, 1.8) }));
  }

  function chainsaw() {
    const g = new THREE.Group(), orange = paint(0xd8480e), bar = new THREE.Group();
    box(g, orange, 0, 0, 0.1, 0.13, 0.13, 0.26);
    box(g, orange, 0, 0.055, 0.02, 0.11, 0.06, 0.14, 0.2);
    box(g, polymer, 0, -0.06, 0.1, 0.136, 0.03, 0.27);
    box(g, steel, 0.073, -0.01, 0.0, 0.018, 0.1, 0.17); // clutch cover
    for (const z of [-0.04, 0.03]) tube(g, blued, 0, 0, 0, 0.001, 0.001).position.set(0.083, 0, z);
    for (let i = 0; i < 6; i++) box(g, polymer, -0.067, 0.012, 0.04 + i * 0.025, 0.006, 0.06, 0.01); // cooling slots
    const pull = tube(g, polymer, -0.07, 0.01, 0.1, 0.045, 0.012); pull.rotation.set(0, 0, Math.PI / 2);
    // front handle: a bent tube over the body
    const loopPath = new THREE.CatmullRomCurve3([V(-0.085, -0.05, 0.02), V(-0.1, 0.06, 0.02), V(-0.07, 0.125, 0.02), V(0.03, 0.135, 0.02), V(0.085, 0.09, 0.02), V(0.085, -0.04, 0.02)]);
    add(g, polymer, new THREE.TubeGeometry(loopPath, 30, 0.012, 10), 0, 0, 0);
    box(g, polymer, 0, 0.13, -0.05, 0.12, 0.07, 0.012, -0.35); // hand guard
    // rear handle
    for (const y of [0.04, -0.055]) box(g, polymer, 0, y, 0.28, 0.034, 0.032, 0.14);
    box(g, polymer, 0, -0.008, 0.345, 0.034, 0.12, 0.034);
    // bar and chain
    const shape = new THREE.Shape(), L = 0.6, R = 0.045;
    shape.moveTo(0, -R); shape.lineTo(L, -R * 0.9); shape.absarc(L, 0, R * 0.9, -Math.PI / 2, Math.PI / 2, false); shape.lineTo(0, R); shape.closePath();
    const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }).translate(0, 0, -0.003).rotateY(Math.PI / 2), steel);
    bar.add(plate);
    const links = 58, teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.011, 0.011, 0.016), blued, links), cutters = new THREE.InstancedMesh(new THREE.ConeGeometry(0.006, 0.017, 4), steel, links / 2);
    bar.add(teeth, cutters);
    bar.position.set(0.045, 0, -0.03);
    g.add(bar);
    const around = 2 * L + Math.PI * R * 2, m = new THREE.Matrix4(), q = new THREE.Quaternion(), X = V(1, 0, 0), one = V(1, 1, 1), p = V(0, 0, 0);
    const place = (s, out) => { // along the top forwards, round the nose, back below
      s = ((s % around) + around) % around;
      let a = 0;
      if (s < L) p.set(0, R + out, -s);
      else if (s < L + Math.PI * R) { a = (s - L) / R; p.set(0, Math.cos(a) * (R + out), -L - Math.sin(a) * (R + out)); }
      else if (s < 2 * L + Math.PI * R) { a = Math.PI; p.set(0, -R - out, -L + (s - L - Math.PI * R)); }
      else { a = Math.PI + (s - 2 * L - Math.PI * R) / R; p.set(0, Math.cos(a) * (R + out), -Math.sin(a) * (R + out)); }
      return m.compose(p, q.setFromAxisAngle(X, -a), one);
    };
    let run = 0;
    const lay = () => { for (let i = 0; i < links; i++) { teeth.setMatrixAt(i, place(run + (i / links) * around, 0.002)); if (i % 2 === 0) cutters.setMatrixAt(i / 2, place(run + ((i + 0.4) / links) * around, 0.011)); } teeth.instanceMatrix.needsUpdate = cutters.instanceMatrix.needsUpdate = true; };
    lay();
    teeth.frustumCulled = cutters.frustumCulled = false;
    hand(g, 0, 0.04, 0.29, { r: 0.018, turn: [1.45, 0, 0], trigger: true, arm: [0.25, -0.25, 1] });
    hand(g, -0.02, 0.133, 0.02, { r: 0.014, left: true, turn: new THREE.Matrix4().makeBasis(V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)).premultiply(new THREE.Matrix4().makeRotationY(-0.6)), arm: [-0.55, -0.95, 0.5] });
    return {
      group: g, muzzle: V(0.045, 0, -0.63), action: bar, exhaust: V(0.09, 0.05, 0.08),
      update(dt, t, since, power) {
        const shake = 0.0012 + power * 0.0022;
        g.position.x += (Math.random() - 0.5) * shake; g.position.y += (Math.random() - 0.5) * shake;
        g.rotation.x += 0.42 - power * 0.12; g.rotation.y += 0.42; g.position.z -= power * 0.1; // carried nose up, lowered into the cut
        if (power > 0.02) { run += power * dt * 11; lay(); }
      },
    };
  }

  return { models: { book, minigun, launcher, laser, charge, chainsaw }, chargeModel, clock };
}
