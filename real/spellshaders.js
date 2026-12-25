// Looks of the spells. Everything moves on the graphics card; the page only sets a time and a strength.
import * as THREE from 'three';

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15; }
`;
const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const make = (vertexShader, fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: NOISE + fragmentShader, uniforms: Object.fromEntries(Object.entries({ time: 0, power: 1, ...uniforms }).map(([k, value]) => [k, { value }])), ...extra });

/**
 * Black hole: light rays are followed through curved space, so the disk behind it shows above and below its shadow.
 * Drawn on a square that faces the viewer. Lengths are in radii of the hole.
 */
export const holeMaterial = (steps) => make(/* glsl */ `
  uniform float power;
  varying vec3 spot, centre;
  void main() {
    centre = modelMatrix[3].xyz;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    spot = centre + (right * position.x + up * position.y) * power * 7.2;
    gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
  }`, /* glsl */ `
  uniform float time, power;
  varying vec3 spot, centre;
  vec3 tilt(vec3 p) { p.yz = mat2(0.94, -0.34, 0.34, 0.94) * p.yz; p.xy = mat2(0.95, 0.31, -0.31, 0.95) * p.xy; return p; }
  void main() {
    vec3 v = normalize(tilt(spot - cameraPosition)), p = tilt(cameraPosition - centre) / power;
    float b = dot(p, v), far = b * b - dot(p, p) + 49.0;
    if (far < 0.0) discard;
    p += v * max(0.0, -b - sqrt(far));
    float h = dot(cross(p, v), cross(p, v)), alpha = 0.0, close = 9.0;
    vec3 light = vec3(0.0);
    for (int i = 0; i < STEPS; i++) {
      float r = length(p);
      close = min(close, r);
      if (r < 1.0) { alpha = 1.0; break; }
      if (r > 7.1 && dot(p, v) > 0.0) break;
      float ds = clamp(r * STRIDE, 0.05, 0.7);
      v -= 1.5 * h * p / pow(r, 5.0) * ds;
      vec3 q = p + v * ds;
      if (p.y * q.y < 0.0) {
        vec3 c = mix(p, q, p.y / (p.y - q.y));
        float d = length(c.xz), a = time * 7.0 * pow(d, -1.5);
        vec2 s = mat2(cos(a), -sin(a), sin(a), cos(a)) * c.xz;
        float n = fbm(vec3(s * 1.5, d * 2.0 - time * 0.6)) * 0.75 + noise(vec3(d * 9.0, 0.0, time * 0.4)) * 0.35;
        float dense = smoothstep(1.7, 2.3, d) * smoothstep(6.0, 3.0, d) * smoothstep(0.12, 0.8, n);
        float towards = dot(normalize(vec3(-c.z, 0.0, c.x)), -normalize(v)); // the side that comes at us shines brighter
        vec3 heat = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.72, 0.42), smoothstep(5.0, 2.1, d)) * (11.0 / (d * d) + 0.35);
        light += (1.0 - alpha) * dense * heat * pow(max(0.0, 1.0 + 0.55 * towards), 2.5);
        alpha += (1.0 - alpha) * dense * 0.85;
      }
      p = q;
    }
    float rim = 1.0 - alpha;
    light += rim * vec3(0.32, 0.18, 0.75) * 0.1 * smoothstep(4.5, 1.2, close);
    alpha = max(alpha, 0.5 * smoothstep(3.8, 1.3, close));
    gl_FragColor = vec4(light, alpha);
  }`, {}, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, defines: { STEPS: steps, STRIDE: steps > 50 ? '0.13' : '0.2' } });

/** Burning head of a fireball (`rock` 0) or a meteor whose crust cracks over a glowing inside (`rock` 1). */
export const headMaterial = (rock) => make(/* glsl */ `
  varying vec3 at, face, eye;
  void main() {
    at = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    face = normalize(mat3(modelMatrix) * normal);
    eye = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`, /* glsl */ `
  uniform float time, rock;
  varying vec3 at, face, eye;
  void main() {
    float edge = max(0.0, dot(normalize(face), normalize(eye)));
    float n = fbm(at * 3.2 + vec3(0.0, 0.0, time * (rock > 0.5 ? 0.3 : 5.0)));
    vec3 fire = mix(vec3(1.0, 0.16, 0.01), vec3(1.0, 0.72, 0.25), smoothstep(0.3, 0.7, n));
    float crack = 1.0 - smoothstep(0.0, 0.055, abs(n - 0.5));
    vec3 crust = vec3(0.07, 0.055, 0.05) * (0.4 + n) + fire * crack * 5.0 + vec3(1.0, 0.25, 0.04) * pow(max(0.0, 1.0 - edge), 2.5) * 2.0;
    vec3 flame = fire * (1.0 + 5.0 * edge * edge * (0.4 + n));
    gl_FragColor = vec4(rock > 0.5 ? crust : flame, 1.0);
  }`, { rock }, {});

/** The tail behind it: a cone along +z that burns away towards its end. */
export const tailMaterial = (warm) => make(/* glsl */ `
  varying vec2 at;
  varying vec3 where;
  varying float edge;
  void main() {
    at = uv; where = position;
    vec4 v = modelViewMatrix * vec4(position, 1.0);
    edge = abs(dot(normalize(normalMatrix * normal), normalize(-v.xyz)));
    gl_Position = projectionMatrix * v;
  }`, /* glsl */ `
  uniform float time;
  uniform vec3 color;
  varying vec2 at;
  varying vec3 where;
  varying float edge;
  void main() {
    float n = fbm(vec3(where.xy * 3.0, where.z * 1.3 - time * 9.0));
    float a = smoothstep(0.25 + 0.5 * at.y, 0.95, n + 0.45 * (1.0 - at.y)) * edge * edge;
    gl_FragColor = vec4(mix(color, vec3(1.0, 0.8, 0.45), (1.0 - at.y) * n) * a * 3.2, a);
  }`, { color: new THREE.Color(warm) }, { ...GLOW, side: THREE.DoubleSide });

/** Dome of pressed air or a bubble: seen only where you look along its skin. */
export const domeMaterial = (color) => make(/* glsl */ `
  varying vec3 face, eye, at;
  void main() {
    at = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    face = normalize(mat3(modelMatrix) * normal);
    eye = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`, /* glsl */ `
  uniform float time, power;
  uniform vec3 color;
  varying vec3 face, eye, at;
  void main() {
    float skin = pow(max(0.0, 1.0 - abs(dot(normalize(face), normalize(eye)))), 3.0), n = fbm(at * 4.0 + time * 0.5);
    gl_FragColor = vec4(color * (skin * (0.7 + n) + 0.035 * n) * power, 1.0);
  }`, { color: new THREE.Color(color) }, { ...GLOW, side: THREE.DoubleSide });

/** Funnel of dust: a tube whose radius grows with height and whose axis sways. */
export const funnelMaterial = () => make(/* glsl */ `
  uniform float time, wide, tall;
  varying vec3 at;
  varying float edge;
  void main() {
    float h = uv.y, a = uv.x * 6.2831853, r = wide * (0.13 + 0.95 * pow(h, 1.5)) * (1.0 + 0.09 * sin(a * 3.0 + time * 5.0 + h * 9.0));
    vec2 sway = vec2(sin(time * 1.4 + h * 4.0), cos(time * 1.1 + h * 3.4)) * h * wide * 0.32;
    vec3 p = vec3(cos(a) * r + sway.x, h * tall, sin(a) * r + sway.y);
    at = vec3(a, h, r);
    vec4 v = modelViewMatrix * vec4(p, 1.0);
    edge = abs(dot(normalize(normalMatrix * vec3(cos(a), -0.4, sin(a))), normalize(-v.xyz)));
    gl_Position = projectionMatrix * v;
  }`, /* glsl */ `
  uniform float time, power, tall;
  uniform vec3 color;
  varying vec3 at;
  varying float edge;
  void main() {
    float a = at.x + at.y * 5.0 - time * 5.5 / (0.5 + at.y);
    float n = fbm(vec3(cos(a) * 2.4, at.y * tall * 0.55 - time * 0.9, sin(a) * 2.4));
    float thick = smoothstep(0.22, 0.6, n) * smoothstep(0.0, 0.4, edge) * smoothstep(1.0, 0.72, at.y) * smoothstep(-0.02, 0.05, at.y);
    gl_FragColor = vec4(color * (0.2 + 1.15 * n), thick * 0.9 * power);
  }`, { wide: 3, tall: 14, color: new THREE.Color(0x8d8372) }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });

/** Flame climbing the wall of a tube, shaped like the funnel: tongues of fire that spin up it, hot at the rim. */
export const flameMaterial = (hex) => make(/* glsl */ `
  uniform float time, wide, tall;
  varying vec3 at;
  varying float edge;
  void main() {
    float h = uv.y, a = uv.x * 6.2831853, r = wide * (0.1 + 0.95 * pow(h, 1.4)) * (1.0 + 0.08 * sin(a * 4.0 + time * 6.0 + h * 8.0));
    vec2 sway = vec2(sin(time * 1.3 + h * 3.0), cos(time * 1.0 + h * 2.6)) * h * wide * 0.25;
    vec3 p = vec3(cos(a) * r + sway.x, h * tall, sin(a) * r + sway.y);
    at = vec3(a, h, r);
    vec4 v = modelViewMatrix * vec4(p, 1.0);
    edge = abs(dot(normalize(normalMatrix * vec3(cos(a), -0.4, sin(a))), normalize(-v.xyz)));
    gl_Position = projectionMatrix * v;
  }`, /* glsl */ `
  uniform float time, power, tall;
  uniform vec3 color;
  varying vec3 at;
  varying float edge;
  void main() {
    float a = at.x + at.y * 6.0 - time * 7.0 / (0.4 + at.y);
    float n = fbm(vec3(cos(a) * 2.2, at.y * tall * 0.6 - time * 2.4, sin(a) * 2.2));
    float tongue = smoothstep(0.26, 0.62, n) * smoothstep(0.0, 0.35, edge) * smoothstep(1.0, 0.72, at.y) * smoothstep(0.0, 0.06, at.y);
    float core = smoothstep(0.55, 0.9, n) * (1.0 - at.y * 0.6);
    vec3 fire = mix(color, vec3(1.0, 0.82, 0.25), core * 0.85); // saturated orange-red, a yellow heart where it is thickest
    gl_FragColor = vec4(fire * (0.45 + 0.9 * n) * power, tongue * power);
  }`, { wide: 3, tall: 14, color: new THREE.Color(hex) }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });

/** A churning sheet of dense cloud seen from below: dark green where it is thick, lime at the turning edges. */
export const cloudSheetMaterial = (hex) => make(/* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
  uniform float time, power;
  uniform vec3 color;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float ang = atan(p.y, p.x) + time * 0.3 * (0.4 + r);
    vec2 q = vec2(cos(ang), sin(ang)) * r;
    float n = fbm(vec3(q * 2.2, time * 0.5)) * 0.7 + fbm(vec3(q * 5.0 + 3.1, time * 1.1)) * 0.3;
    float a = smoothstep(0.4, 0.68, n) * (1.0 - smoothstep(0.62, 1.0, r));
    vec3 c = mix(color * 0.2, color, smoothstep(0.42, 0.75, n)) + vec3(0.45, 0.9, 0.2) * smoothstep(0.7, 0.92, n) * 0.35;
    gl_FragColor = vec4(c * power, a * power);
  }`, { color: new THREE.Color(hex) }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });

