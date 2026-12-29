import * as T from 'three';
import { clamp } from './kinematics.js';

// One reusable strip buffer for every live jet. The meniscus, narrowing
// thread and pinch points follow the same curve as the release socket.
export function resinStreams(scene) {
  const capacity = 32,
    steps = 24,
    ring = 9,
    vertices = capacity * (steps + 1) * ring;
  const index = [];
  for (let i = 0; i < capacity; i++)
    for (let j = 0; j < steps; j++) {
      const row = (i * (steps + 1) + j) * ring;
      for (let k = 0; k < ring; k++) {
        const a = row + k,
          b = row + ((k + 1) % ring);
        index.push(a, b, a + ring, b, b + ring, a + ring);
      }
    }
  const geometry = new T.BufferGeometry();
  const buffer = (name) => {
    const attr = new T.BufferAttribute(new Float32Array(vertices * 3), 3);
    attr.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, attr);
    return attr;
  };
  const pos = buffer('position'),
    normal = buffer('normal'),
    color = buffer('color');
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const mesh = new T.Mesh(
    geometry,
    new T.MeshPhongMaterial({
      vertexColors: true,
      specular: 0xf0ffd3,
      shininess: 86,
    }),
  );
  mesh.frustumCulled = false;
  scene.add(mesh);
  const angles = Array.from({ length: ring }, (_, j) => [
    Math.cos((2 * Math.PI * j) / ring),
    Math.sin((2 * Math.PI * j) / ring),
  ]);
  const p = new T.Vector3(),
    tangent = p.clone(),
    axis = p.clone(),
    radial = p.clone(),
    n = p.clone();
  let count = 0;
  return {
    reset() {
      count = 0;
      mesh.visible = false;
    },
    strand({ path, side, seed, span }, head, size) {
      if (count === capacity || head - span >= 1 || head <= 0) return;
      const first = Math.max(0, head - span),
        last = Math.min(1, head);
      let v = count++ * (steps + 1) * ring;
      for (let i = 0; i <= steps; i++) {
        const u = first + ((last - first) * i) / steps;
        const back = clamp((head - u) / span);
        const lobe = Math.exp(-((back - 0.105) ** 2) / 0.011);
        const narrow =
          0.27 + 0.11 * Math.sin(23 * back + seed + head * 9) + 0.077 * Math.cos(34 * back + head * 5);
        const w = size * (0.84 * lobe + narrow * (1 - back) ** 0.54) * Math.min(1, Math.sqrt(back * 13));
        path.getPoint(u, p);
        tangent
          .subVectors(path.v1, path.v0)
          .multiplyScalar(1 - u)
          .addScaledVector(axis.subVectors(path.v2, path.v1), u)
          .normalize();
        axis.crossVectors(tangent, side).normalize();
        const spread = back * back * size * Math.min(u * 9, 1);
        p.addScaledVector(side, spread * 0.54 * Math.sin(seed + 8 * back + head * 4));
        p.y -= spread * (0.55 + 0.21 * Math.cos(seed + back * 21));
        for (const [x, y] of angles) {
          radial.copy(side).multiplyScalar(x).addScaledVector(axis, y);
          const r = w * (1 + 0.086 * Math.sin(2 * x + 3 * y + back * 17 + seed));
          pos.setXYZ(v, p.x + r * radial.x, p.y + r * radial.y, p.z + r * radial.z);
          n.copy(radial)
            .addScaledVector(tangent, (0.09 - back) * lobe * 4 + (i === steps ? 1.8 : 0))
            .normalize();
          normal.setXYZ(v, n.x, n.y, n.z);
          color.setXYZ(v, 0.217 + 0.1 * lobe, 0.345 + 0.094 * lobe + 0.039 * x, 0.048 + 0.018 * lobe);
          v++;
        }
      }
    },
    upload() {
      if (!count) return;
      for (const a of [pos, normal, color]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * (steps + 1) * ring * 3);
        a.needsUpdate = true;
      }
      geometry.setDrawRange(0, count * steps * ring * 6);
      mesh.visible = true;
    },
  };
}
