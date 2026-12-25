// The standing parts of a woken building, welded into one mesh per material.
// Thousands of parts are then a handful of draws instead of thousands. A part that moves rewrites only its own corners,
// so the handful is all it ever stays. Offers the few things the world asks of a BatchedMesh: ids are the list's order.
import * as THREE from 'three';

const tinted = new Map();
/** The same material, coloured per corner. */
export function vertexColoured(material) {
  if (!tinted.has(material)) tinted.set(material, Object.assign(material.clone(), { vertexColors: true }));
  return tinted.get(material);
}

const color = new THREE.Color();

export class Wall {
  /** `shapes`: one geometry for each part, without index, in its own space. */
  constructor(material, shapes) {
    this.material = material; // what a part takes with it when it leaves
    this.shapes = shapes;
    this.from = new Int32Array(shapes.length + 1);
    shapes.forEach((g, i) => (this.from[i + 1] = this.from[i] + g.attributes.position.count));
    const n = this.from[shapes.length], geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
    shapes.forEach((g, i) => geometry.attributes.uv.array.set(g.attributes.uv.array, this.from[i] * 2));
    this.geometry = geometry;
    this.mesh = new THREE.Mesh(geometry, vertexColoured(material));
    this.left = shapes.length; // parts not yet taken away: none left, nothing to draw
    this.gone = new Set();
  }

  /** Call once every part is in its place. */
  done() {
    this.geometry.computeBoundingSphere();
    for (const a of Object.values(this.geometry.attributes)) a.clearUpdateRanges();
    return this.mesh;
  }

  set frustumCulled(on) { this.mesh.frustumCulled = on; }

  touch(attribute, id) {
    attribute.addUpdateRange(this.from[id] * attribute.itemSize, (this.from[id + 1] - this.from[id]) * attribute.itemSize);
    attribute.needsUpdate = true;
  }

  setMatrixAt(id, matrix) {
    const { position, normal } = this.geometry.attributes, shape = this.shapes[id].attributes, e = matrix.elements;
    const p = shape.position.array, n = shape.normal.array, P = position.array, N = normal.array;
    for (let i = 0, o = this.from[id] * 3; i < p.length; i += 3, o += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], u = n[i], v = n[i + 1], w = n[i + 2];
      P[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      N[o] = e[0] * u + e[4] * v + e[8] * w;
      N[o + 1] = e[1] * u + e[5] * v + e[9] * w;
      N[o + 2] = e[2] * u + e[6] * v + e[10] * w;
    }
    this.touch(position, id);
    this.touch(normal, id);
  }

  setColorAt(id, to) {
    const a = this.geometry.attributes.color;
    color.copy(to);
    for (let i = this.from[id]; i < this.from[id + 1]; i++) a.setXYZ(i, color.r, color.g, color.b);
    this.touch(a, id);
  }

  /** Only ever used to take a part away for good: its triangles close up to nothing. */
  setVisibleAt(id, on) {
    if (on || this.gone.has(id)) return;
    this.gone.add(id);
    if (--this.left === 0) this.mesh.visible = false;
    const a = this.geometry.attributes.position;
    a.array.fill(0, this.from[id] * 3, this.from[id + 1] * 3);
    this.touch(a, id);
  }
}