/** Motes that follow a path of their own: 0 spiral inwards, 1 whirl up, 2 rise slowly, 3 cold mist rolling out. */
export const moteMaterial = (mode, color, size, soft = false) => make(/* glsl */ `
  uniform float time, power, reach, tall, size, high;
  varying float fade;
  void main() {
    vec3 s = position; // three random numbers per mote
    vec3 p;
    float t;
    #if MODE == 0
      t = fract(s.x + time * (0.22 + 0.2 * s.z));
      float r = reach * pow(1.0 - t, 1.6) + 0.55, a = s.y * 6.28 + 9.0 / (r + 0.6) + time;
      p = vec3(cos(a) * r, (s.z - 0.5) * r * 0.8, sin(a) * r);
      fade = smoothstep(0.0, 0.25, t);
    #elif MODE == 1
      t = fract(s.x + time * (0.16 + 0.14 * s.z));
      float r = reach * (0.2 + 0.95 * pow(t, 1.4)) * (0.8 + 0.5 * s.z), a = s.y * 6.28 + time * 4.5 + t * 7.0;
      p = vec3(cos(a) * r, t * tall, sin(a) * r);
      fade = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.75, t);
    #elif MODE == 2
      t = fract(s.x + time * (0.05 + 0.1 * s.z));
      float r = reach * sqrt(s.z), a = s.y * 6.28 + time * 0.25;
      p = vec3(cos(a) * r, (t * 2.0 - 1.0) * reach * 0.8, sin(a) * r);
      fade = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.6, t);
    #else
      t = fract(s.x + time * (0.2 + 0.2 * s.z));
      float r = reach * (0.15 + t), a = s.y * 6.28;
      p = vec3(cos(a) * r, 0.15 + s.z * 1.1 * (0.4 + t), sin(a) * r);
      fade = smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.4, t);
    #endif
    fade *= power;
    vec4 v = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * v;
    gl_PointSize = min(high * 0.4, size * (0.5 + s.z) * high * projectionMatrix[1][1] * 0.5 / max(0.1, -v.z));
  }`, /* glsl */ `
  uniform vec3 color;
  varying float fade;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(color, a * a * fade);
  }`, { color: new THREE.Color(color), size, reach: 6, tall: 10, high: 720 }, { transparent: true, depthWrite: false, defines: { MODE: mode }, blending: soft ? THREE.NormalBlending : THREE.AdditiveBlending });

