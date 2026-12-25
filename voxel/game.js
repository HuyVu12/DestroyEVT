import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { unsupported, key, TARGETS } from './voxels.js';

const rand = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4f9fe8);
scene.fog = new THREE.Fog(0x4f9fe8, 35, 90);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.enablePan = false;
controls.enableDamping = true;
controls.maxPolarAngle = 1.5;
controls.minDistance = 3;
controls.maxDistance = 45;

scene.add(new THREE.HemisphereLight(0xdcefff, 0x6b5a45, 1.5));
const sun = new THREE.DirectionalLight(0xfff2da, 2.4);
sun.position.set(9, 18, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
sun.shadow.bias = -0.0005;
scene.add(sun);
const flash = new THREE.PointLight(0xffa640, 0, 30);
scene.add(flash);

const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 64), new THREE.MeshStandardMaterial({ color: 0x78a55a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// threshold above 1: only HDR things (sparks, tracers, laser, bomb blink) glow, never the scenery
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.4, 1.4));
composer.addPass(new OutputPass());

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  // keep the whole model visible on tall phone screens
  camera.zoom = Math.min(1, camera.aspect * 0.9);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- sound (synthesized, no asset files) ----------
let audio, master, noise, muted = false, voices = 0;
function initAudio() {
  if (audio) return audio.resume();
  audio = new AudioContext();
  master = audio.createDynamicsCompressor();
  master.connect(audio.destination);
  noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}
function envelope(vol, dur) {
  const g = audio.createGain();
  g.gain.setValueAtTime(vol, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  g.connect(master);
  return g;
}
// cap simultaneous sounds so chain explosions don't distort or stall weak phones
function play(source, ...args) {
  voices++;
  source.onended = () => voices--;
  source.start(...args);
}
function crunch(vol, dur, from, to = from, type = 'lowpass') {
  if (!audio || muted || voices >= 24) return;
  const src = audio.createBufferSource(), f = audio.createBiquadFilter();
  src.buffer = noise;
  f.type = type;
  f.frequency.setValueAtTime(from, audio.currentTime);
  f.frequency.exponentialRampToValueAtTime(to, audio.currentTime + dur);
  src.connect(f).connect(envelope(vol, dur));
  play(src, 0, Math.random(), dur);
}
function tone(vol, dur, from, to, type = 'sine') {
  if (!audio || muted || voices >= 24) return;
  const o = audio.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, audio.currentTime);
  o.frequency.exponentialRampToValueAtTime(to, audio.currentTime + dur);
  o.connect(envelope(vol, dur));
  play(o);
  o.stop(audio.currentTime + dur);
}

// ---------- voxels ----------
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const dummy = new THREE.Object3D();
let mesh, voxels, size, heights, dirty = false, broken = 0, targetName;

function place(v, n) {
  dummy.position.copy(v.p);
  dummy.rotation.copy(v.r);
  dummy.scale.setScalar(size * 0.97);
  dummy.updateMatrix();
  mesh.setMatrixAt(n, dummy.matrix);
}

function load(name) {
  targetName = name;
  if (mesh) { scene.remove(mesh); mesh.dispose(); mesh.material.dispose(); }
  const model = TARGETS[name]();
  size = model.size;
  voxels = [...model.cells.values()].map((c) => ({
    ...c, on: true, moving: false, hit: false,
    p: new THREE.Vector3(c.i * size, (c.j + 0.5) * size, c.k * size),
    r: new THREE.Euler(), vel: new THREE.Vector3(), spin: new THREE.Vector3(),
  }));
  mesh = new THREE.InstancedMesh(boxGeo, new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.1 }), voxels.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const color = new THREE.Color();
  voxels.forEach((v, n) => {
    place(v, n);
    mesh.setColorAt(n, color.setHex(v.c).multiplyScalar(rand(0.9, 1.08)));
  });
  // fixed large sphere: raycasts stay correct after debris flies around
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
  scene.add(mesh);
  heights = new Map();
  broken = 0;
  dirty = false;
  bombs.splice(0).forEach((b) => scene.remove(b.mesh));
  shots.splice(0).forEach((s) => scene.remove(s.mesh));

  const top = Math.max(...voxels.map((v) => v.p.y));
  const span = Math.max(top, ...voxels.map((v) => Math.abs(v.p.x) * 1.4));
  controls.target.set(0, top * 0.45, 0);
  camera.position.set(0.55, 0.4, 1).normalize().multiplyScalar(span * 2.3 + 2).add(controls.target);
  for (const b of document.querySelectorAll('[data-target]')) b.setAttribute('aria-pressed', b.dataset.target === name);
  score();
}

