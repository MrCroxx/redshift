import { pose, skeleton } from '../art/source/pose.js';
import { axles } from '../art/source/truck.js';
import { arc, clamp, mix } from './kinematics.js';
import { pivot, aperture } from '../art/source/fork.js';
import * as T from 'three';

// One pitch of travel maps each shoe to its neighbour on the closed loop.
// The last shoe wraps to the first within its own bogie, including on turns.
export const pitch = (4 * 0.184 + 2 * Math.PI * 0.095) / 32;
function belt(g, ranges) {
  g.morphTargetsRelative = true;
  for (const key of ['position', 'normal', 'color']) {
    const src = g.attributes[key].array;
    const targets = ['left', 'right'].map((side) => {
      const diff = new Float32Array(src.length);
      for (const { name, start, end } of ranges) {
        if (name !== side) continue;
        const n = (end - start) * 3,
          stride = n / 32;
        for (let j = 0; j < n; j++) {
          const i = start * 3 + j;
          diff[i] = src[start * 3 + ((j + stride) % n)] - src[i];
        }
      }
      return new T.BufferAttribute(diff, 3);
    });
    g.morphAttributes[key] = targets;
  }
}

// Rigid assemblies share the original attribute buffers. Only their indices
// are separated. Transforming a cloned actor never changes its neighbours.
export function assemble(part, g, materials) {
  if (part.bones) return skeleton(part, g, materials);
  const root = new T.Mesh(g, materials);
  root.name = part.name;
  if (part.pivot) root.position.fromArray(part.pivot);
  root.castShadow = root.receiveShadow = true;
  if (!part.ranges.length) return root;
  if (part.name === 'Chassis') {
    belt(g, part.ranges);
    root.updateMorphTargets();
    return root;
  }
  const groups = g.groups.slice(),
    indices = g.index.array;
  const owner = new Uint8Array(g.attributes.position.count);
  part.ranges.forEach(({ start, end }, i) => owner.fill(i + 1, start, end));
  const meshes = [
    root,
    ...part.ranges.map(({ name }) => {
      const sub = new T.BufferGeometry();
      for (const [channel, attr] of Object.entries(g.attributes)) sub.setAttribute(channel, attr);
      const m = new T.Mesh(sub, materials);
      m.name = name;
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      return m;
    }),
  ];
  for (const m of meshes) m.geometry.clearGroups();
  const lists = meshes.map(() => []);
  for (const { start, count, materialIndex } of groups) {
    const offsets = lists.map((a) => a.length);
    for (let j = start; j < start + count; j++) lists[owner[indices[j]]].push(indices[j]);
    lists.forEach((a, i) => {
      const n = a.length - offsets[i];
      if (n) meshes[i].geometry.addGroup(offsets[i], n, materialIndex);
    });
  }
  meshes.forEach((m, i) => m.geometry.setIndex(lists[i]));
  return root;
}

export function mechanism(body) {
  const part = (name) => body.getObjectByName(name);
  return {
    fan: part('fan'),
    spindle: part('spindle'),
    port: part('port'),
    starboard: part('starboard'),
    barrel: part('barrel'),
    finL: part('finL'),
    finR: part('finR'),
    eye: part('eye'),
    rotors: part('rotorL') && [part('rotorL'), part('rotorR')],
    wings: part('wingL') && [part('wingL'), part('wingR')],
    wheels:
      part('mast') &&
      [-1, 1].flatMap((s) => axles.map((z, i) => ({ wheel: part('wheel' + s + '_' + i), x: s * 0.374, z }))),
    cutters: part('mast') && [part('cutterL'), part('cutterR')],
    mast: part('mast'),
    soldiers:
      body.name === 'Squad' || body.isSkinnedMesh
        ? (body.isSkinnedMesh ? [body] : body.children.filter((m) => m.isSkinnedMesh)).map((m) =>
            Object.fromEntries(m.skeleton.bones.map((b) => [b.name, b])),
          )
        : null,
  };
}
export function machinery(parts, t) {
  if (parts.fan) {
    parts.fan.rotation.y = t * 1.83;
    const lift = Math.max(0, Math.sin(t * 2.25)) ** 2;
    parts.spindle.position.y = lift * 0.231;
    return 1 - lift;
  }
  if (parts.port) {
    parts.port.position.z = -0.208 + 0.21 * Math.sin(t * 1.34);
    parts.starboard.position.z = -0.093 + 0.182 * Math.sin(t * 1.57 + 0.9);
  }
  return 1;
}
export function drive(body, travel, steering, absolute = false) {
  const weights = body.morphTargetInfluences;
  for (let i = 0; i < 2; i++) {
    const v = (absolute ? 0 : weights[i]) + (travel + (i === 0 ? 1 : -1) * 0.509 * steering) / pitch;
    weights[i] = v - Math.floor(v);
  }
}

