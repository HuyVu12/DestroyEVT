import earcut from 'https://cdn.jsdelivr.net/npm/three@0.180.0/src/extras/lib/earcut.js';
import { shatter } from './shatter.js';

const triangulate = (flat) => {
  const ix = earcut(flat.flat()), out = [];
  for (let i = 0; i < ix.length; i += 3) out.push([ix[i], ix[i + 1], ix[i + 2]]);
  return out;
};
onmessage = ({ data: { job } }) => {
  const shards = shatter(job, triangulate);
  postMessage({ shards }, shards.map((s) => s.solid.data.buffer));
};
postMessage({ ready: true });
