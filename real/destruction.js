// Parts stand still as fixed colliders; once hit they become rigid bodies and can fracture further.
import * as THREE from 'three';
import { shatter } from './shatter.js';
import { gfx } from './gfx.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { structure, floating, localPoints, weakLevels } from './models.js';
import { splitPoints } from './fracture.js';
import { MATERIALS } from './materials.js';
import { Terrain, Clods } from './terrain.js';
import { Water } from './water.js';
import { lookGeometry, breakLook } from './shapes.js';
import { Wall } from './wall.js';
import { dentSolid, INSIDE, STRIDE, sortSolid, weld } from './meshcut.js';
import { crackEnergy, shardCount, speedOf, penetrate, blast, blastReach, dentDepth } from './physics.js';

const rand = (a, b) => a + Math.random() * (b - a);
// phones get a smaller debris budget
const FRACTURE_MS = 7; // time per frame for breaking things; a big blast spreads over several frames, nearest first
const SLOT_VERTS = 150, SLOTS = 220; // pooled shard geometry, one draw call per material
// collision groups: tiny debris hits the ground and big parts but not each other, and never blocks the player
const BIG = 0x00010007, SMALL = 0x00020001, PLAYER = 0x00040009, FENCE = 0x00080004, RAY = 0x00040003, HELD = 0x00010003;
const GRAVITY = 9.81;
export const EYE = 0.75; // eye height above the centre of the player capsule
const STEP = 1 / 60;
const FROST = new THREE.Color(1.25, 1.7, 2.1); // brighter than white: rime on a dark surface
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** World-scale box projection so textures keep the same grain on every part. */
function boxUV(geo, tile, rect) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u, v;
    if (rect) {
      u = rect[0] + ((x - bb.min.x) / (bb.max.x - bb.min.x)) * rect[2];
      v = rect[1] + ((y - bb.min.y) / (bb.max.y - bb.min.y)) * rect[3];
    } else if (nx >= ny && nx >= nz) { u = z / tile; v = y / tile; }
    else if (ny >= nz) { u = x / tile; v = z / tile; }
    else { u = x / tile; v = y / tile; }
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Parts with the same key share one geometry. */
const keyOf = (part) => part.key ?? JSON.stringify([part.s, part.m, part.size, part.rad, part.h, part.seg, part.pts, part.round, part.dent, part.uv, part.sharp, part.look]);
const stock = new Map(); // geometry of sleeping things, ready for the moment they wake
/** Prepare a part of something that will sleep; returns its geometry. */
export function stockGeometry(part) {
  part.key = keyOf(part);
  if (!stock.has(part.key)) stock.set(part.key, partGeometry(part, 1));
  return stock.get(part.key);
}
export function partGeometry(part, s) {
  let geo;
  if (part.look) return lookGeometry(part.look, (p) => partGeometry(p, 1)).scale(s, s, s);
  if (part.s === 'box') {
    const [w, h, d] = part.size.map((v) => v * s);
    const radius = Math.min(part.round ? part.round * s : 0.012, Math.min(w, h, d) * 0.45);
    geo = part.sharp ? new THREE.BoxGeometry(w, h, d) : part.dent ? new THREE.BoxGeometry(w, h, d, 10, 8, 4) : new RoundedBoxGeometry(w, h, d, 2, radius);
  } else if (part.s === 'cyl') geo = new THREE.CylinderGeometry(part.rad * s, part.rad * s, part.h * s, part.sharp ? part.seg : Math.max(part.seg, 12), 1, !!part.sharp); // sharp: a thin bar, its ends are never seen
  else geo = new ConvexGeometry(part.pts.map((p) => v3(p).multiplyScalar(s)));
  if (geo.index) geo = geo.toNonIndexed();
  geo.clearGroups();
  return boxUV(geo, MATERIALS[part.m].tile || 1, part.uv);
}

/** What goes up when it has taken enough: joules it takes, seconds from alight to bang, the bang in kg of TNT, and the pressure (kPa) that counts. */
export const BOOM = { car: { takes: 14000, fuse: 1.6, tnt: 1.3, shock: 60 }, bike: { takes: 4000, fuse: 0.9, tnt: 0.4, shock: 45 }, drum: { takes: 150, fuse: 0.12, tnt: 0.6, shock: 15 } };

/** Drawable geometry of a scanned solid, one group per material. */
function solidGeometry(solid, materials) {
  const { data, mat } = solid.mat.some((m, i, all) => i && m < all[i - 1]) ? sortSolid(solid) : solid, geo = new THREE.BufferGeometry();
  for (let from = 0, t = 0; t < mat.length; t++)
    if (mat[t + 1] !== mat[t]) {
      geo.addGroup(from * 3, (t + 1 - from) * 3, mat[t] === INSIDE ? materials.length - 1 : mat[t]);
      from = t + 1;
    }
  const buffer = new THREE.InterleavedBuffer(data, STRIDE);
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, 3, 3));
  geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(buffer, 2, 6));
  geo.setAttribute(materials[0].vertexColors ? 'color' : 'baked', new THREE.InterleavedBufferAttribute(buffer, 3, 8));
  return geo;
}
const triangulate = (flat) => THREE.ShapeUtils.triangulateShape(flat.map(([x, y]) => new THREE.Vector2(x, y)), []);

// ---------- shards are cut in the background, a few objects at a time ----------
const crew = [], waiting = [];
function requestShards(job, done) {
  waiting.push({ job, done });
  dispatch();
}
function dispatch() {
  if (!crew.length) { while (waiting.length) { const { job, done } = waiting.shift(); done(shatter(job, triangulate)); } return; } // no workers here
  for (const hand of crew)
    if (!hand.busy && waiting.length) {
      hand.busy = waiting.shift();
      hand.worker.postMessage({ job: hand.busy.job });
    }
}
function hire() {
  const worker = new Worker(new URL('./shatter.worker.js', import.meta.url), { type: 'module' }), hand = { worker, busy: null };
  worker.onmessage = ({ data }) => {
    if (data.ready) return crew.push(hand), dispatch();
    const { done } = hand.busy;
    hand.busy = null;
    done(data.shards);
    dispatch();
  };
  worker.onerror = () => { // blocked or broken: the main thread takes over
    if (crew.includes(hand)) crew.splice(crew.indexOf(hand), 1);
    if (hand.busy) waiting.unshift(hand.busy);
    dispatch();
  };
}

export async function initPhysics() {
  for (let i = 0; i < Math.min(3, (navigator.hardwareConcurrency || 2) - 1); i++) try { hire(); } catch {}
  await RAPIER.init();
}

