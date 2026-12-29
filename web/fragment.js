import * as T from 'three';
import { clamp } from './kinematics.js';

// Broken assemblies share the source vertex buffers, so geometry bounds
// also include other parts. Keep the outermost *drawn* vertices in 26
// directions. The support points travel with the part as it tumbles.
function support(carrier) {
  const directions = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (x || y || z)
          directions.push({ axis: new T.Vector3(x, y, z), distance: -Infinity, point: new T.Vector3() });
      }
  carrier.updateWorldMatrix(true, true);
  const inverse = carrier.matrixWorld.clone().invert();
  const v = new T.Vector3();
  carrier.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { index, attributes } = mesh.geometry;
    const local = new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    const n = index ? index.count : attributes.position.count;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(attributes.position, index ? index.getX(i) : i).applyMatrix4(local);
      for (const d of directions) {
        const projection = d.axis.dot(v);
        if (projection <= d.distance) continue;
        d.distance = projection;
        d.point.copy(v);
      }
    }
  });
  return directions.map((d) => d.point);
}

// The detachment transform is exact at t=0. Project the spinning piece
// onto the terrain to solve first contact, then lose angular and horizontal
// momentum to one bounce and a short skid. No incremental frame integration.
export function toss(carrier, height, angle, speed, lift, spin, onLand) {
  const base = carrier.position.clone(),
    root = carrier.parent.position;
  const dx = Math.sin(angle) * speed,
    dz = Math.cos(angle) * speed;
  const points = support(carrier);
  const location = new T.Vector3(),
    v = new T.Vector3();
  const axis = new T.Vector3(Math.cos(angle), 0, -Math.sin(angle));
  const up = new T.Vector3(0, 1, 0),
    turn = new T.Quaternion();
  function sample(t, after = 0) {
    const coast = after * (2 - after);
    const travel = t + 0.066 * coast;
    const rotation = t + 0.048 * coast;
    carrier.position.set(base.x + dx * travel, base.y + lift * t - 5.35 * t * t, base.z + dz * travel);
    carrier.quaternion
      .setFromAxisAngle(axis, spin * rotation)
      .premultiply(turn.setFromAxisAngle(up, -spin * rotation * 0.57));
    let floor = -Infinity;
    for (const p of points) {
      v.copy(p).applyQuaternion(carrier.quaternion);
      const x = root.x + carrier.position.x + v.x,
        z = root.z + carrier.position.z + v.z;
      const ground = height(x, z);
      const level = ground - root.y - v.y;
      if (level > floor) {
        floor = level;
        location.set(x, ground, z);
      }
    }
    return floor;
  }
  let lo = 0,
    hi = 0.05;
  while (hi < 2 && sample(hi) < carrier.position.y) {
    lo = hi;
    hi += 0.05;
  }
  for (let i = 0; i < 11; i++) {
    const t = (lo + hi) / 2;
    if (sample(t) < carrier.position.y) lo = t;
    else hi = t;
  }
  const landing = hi;
  sample(landing);
  const contact = location.clone();
  sample(0);
  let touched = false;
  return (age) => {
    const after = clamp((age - landing) / 0.27);
    const floor = sample(Math.min(age, landing), after);
    if (age < landing) return;
    carrier.position.y = floor + 0.19 * after * (1 - after);
    if (!touched) {
      touched = true;
      onLand?.(contact, landing);
    }
  };
}