function score() {
  const pct = Math.round((broken / voxels.length) * 100);
  document.getElementById('score').textContent = pct >= 100 ? 'Phá sạch 100%! 🎉' : `Đã phá ${pct}%`;
  document.getElementById('fill').style.width = pct + '%';
}

function detach(v) {
  if (v.on) { v.on = false; broken++; dirty = true; }
  v.moving = true;
}

/** Break everything within `radius` of `at` and throw it with `power`. */
function blast(at, radius, power, dir) {
  const d = new THREE.Vector3();
  let count = 0;
  const floor = new Set();
  for (const v of voxels) {
    const near = v.p.distanceTo(at);
    // loose debris above a blasted pile has to fall again
    const above = !v.on && Math.hypot(v.p.x - at.x, v.p.z - at.z) < radius;
    if (near > radius && !above) continue;
    detach(v);
    count++;
    floor.add(key(Math.round(v.p.x / size), 0, Math.round(v.p.z / size)));
    if (near > radius) continue;
    const k = power * (1 - (near / radius) * 0.7) * rand(0.6, 1.3);
    d.subVectors(v.p, at).normalize();
    if (dir) d.addScaledVector(dir, 0.8);
    v.vel.addScaledVector(d, k);
    v.vel.y += k * 0.45;
    v.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
    if (Math.random() < 40 / voxels.length * (radius / size)) puff(v.p, v.c, 1, 2, 0.6, size * 1.5);
  }
  for (const f of floor) heights.delete(f);
  return count;
}

function updateVoxels(dt) {
  if (dirty) {
    dirty = false;
    for (const v of unsupported(voxels)) {
      detach(v);
      v.vel.set(rand(-0.4, 0.4), 0, rand(-0.4, 0.4));
      v.spin.set(rand(-2, 2), rand(-2, 2), rand(-2, 2));
    }
    score();
  }
  // shortcut: debris collides only with the ground and a height map of settled pieces, not with
  // each other or the standing structure; use a physics engine (Rapier) if that ever matters.
  let changed = false;
  for (let n = 0; n < voxels.length; n++) {
    const v = voxels[n];
    if (!v.moving) continue;
    changed = true;
    v.vel.y -= 14 * dt;
    v.p.addScaledVector(v.vel, dt);
    v.r.x += v.spin.x * dt; v.r.y += v.spin.y * dt; v.r.z += v.spin.z * dt;
    const cell = key(Math.round(v.p.x / size), 0, Math.round(v.p.z / size));
    const rest = (heights.get(cell) || 0) + size / 2;
    if (v.p.y < rest && v.vel.y < 0) {
      v.p.y = rest;
      v.vel.y *= -0.3;
      v.vel.x *= 0.65; v.vel.z *= 0.65;
      v.spin.multiplyScalar(0.5);
      if (v.vel.lengthSq() < 0.6) {
        v.moving = false;
        v.vel.set(0, 0, 0);
        v.r.set(0, v.r.y, 0);
        heights.set(cell, Math.min(rest + size * 0.5, size * 6));
      }
    }
    place(v, n);
  }
  if (changed) mesh.instanceMatrix.needsUpdate = true;
}

// ---------- particles ----------
const sparkMat = new Map();
const parts = [];
function puff(at, color, n, speed, life, s, gravity = 9, glow = 1) {
  let mat = sparkMat.get(color);
  if (!mat) {
    sparkMat.set(color, (mat = new THREE.MeshBasicMaterial({ color })));
    mat.color.multiplyScalar(glow);
  }
  for (let i = 0; i < n && parts.length < 500; i++) {
    const m = new THREE.Mesh(boxGeo, mat);
    m.position.copy(at);
    const vel = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).multiplyScalar(speed);
    scene.add(m);
    parts.push({ m, vel, life, max: life, s: s * rand(0.6, 1.4), gravity });
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); continue; }
    p.vel.y -= p.gravity * dt;
    p.m.position.addScaledVector(p.vel, dt);
    p.m.scale.setScalar(p.s * (p.life / p.max));
  }
}

