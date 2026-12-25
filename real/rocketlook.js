// Materials of the launch site, made when that level is first opened.
import * as THREE from 'three';
import { MATERIALS, surface, std, def } from './materials.js';

export const canvas = (w, h, draw, color = true) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const rand = (a, b) => a + Math.random() * (b - a);

/** Paint of the whole vehicle: once around is the width, 60 m from the engines up is the height. */
function livery(g, W, H) {
  const M = H / 60, y = (m) => H - m * M, wide = W / (Math.PI * 2 * 2.2); // pixels per metre, upwards and around
  g.fillStyle = '#d2d5d7'; g.fillRect(0, 0, W, H);
  // every sheet has its own shade
  for (let k = 0; k < 30; k++) for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '70,80,90' : '255,255,255'},${rand(0, 0.055)})`; g.fillRect((i * W) / 18, y(k * 2 + 2), W / 18 + 1, 2 * M + 1); }
  // frost over the oxygen tanks
  for (const [a, b] of [[12.4, 29], [40.3, 45.4]]) {
    const f = g.createLinearGradient(0, y(b), 0, y(a));
    f.addColorStop(0, 'rgba(250,253,255,0)'); f.addColorStop(0.08, 'rgba(250,253,255,.75)'); f.addColorStop(0.9, 'rgba(250,253,255,.75)'); f.addColorStop(1, 'rgba(250,253,255,0)');
    g.fillStyle = f; g.fillRect(0, y(b), W, (b - a) * M);
    for (let i = 0; i < 260; i++) { const x = rand(0, W), l = rand(1, 7) * M, t = y(rand(a + 1, b)); const s = g.createLinearGradient(0, t, 0, t + l); s.addColorStop(0, 'rgba(120,132,145,.16)'); s.addColorStop(1, 'rgba(120,132,145,0)'); g.fillStyle = s; g.fillRect(x, t, rand(1, 4), l); }
  }
  // heat and soot at the skirt
  const soot = g.createLinearGradient(0, y(7), 0, y(0));
  soot.addColorStop(0, 'rgba(40,36,33,0)'); soot.addColorStop(1, 'rgba(40,36,33,.62)');
  g.fillStyle = soot; g.fillRect(0, y(7), W, 7 * M);
  for (let i = 0; i < 220; i++) { const x = rand(0, W), t = y(rand(1, 11)), s = g.createLinearGradient(0, t, 0, H); s.addColorStop(0, 'rgba(35,30,28,0)'); s.addColorStop(1, `rgba(35,30,28,${rand(0.03, 0.15)})`); g.fillStyle = s; g.fillRect(x, t, rand(2, 12), H - t); }
  // what the inside of a sheet looks like: bare metal, riveted stringers
  g.fillStyle = '#9a9684'; g.fillRect(0, 0, W, y(58.2));
  for (let i = 0; i < 72; i++) for (const [o, w, c] of [[0, 0.34, '#6f6c5e'], [0.05, 0.22, '#b7b39f'], [0.12, 0.07, '#8b8776']]) { g.fillStyle = c; g.fillRect(((i + o) * W) / 72, 0, (w * W) / 72, y(58.2)); }
  // red bands and a roll pattern that cameras can follow
  g.fillStyle = '#b3141b'; g.fillRect(0, y(29.4), W, 0.7 * M); g.fillRect(0, y(34.9), W, 0.7 * M);
  g.fillStyle = '#17191c'; for (let i = 0; i < 4; i += 2) g.fillRect((i * W) / 4, y(11.4), W / 4, 1.3 * M);
  g.fillRect(0, y(46.35), W, 0.3 * M);
  // joints and rivets
  g.fillStyle = 'rgba(60,66,74,.5)'; for (let k = 0; k <= 29; k++) g.fillRect(0, y(k * 2) - 1, W, 2);
  g.fillStyle = 'rgba(60,66,74,.28)'; for (let i = 0; i < 18; i++) g.fillRect((i * W) / 18, y(58), 1.5, H);
  g.fillRect(0.12 * W, 0, 4, y(46)); g.fillRect(0.62 * W, 0, 4, y(46)); // the fairing opens along these lines
  // access doors, vents, warnings
  for (const [m, u] of [[1.2, 0.3], [1.2, 0.8], [13, 0.05], [27.6, 0.42], [36, 0.27], [36, 0.77], [48.4, 0.33], [48.4, 0.93], [52, 0.72]]) {
    const w = 0.7 * wide, h = 0.9 * M;
    g.strokeStyle = 'rgba(50,56,64,.8)'; g.lineWidth = 2; g.strokeRect(u * W, y(m) - h, w, h);
    g.fillStyle = 'rgba(50,56,64,.8)'; for (let i = 0; i < 6; i++) { g.fillRect(u * W + 4 + (i * (w - 11)) / 5, y(m) - h + 4, 2.5, 2.5); g.fillRect(u * W + 4 + (i * (w - 11)) / 5, y(m) - 7, 2.5, 2.5); }
    g.fillStyle = '#b3141b'; g.font = `600 ${0.17 * M}px system-ui,sans-serif`; g.save(); g.translate(u * W + w / 2, y(m) - h / 2); g.scale(-wide / M, 1); g.textAlign = 'center'; g.fillText('KHÔNG BƯỚC', 0, 0, 0.62 * M); g.restore();
  }
  // seen from outside the angle runs the other way, so everything written is mirrored
  const write = (u, m, draw) => { g.save(); g.translate(u * W, y(m)); g.scale(-wide / M, 1); draw(M); g.restore(); };
  const flag = (w) => (M) => {
    const h = (w * 2) / 3;
    g.fillStyle = '#d5121e'; g.fillRect((-w / 2) * M, (-h / 2) * M, w * M, h * M);
    g.fillStyle = '#ffdf2b'; g.beginPath();
    for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.118 : 0.3) * h * M, a = -Math.PI / 2 + (i * Math.PI) / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.fill();
  };
  for (const u of [0.18, 0.68]) {
    write(u, 21, (M) => { g.rotate(-Math.PI / 2); g.fillStyle = '#17191c'; g.font = `800 ${2.1 * M}px "Arial Narrow",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VIỆT NAM', 0, 0, 12 * M); });
    write(u, 38.4, flag(2.6));
    write(u, 43, (M) => { g.fillStyle = '#17191c'; g.font = `700 ${0.75 * M}px Arial,sans-serif`; g.textAlign = 'center'; g.fillText('LẠC HỒNG 1', 0, 0, 3.6 * M); });
    write(u, 50.4, (M) => { flag(2.4)(M); });
  }
}
/** Relief of one sheet: welded edges with a row of fasteners, skin slightly pulled in between. */
const sheet = (g, W, H) => {
  const h = new Float32Array(W * H), d = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ex = Math.min(x, W - x) / W, ey = Math.min(y, H - y) / H;
    let v = Math.exp(-((ey / 0.008) ** 2)) * 2.2 - Math.exp(-((ex / 0.006) ** 2)) * 1.4 + Math.sin((x / W) * Math.PI) * Math.sin((y / H) * Math.PI) * -1.6;
    for (const e of [0.028]) { const u = ((y / H) * 40) % 1, w = ((x / W) * 16) % 1; v += Math.max(0, 1 - Math.hypot((ex - e) * W, (u - 0.5) * (H / 40)) / 3) * 1.6 + Math.max(0, 1 - Math.hypot((ey - e * 0.7) * H, (w - 0.5) * (W / 16)) / 3) * 1.6; }
    h[y * W + x] = v;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (a, b) => h[((b + H) % H) * W + ((a + W) % W)], i = (y * W + x) * 4;
    const nx = (at(x - 1, y) - at(x + 1, y)) * 0.5, ny = (at(x, y + 1) - at(x, y - 1)) * 0.5, l = Math.hypot(nx, ny, 1);
    d.data.set([127.5 + (nx / l) * 127, 127.5 + (ny / l) * 127, 127.5 + (1 / l) * 127, 255], i);
  }
  g.putImageData(d, 0, 0);
};

