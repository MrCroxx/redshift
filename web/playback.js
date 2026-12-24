import { mobile } from '../roster.js';
import { INTERVAL } from '../engine.js';
import { scorebook } from './cast/records.js';
import { createPolicy } from '../agents/policy.js';

// Shots use the centres at the start of the tick. Resolve them before anything
// moves, dies or switches targets. Do not add replay metadata to agent views.
function shotsAt(frame, previous) {
  return frame.shots.map((shot) => {
    const source = previous.units.find(
      (u) => u.team === shot.team && u.x === shot.x && u.y === shot.y && u.kind !== 'drone',
    );
    const target = previous.units.find(
      (u) =>
        u.team !== shot.team &&
        u.x === shot.bx &&
        u.y === shot.by &&
        !([6, 8, 11, 13, 14].includes(shot.k) && u.kind === 'drone'),
    );
    return { ...shot, tick: frame.tick, source: source?.id, target: target?.id, kind: target?.kind };
  });
}

// A blocked mover sometimes alternates between two avoidance directions
// on consecutive steps. Absorb that chatter only in the visual path. Its
// endpoints, rests, firing positions and impact positions remain exact.
function waypoints(before, frame, after) {
  const fixed = new Set(after?.shots.flatMap((s) => [s.source, s.target]));
  return frame.units
    .filter((u) => mobile(u.kind))
    .map((u) => {
      if (!before || !after || fixed.has(u.id) || u.down) return u;
      const a = before.units.find((p) => p.id === u.id);
      const b = after.units.find((p) => p.id === u.id);
      if (!a || !b || (u.x - a.x) * (b.x - u.x) + (u.y - a.y) * (b.y - u.y) >= 0) return u;
      const dx = a.x + b.x - 2 * u.x,
        dy = a.y + b.y - 2 * u.y;
      const factor = Math.min(0.25, 0.096 / Math.hypot(dx, dy));
      return { ...u, x: u.x + factor * dx, y: u.y + factor * dy };
    });
}

// Keep a short rolling window rather than a second game or a recording of all
// units. Simulation and decision snapshots advance together at the far end.
// The HUD and both team views stay on the presented tick at the near end.
export function playback(game, log) {
  const orders = log && new Map(log.orders);
  const scores = scorebook(game);
  let controllers;
  const queue = [],
    past = [];
  function append(previous) {
    const jobs = new Map(previous?.jobs);
    if (previous) {
      const { frame, views } = previous;
      if (frame.tick % INTERVAL === 0) {
        const commands = orders
          ? orders.get(frame.tick) || []
          : game.resolve(
              frame,
              controllers.map((decide, t) => decide(views[t])),
            ).accepted;
        for (const [team, cmd] of commands) {
          if (orders && game.apply(team, cmd) !== 'ok') continue;
          if (cmd.op === 'repair') jobs.set(cmd.id, cmd.target);
        }
      }
      game.step();
    }
    const frame = game.state();
    for (const [id, target] of jobs) {
      if (
        !frame.units.some((u) => u.id === id && u.order === 'repair') ||
        !frame.units.some((u) => u.id === target && u.down)
      )
        jobs.delete(id);
    }
    if (frame.shots.length) frame.shots = shotsAt(frame, previous.frame);
    if (previous) previous.points = waypoints(queue.at(-2)?.frame, previous.frame, frame);
    const views =
      frame.tick % INTERVAL === 0 || frame.result >= 0
        ? [0, 1].map((t) => game.observe(t, frame))
        : previous.views;
    const lost = previous?.frame.units.find(
      (u) => (u.kind === 'factory' || u.kind === 'hq') && !frame.units.some((b) => b.id === u.id),
    );
    const collapse = lost && {
      x: lost.x,
      y: lost.y - (lost.kind === 'hq' ? 0.65 : 0.33),
      tick: frame.tick,
      span: 7,
    };
    const score = scores.append(frame);
    const decision = views === previous?.views ? previous.decision : score;
    queue.push({ frame, views, points: waypoints(null, frame), jobs, collapse, score, decision });
  }
  function advance() {
    if (queue[0]?.frame.result >= 0) return queue[0];
    if (queue.length) past.push(queue.shift());
    if (past.length > 120) past.shift();
    while (queue.length < 8 && !(queue.at(-1)?.frame.result >= 0)) append(queue.at(-1));
    return queue[0];
  }
  function reset() {
    game.reset();
    scores.reset();
    if (!orders) controllers = [createPolicy('foundry'), createPolicy('vanguard')];
    past.length = 0;
    queue.length = 0;
    return advance();
  }
  // Retain a short strip for backward steps. The simulation stays at
  // the far end. Re-reading a cached decision must not apply it twice.
  function seek(tick) {
    if (!queue.length || tick < (past[0] ?? queue[0]).frame.tick) reset();
    while (queue[0].frame.tick > tick && past.length) queue.unshift(past.pop());
    while (queue[0].frame.tick < tick && queue[0].frame.result < 0) advance();
    return queue[0];
  }
  function cues(pov) {
    const next = new Map();
    if (pov !== -1) return next;
    for (const { frame } of queue.slice(0, 8)) {
      for (const shot of frame.shots) {
        if (shot.source && !next.has(shot.source)) next.set(shot.source, shot);
      }
    }
    return next;
  }
  // A spectator can see a chassis turn in place before it pulls away.
  // Never interpolate a team view through a future decision snapshot.
  function paths(pov) {
    if (pov !== -1) return;
    const paths = new Map();
    for (const [i, item] of queue.slice(0, 8).entries()) {
      // The last visible endpoint may already have an eighth future
      // sample after a rewind. Never use it to smooth the seven-step preview.
      const points = i === 7 ? waypoints(null, item.frame) : item.points;
      for (const u of points) {
        if (!paths.has(u.id)) paths.set(u.id, []);
        paths.get(u.id).push(u);
      }
    }
    return paths;
  }
  // The order log is authoritative even when two disabled tanks touch.
  // This association is presentation-only and never added to an agent view.
  function repairs(pov) {
    const { jobs, frame } = queue[0],
      active = new Map();
    for (const [id, target] of jobs) {
      const truck = frame.units.find((u) => u.id === id);
      if (truck.work > 0 && (pov === -1 || pov === truck.team)) {
        const { x, y } = frame.units.find((u) => u.id === target);
        active.set(id, { id: target, x, y, work: truck.work });
      }
    }
    return active;
  }
  function collapse(pov) {
    return pov === -1 ? queue.slice(0, 8).find((item) => item.collapse)?.collapse : undefined;
  }
  function stats(pov = -1) {
    const item = queue[0];
    return scores.read(pov === -1 ? item.score : item.decision, item.views[pov]);
  }
  function history(pov = -1) {
    const item = queue[0];
    return scores.history(pov === -1 ? item.score : item.decision, pov);
  }
  return { reset, advance, cues, paths, seek, repairs, collapse, stats, history };
}
