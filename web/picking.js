// Rigid parts are built in contiguous patches (panels, wheels, ribs).
// A volley or a weld should not visit every triangle in a detailed chassis.
// Keep a small object-space bound per run of faces, shared by all clones.
// Only the surviving patches need exact tests on the current pose.
import * as T from 'three';

const cache = new WeakMap();
const a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3();
const local = new T.Ray(),
  inverse = new T.Matrix4(),
  point = new T.Vector3();
const run = 96 * 3;
function bounds(geo) {
  const position = geo.attributes.position,
    ids = geo.index.array;
  const patches = [];
  const morph = geo.morphAttributes.position;
  const pieces = geo.groups.length ? geo.groups : [{ start: 0, count: ids.length, materialIndex: 0 }];
  for (const { start, count, materialIndex } of pieces) {
    for (let i = start; i < start + count; i += run) {
      const end = Math.min(start + count, i + run);
      const box = new T.Box3();
      for (let k = i; k < end; k++) {
        const index = ids[k];
        a.fromBufferAttribute(position, index);
        box.expandByPoint(a);
        // The two relative track morphs affect disjoint vertices. Hull
        // vertices and tread ends must be eligible at every track phase.
        if (morph)
          for (const delta of morph) {
            b.fromBufferAttribute(delta, index);
            if (geo.morphTargetsRelative) b.add(a);
            box.expandByPoint(b);
          }
      }
      patches.push({ box, start: i, end, materialIndex });
    }
  }
  cache.set(geo, patches);
  return patches;
}
// Setting up bounds includes both poses of every track vertex. Move
// this work out of the first hit, especially for the two dense chassis.
export function preparePicking(body) {
  body.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    const geo = m.geometry;
    if (geo.index?.count >= run && !cache.has(geo)) bounds(geo);
  });
}
export function nearestHit(body, ray, accept = () => true) {
  let best = ray.far,
    hit;
  const slow = [];
  body.traverseVisible((mesh) => {
    if (!mesh.isMesh || !accept(mesh)) return;
    const geo = mesh.geometry;
    if (mesh.isSkinnedMesh || !geo.index || geo.index.count < run) {
      slow.length = 0;
      mesh.raycast(ray, slow);
      for (const x of slow)
        if (x.distance < best) {
          best = x.distance;
          hit = x;
        }
      return;
    }
    local.copy(ray.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    const ids = geo.index.array;
    for (const { box, start, end, materialIndex } of cache.get(geo) || bounds(geo)) {
      if (!local.intersectsBox(box)) continue;
      const mat = Array.isArray(mesh.material) ? mesh.material[materialIndex] : mesh.material;
      for (let i = start; i < end; i += 3) {
        mesh.getVertexPosition(ids[i], a);
        mesh.getVertexPosition(ids[i + 1], b);
        mesh.getVertexPosition(ids[i + 2], c);
        if (
          !(mat.side === T.BackSide
            ? local.intersectTriangle(c, b, a, true, point)
            : local.intersectTriangle(a, b, c, mat.side === T.FrontSide, point))
        )
          continue;
        point.applyMatrix4(mesh.matrixWorld);
        const distance = ray.ray.origin.distanceTo(point);
        if (distance >= best || distance < ray.near) continue;
        best = distance;
        hit = { distance, point: point.clone(), object: mesh };
      }
    }
  });
  return hit;
}
