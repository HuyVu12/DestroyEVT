// Mechanics in SI units, used with the formulas in physics.js:
// rho kg/m3 (hollow things are lighter than the solid material) | tough J/m2, energy to run a crack through the section
// hard MPa, resistance to a bullet | burst kPa, blast pressure that breaks it | bond N s/m2, impulse per face area that tears it off
// bounce: restitution. pieces: most shards. sheet: metal thickness in m, dents instead of cracking. tile: size of one texture repeat.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
function tex(name, color = false, type = 'jpg') {
  const t = loader.load(`assets/${name}.${type}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** A photographed surface: colour, relief, roughness. */
export const surface = (name, type, extra) =>
  new THREE.MeshStandardMaterial({ map: tex(name + '_col', true, type), normalMap: tex(name + '_nor', false, type), roughnessMap: tex(name + '_rough', false, type), ...extra });
export const std = (color, roughness = 0.5, metalness = 0, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const paint = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });

function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 432;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 768, 432);
  sky.addColorStop(0, '#1456b8'); sky.addColorStop(1, '#5fc1ff');
  g.fillStyle = sky; g.fillRect(0, 0, 768, 432);
  g.fillStyle = '#f7f8fa'; g.fillRect(90, 56, 470, 280);
  g.fillStyle = '#dfe3ea'; g.fillRect(90, 56, 470, 36);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(112 + i * 26, 74, 8, 0, 7); g.fill(); });
  g.fillStyle = '#20242c'; g.font = '600 26px system-ui'; g.fillText('Deadline: hôm nay!!!', 118, 136);
  g.font = '18px system-ui';
  ['Sếp: em sửa lại giúp anh', 'Sếp: gấp nhé', 'Sếp: xong chưa em?', 'Sếp: họp lúc 6 giờ chiều', '37 email chưa đọc'].forEach((t, i) => g.fillText(t, 118, 180 + i * 30));
  g.fillStyle = '#11151d'; g.fillRect(0, 392, 768, 40);
  for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${i * 45} 70% 60%)`; g.fillRect(250 + i * 36, 400, 24, 24); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const screenMap = screenTexture();
export const def = (material, o) => ({ material, rho: 900, tough: 4000, hard: 40, burst: 150, bond: 200, pieces: 4, sound: 'hit', dust: 0x9a948c, ...o });
const metal = { sound: 'metal' };

export const MATERIALS = {
  plaster: def(std(0xd8d4cc, 1), { sound: 'brick', dust: 0xd6d1c8 }),
  cloth: def(std(0xffffff, 0.95), { rho: 90, tough: 20000, hard: 6, burst: 500, bond: 300, dust: 0xb9b4a8 }), // upholstery and bedding, coloured by tint
  lamp: def(std(0xfff1cf, 0.4, 0, { emissive: 0xffdf9a, emissiveIntensity: 1.4 }), { cut: 'radial', rho: 600, tough: 60, hard: 40, burst: 20, bond: 30, pieces: 6, sound: 'glass' }),
  brick: def(surface('brick', 'jpg'), { tile: 0.9, rho: 1900, tough: 8000, hard: 90, burst: 700, bond: 900, pieces: 5, sound: 'brick', dust: 0xb0735a, jitter: 0.18 }),
  concrete: def(surface('ground', 'jpg'), { tile: 1.6, rho: 2400, tough: 14000, hard: 150, burst: 2500, bond: 4000, sound: 'brick', dust: 0xb5b1a8 }),
  roof: def(surface('roof', 'jpg', { color: 0xd8a090 }), { tile: 1.2, rho: 1900, tough: 1500, hard: 60, burst: 90, bond: 150, pieces: 5, sound: 'brick', dust: 0xa5634c, jitter: 0.12 }),
  wood: def(surface('wood', 'jpg'), { tile: 1.4, cut: 'splinter', rho: 600, tough: 25000, hard: 30, burst: 450, bond: 700, pieces: 5, sound: 'wood', dust: 0xa9825a, jitter: 0.1 }),
  steel: def(surface('metal', 'jpg', { color: 0xc8ccd4, metalness: 0.85 }), { tile: 1.2, rho: 3000, tough: 9e5, hard: 1200, burst: 6000, bond: 2800, sheet: 0.004, ...metal }),
  steelDark: def(surface('metal', 'jpg', { color: 0x565a62, metalness: 0.8 }), { tile: 1.2, rho: 3500, tough: 9e5, hard: 1400, burst: 7000, bond: 3200, sheet: 0.005, ...metal }),
  alu: def(std(0xc3c8cf, 0.32, 0.9), { rho: 1500, tough: 3e5, hard: 450, burst: 2500, bond: 1000, sheet: 0.002, ...metal }),
  chrome: def(std(0xf2f4f8, 0.08, 1), { rho: 2500, tough: 5e5, hard: 700, burst: 4000, bond: 700, sheet: 0.002, ...metal }),
  brass: def(std(0xd8a94a, 0.25, 1), { rho: 4000, tough: 5e5, hard: 600, burst: 5000, bond: 500, sheet: 0.004, ...metal }),
  tank: def(paint(0xd06a2a), { rho: 260, tough: 3e5, hard: 450, burst: 1500, bond: 1800, sheet: 0.004, pieces: 6, ...metal }),
  paintRed: def(paint(0xa80f16), { rho: 500, tough: 5e5, hard: 700, burst: 1600, bond: 1300, sheet: 0.0009, ...metal }),
  paintBlack: def(paint(0x15171c), { rho: 500, tough: 5e5, hard: 700, burst: 1600, bond: 1300, sheet: 0.0009, ...metal }),
  paintYellow: def(paint(0xe0a415), { rho: 2500, tough: 8e5, hard: 1000, burst: 5000, bond: 2600, sheet: 0.004, ...metal }),
  white: def(std(0xd9dce0, 0.5, 0.1), { rho: 350, tough: 3e5, hard: 450, burst: 1500, bond: 1500, sheet: 0.004, ...metal }),
  blackPlastic: def(std(0x17191e, 0.42), { rho: 600, tough: 4000, hard: 45, burst: 120, bond: 220 }),
  keycap: def(std(0x2b2f38, 0.55), { rho: 900, tough: 9000, burst: 400, bond: 120, jitter: 0.08 }),
  pcb: def(std(0x14563a, 0.4, 0.3), { rho: 1500, tough: 5000, hard: 120 }),
  glass: def(
    std(0xbfe0f0, 0.04, 0.4, { transparent: true, opacity: 0.34, depthWrite: false, envMapIntensity: 1.6 }),
    { cut: 'radial', rho: 2500, tough: 40, hard: 60, burst: 8, bond: 60, pieces: 12, sound: 'glass', dust: 0xeef0ee,
      shardMaterial: std(0xcdeeff, 0.02, 0.5, { transparent: true, opacity: 0.55, envMapIntensity: 2, side: THREE.DoubleSide }) },
  ),
  ice: def(
    std(0x74bfe6, 0.09, 0, { transparent: true, opacity: 0.8, envMapIntensity: 1.25, emissive: 0x0f4f7c, emissiveIntensity: 0.6, flatShading: true }),
    { cut: 'radial', rho: 900, tough: 150, hard: 20, burst: 30, bond: 4000, pieces: 9, sound: 'glass', dust: 0xe4f6ff, jitter: 0.06 },
  ),
  screen: def(std(0x222222, 0.1, 0.2, { emissive: 0xffffff, emissiveMap: screenMap, emissiveIntensity: 0.9 }), {
    cut: 'radial', rho: 1500, tough: 400, hard: 60, burst: 25, bond: 150, pieces: 6, sound: 'glass', dust: 0xc8cac8,
    shardMaterial: std(0x0c1018, 0.08, 0.6, { side: THREE.DoubleSide }), jitter: 0.001,
  }),
  ceramic: def(std(0xe7e2d8, 0.12, 0.05), { rho: 2300, tough: 350, hard: 80, burst: 40, bond: 5, pieces: 14, sound: 'glass', dust: 0xe7e2d8 }),
  clay: def(std(0xa8593a, 0.95), { rho: 1700, tough: 600, hard: 60, burst: 60, bond: 5, pieces: 12, sound: 'brick', dust: 0xa8593a }),
  rubber: def(std(0x121214, 0.92), { bounce: 0.55, rho: 700, tough: 60000, hard: 25, burst: 900, bond: 900 }),
  leather: def(std(0x3a2a22, 0.55), { rho: 200, tough: 30000, hard: 12, burst: 700, bond: 500 }),
  fabric: def(std(0x3f5872, 0.95), { rho: 90, tough: 20000, hard: 6, burst: 500, bond: 300, dust: 0x7c8da0 }),
  foam: def(std(0xd2b87c, 1), { rho: 90, tough: 20000, hard: 6, burst: 300, bond: 300, pieces: 9, sound: 'wood', dust: 0xcfc3a2 }),
  paper: def(std(0xd9cfb8, 0.95), { rho: 650, tough: 30000, hard: 25, burst: 900, bond: 5, dust: 0xe5dcc6 }),
  plant: def(std(0x4a6b2c, 0.9), { rho: 60, tough: 1e6, hard: 3, burst: 1e5, bond: 5, dust: 0x5b4630 }),
  electronics: def(std(0x23262b, 0.6, 0.2), { rho: 500, tough: 4000, hard: 45, burst: 110, bond: 5, pieces: 8, sound: 'glass', dust: 0x55585e }),
  led: def(std(0x0a2a14, 0.3, 0, { emissive: 0x2cff7a, emissiveIntensity: 2.2 }), { bond: 100 }),
  headlight: def(std(0xe8eef8, 0.05, 0.7, { emissive: 0x99a4b8, emissiveIntensity: 0.4 }), { rho: 1500, tough: 120, hard: 60, burst: 25, bond: 250, pieces: 7, sound: 'glass' }),
  tailLight: def(std(0x8a0a0a, 0.1, 0.3, { emissive: 0x66000a }), { rho: 1100, tough: 300, burst: 35, bond: 250, pieces: 7, sound: 'glass' }),
  bookRed: def(std(0x7c2430, 0.8), { rho: 650, tough: 30000, burst: 900, bond: 5 }),
  bookBlue: def(std(0x1f3d6b, 0.8), { rho: 650, tough: 30000, burst: 900, bond: 5 }),
  bookGreen: def(std(0x2e5b3a, 0.8), { rho: 650, tough: 30000, burst: 900, bond: 5 }),
};