let shake = 0;
function explode(at, radius) {
  blast(at, radius, 9);
  puff(at, 0xffe066, 30, 9, 0.5, 0.22, 9, 4);
  puff(at, 0xff6a1a, 40, 6, 0.8, 0.35, 4, 4);
  puff(at, 0x4a4a52, 30, 3, 1.6, 0.6, -1.5);
  flash.position.copy(at);
  flash.intensity = calm ? 30 : 160;
  shake = 0.45;
  crunch(1, 1.3, 2400, 60);
  tone(0.9, 0.7, 120, 28);
}

// ---------- weapons ----------
const bombs = [], shots = [];
const shellGeo = new THREE.ConeGeometry(0.13, 0.55, 12).rotateX(Math.PI / 2);
const shellMat = new THREE.MeshStandardMaterial({ color: 0x4f7a3a });
const bombGeo = new THREE.SphereGeometry(0.22, 20, 16);
const bombMat = new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.3, emissiveIntensity: 4 });
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2bd0).multiplyScalar(2.5) }));
beam.visible = false;
scene.add(beam);

const hammer = new THREE.Group();
const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.4, 12), new THREE.MeshStandardMaterial({ color: 0x8a5a2c }));
handle.position.y = 0.7;
const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.38, 0.38), new THREE.MeshStandardMaterial({ color: 0x8b93a3, metalness: 0.6, roughness: 0.35 }));
head.position.y = 1.4;
hammer.add(handle, head);
hammer.visible = false;
scene.add(hammer);
let swing = 0;

const muzzle = () => camera.localToWorld(new THREE.Vector3(0.9, -0.85, -3));

const WEAPONS = {
  hammer: {
    every: 0.3,
    fire({ point, dir }) {
      blast(point, Math.max(0.32, size * 2.6), 4.5, dir);
      puff(point, 0xfff1c0, 14, 4, 0.35, 0.09, 9, 3);
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      hammer.position.copy(point).addScaledVector(right, 1.1).addScaledVector(dir, -0.3);
      hammer.position.y -= 0.75;
      hammer.quaternion.copy(camera.quaternion);
      swing = 0.18;
      hammer.visible = true;
      shake = 0.12;
      crunch(0.8, 0.18, 3000, 300);
      tone(0.7, 0.16, 190, 55, 'triangle');
    },
  },
  gun: {
    every: 0.075,
    fire({ point, dir }) {
      blast(point, Math.max(0.14, size * 1.3), 3, dir);
      puff(point, 0xffd23f, 5, 3, 0.25, 0.06, 9, 4);
      const from = muzzle();
      puff(from, 0xffb020, 2, 0.6, 0.06, 0.12, 0, 4);
      tracer(from, point);
      shake = Math.max(shake, 0.04);
      crunch(0.4, 0.07, 1800, 500, 'bandpass');
      tone(0.25, 0.06, 240, 80, 'square');
    },
  },
  bazooka: {
    every: 0.7,
    fire({ point }) {
      const m = new THREE.Mesh(shellGeo, shellMat);
      m.position.copy(muzzle());
      m.lookAt(point);
      scene.add(m);
      shots.push({ mesh: m, to: point.clone() });
      crunch(0.6, 0.5, 400, 2500, 'bandpass');
    },
  },
  bomb: {
    every: 0.4,
    fire({ point, dir }) {
      const m = new THREE.Mesh(bombGeo, bombMat);
      m.position.copy(point).addScaledVector(dir, -0.2);
      scene.add(m);
      bombs.push({ mesh: m, fuse: 1.4 });
      tone(0.3, 0.1, 900, 600, 'square');
    },
  },
  laser: {
    every: 0.04,
    fire({ point, dir }) {
      blast(point, Math.max(0.2, size * 1.6), 1.6, dir);
      puff(point, 0xff7ae6, 3, 2.5, 0.3, 0.08, 9, 4);
      tone(0.12, 0.09, 1300, 700, 'sawtooth');
    },
  },
};

