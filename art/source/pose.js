import * as T from 'three';

const stance = 0.22;
const sweep = 0.2;
export const sprintStride = sweep / stance;

// Solve a two-link leg against a foot path. The supporting boot travels
// backwards at ground speed. The returning boot clears the ground.
export function pose(j, { phase = 0, run = 0, time = 0, aim = 0, kick = 0, sprint = false } = {}) {
  const beat = phase * Math.PI * 2;
  const drop = sprint
    ? 0.013 + run * (0.026 + 0.012 * Math.cos(2 * (beat - stance * Math.PI)))
    : 0.013 + 0.019 * run + 0.007 * run * Math.cos(2 * beat);
  j.hips.position.y = 0.289 - drop;
  for (const s of [-1, 1]) {
    const cycle = (phase + (s > 0 ? 0.5 : 0)) % 1;
    const u = cycle * 2;
    let stride = 0.092 * (u < 1 ? 1 - 2 * u : -Math.cos((u - 1) * Math.PI));
    let clearance = u < 1 ? 0 : 0.067 * Math.sin(Math.PI * (u - 1)) ** 2;
    if (sprint) {
      // The arena is faster than the inspection walk. Shorten stance instead
      // of cycling the feet eight times per second. Match ground velocity on
      // both sides of toe-off and landing, with a flight phase in between.
      const t = Math.max(0, (cycle - stance) / (1 - stance));
      stride =
        cycle < stance
          ? sweep / 2 - sprintStride * cycle
          : sweep * (t * t * (3 - 2 * t) - 0.5) - sprintStride * (1 - stance) * t * (1 - t) * (1 - 2 * t);
      clearance = (0.095 + 0.036 * Math.cos(t * Math.PI)) * Math.sin(t * Math.PI) ** 2;
    }
    const forward = run * stride + 0.029 * s * (1 - run);
    const lift = run * clearance;
    const reach = 0.24 - drop - lift;
    const bend = Math.acos(Math.min(1, Math.hypot(forward, reach) / 0.24));
    const tilt = Math.atan2(forward, reach);
    j['thigh' + s].rotation.x = -tilt - bend;
    j['shin' + s].rotation.x = 2 * bend;
    j['boot' + s].rotation.x = tilt - bend;
  }
  j.spine.rotation.set(
    0.084 + run * 0.168 - 0.155 * kick,
    aim + run * 0.086 * Math.sin(beat),
    run * 0.052 * Math.cos(beat),
    'YXZ',
  );
  j.helmet.rotation.y = 0.118 * Math.sin(time * 1.71) * (1 - run);
  j.helmet.rotation.x = -0.064 - run * 0.09;
  j.rifle.rotation.x = -0.085 - run * 0.11 - 0.142 * kick + 0.024 * Math.sin(time * 3);
  j.rifle.position.z = 0.054 * 0.88 - 0.038 * kick;
}

export function skeleton(part, g, materials) {
  const mesh = new T.SkinnedMesh(g, materials),
    j = {};
  for (const { name, parent, at } of part.bones) {
    const b = (j[name] = new T.Bone());
    b.name = name;
    b.position.fromArray(at);
    if (parent) b.position.sub(new T.Vector3(...part.bones.find((v) => v.name === parent).at));
    (j[parent] || mesh).add(b);
  }
  mesh.bind(new T.Skeleton(Object.values(j)));
  mesh.name = part.name;
  mesh.castShadow = mesh.receiveShadow = true;
  // Conservative, fixed bounds include the weapon at full extension.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.3, 0), 0.65);
  return mesh;
}
