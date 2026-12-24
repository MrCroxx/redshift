import { animate } from './expedition/rig.js';
import * as T from 'three';
import { sprintStride } from '../art/source/pose.js';
import { aimTurret, drive, liftCovers, machinery, march, vehicles, weld } from './motion.js';
import { sampleMotion, clamp, arc, mix } from './kinematics.js';
import { cycle, releasePoint } from './pulse.js';
import { aimPoint, weathering } from './damage.js';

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
  body.position.y = -0.066 * down - 0.015 * Math.abs(shock) - 0.009 * kick;
}

export function poseActor(a, ratio, height, p = sampleMotion(a.motion, ratio)) {
  const { body, root, pivot, lights, motion, rig } = a;
  const { u, prior, hit } = motion;
  const k = u.kind;
  const { x, z, time, hull, aim, run, down, shock } = p;
  const ground = height(x, z);
  root.position.set(x, k === 'drone' ? 1.695 + 0.097 * Math.sin(time * 3.7) : ground, z);
  body.scale.y = body.scale.x * (1 - mix(prior.build || 0, u.build || 0, ratio) / 150);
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
    body.rotation.set(0, hull, 0);
    if (a.high) {
      const stride = sprintStride * body.children[0].scale.x;
      march(
        rig,
        p.distance / stride,
        run,
        time,
        clamp(arc(aim - hull), -1.18, 1.18),
        p.kick + shock * 0.65,
        true,
      );
    }
  } else if (k === 'drone') {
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
    const power = a.high ? machinery(rig, time) : 1;
    a.power = power;
    if (a.high && k === 'hq') a.spill.intensity = 0.38 + 1.52 * power;
    if (a.high && k === 'factory') {
      lights[0].position.z = 0.358 + rig.starboard.position.z;
      lights[1].position.z = 0.074 + rig.port.position.z;
    }
    for (const l of lights.slice(0, 2))
      l.material.opacity =
        (0.12 + 0.88 * power) * (0.69 + 0.22 * Math.sin(18 * time) + 0.09 * Math.cos(33 * time));
  }
  if (hit || u.down || (!u.build && u.hp < u.max)) {
    a.wear ??= weathering(body);
    const severity = clamp((1 - mix(prior.hp, u.hp, ratio) / u.max) * 1.1);
    a.wear.update(a.marks, time, severity, down, 0, p.outage);
  }
}

export function muzzle(a) {
  if (a.custom) return a.custom.parts.muzzle?.getWorldPosition(new T.Vector3());
  if (a.pulse) return releasePoint(a.pivot);
  if (a.rig?.soldiers) return a.rig.soldiers[0].rifle.localToWorld(new T.Vector3(0.007, -0.024, 0.332));
  if (a.motion.u.kind === 'turret') return a.pivot.localToWorld(new T.Vector3(0, 0.7, 0.78));
}
