import { viewW, viewH, local, keepLandscape } from './screen.js';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MODELS } from './models.js';
import { gfx, LEVELS, TOUCH } from './gfx.js';
import { World, initPhysics } from './destruction.js';
import { cut } from './terrain.js';
import { makeUi, ITEMS } from './ui.js';
import { makeWheel } from './wheel.js';
import { loadWeapons, grenadeModel, chargeModel, clock as clockFace, maulModel } from './weapons.js';
import { makeRelics, RELICS, MODES } from './relics.js';
import { emblem } from './arsenal.js';
import { makeGuns2, GUNS2 } from './guns2.js';
import { createMagic, SPELLS, Band } from './magic.js';
import { FUSE_ID, fuseChoice, elementChoices, pairChoices, fusionOf } from './fusion.js';
import { initAudio, play, rumble, sweep, loop, mixLoops, toggleMute } from './sound.js';
import { Player } from './player.js';
import { makeChargeFx } from './charge.js';
import { loadRoom, compileAhead } from './room.js';
import { ARMS, energy, speedAfter } from './physics.js';

const rand = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);

// ---------- renderer, sky, ground ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // redrawn only while something moves, see frame()
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb4c4d6, 90, 420);
scene.background = new THREE.Color(0x9db8d8);
const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 1000);
const viewScene = new THREE.Scene();
const viewCamera = new THREE.PerspectiveCamera(50, 1, 0.01, 10);
loadRoom(renderer, scene).catch(() => {}); // start the big download first; load() reports a failure
// The photo of the sky holds the sun itself: 70% of the light, and light from a photo casts no shadow.
// Cap it and give the same energy to the lamp: 4.5 = irradiance facing the sun, measured in the file, as is the direction.
const SUN = new THREE.Vector3(0.553, 0.743, 0.377), SUN_POWER = 4.5, SKY_CAP = THREE.DataUtils.toHalfFloat(16);
const skyReady = new HDRLoader().loadAsync('assets/sky.hdr').then((sky) => {
  const { data } = sky.image;
  for (let i = 0; i < data.length; i++) if (data[i] > SKY_CAP) data[i] = SKY_CAP; // half floats sort like integers
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = scene.environment = viewScene.environment = sky;
});

const sun = new THREE.DirectionalLight(0xfff0d8, SUN_POWER);
sun.castShadow = true;
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const viewSun = new THREE.DirectionalLight(0xfff0d8, 1.1);
viewSun.position.set(2, 4, 3);
viewScene.add(viewSun);
const flash = new THREE.PointLight(0xffa640, 0, 30);
scene.add(flash);
const viewFlash = new THREE.PointLight(0xffb050, 0, 4);
viewScene.add(viewFlash);

