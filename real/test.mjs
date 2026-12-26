// node real/test.mjs
import assert from 'node:assert/strict';
import { MODELS, structure, floating, worldPoints, weakLevels } from './models.js';
import { BUILDINGS } from './buildings.js';
import { splitPoints } from './fracture.js';
import { cutSolid, dentSolid, weld, cells, volumeOf, extremePoints, INSIDE } from './meshcut.js';
import { ARMS, energy, speedAfter, penetrate, blast, stressRatio } from './physics.js';

// every model must be fully supported before the first hit
for (const [name, build] of Object.entries(MODELS)) {
  const { parts } = build();
  const { links, grounded } = structure(parts);
  const loose = floating(links, grounded, () => true);
  assert.equal(loose.length, 0, `${name}: ${loose.length} floating, e.g. ${JSON.stringify(parts[loose[0]])}`);
  assert.ok(parts.every((p) => worldPoints(p).every((q) => q.every(Number.isFinite))), name + ': bad numbers');
  console.log(name, parts.length, 'parts ok');
}

// cutting a cube keeps every point on its own side of the plane and loses no corner
const cube = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
const [a, b] = splitPoints(cube, [1, 0, 0], 0.25);
assert.ok(a.every((p) => p[0] >= 0.25 - 1e-9) && b.every((p) => p[0] <= 0.25 + 1e-9));
assert.equal(a.filter((p) => p[0] === 1).length, 4);
assert.equal(b.filter((p) => p[0] === -1).length, 4);
console.log('fracture ok');

// real sizes in metres
const height = (name) => Math.max(...MODELS[name]().parts.flatMap((p) => worldPoints(p).map((q) => q[1]))) * MODELS[name]().scale;
assert.ok(height('rocket') > 58 && height('rocket') < 70, 'rocket ' + height('rocket'));
assert.ok(height('house') > 4 && height('house') < 6, 'house ' + height('house'));

// a tall structure survives losing a few supports, then leans towards the hole
const { parts, supports } = MODELS.rocket();
assert.deepEqual(weakLevels(parts, supports, () => true), []);
const level = parts.map((p, i) => i).filter((i) => parts[i].bear === 'hull' && parts[i].band === 3);
const facing = [...level].sort((a, b) => parts[b].p[0] - parts[a].p[0]);
const fallen = (n) => weakLevels(parts, supports, (i) => !facing.slice(0, n).includes(i));
assert.deepEqual(fallen(3), [], 'three of eighteen panels gone: still up');
const [fall] = fallen(9);
assert.equal(fall.y, parts[level[0]].p[1]);
assert.ok(fall.lean[0] > 0.9, 'leans towards +x');
const pillars = parts.map((p, i) => i).filter((i) => parts[i].band === -1);
assert.equal(weakLevels(parts, supports, (i) => i !== pillars[0]).length, 0, 'one of four pillars gone: still up');
assert.equal(weakLevels(parts, supports, (i) => i !== pillars[0] && i !== pillars[1]).length, 1, 'two gone: down');
const home = MODELS.house(), row = home.parts.map((p, i) => i).filter((i) => home.parts[i].band === 5);
assert.equal(weakLevels(home.parts, home.supports, (i) => !row.slice(0, 6).includes(i)).length, 0, 'a hole in the wall does not bring the house down');
assert.equal(weakLevels(home.parts, home.supports, (i) => !row.includes(i) || row.indexOf(i) > row.length * 0.7).length, 1);
console.log('scale and collapse ok');

// city buildings: nothing floats, one lost column is survived, losing a storey's columns is not
for (const [name, build] of Object.entries(BUILDINGS)) {
  const { parts, supports } = build(), { links, grounded } = structure(parts, 0.02);
  const loose = floating(links, grounded, () => true);
  assert.equal(loose.length, 0, `${name}: ${loose.length} floating, e.g. ${JSON.stringify(parts[loose[0]])}`);
  assert.ok(parts.every((p) => worldPoints(p).every((q) => q.every(Number.isFinite))), name + ': bad numbers');
  assert.deepEqual(weakLevels(parts, supports, () => true), [], name + ' stands');
  const columns = parts.map((p, i) => i).filter((i) => parts[i].bear === 'c' && parts[i].band === 0);
  for (const gone of columns) assert.deepEqual(weakLevels(parts, supports, (i) => i !== gone), [], name + ' survives one lost column');
  assert.equal(weakLevels(parts, supports, (i) => !columns.slice(1).includes(i)).length, 1, name + ' falls on its last column');
  assert.equal(floating(links, grounded, (i) => parts[i].band === undefined || parts[i].band > 0).length, 0, name + ': walls alone still touch');
  console.log(name, parts.length, 'parts ok,', columns.length, 'columns');
}

