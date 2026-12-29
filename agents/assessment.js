// All inputs are annotated, local observations. A score of one is roughly
// the strength of a fresh line infantry unit. This is not a win probability.
import { mobile, flying } from '../roster.js';
import { inspectUnit, perSecond, ready } from '../field-guide.js';
import { dist, field, range, gap as distance } from './field.js';
import { near, point } from './foundations.js';
import { evidence, sector } from '../evidence.js';

export const armed = (u) => ready(u) && u.stats?.damage > 0;
const available = (u) => !!u?.stats?.damage && u.hp > 0 && !u.down && !u.vacant && !u.constructing;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const accuracy = (n) => Math.round(n * 10) / 10;
export function power(u, targets = []) {
  if (!armed(u)) return 0;
  const s = u.stats;
  let dps = 0,
    n = 0;
  // Sample an actual opposing composition when one has been observed.
  for (const v of targets) {
    if (!available(v)) continue;
    dps += perSecond(u, v);
    n++;
  }
  dps = n ? dps / n : perSecond(u);
  if (s.secondary && targets.length >= 2) {
    let neighbours = 0;
    for (const v of targets)
      if (targets.some((e) => e !== v && dist(v, e) < s.secondary.range)) neighbours++;
    dps += (((s.secondary.damage * 10) / s.cycle) * neighbours) / targets.length;
  }
  const projection = clamp(1 + (range(u) - 4.5) * 0.054, 0.8, 1.3);
  // Blast shields only help when approached from the front. Do not credit
  // their entire value before the bearing is known.
  const durability = u.hp * (1 + (s.armour + 0.35 * (s.shield || 0)) * 0.058);
  const cycle = Math.max(0.68, 1 - (u.cd || 0) * 0.012);
  return (Math.sqrt(durability * dps) / 32) * projection * cycle * (u.confidence ?? 1);
}

export function arrival(u, p, board) {
  const distanceToPoint = distance(u, p),
    reach = flying(p.kind) ? (u.stats.antiAir?.range ?? range(u)) : range(u),
    gap = Math.max(0, distanceToPoint - reach);
  const path = u.siege || u.stats.indirect || flying(u.kind) || board.clear(u, p, 0);
  const minimum = (u.siege ? u.stats.siegeWeapon.minRange : u.stats.minRange) || 0;
  if (!mobile(u.kind) || u.siege) return gap || !path || distanceToPoint < minimum ? Infinity : 0;
  // Estimate the detour, never ask the engine to path through hidden units.
  const speed = u.stats.speed * (u.resin || (u.coated && !u.age) ? 0.65 : 1);
  return (Math.max(gap, minimum - distanceToPoint) + (path ? 0 : 3.5)) / Math.max(0.1, speed);
}

export function compareAt(p, ours, opposition, board, horizon = 7) {
  const neighbours = (list) => list.filter((u) => armed(u) && arrival(u, p, board) < horizon);
  const a = neighbours(ours),
    b = neighbours(opposition);
  function total(side, other) {
    let score = 0;
    for (const u of side) {
      const high = !flying(u.kind) && board.high(u) && !board.high(p) ? 1.09 : 1;
      const weight = 1 - (0.73 * arrival(u, p, board)) / horizon;
      score += power(u, other) * weight * high;
    }
    return accuracy(score);
  }
  return {
    ours: total(a, b),
    theirs: total(b, a),
    ready: a.length,
    seen: b.filter((u) => !u.age).length,
  };
}

// Identity is available only on optical contacts. Age them on elapsed
// time, never on a kill or disappearance outside our team's knowledge.
export function reconnaissance(start) {
  const { map, team, hz } = start;
  const cell = (p) => Math.round(p.y) * map.width + Math.round(p.x);
  const history = new Map(),
    checked = new Int32Array(map.width * map.height).fill(-1);
  function update(view, sites) {
    const { fog, tick, enemies, contacts } = view;
    for (let i = 0; i < fog.length; i++) if (fog[i] === 2) checked[i] = tick;
    for (const [id, u] of history) {
      const age = tick - u.last,
        limit = hz * (mobile(u.kind) ? 12 : 90);
      if (checked[cell(u)] === tick || age >= limit || view.active?.[u.team] === false)
        history.delete(id);
    }
    for (const e of enemies) history.set(e.id, { ...e, team: e.team ?? 1 - team, last: tick });
    const known = [...history.values()].map((u) => {
      const age = tick - u.last;
      const confidence =
        age === 0 ? 1 : mobile(u.kind) ? 0.74 * (1 - age / (12 * hz)) : 0.94 - age / (180 * hz);
      return { ...u, age, confidence };
    });
    // A scan, a sound and a motion return can all describe one decoy.
    const suspects = new Map();
    for (const c of contacts) {
      if (c.at !== tick || c.channel === 'emission') continue;
      const data = evidence(view, c);
      if (data.seen.length) continue;
      const asset = near(c, sites);
      const score =
        (data.physical ? 4 : 0) +
        (c.band === 'heavy' ? 2 : 0) +
        (data.possibleFeint ? -2 : 0) +
        (c.channel === 'sound' || c.channel === 'tremor' ? 0.7 : 0) -
        dist(asset, c) * 0.28;
      const s = sector(c);
      if (!suspects.has(s) || suspects.get(s).score < score)
        suspects.set(s, {
          report: c,
          asset,
          score,
          physical: data.physical,
          possibleFeint: data.possibleFeint,
        });
    }
    const reports = [...suspects.values()].sort((a, b) => b.score - a.score);
    return { known, reports, checkedAt: (p) => checked[cell(p)] };
  }
  return update;
}

// One instance per team per match. Only JSONL observations are needed.
// The policy and third-party controllers use the same force estimates.
// Call once per new packet, then query any number of candidate objectives.
export function createAssessment(start) {
  const { team, map, roster } = start;
  if (!map || !roster) throw new TypeError('Assessment requires a first faction observation');
  const origin = point(map.bases[team]),
    update = reconnaissance(start);
  let last = -1;
  return function assess(packet) {
    if (packet.team !== team || packet.tick < last)
      throw new RangeError('Expected observations from one team in chronological order');
    last = packet.tick;
    const own = packet.own.map((u) => inspectUnit(roster, u, packet.tech));
    // Never infer a hidden research upgrade, cooldown or movement order.
    const enemies = packet.enemies.map((u) => inspectUnit(roster, u));
    const view = { ...packet, map, roster, own, enemies };
    const bases = own.filter((u) => u.kind === 'hq'),
      plants = own.filter((u) => u.kind === 'factory');
    const home =
      bases.find((u) => !u.build) ||
      bases[0] ||
      plants[0] ||
      near(
        origin,
        own.filter((u) => u.kind === 'truck'),
      ) ||
      origin;
    const sites = [...bases, ...plants];
    if (!sites.length) sites.push(home);
    const board = field(map, view);
    const intel = update(view, sites);
    const estimate = (p, { within = 7, against, units = own } = {}) => {
      if (!Number.isFinite(within) || within <= 0)
        throw new RangeError('Expected positive response time in seconds');
      if (
        !Number.isFinite(p?.x) ||
        !Number.isFinite(p.y) ||
        p.x < 0 ||
        p.x >= map.width ||
        p.y < 0 ||
        p.y >= map.height
      )
        throw new RangeError('Expected a position on the map');
      const opposition = against == null ? intel.known : intel.known.filter((u) => u.team === against);
      return compareAt(p, units, opposition, board, within);
    };
    return { view, board, home, sites, ...intel, estimate };
  };
}
