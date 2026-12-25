// node test.mjs
import assert from 'node:assert/strict';
import { unsupported, TARGETS } from './voxels.js';

const v = (j, on = true) => ({ i: 0, j, k: 0, on });
assert.equal(unsupported([v(0), v(1), v(2)]).length, 0);
assert.deepEqual(unsupported([v(0), v(1, false), v(2), v(3)]).map((x) => x.j), [2, 3]);

// Every model must stand on its own, otherwise parts drop on the first hit.
for (const [name, build] of Object.entries(TARGETS)) {
  const voxels = [...build().cells.values()].map((c) => ({ ...c, on: true }));
  const floating = unsupported(voxels);
  assert.equal(floating.length, 0, `${name}: ${floating.length} floating, e.g. ${JSON.stringify(floating[0])}`);
  console.log(name, voxels.length, 'voxels ok');
}
