// People: Microsoft Rocketbox avatars (MIT, see assets/people/LICENSE.md), packed by tools/assets/people.py. Every person has a near and
// a far mesh and the bone matrices of each frame of walking, running, standing and sitting on a motorbike; the vertex shader poses them,
// so all who look alike are one draw per level of detail.
import * as THREE from 'three';

/** Colours of what is worn on the head. */
export const PALETTE = {
  helmet: [0xf1eee6, 0xc0392b, 0x2471a3, 0xf4b8c8, 0x25282d, 0xe9c46a],
  hat: [0xd8b56a, 0xc9a25c, 0xb08a4e],
};
/** What can be worn on the head. */
export const HAT = { none: 0, cone: 1, helmet: 2 };
const SPAN = 2.5; // positions are stored as fractions of this many metres

let loading = null;
/** Loads once. The result is `{ people }`, one entry per look. */
export function loadPeople(base = 'assets/people/') {
  return (loading ??= load(base).catch((e) => { loading = null; throw e; }));
}

async function load(base) {
  const data = await (await fetch(base + 'people.bin')).arrayBuffer();
  const length = new DataView(data).getUint32(0, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
  const bytes = ([at, size], Type) => new Type(data.slice(4 + length + at, 4 + length + at + size));
  const pictures = new THREE.TextureLoader();
  const people = await Promise.all(header.people.map(async (p) => {
    const picture = await pictures.loadAsync(base + p.picture);
    picture.flipY = false;
    picture.colorSpace = THREE.SRGBColorSpace;
    picture.anisotropy = 4;
    const matrices = bytes(p.matrices, Float32Array);
    const bones = new THREE.DataTexture(matrices, p.bones * 3, p.frames, THREE.RGBAFormat, THREE.FloatType);
    bones.needsUpdate = true;
    const near = geometryOf(p.near, bytes), far = geometryOf(p.far, bytes);
    const head = headOf(near, p.headSlot);
    return { near: withHats(near, p.headSlot, head, 14), far: withHats(far, p.headSlot, head, 7), material: materialOf(picture, bones), walk: p.walk, run: p.run, height: p.height };
  }));
  return { people };
}

function geometryOf(mesh, bytes) {
  return {
    position: bytes(mesh.position, Int16Array), normal: bytes(mesh.normal, Int8Array), uv: bytes(mesh.uv, Uint16Array),
    joint: bytes(mesh.joint, Uint8Array), weight: bytes(mesh.weight, Uint8Array), index: bytes(mesh.index, Uint16Array),
  };
}

/** The top of the head as it is bound: centre, half widths and height, for hats to sit on. */
function headOf({ position, joint, weight }, slot) {
  const at = [];
  let top = -Infinity;
  for (let i = 0; i < position.length / 3; i++) {
    if (joint[i * 4] !== slot || weight[i * 4] < 128) continue;
    const v = [0, 1, 2].map((k) => (position[i * 3 + k] / 32767) * SPAN);
    at.push(v);
    top = Math.max(top, v[1]);
  }
  const cap = at.filter((v) => v[1] > top - 0.1), range = (k) => [Math.min(...cap.map((v) => v[k])), Math.max(...cap.map((v) => v[k]))];
  const [x0, x1] = range(0), [z0, z1] = range(2);
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2, top };
}

/** The body with a conical hat and a helmet on its head; `kit` tells which vertices are which, so the one not worn can be hidden. */
function withHats(body, slot, head, segments) {
  const cone = new THREE.LatheGeometry([[0.25, 0], [0.19, 0.04], [0.12, 0.09], [0.05, 0.14], [0.001, 0.17]].map(([r, y]) => new THREE.Vector2(r, y)), segments)
    .translate(head.x, head.top - 0.075, head.z);
  const helmet = new THREE.SphereGeometry(1, segments, Math.ceil(segments / 2), 0, Math.PI * 2, 0, Math.PI * 0.56)
    .scale(Math.max(head.rx, 0.085) * 1.18, 0.135, Math.max(head.rz, 0.1) * 1.18).translate(head.x, head.top - 0.095, head.z);
  const parts = [cone, helmet];
  const vertices = body.position.length / 3 + parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const position = new Int16Array(vertices * 3), normal = new Int8Array(vertices * 4), uv = new Uint16Array(vertices * 2);
  const joint = new Uint8Array(vertices * 4), weight = new Uint8Array(vertices * 4), kit = new Uint8Array(vertices);
  const index = [...body.index];
  position.set(body.position); normal.set(body.normal); uv.set(body.uv); joint.set(body.joint); weight.set(body.weight);
  let v = body.position.length / 3;
  parts.forEach((g, part) => {
    for (const i of g.index.array) index.push(v + i);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++, v++) {
      position.set([p.getX(i), p.getY(i), p.getZ(i)].map((c) => Math.round((c / SPAN) * 32767)), v * 3);
      normal.set([n.getX(i), n.getY(i), n.getZ(i)].map((c) => Math.round(c * 127)), v * 4);
      joint[v * 4] = slot; weight[v * 4] = 255; kit[v] = part + 1;
    }
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3, true));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  out.setAttribute('joint', new THREE.BufferAttribute(joint, 4));
  out.setAttribute('weight', new THREE.BufferAttribute(weight, 4, true));
  out.setAttribute('kit', new THREE.BufferAttribute(kit, 1));
  out.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
  return out;
}

