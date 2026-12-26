// The scanned living room: real photographed surfaces, light baked with a path tracer, furniture that breaks for real.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { STRIDE, extremePoints, cells } from './meshcut.js';
import { MATERIALS } from './materials.js';
import { gfx } from './gfx.js';

const BOUNDS = { x: [-3.4, 3.4], z: [-2.6, 2.8] };
const SUN = new THREE.Vector3(-0.788, 0.545, 0.287); // same direction the light was baked with
const OUTDOORS = 1.5; // brightness of the photo behind the windows
const LIGHT_SCALE = 4 * Math.PI; // the light maps store irradiance / pi, divided by 4

// what each scan is made of: m material, mass kg, section m2 that has to crack, wall m a bullet meets. free: only its weight holds it
const THINGS = {
  metal_office_desk: { m: 'steel', mass: 55, free: true },
  classic_laptop: { m: 'electronics', mass: 3, section: 0.004, wall: 0.02, free: true },
  desk_lamp_arm_01: { m: 'steel', mass: 2, section: 0.0003, wall: 0.004, free: true },
  'potted_plant_04__pot': { m: 'ceramic', mass: 0.9, section: 0.002, wall: 0.01, free: true },
  'potted_plant_02__pot': { m: 'clay', mass: 6, section: 0.006, wall: 0.02, free: true },
  potted_plant: { m: 'plant', mass: 2, wall: 0.05, free: true },
  binder_notebook: { m: 'paper', mass: 0.7, free: true },
  mid_century_lounge_chair: { m: 'foam', mass: 22, section: 0.01, wall: 0.08, free: true },
  drawer_cabinet: { m: 'wood', mass: 38, section: 0.01, wall: 0.04, free: true },
  book_encyclopedia: { m: 'paper', mass: 0.9, free: true },
  modern_wooden_cabinet: { m: 'wood', mass: 48, section: 0.011, wall: 0.04, free: true },
  television_02: { m: 'electronics', mass: 14, section: 0.02, wall: 0.03, free: true },
  boombox: { m: 'electronics', mass: 4, section: 0.008, wall: 0.02, free: true },
  gaming_console: { m: 'electronics', mass: 3, section: 0.006, wall: 0.02, free: true },
  ceramic_vase: { m: 'ceramic', mass: 1.3, section: 0.0015, wall: 0.008, free: true },
  sofa_02: { m: 'foam', mass: 42, section: 0.02, wall: 0.15, free: true },
  modern_coffee_table: { m: 'wood', mass: 18, section: 0.007, wall: 0.04, free: true },
  modern_arm_chair: { m: 'wood', mass: 11, section: 0.004, wall: 0.06, free: true },
  cardboard_box: { m: 'paper', mass: 1.5, section: 0.0015, wall: 0.004, free: true },
  fancy_picture_frame: { m: 'wood', mass: 2, section: 0.0012, wall: 0.01, anchor: true },
  hanging_picture_frame: { m: 'wood', mass: 1.8, section: 0.0008, wall: 0.01, anchor: true },
  wall_clock: { m: 'electronics', mass: 0.8, section: 0.0015, wall: 0.01, anchor: true },
  modern_ceiling_lamp: { m: 'ceramic', mass: 1.6, section: 0.002, wall: 0.004, anchor: true },
  curtain: { m: 'fabric', mass: 1.5, wall: 0.002, anchor: true },
  rod: { m: 'steel', mass: 1, wall: 0.003, anchor: true },
};
const kindOf = (name) => THINGS[Object.keys(THINGS).find((k) => name.startsWith(k))];

const roomShade = { gone: { value: null }, empty: { value: null } };

