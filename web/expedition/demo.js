import { HZ } from '../../engine.js';
import { fighter, mobile } from '../../roster.js';
import { advanceMotion, ease, recoil, sampleMotion } from '../kinematics.js';
import { poseActor } from '../pose.js';

// The guide animates the real joints and site geometry on a local clock,
// independent from the match and from the spectator's information stream.
const flat = () => 0;
export function specimen(a, u, remove) {
  const still = advanceMotion(null, u, 0);
  const k = u.kind;
  function pose(time, mode = 'idle', completion = 1) {
    const work = mode === 'action';
    const stage = mode === 'build' && !mobile(k);
    const duration = u.duration || 150;
    const unit = {
      ...u,
      build: stage ? (1 - completion) * duration : 0,
      duration,
      project: k === 'lab' && work ? 'weapons' : null,
      queue: work && ['factory', 'hq'].includes(k) ? ['truck'] : [],
    };
    a.motion = { ...still, u: unit, prior: unit, tick: time * HZ };
    const p = sampleMotion(a.motion, 0);
    if (work) {
      const phase = time % 3.6;
      const age = phase - 1.83;
      // Keep the trajectory continuous through the loop boundary.
      const sway = Math.sin(time * 1.17);
      if (fighter(k) || k === 'turret' || k === 'hq') {
        const flak = k === 'flak';
        const shot = flak ? (time % 0.33) - 0.17 : age;
        p.aim = p.hull + sway * (k === 'bulwark' ? 0.09 : 0.42);
        p.charge = shot < 0 ? ease(1 + shot / 0.71) : 0;
        p.fired = shot >= 0 ? shot : Infinity;
        p.kick = recoil(shot);
        if (flak) p.lock = { salvo: Math.floor(time / 0.33) };
        if (k === 'bulwark') p.strikePreview = age * 0.42;
        if (k === 'tank' && u.faction !== 'array') p.deploy = 0.5 + 0.5 * Math.sin(time * 0.77);
      }
      if (k === 'truck') {
        p.work = 0.5 + 0.5 * ease(Math.sin(time * 1.1));
        p.cutter = time * 8.5;
        p.fill = 0.525 + 0.44 * Math.sin(time * 1.06);
      } else if (mobile(k) && !['bulwark', 'tank', 'lance', 'flak', 'fan'].includes(k)) {
        p.run = 0.83;
        p.distance = p.stride = time * 1.46;
        p.yawSpeed = 0.17 * Math.sin(time * 1.2);
      }
      if (k === 'fan') p.deploy = ease(0.5 + Math.sin(time * 1.2));
      p.scan = ease((Math.sin(time * 1.8) - 0.4) * 1.7);
    }
    poseActor(a, 0, flat, p);
  }
  pose(0);
  return { object: a.root, pose, release: () => remove(a) };
}
export function releaseActor(a) {
  a.root.removeFromParent();
  a.site?.dispose();
  a.pulse?.dispose();
  a.wear?.dispose();
  for (const light of a.lights) light.material.dispose();
  a.body.traverse((m) => {
    if (m.isSkinnedMesh) m.skeleton.dispose();
  });
}
