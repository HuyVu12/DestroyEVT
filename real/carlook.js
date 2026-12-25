// What makes the car look made by a factory: tyres with tread and lettering, paint with flakes, plates and a name on the back.
import * as THREE from 'three';
import { canvas, bump } from './rocketlook.js';

const TAU = Math.PI * 2, OUTER = 0.386, HALF = 0.145;

/** Lower half of the picture is the tread, upper half the sidewall. Half the way round the tyre is the width. */
function tyre(g, W, H, relief) {
  const M = H / 2, up = relief ? '#c8c8c8' : '#7d7d7d', low = relief ? '#101010' : '#3c3c3c';
  g.fillStyle = relief ? '#8a8a8a' : '#747474'; g.fillRect(0, 0, W, H);
  // tread: ribs between long grooves, cut by slanted ones
  g.fillStyle = up; g.fillRect(0, M, W, M);
  g.fillStyle = low;
  for (const t of [0.2, 0.4, 0.6, 0.8]) g.fillRect(0, M + t * M - 6, W, 12);
  g.strokeStyle = low; g.lineCap = 'butt';
  const n = 36, step = W / n;
  for (let i = -2; i < n + 2; i++) {
    const x = i * step, line = (a, b, slant, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x, M + a * M); g.quadraticCurveTo(x + slant * 0.7, M + ((a + b) / 2) * M, x + slant, M + b * M); g.stroke(); };
    line(0, 0.2, 26, 8); line(1, 0.8, 26, 8); line(0.2, 0.34, 20, 5); line(0.8, 0.66, 20, 5);
    for (const [a, b] of [[0.04, 0.17], [0.96, 0.83], [0.44, 0.56]]) { g.save(); g.translate(step / 2, 0); line(a, b, 12, 2.4); g.restore(); } // sipes
  }
  // sidewall: canvas top is the shoulder, further down the rim
  const ring = (y, w, c) => { g.fillStyle = c; g.fillRect(0, y * M, W, w); };
  ring(0, 0.16 * M, relief ? '#a4a4a4' : '#6c6c6c');
  for (let i = 0; i < n * 2; i++) { g.fillStyle = low; g.fillRect((i * W) / (n * 2), 0.02 * M, 5, 0.12 * M); }
  ring(0.17, 4, up); ring(0.8, 5, up); ring(0.86, 3, up);
  for (let i = 0; i < 220; i++) { g.fillStyle = relief ? '#a8a8a8' : '#7a7a7a'; g.fillRect((i * W) / 220, 0.7 * M, 3, 0.07 * M); }
  g.fillStyle = relief ? '#fff' : '#d8d8d8'; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.font = `italic 900 ${0.34 * M}px "Arial Black", Arial, sans-serif`;
  g.fillText('SAO VÀNG  SPORT', W * 0.27, 0.45 * M, W * 0.44);
  g.fillStyle = relief ? '#e0e0e0' : '#9a9a9a';
  g.font = `700 ${0.17 * M}px Arial, sans-serif`;
  g.fillText('255/35 ZR 20  97Y', W * 0.68, 0.36 * M); g.fillText('TUBELESS · RADIAL · DOT 1225', W * 0.8, 0.58 * M);
}
export const tyreMaterial = () => new THREE.MeshStandardMaterial({
  vertexColors: true, color: 0xffffff, roughness: 0.88,
  map: canvas(2048, 512, (g, w, h) => tyre(g, w, h, false)), normalMap: bump(2048, 512, (g, w, h) => tyre(g, w, h, true), 2.5), normalScale: new THREE.Vector2(0.9, 0.9),
});

