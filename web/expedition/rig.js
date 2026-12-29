import * as T from 'three';
import { clamp, ease } from '../kinematics.js';
import { aimSocket } from '../motion.js';
import { aimPoint } from '../damage.js';
import { thrustPose } from './aerospace.js';
import { industrialPose } from './outposts.js';
import { convoyPose } from './convoy.js';
import { aircraft, flightPose } from './flight.js';
import { flightDeck, deckPose } from './decks.js';
import { radius, flying, carrierWing, airfield } from '../../roster.js';
import { HZ } from '../../engine.js';
import { baselinePose } from './interferometry.js';
import { opticsPose } from './optics.js';
import { instrumentPose } from './instrument.js';
import { refractionPose } from './refraction.js';
import { array } from './array.js';
import { calcitePose } from './calcites.js';
import { broodPose } from './brood.js';
import { organPose } from './organ.js';
import { adaptedPose } from './adapted.js';
import { shell } from './shell.js';
import { armour, driveArmour } from './armour.js';
import { human } from './human.js';

import { laboratory, studyPose } from './labs.js';
const builders = { array, shell, human };
const convoy = (k) => ['marksman', 'tender', 'ram', 'howler'].includes(k);
export const special = (u) =>
  airfield(u.kind) ||
  convoy(u.kind) ||
  carrierWing(u.kind) ||
  u.faction === 'array' ||
  u.faction === 'shell' ||
  [
    'spectrum',
    'flakpost',
    'depot',
    'works',
    'listener',
    'flak',
    'jammer',
    'microphone',
    'turret',
    'lab',
    'outrider',
    'breaker',
    'bastion',
    'armory',
    'mortar',
    'gunship',
  ].includes(u.kind);