// Geometry remains in its rest coordinate system. Compensate the offset
// around each hinge without copying its vertex buffer for every actor.
function rotateAt(m, x, y, z, rx, ry, rz) {
  m.rotation.set(rx, ry, rz);
  m.position.set(-x, -y, -z).applyQuaternion(m.quaternion);
  m.position.x += x;
  m.position.y += y;
  m.position.z += z;
}
export function vehicles(r, t, { travel = 0, working = 0, cutter, bank = 0, deploy = 0, scan = 0 } = {}) {
  if (r.wheels) {
    r.wheels.forEach(({ wheel, x, z }) => rotateAt(wheel, x, 0.185, z, travel / 0.185, 0, 0));
    for (const [i, m] of r.cutters.entries())
      rotateAt(m, i ? 0.232 : -0.232, 0.202, 0.815, cutter ?? (working ? t * 11 : travel * 1.2), 0, 0);
    r.mast.position.y = working * (0.06 + 0.024 * Math.sin(9 * t));
  }
  if (r.rotors) {
    for (const [i, m] of r.rotors.entries()) {
      const s = i ? 1 : -1;
      rotateAt(m, s * 0.433, 0, -0.076, 0, s * t * 13, 0);
      rotateAt(
        r.wings[i],
        s * 0.184,
        0.108,
        -0.408,
        0.14 * Math.sin(t * 2.6) + bank * s,
        0,
        s * mix(0.12, 0.42, scan),
      );
    }
    rotateAt(
      r.eye,
      0,
      -0.065,
      0.393,
      0.19 + 0.18 * Math.sin(t * 1.8),
      mix(0.49 * Math.sin(t * 1.7), 0.94 * Math.sin(t * 6), scan),
      0,
    );
  }
  if (r.barrel) {
    r.finL.position.x = -deploy * 0.049;
    r.finR.position.x = deploy * 0.049;
    r.barrel.position.z = deploy * 0.073;
  }
}

// The turret ring sits behind the centre of the hull. At close range a yaw
// computed from the unit centre visibly misses. Transform the contact into
// the tilted hull, then account for the height of the aperture above the ring.
export function aimTurret(turret, hull, pose, contact) {
  const { aim, weight, kick, down } = pose;
  let yaw = aim - hull.rotation.y;
  let pitch = 0;
  if (contact && weight > 0) {
    const local = hull.worldToLocal(contact.clone()).sub(turret.position);
    yaw += arc(Math.atan2(local.x, local.z) - yaw) * weight;
    const elevation = Math.atan2(local.y, Math.hypot(local.x, local.z));
    const offset = Math.asin(clamp((aperture[1] - pivot[1]) / local.length(), -1, 1));
    pitch = clamp(offset - elevation, -0.32, 0.34) * weight;
  }
  turret.rotation.set(pitch + down * 0.19 - kick * 0.034, yaw + down * 0.203, -down * 0.094, 'YXZ');
}
export function march(r, phase, run, time, aim, kick, sprint = false) {
  r.soldiers.forEach((j, i) =>
    pose(j, { phase: phase + i * 0.324, run, time: time + i * 0.61, aim, kick, sprint }),
  );
}