/** Baked light replaces the ambient light; reflections are dimmed where the bake is dark. */
function bakedMaterial(source, probe, lightMap) {
  const m = source.clone(), shell = !!lightMap; // the room carries a light map, furniture has its light in the vertices
  if (shell) { m.lightMap = lightMap; m.lightMapIntensity = LIGHT_SCALE; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { probe: { value: probe }, ...(shell && roomShade) });
    let light;
    if (shell) {
      // where furniture has left, blend to the light of the empty room
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;\nattribute vec4 chart;\nvarying vec4 vChart;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vChart = chart;
        vFloor = vec2( ( position.x - ${BOUNDS.x[0].toFixed(2)} ) / ${(BOUNDS.x[1] - BOUNDS.x[0]).toFixed(2)}, ( position.z - ${BOUNDS.z[0].toFixed(2)} ) / ${(BOUNDS.z[1] - BOUNDS.z[0]).toFixed(2)} );`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;\nvarying vec4 vChart;\nuniform sampler2D gone, empty;');
      light = `vec2 spot = clamp( vLightMapUv, vChart.xy, vChart.zw );
      vec3 baked = mix( texture2D( lightMap, spot ).rgb, texture2D( empty, spot ).rgb, texture2D( gone, vFloor ).r );`;
    } else {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 baked;\ncentroid varying vec3 vBaked;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBaked = baked;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\ncentroid varying vec3 vBaked;');
      light = 'vec3 baked = vBaked * vBaked;'; // stored as a square root
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float probe;').replace('#include <lights_fragment_maps>', `
      ${light}
      baked = pow( baked, vec3( 0.72 ) ) * 0.525; // eyes adapt to the dark side of a room, a plain exposure does not; 0.1 stays 0.1
      irradiance += baked * ${LIGHT_SCALE.toFixed(4)};
      float open = clamp( dot( baked, vec3( 0.333 ) ) / probe, 0.0, 1.0 );
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * open;
        #ifdef USE_CLEARCOAT
          clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) * open;
        #endif
      #endif`);
  };
  m.customProgramCacheKey = () => 'baked' + shell;
  return m;
}

/** Copy with plain floats: the file stores packed integers that cannot hold metres. */
export function unpacked(geometry) {
  const g = new THREE.BufferGeometry().setIndex(geometry.index);
  for (const [name, a] of Object.entries(geometry.attributes)) {
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}

/** The bake is noisy along the rim of every patch of the light map: remember the inner bounds of each patch, the shader stays inside them. */
function chartBounds(g, rim) {
  const uv = g.attributes.uv1, ix = g.index.array, root = Int32Array.from({ length: uv.count }, (_, i) => i), same = new Map();
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < uv.count; i++) {
    const key = Math.round(uv.getX(i) * 8192) + ',' + Math.round(uv.getY(i) * 8192);
    if (same.has(key)) root[find(i)] = find(same.get(key)); else same.set(key, i);
  }
  for (let t = 0; t < ix.length; t += 3) { root[find(ix[t])] = find(ix[t + 1]); root[find(ix[t + 1])] = find(ix[t + 2]); }
  const charts = new Map();
  for (let i = 0; i < uv.count; i++) {
    const r = find(i), b = charts.get(r) || [1, 1, 0, 0], u = uv.getX(i), v = uv.getY(i);
    charts.set(r, [Math.min(b[0], u), Math.min(b[1], v), Math.max(b[2], u), Math.max(b[3], v)]);
  }
  const out = new Float32Array(uv.count * 4);
  for (let i = 0; i < uv.count; i++) {
    const [u0, v0, u1, v1] = charts.get(find(i)), eu = Math.min(rim, (u1 - u0) * 0.2), ev = Math.min(rim, (v1 - v0) * 0.2);
    out.set([u0 + eu, v0 + ev, u1 - eu, v1 - ev], i * 4);
  }
  g.setAttribute('chart', new THREE.BufferAttribute(out, 4));
}