/** Lightning and beams: a band along a line of points that always faces the viewer, white hot in the middle. */
export const bandMaterial = (color) => make(/* glsl */ `
  attribute vec3 ahead;
  attribute vec2 side; // which edge, how wide
  varying float across;
  void main() {
    across = side.x;
    vec4 v = viewMatrix * vec4(position, 1.0);
    vec3 way = mat3(viewMatrix) * ahead;
    v.xyz += normalize(cross(way, v.xyz) + 1e-6) * side.x * max(side.y, -v.z * 0.004 * sign(side.y));
    gl_Position = projectionMatrix * v;
  }`, /* glsl */ `
  uniform float power, heart, soft;
  uniform vec3 color;
  varying float across;
  void main() {
    float d = abs(across);
    gl_FragColor = vec4((color * pow(max(0.0, 1.0 - d), soft) * 3.0 + vec3(heart) * smoothstep(0.16, 0.0, d)) * power, 1.0);
  }`, { color: new THREE.Color(color), heart: 9, soft: 2.2 }, { ...GLOW, side: THREE.DoubleSide });

/** Runes on two turning rings around a star, drawn once. */
export function circleTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), R = size / 2;
  g.translate(R, R);
  g.strokeStyle = g.fillStyle = '#fff';
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * R, 0, 7); g.stroke(); };
  g.shadowColor = '#fff';
  g.shadowBlur = size / 60;
  ring(0.94, 4); ring(0.9, 1.5); ring(0.74, 3); ring(0.4, 2); ring(0.36, 1);
  for (const turn of [0, Math.PI / 6, Math.PI / 3, Math.PI / 2]) {
    g.lineWidth = 1.6;
    g.beginPath();
    for (let i = 0; i <= 3; i++) g.lineTo(Math.cos(turn + (i * Math.PI * 2) / 3) * 0.74 * R, Math.sin(turn + (i * Math.PI * 2) / 3) * 0.74 * R);
    g.stroke();
  }
  // letters made of a stem and a few strokes, no real script
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const runes = (r, n, high) => {
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i / n) * Math.PI * 2);
      g.translate(0, -r * R);
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(0, -high); g.lineTo(0, high);
      for (let k = 0; k < 3; k++) { const y = (random() * 2 - 1) * high, x = (random() < 0.5 ? -1 : 1) * high * 0.7; g.moveTo(0, y); g.lineTo(x, y + (random() - 0.5) * high * 1.4); }
      g.stroke();
      g.restore();
    }
  };
  runes(0.82, 26, size * 0.027);
  runes(0.5, 12, size * 0.032);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
