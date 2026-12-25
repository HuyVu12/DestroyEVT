/** Cut a convex point set with the plane dot(n, p) = d. Returns [front, back]. */
export function splitPoints(points, n, d) {
  const side = points.map((p) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d);
  const front = points.filter((_, i) => side[i] >= 0);
  const back = points.filter((_, i) => side[i] <= 0);
  // every segment crossing the plane adds a point to both halves; the hull drops the interior ones
  for (let i = 0; i < points.length; i++)
    for (let j = 0; j < points.length; j++) {
      if (!(side[i] > 0 && side[j] < 0)) continue;
      const t = side[i] / (side[i] - side[j]);
      const q = points[i].map((v, a) => v + (points[j][a] - v) * t);
      front.push(q);
      back.push(q);
    }
  return [front, back];
}