export function buildBody(u, high) {
  if (airfield(u.kind)) return flightDeck(u, high);
  if (carrierWing(u.kind)) return aircraft(u, high);
  if (
    convoy(u.kind) ||
    [
      'outrider',
      'breaker',
      'bastion',
      'armory',
      'mortar',
      'gunship',
      'spectrum',
      'flakpost',
      'depot',
      'works',
    ].includes(u.kind)
  )
    return armour(u.kind, u.team, high);
  if (u.kind === 'lab') return laboratory(u, high);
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
const up = new T.Vector3(0, 1, 0),
  axisYaw = new T.Quaternion();
const toe = new T.Vector3(),
  axis = new T.Vector3(0, 0, 1);
// Alternating support phases. The planted foot slides backward relative to
// the hip at ground speed. Solve the two links in its radial vertical plane.
function walk(rig, p, body, height) {
  const { parts, legs } = rig;
  const scale = body.scale.x;
  for (const hip of legs) {
    const { a, h, yf, root, foot, upper, lower, i, n } = hip.userData.leg;
    const step = foot * 1.44;
    const cycle = (p.distance / (step * scale) + (n === 4 ? [0, 0.5, 0, 0.5][i] : i / n)) % 1;
    const t = clamp((cycle - 0.59) / 0.41);
    const stride = (0.295 - cycle + ease(t)) * step * p.run;
    const lift = Math.sin(t * Math.PI) ** 2 * 0.148 * p.run;
    const dx = Math.sin(a) * foot,
      dz = Math.cos(a) * foot + stride;
    const x = p.x + scale * (dx * Math.cos(p.hull) + dz * Math.sin(p.hull));
    const z = p.z + scale * (-dx * Math.sin(p.hull) + dz * Math.cos(p.hull));
    const r = Math.max(0.03, Math.hypot(dx, dz) - root);
    const y =
      h - yf - lift + (body.position.y - clamp(height(x, z) - height(p.x, p.z), -0.069, 0.069)) / scale;
    const goal = Math.hypot(r, y);
    const d = clamp(goal, Math.abs(upper - lower) + 0.001, upper + lower - 0.001);
    const angle =
      Math.atan2(y, r) -
      Math.acos(clamp((d * d + upper * upper - lower * lower) / (2 * d * upper), -1, 1));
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
  if (airfield(k)) return deckPose(b, u, p);
  if (k === 'lab') return studyPose(b, u, time);
  const beat = time * 2.65 + u.id * 1.681;
  if (flying(k)) {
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
  if (k === 'outrider' || k === 'flak') {
    // Rotate around the sprung chassis, not the ground contact. Stay
    // below the stops of the levelling ring when cresting a sharp ridge.
    body.rotation.x = clamp(body.rotation.x, -0.326, 0.326);
    body.rotation.z = clamp(body.rotation.z, -0.126, 0.126);
    const h = 0.284 * body.scale.x;
    toe.set(0, h, 0).applyQuaternion(body.quaternion);
    body.position.x = -toe.x;
    body.position.z = -toe.z;
  }
  if (p.down && (k === 'flak' || k === 'breaker')) {
    // Drop the struck bogie and recover its travel during a repair.
    body.position.y -= 0.031 * p.down;
    body.rotation.z -= (p.failure?.side ?? 0.4) * 0.074 * p.down;
    body.rotation.x += (p.failure?.nose ?? 0.3) * 0.066 * p.down;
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
      shell.userData.rest.p.y +
      0.018 * Math.sin(beat) +
      run * 0.026 * Math.sin(phase * 2) +
      0.132 * refit;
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
      const { hatch } = motion;
      const emerging = hatch ? ease((time - hatch.time) / 0.39) : 1;
      body.scale.setScalar((a.scale ?? 1) * (0.23 + 0.77 * emerging) * (1 - 0.75 * entering));
      const host = entering ? { x: u.gx, y: u.gy } : hatch;
      const travel = 0.83 * (entering || 1 - emerging);
      body.position.x = travel ? (host.x - p.x) * travel : 0;
      body.position.z = travel ? (host.y - p.z) * travel : 0;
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
    if (b.Turret.userData.lift) b.Turret.position.y = b.Turret.userData.rest.p.y;
    const target = p.aim - body.rotation.y;
    b.Turret.rotation.y =
      k === 'fan'
        ? Math.sin(time * 0.84) * (0.064 + 0.266 * p.deploy) + 0.14 * scan
        : k === 'truck'
          ? 0.069 * p.work * Math.sin(beat * 4)
          : target;
    if (k === 'tank' || k === 'lance') b.Turret.rotation.x = -0.094 * p.deploy - 0.028 * kick;
  }
  if (carrierWing(k)) flightPose(b, p, u, beat);
  if (
    (carrierWing(k) && b.Turret) ||
    k === 'outrider' ||
    k === 'needle' ||
    (u.faction === 'array' && (k === 'guard' || b.Turret?.userData.lift))
  ) {
    // The survey heads share a stabilised bearing with their gun.
    // Keep the optical plane horizontal above uneven ground.
    b.Turret.quaternion.copy(body.quaternion).invert().multiply(axisYaw.setFromAxisAngle(up, p.aim));
  }
  if (k === 'mortar' || k === 'armory' || k === 'gunship') thrustPose(b, u, p);
  if (b.receiver || b.punch || b.hopper1) industrialPose(b, p, u);
  if (convoy(k)) convoyPose(b, p, u, body.scale.x);
  if (convoy(k) || k === 'outrider' || k === 'breaker' || k === 'bastion' || k === 'mortar')
    driveArmour(b, p, body.scale.x);
  if (u.faction === 'shell') {
    if (b.ossicle || b.reservoir || b.tissue || b.barb0) organPose(b, p, beat);
    if (b.collarValve) adaptedPose(b, p, beat);
    broodPose(b, p, beat);
    calcitePose(b, u, p, beat);
  }
  if (u.faction === 'array') {
    if (b.gimbal || b.screen0 || b.surveyHead || b.sweep1) instrumentPose(b, u, p, beat);
    if (b.Turret?.userData.lift && radius[k]) refractionPose(b, p, beat, u.sources?.[1] ? 1 : 0);
    opticsPose(b, p, beat);
    baselinePose(b, u, p);
  }
  if (b.valve1 || b.scute1 || b.collarValve) {
    // Let the feet conform to the slope while the flexible collar holds
    // the heavy shield above the centre of support. Tilting the whole
    // assembly around the ground contact made the high rim cross its disk.
    const mantle = b.mantle;
    const incline = body.rotation.x,
      bank = body.rotation.z;
    const h = mantle.position.y,
      y = h * Math.cos(incline);
    mantle.position.set(y * Math.sin(bank), y * Math.cos(bank), -h * Math.sin(incline));
    mantle.rotation.x -= 0.69 * incline;
    mantle.rotation.z -= 0.69 * bank;
  }
  if (b.valve1) {
    // The seam opens slowly to tension the inner leaves. Closure starts
    // just before contact. The hinge, gills and diaphragm settle at
    // different rates, so the whole animal reacts to the same impulse.
    const age =
      p.strikePreview ??
      (motion.cue && motion.cue.tick > motion.tick && p.fired > 0.31
        ? time - motion.cue.tick / HZ
        : p.fired);
    const load = age < 0 ? ease(1 + age / 0.47) : 0;
    const shut = ease(1 + age / 0.105);
    const draw = load * (1 - shut);
    const snap = shut * (1 - ease(age / 0.16));
    const rebound = ease(age / 0.117) * (1 - ease((age - 0.117) / 0.217));
    const gap = 0.088 + 0.018 * Math.sin(beat) + 0.039 * run;
    const open = (gap + (0.5 - gap) * draw) * (1 - snap) + 0.052 * rebound;
    const vent = b.throat;
    vent.position.z = vent.userData.rest.p.z - 0.064 * draw + 0.073 * snap;
    vent.position.y = vent.userData.rest.p.y + 0.106 * draw - 0.043 * snap;
    b.iris.rotation.z = -0.33 * draw + 0.1 * snap + 0.05 * Math.sin(beat * 0.53);
    b.iris.rotation.x = b.iris.userData.rest.r.x + 0.239 * snap - 0.081 * draw;
    b.pearl.scale.setScalar(0.62 + 0.08 * Math.sin(beat) + 0.61 * draw + 0.43 * snap);
    b.shield.position.z = -0.064 * draw + 0.083 * snap - 0.046 * rebound;
    b.Turret.position.y = -0.078 * draw + 0.012 * snap - 0.046 * rebound;
    b.Turret.rotation.x = -0.107 * draw + 0.042 * rebound;
    if (p.lock && p.weight > 0)
      aimSocket(b.Turret, aimPoint(p.lock, height), b.muzzle.position, p.weight);
    for (const side of [-1, 1]) {
      const wing = b['valve' + side],
        gill = b['lamella' + side];
      wing.rotation.set(
        -0.043 * draw + 0.032 * rebound,
        side * open,
        -side * (0.11 * open + 0.14 * draw),
        'YXZ',
      );
      gill.rotation.y = side * (open * 0.49 + 0.043 * rebound);
      gill.rotation.z = -side * (0.15 * draw + 0.044 * rebound);
    }
  }
  if (b.siphon) {
    const full = 0.052 * Math.sin(beat * 1.47) + 0.21 * p.charge - 0.26 * kick;
    b.siphon.scale.set(1 + full, 1 + full, 1 + 0.11 * p.charge - 0.21 * kick);
    if (b.coil) {
      b.coil.rotation.x = b.coil.userData.rest.r.x - 0.107 * p.deploy + 0.089 * kick;
      for (const side of [-1, 1])
        b['bladder' + side].scale.set(1 + full * 0.69, 1 + full, 1 + full * 0.39);
    }
  }
  if (b.recoil) {
    const rest = b.recoil.userData.rest;
    b.recoil.position.z =
      rest.p.z - kick * (k === 'lance' ? 0.165 : k === 'guard' ? 0.031 : k === 'flak' ? 0 : 0.071);
    // Clear the edge of the whorl as the pressure sac extends. The
    // reticle on a running needle rises just above its leading knee.
    if (b.siphon && b.coil) {
      b.recoil.position.z += 0.109 * p.weight;
      b.recoil.position.y = rest.p.y + 0.046 * p.weight;
    }
    if (k === 'needle') b.recoil.position.y = rest.p.y + 0.062 * p.weight;
    const port = b['port' + ((p.lock?.salvo ?? 0) % 8)] ?? b.muzzle;
    if (k === 'flak') {
      for (const s of [-1, 1]) {
        const cartridge = b['cassette' + s];
        cartridge.position.z =
          cartridge.userData.rest.p.z -
          (s === ((motion.shot?.salvo ?? 0) % 2 ? 1 : -1) ? kick * 0.127 : 0);
      }
    }
    b.recoil.rotation.set(rest.r.x - p.loft, rest.r.y, rest.r.z, 'YXZ');
    if (p.lock && p.weight > 0 && port) {
      const socket = b.recoil.worldToLocal(port.getWorldPosition(new T.Vector3()));
      aimSocket(b.recoil, aimPoint(p.lock, height), socket, p.weight);
    }
    b.recoil.rotation.x -= 0.043 * kick;
    if (k === 'flak' || k === 'breaker') {
      const sag = p.down * (1 - p.weight);
      b.recoil.rotation.x += sag * (k === 'flak' ? 0.149 : 0.121);
      b.recoil.rotation.z -= sag * 0.084 * (p.failure?.jaw ?? 1);
    }
  }
  for (const g of blades) {
    const s = Math.sign(g.position.x);
    if (k === 'fan') {
      g.rotation.y = -s * 0.988 * (1 - ease(p.deploy));
      g.rotation.x = 0.18 * (1 - ease(p.deploy));
      g.rotation.z = s * (0.052 * scan + 0.014 * Math.sin(beat));
    }
    if (k === 'truck') g.rotation.z = -s * (0.072 + 0.931 * p.deploy);
  }
  if (b.payload) {
    b.payload.visible = p.fill > 0.015;
    b.payload.scale.y = Math.max(0.001, p.fill);
  }
  if (b.basket1)
    for (const s of [-1, 1]) {
      const tray = b['basket' + s];
      tray.rotation.z = tray.userData.rest.r.z - s * (0.397 * p.fill + 0.116 * p.work);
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
    b.crest.rotation.x = 0.115 + 0.127 * Math.sin(0.52 * time) - 0.096 * scan;
  if (b.pupil) b.pupil.rotation.z = -time * 0.14 + 0.38 * scan;
  if (b.shieldFin1)
    for (const s of [-1, 1]) {
      const fin = b['shieldFin' + s];
      fin.rotation.z = -s * (0.064 + 0.285 * p.charge - 0.104 * kick);
    }
  if (b.hoist) {
    b.hoist.rotation.y = tau * p.line.fraction;
    b.cradle.position.y = b.cradle.userData.rest.p.y - 0.182 * p.line.advance;
  } else if (b.cradle) {
    b.cradle.position.y = b.cradle.userData.rest.p.y + 0.069 * Math.sin(beat) * (p.line?.power ?? 0.18);
    b.cradle.rotation.y = p.line ? tau * p.line.fraction : time * 0.44;
  }
  if (k === 'well') b.crest.rotation.x = 0.098 + 0.082 * Math.cos(beat * 0.43);
  for (const [i, egg] of eggs.entries()) {
    const progress = p.line?.chambers?.[i] ?? 0;
    const unfurl = ease(progress / 0.84);
    const breath = 0.025 * Math.sin(beat + i) * Math.sin(progress * Math.PI);
    egg.position.z = egg.userData.rest.p.z - 0.249 + 0.368 * unfurl;
    egg.position.y =
      egg.userData.rest.p.y + 0.042 * unfurl + breath - 0.63 * ease((progress - 0.56) / 0.29);
    egg.rotation.x = egg.userData.rest.r.x - 0.154 * unfurl;
    egg.scale.set(0.82 + 0.147 * unfurl, 0.7 + 0.316 * unfurl + breath, 1);
  }
}