export class World {
  constructor(scene, model, fx) {
    this.fx = fx;
    this.group = new THREE.Group();
    scene.add(this.group);
    const s = (this.scale = model.scale);
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    // removing a body already forgets its colliders; Rapier then looks through every collider there is, each time,
    // which froze the game once a few buildings lay in thousands of pieces
    this.world.colliders.unmapRemovedColliders = () => {};
    this.parts = []; this.pieces = []; this.links = []; this.grounded = []; this.supports = {};
    this.geos = new Map();
    this.later = []; // blasts that still have to reach a sleeping building
    this.charges = new Map(); // car, drum -> how much it has taken towards going up
    this.fuses = []; // alight, waiting for the bang
    this.freed = []; // where standing parts just left, to wake debris that rested on them
    this.world.integrationParameters.numSolverIterations = gfx.name === 'low' ? 1 : 2;
    // out of doors the ground can be dug; a room has a floor that cannot
    if (model.ground === false) this.world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(0.9).setCollisionGroups(BIG));
    else {
      this.ground = new Terrain(this.group, this.world, RAPIER, BIG, model.ground);
      this.clods = new Clods(this.group);
      if (model.ground?.water) this.water = new Water(this.group, this.ground, model.ground.water);
    }
    for (const { vertices, indices } of model.statics || []) this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(0.8).setCollisionGroups(BIG));
    for (const { at, half } of model.fences || []) this.world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(...at).setCollisionGroups(FENCE)); // stops the player only
    this.byCollider = new Map();
    this.moving = new Set();
    this.resting = new Set(); // settled debris, frozen until disturbed
    this.pool = new Map();
    this.queue = []; // breaks waiting for their turn
    this.stepCost = 0;
    this.broken = 0;
    this.dirty = false;
    this.down = new Map(); // support name -> the height from which it has already come down
    this.time = 0;
    this.acc = 0;
    this.sleepers = new Map(); // collider handle -> object
    this.ladders = model.ladders || []; // where the player can climb: see player.js
    this.cut = new Set(); // `hold` keys of ladders whose bracket, landing or rails came loose
    this.tick = 0;
    this.names = 0;
    this.barrels = new Set(); // lengths of a tower or rocket that fall as one
    this.doors = new Map(); // door key -> its parts and how far round it has swung
    this.stances = new Map(); // owner -> how a car that lost wheels stands
    this.tangled = new Map(); // pair of pieces -> last tick they were inside each other, or -1 once they came apart
    this.events = new RAPIER.EventQueue(true); // Rapier only asks the hooks when it also has somewhere to put events
    this.hooks = { filterContactPair: (a, b) => this.untangle(this.byCollider.get(a), this.byCollider.get(b)), filterIntersectionPair: () => true };
    this.total = model.parts.length + (model.objects || []).reduce((n, o) => n + o.count, 0);
    if (model.parts.length) {
      const { links, grounded } = structure(model.parts);
      this.install(model.parts, links, grounded, model.supports, null);
    }
    (model.objects || []).forEach((o, i) => this.sleep(o, i));
    this.settle();
  }

  /** Put parts into the world as standing pieces that belong to `owner`. */
  install(parts, links, grounded, supports, owner) {
    const s = this.scale;
    // one BatchedMesh per material keeps a thousand parts at a handful of draw calls
    const { geos } = this, base = this.pieces.length;
    const byMat = new Map();
    const made = parts.map((part, n) => {
      const index = base + n;
      if (part.s === 'mesh') {
        const mesh = new THREE.Mesh(solidGeometry(part.solid, part.baked), part.baked);
        mesh.quaternion.setFromEuler(new THREE.Euler(...part.r));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.set(...part.p);
        this.group.add(mesh);
        return {
          index, part, mat: part.m, standing: true, body: null, gen: 0, pos: v3(part.p), quat: mesh.quaternion.clone(), owner,
          pts: part.pts, solid: part.solid, mesh, mass: part.mass, colliders: [],
        };
      }
      const key = keyOf(part);
      if (!geos.has(key)) geos.set(key, (s === 1 && stock.get(key)) || partGeometry(part, s));
      const piece = {
        index, part, mat: part.m, standing: true, body: null, gen: 0,
        pos: v3(part.p).multiplyScalar(s),
        quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.r)),
        pts: localPoints(part).map((p) => [p[0] * s, p[1] * s, p[2] * s]),
        geoKey: key, colliders: [], owner,
      };
      if (part.mass) piece.mass = part.mass; // furniture is mostly air: its box says nothing about its weight
      if (!byMat.has(part.m)) byMat.set(part.m, []);
      byMat.get(part.m).push(piece);
      return piece;
    });
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), color = new THREE.Color();
    for (const [name, list] of byMat) {
      const jitter = MATERIALS[name].jitter || 0.03, tone = (p) => color.set(p.part.tint ?? 0xffffff).multiplyScalar(1 + rand(-jitter, jitter));
      // a building from the city is welded into one mesh per material, glass too: its panes are faint enough that their order does not show
      if (owner) {
        const wall = new Wall(MATERIALS[name].material, list.map((p) => geos.get(p.geoKey)));
        list.forEach((p, id) => {
          p.batch = wall;
          p.id = id;
          wall.setMatrixAt(id, m.compose(p.pos, p.quat, one));
          wall.setColorAt(id, tone(p));
        });
        const mesh = wall.done();
        mesh.castShadow = !/glass/i.test(name);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        continue;
      }
      const keys = [...new Set(list.map((p) => p.geoKey))];
      const verts = keys.reduce((n, k) => n + geos.get(k).attributes.position.count, 0);
      const mesh = new THREE.BatchedMesh(list.length, verts, 0, MATERIALS[name].material);
      mesh.castShadow = !/glass/i.test(name);
      mesh.receiveShadow = true;
      const ids = new Map(keys.map((k) => [k, mesh.addGeometry(geos.get(k))]));
      for (const p of list) {
        p.batch = mesh;
        p.id = mesh.addInstance(ids.get(p.geoKey));
        mesh.setMatrixAt(p.id, m.compose(p.pos, p.quat, one));
        mesh.setColorAt(p.id, tone(p));
      }
      this.group.add(mesh);
    }
    for (const p of made) this.pieces.push(p);
    for (const p of parts) this.parts.push(p);
    for (const l of links) this.links.push(base ? l.map((i) => i + base) : l);
    for (const g of grounded) this.grounded.push(g);
    Object.assign(this.supports, supports);
    for (const p of made) this.addCollider(p);
    this.settle();
  }

  /** Rapier only sees new colliders after a step. */
  settle() {
    this.world.timestep = 1e-5;
    this.world.step(this.events, this.hooks);
  }

  /**
   * Sleepers are whole objects (a building, a car) drawn as one cheap copy with one box as collider.
   * The first shot, blast or visit swaps in all their real parts.
   */
  sleep(object, id) {
    const half = object.box.getSize(new THREE.Vector3()).multiplyScalar(0.5), at = object.box.getCenter(new THREE.Vector3());
    object.id = id;
    object.awake = false;
    object.show(true);
    object.collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(at.x, at.y, at.z).setCollisionGroups(BIG));
    this.sleepers.set(object.collider.handle, object);
  }

  rouse(object) {
    if (object.awake) return;
    object.awake = true;
    this.woke = performance.now();
    this.sleepers.delete(object.collider.handle);
    this.world.removeCollider(object.collider, false);
    const t = performance.now();
    object.show(false);
    const { parts, links, grounded, supports } = object.unpack();
    this.install(parts, links, grounded, supports, object);
    performance.measure('wake ' + object.name, { start: t, end: performance.now() });
  }

  colliderDescs(piece) {
    const shrink = 0.985; // neighbours must not start interpenetrating
    const { part } = piece, s = this.scale;
    const hull = (pts) => RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flat().map((v) => v * shrink)));
    let descs;
    if (piece.solid && piece.standing && !part.soft) {
      const { vertices, indices } = standingShape(piece.solid, piece.pts, part.weld);
      descs = [RAPIER.ColliderDesc.trimesh(vertices, indices)];
    } else if (piece.solid && piece.gen === 0) descs = part.cells.map(hull);
    else if (piece.gen === 0 && part.s === 'box') descs = [RAPIER.ColliderDesc.cuboid(...part.size.map((v) => (v * s * shrink) / 2))];
    else if (piece.gen === 0 && part.s === 'cyl') descs = [RAPIER.ColliderDesc.cylinder((part.h * s * shrink) / 2, part.rad * s * shrink)];
    else descs = [hull(piece.pts)];
    this.measure(piece);
    descs = descs.filter(Boolean);
    const def = MATERIALS[piece.mat], small = !piece.standing && (Math.max(...piece.ext) < 0.22 || (piece.gen > 0 && def.cut === 'radial')); // panes of glass may lie through each other
    if (part.nested) for (const d of descs) d.setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);
    for (const d of descs)
      d.setCollisionGroups(small ? SMALL : BIG).setMass(piece.mass / descs.length).setFriction(0.7).setRestitution(def.bounce ?? 0.12);
    return descs;
  }

  addCollider(piece) {
    if (piece.part.ghost && piece.standing) return true; // too thin to stop anything
    for (const desc of this.colliderDescs(piece)) {
      if (!piece.body) desc.setTranslation(piece.pos.x, piece.pos.y, piece.pos.z).setRotation(piece.quat);
      try {
        const collider = this.world.createCollider(desc, piece.body || undefined);
        piece.colliders.push(collider);
        this.byCollider.set(collider.handle, piece);
      } catch {} // Rapier cannot build a hull from a near-flat shard; drop that shard
    }
    return piece.colliders.length > 0;
  }

  /**
   * The parts of a car sit inside each other. Pushing them apart costs a frame each step and looks like a bomb,
   * so such a pair collides only after it has once come free of each other.
   */
  untangle(a, b) {
    const solid = RAPIER.SolverFlags.COMPUTE_IMPULSE;
    if (!a?.part.nested || !b?.part.nested || a.owner !== b.owner) return solid;
    const i = (a.name ??= ++this.names), j = (b.name ??= ++this.names), key = i < j ? i * 1e6 + j : j * 1e6 + i, seen = this.tangled.get(key);
    if (seen === -1) return solid;
    const fresh = this.time - Math.max(a.born ?? -9, b.born ?? -9) < STEP * 3; // just let go, or just woken where it lay
    if (!fresh && (seen === undefined || this.tick - seen > 1)) { this.tangled.set(key, -1); return solid; }
    this.tangled.set(key, this.tick);
    return null;
  }

  removeCollider(piece) {
    for (const collider of piece.colliders) {
      this.byCollider.delete(collider.handle);
      this.world.removeCollider(collider, true);
    }
    piece.colliders = [];
  }

  /** A ladder still holds while nothing that carries it has come loose. */
  ladderOk(ladder) {
    return !this.cut.has(ladder.hold);
  }

  /** Take a standing part out of the structure; it still needs a body. */
  loosen(piece) {
    piece.standing = false;
    if (piece.part.hold) this.cut.add(piece.part.hold);
    if (!piece.part.free) this.wrecked(piece); // a chair that was only pushed is not broken
    this.dirty = true;
    if (piece.part.wheel !== undefined) this.unsteady = true;
    this.freed.push(piece.pos.clone());
    if (piece.batch) piece.batch.frustumCulled = false; // its bounds no longer hold
    this.fx.undecal(piece);
    this.fx.left?.(piece);
    this.removeCollider(piece);
    if (piece.part.loose && piece.solid) piece.mesh.material = piece.part.loose; // it leaves the light that was baked for this spot
  }

  /** Make a standing part, or one that falls as part of a section, move on its own. */
  detach(piece) {
    if (piece.barrel) return this.breakUp(piece.barrel);
    if (!piece.standing) return;
    this.loosen(piece);
    this.embody(piece);
  }
  embody(piece) {
    piece.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(piece.pos.x, piece.pos.y, piece.pos.z).setRotation(piece.quat).setLinearDamping(0.05).setAngularDamping(0.3),
    );
    this.addCollider(piece);
    piece.born = this.time;
    piece.limit = 3;
    piece.prevSpeed = 0;
    this.moving.add(piece);
  }

  wrecked(piece) {
    if (piece.gen || piece.counted) return;
    piece.counted = true;
    this.broken++;
  }

  dispose(piece) {
    this.removeCollider(piece);
    if (piece.body) this.world.removeRigidBody(piece.body);
    this.moving.delete(piece);
    this.resting.delete(piece);
    if (piece.mesh) {
      this.group.remove(piece.mesh);
      piece.mesh.geometry.dispose();
    } else piece.batch.setVisibleAt(piece.id, false);
    if (piece.slot) piece.slot.pool.free.push(piece.slot);
    piece.gone = true;
  }

  /** Put shard geometry into a reusable slot of its material's batch. */
  shardInstance(mat, def, geo, tint, material = def.shardMaterial || def.material) {
    if (geo.attributes.position.count > SLOT_VERTS) return null;
    let pool = this.pool.get(material);
    if (!pool) {
      const mesh = new THREE.BatchedMesh(SLOTS, SLOTS * SLOT_VERTS, 0, material);
      mesh.castShadow = !/glass/i.test(mat);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.pool.set(material, (pool = { mesh, free: [], used: 0 }));
    }
    let slot = pool.free.pop();
    if (slot) {
      pool.mesh.setGeometryAt(slot.geometry, geo);
      pool.mesh.setVisibleAt(slot.instance, true);
    } else if (pool.used < SLOTS) {
      const geometry = pool.mesh.addGeometry(geo, SLOT_VERTS);
      slot = { pool, geometry, instance: pool.mesh.addInstance(geometry) };
      pool.used++;
    } else return null;
    pool.mesh.setColorAt(slot.instance, new THREE.Color(tint ?? 0xffffff));
    return slot;
  }

  freeze(piece) {
    piece.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
    this.moving.delete(piece);
    this.resting.add(piece);
    piece.settled = this.time;
  }

  /**
   * A loose piece in water is held up by the weight of the water it pushes aside and dragged by it: what is lighter than water comes up
   * and floats, the rest sinks slowly. Returns its speed.
   */
  swim(piece, body, speed) {
    const level = this.water.level(piece.pos.x, piece.pos.z), size = piece.ext ? Math.cbrt(piece.ext[0] * piece.ext[1] * piece.ext[2]) || 0.1 : 0.2;
    const under = level === null ? 0 : THREE.MathUtils.clamp((level - piece.pos.y) / size + 0.5, 0, 1);
    if (!under) { piece.swimming = piece.drifting = false; return speed; }
    if (!piece.swimming) {
      piece.swimming = true;
      if (speed > 1.5) this.fx.splash?.(new THREE.Vector3(piece.pos.x, level, piece.pos.z), Math.min(1.6, size * speed * 0.35));
    }
    const buoyancy = Math.min(1.9, 1000 / Math.max(80, MATERIALS[piece.mat].rho)), lift = under * buoyancy, keep = Math.exp(-3 * under * STEP);
    // still on its way down to the bed, or up to the top: not to be frozen where it is
    piece.drifting = buoyancy < 1 ? piece.pos.y > this.ground.height(piece.pos.x, piece.pos.z) + size + 0.1 : level - piece.pos.y > size;
    const v = body.linvel(), next = { x: v.x * keep, y: (v.y + 9.81 * lift * STEP) * keep, z: v.z * keep }, spin = body.angvel();
    body.setLinvel(next, true);
    body.setAngvel({ x: spin.x * keep, y: spin.y * keep, z: spin.z * keep }, true);
    piece.prevSpeed = Math.min(piece.prevSpeed, 2); // coming down on water breaks nothing
    return Math.hypot(next.x, next.y, next.z);
  }

  wake(piece) {
    if (!this.resting.delete(piece)) return;
    if (this.fading?.delete(piece)) piece.mesh?.scale.setScalar(1);
    piece.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    piece.calm = 0;
    piece.born = this.time;
    piece.limit = 8;
    this.moving.add(piece);
  }

  /** Bounds, mass (kg), smallest cross-section and mean face area (m2). */
  measure(piece) {
    if (piece.ext) return;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of piece.pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
    const [x, y, z] = (piece.ext = hi.map((v, a) => v - lo[a]));
    piece.lo = lo;
    piece.hi = hi;
    piece.mass = Math.max(0.002, piece.mass ?? MATERIALS[piece.mat].rho * x * y * z * (piece.part.s === 'cyl' ? 0.78 : piece.part.s === 'hull' ? 0.6 : 1));
    piece.section = piece.gen === 0 && piece.part.section ? piece.part.section : Math.min(x * y, y * z, z * x);
    piece.face = (x * y + y * z + z * x) / 3;
  }

  /** Energy that runs a crack through it; frost makes anything as brittle as pottery. */
  crack(piece) {
    const { tough } = MATERIALS[piece.mat];
    return crackEnergy(piece.frozen ? Math.min(tough, 900) : tough, piece.section);
  }

  /** Nobody counts the splinters of a window sixty metres away. */
  nearness(at) {
    if (!this.player) return 1;
    const p = this.player.translation();
    return THREE.MathUtils.clamp(1.3 - Math.hypot(p.x - at.x, p.z - at.z) / 50, 0.35, 1);
  }

  /** Split a part into shards. `at` is the world impact point, `E` the energy put in. */
  fracture(piece, at, velocity, E) {
    const def = MATERIALS[piece.mat];
    this.measure(piece);
    const size = Math.max(...piece.ext);
    if (piece.gen >= 3 || size < 0.07 * (piece.gen + 1) || (gfx.name === 'low' && piece.gen >= 2)) return false;
    this.detach(piece);
    this.wrecked(piece);
    const crack = this.crack(piece);
    const want = shardCount(E, crack, Math.max(2, Math.round(def.pieces * (piece.solid ? 2 : 1) * (piece.gen ? 0.5 : 1) * gfx.shards * this.nearness(at))));
    const pos = new THREE.Vector3().copy(piece.body.translation());
    const quat = new THREE.Quaternion().copy(piece.body.rotation());
    const local = at.clone().sub(pos).applyQuaternion(quat.clone().invert());
    // energy beyond the cracks throws the shards apart; a tenth of it survives as motion
    const burst = Math.min(7, speedOf(Math.max(0, E - crack) * 0.1, piece.mass));
    if (piece.solid) return this.fractureSolid(piece, at, velocity, burst, want, local);
    if (piece.part.look) return this.fractureLook(piece, at, velocity, burst, Math.min(4, want));
    for (let a = 0; a < 3; a++) local.setComponent(a, THREE.MathUtils.clamp(local.getComponent(a), piece.lo[a] * 0.7, piece.hi[a] * 0.7));

    let solids = [piece.pts];
    const thin = piece.ext.indexOf(Math.min(...piece.ext));
    const long = piece.ext.indexOf(Math.max(...piece.ext));
    for (let tries = 0; solids.length < want && tries < want * 3; tries++) {
      // always cut the biggest remaining shard
      solids.sort((a, b) => span(b) - span(a));
      const solid = solids[0];
      const mid = [0, 1, 2].map((a) => solid.reduce((n, p) => n + p[a], 0) / solid.length);
      const n = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1));
      let through = mid.map((v) => v + rand(-0.03, 0.03));
      if (def.cut === 'radial') {
        // glass: cracks radiate from the impact point
        n.setComponent(thin, 0);
        through = [0, 1, 2].map((a) => (tries < want - 2 ? local.getComponent(a) : mid[a]));
      } else if (def.cut === 'splinter') {
        // wood: jagged break across the grain, long splinters along it
        if (tries % 3 === 0) n.multiplyScalar(0.35).setComponent(long, 1);
        else n.setComponent(long, n.getComponent(long) * 0.12);
      }
      if (n.lengthSq() < 1e-6) continue;
      n.normalize();
      const [a, b] = splitPoints(solid, n.toArray(), n.dot(v3(through)));
      if (a.length < 4 || b.length < 4) continue;
      const ha = hullPoints(a), hb = hullPoints(b);
      if (!ha || !hb) continue;
      solids.splice(0, 1, ha, hb);
    }
    if (solids.length < 2) return false;

    const made = [], bulk = solids.reduce((n, p) => n + span(p), 0);
    for (const solid of solids) {
      const c = [0, 1, 2].map((a) => solid.reduce((n, p) => n + p[a], 0) / solid.length);
      const pts = solid.map((p) => p.map((v, a) => v - c[a]));
      let geo;
      try {
        geo = boxUV(new ConvexGeometry(pts.map(v3)), def.tile || 1);
      } catch {
        continue;
      }
      if (geo.attributes.position.count < 4) continue;
      const offset = v3(c).applyQuaternion(quat);
      const p = pos.clone().add(offset);
      const shard = {
        part: piece.part, owner: piece.owner, mat: piece.mat, gen: piece.gen + 1, standing: false, pos: p, quat: quat.clone(), pts,
        mass: (piece.mass * span(solid)) / bulk, colliders: [],
      };
      if (!this.launch(shard, piece, offset, velocity, burst)) { geo.dispose(); continue; }
      const slot = this.shardInstance(piece.mat, def, geo, piece.frozen ? FROST : piece.part.tint);
      if (slot) {
        shard.slot = slot;
        shard.batch = slot.pool.mesh;
        shard.id = slot.instance;
        shard.batch.setMatrixAt(shard.id, new THREE.Matrix4().compose(p, quat, new THREE.Vector3(1, 1, 1)));
        geo.dispose();
      } else {
        shard.mesh = new THREE.Mesh(geo, def.shardMaterial || def.material);
        shard.mesh.position.copy(p);
        shard.mesh.quaternion.copy(quat);
        this.group.add(shard.mesh);
      }
      made.push(shard);
    }
    if (!made.length) return false;
    this.dispose(piece);
    this.fx.debris(at, def, 6);
    return true;
  }

  /** Frames, hoses and shells come apart into smaller frames, hoses and shells. */
  fractureLook(piece, at, velocity, burst, want) {
    const def = MATERIALS[piece.mat], shards = breakLook(piece.part.look, Math.max(2, want), (p) => partGeometry(p, 1));
    if (!shards) return false;
    const pos = new THREE.Vector3().copy(piece.body.translation()), quat = new THREE.Quaternion().copy(piece.body.rotation());
    const sum = shards.reduce((n, s) => n + span(s.pts), 0), one = new THREE.Vector3(1, 1, 1);
    let count = 0;
    for (const { look, geometry, pts, c } of shards) {
      const offset = v3(c).applyQuaternion(quat);
      const shard = { part: Object.assign(Object.create(piece.part), { look }), owner: piece.owner, mat: piece.mat, gen: piece.gen + 1, standing: false, pos: pos.clone().add(offset), quat: quat.clone(), pts, mass: (piece.mass * span(pts)) / sum, colliders: [] };
      if (!this.launch(shard, piece, offset, velocity, burst)) { geometry.dispose(); continue; }
      const open = look.lathe && !look.closed; // a torn shell shows its inside
      if (open && !def.both) def.both = Object.assign(def.material.clone(), { side: THREE.DoubleSide });
      const slot = this.shardInstance(piece.mat, def, geometry, piece.frozen ? FROST : piece.part.tint, open ? def.both : def.material);
      if (slot) {
        Object.assign(shard, { slot, batch: slot.pool.mesh, id: slot.instance });
        shard.batch.setMatrixAt(shard.id, new THREE.Matrix4().compose(shard.pos, quat, one));
        geometry.dispose();
      } else {
        shard.mesh = new THREE.Mesh(geometry, open ? def.both : def.material);
        shard.mesh.castShadow = shard.mesh.receiveShadow = true;
        shard.mesh.position.copy(shard.pos);
        shard.mesh.quaternion.copy(quat);
        this.group.add(shard.mesh);
      }
      count++;
    }
    if (!count) return false;
    this.dispose(piece);
    this.fx.debris(at, def, 6);
    return true;
  }

  /** Give a new shard its body and the motion it inherits. */
  launch(shard, parent, offset, velocity, burst) {
    const p = shard.pos;
    shard.frozen = parent.frozen;
    shard.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(shard.quat).setLinearDamping(0.05).setAngularDamping(0.3));
    if (!this.addCollider(shard)) { this.world.removeRigidBody(shard.body); return false; }
    const w = parent.body.angvel(), v = parent.body.linvel();
    // rigid rotation carries every shard along: v + w x r
    const kick = new THREE.Vector3(w.x, w.y, w.z).cross(offset).add(v).add(velocity).addScaledVector(offset.clone().normalize(), burst * rand(0.5, 1.2));
    kick.clampLength(0, 35);
    const spin = Math.min(14, 2 + burst * 2);
    shard.body.setLinvel(kick, true);
    shard.body.setAngvel({ x: w.x + rand(-spin, spin), y: w.y + rand(-spin, spin), z: w.z + rand(-spin, spin) }, true);
    Object.assign(shard, { born: this.time, limit: kick.length() + 2, prevSpeed: kick.length(), calm: 0 });
    this.moving.add(shard);
    return true;
  }

  /** Scanned object: cut the real mesh. A worker does it; the piece stays whole for the few frames that takes. */
  fractureSolid(piece, at, velocity, burst, want, local) {
    if (piece.breaking) return true;
    piece.breaking = true;
    const def = MATERIALS[piece.mat], long = piece.ext.indexOf(Math.max(...piece.ext));
    const job = { solid: piece.solid, pts: piece.pts, hit: local.toArray(), want, cut: def.cut, long };
    requestShards(job, (shards) => {
      piece.breaking = false;
      if (piece.gone || this.dead || !shards.length) return;
      this.wake(piece);
      const pos = new THREE.Vector3().copy(piece.body.translation()), quat = new THREE.Quaternion().copy(piece.body.rotation());
      let count = 0;
      for (const { c, solid, pts, share } of shards) {
        const offset = v3(c).applyQuaternion(quat);
        const shard = { part: piece.part, owner: piece.owner, mat: piece.mat, gen: piece.gen + 1, standing: false, pos: pos.clone().add(offset), quat: quat.clone(), pts, solid, mass: piece.mass * share, colliders: [] };
        if (!this.launch(shard, piece, offset, velocity, burst)) continue;
        shard.mesh = new THREE.Mesh(solidGeometry(solid, piece.part.loose), piece.part.loose);
        shard.mesh.castShadow = shard.mesh.receiveShadow = true;
        shard.mesh.position.copy(shard.pos);
        shard.mesh.quaternion.copy(quat);
        this.group.add(shard.mesh);
        count++;
      }
      if (!count) return;
      this.dispose(piece);
      this.fx.debris(at, def, 8);
    });
    return true;
  }

  /** Bend sheet metal around the impact. */
  dent(piece, at, dir, depth) {
    if (piece.solid) {
      const inv = piece.quat.clone().invert();
      piece.solid = dentSolid(piece.solid, at.clone().sub(piece.pos).applyQuaternion(inv).toArray(), dir.clone().applyQuaternion(inv).toArray(), 0.04 + depth * 5, depth);
      piece.mesh.geometry.dispose();
      piece.mesh.geometry = solidGeometry(piece.solid, piece.part.loose);
      return;
    }
    if (!piece.mesh) {
      const geo = this.geos.get(piece.geoKey).clone();
      piece.mesh = new THREE.Mesh(geo, piece.batch.material);
      piece.mesh.castShadow = piece.mesh.receiveShadow = true;
      piece.mesh.position.copy(piece.pos);
      piece.mesh.quaternion.copy(piece.quat);
      piece.batch.setVisibleAt(piece.id, false);
      this.group.add(piece.mesh);
    }
    const inv = piece.quat.clone().invert();
    const centre = at.clone().sub(piece.pos).applyQuaternion(inv);
    const push = dir.clone().applyQuaternion(inv);
    const pos = piece.mesh.geometry.attributes.position, p = new THREE.Vector3();
    const radius = 0.45;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const d = p.distanceTo(centre);
      if (d > radius) continue;
      const k = (1 - d / radius) ** 2 * depth * (0.8 + 0.4 * Math.abs(Math.sin(p.x * 37 + p.y * 53 + p.z * 29)));
      p.addScaledVector(push, k);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    piece.mesh.geometry.computeVertexNormals();
  }

  /** Fuel takes the blow too: enough of it and the whole thing is alight, then goes up. */
  feed(piece, energy) {
    const kind = piece.part.blows;
    if (!kind) return;
    const key = piece.owner || piece.part.blowsId || kind;
    let charge = this.charges.get(key);
    if (!charge) this.charges.set(key, (charge = { heat: 0, lit: false }));
    if (charge.lit || (charge.heat += energy) < BOOM[kind].takes) return;
    charge.lit = true;
    const fuse = BOOM[kind].fuse * (kind === 'drum' ? rand(0.6, 3) : 1); // drums go off one after another, not at once
    this.fuses.push({ piece, kind, due: this.time + fuse });
    if (fuse > 0.5) this.fx.burning?.(piece.pos, fuse);
  }
  /** One bang at a time. */
  burnDown() {
    if (this.time - (this.lastBang ?? -1) < 0.07) return;
    const i = this.fuses.findIndex((f) => f.due <= this.time);
    if (i < 0) return;
    const [{ piece, kind }] = this.fuses.splice(i, 1);
    this.lastBang = this.time;
    this.fx.boom?.(piece.pos.clone(), kind, BOOM[kind].tnt);
  }

  /**
   * A blow with energy E (J) and momentum p (kg m/s); `d` is the calibre when it is a bullet.
   * Returns the energy that flies on out of the other side.
   */
  hit(piece, at, dir, { E, p, d, slow }) {
    if (piece.gone) return E;
    this.feed(piece, E);
    if (piece.barrel) this.breakUp(piece.barrel);
    const def = MATERIALS[piece.mat], brittle = piece.frozen || def.tough < 1000;
    this.measure(piece);
    let absorbed = E, left = 0;
    if (d) {
      ({ absorbed, left } = penetrate(E, d, def.hard, def.sheet ? def.sheet * 2 : piece.part.wall || Math.min(...piece.ext)));
      p *= 1 - Math.sqrt(left / E); // the bullet only hands over the momentum it lost
    }
    // cracks add up; in tough material a bullet spends most of its energy on its own small hole
    piece.damage = (piece.damage || 0) + absorbed * (d && !brittle ? 0.1 : 1);
    const crack = this.crack(piece);
    const push = dir.clone().multiplyScalar(Math.min(9, p / piece.mass));
    if (piece.damage >= crack && this.fracture(piece, at, push, piece.damage)) {
      this.fx.sound(def.sound, at, true);
      return left;
    }
    if (slow) return left; // a saw or a beam eats its way in, it does not knock
    this.fx.sound(def.sound, at, false);
    if (piece.standing) {
      // furniture only has to overcome friction, everything built in has to be torn off
      const held = piece.part.free ? piece.mass * 0.25 : def.bond * piece.face;
      if (p < held) {
        if (def.sheet && !d) this.dent(piece, at, dir, Math.min(0.08, dentDepth(E, 250, def.sheet)));
        else this.fx.decal(piece, at, dir);
        if (!d) this.jar(piece, at, dir, E);
        return left;
      }
      this.detach(piece);
    } else if (d) this.fx.decal(null, at, dir);
    this.shove(piece, at, dir, p);
    return left;
  }

  /** A blow on something that holds runs through it: glass set in a frame cracks although the frame does not. A heavy wall swallows the blow. */
  jar(piece, at, dir, E) {
    const passed = E * 0.3 * Math.min(1, 6 / piece.mass);
    for (const i of this.links[this.pieces.indexOf(piece)] || []) {
      const q = this.pieces[i];
      if (!q.standing || q.gone || MATERIALS[q.mat].tough > 200) continue;
      let near = Infinity, spot = null;
      for (const c of q.colliders) { const o = c.projectPoint(at, true), r = o ? at.distanceTo(o.point) : Infinity; if (r < near) { near = r; spot = o.point; } }
      const felt = passed * Math.exp(-near / 0.4);
      this.measure(q);
      if (spot && felt > this.crack(q)) this.queue.push({ piece: q, at: new THREE.Vector3().copy(spot), velocity: dir.clone().multiplyScalar(1.5), E: felt });
    }
  }

  /** Momentum p along dir at a point: off-centre blows make it spin. */
  shove(piece, at, dir, p) {
    this.wake(piece);
    piece.body.applyImpulseAtPoint(dir.clone().multiplyScalar(p), at, true);
    const v = piece.body.linvel(), w = piece.body.angvel(), speed = Math.hypot(v.x, v.y, v.z), spin = Math.hypot(w.x, w.y, w.z);
    if (speed > 25) piece.body.setLinvel({ x: (v.x * 25) / speed, y: (v.y * 25) / speed, z: (v.z * 25) / speed }, true);
    if (spin > 25) piece.body.setAngvel({ x: (w.x * 25) / spin, y: (w.y * 25) / spin, z: (w.z * 25) / spin }, true);
    piece.born = this.time;
    piece.limit = Math.min(25, speed) + 2;
  }

  /** `peek`: only look; otherwise a sleeping object in the way is woken and the ray meets its real parts. */
  raycast(origin, dir, peek = false) {
    for (;;) {
      const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(origin, dir), 500, true, undefined, RAY, this.player);
      if (!hit) return null;
      const object = this.sleepers.get(hit.collider.handle);
      if (object && !peek) { this.rouse(object); continue; }
      const point = origin.clone().addScaledVector(dir, hit.timeOfImpact);
      return { point, normal: new THREE.Vector3().copy(hit.normal), piece: this.byCollider.get(hit.collider.handle), distance: hit.timeOfImpact, object };
    }
  }

  /** A crater where a blast of `tnt` kg meets the ground: it digs, throws earth, and what stood on the spot goes down. */
  crater(at, tnt) {
    const above = at.y - this.ground.height(at.x, at.z);
    if (above > 1.8 || above < -1.5 || tnt < 0.04) return;
    const radius = THREE.MathUtils.clamp(1.25 * Math.cbrt(tnt) * (1 - Math.max(0, above - 0.4) * 0.35), 0.45, 6.5);
    const depth = THREE.MathUtils.clamp(radius * 0.46, 0.12, 1.8);
    const surface = this.ground.surface(at.x, at.z), here = new THREE.Vector3(at.x, this.ground.height(at.x, at.z), at.z);
    const level = this.water?.level(at.x, at.z) ?? null;
    this.clods.disturb(at.x, at.z, radius * 1.2);
    this.ground.dig(at.x, at.z, radius, depth);
    this.water?.disturb(at.x, at.z, radius * 1.7);
    this.clods.burst(here, level === null ? radius : radius * 0.6, surface);
    if (level === null) this.fx.dirt?.(here, radius);
    else this.fx.splash?.(here.clone().setY(level), radius * 1.3); // water goes up, not dust
    // what lay on the spot drops in, and what stood on it has nothing under it
    for (const piece of this.resting) if (Math.hypot(piece.pos.x - at.x, piece.pos.z - at.z) < radius * 1.3 && piece.pos.y < here.y + 1.5) this.wake(piece);
    for (const i of this.grounded) {
      const piece = this.pieces[i];
      if (piece?.standing && !piece.gone && Math.hypot(piece.pos.x - at.x, piece.pos.z - at.z) < radius * 0.75 && Math.max(...piece.part.size || [1]) < radius * 2) this.queue.push({ piece, at: here.clone(), velocity: new THREE.Vector3(0, 0.5, 0), E: 0 });
    }
  }

  /** A blow on bare ground: a small hollow and a little earth. */
  hole(at, radius, depth) {
    if (!this.ground) return;
    this.ground.dig(at.x, at.z, radius, depth);
    this.water?.disturb(at.x, at.z, radius * 1.7);
    this.clods.burst(at, radius * 0.7, this.ground.surface(at.x, at.z));
  }

  /** Explosion of `tnt` kg: pressure breaks, impulse throws, both fall off with distance as measured in real tests. */
  explode(at, tnt, only) {
    if (!only && this.ground) this.crater(at, tnt);
    if (!only) {
      // sleepers wake one per frame, nearest first, as the wave travels: waking several at once stalls the game
      const near = [], reach = Math.min(11, blastReach(tnt, 8));
      for (const object of this.sleepers.values()) {
        const d = object.box.distanceToPoint(at);
        if (d < reach) near.push({ object, at, tnt, d });
      }
      near.sort((a, b) => a.d - b.d);
      if (near.length && near[0].d < 1.5 && performance.now() - (this.woke || 0) > 30) this.rouse(near.shift().object);
      this.later.push(...near);
    }
    const found = new Set();
    this.world.intersectionsWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(blastReach(tnt, 8)), (collider) => {
      const piece = this.byCollider.get(collider.handle);
      if (piece && (!only || piece.owner === only)) found.add(piece);
      return true;
    });
    for (const piece of found) if (piece.barrel) this.breakUp(piece.barrel);
    const waves = [];
    for (const piece of found) {
      let near = Infinity, spot = null;
      for (const c of piece.colliders) {
        const q = c.projectPoint(at, true), r = q ? at.distanceTo(q.point) : Infinity;
        if (r < near) { near = r; spot = q.point; }
      }
      if (spot) waves.push({ piece, near, spot: new THREE.Vector3().copy(spot) });
    }
    waves.sort((a, b) => a.near - b.near);
    // look before anything moves: what stands behind something solid is mostly spared
    // seen from a step back, or a charge lying on a wall would find each brick hidden behind its neighbour
    const eye = at.clone();
    if (waves.length && waves[0].near < 0.5) eye.addScaledVector(at.clone().sub(waves[0].spot).normalize(), 0.5);
    // one look for each way out of the charge (about six degrees wide), not one for each of thousands of pieces
    const looks = new Map();
    for (const w of waves) {
      if (w.near < 0.4) continue;
      const dir = w.spot.clone().sub(eye), far = dir.length();
      dir.normalize();
      const way = ((Math.round(Math.atan2(dir.z, dir.x) * 10) + 40) << 6) | (Math.round(dir.y * 10) + 16);
      let first = looks.get(way);
      if (first === undefined) looks.set(way, (first = this.raycast(eye.clone(), dir, true)));
      w.shade = first && first.piece !== w.piece && first.distance < far - (waves.length > 300 ? 0.35 : 0.1) ? 0.3 : 1;
    }
    for (const { piece, near, spot, shade = 1 } of waves) {
      const def = MATERIALS[piece.mat];
      this.measure(piece);
      const wave = blast(tnt, near), pressure = wave.pressure * shade, impulse = wave.impulse * shade;
      if (piece.part.blows && pressure > BOOM[piece.part.blows].shock) this.feed(piece, pressure * 100);
      const centre = piece.standing ? piece.pos : new THREE.Vector3().copy(piece.body.translation());
      const away = centre.clone().sub(at).normalize();
      const p = impulse * piece.face, speed = Math.min(22, p / piece.mass);
      const burst = piece.frozen ? Math.min(60, def.burst) : def.burst;
      if (pressure > burst) {
        const E = this.crack(piece) * Math.min(30, pressure / burst);
        this.queue.push({ piece, at: spot, velocity: away.clone().multiplyScalar(speed), E });
      } else if (!piece.standing || (piece.part.free ? speed > 0.25 : impulse > def.bond)) {
        this.queue.push({ piece, at: spot, velocity: away.clone().multiplyScalar(speed), E: 0 }); // only pushed; waits its turn like the rest
      } else if (def.sheet && near < 1.5) this.dent(piece, spot, away, 0.05);
    }
  }

  /** Break what is waiting, within a slice of the frame: a slow machine gets a longer slice, not a slower explosion. */
  breakQueued() {
    const now = performance.now(), until = now + Math.max(FRACTURE_MS, Math.min(14, (now - (this.lastBreak || now)) * 0.3));
    this.lastBreak = now;
    let heard = 0;
    while (this.queue.length && performance.now() < until) {
      const { piece, at, velocity, E } = this.queue.shift();
      if (piece.gone) continue;
      const def = MATERIALS[piece.mat];
      if (!E) {
        if (piece.standing) this.detach(piece);
        this.shove(piece, at, velocity.clone().normalize(), velocity.length() * piece.mass);
        continue;
      }
      if (!this.fracture(piece, at, velocity, E)) {
        this.detach(piece);
        this.shove(piece, at, velocity.clone().normalize(), velocity.length() * piece.mass);
      }
      if (heard++ < 3) this.fx.sound(def.sound, at, true);
    }
  }

  // ---------- what spells do ----------
  /** Loose pieces within reach, woken; `most` keeps a crowded spot affordable. */
  loose(at, reach, most = 220) {
    const list = [];
    for (const set of [this.moving, this.resting])
      for (const p of set) {
        if (list.length >= most) break;
        if (p !== this.held && p.pos.distanceToSquared(at) < reach * reach) list.push(p);
      }
    for (const p of list) { this.wake(p); this.measure(p); p.born = this.time; p.limit = 40; p.calm = 0; }
    return list;
  }

  /** Give a loose piece a share `k` of the way to velocity `v`; what is heavy follows slower. */
  drag(piece, v, k) {
    const now = piece.body.linvel(), s = k / (1 + piece.mass / 900);
    piece.body.setLinvel({ x: now.x + (v.x - now.x) * s, y: now.y + (v.y - now.y) * s, z: now.z + (v.z - now.z) * s }, true);
  }

  /** Every part and loose piece whose collider touches the ball. */
  within(at, reach) {
    const found = new Set();
    this.world.intersectionsWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(reach), (c) => {
      const p = this.byCollider.get(c.handle);
      if (p && !p.gone) found.add(p);
      return true;
    });
    return found;
  }

  /** The nearest sleeper within reach wakes; true if one did, so the caller leaves the rest for the next frame. */
  stir(at, reach) {
    for (const o of this.sleepers.values()) if (o.box.distanceToPoint(at) < reach) { this.rouse(o); return true; }
    return false;
  }

  /**
   * Rip up to `most` standing parts that hold less than `grip` (N s/m2) out of their place, near ones first:
   * light ones whole, heavy ones in pieces. `way(piece)` is the velocity they leave with.
   */
  tear(at, reach, most, grip, way) {
    if (this.queue.length > 10 || this.stir(at, reach * 0.6)) return;
    const list = [];
    for (const piece of this.within(at, reach)) {
      if (piece.barrel) { this.breakUp(piece.barrel); return; }
      if (piece.standing && !piece.ice && (piece.part.free || MATERIALS[piece.mat].bond < grip)) list.push([piece.pos.distanceTo(at) * rand(0.8, 1.2), piece]);
    }
    list.sort((a, b) => a[0] - b[0]);
    for (const [, piece] of list.slice(0, most)) {
      this.measure(piece);
      const v = way(piece);
      if (piece.mass < 40 || piece.part.free) {
        this.detach(piece);
        piece.body.setLinvel(v, true);
        piece.limit = 40;
      } else this.queue.push({ piece, at: piece.pos.clone(), velocity: v, E: this.crack(piece) * 5 });
    }
  }

  /** A wall of air: throws what is loose, tears off what holds less than the impulse (N s/m2), bursts glass. */
  gust(from, dir, reach, spread, impulse, most = 160) {
    most = Math.min(most, gfx.bodies); // the strongest spells ask for more than a machine can carry
    this.stir(from.clone().addScaledVector(dir, reach * 0.3), reach * 0.35);
    const list = [];
    for (const piece of this.within(from, reach)) {
      const to = piece.pos.clone().sub(from), d = Math.max(0.5, to.length());
      if (to.divideScalar(d).dot(dir) > spread || d < 1.2) list.push([d, piece, to]);
    }
    list.sort((a, b) => a[0] - b[0]);
    for (const [d, piece, to] of list.slice(0, most)) {
      if (piece.gone || piece.ice) continue;
      if (piece.barrel) { this.breakUp(piece.barrel); continue; }
      this.measure(piece);
      const def = MATERIALS[piece.mat], push = impulse * (1 - d / reach) ** 0.7, way = to.addScaledVector(dir, 0.8).setY(to.y + 0.25).normalize();
      const speed = Math.min(20, (push * piece.face) / piece.mass);
      if (piece.standing && def.burst < 130) this.queue.push({ piece, at: piece.pos.clone(), velocity: way.multiplyScalar(speed * 0.6), E: this.crack(piece) * 12 });
      else if (!piece.standing || piece.part.free || push > def.bond) {
        if (piece.standing) this.detach(piece);
        this.shove(piece, piece.pos.clone(), way, speed * piece.mass);
      }
    }
  }

  /** Cover with rime: anything frozen shatters. */
  chill(at, reach) {
    if (this.stir(at, reach * 0.5)) return;
    for (const piece of this.within(at, reach)) {
      if (piece.frozen) continue;
      piece.frozen = true;
      if (piece.batch) piece.batch.setColorAt(piece.id, FROST);
    }
  }

  /** Spikes of ice stand up as real parts: they block, crack and shatter. Returns their pieces. */
  raise(parts) {
    const base = this.pieces.length;
    this.install(parts, parts.map(() => []), parts.map(() => true), {}, null); // lists stay in step: whatever wakes later counts on from here
    const made = this.pieces.slice(base);
    for (const p of made) p.ice = p.frozen = p.counted = true; // not part of the score
    return made;
  }
  /** Take raised parts away without a trace, with everything they were drawn with. */
  vanish(made) {
    for (const p of made) if (!p.gone) { p.standing = false; this.dispose(p); }
    for (const batch of new Set(made.map((p) => p.batch))) { this.group.remove(batch); batch.dispose(); }
    // nothing came after them: forget them altogether. Otherwise their places stay, since others are numbered after them
    const base = made[0].index;
    if (this.pieces.length === base + made.length) for (const list of [this.pieces, this.parts, this.links, this.grounded]) list.length = base;
  }

  /** A length of a tall structure that falls as one rigid body until it hits something. */
  makeBarrel(pieces, below, pivot, spin) {
    const c = pieces.reduce((n, p) => n.add(p.pos), new THREE.Vector3()).multiplyScalar(1 / pieces.length), v = spin.clone().cross(c.clone().sub(pivot));
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setLinvel(v.x, v.y, v.z).setAngvel(spin).setCanSleep(true));
    const barrel = { body, pieces, speed: v, spin, born: this.time };
    for (const p of pieces) {
      this.loosen(p);
      p.barrel = barrel;
      p.seat = p.pos.clone().sub(c);
      p.turn = p.quat.clone();
      if (p.part.inner) continue; // wrapped in the shell, which does the touching
      for (const desc of this.colliderDescs(p)) {
        const collider = this.world.createCollider(desc.setTranslation(p.seat.x, p.seat.y, p.seat.z).setRotation(p.quat), body);
        p.colliders.push(collider);
        this.byCollider.set(collider.handle, p);
      }
    }
    if (below) {
      const lift = (below.body.translation().y + c.y) / 2, one = { x: 0, y: 0, z: 0, w: 1 }, at = below.body.translation();
      const joint = this.world.createImpulseJoint(RAPIER.JointData.fixed({ x: 0, y: lift - at.y, z: 0 }, one, { x: at.x - c.x, y: lift - c.y, z: at.z - c.z }, one), below.body, body, true);
      joint.setContactsEnabled(false);
    }
    this.barrels.add(barrel);
    return barrel;
  }

  /** The rivets give: from now on every sheet flies on its own. */
  breakUp(barrel) {
    if (!this.barrels.delete(barrel)) return;
    const { body, pieces } = barrel, c = body.translation(), v = new THREE.Vector3().copy(barrel.speed), w = new THREE.Vector3().copy(body.angvel());
    for (const p of pieces) for (const collider of p.colliders) this.byCollider.delete(collider.handle);
    this.world.removeRigidBody(body); // takes its colliders and joints along
    for (const p of pieces) {
      p.colliders = [];
      p.barrel = null;
      const speed = w.clone().cross(p.pos.clone().sub(c)).add(v).multiplyScalar(rand(0.45, 0.8)).clampLength(0, 22);
      this.embody(p);
      p.body.setLinvel(speed, true);
      p.body.setAngvel({ x: w.x + rand(-1, 1), y: w.y + rand(-1, 1), z: w.z + rand(-1, 1) }, true);
      p.prevSpeed = speed.length();
      p.limit = p.prevSpeed + 2;
    }
  }

  /** Move the barrels' parts along; what hits hard enough comes apart, one barrel per step. */
  followBarrels(m, one) {
    let burst = null, worst = 4;
    for (const b of this.barrels) {
      if (b.body.isSleeping()) continue;
      const v = new THREE.Vector3().copy(b.body.linvel()), t = b.body.translation(), q = new THREE.Quaternion().copy(b.body.rotation());
      const jolt = b.speed.clone().setY(b.speed.y - GRAVITY * STEP).distanceTo(v);
      if (this.time - b.born < 0.7) { // still interlocked with the stump: it leans out, it is not shot out
        if (jolt > 1) { v.copy(b.speed); b.body.setLinvel(v, true); b.body.setAngvel(b.spin, true); }
        b.speed.copy(v);
      } else if (jolt > worst) { worst = jolt; burst = b; } else b.speed.copy(v);
      for (const p of b.pieces) {
        p.pos.copy(p.seat).applyQuaternion(q).add(t);
        p.quat.copy(q).multiply(p.turn);
        if (p.mesh) { p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.quat); } else p.batch.setMatrixAt(p.id, m.compose(p.pos, p.quat, one));
      }
    }
    if (!burst) return;
    // what it fell on takes the blow
    const struck = new Set(), mass = burst.body.mass();
    let asleep = null;
    for (const p of burst.pieces) for (const c of p.colliders) this.world.contactPairsWith(c, (o) => {
      asleep ??= this.sleepers.get(o.handle);
      const other = this.byCollider.get(o.handle);
      if (other && !other.barrel && struck.size < 14) struck.add(other);
    });
    const at = burst.pieces.reduce((a, p) => (p.pos.y < a.pos.y ? p : a)).pos.clone(), dir = burst.speed.clone().normalize();
    if (asleep) { this.rouse(asleep); this.later.push({ object: asleep, at, tnt: 2.5, d: 0 }); }
    for (const p of struck) if (!p.gone && !p.barrel) this.hit(p, p.pos.clone(), dir, { E: Math.min(4e5, 0.1 * mass * worst * worst) / struck.size, p: Math.min(3e4, mass * worst * 0.2) / struck.size });
    this.breakUp(burst);
    this.fx.collapse();
    for (let i = 0; i < 4; i++) this.fx.dust(at.clone().add(new THREE.Vector3(rand(-3, 3), 0.3, rand(-3, 3))), MATERIALS.concrete, 2);
    const fuel = burst.pieces.find((p) => p.part.fuel);
    if (fuel) this.fx.fuel?.(fuel.pos);
  }

  /** Something is still on the move, so shadows have to follow. */
  get stirring() {
    if (this.moving.size) return true;
    for (const b of this.barrels) if (!b.body.isSleeping()) return true;
    return false;
  }

  /** Tall structures give way when one level loses too much of what carries it. */
  collapse() {
    for (const level of weakLevels(this.parts, this.supports, (i) => this.pieces[i].standing, this.down)) {
      this.down.set(level.name, level.from);
      let fell = 0;
      const lengths = new Map();
      for (const piece of this.pieces) {
        if (!piece.standing || piece.pos.y < level.y - 0.01 || (level.owner && piece.owner !== level.owner)) continue;
        if (Math.hypot(piece.pos.x - level.x, piece.pos.z - level.z) > level.reach) continue;
        if (level.barrel && Math.hypot(piece.pos.x - level.x, piece.pos.z - level.z) < level.core) {
          const k = Math.floor((piece.pos.y - level.y) / level.barrel);
          if (!lengths.has(k)) lengths.set(k, []);
          lengths.get(k).push(piece);
          continue;
        }
        const speed = Math.min(6, 0.3 + (piece.pos.y - level.y) * 0.12);
        this.detach(piece);
        piece.body.setLinvel({ x: level.lean[0] * speed, y: 0, z: level.lean[1] * speed }, true);
        piece.limit = speed + 3;
        fell++;
      }
      // it tips over the edge that still stands
      const pivot = new THREE.Vector3(level.x, level.y, level.z), spin = new THREE.Vector3(level.lean[1], 0, -level.lean[0]).multiplyScalar(0.22);
      let last = null;
      for (const [, list] of [...lengths].sort((a, b) => a[0] - b[0])) last = this.makeBarrel(list, last, pivot, spin);
      if (fell > 20 || last) this.fx.collapse();
    }
  }

  /** A car stands on its wheels: where one is gone that corner comes down on whatever is left of it. */
  slump(dt) {
    const s = this.scale;
    if (this.unsteady) {
      this.unsteady = false;
      const cars = new Map();
      for (const p of this.pieces) if (p.part.wheel !== undefined) { if (!cars.has(p.owner)) cars.set(p.owner, []); cars.get(p.owner).push(p); }
      for (const [owner, wheels] of cars) {
        const corners = [0, 1, 2, 3].map((k) => {
          const all = wheels.filter((p) => p.part.wheel === k), left = all.filter((p) => p.standing);
          return { x: all[0].part.p[0] * s, z: all[0].part.p[2] * s, drop: Math.min(all[0].part.clearance, ...left.map((p) => p.part.under)) };
        });
        const mean = (f) => corners.reduce((n, c) => n + f(c), 0) / 4, x = mean((c) => c.x), z = mean((c) => c.z);
        const slope = (axis, mid) => -mean((c) => (c[axis] - mid) * c.drop) / mean((c) => (c[axis] - mid) ** 2);
        const to = [-mean((c) => c.drop), slope('x', x), slope('z', z)], old = this.stances.get(owner);
        if (old ? to.some((v, i) => Math.abs(v - old.to[i]) > 1e-4) : to.some((v) => Math.abs(v) > 1e-3)) this.stances.set(owner, { x, z, to, now: old?.now || [0, 0, 0], speed: old?.speed || [0, 0, 0], busy: true });
      }
    }
    for (const [owner, st] of this.stances) {
      if (!st.busy) continue;
      // a stiff, well damped spring: falls, dips a little, rests
      st.busy = false;
      st.now.forEach((v, i) => {
        st.speed[i] += ((st.to[i] - v) * 260 - st.speed[i] * 20) * dt;
        st.now[i] += st.speed[i] * dt;
        if (Math.abs(st.to[i] - st.now[i]) > 5e-4 || Math.abs(st.speed[i]) > 5e-3) st.busy = true;
      });
      if (!st.busy) st.now = [...st.to];
      const [y, a, b] = st.now, tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-a, 1, -b).normalize());
      const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
      for (const p of this.pieces) {
        if (!p.standing || !p.part.nested || p.owner !== owner) continue;
        const pos = p.pos.clone(), quat = p.quat.clone();
        p.pos.set(p.part.p[0] * s - st.x, p.part.p[1] * s, p.part.p[2] * s - st.z).applyQuaternion(tilt);
        p.pos.x += st.x; p.pos.y += y; p.pos.z += st.z;
        p.quat.setFromEuler(new THREE.Euler(...p.part.r)).premultiply(tilt);
        for (const c of p.colliders) { c.setTranslation(p.pos); c.setRotation(p.quat); }
        if (p.mesh) { p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.quat); }
        else p.batch.setMatrixAt(p.id, m.compose(p.pos, p.quat, one));
        this.fx.moved?.(p, pos, quat);
      }
    }
  }

  /** What the hand can lift: loose or merely standing things up to 25 kg. */
  grabbable(hit) {
    const p = hit?.piece;
    if (!p || p.gone || p.barrel || hit.distance > 2.6) return null;
    this.measure(p);
    return p.mass <= 25 && Math.max(...p.ext) < 1.6 && (!p.standing || p.part.free) ? p : null;
  }

  grab(piece) {
    if (piece.standing) this.detach(piece);
    this.wake(piece);
    this.held = piece;
    for (const c of piece.colliders) c.setCollisionGroups(HELD); // it must not push its carrier around
  }

  /** Pull the held thing towards `target`; heavy things lag behind the hand. */
  carry(target, dt) {
    const p = this.held;
    if (!p) return;
    if (p.gone) { this.held = null; return; }
    this.wake(p);
    const at = p.body.translation(), k = Math.min(18, 60 / Math.sqrt(p.mass + 4));
    const v = new THREE.Vector3(target.x - at.x, target.y - at.y, target.z - at.z).multiplyScalar(k).clampLength(0, 9);
    p.body.setLinvel(v, true);
    const w = p.body.angvel(), calm = Math.exp(-dt * 8);
    p.body.setAngvel({ x: w.x * calm, y: w.y * calm, z: w.z * calm }, true);
    p.born = this.time; p.limit = 12; p.calm = 0; p.prevSpeed = 0;
    // a quick turn may leave it behind for a moment; caught behind something it slips out of the hand
    p.stuck = Math.hypot(target.x - at.x, target.y - at.y, target.z - at.z) > 0.8 ? (p.stuck || 0) + dt : 0;
    if (p.stuck > 0.7) this.release();
  }

  /** Let go, or throw with the ~120 J an arm can give. */
  release(dir) {
    const p = this.held;
    this.held = null;
    if (!p || p.gone) return;
    const small = Math.max(...p.ext) < 0.22;
    for (const c of p.colliders) c.setCollisionGroups(small ? SMALL : BIG);
    if (!dir) return;
    const v = dir.clone().multiplyScalar(Math.min(16, speedOf(120, p.mass + 0.6)));
    p.body.setLinvel(v, true);
    p.body.setAngvel({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) }, true);
    p.born = this.time;
    p.limit = 20;
    p.prevSpeed = v.length();
  }

  spawnPlayer(x, z) {
    this.player = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3).setTranslation(x, (this.ground?.height(x, z) ?? 0) + 0.9, z).setCollisionGroups(PLAYER));
    this.walker = this.world.createCharacterController(0.02);
    this.walker.enableAutostep(0.45, 0.15, false);
    this.walker.enableSnapToGround(0.25);
    this.walker.setMaxSlopeClimbAngle(0.96); // 55 degrees: out of a crater or up a river bank on foot
    this.walker.setMinSlopeSlideAngle(0.96);
    this.walker.setApplyImpulsesToDynamicBodies(true);
    this.walker.setCharacterMass(80);
  }

  /** Slide the player by `delta`, stopping at walls and stepping over rubble. */
  movePlayer(delta) {
    // wading: water holds the legs back, and every step stirs it
    const here = this.player.translation(), level = this.water?.level(here.x, here.z) ?? null, deep = level === null ? 0 : level - (here.y - 0.85);
    this.wadeSlow = deep > 0.25 ? 0.6 : 1; // how much of each step the water leaves
    if (deep > 0.05) {
      if (!this.wading) { this.wading = true; this.fx.splash?.(new THREE.Vector3(here.x, level, here.z), 0.6); }
      if ((this.stride = (this.stride ?? 0) + Math.hypot(delta.x, delta.z)) > 0.75) { this.stride = 0; this.water.ripple(here.x, here.z, 0.9); this.fx.wade?.(); }
      delta = { x: delta.x * this.wadeSlow, y: delta.y, z: delta.z * this.wadeSlow };
    } else this.wading = false;
    const go = (d) => (this.walker.computeColliderMovement(this.player, d, undefined, PLAYER), this.walker.computedMovement());
    let move = go(delta), grounded = this.walker.computedGrounded();
    // a move of a few millimetres never finds its way up a step (a sill, a stair): feel ahead with a longer one, and take it only if it climbs
    const want = Math.hypot(delta.x, delta.z);
    if (grounded && want > 1e-4 && want < 0.06 && Math.hypot(move.x, move.z) < want * 0.5) {
      const k = 0.06 / want, further = go({ x: delta.x * k, y: delta.y, z: delta.z * k });
      if (further.y > 0.02) move = further;
    }
    const at = this.player.translation();
    // debris landing on the player must not press them into the ground
    const next = { x: at.x + move.x, y: Math.max((this.ground?.height(at.x + move.x, at.z + move.z) ?? 0) + 0.8, at.y + move.y), z: at.z + move.z };
    this.player.setTranslation(next);
    return { ...next, grounded };
  }

  /** Open a door, or shut it: every part of it turns round its upright, away from whoever stands there. */
  useDoor(piece) {
    const { key, x, z } = piece.part.door;
    let door = this.doors.get(key);
    if (!door) {
      const parts = this.pieces.filter((p) => p.part.door?.key === key).map((p) => ({ p, pos: p.pos.clone(), quat: p.quat.clone() }));
      this.doors.set(key, (door = { parts, x: x * this.scale, z: z * this.scale, angle: 0, to: 0 }));
    }
    if (door.to) door.to = 0;
    else {
      // shut, the door runs from the hinge along u; turned a right angle it heads along (u.z, -u.x)
      const at = this.player?.translation() ?? { x: 0, z: 0 }, mid = door.parts[0].pos, ux = mid.x - door.x, uz = mid.z - door.z;
      door.to = uz * (at.x - mid.x) - ux * (at.z - mid.z) > 0 ? -1.75 : 1.75;
    }
    for (const { p } of door.parts) this.fx.undecal(p);
    return door.to !== 0;
  }

  doorOpen(piece) {
    return !!this.doors.get(piece.part.door.key)?.to;
  }

  swing(dt) {
    const turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    for (const door of this.doors.values()) {
      if (door.angle === door.to) continue;
      door.angle += Math.sign(door.to - door.angle) * Math.min(Math.abs(door.to - door.angle), dt * 3.2);
      turn.setFromAxisAngle(up, door.angle);
      for (const { p, pos, quat } of door.parts) {
        if (!p.standing || p.gone) continue;
        p.pos.set(pos.x - door.x, 0, pos.z - door.z).applyQuaternion(turn);
        p.pos.x += door.x; p.pos.y = pos.y; p.pos.z += door.z;
        p.quat.multiplyQuaternions(turn, quat);
        p.batch.setMatrixAt(p.id, m.compose(p.pos, p.quat, one));
        for (const c of p.colliders) { c.setTranslation(p.pos); c.setRotation(p.quat); }
      }
    }
  }

  /** Buildings have to be real when the player gets there: nearer by the front door, so that it can be opened. */
  visit(dt) {
    if (!this.player || (this.nextVisit = (this.nextVisit || 0) - dt) > 0) return;
    this.nextVisit = 0.2;
    const at = new THREE.Vector3().copy(this.player.translation());
    for (const o of this.sleepers.values()) {
      if (!o.enter) continue;
      const door = o.entrance && Math.hypot(o.entrance.x - at.x, o.entrance.z - at.z) < 3.2;
      if (o.box.distanceToPoint(at) < (door ? 3 : 1.6)) return this.rouse(o);
    }
  }

  /** Something heavy came down: what lies below takes the blow. */
  crush(piece, impact) {
    const at = piece.pos.clone(), reach = Math.max(...piece.ext) / 2 + 0.25;
    for (const o of this.sleepers.values()) if (o.box.distanceToPoint(at) < reach) { this.rouse(o); break; }
    const below = [];
    this.world.intersectionsWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(Math.min(reach, 1.5)), (c) => {
      const p = this.byCollider.get(c.handle);
      if (p && p !== piece && p.standing && p.owner !== piece.owner) below.push(p);
      return below.length < 4;
    });
    const E = 0.25 * piece.mass * impact * impact, down = new THREE.Vector3(0, -1, 0);
    for (const p of below) this.hit(p, p.pos.clone(), down, { E: E / below.length, p: (piece.mass * impact) / below.length });
  }

  step(dt) {
    if (this.ground) {
      this.ground.flush();
      this.clods.update(Math.min(dt, 0.05), (x, z) => this.ground.height(x, z), gfx.fade, this.water);
      this.water?.update(Math.min(dt, 0.05));
    }
    // one heavy job per frame: swap in a building, or let the blast work on it, or break things
    const wave = this.later[0];
    if (wave && !wave.object.awake) this.rouse(wave.object);
    else {
      if (wave) { this.later.shift(); this.explode(wave.at, wave.tnt, wave.object); }
      this.breakQueued();
    }
    this.burnDown();
    this.visit(dt);
    this.swing(dt);
    if (this.dirty) {
      this.dirty = false;
      for (const i of floating(this.links, this.grounded, (n) => this.pieces[n].standing)) this.detach(this.pieces[i]);
      this.collapse();
      // debris that rested on what just left has to fall too
      for (const piece of this.resting)
        if (piece.pos.y > 0.4 && this.freed.some((f) => piece.pos.y > f.y - 0.2 && Math.abs(piece.pos.x - f.x) < 1.2 && Math.abs(piece.pos.z - f.z) < 1.2))
          this.wake(piece);
      this.freed.length = 0;
    }
    // a slow machine gets slow motion, never a pile-up of catch-up steps
    this.acc = Math.min(this.acc + dt, STEP * (this.stepCost > 8 ? 1 : 2));
    let stepped = false;
    while (this.acc >= STEP) {
      this.world.timestep = STEP;
      const t0 = performance.now();
      this.tick++;
      this.world.step(this.events, this.hooks);
      this.stepCost = performance.now() - t0;
      this.acc -= STEP;
      this.time += STEP;
      stepped = true;
    }
    if (!stepped) return;
    this.slump(STEP);

    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    const landed = [];
    this.followBarrels(m, one);
    for (const piece of this.moving) {
      const body = piece.body;
      if (body.isSleeping()) { this.freeze(piece); continue; }
      const v = body.linvel();
      let speed = Math.hypot(v.x, v.y, v.z);
      // overlapping parts would otherwise be flung apart by the solver
      if (this.time - piece.born < 0.4 && speed > piece.limit) {
        const k = piece.limit / speed;
        body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
        speed = piece.limit;
      }
      const t = body.translation();
      piece.pos.set(t.x, t.y, t.z);
      piece.quat.copy(body.rotation());
      if (this.water) speed = this.swim(piece, body, speed);
      if (piece.mesh) {
        piece.mesh.position.copy(piece.pos);
        piece.mesh.quaternion.copy(piece.quat);
      } else piece.batch.setMatrixAt(piece.id, m.compose(piece.pos, piece.quat, one));
      const impact = piece.prevSpeed - speed;
      piece.prevSpeed = speed;
      if (impact > 2.2) landed.push([piece, impact]);
      if (piece.pos.y < -5) landed.push([piece, -1]);
      piece.calm = speed < 0.6 ? (piece.calm || 0) + STEP : 0;
      if (piece.drifting && this.time - piece.born < 12) continue;
      if (piece.calm > 0.7 || (this.time - piece.born > 5 && speed < 2.5)) this.freeze(piece);
    }
    let crushed = 0;
    for (const [piece, impact] of landed) {
      if (piece.gone) continue;
      if (impact < 0) { this.dispose(piece); continue; }
      const def = MATERIALS[piece.mat];
      this.fx.sound(def.sound, piece.pos, false, Math.min(1, impact / 8));
      const E = 0.25 * piece.mass * impact * impact; // half of the lost kinetic energy goes into the piece
      if (piece.part.fuel && impact > 5) this.fx.fuel?.(piece.pos);
      if (impact > 5) this.feed(piece, E);
      if (E > 4000 && crushed++ < 3) this.crush(piece, impact);
      if (E > this.crack(piece)) this.queue.push({ piece, at: piece.pos.clone(), velocity: new THREE.Vector3(), E });
      else if (impact > 4) this.fx.dust(piece.pos, def, 1);
    }
    // keep the body count bounded: oldest small debris goes first. A machine that needs too long for a step carries less of it
    this.load = this.load === undefined ? this.stepCost : this.load * 0.9 + this.stepCost * 0.1;
    this.room = THREE.MathUtils.clamp((this.room ?? 1) + (this.load > 6 ? -0.02 : 0.004), 0.35, 1);
    // the player may set the limit; then small parts knocked loose go as well, not only shards
    let extra = this.moving.size + this.resting.size - (gfx.debris || gfx.bodies) * this.room;
    for (const set of [this.resting, this.moving])
      for (const piece of set) {
        if (extra <= 0) break;
        if (gfx.debris ? this.isDebris(piece) : piece.gen > 0) { this.dispose(piece); extra--; }
      }
    this.clearAway();
  }

  /** A broken-off bit: a shard, or a small part knocked out of what it belonged to. Furniture that was only pushed is not one. */
  isDebris(piece) {
    return piece !== this.held && (piece.gen > 0 || (!!piece.counted && !!piece.ext && Math.max(...piece.ext) < 0.7));
  }

  /** Debris that has lain long enough, where the player wants that, shrinks away. */
  clearAway() {
    const fading = (this.fading ??= new Map());
    if (gfx.fade && this.time >= (this.sweepAt ?? 0)) {
      this.sweepAt = this.time + 0.5;
      for (const piece of this.resting) if (!fading.has(piece) && this.time - piece.settled > gfx.fade && this.isDebris(piece)) fading.set(piece, this.time);
    }
    if (!fading.size) return;
    const m = new THREE.Matrix4(), size = new THREE.Vector3();
    for (const [piece, since] of fading) {
      const left = 1 - (this.time - since) / 0.6;
      if (piece.gone || left <= 0) {
        fading.delete(piece);
        if (!piece.gone) this.dispose(piece);
      } else if (piece.mesh) piece.mesh.scale.setScalar(left);
      else piece.batch.setMatrixAt(piece.id, m.compose(piece.pos, piece.quat, size.setScalar(left)));
    }
  }

  get progress() {
    return this.broken / this.total;
  }

  destroy(scene) {
    this.dead = true;
    this.water?.dispose();
    this.ground?.dispose();
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isBatchedMesh) o.dispose();
      else if (o.isMesh) {
        o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose(); // its places and colours are buffers of their own
      }
    });
    this.geos.forEach((g, key) => stock.get(key) !== g && g.dispose());
    this.events.free();
    this.world.free();
  }
}

const shapes = new WeakMap(); // twenty cars share one set of solids
export function standingShape(solid, pts, grid = THREE.MathUtils.clamp(Math.cbrt(span(pts)) * 0.02, 0.003, 0.02)) {
  if (!shapes.has(solid)) shapes.set(solid, weld(solid, grid));
  return shapes.get(solid);
}

const span = (pts) => {
  let n = 1;
  for (let a = 0; a < 3; a++) {
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { if (p[a] < lo) lo = p[a]; if (p[a] > hi) hi = p[a]; }
    n *= hi - lo + 0.001;
  }
  return n;
};

const middle = (pts) => [0, 1, 2].map((a) => (Math.min(...pts.map((p) => p[a])) + Math.max(...pts.map((p) => p[a]))) / 2);

/** Vertices of the convex hull, or null when the set is flat or degenerate. */
function hullPoints(points) {
  let geo;
  try {
    geo = new ConvexGeometry(points.map(v3));
  } catch {
    return null; // collinear points: three's hull builder throws
  }
  const pos = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    seen.set(p.map((v) => v.toFixed(3)).join(), p);
  }
  geo.dispose();
  return seen.size >= 4 ? [...seen.values()] : null;
}
