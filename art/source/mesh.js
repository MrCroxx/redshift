import * as T from 'three';
import { finishes } from './tooling.js';

export function geometry(p, team = 0, ao) {
  const g = new T.BufferGeometry(),
    count = p.vertices.length / 3;
  if (ao && ao.length !== count)
    throw new Error('Stale occlusion for ' + p.name + '. Run npm run assets');
  const colours = new Float32Array(p.colors),
    indices = finishes.map(() => []);
  for (let face = 0; face < p.slots.length; face++) {
    const slot = p.slots[face],
      base = 3 * face;
    indices[slot].push(base, base + 1, base + 2);
    for (let v = base; v < base + 3; v++) {
      const k = v * 3;
      if (team && slot === 3) {
        const value = colours[k];
        colours.set(
          team === 2
            ? [0.47 * value, 0.125 * value, 0.98 * value]
            : [0.012 * value, 0.39 * value, 0.98 * value],
          k,
        );
      }
      const a = ao ? ao[v] / 255 : 1;
      for (let j = k; j < k + 3; j++) colours[j] = Math.min(1, colours[j] * a);
    }
  }
  g.userData.partEnds = p.partEnds;
  g.userData.modules = p.modules;
  g.setAttribute('position', new T.Float32BufferAttribute(p.vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(p.uv, 2));
  g.setAttribute('color', new T.BufferAttribute(colours, 3));
  if (p.bones) {
    const joints = new Uint16Array(count * 4),
      weights = new Float32Array(count * 4);
    p.bones.forEach(({ start, end }, i) => {
      for (let k = start; k < end; k++) {
        joints[k * 4] = i;
        weights[k * 4] = 1;
      }
    });
    g.setAttribute('skinIndex', new T.BufferAttribute(joints, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
  }
  g.computeVertexNormals();
  // Curved sheet metal uses the continuous surface normal across each patch.
  for (const { start, normals } of p.surfaces ?? []) g.attributes.normal.array.set(normals, start);
  if (p.pivot) g.translate(...p.pivot.map((v) => -v));
  let offset = 0;
  indices.forEach((list, i) => {
    if (list.length) g.addGroup(offset, list.length, i);
    offset += list.length;
  });
  g.setIndex(indices.flat());
  return g;
}
