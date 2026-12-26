// Rivers and ponds: water lies wherever the ground is lower than its level and joined to the rest of it, so a crater dug through a bank
// fills up. Rings run out from whatever falls in, and what is lighter than water floats (destruction.js asks `level`).
import * as THREE from 'three';
import { HALF, CELL, N } from './terrain.js';

const CHUNK = 40, CHUNKS = N / CHUNK;
const RINGS = 40, FLOW = 14; // cells that fill per frame

/** Small waves as a slope map that repeats. */
function waves() {
  const S = 128, data = new Uint8Array(S * S * 4), TAU = Math.PI * 2;
  const height = (x, y) => [[1, 2, 1], [3, -1, 0.6], [-2, 5, 0.3], [6, 3, 0.18], [-7, -4, 0.14]].reduce((s, [a, b, k]) => s + Math.sin(((a * x + b * y) / S) * TAU + a * 1.7) * k, 0);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = new THREE.Vector3(height(x - 1, y) - height(x + 1, y), height(x, y - 1) - height(x, y + 1), 1.6).normalize(), i = (y * S + x) * 4;
    data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], i);
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export class Water {
  /** `bodies`: each `{ level, seeds: [[x, z]] }`; the seeds say where its water is. `terrain` gives the heights. */
  constructor(group, terrain, bodies) {
    this.group = group; this.terrain = terrain; this.bodies = bodies;
    this.wet = new Uint8Array(N * N); // which body fills each cell, plus one
    this.pending = [];
    this.dirty = new Set();
    this.time = 0;
    this.normal = waves();
    this.material = new THREE.MeshStandardMaterial({ color: 0x35584c, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.8, depthWrite: false, normalMap: this.normal, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 1.4 });
    this.meshes = Array(CHUNKS * CHUNKS).fill(null);
    bodies.forEach((body, b) => {
      for (const [x, z] of body.seeds) this.pending.push([this.cell(x, z), b + 1]);
    });
    this.spread(Infinity);
    this.rebuild();
    // rings on the surface
    const ring = new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: RINGS }, () => {
      const mesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xdfeee8, transparent: true, depthWrite: false }));
      mesh.visible = false;
      group.add(mesh);
      return { mesh, age: 0, life: 0, size: 1 };
    });
    this.next = 0;
  }

  cell(x, z) {
    const j = Math.floor((x + HALF) / CELL), i = Math.floor((z + HALF) / CELL);
    return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 ? -1 : i * N + j;
  }

  /** Height of the water at this spot, or null where it is dry. */
  level(x, z) {
    const k = this.cell(x, z), b = k < 0 ? 0 : this.wet[k];
    return b ? this.bodies[b - 1].level : null;
  }

  /** Where the way from `from` to `to` goes into water, or null. */
  cross(from, to) {
    for (const [b, body] of this.bodies.entries()) {
      if (!(from.y > body.level && to.y <= body.level)) continue;
      const at = from.clone().lerp(to, (from.y - body.level) / (from.y - to.y)), k = this.cell(at.x, at.z);
      if (k >= 0 && this.wet[k] === b + 1) return at;
    }
    return null;
  }

  low(k, b) {
    const i = Math.floor(k / N), j = k % N;
    return this.terrain.height(-HALF + (j + 0.5) * CELL, -HALF + (i + 0.5) * CELL) < this.bodies[b - 1].level - 0.02;
  }

  /** Let waiting cells fill, `most` of them: each then offers its neighbours. */
  spread(most) {
    let filled = 0, head = 0;
    const list = this.pending;
    while (head < list.length && filled < most) {
      const [k, b] = list[head++];
      if (k < 0 || this.wet[k] || !this.low(k, b)) continue;
      this.wet[k] = b;
      filled++;
      this.mark(k);
      const i = Math.floor(k / N), j = k % N;
      if (i > 1) list.push([k - N, b]);
      if (i < N - 2) list.push([k + N, b]);
      if (j > 1) list.push([k - 1, b]);
      if (j < N - 2) list.push([k + 1, b]);
    }
    list.splice(0, head);
  }

  mark(k) {
    const i = Math.floor(k / N), j = k % N;
    for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) this.dirty.add(Math.floor((i + di) / CHUNK) * CHUNKS + Math.floor((j + dj) / CHUNK));
  }

  /** The ground changed round (x, z): water next to it may run in. */
  disturb(x, z, radius) {
    const reach = Math.ceil(radius / CELL) + 2, c = this.cell(x, z);
    if (c < 0) return;
    const ci = Math.floor(c / N), cj = c % N;
    for (let i = Math.max(1, ci - reach); i < Math.min(N - 1, ci + reach); i++)
      for (let j = Math.max(1, cj - reach); j < Math.min(N - 1, cj + reach); j++) {
        const k = i * N + j, b = this.wet[k];
        if (b) this.pending.push([k - 1, b], [k + 1, b], [k - N, b], [k + N, b]);
      }
  }

  /** One quad for every run of wet cells in a row (and a cell beyond, under the bank). */
  rebuild() {
    for (const id of this.dirty) {
      const ci = Math.floor(id / CHUNKS) * CHUNK, cj = (id % CHUNKS) * CHUNK, at = [], uv = [], index = [], w = this.wet;
      for (let i = Math.max(1, ci); i < Math.min(N - 1, ci + CHUNK); i++) {
        let from = -1, body = 0;
        for (let j = cj; j <= cj + CHUNK; j++) {
          const k = i * N + j, b = j < cj + CHUNK && j > 0 && j < N - 1 ? w[k] || w[k - 1] || w[k + 1] || w[k - N] || w[k + N] : 0;
          if (b === body) continue;
          if (body) {
            const x0 = -HALF + from * CELL, x1 = -HALF + j * CELL, z0 = -HALF + i * CELL, z1 = z0 + CELL, y = this.bodies[body - 1].level, v = at.length / 3;
            at.push(x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1);
            uv.push(x0 / 3, z0 / 3, x1 / 3, z0 / 3, x0 / 3, z1 / 3, x1 / 3, z1 / 3);
            index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
          }
          body = b;
          from = j;
        }
      }
      let mesh = this.meshes[id];
      if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); mesh = this.meshes[id] = null; }
      if (!index.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, n) => (n % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      mesh = this.meshes[id] = new THREE.Mesh(g, this.material);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.dirty.clear();
  }

  /** Rings spreading from a spot: `size` 1 for a brick falling in. */
  ripple(x, z, size = 1) {
    const level = this.level(x, z);
    if (level === null) return;
    for (let n = 0; n < (size > 2 ? 4 : size > 0.7 ? 2 : 1); n++) {
      const r = this.rings[this.next];
      this.next = (this.next + 1) % RINGS;
      r.age = -n * 0.22; r.life = 1.1 + size * 0.35; r.size = size;
      r.mesh.position.set(x, level + 0.012, z);
      r.mesh.visible = false;
    }
  }

  update(dt) {
    this.time += dt;
    this.normal.offset.set(this.time * 0.035, this.time * 0.022);
    if (this.pending.length) this.spread(FLOW);
    if (this.dirty.size) this.rebuild();
    for (const r of this.rings) {
      if (!r.life) continue;
      r.age += dt;
      if (r.age < 0) continue;
      const k = r.age / r.life;
      if (k >= 1) { r.life = 0; r.mesh.visible = false; continue; }
      r.mesh.visible = true;
      r.mesh.scale.setScalar(0.15 + r.size * 2.2 * Math.sqrt(k));
      r.mesh.material.opacity = 0.55 * (1 - k);
    }
  }

  dispose() {
    for (const mesh of this.meshes) if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); }
    for (const r of this.rings) { this.group.remove(r.mesh); r.mesh.material.dispose(); }
    this.rings[0].mesh.geometry.dispose(); // shared by all of them
    this.material.dispose();
    this.normal.dispose();
  }
}
