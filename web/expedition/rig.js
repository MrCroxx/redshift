import * as T from 'three';
import { clamp, ease, mix } from '../kinematics.js';
import { aimPoint } from '../damage.js';
import { radius } from '../../roster.js';
import { array } from './array.js';
import { shell } from './shell.js';
import { human } from './human.js';

const builders = { array, shell, human };
export const special = (u) =>
  u.faction === 'array' ||
  u.faction === 'shell' ||
  ['listener', 'flak', 'jammer', 'microphone', 'turret'].includes(u.kind);
export function buildBody(u, high) {
  return builders[u.faction ?? 'human'](u.kind, u.team, high);
}

export function joints(body) {
  const parts = {},
    legs = [],
    arms = [],
    wings = [],
    blades = [],
    eggs = [];
  body.traverse((g) => {
    if (!g.name || g.isMesh) return;
    parts[g.name] = g;
    g.userData.rest = { p: g.position.clone(), r: g.rotation.clone() };
    if (g.userData.leg) legs.push(g);
    if (g.name.startsWith('tendril')) arms.push(g);
    if (g.name.startsWith('wing')) wings.push(g);
    if (g.name.startsWith('blade')) blades.push(g);
    if (g.name.startsWith('hatch')) eggs.push(g);
  });
  return { parts, legs, arms, wings, blades, eggs };
}
const tau = Math.PI * 2;
const toe = new T.Vector3(),
  axis = new T.Vector3(0, 0, 1);
// Alternating support phases. The planted foot slides backward relative to
// the hip at ground speed. Solve the two links in its radial vertical plane.
function walk(rig, p, body, height) {
  const { parts, legs } = rig;
  for (const hip of legs) {
    const { a, h, yf, root, foot, upper, lower, i, n } = hip.userData.leg;
    const step = foot * 1.44;
    const cycle = (p.distance / step + (n === 4 ? [0, 0.5, 0, 0.5][i] : i / n)) % 1;
    const t = clamp((cycle - 0.59) / 0.41);
    const stride = (0.295 - cycle + ease(t)) * step * p.run;
    const lift = Math.sin(t * Math.PI) ** 2 * 0.148 * p.run;
    const dx = Math.sin(a) * foot,
      dz = Math.cos(a) * foot + stride;
    const x = p.x + dx * Math.cos(p.hull) + dz * Math.sin(p.hull);
    const z = p.z - dx * Math.sin(p.hull) + dz * Math.cos(p.hull);
    const r = Math.max(0.03, Math.hypot(dx, dz) - root);
    const y = h - yf - lift + body.position.y - clamp(height(x, z) - height(p.x, p.z), -0.069, 0.069);
    const goal = Math.hypot(r, y);
    const d = clamp(goal, Math.abs(upper - lower) + 0.001, upper + lower - 0.001);
    const angle =
      Math.atan2(y, r) - Math.acos(clamp((d * d + upper * upper - lower * lower) / (2 * d * upper), -1, 1));
    const kY = -upper * Math.sin(angle),
      kZ = upper * Math.cos(angle);
    hip.rotation.y = Math.atan2(dx, dz);
    const femur = parts['femur' + i],
      tibia = parts['tibia' + i];
    femur.rotation.x = angle;
    tibia.position.set(0, kY, kZ);
    toe.set(0, (-y * d) / goal - kY, (r * d) / goal - kZ);
    tibia.quaternion.setFromUnitVectors(axis, toe.normalize());
    parts['shoe' + i].position.set(0, (-y * d) / goal, (r * d) / goal);
  }
}