export const circleMaterial = (map) => new THREE.MeshBasicMaterial({ map, ...GLOW, side: THREE.DoubleSide });

/** A shaft of light: streaks pour down it, soft towards its edges. For an open cylinder that stands on 0 and is 1 tall. */
export const columnMaterial = (color) => make(/* glsl */ `
  varying vec2 vUv;
  varying float facing;
  void main() {
    vUv = uv;
    vec4 v = modelViewMatrix * vec4(position, 1.0);
    facing = abs(dot(normalize(normalMatrix * normal), normalize(v.xyz)));
    gl_Position = projectionMatrix * v;
  }`, /* glsl */ `
  uniform float time, power;
  uniform vec3 color;
  varying vec2 vUv;
  varying float facing;
  void main() {
    float a = vUv.x * 6.2831;
    float flow = fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, vUv.y * 9.0 + time * 14.0));
    float shape = pow(facing, 1.6) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
    gl_FragColor = vec4(color * (0.35 + 1.5 * flow * flow) * shape * power + vec3(0.7) * pow(facing, 12.0) * power, 1.0);
  }`, { color: new THREE.Color(color) }, { ...GLOW, side: THREE.DoubleSide });

/** A wave: deep blue at the foot, bright where the light shows through, white foam on the crest. */
export const waterMaterial = () => make(/* glsl */ `
  uniform float time;
  varying vec2 vUv;
  varying vec3 spot;
  float bump(vec2 p) { return sin(p.x * 31.0 + time * 7.0) * 0.5 + sin(p.x * 13.0 - time * 5.0 + p.y * 9.0); }
  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += bump(uv) * 0.07 * uv.y;
    p.y += bump(uv.yx) * 0.05 * uv.y + (sin(uv.x * 23.0 + time * 4.0) * 0.6 + sin(uv.x * 51.0 - time * 6.0) * 0.4) * 0.13 * uv.y * uv.y;
    spot = (modelMatrix * vec4(p, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
  }`, /* glsl */ `
  uniform float time, power;
  varying vec2 vUv;
  varying vec3 spot;
  void main() {
    float ripple = fbm(spot * vec3(1.3, 3.6, 1.3) + vec3(0.0, -time * 6.0, time * 1.5));
    float foam = smoothstep(0.7, 0.93, vUv.y + (ripple - 0.5) * 0.9) + smoothstep(0.6, 0.8, fbm(spot * vec3(4.0, 0.9, 4.0) - vec3(0.0, time * 2.0, 0.0))) * 0.3 * vUv.y + (1.0 - smoothstep(0.02, 0.16, vUv.y + (ripple - 0.5) * 0.2)) * 0.6;
    vec3 sea = mix(vec3(0.008, 0.07, 0.13), vec3(0.05, 0.42, 0.52), smoothstep(0.1, 0.85, vUv.y) + (ripple - 0.5) * 0.8);
    vec3 color = mix(sea, vec3(0.85, 0.95, 1.0), clamp(foam, 0.0, 1.0)) + pow(ripple, 5.0) * 1.2;
    float side = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    gl_FragColor = vec4(color, (0.72 + 0.25 * clamp(foam, 0.0, 1.0)) * side * power);
    #include <colorspace_fragment>
  }`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide });

