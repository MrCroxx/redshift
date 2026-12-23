// Both levels of detail sample the same curved arms in hull coordinates.
// Positive Z points out of the open aperture.
export const pivot = [0, 0.534, -0.118];
export const hinge = [0.211, 0.643, 0.168];
export const aperture = [0, 0.641, 1.284];

export function jaw(t) {
  const bow = Math.sin(t * Math.PI);
  const x = 0.198 + 0.116 * bow - 0.113 * t ** 4;
  const y = 0.631 + 0.046 * bow + 0.01 * t;
  const z = 0.057 + 1.227 * t;
  const w = 0.129 - 0.068 * t - 0.042 * t ** 6;
  const h = 0.089 - 0.049 * t - 0.021 * t ** 5;
  return { x, y, z, w, h };
}

// Convex sections, tapering in both axes. The front is capped, with
// a polished bevel along the inner return.
export function sweep(p, side, count, sample, finish) {
  let a;
  for (let i = 0; i <= count; i++) {
    const b = sample(i / count).map(([x, y, z]) => [side * x, y, z]);
    const n = b.length;
    if (a)
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n,
          quad = [a[j], a[k], b[k], b[j]];
        if (side < 0) quad.reverse();
        p.quad(...quad, finish(j, i));
      }
    if (i === 0 || i === count) {
      const cap = (i === 0) === side > 0 ? b.slice().reverse() : b;
      for (let j = 1; j < n - 1; j++) p.tri(cap[0], cap[j], cap[j + 1], finish(0, i));
    }
    a = b;
  }
}
export function spar(t) {
  const { x, y, z, w, h } = jaw(t);
  return [
    [-0.92, -0.63],
    [-0.43, -1],
    [0.52, -0.88],
    [1, -0.27],
    [0.95, 0.23],
    [0.18, 0.97],
    [-0.73, 0.69],
    [-0.92, 0.46],
  ].map(([a, b]) => [x + w * a, y + h * b, z]);
}