/** Interleave a mesh into one solid, positions relative to its centre. */
export function solidFrom(meshes, materials) {
  const box = new THREE.Box3();
  // not expandByObject: it recomputes matrixWorld and would undo the placement of a mesh without a parent
  for (const m of meshes) box.union(new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position).applyMatrix4(m.matrixWorld));
  const centre = box.getCenter(new THREE.Vector3()), chunks = [], mat = [];
  const p = new THREE.Vector3(), normal = new THREE.Matrix3();
  for (const mesh of meshes) {
    const g = mesh.geometry, { position, normal: nor, uv, color } = g.attributes, count = g.index ? g.index.count : position.count;
    const out = new Float32Array(count * STRIDE);
    normal.getNormalMatrix(mesh.matrixWorld);
    for (let k = 0; k < count; k++) {
      const i = g.index ? g.index.getX(k) : k, o = k * STRIDE;
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(centre).toArray(out, o);
      p.fromBufferAttribute(nor, i).applyMatrix3(normal).normalize().toArray(out, o + 3);
      out[o + 6] = uv ? uv.getX(i) : 0; out[o + 7] = uv ? uv.getY(i) : 0;
      if (color) { out[o + 8] = color.getX(i); out[o + 9] = color.getY(i); out[o + 10] = color.getZ(i); }
    }
    chunks.push(out);
    let m = materials.indexOf(mesh.material);
    if (m < 0) m = materials.push(mesh.material) - 1;
    for (let t = 0; t < count / 3; t++) mat.push(m);
  }
  const data = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  chunks.reduce((at, c) => (data.set(c, at), at + c.length), 0);
  return { centre, solid: { data, mat } };
}

/** Let the driver compile every shader at once; drawing right away would wait for them one by one. */
export async function compileAhead(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); // same output format as the real passes
  renderer.setRenderTarget(target);
  const done = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await done;
  // asking a program for its inputs the first time waits for the driver: do it here, not in the middle of an explosion
  for (const p of renderer.info.programs) { p.getUniforms(); p.getAttributes(); }
  target.dispose();
}

/** On a weaker level smaller pictures are kept: they take most of the graphics memory of the room. */
async function lighter(scenes, sets, garden) {
  const weak = gfx.name === 'low', most = gfx.name === 'high' ? 0 : 512;
  if (!most) return;
  const wanted = new Map(), want = (t, size) => { if (t?.isTexture) wanted.set(t, size); };
  for (const s of scenes) s.traverse((o) => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) want(v, most); });
  for (const [set, k] of sets) for (const v of Object.values(set)) want(v, most * k * (weak ? 1 : 2));
  want(garden, weak ? 2048 : 4096);
  const done = new Map(); // several textures can share one picture
  for (const [t, size] of wanted) {
    const { image } = t, scale = size / Math.max(image.width, image.height);
    if (!(scale < 1)) continue;
    if (!done.has(image)) {
      const c = document.createElement('canvas');
      c.width = Math.round(image.width * scale); c.height = Math.round(image.height * scale);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(image, 0, 0, c.width, c.height);
      done.set(image, c);
    }
    t.image = done.get(image);
    t.needsUpdate = true;
  }
  for (const image of done.keys()) image.close?.();
}

let ready;
/** Loads once; later calls return the same room. */
export const loadRoom = (renderer, scene) => (ready ??= build(renderer, scene).catch((e) => { ready = null; throw e; }));