/** Height drawn in grey, turned into relief. */
export const bump = (w, h, draw, deep = 3) => canvas(w, h, (g) => {
  draw(g, w, h);
  const s = g.getImageData(0, 0, w, h).data, d = g.createImageData(w, h), at = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * deep, ny = (at(x, y + 1) - at(x, y - 1)) * deep, l = Math.hypot(nx, ny, 1);
    d.data.set([127.5 + (nx / l) * 127, 127.5 + (ny / l) * 127, 127.5 + 127 / l, 255], (y * w + x) * 4);
  }
  g.putImageData(d, 0, 0);
}, false);
/** Triangular pockets milled into the inside of a tank wall; `line` draws one rib. */
const grid = (W, H, line) => {
  const s = W / 4, t = s * 0.866, rows = Math.ceil(H / 2 / t);
  for (let y = 0; y <= rows; y++) {
    line(0, y * t, W, y * t);
    for (let x = -1; x <= 5; x++) { const o = (x + (y % 2) / 2) * s; line(o, y * t, o + s / 2, (y + 1) * t); line(o, y * t, o - s / 2, (y + 1) * t); }
  }
};
/** Tank wall: upper half of the picture is the milled inside, lower half the smooth welded outside. */
function barrel(g, W, H) {
  g.fillStyle = '#c3c7ca'; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(0, 0, W, H / 2); g.clip();
  g.fillStyle = '#8e9396'; g.fillRect(0, 0, W, H / 2);
  g.lineCap = 'round';
  for (const [w, c] of [[17, '#6d7275'], [11, '#a9aeb1'], [6, '#d3d6d8']]) { g.lineWidth = w; g.strokeStyle = c; grid(W, H, (a, b, x, y) => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); }); }
  g.restore();
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,96,102' : '240,244,248'},${rand(0.02, 0.07)})`; g.fillRect(rand(0, W), rand(H / 2, H), rand(30, 200), 1); } // rolling marks
  for (const y of [H / 2 + 5, H - 5]) for (const [w, c] of [[34, 'rgba(120,96,60,.16)'], [16, 'rgba(70,72,90,.25)'], [7, 'rgba(225,228,232,.9)']]) { g.fillStyle = c; g.fillRect(0, y - w / 2, W, w); } // welds and their heat tint
  for (const [w, c] of [[20, 'rgba(120,96,60,.16)'], [5, 'rgba(225,228,232,.8)']]) { g.fillStyle = c; g.fillRect(0, H / 2, w / 2, H / 2); g.fillRect(W - w / 2, H / 2, w / 2, H / 2); }
}
function ribs(g, W, H) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(0, 0, W, H / 2); g.clip();
  g.lineCap = 'round';
  for (let w = 16; w >= 6; w -= 2) { const c = Math.round(255 * (1 - (w - 6) / 11)); g.lineWidth = w; g.strokeStyle = `rgb(${c},${c},${c})`; grid(W, H, (a, b, x, y) => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); }); }
  g.restore();
  g.fillStyle = '#777'; g.fillRect(0, H / 2, W, 8); g.fillRect(0, H - 8, W, 8);
}
/** End cap: petals welded together, one weld ring near the pole. */
function gores(g, W, H) {
  g.fillStyle = '#bfc3c6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(80,88,96,${rand(0, 0.12)})`; g.fillRect((i * W) / 12, 0, W / 12, H); for (const [w, c] of [[12, 'rgba(130,104,64,.13)'], [3, 'rgba(228,231,233,.75)']]) { g.fillStyle = c; g.fillRect((i * W) / 12 - w / 2, 0, w, H); } }
  for (const y of [0.1, 0.36, 0.64, 0.9]) { g.fillStyle = 'rgba(130,104,64,.13)'; g.fillRect(0, y * H - 4, W, 8); g.fillStyle = 'rgba(228,231,233,.75)'; g.fillRect(0, y * H - 1, W, 2); }
}