/** Direction of the axle: the turn about the vertical in which the wheel is narrowest. */
export function wheelOf(geometry) {
  geometry.computeBoundingBox();
  const c = geometry.boundingBox.getCenter(new THREE.Vector3()), p = geometry.attributes.position;
  let best = Infinity, turn = 0;
  for (let k = -45; k <= 45; k++) {
    const a = (k * Math.PI) / 180, x = Math.cos(a), z = Math.sin(a);
    let most = 0;
    for (let i = 0; i < p.count; i++) most = Math.max(most, Math.abs((p.getX(i) - c.x) * x + (p.getZ(i) - c.z) * z));
    if (most < best) { best = most; turn = a; }
  }
  return { c, axle: new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)) };
}
/** Lay the picture of the tyre around the triangles that belong to one of the wheels. Returns [tyres, other rubber]. */
export function wrapTyres(geometry, wheels) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2), mine = [], others = [];
  const v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), e = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const seen = ({ c, axle, ahead }) => v.map((q) => { e.subVectors(q, c); const t = e.dot(axle), x = e.dot(ahead); return { t, r: Math.hypot(x, e.y), a: Math.atan2(e.y, x) / TAU }; });
  for (const w of wheels) w.ahead = new THREE.Vector3().crossVectors(w.axle, up);
  for (let i = 0; i < p.count; i += 3) {
    v.forEach((q, k) => q.fromBufferAttribute(p, i + k));
    let corners;
    const wheel = wheels.find((w) => (corners = seen(w)).every((q) => Math.abs(q.t) < HALF + 0.02 && q.r > 0.26 && q.r < OUTER + 0.01));
    (wheel ? mine : others).push(i, i + 1, i + 2);
    if (!wheel) continue;
    n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize();
    const mid = corners.reduce((s, q) => s + q.t, 0) / 3, tread = Math.abs(n.dot(wheel.axle)) < 0.72 && corners.every((q) => q.r > 0.33), face = tread || mid > 0 ? 1 : -1;
    corners.forEach((q, k) => {
      let a = q.a - corners[0].a;
      a -= Math.round(a); // the seam lies between two triangles, never inside one
      uv[(i + k) * 2] = (corners[0].a + a) * 2 * face;
      uv[(i + k) * 2 + 1] = tread ? THREE.MathUtils.clamp((q.t / HALF) * 0.25 + 0.25, 0.003, 0.49) : 0.51 + 0.485 * THREE.MathUtils.clamp((q.r - 0.285) / (OUTER - 0.285), 0, 1);
    });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return [mine, others].map((list) => (list.length ? g.clone().setIndex(list).toNonIndexed() : null));
}

/** Metallic paint: flakes glitter under a smooth clear coat when you stand close. */
export function flakes(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlake = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlake;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q = floor( vFlake * 900.0 ); q = fract( sin( vec3( dot( q, vec3( 12.7, 31.1, 7.4 ) ), dot( q, vec3( 26.9, 18.3, 24.6 ) ), dot( q, vec3( 11.3, 27.1, 12.4 ) ) ) ) * 4375.5 ) - 0.5;
        normal = normalize( normal + q * 0.13 * smoothstep( 2.6, 0.6, vViewPosition.z ) ); }`);
  };
  material.customProgramCacheKey = () => 'flakes';
  return material;
}

/** Plate on the upper half, chrome lettering on the lower one. */
export const printMaterial = () => new THREE.MeshStandardMaterial({
  roughness: 0.32, metalness: 0.35, alphaTest: 0.5,
  map: canvas(1024, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#eef0ee'; g.fillRect(0, 0, W, 217);
    g.strokeStyle = '#15171a'; g.lineWidth = 8; g.strokeRect(14, 14, W - 28, 189);
    g.fillStyle = '#101215'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 168px "Arial Narrow", Arial, sans-serif'; g.fillText('51X-000.00', W / 2 + 20, 116, 820);
    g.fillStyle = '#b3141b'; g.beginPath(); g.arc(66, 108, 22, 0, 7); g.fill();
    for (const x of [40, W - 40]) { g.fillStyle = '#7b8086'; g.beginPath(); g.arc(x, 40, 9, 0, 7); g.fill(); }
    const shine = g.createLinearGradient(0, 300, 0, 460);
    shine.addColorStop(0, '#ffffff'); shine.addColorStop(0.5, '#9aa2aa'); shine.addColorStop(0.52, '#dfe4e8'); shine.addColorStop(1, '#b8bfc6');
    g.fillStyle = shine; g.font = '900 116px "Arial Black", Arial, sans-serif'; g.fillText('L Ạ C  H Ồ N G', W / 2, 384, 980);
  }),
});
export const PLATE = [0, 1 - 217 / 512, 1, 217 / 512];

/** Wrap a rectangle of the picture onto a surface: rays from a flat grid find it. `o`: middle, `x`: half width vector, `y`: half height vector, `dir`: way of the rays. */
export function sticker(meshes, { o, x, y, dir, rect, nx = 28, ny = 5 }) {
  const ray = new THREE.Raycaster(), pos = [], nor = [], uv = [], index = [], at = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny;
    ray.set(o.clone().addScaledVector(x, u * 2 - 1).addScaledVector(y, v * 2 - 1), dir);
    const hit = ray.intersectObjects(meshes, false)[0];
    at.push(hit ? pos.length / 3 : -1);
    if (!hit) continue;
    pos.push(...hit.point.addScaledVector(dir, -0.003).toArray());
    nor.push(...dir.clone().negate().toArray());
    uv.push(rect[0] + u * rect[2], rect[1] + v * rect[3]);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [at[j * (nx + 1) + i], at[j * (nx + 1) + i + 1], at[(j + 1) * (nx + 1) + i], at[(j + 1) * (nx + 1) + i + 1]];
    if (Math.min(a, b, c, d) >= 0) index.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