async function build(renderer, scene) {
  const images = new THREE.TextureLoader(), dir = 'assets/room/';
  const picture = async (file, color, repeat) => {
    const t = await images.loadAsync(dir + file);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    return t;
  };
  const surface = async (name, extra) => {
    const [map, normalMap, arm] = await Promise.all([picture(name + '_col.webp', true, true), picture(name + '_nor.webp', false, true), picture(name + '_arm.webp', false, true)]);
    return { map, normalMap, roughnessMap: arm, roughness: 1, metalness: 0, ...extra };
  };
  const lightMap = async (file) => { const t = await picture(file, true); t.flipY = false; t.channel = 1; return t; };
  const [gltf, lightRoom, lightEmpty, garden, floor, wall, rug] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dir + 'room.glb'), lightMap('light_room.webp'), lightMap('light_empty.webp'), picture('garden.webp', true),
    surface('floor'), surface('wall', { color: new THREE.Color(1.62, 1.68, 1.72), normalScale: new THREE.Vector2(0.6, 0.6) }), surface('rug', { color: new THREE.Color(1.3, 1.3, 1.3) }),
  ]);
  performance.mark('room files');
  await lighter([gltf.scene], [[floor, 2], [wall, 1], [rug, 1]], garden);
  garden.mapping = THREE.EquirectangularReflectionMapping;

  const mask = new THREE.DataTexture(new Uint8Array(68 * 54), 68, 54, THREE.RedFormat);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.unpackAlignment = 1;
  mask.needsUpdate = true;
  roomShade.gone.value = mask;
  roomShade.empty.value = lightEmpty;

  const root = gltf.scene, shell = new THREE.Group(), things = new Map(), statics = [], PROBE = 0.16;
  root.updateMatrixWorld(true);
  const plain = { floor, wall, rug }, baked = new Map();
  const bake = (m, isShell) => {
    const key = m.uuid + isShell;
    if (!baked.has(key)) {
      if (plain[m.name]) m.setValues(plain[m.name]);
      if (/picture.*glass/.test(m.name)) Object.assign(m, { map: null, metalnessMap: null, roughnessMap: null, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.08, depthWrite: false }); // the scan stores the pane as opaque
      if (m.name === 'trim') Object.assign(m, { roughness: 0.6, envMapIntensity: 0.25 }); // its hair-thin edges mirrored the bright windows as rows of dots
      if (m.name === 'curtain') m.side = THREE.DoubleSide;
      m.vertexColors = false;
      baked.set(key, bakedMaterial(m, PROBE, isShell && lightRoom));
    }
    return baked.get(key);
  };
  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));
  for (const o of meshes) {
    const name = o.parent === root ? o.name : o.parent.name; // a mesh with several materials arrives as a group
    if (/^(room|rug)/.test(name)) {
      const g = unpacked(o.geometry).applyMatrix4(o.matrixWorld);
      const flat = !g.attributes.color; // floor, walls, ceiling, rug; frames and door carry their light in the vertices
      if (!flat) {
        const c = g.attributes.color;
        // the rounded edges against the wall caught light from outside in the bake and glitter as white dots
        if (o.material.name === 'trim') for (let i = 0; i < c.count; i++) {
          const n = g.attributes.normal, straight = Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i)));
          if (straight < 0.98) for (let k = 0; k < 3; k++) c.setComponent(i, k, Math.min(c.getComponent(i, k), 0.16));
        }
        g.setAttribute('baked', c);
      }
      if (flat) chartBounds(g, 4.5 / 1024);
      const mesh = new THREE.Mesh(g, bake(o.material, flat));
      mesh.receiveShadow = true;
      mesh.castShadow = !/floor|rug/.test(name);
      shell.add(mesh);
      const pos = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < g.attributes.position.count; i++) new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).toArray(pos, i * 3);
      if (!/floor|rug/.test(name)) statics.push({ vertices: pos, indices: Uint32Array.from(g.index.array) });
      continue;
    }
    if (!things.has(name)) things.set(name, []);
    things.get(name).push(o);
  }
  // Solid blocks around the room: single walls would let sun and sky through along their edges.
  // What stops the sun reaches 2 cm into the room and is itself never drawn; what is drawn stays just behind the walls.
  const casing = new THREE.MeshBasicMaterial({ color: 0x3a3631 }), shade = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.FrontSide }); // front: what is inside the block is dark too
  const [x0, x1] = BOUNDS.x, [z0, z1] = BOUNDS.z, sill = 0.9, top = 2.35, h = 2.7, t = 0.5;
  const block = (material, ax, bx, ay, by, az, bz) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bx - ax, by - ay, bz - az), material);
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    m.castShadow = material === shade;
    shell.add(m);
  };
  for (const [m, e] of [[casing, 0.01], [shade, -0.02]]) { // e: distance from the wall
    block(m, x0 - t, x1 + t, h + e, h + t, z0 - t, z1 + t);
    block(m, x0 - t, x1 + t, -0.1, h + t, z1 + e, z1 + t);
    block(m, x0 - 0.23, x0 - e, 0, sill - 0.01, z0, z1);
    block(m, x0 - 0.23, x0 - e, top + 0.01, h + t, z0, z1);
    for (const [a, b] of [[z0, -1.76], [-0.34, 0.44], [1.86, z1]]) block(m, x0 - 0.23, x0 - e, sill, top, a, b);
  }
  block(casing, x0 - t, x1 + t, -0.1, h + t, z0 - t, z0 - 0.01);
  block(casing, x1 + 0.01, x1 + t, -0.1, h + t, z0 - t, z1 + t);
  scene.add(shell);

  const parts = [];
  for (const [name, list] of things) {
    if (name.startsWith('glass')) {
      const b = new THREE.Box3().setFromObject(list[0]), size = b.getSize(new THREE.Vector3());
      parts.push({ s: 'box', m: 'glass', p: b.getCenter(new THREE.Vector3()).toArray(), r: [0, 0, 0], size: size.toArray(), anchor: true });
      continue;
    }
    const kind = kindOf(name);
    if (!kind) { console.warn('unknown thing', name); continue; }
    const materials = [], { centre, solid } = solidFrom(list, materials), def = MATERIALS[kind.m];
    parts.push({
      s: 'mesh', name, p: centre.toArray(), r: [0, 0, 0], solid, pts: extremePoints(solid), get cells() { const c = cells(solid); Object.defineProperty(this, 'cells', { value: c }); return c; },
      baked: [...materials.map((m) => bake(m, false)), def.shardMaterial || def.material],
      loose: [...materials, def.shardMaterial || def.material], ...kind,
    });
  }

  performance.mark('room parts');
  // reflections and light for loose pieces: photograph the finished room from its middle
  const probeScene = new THREE.Scene();
  probeScene.background = garden;
  probeScene.backgroundIntensity = OUTDOORS;
  probeScene.backgroundRotation.y = TURN;
  const stand = new THREE.Group();
  for (const p of parts) if (p.solid && !/lamp|curtain|rod/.test(p.name)) stand.add(standIn(p));
  probeScene.add(shell, stand);
  await compileAhead(renderer, probeScene, new THREE.PerspectiveCamera());
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(probeScene, 0.01, 0.05, 100, { size: 256, position: new THREE.Vector3(0.4, 1.3, 0.2) });
  pmrem.dispose();
  scene.add(shell);
  stand.traverse((o) => o.isMesh && o.geometry.dispose());

  // collision shapes for things that get knocked loose: slow to work out, so do it between frames
  (async () => { for (const p of parts) if (p.solid) { await new Promise((r) => setTimeout(r, 30)); p.cells; } })();

  return {
    shell, garden, outdoors: OUTDOORS, loose: [...new Set(parts.flatMap((p) => p.loose || []))], environment: target.texture, sun: SUN, turn: TURN,
    model() {
      mask.image.data.fill(0);
      mask.needsUpdate = true;
      return {
        parts, statics, ground: false, scale: 1, spawn: { x: 2.2, z: 2.1, aimY: 0.9, aimX: -1.3, aimZ: -0.9 }, shadow: 4.6, // a floor indoors cannot be dug
        fences: [{ at: [-3.55, 1.6, 0], half: [0.12, 1.6, 2.8] }],
      };
    },
    /** Furniture moved: let the light it was blocking back onto floor and walls. */
    clear(piece) {
      const { p, pts } = piece.part, W = 68, H = 54;
      if (!pts) return; // panes let the light through anyway
      const x0 = Math.min(...pts.map((q) => q[0])) + p[0], x1 = Math.max(...pts.map((q) => q[0])) + p[0];
      const z0 = Math.min(...pts.map((q) => q[2])) + p[2], z1 = Math.max(...pts.map((q) => q[2])) + p[2];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = BOUNDS.x[0] + ((i + 0.5) / W) * (BOUNDS.x[1] - BOUNDS.x[0]), z = BOUNDS.z[0] + ((j + 0.5) / H) * (BOUNDS.z[1] - BOUNDS.z[0]);
        const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
        const k = Math.max(0, 1 - d / 0.5) * 255;
        if (k > mask.image.data[j * W + i]) mask.image.data[j * W + i] = k;
      }
      mask.needsUpdate = true;
    },
  };
}
const TURN = 0.6305 - Math.atan2(SUN.z, SUN.x); // the sun in the photo lines up with the baked sun

function standIn(part) {
  const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(part.solid.data, STRIDE);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3));
  g.setAttribute('uv', new THREE.InterleavedBufferAttribute(b, 2, 6));
  g.setAttribute('baked', new THREE.InterleavedBufferAttribute(b, 3, 8));
  let from = 0;
  part.solid.mat.forEach((m, t, all) => { if (all[t + 1] !== m) { g.addGroup(from * 3, (t + 1 - from) * 3, m); from = t + 1; } });
  const mesh = new THREE.Mesh(g, part.baked);
  mesh.position.set(...part.p);
  return mesh;
}
