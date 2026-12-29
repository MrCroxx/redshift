import * as T from 'three';
import { ease } from './kinematics.js';

// The snap leaves a curved sheet of compressed mist on the near face of
// the victim. It shears apart across the incoming axis. The folds follow
// the six flutes on each half of the shell, fading before the next blow.
const steps = 64;
const profile = [
  // depth behind the edge, nacre tint and density
  [0, 0xffedba, 0],
  [0.014, 0xffdca5, 0.94],
  [0.04, 0xfcfff3, 1],
  [0.08, 0x88eee5, 0.62],
  [0.134, 0x329baa, 0.37],
  [0.22, 0x212639, 0.25],
  [0.49, 0x9f8191, 0.09],
  [1, 0x8eede1, 0],
].map(([depth, tint, density]) => ({ depth, color: new T.Color(tint), density }));

export function pressureFronts(scene) {
  const capacity = 20,
    strips = 3,
    n = profile.length,
    stride = (steps + 1) * n,
    size = capacity * strips * stride;
  const geometry = new T.BufferGeometry();
  const attribute = (name, channels) => {
    const data = new T.BufferAttribute(new Float32Array(size * channels), channels);
    data.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, data);
    return data;
  };
  const pos = attribute('position', 3),
    rgba = attribute('color', 4);
  const indices = [];
  for (let base = 0; base < size; base += stride)
    for (let j = 0; j < steps; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = base + j * n + i;
        indices.push(a, a + 1, a + n, a + n, a + 1, a + n + 1);
      }
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Shell pressure front';
  mesh.frustumCulled = false;
  scene.add(mesh);
  const axis = new T.Vector3(),
    up = new T.Vector3(),
    v = new T.Vector3();
  let count = 0;
  return {
    reset() {
      count = 0;
      mesh.visible = false;
    },
    snap({ a, b, side, seed }, t) {
      if (count >= capacity || side.lengthSq() === 0) return;
      const d = axis.subVectors(b, a).length();
      if (d < 1e-5) return;
      axis.divideScalar(d);
      up.crossVectors(side, axis);
      const expansion = 1 - (1 - t) ** 3;
      const span = Math.min(0.58, 0.19 + 0.304 * d);
      const fade = 1 - ease((t - 0.025) / 0.94);
      let at = count++ * strips * stride;
      for (let layer = 0; layer < strips; layer++) {
        const inner = layer !== 0;
        const tilt = inner ? (layer === 1 ? 1 : -1) : 0;
        const width = span * (0.76 + 0.68 * expansion) * (inner ? 0.74 : 1);
        const length = Math.min(d, 1.17);
        for (let j = 0; j <= steps; j++) {
          const x = (2 * j) / steps - 1;
          const rim = Math.max(0, 1 - x * x);
          const fold = Math.cos(x * 12 * Math.PI);
          const scallop = (0.013 * Math.abs(x) + 0.004 * expansion) * (1 - fold);
          const breakup = Math.sin(seed + x * 5 + t * 2.9) + 0.38 * Math.sin(x * 10 - t * 6);
          const split = 1 - ease((t - 0.22) * 1.91) * ease(1 - 1.45 * Math.abs(x) - 0.09 * fold);
          const alpha = fade * rim ** 0.53 * split * (inner ? 0.59 : 1);
          const ridge =
            length * ((inner ? 0.43 : 0) + 0.71 * (1 - Math.sqrt(rim)) + scallop * (0.31 + t));
          const curl = tilt * (0.168 + 0.092 * t) * rim + 0.076 * x + 0.057 * t * breakup;
          const rise = (0.213 + 0.025 * breakup) * expansion;
          for (const { depth, color, density } of profile) {
            const drag = depth * length * (inner ? 0.37 : 0.78) * (0.91 + 0.09 * fold);
            v.copy(b)
              .addScaledVector(axis, rise - ridge - drag)
              .addScaledVector(side, x * width * (1 - 0.49 * depth))
              .addScaledVector(up, curl * (1 - depth) + 0.075 * Math.sin(depth * Math.PI) * rim);
            pos.setXYZ(at, v.x, v.y, v.z);
            rgba.setXYZW(at++, color.r, color.g, color.b, density * alpha);
          }
        }
      }
    },
    upload() {
      if (!count) return;
      mesh.visible = true;
      geometry.setDrawRange(0, count * strips * steps * (n - 1) * 6);
      for (const attr of [pos, rgba]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * strips * stride * attr.itemSize);
        attr.needsUpdate = true;
      }
    },
  };
}
