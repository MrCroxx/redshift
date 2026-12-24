import { INTERVAL } from '../engine.js';
import { policy } from '../agents/policy.js';

// Shots use the centres at the start of the tick. Resolve them before anything
// moves, dies or switches targets. Do not add replay metadata to agent views.
function shotsAt(frame, previous) {
  return frame.shots.map((shot) => {
    const source = previous.units.find(
      (u) => u.team === shot.team && u.x === shot.x && u.y === shot.y && u.kind !== 'drone',
    );
    const target = previous.units.find(
      (u) =>
        u.team !== shot.team && u.x === shot.bx && u.y === shot.by && !(shot.k >= 6 && u.kind === 'drone'),
    );
    return { ...shot, tick: frame.tick, source: source?.id, target: target?.id, kind: target?.kind };
  });
}

// Keep a short rolling window rather than a second game or a recording of all
// units. Simulation and decision snapshots advance together at the far end.
// The HUD and both team views stay on the presented tick at the near end.
export function playback(game, log) {
  const orders = log && new Map(log.orders);
  const styles = ['foundry', 'vanguard'];
  const queue = [];
  function append(previous) {
    if (previous) {
      const { frame, views } = previous;
      if (frame.tick % INTERVAL === 0) {
        if (orders) {
          for (const [team, cmd] of orders.get(frame.tick) || []) game.apply(team, cmd);
        } else
          game.resolve(
            frame,
            styles.map((s, t) => policy(views[t], s)),
          );
      }
      game.step();
    }
    const frame = game.state();
    if (frame.shots.length) frame.shots = shotsAt(frame, previous.frame);
    const views =
      frame.tick % INTERVAL === 0 || frame.result >= 0
        ? [0, 1].map((t) => game.observe(t, frame))
        : previous.views;
    queue.push({ frame, views });
  }
  function advance() {
    if (queue[0]?.frame.result >= 0) return queue[0];
    queue.shift();
    while (queue.length < 8 && !(queue.at(-1)?.frame.result >= 0)) append(queue.at(-1));
    return queue[0];
  }
  function reset() {
    game.reset();
    queue.length = 0;
    return advance();
  }
  function cues(pov) {
    const next = new Map();
    if (pov !== -1) return next;
    for (const { frame } of queue) {
      for (const shot of frame.shots) {
        if (shot.source && !next.has(shot.source)) next.set(shot.source, shot);
      }
    }
    return next;
  }
  return { reset, advance, cues };
}
