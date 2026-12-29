import { HZ, tileSight } from './engine.js';
import { evidence, sector } from './evidence.js';
import { scanRadius } from './sensors.js';

// Watch only the decision stream and accepted commands. A bookmark can
// highlight a subsequent observation of the same area, never an association
// with a hidden entity. The tape contains no future classification here.
export function signalReplay() {
  const best = {};
  const pending = [];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function consider(mark, score) {
    if (!best[mark.channel] || score > best[mark.channel].score) best[mark.channel] = { ...mark, score };
  }
  function advance(views, accepted) {
    const tick = views[0].tick;
    while (pending.length && tick - pending[0].tick > 30) pending.shift();
    for (const mark of pending) {
      const follow = evidence(views[mark.team], mark);
      if (follow.classes.length || follow.seen.length)
        consider(mark, mark.score + (follow.classes.length ? 4 : 3));
    }
    for (const v of views) {
      for (const c of v.contacts) {
        if (c.at !== tick || !['sound', 'tremor'].includes(c.channel)) continue;
        const response = accepted.find(([t, a]) => {
          const e = a.evidence;
          if (t !== v.team || e?.channel !== c.channel || e.at !== tick || e.x !== c.x || e.y !== c.y)
            return false;
          const u = v.own.find((u) => u.id === a.id);
          if (!u) return false;
          if (a.op === 'scan') return distance(u, c) <= scanRadius(u) + c.radius;
          return ['move', 'push'].includes(a.op) && distance(a, c) < Math.max(7, distance(u, c));
        })?.[1];
        const clear = !v.enemies.some((e) => sector(e) === sector(c));
        const score = (response ? 8 : 0) + (c.band ? 2 : 0) + (clear ? 1 : 0);
        const mark = {
          team: v.team,
          channel: c.channel,
          band: c.band,
          x: c.x,
          y: c.y,
          tick,
          end: tick + 35,
          score,
          responded: !!response,
          ...(response && { response: { op: response.op, id: response.id } }),
        };
        consider(mark, score);
        if (response && clear) pending.push(mark);
      }
    }
  }
  return { advance, best };
}

// Omniscient bookmark. A ridge matters only if *all* eyes would lose the
// target without their extra range. A lob needs an actual blocked direct
// line and an independent spotter. Neither inference uses a contact report.
export function terrainReplay(game) {
  const best = {};
  let rank = -1;
  const pin = ({ id, kind, faction, x, y }) => ({ id, kind, faction, x, y });
  function advance(previous, { shots, tick }) {
    for (const hit of shots) {
      if (![6, 8, 13].includes(hit.k)) continue;
      const { team, bx, by } = hit;
      const friends = previous.units.filter((u) => u.team === team);
      const shooter = friends.find((u) => u.id === hit.source);
      if (!shooter) continue;
      const indirect = hit.k === 8;
      const blocked = indirect && !game.terrain.clear(shooter, { x: bx, y: by });
      const tile = { x: Math.round(bx), y: Math.round(by) };
      const eyes = [];
      for (const u of friends) {
        const s = tileSight(game, u, tile);
        if (s.seen) eyes.push({ ...pin(u), d: s.d, reach: s.reach, boosted: s.bonus > 0 && s.d > u.sight });
      }
      if (!eyes.length || eyes.some((u) => u.id === shooter.id)) continue;
      const high = eyes.every((u) => u.boosted);
      if (!high && !blocked) continue;
      // Prefer the visible arc over a ridge when a match contains both
      // a plain high-ground sighting and an otherwise impossible shot.
      const score = 10 * blocked + 6 * high + 2 * indirect + 1 / eyes.length;
      if (score <= rank) continue;
      rank = score;
      // Show at most two witnesses, preserving the count used for the proof.
      eyes.sort((a, b) => a.d - b.d || a.id - b.id);
      best.ridge = {
        ...pin(shooter),
        team,
        bx,
        by,
        tick,
        shot: tick,
        end: tick + HZ,
        high,
        indirect,
        blocked,
        observers: eyes.slice(0, 2),
        total: eyes.length,
      };
    }
  }
  return { advance, best };
}