/** Cracks running out from the middle, on a clear ground. */
export function crackTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), R = size / 2;
  let seed = 17;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = '#fff';
  g.lineCap = g.lineJoin = 'round';
  const run = (x, y, angle, width, length) => {
    for (let i = 0; i < length && width > 0.6; i++) {
      const nx = x + Math.cos(angle) * 11, ny = y + Math.sin(angle) * 11;
      if (Math.hypot(nx - R, ny - R) > R * 0.96) return;
      g.lineWidth = width;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny;
      angle += (random() - 0.5) * 1.5;
      width *= 0.9;
      if (random() < 0.14) run(x, y, angle + (random() < 0.5 ? -1 : 1) * (0.6 + random()), width * 0.7, length - i);
    }
  };
  for (let i = 0; i < 9; i++) run(R, R, (i / 9) * Math.PI * 2 + random() * 0.5, 11, 32);
  const fade = g.createRadialGradient(R, R, R * 0.2, R, R, R);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** Molten rock running down the flanks of a cone, thickest at the top. */
export const lavaMaterial = () => make(/* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
  uniform float time, power;
  varying vec2 vUv;
  void main() {
    float a = vUv.x * 6.2831;
    float flow = fbm(vec3(cos(a) * 4.5, sin(a) * 4.5, vUv.y * 2.4 + time * 0.8));
    float vein = smoothstep(0.1, 0.0, abs(flow - 0.52)) * smoothstep(0.0, 0.9, vUv.y + 0.25) + smoothstep(0.82, 1.0, vUv.y);
    gl_FragColor = vec4(vec3(4.0, 1.1, 0.12) * vein * power, 1.0);
  }`, {}, { ...GLOW, side: THREE.DoubleSide });
