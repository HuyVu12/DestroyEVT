// The ground as a grid of heights: a blast digs it out, the physics stands on the same heights, and the dirt that flies out stays lying.
// A map that draws its own ground (roads, pavements) has that drawing cut away where the ground is dug (`cut`), and only the dug cells are
// drawn here; a map with `full` set is drawn here entirely.
import * as THREE from 'three';

export const CELL = 0.4, HALF = 80, N = (HALF * 2) / CELL; // 160 m square
const CHUNK = 40, CHUNKS = N / CHUNK; // 16 m chunks
const DEEPEST = 2.4;
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

// one texel per cell, read by the materials of what a map draws itself: 255 dug by a blast, 128 lower than the flat land from the start
const mask = new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat, THREE.UnsignedByteType);
mask.needsUpdate = true;
const uniforms = { uDug: { value: mask } };

/**
 * Lets holes show through a flat ground material: nothing of it is drawn over a dug cell, or over low ground.
 * `dugOnly` is for things that stand on the ground, low or not: they only go where a blast has been.
 */
export function cut(material, dugOnly = false) {
  if (material.userData.cut) return material;
  material.userData.cut = true;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    sh.uniforms.uDug = uniforms.uDug;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundAt;')
      .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_INSTANCING
vGroundAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
vGroundAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDug;\nvarying vec3 vGroundAt;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (abs(vGroundAt.x) < ${HALF.toFixed(1)} && abs(vGroundAt.z) < ${HALF.toFixed(1)} && texture2D(uDug, (vGroundAt.xz + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}).r > ${dugOnly ? '0.75' : '0.25'}) discard;`);
  };
  material.customProgramCacheKey = () => key.call(material) + (dugOnly ? '-dug' : '-cut');
  return material;
}

/** Grain of soil and pebbles, multiplied over the colours of the dug ground. */
let grain = null;
function soil() {
  if (grain) return grain;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const l = 120 + Math.random() * 135, r = Math.random() < 0.05 ? 3 + Math.random() * 6 : 0.6 + Math.random() * 2.2;
    const x = Math.random() * 256, y = Math.random() * 256;
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.beginPath();
      g.ellipse(x + dx, y + dy, r, r * 0.75, i, 0, 7);
      g.fill();
    }
  }
  grain = new THREE.CanvasTexture(c);
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.anisotropy = 4;
  return grain;
}

/** Bare ground where a map says nothing of its own. */
const PLAIN = () => ({ material: new THREE.MeshStandardMaterial({ color: 0x7a7266, roughness: 0.95, map: soil() }), uv: (x, z) => [x / 3, z / 3], tone: 0x7a7266 });

/** The ground's own material, breaking up into soil (the vertex colour, grained) where `torn` says so. */
function broken(top) {
  const m = top.clone();
  m.userData = {};
  m.polygonOffset = false;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSoil = { value: soil() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float torn;\nattribute vec3 color;\nvarying float vTorn;\nvarying vec3 vSoil;\nvarying vec2 vSoilAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTorn = torn; vSoil = color; vSoilAt = position.xz / 1.7 + position.y * 0.35;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSoil;\nvarying float vTorn;\nvarying vec3 vSoil;\nvarying vec2 vSoilAt;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vSoil * texture2D(uSoil, vSoilAt).rgb * 1.5, vTorn);');
  };
  m.customProgramCacheKey = () => 'torn-ground';
  return m;
}

const SOIL = new THREE.Color(0x6b4a2f), DEEP = new THREE.Color(0x3b2a1d), STONE = new THREE.Color(0x7d766b);
const noise = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };

export class Terrain {
  /**
   * `base(x, z)`: height before any digging. `surfaces`: what lies on top, each `{ material, uv(x, z), tone }`, the material being the very
   * one the flat ground is drawn with, so an edge does not show; `which(x, z)` picks among them. `tint`: `{ at(x, z, height), colour }`,
 * where `at` says how much (0..1) bare earth or rock of that colour shows through, fading in from corner to corner.
   */
  constructor(group, world, RAPIER, groups, { base = () => 0, surfaces = [PLAIN()], which = () => 0, full = false, tint = null } = {}) {
    this.tint = tint && { at: tint.at, colour: new THREE.Color(tint.colour) };
    this.group = group; this.world = world; this.RAPIER = RAPIER; this.groups = groups;
    this.surfaces = surfaces; this.which = which; this.full = full;
    const S = N + 1;
    this.base = new Float32Array(S * S);
    this.delta = new Float32Array(S * S);
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) this.base[i * S + j] = base(-HALF + j * CELL, -HALF + i * CELL); // i runs along z
    mask.image.data.fill(0);
    // a river bed is drawn here from the start
    this.open = new Uint8Array(N * N);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const k = i * S + j, B = this.base;
      if (Math.min(B[k], B[k + 1], B[k + S], B[k + S + 1]) < -0.012) { this.open[i * N + j] = 1; mask.image.data[i * N + j] = 128; }
    }
    mask.needsUpdate = true;
    this.materials = surfaces.map((s) => broken(s.material));
    this.chunks = Array.from({ length: CHUNKS * CHUNKS }, () => ({ collider: null, mesh: null }));
    this.dirty = new Set(this.chunks.keys());
    // flat ground goes on past the edge of the grid
    for (const [x, z, w, d] of [[0, HALF + 60, 200, 60], [0, -HALF - 60, 200, 60], [HALF + 60, 0, 60, HALF], [-HALF - 60, 0, 60, HALF]])
      world.createCollider(RAPIER.ColliderDesc.cuboid(w, 0.5, d).setTranslation(x, -0.5, z).setFriction(0.9).setCollisionGroups(groups));
    this.flush();
  }

  sample(array, x, z) {
    const u = clamp((x + HALF) / CELL, 0, N - 1e-4), v = clamp((z + HALF) / CELL, 0, N - 1e-4), j = Math.floor(u), i = Math.floor(v), a = u - j, b = v - i, S = N + 1;
    return (array[i * S + j] * (1 - a) + array[i * S + j + 1] * a) * (1 - b) + (array[(i + 1) * S + j] * (1 - a) + array[(i + 1) * S + j + 1] * a) * b;
  }

  /** How far the ground here has been dug out (below zero) or heaped up. */
  dug(x, z) { return Math.abs(x) < HALF && Math.abs(z) < HALF ? this.sample(this.delta, x, z) : 0; }

  height(x, z) { return Math.abs(x) < HALF && Math.abs(z) < HALF ? this.sample(this.base, x, z) + this.sample(this.delta, x, z) : 0; }

  /** Colour of what lies on top here. */
  surface(x, z) { return this.surfaces[this.which(x, z)].tone; }

  /** A crater of `radius` metres and `depth` at its middle, with the spoil heaped round it. */
  dig(x, z, radius, depth) {
    const S = N + 1, reach = radius * 1.6, phase = Math.random() * 7;
    const j0 = Math.max(1, Math.floor((x - reach + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((x + reach + HALF) / CELL));
    const i0 = Math.max(1, Math.floor((z - reach + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((z + reach + HALF) / CELL));
    if (j0 > j1 || i0 > i1) return;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const dx = -HALF + j * CELL - x, dz = -HALF + i * CELL - z, turn = Math.atan2(dz, dx);
      const ragged = 1 + 0.14 * Math.sin(turn * 3 + phase) + 0.09 * Math.sin(turn * 7 - phase * 2) + (noise(i, j) - 0.5) * 0.18;
      const t = Math.hypot(dx, dz) / (radius * ragged), k = i * S + j, old = this.delta[k];
      if (t < 1) {
        const bowl = -depth * Math.pow(1 - t * t, 1.15) * (0.95 + 0.1 * noise(j, i));
        // the first blast sets the depth; more on the same spot go on digging, a little
        this.delta[k] = Math.max(-DEEPEST, old < -0.08 ? Math.min(old, bowl) + bowl * 0.22 : Math.min(old, 0) + bowl);
      } else if (t < 1.6 && old >= 0) {
        this.delta[k] = Math.min(0.4, Math.max(old, depth * 0.22 * Math.sin(((t - 1) / 0.6) * Math.PI) * (0.6 + 0.8 * noise(i + 3, j))));
      }
    }
    // cells touching what changed, then the chunks holding them
    const data = mask.image.data, D = this.delta;
    for (let i = i0 - 1; i <= i1; i++) for (let j = j0 - 1; j <= j1; j++) {
      const k = i * S + j;
      data[i * N + j] = Math.max(Math.abs(D[k]), Math.abs(D[k + 1]), Math.abs(D[k + S]), Math.abs(D[k + S + 1])) > 0.012 ? 255 : this.open[i * N + j] ? 128 : 0;
    }
    mask.needsUpdate = true;
    for (let a = Math.floor((i0 - 1) / CHUNK); a <= Math.floor(i1 / CHUNK); a++) for (let b = Math.floor((j0 - 1) / CHUNK); b <= Math.floor(j1 / CHUNK); b++)
      if (a >= 0 && b >= 0 && a < CHUNKS && b < CHUNKS) this.dirty.add(a * CHUNKS + b);
  }

  /** Rebuild what changed: once a frame at most. */
  flush() {
    for (const id of this.dirty) {
      const chunk = this.chunks[id], ci = Math.floor(id / CHUNKS) * CHUNK, cj = (id % CHUNKS) * CHUNK;
      this.collide(chunk, ci, cj);
      this.draw(chunk, ci, cj);
    }
    this.dirty.clear();
  }

  collide(chunk, ci, cj) {
    const S = N + 1, n = CHUNK + 1, heights = new Float32Array(n * n);
    // column by column: rows run along z, columns along x
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (ci + i) * S + cj + j; heights[j * n + i] = this.base[k] + this.delta[k]; }
    if (chunk.collider) this.world.removeCollider(chunk.collider, false);
    const size = CHUNK * CELL;
    chunk.collider = this.world.createCollider(this.RAPIER.ColliderDesc.heightfield(CHUNK, CHUNK, heights, { x: size, y: 1, z: size })
      .setTranslation(-HALF + cj * CELL + size / 2, 0, -HALF + ci * CELL + size / 2).setFriction(0.9).setCollisionGroups(this.groups));
  }

  draw(chunk, ci, cj) {
    const S = N + 1, at = [], colour = [], torn = [], uv = [], seen = new Map(), lists = this.surfaces.map(() => []), c = new THREE.Color();
    const vertex = (i, j, kind) => {
      const k = i * S + j, key = k * this.surfaces.length + kind;
      let v = seen.get(key);
      if (v !== undefined) return v;
      v = seen.size;
      seen.set(key, v);
      // on the rim of what is drawn here the ground must meet the flat drawing exactly, or a crack shows
      const m = mask.image.data, edge = !this.full && !(m[(i - 1) * N + j - 1] && m[(i - 1) * N + j] && m[i * N + j - 1] && m[i * N + j]);
      const x = -HALF + j * CELL, z = -HALF + i * CELL, d = edge ? 0 : this.delta[k], grit = noise(i * 3, j * 5);
      // the soil sits a little off the grid
      const rough = d < -0.05 ? 0.14 : 0;
      at.push(x + (noise(j, i + 9) - 0.5) * rough, this.base[k] + d + (noise(i, j + 7) - 0.5) * rough * 0.8, z + (noise(i + 5, j) - 0.5) * rough);
      uv.push(...this.surfaces[kind].uv(x, z));
      c.copy(SOIL).lerp(DEEP, smooth(-d, 0.35, 1.4)).multiplyScalar(0.8 + 0.4 * grit);
      if (grit > 0.93) c.copy(STONE);
      const bare = this.tint ? this.tint.at(x, z, this.base[k]) : 0;
      if (bare > 0 && Math.abs(d) < 0.02) c.copy(this.tint.colour).multiplyScalar(0.85 + 0.3 * grit);
      colour.push(c.r, c.g, c.b);
      // the top keeps what lay there, breaking up into soil going down or where spoil lies on it
      torn.push(Math.max(bare, d < 0 ? smooth(-d + (grit - 0.5) * 0.14, 0.05, 0.24) : smooth(d + (grit - 0.5) * 0.1, 0.02, 0.16)));
      return v;
    };
    // untouched land is drawn four cells at a time: its heights are flat between those points anyway
    let step = this.full ? 4 : 1;
    if (step > 1) for (let i = ci; i < ci + CHUNK && step > 1; i++) for (let j = cj; j < cj + CHUNK; j++) if (mask.image.data[i * N + j]) { step = 1; break; }
    for (let i = ci; i < ci + CHUNK; i += step) for (let j = cj; j < cj + CHUNK; j += step) {
      if (!this.full && !mask.image.data[i * N + j]) continue;
      const kind = this.which(-HALF + (j + step / 2) * CELL, -HALF + (i + step / 2) * CELL);
      const a = vertex(i, j, kind), b = vertex(i, j + step, kind), d = vertex(i + step, j, kind), e = vertex(i + step, j + step, kind);
      lists[kind].push(a, d, b, b, d, e);
    }
    if (chunk.mesh) { this.group.remove(chunk.mesh); chunk.mesh.geometry.dispose(); chunk.mesh = null; }
    if (!seen.size) return;
    const g = new THREE.BufferGeometry(), index = [];
    lists.forEach((list, kind) => { if (list.length) { g.addGroup(index.length, list.length, kind); for (const v of list) index.push(v); } });
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
    g.setAttribute('torn', new THREE.Float32BufferAttribute(torn, 1));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    // untouched ground takes its slope from the heights, so chunks shade alike where they meet
    const normal = g.attributes.normal, H = (i, j) => this.base[i * S + j] + this.delta[i * S + j], n = new THREE.Vector3();
    for (const [key, v] of seen) {
      const k = Math.floor(key / this.surfaces.length), i = Math.floor(k / S), j = k % S;
      if (Math.abs(this.delta[k]) > 0.012) continue;
      const i0 = Math.max(0, i - 2), i1 = Math.min(N, i + 2), j0 = Math.max(0, j - 2), j1 = Math.min(N, j + 2);
      n.set((H(i, j0) - H(i, j1)) / ((j1 - j0) * CELL), 1, (H(i0, j) - H(i1, j)) / ((i1 - i0) * CELL)).normalize();
      normal.setXYZ(v, n.x, n.y, n.z);
    }
    chunk.mesh = new THREE.Mesh(g, this.materials);
    chunk.mesh.receiveShadow = true;
    this.group.add(chunk.mesh);
  }

  dispose() {
    for (const chunk of this.chunks) if (chunk.mesh) { this.group.remove(chunk.mesh); chunk.mesh.geometry.dispose(); }
    for (const m of this.materials) m.dispose();
    mask.image.data.fill(0);
    mask.needsUpdate = true;
  }
}

const MOST = 700; // clods of earth lying about or in the air; the oldest are used again

/** Earth and stones thrown out of a crater: they fly, bounce once and stay where they come down. */
export class Clods {
  constructor(group) {
    const lump = new THREE.IcosahedronGeometry(1, 0), p = lump.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.6 + 0.7 * noise(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 31)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); }
    lump.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(lump, new THREE.MeshStandardMaterial({ roughness: 0.97, map: soil() }), MOST);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.list = [];
    this.next = 0;
    this.flying = new Set();
    this.time = 0;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    group.add(this.mesh);
  }

  put(at, velocity, size, colour) {
    const i = this.next;
    this.next = (this.next + 1) % MOST;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.list[i] = { p: at, v: velocity, size, spin: Math.random() * 6, turn: Math.random() * 6, born: this.time };
    this.flying.add(i);
    this.mesh.setColorAt(i, this.c.set(colour).multiplyScalar(0.75 + Math.random() * 0.5));
    this.mesh.instanceColor.needsUpdate = true;
  }

  /** Dirt out of a crater of `radius` at `at`; a few pieces are of what lay on top. */
  burst(at, radius, surface) {
    const count = Math.min(130, Math.round(16 + radius * radius * 14));
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius * 0.7, up = 0.4 + Math.random() * 0.9, out = (0.8 + Math.random() * 2.4) * Math.sqrt(radius);
      const big = Math.random() < 0.08;
      this.put(
        new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.1, at.z + Math.sin(a) * r),
        new THREE.Vector3(Math.cos(a) * out, up * 5 * Math.sqrt(radius), Math.sin(a) * out),
        (big ? 0.09 + Math.random() * 0.09 : 0.025 + Math.random() * 0.055) * Math.min(1.5, 0.6 + radius * 0.3),
        Math.random() < 0.2 ? surface : Math.random() < 0.5 ? SOIL : DEEP,
      );
    }
  }

  /** `fade`: after this many seconds a lump shrinks away; 0 keeps them all. */
  update(dt, ground, fade = 0, water = null) {
    this.time += dt;
    if (fade) this.list.forEach((c, i) => {
      const left = 1 - (this.time - c.born - fade) / 0.6;
      if (left >= 1 || c.size === 0 || this.flying.has(i)) return;
      if (left <= 0) c.size = 0;
      this.mesh.setMatrixAt(i, this.m.compose(c.p, this.q.setFromEuler(this.e.set(c.spin * 0.7, c.spin, c.spin * 0.4)), this.s.setScalar(c.size * Math.max(0, left))));
      this.mesh.instanceMatrix.needsUpdate = true;
    });
    if (!this.flying.size) return;
    for (const i of this.flying) {
      const c = this.list[i];
      c.v.y -= 9.81 * dt;
      const level = water && water.level(c.p.x, c.p.z);
      if (level !== null && level !== undefined && c.p.y < level) { // under water: it drifts down
        if (!c.sunk) { c.sunk = true; water.ripple(c.p.x, c.p.z, 0.25); }
        c.v.multiplyScalar(Math.exp(-dt * 6));
        c.v.y -= 2.5 * dt;
      } else c.sunk = false;
      c.p.addScaledVector(c.v, dt);
      c.spin += dt * c.turn;
      const floor = ground(c.p.x, c.p.z) + c.size * 0.45;
      if (c.p.y <= floor && c.v.y < 0) {
        c.p.y = floor;
        if (c.v.lengthSq() > 9) { c.v.y *= -0.22; c.v.x *= 0.45; c.v.z *= 0.45; c.turn *= 0.4; }
        else this.flying.delete(i);
      }
      this.mesh.setMatrixAt(i, this.m.compose(c.p, this.q.setFromEuler(this.e.set(c.spin * 0.7, c.spin, c.spin * 0.4)), this.s.setScalar(c.size)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Where the ground was dug again, what lay on it falls in. */
  disturb(x, z, radius) {
    this.list.forEach((c, i) => {
      if (this.flying.has(i) || !c.size || Math.hypot(c.p.x - x, c.p.z - z) > radius) return;
      c.born = this.time;
      c.v.set((Math.random() - 0.5) * 2, 1 + Math.random() * 3, (Math.random() - 0.5) * 2);
      this.flying.add(i);
    });
  }
}