// every floor can be walked: from the way in, or from the head of the stairs below, to the foot of the next flight
for (const [name, build] of Object.entries(BUILDINGS)) {
  const { parts, way } = build(), CELL = 0.1, BODY = 0.29;
  const boxes = parts.filter((p) => !p.door && !p.ghost).map((p) => { const pts = worldPoints(p); return [0, 1, 2].map((a) => [Math.min(...pts.map((q) => q[a])), Math.max(...pts.map((q) => q[a]))]); });
  const [hx, hz] = [way.door[0] - 0.545, way.door[1] + 0.7];
  boxes.push([[hx - 0.2, hx + 0.03], [0, 2.4], [hz - 1.09, hz]]); // the front door, standing open
  for (let f = 0; f < way.floors; f++) {
    const floor = f * way.high + 0.17, blocked = new Set(), key = (i, j) => `${i},${j}`;
    for (const [[x0, x1], [y0, y1], [z0, z1]] of boxes) {
      if (y1 < floor + 0.25 || y0 > floor + 1.6) continue;
      for (let i = Math.ceil((x0 - BODY) / CELL); i <= (x1 + BODY) / CELL; i++) for (let j = Math.ceil((z0 - BODY) / CELL); j <= (z1 + BODY) / CELL; j++) blocked.add(key(i, j));
    }
    const at = ([x, z]) => [Math.round(x / CELL), Math.round(z / CELL)];
    const [si, sj] = at(f ? way.top : way.door), [ti, tj] = at(way.bottom), seen = new Set([key(si, sj)]), todo = [[si, sj]];
    while (todo.length) {
      const [i, j] = todo.pop();
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (Math.abs(a) > 100 || Math.abs(b) > 100 || seen.has(key(a, b)) || blocked.has(key(a, b))) continue;
        seen.add(key(a, b));
        todo.push([a, b]);
      }
    }
    assert.ok(seen.has(key(ti, tj)) && !blocked.has(key(si, sj)), `${name} floor ${f}: no way to the stairs (start ${blocked.has(key(si, sj)) ? 'blocked' : 'free'})`);
  }
}
console.log('walkable floors ok');

// ---------- meshes ----------
/** Closed box as a solid. */
function boxSolid(w, h, d) {
  const c = (i) => [(i & 1 ? w : -w) / 2, (i & 2 ? h : -h) / 2, (i & 4 ? d : -d) / 2, 0, 1, 0, 0, 0, 0, 0, 0];
  const tris = [[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 6, 7], [2, 7, 3], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5]];
  return { data: Float32Array.from(tris.flat().flatMap(c)), mat: tris.map(() => 0) };
}
const fan = (loop) => loop.slice(2).map((_, i) => [0, i + 1, i + 2]);
const whole = boxSolid(1, 2, 0.5);
assert.ok(Math.abs(volumeOf(whole) - 1) < 1e-6);
const [front, back] = cutSolid(whole, [1, 0, 0], 0.2, { triangulate: fan });
assert.ok(Math.abs(volumeOf(front) - 0.3) < 1e-4 && Math.abs(volumeOf(back) - 0.7) < 1e-4, 'both halves are closed');
assert.ok(front.mat.includes(INSIDE) && back.mat.includes(INSIDE));
const torn = cutSolid(whole, [0.6, 0.8, 0], 0.1, { rough: 0.02, triangulate: fan });
assert.ok(Math.abs(volumeOf(torn[0]) + volumeOf(torn[1]) - 1) < 0.01, 'a torn cut loses nothing: ' + (volumeOf(torn[0]) + volumeOf(torn[1])));
assert.ok(volumeOf(dentSolid(whole, [0, 1, 0], [0, -1, 0], 0.3, 0.05)) < 1);
assert.equal(extremePoints(whole).length, 8);
assert.ok(cells(whole).length >= 8);
const shape = weld(whole, 0.01);
assert.ok(shape.vertices.length === 24 && shape.indices.length === 36, 'corners shared, no triangle lost');
assert.ok(cells(whole, 0.7, 2).length <= 8);
console.log('mesh cutting ok');

// ---------- formulas against published figures ----------
assert.ok(Math.abs(energy(ARMS.pistol.m, ARMS.pistol.v) - 518) < 5, '9 mm is about 500 J');
assert.ok(Math.abs(energy(ARMS.rifle.m, ARMS.rifle.v) - 2019) < 10, '7.62x39 is about 2000 J');
assert.ok(speedAfter(ARMS.rifle, 100) > 600 && speedAfter(ARMS.rifle, 100) < 700, 'about 640 m/s left at 100 m');
assert.ok(Math.abs(blast(1, 5).pressure - (84 / 5 + 270 / 25 + 700 / 125)) < 1e-9);
assert.ok(Math.abs(blast(8, 10).pressure - blast(1, 5).pressure) < 1e-9, 'cube root scaling');
const throughDoor = penetrate(energy(ARMS.rifle.m, ARMS.rifle.v), ARMS.rifle.d, 30, 0.04), intoSteel = penetrate(518, 0.009, 1200, 0.01);
assert.ok(throughDoor.left > 1500 && intoSteel.left === 0, 'a rifle goes through a door, a pistol stops in 10 mm steel');
const ring = Array.from({ length: 18 }, (_, i) => [Math.cos((i / 18) * Math.PI * 2), Math.sin((i / 18) * Math.PI * 2)]);
assert.ok(Math.abs(stressRatio(ring, 18) - 1) < 1e-6 && stressRatio(ring.slice(0, 9), 18) > 3 && stressRatio(ring.filter((_, i) => i % 2), 18) < 2.1);
console.log('physics formulas ok');