const texLoader = new THREE.TextureLoader();
const groundMap = (name, color) => {
  const t = texLoader.load(`assets/ground_${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(200, 200);
  t.anisotropy = 16;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(400, 72),
  new THREE.MeshStandardMaterial({ color: 0x8d8d8d, map: groundMap('col', true), normalMap: groundMap('nor'), roughnessMap: groundMap('rough') }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
cut(ground.material); // holes dug by blasts show through
// the same ground inside a hole, with the same place in its pictures (the circle's own, repeated)
const EARTH = { surfaces: [{ material: ground.material, uv: (x, z) => [x / 800 + 0.5, -z / 800 + 0.5], tone: 0x6e675c }] };
scene.add(ground);

/** Hills, woods and a town far away, pale with distance: hides the edge of the world. */
const horizon = (() => {
  const W = 4096, H = 288, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), wave = (x, seed) => [[3, 1], [7, 0.5], [17, 0.26], [41, 0.12]].reduce((s, [n, k]) => s + Math.sin((x / W) * Math.PI * 2 * n + seed * n) * k, 0) / 1.9;
  const ridge = (tone, base, high, seed, rough) => { g.fillStyle = tone; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 2) g.lineTo(x, H - base - (0.5 + 0.5 * wave(x, seed)) * high - (rough ? Math.random() * rough : 0)); g.lineTo(W, H); g.fill(); };
  ridge('#93a5bb', 90, 96, 1.3, 0); ridge('#7f93a3', 68, 66, 4.1, 1);
  for (let i = 0; i < 130; i++) { const x = (i < 90 ? rand(0.3, 0.62) : rand(0, 1)) * W, w = rand(8, 30), h = rand(14, i < 90 ? 74 : 34); g.fillStyle = `hsl(210 ${rand(10, 18)}% ${rand(54, 66)}%)`; g.fillRect(x, H - 68 - h, w, h + 68); g.fillStyle = 'rgba(120,136,152,.35)'; for (let y = 6; y < h; y += 6) g.fillRect(x + 2, H - 68 - h + y, w - 4, 2); }
  ridge('#6b7f74', 54, 20, 2.2, 8); ridge('#54665a', 38, 14, 5.7, 10);
  const mist = g.createLinearGradient(0, H - 60, 0, H);
  mist.addColorStop(0, 'rgba(180,196,212,0)'); mist.addColorStop(1, 'rgba(150,165,170,.4)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = mist; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(385, 385, 40, 64, 1, true).translate(0, 16, 0), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1;
  scene.add(m);
  return m;
})();

const player = new Player(camera);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const viewPass = new RenderPass(viewScene, viewCamera); // weapon drawn on top so it never clips into walls
viewPass.clear = false;
viewPass.clearDepth = true;
composer.addPass(viewPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.4, 3);
// a mirror image of the sun is thousands of times brighter than paper: uncapped, its glow turns into a hard square
bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = min( texture2D( tDiffuse, vUv ), vec4( 12.0 ) );');
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  renderer.setSize(viewW(), viewH());
  composer.setSize(viewW(), viewH());
  camera.aspect = viewCamera.aspect = viewW() / viewH();
  camera.fov = camera.aspect < 1 ? 82 : 70; // tall screens need a wider view
  camera.updateProjectionMatrix();
  viewCamera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- picture quality ----------
let shadowDue = true, frames = 0;
let auto = true, full = 1, sharp = 1, slow = 0, quick = 0, patience = 3, calmFor = 0, before = 0;
function setRatio() {
  renderer.setPixelRatio(full * sharp);
  composer.setPixelRatio(full * sharp);
}
function setLevel(name) {
  if (gfx.name === name) return;
  Object.assign(gfx, LEVELS[name], { name });
  full = Math.min(devicePixelRatio, gfx.ratio);
  sharp = 1;
  slow = quick = 0;
  for (const target of [composer.renderTarget1, composer.renderTarget2]) { target.samples = gfx.samples; target.dispose(); }
  bloom.enabled = gfx.bloom;
  sun.shadow.mapSize.setScalar(gfx.shadow);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  shadowDue = true;
  setRatio();
  if (targetName) haze();
}
/** 'auto' starts in the middle and steps down when the machine cannot follow. */
function chooseLevel(choice) {
  auto = choice === 'auto';
  setLevel(auto ? (TOUCH ? 'low' : 'mid') : choice);
}
// a machine that cannot keep up draws fewer pixels instead of fewer frames
function adapt(dt) {
  const alone = dt >= 0.05 && before < 0.05;
  before = dt;
  if (alone || dt > 0.5) return; // a single hiccup says nothing about the picture size
  slow = dt > 0.0215 ? slow + dt : Math.max(0, slow - dt * 2);
  quick = dt < 0.0185 ? quick + dt : 0;
  if (slow > 0.35) {
    if (sharp > gfx.floor) { sharp = Math.max(gfx.floor, sharp * 0.85); patience = Math.min(30, patience * 1.6); }
    else if (auto && gfx.name !== 'low' && (calmFor += slow) > 3) { calmFor = 0; return setLevel('low'); }
  } else if (quick > patience && sharp < 1) { sharp = Math.min(1, sharp * 1.12); calmFor = 0; }
  else return;
  slow = quick = 0;
  setRatio();
}

// ---------- effects ----------
function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // clumped blobs read as smoke instead of a perfect disc
  for (let i = 0; i < 26; i++) {
    const x = 64 + rand(-28, 28), y = 64 + rand(-28, 28), r = rand(14, 34);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}
const soft = softTexture();
// The first 260 are for whatever happens and are taken over by the next thing; the rest only for what must last, the great clouds.
const SHORT = 260, LONG = 170;
const sprites = Array.from({ length: SHORT + LONG }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, depthWrite: false }));
  s.visible = false;
  scene.add(s);
  return { s, life: 0 };
});
let nextSprite = 0, nextKept = 0;
function sprite(at, { color, size, grow = 1, life, speed = 0, rise = 0, opacity = 0.8, glow = 0, keep = false }) {
  const p = sprites[keep ? SHORT + (nextKept++ % LONG) : nextSprite++ % SHORT];
  p.s.position.copy(at);
  p.s.material.color.set(color).multiplyScalar(glow || 1);
  p.s.material.blending = glow ? THREE.AdditiveBlending : THREE.NormalBlending;
  p.s.material.rotation = rand(0, 6.3);
  p.s.material.opacity = opacity;
  p.s.visible = true;
  p.vel = new THREE.Vector3(rand(-1, 1), rand(-0.4, 1), rand(-1, 1)).multiplyScalar(speed);
  Object.assign(p, { life, max: life, size, grow, rise, opacity });
}

// Flying crumbs: all the dull ones are one draw and all the glowing ones another, however many there are.
const CHIPS = 360, chips = [];
const chipGeo = new THREE.TetrahedronGeometry(1);
const [dullChips, litChips] = [new THREE.MeshStandardMaterial({ roughness: 0.8 }), new THREE.MeshBasicMaterial()].map((mat) => {
  const mesh = new THREE.InstancedMesh(chipGeo, mat, CHIPS);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
});
const chipTint = new THREE.Color(), chipAt = new THREE.Matrix4(), chipSize = new THREE.Vector3();
function chip(at, color, size, speed, life, glow = 0, gravity = 14) {
  if (chips.length >= CHIPS) return;
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), 0));
  const vel = new THREE.Vector3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).multiplyScalar(speed);
  chips.push({ pos: at.clone(), turn, vel, life, size: size * rand(0.5, 1.5), gravity, color, glow });
}
function moveChips(dt) {
  dullChips.count = litChips.count = 0;
  for (let i = chips.length - 1; i >= 0; i--) {
    const c = chips[i];
    c.life -= dt;
    if (c.life <= 0) { chips[i] = chips[chips.length - 1]; chips.pop(); continue; }
    c.vel.y -= c.gravity * dt;
    c.pos.addScaledVector(c.vel, dt);
    const floor = (world?.ground?.height(c.pos.x, c.pos.z) ?? 0) + 0.01;
    if (c.pos.y < floor) { c.pos.y = floor; c.vel.set(0, 0, 0); }
    if (c.vel.y < 0 && world?.water && c.pos.y < (world.water.level(c.pos.x, c.pos.z) ?? -Infinity)) c.life = 0; // into the water
    const mesh = c.glow ? litChips : dullChips, n = mesh.count++;
    mesh.setMatrixAt(n, chipAt.compose(c.pos, c.turn, chipSize.setScalar(c.size * Math.min(1, c.life * 3))));
    mesh.setColorAt(n, chipTint.set(c.color).multiplyScalar(c.glow || 1));
  }
  for (const mesh of [dullChips, litChips]) { mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; }
}

const holeGeo = new THREE.PlaneGeometry(0.06, 0.06), craterGeo = new THREE.PlaneGeometry(0.11, 0.11), scarGeo = new THREE.PlaneGeometry(1.7, 1.7);

/** Ragged blob: radius wobbles with a few random harmonics. */
function blob(g, size, radius, wobble) {
  const a = [3, 5, 8, 13].map((n) => [n, rand(0, 6), rand(0.4, 1) / Math.sqrt(n)]);
  g.beginPath();
  for (let i = 0; i <= 160; i++) {
    const t = (i / 160) * Math.PI * 2, r = radius * (1 + wobble * a.reduce((s, [n, p, k]) => s + Math.sin(t * n + p) * k, 0));
    g.lineTo(size / 2 + Math.cos(t) * r, size / 2 + Math.sin(t) * r);
  }
  g.closePath();
}
function decalMaterial(size, draw, rough = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: rough, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
}
const grit = (g, size, n, colors, reach) => {
  for (let i = 0; i < n; i++) {
    const t = rand(0, 6.3), r = Math.abs(rand(-1, 1) * rand(0, 1)) * reach;
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect(size / 2 + Math.cos(t) * r, size / 2 + Math.sin(t) * r, rand(1, 3), rand(1, 3));
  }
};
// bullet in wood, metal, cloth: torn bright edge around a black channel
const holeMat = decalMaterial(128, (g, s) => {
  for (let i = 0; i < 26; i++) {
    const t = rand(0, 6.3), r = rand(22, 44);
    g.strokeStyle = i % 3 ? 'rgba(20,15,11,.75)' : 'rgba(205,180,148,.8)';
    g.lineWidth = rand(1.5, 5);
    g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(t) * r, s / 2 + Math.sin(t) * r); g.stroke();
  }
  blob(g, s, 25, 0.2); g.fillStyle = 'rgba(30,22,16,.9)'; g.fill();
  blob(g, s, 17, 0.12); g.fillStyle = '#030202'; g.fill();
});
// bullet in plaster: chipped pale rim, dark channel
const craterMat = decalMaterial(128, (g, s) => {
  blob(g, s, 40, 0.22); g.fillStyle = 'rgba(120,112,102,.55)'; g.fill();
  blob(g, s, 32, 0.2); g.fillStyle = '#d9d4ca'; g.fill();
  blob(g, s, 20, 0.2); g.fillStyle = '#a39c90'; g.fill();
  blob(g, s, 11, 0.15); g.fillStyle = '#1b1815'; g.fill();
  grit(g, s, 120, ['rgba(230,226,218,.8)', 'rgba(90,84,76,.6)'], 46);
});
const soot = (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(12,10,9,.92)'); r.addColorStop(0.45, 'rgba(20,17,15,.6)'); r.addColorStop(1, 'rgba(30,26,22,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
};
const sootMat = decalMaterial(256, soot);
const scarMat = decalMaterial(512, soot);
const brickImage = new Image();
brickImage.onload = () => {
  const c = scarMat.map.image, g = c.getContext('2d'), s = 512;
  blob(g, s, 165, 0.2); g.fillStyle = '#cfc9be'; g.fill(); // edge of the broken plaster
  g.save();
  blob(g, s, 140, 0.24); g.clip();
  g.drawImage(brickImage, 0, 0, s, s);
  g.globalCompositeOperation = 'multiply'; soot(g, s);
  g.restore();
  grit(g, s, 500, ['rgba(205,199,188,.9)', 'rgba(70,62,54,.7)'], 230);
  scarMat.map.needsUpdate = true;
};
brickImage.src = 'assets/brick_col.jpg';
const decals = [];
let surfaceNormal = null, trauma = 0, freeze = 0, flare = 0, punch = 0;
const lampColor = new THREE.Color();
/** The one lamp all effects share: a second one would make every shader more expensive. */
function glow(at, power, color = 0xffa640) {
  if (targetName === 'room') power *= 0.3; // the eye is used to less light in there
  if (power <= flash.intensity) return;
  flash.position.copy(at);
  flash.color.copy(lampColor.set(color));
  flash.intensity = calm ? Math.min(25, power) : power;
}

// ---------- spells ----------
const magic = createMagic({
  scene, renderer, sprite, chip, explode, glow,
  world: () => world,
  def: (mat) => materials[mat],
  ignite(at, life) { if (fires.length < 6) fires.push({ at: onGround(at, 0.15), life, due: 0, small: true }); },
  scorch(at, normal, size = 1) { fx.mark(scarGeo, sootMat, at, normal, null, size); },
  indoors: () => targetName === 'room',
  shake: (n) => (trauma = Math.max(trauma, n)),
  flare: (n) => (flare = calm ? 0 : Math.max(flare, n)),
  freeze: (s) => (freeze = calm ? 0 : Math.max(freeze, s)), // the picture stands for a moment
  /** The point looked at, for what has to be steered. */
  aim() {
    ray.setFromCamera(pointer, camera);
    const hit = world.raycast(ray.ray.origin.clone(), ray.ray.direction.clone(), true);
    return hit && hit.distance < 55 ? hit.point : ray.ray.origin.clone().addScaledVector(ray.ray.direction, 30);
  },
  punch: (deg) => (punch = calm ? 0 : Math.max(punch, deg)), // and jumps back
});
const relicsOn = {
  scene, soft, sprite, chip, explode, glow,
  world: () => world,
  fx: magic.fx,
  maul: maulModel,
  muzzle: () => muzzleWorld(),
  aim: () => { ray.setFromCamera(pointer, camera); return { origin: ray.ray.origin.clone(), direction: ray.ray.direction.clone() }; },
  ignite(at, life) { if (fires.length < 6) fires.push({ at: onGround(at, 0.15), life, due: 0, small: true }); },
  scorch(at, normal, size = 1) { fx.mark(scarGeo, sootMat, at, normal, null, size); },
  shake: (n) => (trauma = Math.max(trauma, n)),
  punch: (deg) => (punch = calm ? 0 : Math.max(punch, deg)),
};
const relics = makeRelics(relicsOn);
/** A point of the held model, where the screen shows it. */
function spotWorld(local) {
  const view = views[weapon];
  view.group.updateMatrixWorld();
  const p = view.group.localToWorld(local.clone()).project(viewCamera);
  const q = new THREE.Vector3(p.x, p.y, 0.5).unproject(camera);
  return camera.position.clone().add(q.sub(camera.position).normalize().multiplyScalar(1.6));
}
const guns2 = makeGuns2({ ...relicsOn, spot: spotWorld });

// ---------- burning propellant ----------
const FIREBALLS = 3; // per launch vehicle; more would only hide the wreck
let blasts = [], fires = [], ignited = 0;
/** `at` brought to between `low` and `high` above the ground under it, which a hill raises and a crater or a river bed lowers. */
function onGround(at, low, high = Infinity) {
  const floor = world?.ground?.height(at.x, at.z) ?? 0;
  return at.clone().setY(floor + THREE.MathUtils.clamp(at.y - floor, low, high));
}
function burn(dt) {
  for (const b of blasts.splice(0)) {
    explode(b, 5);
    for (let i = 0; i < 14; i++) sprite(b, { color: i % 2 ? 0xff6a14 : 0xffb03a, size: rand(1.6, 3), grow: 2.4, life: rand(0.7, 1.5), speed: 6, rise: 4, glow: 2.6, opacity: 0.85 });
    for (let i = 0; i < 12; i++) sprite(b, { color: 0x24211f, size: rand(2, 3.4), grow: 3, life: rand(3, 5.5), speed: 3.2, rise: 2.6, opacity: 0.6 });
    fires.push({ at: onGround(b, 0.6, 1.4), life: 20, due: 0 });
  }
  for (const f of fires) {
    f.life -= dt;
    if ((world?.water?.level(f.at.x, f.at.z) ?? -Infinity) > f.at.y) f.life = 0; // under water it goes out
    if ((f.due -= dt) > 0) continue;
    f.due = 0.09;
    const wide = f.small ? 0.5 : 1.3, at = f.at.clone().add(new THREE.Vector3(rand(-wide, wide), 0, rand(-wide, wide))), k = Math.min(1, f.life / 6) * (f.small ? 0.6 : 1);
    sprite(at, { color: Math.random() < 0.5 ? 0xff7a1a : 0xffa838, size: rand(0.7, 1.3) * k, grow: 0.6, life: rand(0.5, 0.9), speed: 0.4, rise: 3.2, glow: 2.4, opacity: 0.8 });
    if (Math.random() < 0.4) sprite(at.setY(at.y + 1.4), { color: 0x2a2725, size: rand(1, 1.6), grow: 3, life: rand(2.5, 4), speed: 0.5, rise: 2.4, opacity: 0.4 * k });
  }
  fires = fires.filter((f) => f.life > 0);
}

const fx = {
  /** Water thrown up: a white column and spray, drops that fall back, rings running out. `size` 1 for a brick falling in. */
  splash(at, size) {
    const big = Math.min(3.5, 0.5 + size * 0.8), near = camera.position.distanceTo(at) < 60, high = Math.sqrt(size);
    for (let i = 0; i < (near ? 4 + Math.round(size * 5) : 4); i++)
      sprite(at, { color: i % 3 ? 0xeaf6f4 : 0xb4d0cb, size: rand(0.2, 0.5) * big, grow: 2.2, life: rand(0.4, 1), speed: size * rand(0.3, 1.1), rise: rand(0.4, 2.5) * high, opacity: 0.7 });
    if (size > 0.9) for (let i = 0; i < 16; i++) // the column of water
      sprite(at.clone().setY(at.y + (i / 16) * size * 1.7), { color: i % 2 ? 0xf6fdfc : 0xcfe6e2, size: rand(0.3, 0.55) * big * (1 - i / 32), grow: 1.8, life: rand(0.55, 1.15), speed: size * 0.15, rise: rand(1, 2.6) * high, opacity: 0.85 });
    for (let i = 0; i < Math.min(80, 8 + size * 26); i++) { // drops, up and back down
      const n = chips.length;
      chip(at, i % 3 ? 0xbfe2dc : 0xf4ffff, 0.02 + size * 0.008, 1, rand(0.7, 1.8), 0, 9.8);
      if (chips.length > n) chips[n].vel.set(rand(-1, 1) * (0.6 + size), rand(1.5, 5) * high, rand(-1, 1) * (0.6 + size));
    }
    world.water?.ripple(at.x, at.z, size);
    if (size > 0.25) {
      const delay = camera.position.distanceTo(at) / 340;
      play('swing', { vol: Math.min(1, 0.25 + size * 0.3), rate: Math.max(0.35, 0.9 - size * 0.2), delay, gap: 0.09 });
      sweep(1900, 300, Math.min(0.9, 0.2 + size * 0.2), Math.min(0.12, 0.03 + size * 0.03), 'triangle', delay);
    }
  },
  /** A step taken in water. */
  wade() { play('swing', { vol: 0.16, rate: rand(0.5, 0.7), gap: 0.2 }); },
  /** Earth thrown up out of a new crater: a low ring of dust and a column that hangs. */
  dirt(at, radius) {
    const big = Math.min(3, 0.5 + radius * 0.55), near = camera.position.distanceTo(at) < 60;
    for (let i = 0; i < (near ? 8 + Math.round(radius * 4) : 6); i++)
      sprite(at, { color: i % 2 ? 0x7a6650 : 0x8e7d66, size: rand(0.3, 0.7) * big, grow: 2.6, life: rand(0.9, 2.2), speed: radius * rand(0.6, 1.6), rise: rand(0.1, 0.5), opacity: 0.55 });
    for (let i = 0; i < 5; i++) sprite(at.clone().setY(at.y + i * 0.3 * big), { color: 0x4a3a2a, size: rand(0.25, 0.5) * big, grow: 2.2, life: rand(0.5, 1.1), speed: radius * 0.4, rise: rand(2, 4.5), opacity: 0.8 });
    for (let i = 0; i < 24; i++) chip(at, i % 3 ? 0x4a3524 : 0x6d5a44, 0.02, rand(3, 9), rand(0.5, 1.2), 9.8);
    play('brick', { vol: Math.min(1, 0.35 + radius * 0.2), rate: 0.45, delay: camera.position.distanceTo(at) / 340 + 0.08, gap: 0.1 });
  },
  /** A car or a drum has caught: flames lick at it while it hisses. */
  burning(at, fuse) {
    if (fires.length < 8) fires.push({ at: onGround(at, 0.3), life: fuse + 5, due: 0, small: true });
    sweep(500, 2400, fuse, 0.16, 'sawtooth');
    play('metal', { vol: 0.5, rate: 1.6, wet: 0.6 });
  },
  /** ...and goes up: a ball of flame, black smoke, what it was made of thrown into the air. */
  boom(at, kind, tnt) {
    const car = kind === 'car', size = car ? 1.7 : kind === 'drum' ? 1.2 : 1;
    explode(at.clone().setY(at.y + 0.2), tnt);
    // doors, bonnet and wheels are wrenched off and flung out
    if (car) world.tear(at, 2.8, 36, 1e9, (p) => p.pos.clone().sub(at).setY(0).normalize().multiplyScalar(rand(4, 11)).setY(rand(4, 12)));
    world.gust(at.clone().setY(at.y - 0.9), new THREE.Vector3(0, 1, 0), 4.5, 0.7, 2400 * tnt);
    for (let i = 0; i < 10; i++) sprite(at, { color: i % 2 ? 0xff6a14 : 0xffb03a, size: rand(0.9, 1.7) * size, grow: 2.4, life: rand(0.5, 1.1), speed: 3.5 * size, rise: 3.5, glow: i % 2 ? 1.5 : 0, opacity: i % 2 ? 0.8 : 0.9 });
    for (let i = 0; i < 7; i++) sprite(at, { color: 0x1c1a19, size: rand(1.1, 2) * size, grow: 3, life: rand(2.5, 4.5), speed: 1.6, rise: 2.8, opacity: 0.55 });
    for (let i = 0; i < 24; i++) chip(at, 0xffb347, 0.03, rand(7, 17), rand(0.5, 1.3), 6, 9);
    if (fires.length < 8) fires.push({ at: onGround(at, 0.3, 1.2), life: car ? 12 : 6, due: 0, small: !car });
    play('metal', { vol: 1, rate: 0.7, wet: 1, delay: 0.05 });
  },
  /** A propellant tank hit the ground. */
  fuel(at) {
    if (ignited >= FIREBALLS || blasts.length || fires.some((f) => f.life > 19.4)) return;
    ignited++;
    blasts.push(at.clone());
  },
  collapse() {
    rumble(1);
    play('brick', { vol: 1, rate: 0.5, wet: 1 });
    play('metal', { vol: 1, rate: 0.45, wet: 1, delay: 0.15 });
    trauma = 1;
  },
  left(piece) {
    if (targetName === 'room') room.clear(piece);
  },
  decal(piece, at, dir) {
    if (!surfaceNormal) return;
    this.mark(holeGeo, holeMat, at, surfaceNormal, piece);
  },
  mark(geo, mat, at, normal, piece, size = 1) {
    const d = new THREE.Mesh(geo, mat);
    d.scale.setScalar(size);
    d.position.copy(at).addScaledVector(normal, 0.002 + decals.length * 0.00002);
    d.lookAt(d.position.clone().add(normal));
    d.rotateZ(rand(0, 6));
    d.receiveShadow = true;
    scene.add(d);
    decals.push({ d, piece });
    if (decals.length > 160) scene.remove(decals.shift().d);
  },
  moved(piece, pos, quat) {
    const turn = piece.quat.clone().multiply(quat.invert());
    for (const { d, piece: on } of decals) if (on === piece) { d.position.sub(pos).applyQuaternion(turn).add(piece.pos); d.quaternion.premultiply(turn); }
  },
  undecal(piece) {
    for (let i = decals.length - 1; i >= 0; i--)
      if (decals[i].piece === piece) { scene.remove(decals[i].d); decals.splice(i, 1); }
  },
  dust(at, def, n) {
    for (let i = 0; i < n; i++) sprite(at, { color: def.dust, size: rand(0.25, 0.6), grow: 2.6, life: rand(0.8, 1.6), speed: 0.7, rise: 0.25, opacity: 0.55 });
  },
  debris(at, def, n) {
    for (let i = 0; i < n; i++) chip(at, def.dust, 0.035, 4, rand(0.5, 1.1));
    this.dust(at, def, 1);
  },
  sound(name, at, broke, vol = 0.7) {
    const near = Math.max(0.2, Math.min(1, 12 / Math.max(4, camera.position.distanceTo(at))));
    play(name, { vol: near * (broke ? 1 : vol * 0.7), gap: 0.045, rate: broke ? 1 : 1.1 });
  },
};

/** A wall takes the blast: broken plaster down to the brick, ringed with soot. */
function scar(at) {
  for (const dir of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) {
    const hit = world.raycast(at.clone(), new THREE.Vector3(...dir));
    if (hit && !hit.piece && hit.distance < 0.7 && !(dir[1] < 0 && world.ground)) fx.mark(scarGeo, dir[1] ? sootMat : scarMat, hit.point, hit.normal, null);
  }
}

function explode(at, tnt) {
  const radius = tnt > 1 ? 2.4 : tnt < 0.12 ? 1.2 : 1.7;
  scar(at);
  world.explode(at, tnt);
  sprite(at, { color: 0xfff2c0, size: radius * 1.6, grow: 1.5, life: 0.12, glow: 9, opacity: 1 });
  for (let i = 0; i < 16; i++)
    sprite(at, { color: i % 2 ? 0xff7a1a : 0xffc24a, size: rand(0.4, 1), grow: 2.2, life: rand(0.2, 0.55), speed: radius * 1.8, rise: 1, glow: 3.5, opacity: 0.9 });
  for (let i = 0; i < 18; i++)
    sprite(at, { color: i % 3 ? 0x3a3734 : 0x6d665d, size: rand(0.5, 1.1), grow: 3, life: rand(1.6, 3.2), speed: radius * 0.9, rise: rand(0.4, 1.4), opacity: 0.6 });
  for (let i = 0; i < 45; i++) chip(at, 0xffb347, 0.022, rand(5, 14), rand(0.3, 0.9), 6, 9);
  glow(at.clone().setY(at.y + 0.4), 60 + 80 * Math.min(1, tnt * 4));
  trauma = Math.min(1, trauma + 5 / Math.max(5, camera.position.distanceTo(at)));
  const delay = camera.position.distanceTo(at) / 340;
  play('boom', { vol: 1.4, wet: 1, delay });
  play('boom', { vol: 0.9, rate: 0.55, wet: 1, delay: delay + 0.03 });
  rumble(0.9);
}

// ---------- weapons ----------
const HAMMER_REACH = 2.4; // metres: you have to walk up to it
const WEAPONS = {
  hammer: { every: 0.55, pose: [0.2, -0.27, -0.6] },
  pistol: { every: 0.17, pose: [0.17, -0.16, -0.52], kick: 0.06, ammo: 'pistol' },
  rifle: { every: 0.095, pose: [0.17, -0.2, -0.6], kick: 0.035, auto: true, ammo: 'rifle' },
  shotgun: { every: 0.85, pose: [0.18, -0.2, -0.58], kick: 0.13, ammo: 'shotgun' },
  bazooka: { every: 1.1, pose: [0.27, -0.25, -0.55], kick: 0.1 },
  grenade: { every: 0.8, pose: [0.24, -0.2, -0.55] },
  book: { every: 0.5, pose: [0.03, -0.2, -0.56], charge: 1.4 }, // charge: seconds of holding to full strength
  minigun: { every: 0.033, pose: [0.22, -0.3, -0.5], kick: 0.012, auto: true, ammo: 'rifle', spin: 0.5 }, // spin: seconds to full speed
  launcher: { every: 0.42, pose: [0.19, -0.2, -0.52], kick: 0.09 },
  laser: { every: 0.05, pose: [0.17, -0.19, -0.5], auto: true, spin: 0.22, hold: true },
  charge: { every: 0.6, pose: [0.2, -0.17, -0.5] },
  chainsaw: { every: 0.05, pose: [0.17, -0.3, -0.62], auto: true, spin: 0.2, hold: true },
  bow: { every: 0.5, pose: [0.07, -0.13, -0.55], charge: 1.1, kick: 0.03 },
  blade: { every: 0.42, pose: [0.31, -0.29, -0.58], charge: 1.2 },
  thunder: { every: 0.3, pose: [0.24, -0.31, -0.58], charge: 1.2 },
  wand: { every: 0.11, pose: [0.19, -0.18, -0.5], auto: true, kick: 0.01 },
  zap: { every: 0.07, pose: [0.31, -0.33, -0.56], auto: true },
  frost: { every: 0.07, pose: [0.31, -0.33, -0.56], auto: true },
  drake: { every: 0.07, pose: [0.31, -0.33, -0.56], auto: true },
  gauntlet: { every: 0.6, pose: [0.2, -0.2, -0.52], charge: 1.3 },
  sniper: { every: 1.0, pose: [0.2, -0.2, -0.6], kick: 0.1, pitch: 0.05 }, // one round; the bolt cycles for the rest of `every`
  flamer: { every: 0.05, pose: [0.23, -0.16, -0.46], auto: true, kick: 0.006 },
  railgun: { every: 0.5, pose: [0.22, -0.2, -0.56], kick: 0.08, pitch: 0.05, charge: 1.4 },
};
const views = {};
for (const [name, view] of Object.entries(await loadWeapons())) {
  view.group.visible = false;
  view.group.scale.setScalar(0.72);
  view.home = view.action.position.clone();
  viewScene.add(view.group);
  views[name] = view;
}
let weapon, power = 0, spell = 0, tuck = 0, recoil = 0, sinceShot = 9, pendingSwing = null;
// the book holds a fusion of two elements until another spell is chosen; `fusing` counts the wheel's steps (1 first element, 2 second)
let fused = null, fusing = 0, fuseFirst = null;
const spellNow = () => fused ?? SPELLS[spell];

const muzzleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(0xffc060).multiplyScalar(7), blending: THREE.AdditiveBlending, depthTest: false }));
muzzleSprite.visible = false;
viewScene.add(muzzleSprite);

/** World point that lines up on screen with the muzzle of the held weapon. */
function muzzleWorld() {
  const view = views[weapon];
  view.group.updateMatrixWorld();
  const p = view.group.localToWorld(view.muzzle.clone()).project(viewCamera);
  const q = new THREE.Vector3(p.x, p.y, 0.5).unproject(camera);
  return camera.position.clone().add(q.sub(camera.position).normalize().multiplyScalar(1.6));
}

const shells = [];
const shellGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.032, 10);
const shellMats = { brass: new THREE.MeshStandardMaterial({ color: 0xd4a24a, metalness: 1, roughness: 0.25 }), red: new THREE.MeshStandardMaterial({ color: 0xa81c1c, roughness: 0.5 }) };
function ejectShell(view) {
  if (!view.eject) return;
  const m = new THREE.Mesh(shellGeo, weapon === 'shotgun' ? shellMats.red : shellMats.brass);
  view.group.updateMatrixWorld();
  m.position.copy(view.group.localToWorld(view.eject.clone()));
  if (weapon === 'shotgun') m.scale.set(1.5, 1.6, 1.5);
  viewScene.add(m);
  shells.push({ m, vel: new THREE.Vector3(rand(0.5, 0.9), rand(0.5, 1), rand(-0.1, 0.3)), spin: rand(8, 20), life: 0.7 });
}

const tracerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(5) });
const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
const tracers = [];

function bullet(ndc, arm) {
  ray.setFromCamera(ndc, camera);
  const { origin, direction } = ray.ray, from = muzzleWorld();
  const at = origin.clone(), dir = direction.clone();
  let E = 0, travelled = 0, end = null;
  // a rifle round goes through a door and what stands behind it; every wall costs energy
  for (let wall = 0; wall < 5; wall++) {
    const hit = world.raycast(at.clone(), dir.clone());
    if (!hit) break;
    travelled += hit.distance;
    if (wall === 0) { E = energy(arm.m, speedAfter(arm, travelled)); end = hit.point.clone(); }
    surfaceNormal = hit.normal;
    const { piece } = hit, solid = piece || { mat: targetName === 'room' && hit.normal.y < 0.5 ? 'plaster' : 'concrete' };
    const v = Math.sqrt((2 * E) / arm.m);
    if (piece) E = world.hit(piece, hit.point, dir, { E, p: arm.m * v, d: arm.d });
    else {
      fx.mark(craterGeo, solid.mat === 'plaster' ? craterMat : holeMat, hit.point, hit.normal, null);
      play('brick', { vol: 0.35, rate: 1.5, gap: 0.04 });
      E = 0;
    }
    surfaceNormal = null;
    const def = materials[solid.mat];
    for (let i = 0; i < 4; i++) chip(hit.point, def.dust, 0.012, 3, 0.5);
    if (def.sheet) for (let i = 0; i < 3; i++) chip(hit.point, 0xffcf6a, 0.006, 6, 0.2, 6);
    sprite(hit.point, { color: def.dust, size: 0.07, grow: 4, life: 0.55, speed: 0.4, rise: 0.15, opacity: 0.5 });
    if (E < 40) break;
    at.copy(hit.point).addScaledVector(dir, 0.03);
  }
  end ??= origin.clone().addScaledVector(direction, 200);
  const wet = world.water?.cross(origin, end);
  if (wet) fx.splash(wet, 0.3);
  const tracer = new THREE.Mesh(tracerGeo, tracerMat);
  tracer.position.lerpVectors(from, end, rand(0.3, 0.7));
  tracer.scale.set(0.004, 0.004, Math.min(1.2, from.distanceTo(end) * 0.25));
  tracer.lookAt(end);
  scene.add(tracer);
  tracers.push({ m: tracer, life: 0.03 });
}
let materials;
const fxColor = (piece) => materials[piece.mat].dust;

function fire(level = 0) {
  const w = WEAPONS[weapon], view = views[weapon];
  sinceShot = 0;
  if (level > 1) surge(level);
  if (weapon === 'hammer') {
    play('swing', { vol: 0.5, wet: 0.2 });
    pendingSwing = { at: 0.14, ndc: pointer.clone() };
    return;
  }
  if (weapon === 'book') {
    ray.setFromCamera(pointer, camera);
    trauma = Math.max(trauma, 0.12);
    viewFlash.position.set(0.15, -0.05, -0.6);
    viewFlash.color.copy(view.tint);
    viewFlash.intensity = 1;
    for (let i = 0; i < 8; i++) chip(muzzleWorld(), spellNow().color, 0.006, 2, 0.4, 5, 1);
    magic.cast(spellNow().id, muzzleWorld(), camera.position.clone(), ray.ray.direction.clone(), 1 + 1.5 * level);
    if (level > 0.3) released(level);
    cooldown = spellNow().every * (1 + level);
    return;
  }
  if (weapon === 'laser') return burnBeam();
  if (weapon === 'chainsaw') return saw();
  recoil = w.kick || 0;
  view.fired?.();
  if (RELICS.includes(weapon)) {
    relics.fire(weapon, level);
    if (level >= 1) { flare = calm ? 0 : Math.max(flare, 0.2); kick.pitch += 0.025; rumble(0.6); }
    return;
  }
  if (GUNS2.includes(weapon)) {
    guns2.fire(weapon, level);
    kick.pitch += w.pitch || 0;
    return;
  }
  if (w.ammo) {
    viewFlash.color.set(0xffb050);
    const heavy = weapon === 'shotgun';
    if (weapon === 'minigun') { if ((burstCount = (burstCount + 1) % 2)) play('rifle', { vol: 0.75, rate: 1.25, wet: 0.5 }); }
    else play(w.ammo, { vol: 1, wet: heavy ? 0.9 : 0.5 });
    if (heavy) {
      for (let i = 0; i < 9; i++) bullet(pointer.clone().add(new THREE.Vector2(rand(-0.035, 0.035) / camera.aspect, rand(-0.035, 0.035))), ARMS.shotgun);
    } else bullet(pointer.clone().add(new THREE.Vector2(rand(-0.006, 0.006), rand(-0.006, 0.006))), ARMS[weapon]);
    muzzleSprite.visible = true;
    view.group.updateMatrixWorld();
    muzzleSprite.position.copy(view.group.localToWorld(view.muzzle.clone()));
    muzzleSprite.scale.setScalar(heavy ? 0.3 : 0.17);
    muzzleSprite.material.rotation = rand(0, 6.3);
    viewFlash.position.copy(muzzleSprite.position);
    viewFlash.intensity = 1.6;
    glow(muzzleWorld(), 8);
    trauma = Math.max(trauma, heavy ? 0.4 : 0.2);
    // the muzzle climbs and drifts; you have to pull it back down
    kick.pitch += heavy ? 0.045 : weapon === 'rifle' ? 0.009 : weapon === 'minigun' ? 0.0022 : 0.016;
    kick.yaw += rand(-1, 1) * (heavy ? 0.01 : weapon === 'minigun' ? 0.0022 : 0.005);
    if (heavy) setTimeout(() => ejectShell(view), 380);
    else ejectShell(view);
    if (weapon !== 'minigun' || burstCount) sprite(muzzleWorld(), { color: 0xb9b6b0, size: 0.09, grow: 3.5, life: 0.5, speed: 0.15, rise: 0.3, opacity: 0.25 });
    return;
  }
  ray.setFromCamera(pointer, camera);
  const dir = ray.ray.direction.clone();
  const hit = world.raycast(ray.ray.origin.clone(), dir.clone());
  // a thrown grenade only carries so far
  const reach = weapon === 'grenade' ? 28 : weapon === 'launcher' ? 60 : weapon === 'charge' ? 14 : 250;
  const target = hit && hit.distance < reach ? hit.point : ray.ray.origin.clone().addScaledVector(dir, reach);
  const from = muzzleWorld();
  if (weapon === 'bazooka') {
    const m = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 12).rotateX(Math.PI / 2), rocketMat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 12).rotateX(Math.PI / 2), rocketMat);
    tip.position.z = 0.3;
    m.add(body, tip);
    m.position.copy(from);
    m.lookAt(target);
    scene.add(m);
    shots.push({ m, dir: target.clone().sub(from).normalize(), left: from.distanceTo(target), speed: 115 });
    play('bazooka', { vol: 1.2, wet: 0.8 });
    trauma = Math.max(trauma, 0.35);
    kick.pitch += 0.03;
  } else if (weapon === 'charge') {
    const m = chargeModel(), normal = hit && hit.distance < reach ? hit.normal : null;
    scene.add(m);
    charges.push({ m, from, to: target, normal, t: 0, flight: Math.min(0.5, 0.12 + from.distanceTo(target) * 0.03), fuse: FUSE, shown: -1, piece: hit?.piece });
    play('swing', { vol: 0.4, rate: 1.1 });
  } else if (weapon === 'launcher') {
    const m = new THREE.Group();
    m.add(new THREE.Mesh(slugGeo, slugMat), new THREE.Mesh(slugTip, shellMats.brass));
    scene.add(m);
    const speed = 62, dir = target.clone().sub(from), t = dir.length() / speed; // 76 m/s in the field; slower here so that you see it fly
    const vel = dir.divideScalar(t);
    vel.y += 0.5 * 9.81 * t;
    grenades.push({ m, pos: from.clone(), vel, fuse: 5, spin: 0, impact: ARMS.launcher.tnt });
    m.position.copy(from);
    play('bazooka', { vol: 0.8, rate: 1.7, wet: 0.5 });
    play('hit', { vol: 0.7, rate: 0.55 });
    trauma = Math.max(trauma, 0.3);
    kick.pitch += 0.026;
    glow(from, 6);
    for (let i = 0; i < 3; i++) sprite(from, { color: 0xc8c4bc, size: 0.14, grow: 4, life: 0.7, speed: 0.7, rise: 0.3, opacity: 0.35 });
  } else {
    const m = grenadeModel();
    m.scale.setScalar(2.4);
    scene.add(m);
    // ballistic arc that lands on the target
    const t = Math.min(1.1, 0.35 + from.distanceTo(target) * 0.045);
    const vel = target.clone().sub(from).divideScalar(t);
    vel.y += 0.5 * 9.81 * t;
    grenades.push({ m, pos: from.clone(), vel, fuse: 1.6, spin: rand(4, 9) });
    m.position.copy(from);
    play('swing', { vol: 0.4, rate: 1.3 });
  }
}

const rocketMat = new THREE.MeshStandardMaterial({ color: 0x55613a, roughness: 0.5, metalness: 0.4 });
const slugGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.06, 14).rotateX(Math.PI / 2), slugTip = new THREE.SphereGeometry(0.03, 14, 10).translate(0, 0, 0.03), slugMat = new THREE.MeshStandardMaterial({ color: 0x3f4a2c, roughness: 0.6 });
const shots = [], grenades = [], charges = [];
const FUSE = 4; // seconds on the clock of a charge
let burstCount = 0;

// ---------- tools that work as long as you hold the button ----------
const beamBand = new Band(0x36ff9a, 2);
scene.add(beamBand.mesh);
let beamEnd = null, lastBurn = 0;
/** One tick of the laser: it goes through glass and eats into the rest. */
function burnBeam() {
  ray.setFromCamera(pointer, camera);
  const { origin, direction } = ray.ray, at = origin.clone(), dir = direction.clone();
  beamEnd = origin.clone().addScaledVector(dir, 220);
  for (let pass = 0; pass < 4; pass++) {
    const hit = world.raycast(at.clone(), dir.clone());
    if (!hit) return;
    beamEnd = hit.point;
    const { piece } = hit, clear = piece && /glass/i.test(piece.mat);
    if (piece) world.hit(piece, hit.point, dir, { E: ARMS.laser.E * (clear ? 0.01 : 1), p: 0, slow: true });
    if (clear) { at.copy(hit.point).addScaledVector(dir, 0.04); continue; }
    glow(hit.point.clone().addScaledVector(hit.normal, 0.25), 9, 0x6dffb8);
    sprite(hit.point, { color: 0xffe0a0, size: 0.16, grow: 1.5, life: 0.08, glow: 6, opacity: 1 });
    for (let i = 0; i < 3; i++) chip(hit.point, 0xffb040, 0.007, 3.5, rand(0.2, 0.6), 7);
    if ((lastBurn = (lastBurn + 1) % 3) === 0) {
      sprite(hit.point, { color: 0x6a645c, size: 0.12, grow: 5, life: 1.2, speed: 0.2, rise: 0.8, opacity: 0.3 });
      if (!piece || (piece.standing && !piece.gone)) fx.mark(burnGeo, sootMat, hit.point, hit.normal, piece || null);
    }
    return;
  }
}
const burnGeo = new THREE.PlaneGeometry(0.16, 0.16), SAW_REACH = 1.75;
let biting = 0; // how hard the saw works right now
function saw() {
  ray.setFromCamera(pointer, camera);
  const dir = ray.ray.direction.clone(), hit = world.raycast(ray.ray.origin.clone(), dir.clone());
  if (!hit || hit.distance > SAW_REACH) return;
  biting = 0.12;
  const { piece } = hit, solid = piece ? materials[piece.mat] : materials.concrete;
  if (piece) {
    world.hit(piece, hit.point, dir, { E: ARMS.saw.E, p: 0, slow: true });
    if (!piece.gone && !piece.standing && piece.body) world.shove(piece, hit.point, new THREE.Vector3(0, -0.3, 0).addScaledVector(dir, -1).normalize(), Math.min(12, piece.mass)); // the chain drags it towards you
  }
  const back = hit.point.clone().addScaledVector(dir, -0.05);
  for (let i = 0; i < 4; i++) chip(back, solid.sheet ? 0xffc060 : solid.dust, solid.sheet ? 0.007 : 0.012, solid.sheet ? 7 : 3.5, rand(0.25, 0.7), solid.sheet ? 7 : 0);
  if (Math.random() < 0.4) sprite(back, { color: solid.dust, size: 0.12, grow: 4, life: 0.7, speed: 0.6, rise: 0.1, opacity: 0.35 });
  if (solid.sheet) glow(back, 5);
  play(solid.sheet ? 'metal' : solid.sound, { vol: 0.3, rate: 1.9, gap: 0.09 });
  trauma = Math.max(trauma, 0.24);
}
// ---------- charging ----------
// Holding the button gathers power; letting go releases it. A quick click is the plain thing.
const chargeFx = makeChargeFx(viewScene);
const cross = $('cross'), aura = $('aura'), tintColor = new THREE.Color();
let held = 0, brimming = 0, throb = 0;
// Three stages: full strength, then two more for whoever keeps holding. `level` 0..1 up to the first, then a step each.
const STAGES = [[1, 1], [2, 1.35], [3.2, 1.7]]; // [times `charge` held, level reached]
const levelOf = (w) => {
  const t = Math.max(0, held - 0.18) / w.charge;
  return t < 1 ? t : STAGES.findLast(([at]) => t >= at)[1];
};
const stageOf = (level) => STAGES.filter(([, l]) => level >= l).length;
/** What the gathered power looks and sounds like, in the colour of what is in hand. */
function gather(dt, w) {
  const level = held > 0.18 ? levelOf(w) : 0, view = views[weapon], stage = stageOf(level);
  cross.classList.toggle('charging', level > 0);
  cross.classList.toggle('full', level >= 1);
  cross.dataset.stage = stage;
  if (!level) { chargeFx.clear(); aura.style.opacity = 0; return void (brimming = 0); }
  const hex = weapon === 'book' ? spellNow().color : view.tint.getHex();
  // the ring fills once for each stage
  const t = Math.max(0, held - 0.18) / w.charge, from = stage ? STAGES[stage - 1][0] : 0;
  cross.style.setProperty('--p', stage >= STAGES.length ? 1 : (t - from) / (STAGES[stage][0] - from));
  const css = '#' + tintColor.set(hex).getHexString(), p = Math.min(1, t / STAGES[STAGES.length - 1][0]); // of the whole charge
  cross.style.setProperty('--c', css);
  aura.style.setProperty('--c', css);
  // a pulse that quickens: seen at the edge of the view and felt in the sound
  throb += dt * Math.PI * 2 * (2.5 + 7 * p);
  const beat = 0.5 + 0.5 * Math.sin(throb);
  aura.style.opacity = (0.12 + 0.45 * p) * (calm ? 1 : 0.8 + 0.2 * beat);
  view.group.updateMatrixWorld();
  const tip = view.group.localToWorld(view.muzzle.clone());
  chargeFx.update(dt, tip, p, level, stage, hex);
  viewFlash.position.copy(tip);
  viewFlash.color.set(hex);
  viewFlash.intensity = 0.2 + (0.5 + 0.5 * beat) * (0.4 + p);
  loop('charge', 0.1 + 0.22 * p, 0.7 + 1.9 * p);
  loop('throb', (0.08 + 0.4 * p) * beat * beat, 0.8 + 0.7 * p);
  if (stage >= STAGES.length) loop('ready', 0.14 + 0.08 * beat, 1);
  if (level > 0.25) glow(muzzleWorld(), 14 * level, hex);
  trauma = Math.max(trauma, 0.2 * p);
  if (!calm) punch = Math.min(punch, -5 * p); // the view draws in as the charge builds
  if (Math.random() < dt * (6 + 34 * p)) chip(muzzleWorld(), hex, 0.004 + 0.004 * p, 1 + p, 0.3, 5, -2);
  if (stage > brimming) { // another stage reached: a higher chime, and the ground feels it
    brimming = stage;
    chargeFx.burst();
    const up = 1 + (stage - 1) * 0.35;
    sweep(900 * up, 1800 * up, 0.25, 0.3, 'sine');
    sweep(1350 * up, 2700 * up, 0.35, 0.18, 'triangle', 0.05);
    if (stage > 1) { play('boom', { vol: 0.25 * stage, rate: 2.2 - stage * 0.4, wet: 1 }); trauma = Math.max(trauma, 0.2 * stage); glow(muzzleWorld(), 40 * stage, hex); }
    for (let i = 0; i < 10 * stage; i++) chip(muzzleWorld(), hex, 0.006, 2 + stage, 0.4, 6, 0);
  }
}
function released(level) {
  trauma = Math.max(trauma, 0.3 + 0.5 * level);
  kick.pitch += 0.02 + 0.03 * level;
  flare = calm ? 0 : Math.max(flare, 0.25 * level);
  play('boom', { vol: 0.5 + 0.6 * level, rate: 1.3 - 0.5 * level, wet: 1 });
  sweep(2400, 120, 0.35 + 0.4 * level, 0.5 * level);
  if (level >= 1) rumble(0.8);
}
/** What is let go from the second stage on also drops into the bass and tears the air, more for each stage. */
function surge(level) {
  sweep(72, 28, 0.9 + 0.3 * level, 0.7 * (level - 0.7), 'sine');
  sweep(7000, 220, 0.4 + 0.3 * level, 0.22 * level);
  if (level >= 1.7) play('boom', { vol: 0.9, rate: 0.55, wet: 1, delay: 0.08 });
}
/** Nothing gathered is left over: another weapon, another place, a panel on top. */
function unwind() {
  held = 0;
  chargeFx.clear();
  aura.style.opacity = 0;
  brimming = 0;
  cross.classList.remove('charging', 'full');
}

/** What keeps running between the ticks: motors, the beam itself, charges with their clocks. */
function updateTools(dt, trigger) {
  const w = WEAPONS[weapon], view = views[weapon];
  power = THREE.MathUtils.clamp(power + (w.spin ? (trigger ? dt / w.spin : -dt / (w.spin * 2.4)) : -1), 0, 1);
  biting = Math.max(0, biting - dt);
  if (weapon === 'minigun') loop('spin', power * 0.35, 0.35 + power * 0.9);
  else if (weapon === 'laser') loop('laser', power * 0.45, 0.6 + power * 0.5);
  else if (weapon === 'chainsaw') {
    loop('saw', 0.16 + power * 0.34, (biting ? 1.15 : 1) * (0.75 + power * 1.5) * (1 + 0.04 * Math.sin(clockTime * 31)));
    if (Math.random() < dt * (3 + power * 14)) sprite(muzzleWorld(), { color: 0x8a8a90, size: 0.05, grow: 5, life: 0.5, speed: 0.2, rise: 0.5, opacity: 0.12 });
  }
  const on = weapon === 'laser' && power > 0.4 && beamEnd && sinceShot < 0.12;
  beamBand.mesh.visible = on;
  if (on) {
    beamBand.beam(muzzleWorld(), beamEnd, 0.06);
    beamBand.mesh.material.uniforms.power.value = 0.8 + 0.2 * Math.sin(clockTime * 90);
  }
  for (let i = charges.length - 1; i >= 0; i--) {
    const c = charges[i], { face, led } = c.m.userData;
    c.t += dt;
    if (c.t < c.flight) {
      const k = c.t / c.flight;
      c.m.position.lerpVectors(c.from, c.to, k).y += Math.sin(k * Math.PI) * 0.35;
      c.m.rotation.x += dt * 9;
      continue;
    }
    if (!c.stuck) {
      c.stuck = true;
      const n = c.normal || new THREE.Vector3(0, 1, 0);
      if (!c.normal) c.to.y = Math.max(0.03, world.raycast(c.to.clone(), new THREE.Vector3(0, -1, 0), true)?.point.y ?? 0);
      c.m.position.copy(c.to).addScaledVector(n, 0.025);
      c.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      if (c.piece?.pos) { const back = c.piece.quat.clone().invert(); c.hold = c.m.position.clone().sub(c.piece.pos).applyQuaternion(back); c.lean = back.multiply(c.m.quaternion.clone()); }
      play('hit', { vol: 0.5, rate: 1.5 });
    }
    if (c.hold && !c.piece.gone) { c.m.position.copy(c.hold).applyQuaternion(c.piece.quat).add(c.piece.pos); c.m.quaternion.copy(c.piece.quat).multiply(c.lean); } // rides along on what it sticks to
    c.fuse -= dt;
    const second = Math.max(0, Math.ceil(c.fuse)), rate = c.fuse < 1 ? 8 : 2, beat = (c.fuse * rate) % 1;
    if (second !== c.shown) { c.shown = second; face.material = clockFace(second); }
    const lit = beat > 0.6;
    if (lit !== c.lit) { c.lit = lit; led.material.color.set(lit ? 0xff2010 : 0x300000).multiplyScalar(lit ? 8 : 1); if (lit) sweep(1900, 1880, 0.07, 0.12 * Math.min(1, 6 / Math.max(3, camera.position.distanceTo(c.m.position))), 'square'); }
    if (c.fuse <= 0) {
      scene.remove(c.m);
      led.material.dispose();
      charges.splice(i, 1);
      explode(c.m.position.clone(), ARMS.charge.tnt);
    }
  }
}

function updateProjectiles(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.speed = Math.min(295, s.speed + 900 * dt); // RPG-7: 115 m/s out of the tube, 295 at burnout
    const step = Math.min(s.speed * dt, s.left);
    s.m.position.addScaledVector(s.dir, step);
    s.left -= step;
    const tail = s.m.position.clone().addScaledVector(s.dir, -0.3);
    sprite(tail, { color: 0xffa030, size: 0.22, grow: 1.4, life: 0.09, glow: 5 });
    sprite(tail, { color: 0x9b978f, size: 0.2, grow: 4, life: 1.1, speed: 0.25, rise: 0.15, opacity: 0.45 });
    if (s.left <= 0) {
      scene.remove(s.m);
      shots.splice(i, 1);
      explode(s.m.position, ARMS.bazooka.tnt);
    }
  }
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    g.vel.y -= 9.81 * dt;
    const speed = g.vel.length();
    if (speed > 0.2) {
      const dir = g.vel.clone().divideScalar(speed);
      const hit = world.raycast(g.pos.clone(), dir, true);
      if (g.impact) g.m.lookAt(g.pos.clone().add(dir));
      if (hit && hit.distance <= speed * dt + 0.13) {
        if (g.impact) { g.pos.copy(hit.point).addScaledVector(hit.normal, 0.1); g.fuse = 0; }
        const n = hit.normal;
        // a grenade thuds: little bounce off the surface, some slide along it
        const into = g.vel.dot(n);
        g.vel.addScaledVector(n, -into).multiplyScalar(0.45).addScaledVector(n, -into * 0.15);
        g.pos.copy(hit.point).addScaledVector(n, 0.14);
        if (speed > 2) play('metal', { vol: 0.25, rate: 1.6, gap: 0.08 });
        if (n.y > 0.7 && g.vel.y < 1) g.vel.y = 0;
        g.spin *= 0.5;
      }
    }
    if (g.impact && g.fuse > 0 && Math.random() < 0.6) sprite(g.pos, { color: 0xb5b0a8, size: 0.06, grow: 4, life: 0.5, speed: 0.05, opacity: 0.25 });
    if (g.fuse > 0) {
      const wet = world.water && world.water.cross(g.pos, g.pos.clone().addScaledVector(g.vel, dt));
      if (wet) { fx.splash(wet, 0.8); g.vel.multiplyScalar(0.3); }
      g.pos.addScaledVector(g.vel, dt);
      if ((world.water?.level(g.pos.x, g.pos.z) ?? -Infinity) > g.pos.y) g.vel.multiplyScalar(Math.exp(-dt * 4)); // it sinks
    }
    g.pos.y = Math.max(g.pos.y, (world.ground?.height(g.pos.x, g.pos.z) ?? 0) + 0.13);
    g.m.position.copy(g.pos);
    g.m.rotation.x += g.spin * dt;
    if (g.fuse <= 0) {
      scene.remove(g.m);
      grenades.splice(i, 1);
      explode(g.pos, g.impact || ARMS.grenade.tnt);
    }
  }
}

// ---------- level ----------
const warmGeo = new THREE.BoxGeometry(0.01, 0.01, 0.01).toNonIndexed();
/** Every variant of these materials the fight can need: pooled shards, plus loose meshes (dented panels, oversized shards). */
function shaderSamples(list) {
  const warm = new THREE.Group();
  for (const m of list) {
    const shadows = (o) => Object.assign(o, { castShadow: m !== materials.glass, receiveShadow: true, frustumCulled: false });
    if (m.shardMaterial) {
      const batch = new THREE.BatchedMesh(1, 36, 0, m.shardMaterial);
      batch.setColorAt(batch.addInstance(batch.addGeometry(warmGeo)), new THREE.Color(1, 1, 1));
      warm.add(shadows(batch));
    }
    warm.add(shadows(new THREE.Mesh(warmGeo, m.shardMaterial || m.material)), shadows(new THREE.Mesh(warmGeo, m.material)));
  }
  return warm;
}
/** Every kind of shadow caster there is. Their shaders only build when something is drawn into the shadow map. */
function shadowSamples() {
  const group = new THREE.Group(), map = new THREE.DataTexture(new Uint8Array(4).fill(255), 1, 1), white = new THREE.Color(1, 1, 1);
  map.needsUpdate = true;
  for (const side of [THREE.FrontSide, THREE.DoubleSide])
    for (const skin of [{}, { map }, { map, alphaTest: 0.5 }]) {
      const m = new THREE.MeshStandardMaterial({ side, ...skin });
      const batch = new THREE.BatchedMesh(1, 36, 0, m), tinted = new THREE.InstancedMesh(warmGeo, m, 1);
      batch.setColorAt(batch.addInstance(batch.addGeometry(warmGeo)), white);
      tinted.setColorAt(0, white);
      for (const o of [new THREE.Mesh(warmGeo, m), new THREE.InstancedMesh(warmGeo, m, 1), tinted, batch])
        group.add(Object.assign(o, { castShadow: true, receiveShadow: true, frustumCulled: false }));
    }
  return group;
}
let vents = []; // where cold gas boils off
let world, targetName, physicsReady = false, room = null, city = null, following = false;
const outside = { sky: null, exposure: 1.15 };
/** The air hides where the world ends. */
function haze() {
  const town = targetName === 'city', room = targetName === 'room';
  scene.fog.near = room ? 1e5 : town ? gfx.far * 0.3 : 25;
  scene.fog.far = room ? 1e6 : town ? gfx.far * 1.5 : 1100;
  camera.far = town ? gfx.far * 1.5 : 1000;
  camera.updateProjectionMatrix();
}
function dress(indoor) {
  ground.visible = !indoor && !CITY.includes(targetName);
  horizon.visible = !indoor && targetName !== 'city';
  city?.show(CITY.includes(targetName), targetName);
  if (room) room.shell.visible = indoor;
  haze();
  scene.background = indoor ? room.garden : outside.sky;
  scene.backgroundIntensity = indoor ? room.outdoors : 1;
  scene.backgroundRotation.y = indoor ? room.turn : 0;
  scene.environment = viewScene.environment = indoor ? room.environment : outside.sky;
  scene.environmentIntensity = !indoor && targetName === 'city' ? 1.3 : 1; // light bounces between houses
  sun.color.set(indoor ? 0xfff6e8 : 0xfff0d8);
  sun.intensity = indoor ? 18 : SUN_POWER;
  viewSun.intensity = indoor ? 0.5 : 3;
  renderer.toneMapping = indoor ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = indoor ? 4 : outside.exposure;
  bloom.strength = indoor ? 0.12 : 0.55;
}
// the places city.js builds
const CITY = ['city', 'car', 'country', 'hills'];
async function load(name) {
  if (!physicsReady) return;
  wheel.close();
  if (name === 'room' && !room) {
    $('loading').hidden = false;
    try {
      room = await loadRoom(renderer, scene);
    } catch (e) {
      console.error(e);
      $('status').textContent = 'Không tải được căn phòng. Kiểm tra mạng rồi tải lại trang.';
      return;
    }
    $('loading').hidden = true;
  }
  if (CITY.includes(name) && !city) {
    $('loading').hidden = false;
    $('status').textContent = { car: 'Đang lấy xe ra bãi...', country: 'Đang dựng làng quê...', hills: 'Đang đắp đồi núi...' }[name] ?? 'Đang dựng thành phố...';
    try {
      const { loadCity } = await import('./city.js');
      const made = await loadCity(renderer, scene, camera);
      const before = targetName;
      targetName = 'city';
      dress(false); // compile under the light it will be seen in
      made.show(true);
      await made.compile();
      made.show(false);
      targetName = before;
      city = made;
    } catch (e) {
      console.error(e);
      $('status').textContent = 'Không tải được màn này. Kiểm tra mạng rồi tải lại trang.';
      if (world) dress(targetName === 'room');
      return;
    }
    $('loading').hidden = true;
  }
  const fresh = name === 'rocket' && !materials.rocketSkin && (await import('./rocketlook.js')).rocketMaterials();
  if (fresh) Object.assign(materials, fresh);
  targetName = name;
  if (world?.held) world.held = null;
  try { world?.destroy(scene); } catch (e) { console.error(e); } // a faulted physics world cannot even be freed
  dress(name === 'room');
  const model = name === 'room' ? room.model() : name === 'car' ? city.car() : CITY.includes(name) ? city.model(name) : MODELS[name]();
  following = !!model.follow;
  model.ground ??= EARTH;
  world = new World(scene, model, fx);
  blasts = []; fires = []; ignited = 0;
  vents = model.vents?.map((p) => new THREE.Vector3(...p)) || [];
  world.fine = world.total > 3000; // a city needs decimals to show progress
  player.spawn(world, model.spawn);
  decals.splice(0).forEach((x) => scene.remove(x.d));
  magic.clear();
  relics.clear();
  guns2.clear();
  unwind();
  for (const p of sprites) p.s.visible = false; // smoke of the old place
  chips.length = 0;
  moveChips(0);
  [...shots.splice(0), ...grenades.splice(0), ...charges.splice(0)].forEach((x) => scene.remove(x.m));
  const e = model.shadow;
  sun.target.position.set(0, name === 'room' ? 1.2 : following ? 0 : e * 0.4, 0);
  if (following) sun.target.position.set(model.spawn.x, 0, model.spawn.z);
  if (name === 'room') sun.position.copy(room.sun).multiplyScalar(12).add(sun.target.position);
  else sun.position.copy(SUN).multiplyScalar(e * 2.8).add(sun.target.position);
  Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 0.5, far: e * (following ? 4 : 6) });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = e * 0.002;
  trauma = freeze = punch = 0;
  shadowState = -1;
  for (const b of document.querySelectorAll('[data-target]')) b.setAttribute('aria-pressed', b.dataset.target === name);
  shownScore = -1;
  stale = true;
  if (fresh) { // shaders of the wreck, before the first explosion needs them
    const warm = shaderSamples(Object.values(fresh));
    for (const m of new Set(Object.values(fresh).map((d) => d.material))) warm.add(new THREE.Mesh(warmGeo, Object.assign(m.clone(), { side: THREE.DoubleSide })));
    scene.add(warm);
    await compileAhead(renderer, scene, camera);
    scene.remove(warm);
  }
}

// ---------- input ----------
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let firing = false, queued = false, cooldown = 0, nextPuff = 0;

const touchDevice = matchMedia('(pointer: coarse)').matches;
const canvas = renderer.domElement;
const locked = () => document.pointerLockElement === canvas;
const drags = new Map(); // touches on the view: a drag looks around, a tap attacks

function aimAt(x, y) {
  pointer.set((x / viewW()) * 2 - 1, -(y / viewH()) * 2 + 1);
  $('cross').style.transform = `translate(${x}px, ${y}px)`;
}
const centre = () => aimAt(viewW() / 2, viewH() / 2);
const aimAtTouch = (e) => { const p = local(e.clientX, e.clientY); aimAt(p.x, p.y); };
centre();
addEventListener('resize', () => { centre(); stale = true; });
document.addEventListener('pointerlockchange', () => {
  centre();
  firing = zooming = false;
  document.body.classList.toggle('playing', locked());
  if (!locked() && !ui.isOpen()) ui.open('menu'); // Esc
});
// settings survive a reload
const saved = (() => { try { return JSON.parse(localStorage.getItem('smash') || '{}'); } catch { return {}; } })();
const settings = { sensitivity: 1, shake: calm ? 0 : 1, quality: 'auto', ...saved };
const store = () => { try { localStorage.setItem('smash', JSON.stringify(settings)); } catch {} }; // private windows may refuse
$('quality').value = settings.quality in LEVELS ? settings.quality : 'auto';
chooseLevel($('quality').value);
$('quality').addEventListener('change', () => {
  settings.quality = $('quality').value;
  chooseLevel(settings.quality);
  store();
  if (world) load(targetName); // number of cars and trees
});
for (const [id, key] of [['sensitivity', 'sensitivity'], ['shake', 'shake']]) {
  $(id).value = settings[key];
  $(id).addEventListener('input', () => {
    settings[key] = +$(id).value;
    store();
  });
}
// how much rubble may lie about, and for how long
for (const id of ['debris', 'fade']) {
  $(id).value = settings[id] ?? 0;
  if ($(id).selectedIndex < 0) $(id).value = 0;
  gfx[id] = +$(id).value;
  $(id).addEventListener('change', () => {
    gfx[id] = settings[id] = +$(id).value;
    store();
  });
}
let paused = false, stale = false;
// playing sideways on a phone that will not turn, and a small count of frames
function showLandscape(on, tapped) {
  $('landscape').setAttribute('aria-checked', on);
  keepLandscape(on, tapped);
}
function showFps(on) {
  $('fps-on').setAttribute('aria-checked', on);
  $('fps').hidden = !on;
}
showLandscape(!!settings.landscape && touchDevice, false);
showFps(!!settings.fps);
$('landscape').addEventListener('click', () => { showLandscape((settings.landscape = !settings.landscape), true); store(); });
$('fps-on').addEventListener('click', () => { showFps((settings.fps = !settings.fps)); store(); });
// what is carried, the bag and the menu; the game stands still behind them
const ui = makeUi({
  saved: settings,
  save: ({ weapons, spells }) => { Object.assign(settings, { weapons, spells }); store(); },
  on: {
    click: () => { initAudio(); play('step', { vol: 0.12, rate: 1.7, wet: 0 }); },
    pick: (name) => pick(name),
    take: (name) => choose(name),
    turn: (i) => turnTo(i),
    choose: () => openWheel(),
    pause: (now) => { if (now) { wheel.close(); debugReport(); } paused = now; firing = queued = zooming = false; drags.clear(); unwind(); },
    resume: (byHand) => { if (byHand && !touchDevice) lockPointer(); },
  },
});
let zooming = false, zoom = 1;
const turn = (dx, dy, rate) => {
  const k = (rate * settings.sensitivity) / zoom; // aiming slows the view down by the same factor it magnifies
  player.look(dx * k, dy * k);
  sway.x += dx * 0.00025;
  sway.y += dy * 0.00025;
};
const sway = { x: 0, y: 0 }, kick = { pitch: 0, yaw: 0 };
async function lockPointer() {
  // raw mouse movement without the system's acceleration, where the browser offers it
  try { await canvas.requestPointerLock({ unadjustedMovement: true }); } catch {
    try { await canvas.requestPointerLock(); } catch {} // without it, right-drag still looks around
  }
}

canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (e.pointerType === 'touch') {
    canvas.setPointerCapture(e.pointerId);
    drags.set(e.pointerId, { ...local(e.clientX, e.clientY), moved: 0, at: performance.now() });
    return;
  }
  if (wheel.isOpen()) return e.button === 0 ? void wheel.confirm() : wheel.close();
  if (e.button === 2 && magicChoices()) openWheel();
  else if (e.button === 2 && locked()) zooming = true;
  if (e.button !== 0) return;
  if (!locked()) {
    aimAtTouch(e);
    lockPointer();
  }
  if (world.held) return throwHeld();
  firing = queued = true;
});
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') {
    const d = drags.get(e.pointerId);
    if (!d) return;
    const p = local(e.clientX, e.clientY), dx = p.x - d.x, dy = p.y - d.y;
    d.moved += Math.hypot(dx, dy);
    d.x = p.x;
    d.y = p.y;
    if (d.moved > 10) turn(dx, dy, 0.006);
    return;
  }
  if (wheel.isOpen()) { if (locked()) wheel.move(e.movementX, e.movementY); }
  else if (locked()) turn(e.movementX, e.movementY, 0.0022);
  else {
    if (e.buttons & 2) turn(e.movementX, e.movementY, 0.005);
    if (e.target === canvas) aimAtTouch(e);
    else centre(); // no crosshair on top of the menus
  }
});
const release = (e) => {
  if (e.pointerType === 'touch') {
    const d = drags.get(e.pointerId);
    if (!d) return;
    drags.delete(e.pointerId);
    if (e.type === 'pointerup' && d.moved <= 10 && performance.now() - d.at < 400) {
      aimAtTouch(e);
      queued = true;
    }
  } else if (e.button === 0) firing = false;
  else if (e.button === 2) zooming = false;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
addEventListener('blur', () => { firing = queued = false; drags.clear(); unwind(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// on-screen joystick and buttons
const stick = $('stick'), knob = $('knob');
let stickId = null;
function steer(e) {
  const r = stick.getBoundingClientRect(), half = r.width / 2, at = local(e.clientX, e.clientY), mid = local(r.left + half, r.top + half);
  let x = (at.x - mid.x) / (half * 0.7), y = (at.y - mid.y) / (half * 0.7);
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  Object.assign(player.stick, { x, y });
  knob.style.transform = `translate(${x * half * 0.6}px, ${y * half * 0.6}px)`;
}
stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); initAudio(); steer(e); });
stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) steer(e); });
const unsteer = () => { stickId = null; Object.assign(player.stick, { x: 0, y: 0 }); knob.style.transform = ''; };
stick.addEventListener('pointerup', unsteer);
stick.addEventListener('pointercancel', unsteer);
const fireButton = $('fire');
fireButton.addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); centre(); if (world.held) return throwHeld(); firing = queued = true; });
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) fireButton.addEventListener(type, () => (firing = false));
$('jump').addEventListener('pointerdown', (e) => { e.preventDefault(); player.jump(); });

// picking things up and throwing them
let aimed = null, aimedDoor = null, lastWeapon = 'pistol';
function use() {
  if (world.held) return world.release();
  if (aimedDoor) {
    const opening = world.useDoor(aimedDoor);
    play('wood', { vol: 0.28, rate: opening ? 0.8 : 1.15 });
    if (opening) sweep(520, 760, 0.45, 0.035, 'sawtooth', 0.06); // the hinge
    lookFor = 0;
    return;
  }
  if (aimed) { world.grab(aimed); play('hit', { vol: 0.25, rate: 1.4 }); }
}
function throwHeld() {
  ray.setFromCamera(pointer, camera);
  world.release(ray.ray.direction.clone());
  play('swing', { vol: 0.5, rate: 0.9 });
  trauma = Math.max(trauma, 0.15);
}
$('use').addEventListener('pointerdown', (e) => { e.preventDefault(); use(); });

function pick(name) {
  if (weapon && weapon !== name) lastWeapon = weapon;
  if (weapon) views[weapon].group.visible = false;
  if (name === 'chainsaw' && weapon !== name) sweep(40, 95, 0.5, 0.4, 'sawtooth'); // pulled to life
  if (name === 'book' && weapon !== name) { play('step', { vol: 0.3, rate: 0.6 }); sweep(500, 1500, 0.5, 0.12); }
  weapon = name;
  power = 0;
  views[weapon].group.visible = true;
  recoil = 0;
  sinceShot = 9;
  cooldown = 0.2;
  drawn = 0;
  pendingSwing = null;
  muzzleSprite.visible = false;
  unwind();
  ui.hold('weapons', name);
  showMagic();
}
const MODE_MARKS = { wand: ['ray', 'nova', 'float'], zap: ['bolt', 'hole', 'storm'], frost: ['ice', 'swords', 'shock'], drake: ['dragon', 'fire', 'volcano'] }, modeIcons = {};
// Taking a thing that holds more than one magic asks which: the game slows to a crawl while you choose.
const picture = (id, hex) => emblem(id, '#' + new THREE.Color(hex).getHexString());
/** Hợp thể: the wheel asks for the first element, then for the second; the book then holds the fusion of the two. */
function askElement(step) {
  fusing = step;
  wheel.open(step === 1 ? { title: 'Nguyên tố thứ nhất', items: elementChoices(picture) } : { title: 'Nguyên tố thứ hai', items: pairChoices(fuseFirst, picture) });
  sweep(900, 1500, 0.2, 0.12, 'sine');
}
/** The book holds the fusion of elements `a` and `b` from now on. */
function fuse(a, b) {
  fusing = 0;
  fused = fusionOf(a, b);
  ui.hold('spells', fused.id);
  showMagic();
  sweep(700, 2100, 0.25, 0.2, 'sine');
  play('step', { vol: 0.2, rate: 2 });
}
const wheel = makeWheel({
  onClose: () => { fusing = 0; document.body.classList.remove('choosing'); },
  onPick: (id) => {
    if (weapon === 'book' && fusing === 0 && id === FUSE_ID) return askElement(1);
    if (fusing === 1) { fuseFirst = id; return askElement(2); }
    if (fusing === 2) return fuse(fuseFirst, id);
    if (weapon === 'book') turnTo(SPELLS.findIndex((s) => s.id === id));
    else {
      relics.setMode(weapon, MODES[weapon].findIndex((m) => m.id === id));
      const mode = MODES[weapon][relics.mode(weapon)];
      ui.say(mode.name, mode.color);
      showMagic();
    }
    sweep(700, 2100, 0.25, 0.2, 'sine');
    play('step', { vol: 0.2, rate: 2 });
  },
  onMove: () => play('step', { vol: 0.07, rate: 2.6, wet: 0 }),
});
/** What the thing in hand can be set to, if it can. */
function magicChoices() {
  if (weapon === 'book') return { title: 'Chọn phép', items: [...ui.spellChoices(), fuseChoice()], current: spellNow().id };
  const modes = MODES[weapon];
  if (!modes) return null;
  const items = modes.map((m, i) => ({ ...m, icon: (modeIcons[m.color + i] ??= emblem(MODE_MARKS[weapon][i], m.color)) }));
  return { title: ITEMS[weapon][0], items, current: modes[relics.mode(weapon)].id };
}
/** The belt shows what is set in the thing in hand. */
function showMagic() {
  if (weapon === 'book' && fused) return ui.badge({ id: fused.id, name: fused.name, color: '#' + new THREE.Color(fused.color).getHexString(), icon: fuseChoice().icon });
  const choices = magicChoices();
  ui.badge(choices && choices.items.find((i) => i.id === choices.current));
}
function openWheel() {
  const choices = magicChoices();
  if (!choices || !physicsReady || paused) return;
  firing = queued = zooming = false;
  unwind();
  wheel.open(choices);
  document.body.classList.add('choosing'); // the belt would only show through
  sweep(300, 900, 0.18, 0.12, 'sine');
}
/** Picked by hand, from the belt or a number key. */
function choose(name) {
  wheel.close();
  if (name !== weapon) pick(name);
  openWheel();
}
/** Turn the book to spell `i`. */
function turnTo(i) {
  fused = null; // another spell chosen: the fusion is let go
  const n = SPELLS.length, to = ((i % n) + n) % n;
  if (to !== spell) { views.book.show(to, i > spell ? 1 : -1); sweep(2600, 700, 0.22, 0.25); play('step', { vol: 0.12, rate: 1.9 }); }
  spell = to;
  ui.hold('spells', SPELLS[spell].id);
  showMagic();
}
/** On to the next page among the spells that were taken along. */
const leaf = (by) => turnTo(SPELLS.findIndex((s) => s.id === ui.next('spells', by)));
leaf(0);
const mute = () => { const quiet = toggleMute(); $('mute').setAttribute('aria-checked', !quiet); };
$('mute').onclick = mute;
const travel = (name) => { ui.close(); load(name); };
$('reset').onclick = () => travel(targetName);
for (const b of document.querySelectorAll('[data-target]')) b.onclick = () => travel(b.dataset.target);
// a focused button would swallow Space
for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => b.blur());
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Tab' && !e.shiftKey && (locked() || ui.isOpen('bag')) || e.code === 'KeyB') {
    e.preventDefault();
    if (!e.repeat && physicsReady && weapon) ui.isOpen('bag') ? ui.close() : ui.open('bag');
    return;
  }
  if (ui.isOpen()) return;
  if (wheel.isOpen() && wheel.key(e.code)) return void e.preventDefault();
  const n = ui.carried.weapons[e.key - 1];
  if (n) choose(n);
  else if (e.code === 'KeyF' && weapon === 'book') leaf(e.shiftKey ? -1 : 1);
  else if (e.code === 'KeyR') load(targetName);
  else if (e.code === 'KeyE' && !e.repeat) use();
  else if (e.code === 'KeyQ') pick(ui.carried.weapons.includes(lastWeapon) ? lastWeapon : ui.next('weapons', 1));
  else if (e.code === 'KeyM') mute();
});
canvas.addEventListener('wheel', (e) => { wheel.close(); pick(ui.next('weapons', Math.sign(e.deltaY))); }, { passive: true });

// ---------- loop ----------
const perf = { last: 0, since: 0, frames: 0, worst: 0, busy: 0, draw: 0, stalls: 0, recent: [], text: '' }; // for the readout
let shadowState = -1, shownScore = -1, clockTime = 0, walked = 0, drawn = 1, lookFor = 0;
player.onStep = (running) => play('step', { vol: running ? 0.32 : 0.18, rate: running ? 1.1 : 1, wet: 0.25 });
player.onLand = (speed) => { play('step', { vol: Math.min(0.6, speed * 0.09), rate: 0.75, wet: 0.3 }); trauma = Math.max(trauma, Math.min(0.3, speed * 0.03)); };
function updateViewmodel(dt) {
  const w = WEAPONS[weapon], view = views[weapon], g = view.group;
  sinceShot += dt;
  recoil *= Math.exp(-dt * 11);
  // narrow screens pull the weapon towards the middle so it stays in frame
  const sideways = Math.min(1, camera.aspect * 0.85);
  walked += dt * player.moving * 9;
  const bob = calm ? 0 : Math.sin(clockTime * 1.7) * 0.004 + Math.abs(Math.sin(walked)) * 0.012 * Math.min(1, player.moving);
  // the weapon has weight: it trails behind the view, comes up when drawn and tucks in when running or carrying
  drawn = Math.min(1, drawn + dt * 4);
  sway.x *= Math.exp(-dt * 9);
  sway.y *= Math.exp(-dt * 9);
  const lag = (v) => THREE.MathUtils.clamp(v, -0.05, 0.05);
  const low = (1 - drawn) ** 2 * 0.35 + tuck * 0.05 + (world.held ? 0.9 : 0);
  tuck += ((player.running && sinceShot > 0.4 ? 1 : 0) - tuck) * (1 - Math.exp(-dt * 9));
  const step = Math.sin(walked) * 0.008 * Math.min(1.4, player.moving) * (calm ? 0 : 1);
  g.position.set(w.pose[0] * sideways * (1 - 0.35 * (zoom - 1)) - lag(sway.x) + step, w.pose[1] + bob - low + lag(sway.y), w.pose[2] + recoil);
  if (weapon === 'book' && camera.aspect < 1) { g.position.y += 0.06; g.position.z -= 0.3; } // tall phones: above the stick and the buttons, small enough to see both hands
  g.rotation.set(recoil * 1.6 + pointer.y * 0.22 - lag(sway.y) * 2 - tuck * 0.25, -pointer.x * 0.3 + 0.08 + lag(sway.x) * 2.5 + tuck * 0.35, lag(sway.x) * 2);
  view.away = weapon === 'thunder' && relics.away();
  view.update?.(dt, clockTime, sinceShot, power, held > 0.18 && w.charge ? levelOf(w) : 0);
  const a = view.action;
  a.visible = true;
  if (weapon === 'hammer') {
    const t = Math.min(1, sinceShot / 0.55);
    const chop = t < 0.25 ? -(t / 0.25) : t < 1 ? -(1 - (t - 0.25) / 0.75) : 0;
    a.rotation.set(-0.7 + chop * 1.2, 0.2, 0.3 - chop * 0.2);
  } else if (weapon === 'pistol') a.position.x = view.home.x - (sinceShot < 0.06 ? 0.035 : 0); // the scan's barrel runs along x
  else if (weapon === 'rifle') a.position.z = view.home.z + (sinceShot < 0.06 ? 0.04 : 0);
  else if (weapon === 'shotgun') a.position.z = view.home.z + (sinceShot > 0.3 && sinceShot < 0.65 ? Math.sin(((sinceShot - 0.3) / 0.35) * Math.PI) * 0.09 : 0);
  else if (!view.update) {
    a.visible = sinceShot > w.every * 0.75; // reloading
  }
  if (muzzleSprite.visible && sinceShot > 0.045) muzzleSprite.visible = false;
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i];
    s.life -= dt;
    s.vel.y -= 4 * dt;
    s.m.position.addScaledVector(s.vel, dt);
    s.m.rotation.x += s.spin * dt;
    s.m.rotation.z += s.spin * 0.6 * dt;
    if (s.life <= 0) { viewScene.remove(s.m); shells.splice(i, 1); }
  }
}

function updateEffects(dt) {
  for (const p of sprites) {
    if (!p.s.visible) continue;
    p.life -= dt;
    if (p.life <= 0) { p.s.visible = false; continue; }
    p.vel.multiplyScalar(Math.exp(-dt * 2.5));
    p.s.position.addScaledVector(p.vel, dt);
    p.s.position.y += p.rise * dt;
    const t = 1 - p.life / p.max;
    p.s.scale.setScalar(p.size * (1 + (p.grow - 1) * Math.sqrt(t)));
    p.s.material.opacity = p.opacity * (1 - t * t);
  }
  moveChips(dt);
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) { scene.remove(tracers[i].m); tracers.splice(i, 1); }
  }
  flash.intensity *= Math.exp(-dt * 10);
  viewFlash.intensity *= Math.exp(-dt * (weapon === 'book' ? 7 : 30));
  flare *= Math.exp(-dt * 12);
  renderer.toneMappingExposure = (targetName === 'room' ? 4 : outside.exposure) * (1 + flare);
}

const clock = new THREE.Clock();
function frame(real) {
  clockTime += real;
  freeze -= real;
  const dt = freeze > 0 ? real * 0.05 : wheel.isOpen() ? real * 0.15 : real; // hit-stop: a heavy blow lands for a few hundredths of a second; choosing magic slows time
  // recoil pushes the view up quickly and gives most of it back
  const give = 1 - Math.exp(-real * 22);
  player.look(-kick.yaw * give, -kick.pitch * give);
  kick.back = (kick.back || 0) + kick.pitch * give * 0.6;
  kick.pitch *= 1 - give;
  kick.yaw *= 1 - give;
  const back = kick.back * (1 - Math.exp(-real * 7));
  player.look(0, back);
  kick.back -= back;
  player.update(real, world); // you keep walking through hit-stop
  zoom += ((zooming ? 1.7 : 1) - zoom) * (1 - Math.exp(-real * 14));
  punch *= Math.exp(-real * 6);
  const wide = (camera.aspect < 1 ? 82 : 70) + tuck * 5 + punch, fov = (2 * Math.atan(Math.tan((wide * Math.PI) / 360) / zoom) * 180) / Math.PI;
  if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();

  if ((lookFor -= real) <= 0) { // ten times a second is plenty
    lookFor = 0.1;
    ray.setFromCamera(pointer, camera);
    const seen = world.held ? null : world.raycast(ray.ray.origin.clone(), ray.ray.direction.clone(), true);
    aimedDoor = seen?.piece?.part.door && seen.piece.standing && seen.distance < 2.8 ? seen.piece : null;
    aimed = world.held || aimedDoor ? null : world.grabbable(seen);
    const can = aimed || aimedDoor || world.held, shut = aimedDoor && world.doorOpen(aimedDoor);
    $('hint').hidden = !can;
    $('hint').lastElementChild.textContent = world.held ? 'Thả, hoặc bấm chuột để ném' : aimedDoor ? (shut ? 'Đóng cửa' : 'Mở cửa') : 'Cầm lên';
    $('use').hidden = !can;
    $('use').textContent = world.held ? 'Thả' : aimedDoor ? (shut ? 'Đóng' : 'Mở') : 'Cầm';
  }
  if (world.held) {
    ray.setFromCamera(pointer, camera);
    world.carry(ray.ray.origin.clone().addScaledVector(ray.ray.direction, 0.75 + Math.max(...world.held.ext) * 0.6), real);
  }

  cooldown -= dt;
  const w = WEAPONS[weapon];
  const trigger = (firing || queued) && !world.held;
  updateTools(dt, trigger && (w.auto || w.hold));
  if (w.charge && !(weapon === 'thunder' && relics.away())) {
    if (firing && !world.held && cooldown <= 0) { held += dt; queued = false; }
    else if (!firing && (held > 0 || queued) && cooldown <= 0) {
      const level = levelOf(w);
      queued = false;
      held = 0;
      cooldown = w.every;
      fire(level);
    }
    gather(dt, w);
  } else if (w.charge) queued = false; // nothing to throw until it is back
  else if (cooldown <= 0 && w.spin && trigger && power < 0.75) { if (!firing) queued = power > 0; } // still getting up to speed
  else if (cooldown <= 0 && (queued || (firing && w.auto))) {
    queued = false;
    cooldown = w.every;
    fire();
  }
  if (pendingSwing && (pendingSwing.at -= dt) <= 0) {
    ray.setFromCamera(pendingSwing.ndc, camera);
    const dir = ray.ray.direction.clone();
    const hit = world.raycast(ray.ray.origin.clone(), dir.clone());
    if (hit && hit.distance < HAMMER_REACH) {
      surfaceNormal = hit.normal;
      const { m, v } = ARMS.hammer, solid = hit.piece ? materials[hit.piece.mat] : materials.plaster;
      if (hit.piece) world.hit(hit.piece, hit.point, dir, { E: energy(m, v), p: m * v });
      else if (world.water?.cross(ray.ray.origin, hit.point)) fx.splash(world.water.cross(ray.ray.origin, hit.point), 0.9);
      else if (world.ground && hit.normal.y > 0.5) world.hole(hit.point, 0.55, 0.14); // a sledge breaks the ground
      else fx.mark(craterGeo, craterMat, hit.point, hit.normal, null);
      surfaceNormal = null;
      for (let i = 0; i < 10; i++) chip(hit.point, solid.dust, 0.016, 4, 0.7);
      sprite(hit.point, { color: solid.dust, size: 0.2, grow: 3, life: 0.6, speed: 0.5, rise: 0.2, opacity: 0.5 });
      play('hit', { vol: 1, rate: 0.75 });
      trauma = Math.max(trauma, 0.45);
      freeze = 0.05;
    }
    pendingSwing = null;
  }

  updateProjectiles(dt);
  magic.update(dt);
  if (following && city) city.update(dt, world, camera.position);
  relics.update(dt, weapon, held > 0.18 && w.charge ? levelOf(w) : 0);
  guns2.update(dt, weapon);
  mixLoops();
  if (vents.length && (nextPuff -= dt) <= 0) {
    nextPuff = 0.16;
    if (world.broken > 40) vents = []; // the lines are torn
    for (const at of vents) sprite(at, { color: 0xf4f7fa, size: 0.5, grow: 3.5, life: 2.2, speed: 0.5, rise: -0.5, opacity: 0.22 });
  }
  world.step(dt);
  burn(dt);
  updateEffects(dt);
  updateViewmodel(dt);

  const score = world.fine ? Math.floor(world.progress * 1000) / 10 : Math.round(world.progress * 100);
  if (score !== shownScore) {
    shownScore = score;
    $('score').textContent = score >= 100 ? 'Phá sạch 100%!' : `Đã phá ${String(score).replace('.', ',')}%`;
    $('hud').hidden = !score;
    $('fill').style.width = score + '%';
  }

  // shake grows with the square of trauma and moves smoothly, so small knocks stay subtle
  trauma = Math.max(0, trauma - real * 1.5);
  const s = trauma * trauma * settings.shake, t = clockTime * 30;
  const { x, y, z } = camera.position;
  camera.position.set(x + Math.sin(t * 1.7) * 0.03 * s, y + Math.sin(t * 2.3) * 0.03 * s, z);
  camera.rotation.x += Math.sin(t * 1.3 + 1) * 0.022 * s;
  camera.rotation.z = Math.sin(t * 1.1) * 0.03 * s;
  // in the city the shadow map covers the neighbourhood and moves along in steps
  if (following && Math.hypot(sun.target.position.x - camera.position.x, sun.target.position.z - camera.position.z) > 12) {
    const step = new THREE.Vector3(camera.position.x, 0, camera.position.z).sub(sun.target.position);
    sun.target.position.add(step);
    sun.position.add(step);
    shadowDue = true;
  }
  // shadows of things at rest do not change; one more pass after the last one settles
  const stir = world.moving.size + world.broken * 1e4;
  // moving shadows are redrawn every other frame, which nobody sees and which halves their cost
  if (stir !== shadowState || world.stirring) shadowDue = true;
  renderer.shadowMap.needsUpdate = shadowDue && (frames = (frames + 1) % gfx.every) === 0;
  if (renderer.shadowMap.needsUpdate) shadowDue = false;
  shadowState = stir;
  if (following) city.cull(camera, sun.target.position, sun.shadow.camera.right);
  adapt(real);
  const drawFrom = performance.now();
  composer.render();
  perf.draw += performance.now() - drawFrom;
  camera.position.set(x, y, z);
}

const { MATERIALS } = await import('./materials.js');
materials = MATERIALS;
await Promise.all([initPhysics(), skyReady.catch(() => {})]); // a missing sky only dulls the look
physicsReady = true;
outside.sky = scene.environment;
await load('room');
if (!world) await load('house'); // the room could not be downloaded
pick(ui.next('weapons', 0));
// compile effect and shard shaders now, otherwise the first explosion stutters
const warm = shaderSamples(Object.values(MATERIALS));
// scans change material the moment they come loose
for (const m of room?.loose || []) warm.add(Object.assign(new THREE.Mesh(warmGeo, m), { castShadow: true, receiveShadow: true, frustumCulled: false }));
warm.add(grenadeModel(), ...[holeMat, craterMat, scarMat, sootMat].map((m) => Object.assign(new THREE.Mesh(warmGeo, m), { receiveShadow: true })), new THREE.Mesh(warmGeo, tracerMat), new THREE.Mesh(warmGeo, rocketMat));
for (const p of sprites.slice(0, 2)) p.s.visible = true;
chip(new THREE.Vector3(0, 1, 0), 0x999999, 0.001, 0, 0.1);
chip(new THREE.Vector3(0, 1, 0), 0xffffff, 0.001, 0, 0.1, 6);
magic.warm(true);
beamBand.mesh.visible = true;
for (const v of Object.values(views)) v.group.visible = true;
warm.add(shadowSamples(), new THREE.Mesh(warmGeo, new THREE.MeshStandardMaterial())); // the last: handles and other plain parts
scene.add(warm);
await Promise.all([compileAhead(renderer, scene, camera), compileAhead(renderer, viewScene, viewCamera)]);
renderer.shadowMap.needsUpdate = true;
composer.render();
magic.warm(false);
beamBand.mesh.visible = false;
for (const [name, v] of Object.entries(views)) v.group.visible = name === weapon;
scene.remove(warm);
for (const p of sprites.slice(0, 2)) p.s.visible = false;
$('loading').hidden = true;
// a readout of what the machine is doing, to tell where lag comes from (F3, or in the menu)
const gl = renderer.getContext(), named = gl.getExtension('WEBGL_debug_renderer_info');
const card = String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
const software = /swiftshader|llvmpipe|software|basic render/i.test(card);
renderer.info.autoReset = false; // count all passes of a frame
function showStats(on) {
  $('stats').setAttribute('aria-checked', on);
  $('perf').hidden = !on;
  perf.last = 0;
}
function toggleStats() {
  settings.stats = $('perf').hidden;
  showStats(settings.stats);
  store();
}
showStats(settings.stats ?? software); // drawing without a graphics card is worth saying unasked
$('stats').addEventListener('click', toggleStats);
addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); if (!e.repeat) toggleStats(); } });
function measure(from) {
  const now = performance.now();
  if (!perf.last) Object.assign(perf, { since: now, frames: 0, worst: 0, busy: 0, draw: 0 });
  else {
    const took = now - perf.last;
    perf.frames++;
    perf.worst = Math.max(perf.worst, took);
    perf.busy += now - from;
    if (took > 100) perf.stalls++;
  }
  perf.last = now;
  if (now - perf.since < 500 || !perf.frames) return;
  const n = perf.frames, draw = Math.min(perf.draw / (n + 1), perf.busy / n);
  perf.recent = [...perf.recent.slice(-19), perf.worst]; // the last ten seconds or so of play
  perf.text = [
    `${Math.round((n * 1000) / (now - perf.since))} khung/giây · khung chậm nhất ${Math.round(perf.worst)} ms`,
    `tính ${(perf.busy / n - draw).toFixed(1)} ms · vẽ ${draw.toFixed(1)} ms · ${renderer.info.render.calls} lượt vẽ`,
    `đồ họa ${gfx.name} · nét ${Math.round(full * sharp * 100)}% · ${world.moving.size} mảnh đang động · đã phá ${world.broken}`,
  ].join('\n');
  if (!$('perf').hidden) $('perf').textContent = [perf.text, ...machine()].join('\n');
  $('fps').textContent = `${Math.round((n * 1000) / (now - perf.since))} FPS`;
  Object.assign(perf, { since: now, frames: 0, worst: 0, busy: 0, draw: 0 });
}
/** What does not change from one moment to the next: the card, and whether it is used at all. */
const machine = () => [card, ...(software ? ['Trình duyệt đang KHÔNG dùng card đồ họa: hãy bật "tăng tốc phần cứng" trong cài đặt trình duyệt.'] : [])];
/** The same figures in the menu, as they were when play stopped, with what has gone wrong since the page opened. */
function debugReport() {
  const memory = performance.memory?.usedJSHeapSize;
  $('debug').textContent = [
    perf.text || 'Chơi một lát rồi mở lại để xem số khung/giây.',
    `khựng nhất 10 giây vừa chơi ${Math.round(Math.max(0, ...perf.recent))} ms · ${perf.stalls} lần khựng quá 0,1 giây từ lúc mở`,
    `cửa sổ ${canvas.width}×${canvas.height}${memory ? ` · bộ nhớ ${Math.round(memory / 1048576)} MB` : ''}`,
    ...machine(),
    reported.size ? `lỗi: ${[...reported].slice(-3).join(' | ')}` : 'không có lỗi nào',
  ].join('\n');
}

// an error must not end the game: three asks for the next frame only after this one returns
let failed = 0, reported = new Set();
function tick() {
  const real = Math.min(clock.getDelta(), 1 / 20);
  if (!paused) {
    const from = performance.now();
    renderer.info.reset();
    frame(real);
    return measure(from);
  }
  perf.last = 0;
  mixLoops(); // motors run down
  if (stale) { stale = false; composer.render(); } // resized or rebuilt behind the panel
}
renderer.setAnimationLoop(() => {
  try {
    tick();
    failed = 0;
  } catch (e) {
    if (!reported.has(String(e))) console.error(e);
    reported.add(String(e));
    // the same trouble frame after frame (the physics engine does not recover from a fault): lay the place out anew
    if (++failed === 30) load(targetName).catch((again) => { console.error(again); location.reload(); });
  }
});
// the graphics card was taken away (driver restart, out of memory): what it held is gone, so start over
canvas.addEventListener('webglcontextlost', () => {
  $('status').textContent = 'Card đồ họa vừa bị ngắt, đang tải lại...';
  $('loading').hidden = false;
  setTimeout(() => location.reload(), 2500);
});
document.body.dataset.ready = 'yes';
window.game = { get world() { return world; }, relics, gfx, adaptInfo: () => ({ full, sharp, auto }), player, camera, scene, renderer, fire: () => (queued = true), hold: (on) => (firing = on), spell: turnTo, fuse, magic, frame, composer, pick, load, use }; // used by the end-to-end test