function tracer(from, to) {
  const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff3a0).multiplyScalar(3) }));
  m.position.lerpVectors(from, to, 0.5);
  m.scale.set(0.015, 0.015, from.distanceTo(to));
  m.lookAt(to);
  scene.add(m);
  setTimeout(() => { scene.remove(m); m.material.dispose(); }, 45);
}

// ---------- input ----------
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const pointers = new Set();
let weapon = 'hammer', firing = false, cooldown = 0;

function aim() {
  ray.setFromCamera(pointer, camera);
  const hit = ray.intersectObjects([mesh, ground])[0];
  return hit && { point: hit.point, dir: ray.ray.direction.clone() };
}
function setPointer(e) {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
}
function shoot() {
  const target = aim();
  if (!target) return;
  WEAPONS[weapon].fire(target);
  cooldown = WEAPONS[weapon].every;
}
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  pointers.add(e.pointerId);
  if (pointers.size > 1) firing = false; // two fingers = camera gesture
  else if (e.button === 0) {
    setPointer(e);
    firing = true;
    // touch waits one frame so a second finger can turn the tap into a camera gesture
    if (e.pointerType !== 'touch') { if (cooldown <= 0) shoot(); }
    else cooldown = Math.max(cooldown, 0.06);
  }
});
canvas.addEventListener('pointermove', setPointer);
const release = (e) => {
  // a quick tap ends before the touch delay elapses
  if (e.type === 'pointerup' && firing && e.pointerType === 'touch' && cooldown > 0 && cooldown <= 0.06) shoot();
  pointers.delete(e.pointerId);
  firing = false;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
addEventListener('blur', () => { firing = false; pointers.clear(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function pick(name) {
  weapon = name;
  for (const b of document.querySelectorAll('[data-weapon]')) b.setAttribute('aria-pressed', b.dataset.weapon === name);
}
const muteButton = document.getElementById('mute');
function toggleMute() {
  muted = !muted;
  muteButton.textContent = muted ? '🔇' : '🔊';
}
muteButton.onclick = toggleMute;
document.getElementById('reset').onclick = () => load(targetName);
for (const b of document.querySelectorAll('[data-target]')) b.onclick = () => load(b.dataset.target);
for (const b of document.querySelectorAll('[data-weapon]')) b.onclick = () => pick(b.dataset.weapon);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const n = Object.keys(WEAPONS)[e.key - 1];
  if (n) pick(n);
  else if (e.key.toLowerCase() === 'r') load(targetName);
  else if (e.key.toLowerCase() === 'm') toggleMute();
});

// ---------- loop ----------
load('computer');
pick('hammer');
const clock = new THREE.Clock();
const jitter = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 30);
  controls.update();

  cooldown -= dt;
  beam.visible = false;
  if (firing && cooldown <= 0) shoot();
  if (firing && weapon === 'laser') {
    const t = aim();
    if (t) {
      const from = muzzle();
      beam.position.lerpVectors(from, t.point, 0.5);
      const w = 0.012 + rand(0, 0.008);
      beam.scale.set(w, w, from.distanceTo(t.point));
      beam.lookAt(t.point);
      beam.visible = true;
    }
  }

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    const left = s.mesh.position.distanceTo(s.to), step = 22 * dt;
    puff(s.mesh.position, 0xc9c9cf, 2, 0.5, 0.4, 0.14, -1);
    if (left <= step) {
      scene.remove(s.mesh);
      shots.splice(i, 1);
      explode(s.to, Math.max(1.7, size * 8));
    } else s.mesh.position.lerp(s.to, step / left);
  }
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i];
    b.fuse -= dt;
    bombMat.emissive.setHex(Math.sin(b.fuse * 25) > 0 ? 0xff2a1a : 0);
    if (b.fuse <= 0) {
      scene.remove(b.mesh);
      bombs.splice(i, 1);
      explode(b.mesh.position, Math.max(2.5, size * 11));
    }
  }

  if (swing > 0) {
    swing -= dt;
    hammer.rotateZ(dt * 7);
    if (swing <= 0) hammer.visible = false;
  }
  flash.intensity *= Math.exp(-dt * 9);
  updateVoxels(dt);
  updateParts(dt);

  shake *= Math.exp(-dt * 8);
  jitter.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(calm ? 0 : shake * 0.5);
  camera.position.add(jitter);
  composer.render();
  camera.position.sub(jitter);
});
