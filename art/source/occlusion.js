import { Vector3 } from 'three';

// Cosine-weighted ambient visibility on the assembled rest pose. Accept
// indexed and flat triangle streams without changing the vertex order.
export function ambientLight(pos, normal, index, res = 640, samples = 64) {
  const count = pos.length / 3;
  const X = new Float32Array(count),
    Y = X.slice(),
    Z = X.slice(),
    light = X.slice(),
    total = X.slice();
  const reverse = index ? X.slice() : null;
  let radius = 0;
  for (let i = 0; i < pos.length; i += 3)
    radius = Math.max(radius, Math.hypot(pos[i], pos[i + 1], pos[i + 2]));
  const scale = (res / 2 - 3) / radius,
    depth = new Float32Array(res * res);
  for (let j = 0; j < samples; j++) {
    const dir = new Vector3().setFromSphericalCoords(
      1,
      Math.acos(1 - ((j + 0.5) * 2) / samples),
      j * 2.39996323,
    );
    const right = new Vector3(dir.z, 0, -dir.x).normalize(),
      up = new Vector3().crossVectors(dir, right);
    depth.fill(-Infinity);
    const v = new Vector3();
    for (let i = 0; i < count; i++) {
      v.fromArray(pos, 3 * i).multiplyScalar(scale);
      X[i] = v.dot(right) + res / 2;
      Y[i] = v.dot(up) + res / 2;
      Z[i] = v.dot(dir);
    }
    for (let face = 0; face < (index?.length ?? count); face += 3) {
      const i = index ? index[face] : face,
        j = index ? index[face + 1] : face + 1,
        k = index ? index[face + 2] : face + 2;
      const x = X[i],
        y = Y[i],
        z = Z[i],
        ax = X[j] - x,
        ay = Y[j] - y,
        bx = X[k] - x,
        by = Y[k] - y;
      const area = ax * by - ay * bx;
      if (Math.abs(area) < 1e-7) continue;
      const left = Math.ceil(Math.min(x, X[j], X[k])),
        right = Math.max(x, X[j], X[k]);
      const bottom = Math.ceil(Math.min(y, Y[j], Y[k])),
        top = Math.max(y, Y[j], Y[k]);
      for (let b = bottom; b <= top; b++)
        for (let a = left; a <= right; a++) {
          const u = ((a - x) * by - (b - y) * bx) / area,
            w = ((b - y) * ax - (a - x) * ay) / area;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const pixel = b * res + a;
          depth[pixel] = Math.max(depth[pixel], z + u * (Z[j] - z) + w * (Z[k] - z));
        }
    }
    for (let i = 0; i < count; i++) {
      const weight = v.fromArray(normal, i * 3).dot(dir);
      if (weight <= 0) {
        // Parametric skins may be wound towards the cavity. Take the
        // brighter hemisphere for paper-thin, double-sided surfaces.
        if (reverse && weight < 0) {
          const k = Math.round(Y[i]) * res + Math.round(X[i]);
          if (depth[k] < Z[i] - 0.94 / weight) reverse[i] -= weight;
        }
        continue;
      }
      total[i] += weight;
      const k = Math.round(Y[i]) * res + Math.round(X[i]);
      if (depth[k] < Z[i] + 0.94 / weight) light[i] += weight;
    }
  }
  return { light, total, scale, reverse };
}
