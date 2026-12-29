import { flying } from '../roster.js';
import { carry } from './works.js';
import { construct } from './construction.js';
import { flightHeight } from './footprint.js';
import { animate } from './expedition/rig.js';
import * as T from 'three';
import { sprintStride } from '../art/source/pose.js';
import { aimSocket, aimTurret, drive, liftCovers, machinery, march, vehicles, weld } from './motion.js';
import { sampleMotion, clamp, mix } from './kinematics.js';
import { cycle, releasePoint } from './pulse.js';
import { aimPoint, weathering } from './damage.js';

// The detailed rifle socket is relative to the rifle bone in guard.js.
// At long range the rigid rifle keeps the same handedness and elevation.
const bore = new T.Vector3(0.009 * 0.785, -0.024, (0.431 - 0.054) * 0.88);
const distantBore = new T.Vector3(0, 0, 0.197);
const centred = new T.Vector3();

function suspension(body, p, motion, height) {
  const { x, z, hull, aim, down, kick, shock } = p;
  const s = Math.sin(hull),
    c = Math.cos(hull);
  // Damped reactions are in the direction of the shot, not always forwards.
  const pitch = Math.atan2(height(x - 0.55 * s, z - 0.55 * c) - height(x + 0.55 * s, z + 0.55 * c), 1.1);
  const roll = Math.atan2(height(x + 0.45 * c, z - 0.45 * s) - height(x - 0.45 * c, z + 0.45 * s), 0.9);
  const rock = 0.048 * kick;
  const { side = 0, nose = 0 } = motion.failure || {};
  body.rotation.set(
    pitch + p.load * 0.046 + p.heave * 0.083 - rock * Math.cos(aim - hull) + down * nose * 0.066,
    hull,
    roll + p.run * p.yawSpeed * 0.14 - p.roll * 0.083 + rock * Math.sin(aim - hull) - down * side * 0.126,
    'YXZ',
  );
  if (motion.u.kind === 'tank') {
    // Uneven ridges can load one track and one end simultaneously.
    // The suspension levels the trunnion rather than adding two full
    // terrain gradients to its traverse.
    const tilt = Math.hypot(body.rotation.x, body.rotation.z);
    if (tilt > 0.416) {
      body.rotation.x *= 0.416 / tilt;
      body.rotation.z *= 0.416 / tilt;
    }
  }
  body.position.y = -0.066 * down - 0.015 * Math.abs(shock) - 0.009 * kick;
}