export function animate(a, p, height) {
  const { body, custom, motion } = a;
  const u = motion.u,
    k = u.kind;
  const { parts: b, legs, arms, wings, eggs, blades } = custom;
  const { time, run, kick, scan, hull } = p;
  const beat = time * 2.65 + u.id * 1.681;
  if (k === 'drone') {
    body.rotation.set(
      0.087 * run + 0.026 * Math.sin(beat),
      hull,
      clamp(-p.yawSpeed * 0.68, -0.39, 0.39) + 0.052 * Math.sin(time * 3.4) + p.shock * 0.18,
      'YXZ',
    );
    for (const wing of wings) {
      const s = Math.sign(wing.position.x);
      wing.rotation.z =
        s *
        (u.faction === 'shell'
          ? (0.079 + 0.071 * run) * Math.sin(beat * 2.04) - 0.129 * scan
          : 0.056 * Math.sin(beat));
    }
  } else if (radius[k]) {
    const pitch = Math.atan2(
      height(p.x - 0.45 * Math.sin(hull), p.z - 0.45 * Math.cos(hull)) -
        height(p.x + 0.45 * Math.sin(hull), p.z + 0.45 * Math.cos(hull)),
      0.9,
    );
    body.rotation.set(
      pitch * (legs.length ? 0.14 : 1) + p.heave * 0.072 + p.load * 0.032 - kick * 0.028,
      hull,
      -p.roll * 0.088 + run * p.yawSpeed * 0.087,
      'YXZ',
    );
    body.position.y = -0.026 * p.shock - 0.018 * kick - 0.026 * p.fill;
  }
  if (legs.length) {
    body.position.y += 0.018 * Math.sin(p.distance * 15.2) * run - 0.043 * ease(p.deploy);
    walk(custom, p, body, height);
  }
  if (arms.length) {
    const r = radius[k],
      phase = (p.distance / (r * 1.91)) * tau;
    for (const [i, arm] of arms.entries()) {
      const f = phase + i * 2.384;
      const rest = arm.userData.rest;
      const lift = Math.max(0, Math.sin(f)) ** 2;
      const slide = Math.cos(f) * run * 0.14;
      arm.rotation.set(
        -0.215 * lift * run - 0.035 * Math.sin(beat + i),
        rest.r.y + 0.122 * run * Math.cos(f) + 0.043 * Math.sin(beat + i),
        0.026 * Math.sin(beat * 1.3 + i),
        'YXZ',
      );
      arm.position.z = rest.p.z + slide * r;
      arm.scale.z = 1 + 0.13 * slide * Math.cos(rest.r.y);
    }
    const shell = b.mantle;
    const refit = u.refit ? Math.sin((Math.PI * u.refit) / (k === 'truck' ? 60 : 80)) : 0;
    shell.position.y =
      shell.userData.rest.p.y + 0.018 * Math.sin(beat) + run * 0.026 * Math.sin(phase * 2) + 0.132 * refit;
    shell.rotation.x = 0.03 * Math.cos(beat) - 0.128 * p.deploy + 0.038 * kick;
    shell.rotation.z = run * 0.044 * Math.cos(phase) + refit * 0.086 * Math.sin(beat * 2);
    if (b.occupant) {
      const opening = u.order === 'leave' ? ease(u.work / 30) : 0;
      b.occupant.visible = p.empty < 0.998;
      b.occupant.scale.setScalar(Math.max(0.015, 1 - p.empty - 0.24 * opening));
      shell.position.y += r * (opening * 0.15 - 0.48 * p.empty) - p.empty * 0.018 * Math.sin(beat);
      shell.rotation.x += opening * 0.21 + p.empty * (0.09 - 0.03 * Math.cos(beat));
      shell.rotation.z -= p.empty * 0.12;
    }
    if (k === 'pilot') {
      const entering = u.order === 'board' ? ease((u.work - 40) / 10) : 0;
      const emerging = u.order && motion.firstSeen > 0 ? ease((time - motion.firstSeen) / 0.39) : 1;
      body.scale.setScalar((0.23 + 0.77 * emerging) * (1 - 0.75 * entering));
      body.position.x = entering ? (u.gx - u.x) * entering * 0.83 : 0;
      body.position.z = entering ? (u.gy - u.y) * entering * 0.83 : 0;
      for (const side of [-1, 1]) {
        const antenna = b['cirrus' + side];
        // The pads couple to the ground after a second at rest. Fold them
        // forward and lift clear of the surface during locomotion.
        const listening = ease((u.still || 0) / 10) * (1 - run);
        antenna.rotation.x =
          0.752 * listening + (1 - listening) * (0.115 * Math.cos(beat + side) - 0.19 * run);
        antenna.rotation.y = side * (0.1 + 0.088 * Math.sin(beat + 0.4 * side));
      }
    }
  }
  if (b.Turret) {
    const target = p.aim - body.rotation.y;
    b.Turret.rotation.y =
      k === 'fan'
        ? Math.sin(time * 0.84) * (0.064 + 0.266 * p.deploy) + 0.14 * scan
        : k === 'truck'
          ? 0.069 * p.work * Math.sin(beat * 4)
          : target;
    if (k === 'tank' || k === 'lance') b.Turret.rotation.x = -0.094 * p.deploy - 0.028 * kick;
  }
  if (b.recoil) {
    const rest = b.recoil.userData.rest;
    b.recoil.position.z = rest.p.z - kick * (k === 'lance' ? 0.165 : k === 'guard' ? 0.031 : 0.071);
    const air = p.lock?.kind === 'drone' ? p.weight : 0;
    // Elevate the emitter in its socket, without pitching the entire shell.
    let pitch = rest.r.x - 0.246 * air - p.loft,
      yaw = rest.r.y;
    if (k === 'tank' && p.lock && p.weight > 0) {
      const dir = b.recoil.parent.worldToLocal(aimPoint(p.lock, height)).sub(b.recoil.position);
      pitch = mix(pitch, -Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), p.weight);
      yaw = mix(yaw, Math.atan2(dir.x, dir.z), p.weight);
    }
    b.recoil.rotation.set(pitch - 0.043 * kick, yaw, rest.r.z, 'YXZ');
  }
  for (const g of blades) {
    const s = Math.sign(g.position.x);
    if (k === 'fan') {
      g.rotation.y = -s * 0.988 * (1 - ease(p.deploy));
      g.rotation.x = 0.52 * (1 - ease(p.deploy));
      g.rotation.z = s * (0.052 * scan + 0.014 * Math.sin(beat));
    }
    if (k === 'truck') g.rotation.z = -s * (0.072 + 0.931 * p.deploy);
  }
  if (b.payload) {
    b.payload.visible = p.fill > 0.015;
    b.payload.scale.y = Math.max(0.001, p.fill);
  }
  if (b.cutters) {
    const rest = b.cutters.userData.rest;
    b.cutters.rotation.x = p.work * (0.178 + 0.111 * Math.sin(beat * 6));
    b.cutters.position.z = rest.p.z + 0.106 * p.work;
  }
  if (b.turntable)
    b.turntable.rotation.y =
      b.turntable.userData.rest.r.y +
      time * (k === 'flak' ? 2.17 : k === 'hq' ? 0.191 : 0.493) +
      scan * 0.672;
  if (b.crest && k === 'hq' && u.faction === 'array')
    b.crest.rotation.x = 0.762 + 0.209 * Math.sin(0.52 * time);
  if (b.hoist) b.hoist.rotation.y = time * 0.429;
  if (b.cradle) {
    const work = u.queue?.length ? 1 : 0.18;
    b.cradle.position.y = b.cradle.userData.rest.p.y + (b.hoist ? 0.143 : 0.064) * Math.sin(beat) * work;
    if (!b.hoist) b.cradle.rotation.y = time * 0.44;
  }
  if (k === 'well') b.crest.rotation.x = 0.338 + 0.121 * Math.cos(beat * 0.43);
  for (const [i, egg] of eggs.entries()) {
    egg.position.z = egg.userData.rest.p.z + 0.068 * Math.sin(beat + i);
    egg.scale.setScalar(u.queue?.length > i ? 0.92 + 0.092 * Math.sin(beat + i) : 0.72);
  }
}
