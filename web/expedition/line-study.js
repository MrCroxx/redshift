import { HZ } from '../../engine.js';
import { radius, airfield, branches } from '../../roster.js';
import { releaseActor } from '../actors.js';
import { advanceMotion, sampleMotion, ease } from '../kinematics.js';
import { connections, emptyFloor, workpiece } from '../line.js';
import { rampPose } from '../line-path.js';
import { poseActor } from '../pose.js';
import { displayUnit } from './specimen.js';

const floor = () => 0;
const opening = 90 / 113;
const stages = {
  human: ['工装就位', '压合装甲', '驶出坡道'],
  shell: ['双腔育壳', '鹦鹉螺出腔', '刺螺出腔'],
  array: ['节点接入', '吊装机体', '脉冲机甲离台'],
};
export function linePhase(faction, v, kind = 'factory') {
  if (airfield(kind)) return v >= 1 ? '升空' : v < 0.28 ? '准备起飞' : v < 0.73 ? '打开舱口' : '垂直起飞';
  const cut = faction === 'shell' ? [0.646, opening] : [0.303, 0.793];
  return v >= 1 ? '交付' : stages[faction][v < cut[0] ? 0 : v < cut[1] ? 1 : 2];
}

// A reversible sample, independent of the replay clock. Each lane retains
// the finished unit for inspection. Going backwards cannot allocate a new
// combat unit, run a simulation step or reuse work from a previous frame.
export function lineStudy(a, models, template) {
  const { team, faction } = template;
  const shell = faction === 'shell';
  const second = { root: a.root, high: a.high };
  let node;
  function pose(time, v) {
    if (airfield(template.kind)) {
      const kind = branches[faction].bomber;
      const u = { ...template, build: 0, progress: v, queue: [kind] };
      a.motion = advanceMotion(null, u, time * HZ);
      poseActor(a, 0, floor);
      workpiece(a, models, 0, floor, rampPose(u, kind, v, ease((v - 0.738) / 0.255)));
      return;
    }
    // A heavy hull occupies the first mould for 90 steps. A prepaid
    // guard can accrue 22 of its 45 steps while the first one grows.
    const t = v * (shell ? 113 : 90);
    const left = Math.min(1, t / 90);
    const right = shell ? (t < 90 ? Math.min(22, t / 2) : 22 + t - 90) / 45 : 0;
    const u = {
      ...template,
      build: 0,
      progress: left,
      queue: ['tank'],
      ...(shell && { brood: { right: false, progress: right } }),
    };
    a.motion = advanceMotion(null, u, time * HZ);
    const p = sampleMotion(a.motion, 0);
    poseActor(a, 0, floor, p);
    function stage(slot, kind, progress, exit, from, other) {
      slot.motion = a.motion;
      const rig = other ? { ...u, brood: { right: true } } : u;
      const gate = { x: shell ? (other ? 0.7 : -0.7) : 0, y: 1.54 + radius[kind] };
      const run = ease((t - from) / (exit - from));
      workpiece(slot, models, 0, floor, rampPose(rig, kind, progress, run, gate));
    }
    stage(a, 'tank', left, 90, shell ? 76 : 71, false);
    if (shell) stage(second, 'guard', right, 113, 104, true);
    if (faction === 'array') {
      const worker = {
        ...displayUnit(team, faction, 'truck'),
        face: Math.PI,
        aim: Math.PI,
        fill: 0,
        order: 'link',
        still: 4 + Math.min(4, v * 23),
        x: 2.082,
      };
      if (!node) {
        node = models.create(worker, a.high);
        a.root.add(node.root);
      }
      node.motion = advanceMotion(null, worker, a.motion.tick);
      poseActor(node, 0, floor);
      connections(a, 0, floor, [worker]);
    }
  }
  function release() {
    emptyFloor(a);
    emptyFloor(second);
    if (node) releaseActor(node);
    node = null;
  }
  return { pose, release };
}