export function poseActor(a, ratio, height, p = sampleMotion(a.motion, ratio)) {
  const { body, root, pivot, lights, motion, rig } = a;
  const { u, prior, hit } = motion;
  const k = u.kind;
  const sceneTime = p.time;
  // Powered mechanisms engage from rest when the final lock closes.
  // Incomplete and abandoned sites never run a production animation.
  if (u.build || u.constructing || motion.online != null)
    p = { ...p, time: u.build || u.constructing ? 0 : Math.max(0, p.time - motion.online) };
  const { x, z, time, hull, aim, run, down, shock } = p;
  const ground = height(x, z);
  root.position.set(x, flying(k) ? flightHeight(time) : ground, z);
  body.scale.y = body.scale.x * (a.stature ?? 1);
  if (a.custom) animate(a, p, height);
  else if (k === 'tank' || k === 'truck') {
    suspension(body, p, motion, height);
    if (k === 'tank') {
      const target = p.lock && p.weight > 0 ? aimPoint(p.lock, height) : null;
      aimTurret(pivot, body, p, target);
      if (rig?.covers) liftCovers(rig.covers, p);
      cycle(a.pulse, p.deploy, p.charge, p.fired, down, p.failure?.jaw);
      if (a.high) drive(body, p.stride / body.scale.x, hull, true);
      for (const l of lights) l.material.opacity = 1 - p.outage;
    } else if (a.high) {
      body.position.y -= 0.022 * p.fill;
      vehicles(rig, time, {
        travel: p.stride / body.scale.x,
        working: p.work,
        fill: p.fill,
        cutter: p.cutter,
        yaw: hull,
        steer: p.yawSpeed,
      });
      const { job } = motion;
      if (job) {
        const point = job.start.clone().lerp(job.tip, u.job ? ratio : 1);
        const tip = weld(rig, body, point, p.extension);
        a.weld = u.job && p.extension >= 0.995 ? tip : null;
      }
    }
  } else if (k === 'guard') {
    // A running soldier turns the hips when a target crosses behind.
    // The bounded shoulder twist is continuous over the +/- pi seam.
    const twist = a.high ? Math.sin(aim - hull) * 0.97 : 0;
    body.rotation.set(0, aim - twist, 0);
    const rifle = a.high ? rig.soldiers[0].rifle : pivot;
    rifle.rotation.set(0, 0, 0, 'YXZ');
    if (a.high) {
      const stride = sprintStride * body.scale.x;
      march(rig, p.distance / stride, run, time, twist, p.kick + shock * 0.65, true);
    } else rifle.position.z = 0.012 - 0.018 * p.kick;
    if (p.lock && p.weight > 0)
      aimSocket(rifle, aimPoint(p.lock, height), a.high ? bore : distantBore, p.weight);
  } else if (flying(k)) {
    const bank = clamp(-p.yawSpeed * 0.69, -0.38, 0.38);
    body.rotation.set(
      0.119 * run + 0.037 * Math.sin(2 * time),
      hull,
      bank + 0.055 * Math.sin(3 * time) + shock * 0.19,
      'YXZ',
    );
    if (a.high) vehicles(rig, time, { bank, scan: p.scan });
  } else if (k === 'turret') {
    pivot.rotation.y = aim - body.rotation.y;
  } else if (k === 'hq' || k === 'factory') {
    if (a.defence) {
      const { turn, gun } = a.defence;
      turn.position.y = 0;
      turn.rotation.y = aim - body.rotation.y;
      gun.rotation.set(0, 0, 0, 'YXZ');
      gun.position.z = -0.11 * p.kick;
      if (p.lock && p.weight > 0) {
        aimSocket(gun, aimPoint(p.lock, height), centred, p.weight);
      }
    }
    // A loaded saddle travels along the two pitched beams. Wait in the
    // rear notch while the line is empty, including during installation.
    if (a.carriage) {
      const travel = p.line.advance;
      a.carriage.position.set(0, 2.381 - travel * 0.434, -0.648 + 1.267 * travel);
    }
    const power = a.high ? machinery(rig, time, p.line) : k === 'factory' ? p.line.power : 1;
    a.power = power;
    if (a.high && k === 'hq' && a.spill) a.spill.intensity = 0.38 + 1.52 * power;
    if (a.high && k === 'factory' && lights.length) {
      lights[0].position.z = 0.358 + rig.starboard.position.z;
      lights[1].position.z = 0.074 + rig.port.position.z;
    }
    for (const l of lights.slice(0, 2))
      l.material.opacity =
        (0.12 + 0.88 * power) * (0.69 + 0.22 * Math.sin(18 * time) + 0.09 * Math.cos(33 * time));
  }
  if (k === 'truck') carry(a, p.shipment);
  if (a.site || u.build || prior.build || u.constructing) construct(a, ratio);
  const surface = a.site ?? a;
  if (hit || u.down || surface.wear || (!a.site && u.hp < u.max)) {
    surface.wear ??= weathering(a.site?.root ?? body);
    const severity = clamp((1 - mix(prior.hp, u.hp, ratio) / u.max) * 1.1);
    surface.wear.update(a.marks, sceneTime, severity, down, 0, p.outage);
  }
}

export function muzzle(a) {
  if (a.defence) return a.defence.port.getWorldPosition(new T.Vector3());
  if (a.custom) {
    const parts = a.custom.parts;
    const muzzle = parts['port' + ((a.motion.shot?.salvo ?? 0) % 8)] ?? parts.muzzle;
    return muzzle?.getWorldPosition(new T.Vector3());
  }
  if (a.pulse) return releasePoint(a.pivot);
  if (a.rig?.soldiers) return a.rig.soldiers[0].rifle.localToWorld(bore.clone());
  if (a.motion.u.kind === 'guard') return a.pivot.localToWorld(distantBore.clone());
  if (a.motion.u.kind === 'turret') return a.pivot.localToWorld(new T.Vector3(0, 0.7, 0.78));
}
