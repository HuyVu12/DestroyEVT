// Picture quality. ratio: pixels per CSS pixel at most. bodies: loose pieces kept. cars, trees: share of the city's. far: view distance in m. detail: beyond this many metres cars and trees are simplified.
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const LEVELS = {
  low: { detail: 16, ratio: 0.75, floor: 0.6, samples: 0, shadow: 1024, bloom: false, bodies: 220, cars: 0.5, trees: 0.4, far: 130, shards: 0.6, every: 3 },
  mid: { detail: 30, ratio: 1, floor: 0.6, samples: 2, shadow: 1536, bloom: false, bodies: 400, cars: 0.8, trees: 0.8, far: 190, shards: 0.8, every: 2 },
  high: { detail: 55, ratio: 1.75, floor: 0.7, samples: 4, shadow: 2048, bloom: true, bodies: 600, cars: 1, trees: 1, far: 260, shards: 1, every: 2 },
};
/** The level in use; every module reads it live. */
export const gfx = { name: '', ...LEVELS.mid };
