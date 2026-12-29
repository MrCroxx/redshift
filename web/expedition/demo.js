import { lineStudy } from './line-study.js';
import { HZ } from '../../engine.js';
import { fighter, mobile, industry, airfield } from '../../roster.js';
import { advanceMotion, ease, recoil, sampleMotion } from '../kinematics.js';
import { poseActor } from '../pose.js';

// The guide animates the real joints and site geometry on a local clock,
// independent from the match and from the spectator's information stream.
// Both catalogues use an accelerated six-second demonstration with a
// short dwell on the completed silhouette. The real cost and construction
// time are always taken from the simulation catalogue.
export const buildSeconds = 6;
const phases = {
  human: ['展开工装', '铰接装配', '锁定装甲'],
  shell: ['培植基床', '自行生长', '外壳矿化'],
  array: ['固定锚座', '翻起支架', '扣合框架'],
};
export const siteProgress = (elapsed) => Math.min(1, (elapsed % (buildSeconds + 1.9)) / buildSeconds);
export const sitePhase = (faction, v) =>
  v === 1 ? '建成' : phases[faction][v < 0.35 ? 0 : v < 0.76 ? 1 : 2];

const flat = () => 0;
export function specimen(a, u, remove, models) {
  let production;
  const still = advanceMotion(null, u, 0);
  const k = u.kind;
  function pose(time, mode = 'idle', completion = 1) {
    if ((mode === 'line' && k === 'factory') || (airfield(k) && (mode === 'action' || mode === 'line'))) {
      production ??= lineStudy(a, models, u);
      production.pose(time, mode === 'action' ? siteProgress(time) : completion);
      return;
    }
    if (production) {
      production.release();
      production = null;
    }
    const work = mode === 'action';
    const stage = mode === 'build' && !mobile(k);
    const duration = u.duration || 150;
    const unit = {
      ...u,
      build: stage ? (1 - completion) * duration : 0,
      duration,
      project: work
        ? k === 'lab'
          ? 'weapons'
          : k === industry[u.faction].site
            ? 'mastery'
            : null
        : null,
      queue: work && k === 'factory' ? ['guard', 'tank'] : work && k === 'hq' ? ['truck'] : [],
      ...(work && { progress: (time % 4.5) / 4.5 }),
      ...(work &&
        u.faction === 'shell' &&
        k === 'factory' && {
          brood: { right: time % 9 >= 4.5, progress: ((time % 4.5) / 4.5) * 0.5 },
          progress: 0.5 + 0.5 * ((time % 4.5) / 4.5),
        }),
    };
    a.motion =
      work && (k === 'factory' || k === 'hq')
        ? advanceMotion(null, unit, time * HZ)
        : { ...still, u: unit, prior: unit, tick: time * HZ };
    const p = sampleMotion(a.motion, 0);
    if (u.faction === 'array') p.aperture = 1;
    if (work && p.line?.chambers) {
      // The newly vacated mouth folds back under the shell lip instead
      // of snapping shut at the start of the next demonstration cycle.
      const free = Number(!unit.brood.right);
      p.line.chambers[free] += (1 - p.line.chambers[free]) * (1 - ease((time % 4.5) / 0.68));
    }
    if (stage) p.time = 0;
    if (work) {
      const phase = time % 3.6;
      const age = phase - 1.83;
      // Keep the trajectory continuous through the loop boundary.
      const sway = Math.sin(time * 1.17);
      if (
        fighter(k) ||
        ['turret', 'bastion', 'lens', 'snare', 'hq', 'halo', 'anemone', 'flakpost'].includes(k)
      ) {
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
      if ((k === 'guard' || k === 'kite') && u.faction === 'array') {
        // Walk, settle, open for a bearing, then fold for departure.
        const fold = ease((phase - 2.74) / 0.43);
        p.aperture = ease((phase - 1.1) / 0.6) * (1 - fold);
        p.run = 0.83 * (1 - ease((phase - 0.72) / 0.41) + fold);
        p.stride = p.distance =
          (Math.floor(time / 3.6) * 1.57 + Math.min(0.93, phase) + Math.max(0, phase - 2.96)) * 1.46;
      }
      if (k === 'fan') p.deploy = ease(0.5 + Math.sin(time * 1.2));
      p.scan = ease((Math.sin(time * 1.8) - 0.4) * 1.7);
    }
    poseActor(a, 0, flat, p);
  }
  pose(0);
  return {
    object: a.root,
    pose,
    release() {
      production?.release();
      remove(a);
    },
  };
}
