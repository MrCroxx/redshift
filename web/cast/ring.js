import * as T from 'three';
import { large, radius } from '../../roster.js';

// Ground-conforming open arcs. Match depth testing means that a low-angle
// camera sees the near arc, with the far arc hidden under the hull.
export function selectionRing(scene, height) {
  const steps = 32,
    len = (steps + 1) * 4;
  const geometry = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(len * 2 * 3), 3);
  xyz.setUsage(T.DynamicDrawUsage);
  const indices = [],
    directions = [];
  for (let j = 0; j < 4; j++)
    for (let i = 0; i <= steps; i++) {
      const a = (j * Math.PI) / 2 + 0.072 + ((Math.PI / 2 - 0.144) * i) / steps;
      const start = directions.length * 2;
      directions.push([Math.cos(a), Math.sin(a)]);
      if (i !== steps) indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    }
  geometry.setAttribute('position', xyz);
  geometry.setIndex(indices);
  const surface = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const marker = new T.Mesh(geometry, surface);
  marker.frustumCulled = false;
  marker.visible = false;
  scene.add(marker);
  return (a, pixel) => {
    marker.visible = !!a;
    if (!a) return;
    const u = a.motion.u;
    const { x, z } = a.root.position;
    const size = Math.max(13 * pixel, large(u) ? 2.03 : 1.28 * (radius[u.kind] ?? 0.67));
    const thickness = Math.max(0.007, 2.1 * pixel);
    surface.color.setHex([0xff995d, 0x66dfff, 0xcb94ff][u.team]);
    for (let i = 0; i < directions.length; i++) {
      const [c, s] = directions[i];
      for (let j = 0; j < 2; j++) {
        const r = size + thickness * j;
        const px = x + c * r,
          pz = z + s * r;
        xyz.setXYZ(i * 2 + j, px, height(px, pz) + 0.038, pz);
      }
    }
    xyz.needsUpdate = true;
  };
}
