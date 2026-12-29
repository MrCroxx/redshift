import { flying } from '../roster.js';
import { HZ } from '../engine.js';
import { advanceMotion, sampleMotion, ease, mix } from './kinematics.js';
import { flightHeight } from './footprint.js';
import { loadingPose } from './line-path.js';
import { poseActor } from './pose.js';
import { releaseActor } from './actors.js';
import { powerFeed } from './works.js';

const flat = () => 0;

// In-process pieces borrow the regular field geometry and skeleton. They
// do not enter the actor map, selection, event history or strength ledger.
export function factoryFloor(a, models, ratio, height, feeds) {
  const { u, prior, tick } = a.motion;
  connections(a, ratio, height, feeds);
  const pose = loadingPose(u, prior, tick, ratio, a.motion.departure);
  workpiece(a, models, ratio, height, pose);
}

export function connections(a, ratio, height, feeds) {
  const { u, tick } = a.motion;
  if (u.faction === 'array' && u.kind === 'factory' && (a.feeds || feeds)) {
    a.feeds ??= [];
    for (const feed of a.feeds) feed.hide();
    for (const [i, v] of (feeds ?? []).entries()) {
      const kit = (a.feeds[i] ??= powerFeed(a));
      kit.update(v, height(v.x, v.y) - a.root.position.y, (tick + ratio) / HZ, ratio);
    }
  }
}

export function workpiece(a, models, ratio, height, pose) {
  const { u, tick } = a.motion;
  if (a.payload && a.payload.motion.u.kind !== pose?.kind) {
    releaseActor(a.payload);
    a.payload = null;
  }
  if (!pose) return;
  const { x, z, kind, run } = pose;
  if (!a.payload) {
    const work = {
      kind,
      team: u.team,
      faction: u.faction,
      id: u.id,
      x: 0,
      y: 0,
      hp: 1,
      max: 1,
      face: u.face,
      aim: u.face,
      order: 'idle',
      cd: 0,
      work: 0,
      still: 0,
      queue: [],
      sources: [0, 0],
    };
    const piece = models.create(work, a.high);
    piece.motion = advanceMotion(null, work, tick);
    a.payload = piece;
    a.root.add(piece.root);
  }
  const b = a.payload;
  b.motion.tick = tick;
  const p = sampleMotion(b.motion, ratio);
  const ramp = height(u.x + x, u.y + z) - a.root.position.y;
  const y = flying(kind)
    ? mix(
        pose.height,
        flightHeight(p.time) - a.root.position.y,
        pose.vertical ? run : ease((run - 0.41) / 0.59),
      )
    : pose.height + ramp * run;
  p.stride = p.distance = Math.hypot(x, z);
  p.run = 4 * run * (1 - run);
  poseActor(b, ratio, flat, p);
  b.root.position.set(x, y, z);
}
export function emptyFloor(a) {
  if (a.payload) releaseActor(a.payload);
  a.payload = null;
  if (a.feeds) for (const f of a.feeds) f.hide();
}
