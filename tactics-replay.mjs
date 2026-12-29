import { INTERVAL } from './engine.js';
import { combat, dist, radius, segmentDistance } from './agents/field.js';

// A label on a command is not evidence of a manoeuvre. Check the hit,
// obstruction, both accepted moves and finally the actual positions.
export function findCooperation() {
  let previous = new Map();
  let escaping = new Map();
  let pending = [];
  const mark = (u, cmd) => ({ id: u.id, x: u.x, y: u.y, gx: cmd.x, gy: cmd.y });
  const destination = (p) => ({ x: p.gx, y: p.gy });
  const advanced = (u, p) => u && combat(u) && dist(p, destination(p)) - dist(u, destination(p)) > 0.65;

  return function sample({ units, tick }, accepted) {
    const current = new Map(units.map((u) => [u.id, u]));
    for (const cue of pending) {
      if (tick < cue.end) continue;
      const { retreat, helper } = cue;
      const a = current.get(retreat.id),
        b = current.get(helper.id);
      if (
        advanced(a, retreat) &&
        advanced(b, helper) &&
        segmentDistance(retreat, destination(retreat), b) >= radius(a) + radius(b)
      )
        return cue;
    }
    pending = pending.filter((cue) => tick < cue.end);
    // Only the final order for each unit can produce the move.
    const commands = new Map(accepted.map(([, cmd]) => [cmd.id, cmd]));
    // A lateral escape can turn into a coordinated exit on the next decision.
    const hit = new Map();
    for (const cmd of commands.values()) {
      if (cmd.op !== 'move' || cmd.intent !== 'withdraw') continue;
      const u = current.get(cmd.id),
        before = previous.get(cmd.id)?.hp;
      if (u && before > u.hp) hit.set(cmd.id, { tick, before, path: mark(u, cmd) });
    }
    for (const cmd of commands.values()) {
      if (cmd.op !== 'move' || cmd.intent !== 'yield') continue;
      const move = commands.get(cmd.assist);
      if (move?.op !== 'move' || move.intent !== 'withdraw') continue;
      const a = current.get(move.id),
        b = current.get(cmd.id);
      if (!a || !b || !combat(a) || !combat(b) || a.team !== b.team) continue;
      const start = hit.get(a.id) || escaping.get(a.id);
      if (!start || segmentDistance(a, move, b) >= radius(a) + radius(b)) continue;
      if (start.tick < tick && !advanced(a, start.path)) continue;
      pending.push({
        tick,
        end: tick + 2 * INTERVAL,
        team: a.team,
        before: start.before,
        hp: a.hp,
        ...(start.tick < tick && { first: { tick: start.tick, ...start.path } }),
        retreat: mark(a, move),
        helper: mark(b, cmd),
      });
    }
    previous = current;
    escaping = hit;
  };
}
