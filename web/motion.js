import { pose, skeleton } from '../art/source/pose.js';
import { axles, shoulder, elbow, torch, crown, ramStroke } from '../art/source/truck.js';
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
      sub.userData = g.userData;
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
    covers: part('coverL') && [part('coverL'), part('coverR')],
    wheels:
      part('mast') &&
      [-1, 1].flatMap((s) =>
        axles.map((z, i) => ({ wheel: part('wheel' + s + '_' + i), x: s * 0.374, z })),
      ),
    cutters: part('mast') && [part('cutterL'), part('cutterR')],
    bins: part('mast') && [part('loadL'), part('loadR')],
    mast: part('mast'),
    boom: part('boom'),
    wand: part('wand'),
    soldiers: body.isSkinnedMesh
      ? [Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]))]
      : null,
  };
}
export function machinery(parts, t, line) {
  if (parts.fan) {
    parts.fan.rotation.y = t * 1.83;
    const lift = Math.max(0, Math.sin(t * 2.25)) ** 2;
    parts.spindle.position.y = lift * 0.231;
    return 1 - lift;
  }
  if (parts.port) {
    const phase = line ? line.fraction * 4 * Math.PI : t * 1.34;
    const power = line?.power ?? 1;
    parts.port.position.z = -0.208 + 0.21 * Math.sin(phase) * power;
    parts.starboard.position.z = -0.093 + 0.182 * Math.sin(phase + 0.9) * power;
    return power;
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
function rotateAt(m, x, y, z, rx, ry, rz, order = 'XYZ') {
  m.rotation.set(rx, ry, rz, order);
  m.position.set(-x, -y, -z).applyQuaternion(m.quaternion);
  m.position.x += x;
  m.position.y += y;
  m.position.z += z;
}

const socket = new T.Vector3(...shoulder),
  joint = new T.Vector3(...elbow),
  tip = new T.Vector3(...torch);
const upper = socket.distanceTo(joint),
  lower = joint.distanceTo(tip);
const rest = Math.atan2(joint.y - socket.y, joint.z - socket.z);
// Solve the two physical links in the vertical plane of the requested
// weld. Interpolating joint angles unfolds the boom above the cargo pods.
export function weld(rig, body, point, amount) {
  const { boom, wand } = rig;
  const goal = body.worldToLocal(point.clone()).sub(socket);
  const reach = clamp(goal.length(), lower - upper, upper + lower);
  const yaw = Math.atan2(goal.x, goal.z) * amount;
  const pitch = Math.atan2(goal.y, Math.hypot(goal.x, goal.z));
  const angle = (a, b) => Math.acos(clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1));
  const alpha = mix(rest, pitch + angle(upper, lower), amount);
  const beta = (pitch - angle(lower, upper)) * amount;
  rotateAt(boom, ...shoulder, rest - alpha, yaw, 0, 'YXZ');
  rotateAt(wand, ...elbow, -beta, yaw, 0, 'YXZ');
  wand.position.add(joint.clone().applyQuaternion(boom.quaternion).add(boom.position).sub(joint));
  return wand.localToWorld(tip.clone());
}
export function vehicles(
  r,
  t,
  { travel = 0, working = 0, fill = 0, cutter, bank = 0, deploy = 0, scan = 0, yaw = 0, steer = 0 } = {},
) {
  if (r.wheels) {
    for (const { wheel, x, z } of r.wheels) {
      const toe = clamp((z - axles[1]) * steer * 3.7, -0.68, 0.68);
      rotateAt(wheel, x, 0.185, z, (travel - yaw * x) / 0.185, toe, 0, 'YXZ');
    }
    for (const [i, m] of r.cutters.entries()) {
      const s = i ? 1 : -1;
      rotateAt(m, s * crown[0], crown[1], crown[2], 0, 0, s * (cutter ?? t * 8.5 * working));
      m.position.z += working * (ramStroke + 0.009 * Math.sin(18 * t + s));
      r.bins[i].position.y = 0.213 * fill - 0.014;
    }
    r.mast.position.y = working * 0.081;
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

// Solve a barrel whose aperture can sit off the mount's centre axis.
// Both the target and the offset are in the joint's parent frame at rest.
// Dressing the mount with a lookAt would only line up its centre tube.
export function aimSocket(joint, world, socket, weight) {
  const dir = joint.parent.worldToLocal(world).sub(joint.position);
  // On elevated ring mounts the barrel must clear the glacis/roof before
  // aiming down. Move the yaw bearing along its local vertical, then solve
  // parallax from that new origin. The gunner's lock drives both servos.
  const mount = joint.parent;
  const lift = mount.userData.lift;
  if (lift) {
    // The optical bench can be stabilised against the slope. Clearance
    // depends on the hull frame, while yaw and pitch use the bench frame.
    const toHull = mount.quaternion;
    const offset = dir.clone().applyQuaternion(toHull);
    const descent = -offset.y / Math.max(0.001, Math.hypot(offset.x, offset.z));
    const height = clamp((descent - lift.slope) * 1.12, 0, lift.stroke) * weight;
    mount.position.y += height;
    if (height) dir.sub(offset.set(0, height, 0).applyQuaternion(toHull.clone().invert()));
  }
  const flat = Math.max(0.001, Math.hypot(dir.x, dir.z));
  const parallax = Math.asin(clamp(socket.x / flat, -1, 1));
  const yaw = Math.atan2(dir.x, dir.z) - parallax;
  const forward = Math.max(0.001, flat * Math.cos(parallax));
  const pitch =
    Math.asin(clamp(socket.y / Math.hypot(dir.y, forward), -1, 1)) - Math.atan2(dir.y, forward);
  const r = joint.rotation;
  r.set(mix(r.x, pitch, weight), r.y + arc(yaw - r.y) * weight, r.z, 'YXZ');
}
// Keep the firing axis stable while the suspension pitches and banks.
// Ease only the parallax correction into the servo's yaw curve. Blending
// toward the full target angle a second time makes the turret snap early.
export function aimTurret(turret, hull, pose, contact) {
  const { aim, weight, kick, lock, down } = pose;
  const inverse = hull.quaternion.clone().invert();
  const direction = new T.Vector3(Math.sin(aim), 0, Math.cos(aim)).applyQuaternion(inverse);
  let yaw = Math.atan2(direction.x, direction.z);
  let pitch = -Math.asin(clamp(direction.y, -1, 1)) * (1 - down) - (pose.loft || 0);
  if (contact && weight > 0) {
    const local = hull.worldToLocal(contact.clone()).sub(turret.position);
    direction.set(lock.bx - lock.x, 0, lock.by - lock.y).applyQuaternion(inverse);
    yaw += arc(Math.atan2(local.x, local.z) - Math.atan2(direction.x, direction.z)) * weight;
    const elevation = Math.atan2(local.y, Math.hypot(local.x, local.z));
    const offset = Math.asin(clamp((aperture[1] - pivot[1]) / local.length(), -1, 1));
    // The hull can already be pitched by a steep ramp. Leave enough
    // depression and elevation for a level shot across the slope.
    pitch = mix(pitch, clamp(offset - elevation, lock.k === 8 ? -Math.PI / 2 : -0.7, 0.7), weight);
  }
  const sag = down * (1 - weight);
  const side = pose.failure?.jaw ?? 1;
  turret.rotation.set(
    pitch + sag * 0.168 - kick * 0.034,
    yaw + side * sag * 0.21,
    -side * sag * 0.111,
    'YXZ',
  );
}
export function liftCovers(covers, pose) {
  const { failure, down, shock } = pose;
  for (const [i, part] of covers.entries()) {
    const side = i ? 1 : -1;
    const tilt = side === failure?.jaw ? 0.52 : 0.093;
    const angle = down * tilt + 0.077 * shock;
    rotateAt(part, side * 0.319, 0.003, -0.14, angle * 0.31, 0, -side * angle);
  }
}
export function march(r, phase, run, time, aim, kick, sprint = false) {
  r.soldiers.forEach((j, i) =>
    pose(j, { phase: phase + i * 0.324, run, time: time + i * 0.61, aim, kick, sprint }),
  );
}