// aPose: the two frames to blend and how far between them. aHat: which hat (0 none) and its colour.
const VERT_HEAD = `
uniform highp sampler2D uBones;
attribute vec4 joint;
attribute vec4 weight;
attribute float kit;
attribute vec4 aPose;
attribute vec4 aHat;
varying float vKit;
varying vec3 vHat;
`;
const VERT_BODY = `
vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
int f0 = int(aPose.x + 0.5), f1 = int(aPose.y + 0.5);
for (int k = 0; k < 4; k++) {
  float w = weight[k];
  if (w <= 0.0) continue;
  int c = int(joint[k] + 0.5) * 3;
  r0 += w * mix(texelFetch(uBones, ivec2(c, f0), 0), texelFetch(uBones, ivec2(c, f1), 0), aPose.z);
  r1 += w * mix(texelFetch(uBones, ivec2(c + 1, f0), 0), texelFetch(uBones, ivec2(c + 1, f1), 0), aPose.z);
  r2 += w * mix(texelFetch(uBones, ivec2(c + 2, f0), 0), texelFetch(uBones, ivec2(c + 2, f1), 0), aPose.z);
}
vec4 p = vec4(position * ${SPAN.toFixed(1)}, 1.0), n = vec4(normal.xyz, 0.0);
vec3 transformed = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
vec3 objectNormal = vec3(dot(r0, n), dot(r1, n), dot(r2, n));
vKit = kit; vHat = aHat.yzw;
if (kit > 0.5 && abs(kit - aHat.x) > 0.5) transformed = vec3(0.0);
`;

function materialOf(map, bones) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, alphaTest: 0.4, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'people-4';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBones = { value: bones };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <beginnormal_vertex>', VERT_BODY)
      .replace('#include <begin_vertex>', '');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKit;\nvarying vec3 vHat;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vKit > 0.5) diffuseColor = vec4(vHat, 1.0);');
  };
  return m;
}

/** What one person looks like: which look, and what is on their head. */
export function person({ who, hat = HAT.none, colour = 0xffffff }) {
  const c = new THREE.Color(colour);
  return { who, hat: [hat, c.r, c.g, c.b] };
}

/**
 * People drawn with one instanced mesh per look and level of detail. `add` takes a matrix, a person, whether they are far, and how they
 * move: a walk phase with a swing (0 standing, below 0.6 walking, above running) or `sit` for a rider. `begin` and `end` bracket each frame.
 */
export function crowd(group, { people }, capacity) {
  const looks = people.map((look) => ['near', 'far'].map((level) => {
    const geo = look[level].clone();
    const attr = (name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      geo.setAttribute(name, a);
      return a;
    };
    const l = { pose: attr('aPose'), hat: attr('aHat'), n: 0 };
    l.mesh = new THREE.InstancedMesh(geo, look.material, capacity);
    l.mesh.count = 0;
    l.mesh.visible = false;
    l.mesh.frustumCulled = false;
    l.mesh.receiveShadow = true;
    group.add(l.mesh);
    return l;
  }));
  return {
    count: people.length,
    begin() { for (const pair of looks) for (const l of pair) l.n = 0; },
    add(matrix, p, far, phase = 0, amp = 0, sit = false) {
      const look = people[p.who], l = looks[p.who][far ? 1 : 0];
      if (l.n >= capacity) return;
      const i = l.n++;
      l.mesh.setMatrixAt(i, matrix);
      // frames are laid out: walking, running, standing, sitting
      let a = look.walk + look.run, b = a, t = 0;
      if (sit) a = b = a + 1;
      else if (amp > 0.01) {
        const running = amp > 0.6, count = running ? look.run : look.walk, first = running ? look.walk : 0;
        const f = ((((phase / (Math.PI * 2)) % 1) + 1) % 1) * count, k = Math.floor(f) % count;
        a = first + k; b = first + ((k + 1) % count); t = f - Math.floor(f);
      }
      l.pose.array.set([a, b, t, 0], i * 4);
      l.hat.array.set(p.hat, i * 4);
    },
    end() {
      for (const pair of looks) for (const l of pair) {
        l.mesh.count = l.n;
        l.mesh.visible = l.n > 0;
        if (!l.n) continue;
        l.mesh.instanceMatrix.needsUpdate = true;
        l.pose.needsUpdate = true;
        l.hat.needsUpdate = true;
      }
    },
  };
}