let made;
/** Made once: the level and the city share them. */
export const rocketMaterials = () => (made ??= make());
function make() {
  const metal = { sound: 'metal' }, sturdy = { rho: 2500, tough: 8e5, hard: 1000, burst: 5000, bond: 2600, sheet: 0.004, ...metal };
  const small = innerWidth * devicePixelRatio < 1300;
  const relief = canvas(256, 512, sheet, false);
  relief.repeat.set(18, 30);
  const skin = { ...MATERIALS.white, jitter: 0.012, bond: 3400, burst: 3600, shardMaterial: std(0xc9ccd0, 0.45, 0.45) };
  const weathered = (color, metalness = 0.35) => { const m = surface('metal', 'jpg', { color, metalness }); m.map = null; return m; }; // relief without the rust
  // once along the bell: scorched lip, blue and straw heat tints, clean steel at the throat; fine lines are the cooling tubes
  const heat = canvas(512, 256, (g, W, H) => {
    const f = g.createLinearGradient(0, H, 0, 0), c = [[0, '#5d5550'], [0.06, '#7a6a60'], [0.14, '#8a7a88'], [0.22, '#8c7c70'], [0.36, '#a89a88'], [0.5, '#c0bcb6'], [0.52, '#3a3531'], [1, '#2a2725']];
    for (const [at, col] of c) f.addColorStop(at, col);
    g.fillStyle = f; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 128; i++) { g.fillStyle = 'rgba(20,18,16,.3)'; g.fillRect(i * 4, 0, 1.4, H); }
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(20,18,16,.35)'; g.fillRect(0, H - (i / 18) * H - 2, W, 2); }
  });
  const weave = canvas(64, 64, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 4 < 2 ? '#1c1e21' : '#141517'; g.fillRect(x * 8, y * 8, 8, 8); } });
  weave.repeat.set(3, 3);
  // carbon fibre wound round a pressure bottle
  const wound = canvas(256, 128, (g) => { g.fillStyle = '#1a1b1d'; g.fillRect(0, 0, 256, 128); g.lineWidth = 3; for (let i = -16; i < 32; i++) for (const s of [-1, 1]) { g.strokeStyle = i % 2 ? 'rgba(70,72,76,.55)' : 'rgba(10,10,12,.6)'; g.beginPath(); g.moveTo(i * 16, s > 0 ? 0 : 128); g.lineTo(i * 16 + 96, s > 0 ? 128 : 0); g.stroke(); } });
  // paint outside, bare metal on the strip that covers the inside of the sheets
  const bare = canvas(4, 512, (g) => { g.fillStyle = '#000d00'; g.fillRect(0, 0, 4, 512); g.fillStyle = '#0000d9'; g.fillRect(0, 0, 4, 15); }, false);
  bare.wrapT = THREE.ClampToEdgeWrapping;
  const mesh = canvas(128, 128, (g) => { g.fillStyle = '#23262a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#8b9298'; for (let i = 0; i < 128; i += 16) { g.fillRect(i, 0, 4, 128); g.fillRect(0, i, 128, i % 32 ? 2 : 4); } });
  const cells = canvas(128, 128, (g) => { g.fillStyle = '#0c1740'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#a9b4c8'; g.lineWidth = 2; for (let i = 0; i <= 128; i += 32) { g.strokeRect(i, -2, 32, 140); g.strokeRect(-2, i, 140, 32); } });
  const cone = canvas(8, 128, (g) => { g.fillStyle = '#e2500f'; g.fillRect(0, 0, 8, 128); g.fillStyle = '#eeeeea'; g.fillRect(0, 38, 8, 22); g.fillRect(0, 72, 8, 12); });
  return {
    rocketSkin: { ...skin, material: new THREE.MeshPhysicalMaterial({ map: canvas(small ? 512 : 1024, small ? 2048 : 4096, livery), normalMap: relief, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.42, metalness: 1, metalnessMap: bare, clearcoat: 0.35, clearcoatRoughness: 0.25 }) },
    tankSkin: { ...MATERIALS.tank, material: std(0xffffff, 0.38, 0.9, { map: canvas(512, 1024, barrel), normalMap: bump(512, 1024, ribs) }), jitter: 0.03 },
    dome: { ...MATERIALS.tank, material: std(0xffffff, 0.34, 0.9, { map: canvas(1024, 256, gores) }) },
    alloy: { ...MATERIALS.alu, sheet: 0.003, material: std(0xa8a084, 0.45, 0.8) },
    bottle: { ...MATERIALS.tank, material: std(0xffffff, 0.25, 0.2, { map: wound }) },
    avionics: { ...MATERIALS.electronics, bond: 900, material: std(0x4a4d50, 0.5, 0.6) },
    carbon: { ...skin, material: std(0xffffff, 0.42, 0.15, { map: weave }) },
    nozzle: { ...MATERIALS.steel, material: std(0xffffff, 0.36, 0.85, { map: heat }), shardMaterial: std(0x8a837c, 0.4, 0.9), jitter: 0.02 },
    copper: { ...MATERIALS.steel, material: std(0xb06a42, 0.32, 1), jitter: 0.06 },
    titan: { ...MATERIALS.steelDark, material: std(0x8b857c, 0.42, 0.9) },
    scorched: { ...MATERIALS.steelDark, material: std(0x2b2826, 0.85, 0.4) },
    gantry: def(weathered(0x8f989f), { tile: 1.2, ...sturdy, jitter: 0.05 }),
    safety: def(weathered(0xd9a21a, 0.1), { tile: 1.2, ...sturdy }),
    grating: def(std(0xffffff, 0.6, 0.6, { map: mesh }), { tile: 0.4, ...sturdy }),
    pipeBlue: def(weathered(0x2d5f8f, 0.1), { tile: 1.2, ...sturdy }),
    braid: def(std(0x9a9fa4, 0.45, 0.7), { rho: 1500, tough: 3e5, hard: 300, burst: 900, bond: 700, ...metal }),
    foil: { ...MATERIALS.alu, material: std(0xc9952f, 0.28, 1, { normalMap: MATERIALS.plaster.material.normalMap || null }) },
    solar: { ...MATERIALS.glass, material: std(0xffffff, 0.2, 0.4, { map: cells }), shardMaterial: std(0x0c1740, 0.2, 0.5, { side: THREE.DoubleSide }) },
    lamp: def(std(0xffffff, 0.2, 0, { emissive: 0xfff1d6, emissiveIntensity: 1.6 }), { rho: 1500, tough: 120, hard: 60, burst: 25, bond: 250, pieces: 7, sound: 'glass' }),
    beacon: def(std(0x9a1010, 0.2, 0, { emissive: 0xff1a10, emissiveIntensity: 2.5 }), { rho: 1100, tough: 300, burst: 35, bond: 250, sound: 'glass' }),
    cone: def(std(0xffffff, 0.7, 0, { map: cone }), { rho: 250, tough: 60000, hard: 15, burst: 900, bond: 20 }),
  };
}
