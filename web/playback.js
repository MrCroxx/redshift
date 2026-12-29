import { discoveries, receipt as counterReceipt, receiptStatus } from '../recon-replay.js';
import { exitRun } from './line-path.js';
import { readPlan, recentPlan } from '../decisions.js';
import { flightTicks, longestFlight } from './weapon.js';
import { mobile, flying, radius, large, kinds, controllers as policies } from '../roster.js';
import { INTERVAL, HZ } from '../engine.js';
import { scorebook } from './cast/records.js';
import { createPolicy } from '../agents/policy.js';

// Source id, target id and the firing port sequence come from the event
// that dealt damage, even for coincident air and ground targets. Only the
// previous snapshot is guaranteed to contain a lethal hit's target.
function shotsAt(frame, previous, catalog) {
  const byId = new Map(previous.units.map((u) => [u.id, u.kind]));
  return frame.shots.map((shot) => {
    const area = catalog[shot.faction]?.[kinds[shot.k]]?.secondary;
    const burst =
      area &&
      area.mode !== 'chain' &&
      (!area.requiresFix || frame.units.some((u) => u.id === shot.source && u.sources?.[1]));
    return {
      ...(burst && { burst: area }),
      ...shot,
      tick: frame.tick,
      kind: byId.get(shot.target),
      ...(shot.bounce && { bounce: { ...shot.bounce, kind: byId.get(shot.bounce.target) } }),
    };
  });
}

// A blocked mover sometimes alternates between two avoidance directions
// on consecutive steps. Absorb that chatter only in the visual path. Its
// endpoints, rests, firing positions and impact positions remain exact.
function waypoints(before, frame, after, releases) {
  const fixed = new Set(after?.shots.flatMap((s) => [s.source, s.target, s.bounce?.target]));
  for (const s of releases ?? []) fixed.add(s.source);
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
      const x = u.x + factor * dx,
        y = u.y + factor * dy;
      // The smoothing pass cannot move an idle unit through a neighbour
      // or into a fixed launch point at either end of the interval.
      for (const p of frame.units) {
        if (p === u || !mobile(p.kind) || flying(p.kind) !== flying(u.kind)) continue;
        if ((x - p.x) ** 2 + (y - p.y) ** 2 < (radius[p.kind] + radius[u.kind]) ** 2) return u;
      }
      return { ...u, x, y };
    });
}

// The simulation only moves forward. Behind it we retain compact WASM
// packets, not meshes or a graph of unit objects for every rendered frame.
// The presentation cursor can read them in any order, even in live games.
export function playback(game, log) {
  const orders = log && new Map(log.orders);
  const teams = game.teams ?? [0, 1];
  const scores = scorebook(game);
  const plans = teams.map(() => []),
    responses = teams.map(() => []);
  const sightings = discoveries();
  let controllers, cursor, latest;
  const archive = [],
    decoded = new Map();
  const horizon = 8;
  function schedule(shot) {
    // A rendered interval starts at the previous authoritative pose. A
    // newly trained, uncrewed or transforming attacker cannot pre-fire.
    let tick = shot.tick,
      x = shot.x,
      y = shot.y;
    const limit = flightTicks(shot);
    for (let i = 0; i < limit; i++) {
      const units = at(tick - 2)?.frame.units;
      const u = units?.find((u) => u.id === shot.source);
      if (
        !u ||
        u.silent ||
        u.build ||
        u.down ||
        u.vacant ||
        u.deploy ||
        u.refit ||
        (u.kind === 'tank' && !!u.siege !== (shot.k === 8)) ||
        !units.some((u) => u.id === shot.target)
      )
        break;
      x = u.x;
      y = u.y;
      tick--;
    }
    const cue = { ...shot, tick, x, y, hitTick: shot.tick };
    (archive[tick].releases ??= []).push(cue);
  }
  function append() {
    const previous = latest;
    const jobs = new Map(previous?.jobs);
    if (previous) {
      const { frame, views } = previous;
      if (frame.tick % INTERVAL === 0) {
        if (game.setup) for (const view of views) sightings.observe(view);
        const commands = orders
          ? orders.get(frame.tick) || []
          : game.resolve(
              frame,
              controllers.map((decide, t) => (frame.active?.[t] === false ? [] : decide(views[t]))),
            ).accepted;
        for (const [team, cmd] of commands) {
          if (orders && game.apply(team, cmd) !== 'ok') continue;
          if (game.setup) {
            const record = counterReceipt(views[team], cmd, sightings);
            if (record) responses[team].push(record);
          }
          if (cmd.decision && game.setup) {
            const notes = plans[team];
            if (notes.at(-1)?.tick !== frame.tick) {
              const plan = readPlan(
                cmd.decision,
                frame.tick,
                game.catalog[game.setup.factions[team]],
                views[team].outlook,
              );
              if (plan) notes.push(plan);
            }
          }
          if (cmd.op === 'expedite') scores.expedite(team);
          if (cmd.op === 'repair') jobs.set(cmd.id, cmd.target);
        }
      }
      game.step();
    }
    const raw = game.snapshot();
    const frame = game.state(raw);
    for (const [id, target] of jobs) {
      if (
        !frame.units.some((u) => u.id === id && u.order === 'repair') ||
        !frame.units.some((u) => u.id === target && u.down)
      )
        jobs.delete(id);
    }
    if (frame.shots.length) frame.shots = shotsAt(frame, previous.frame, game.catalog);
    const views =
      frame.tick % INTERVAL === 0 || frame.result >= 0
        ? teams.map((t) => game.observe(t, frame))
        : previous.views;
    const lost = previous?.frame.units.find((u) => large(u) && !frame.units.some((b) => b.id === u.id));
    const collapse = lost && {
      x: lost.x,
      y: lost.y - (lost.kind === 'hq' ? 0.65 : 0.33),
      tick: frame.tick,
      span: 7,
    };
    const receipt = game.spectator();
    const score = scores.append(frame, receipt);
    let departures;
    for (const e of receipt.events)
      if (e.type === 'trained' && e.producer) (departures ??= []).push(exitRun(e, frame.tick, at));
    const decision = views === previous?.views ? previous.decision : score;
    archive.push({ raw, departures, shots: frame.shots, views, jobs, collapse, score, decision });
    for (const shot of frame.shots) schedule(shot);
    latest = { frame, views, jobs, collapse, score, decision };
    remember(latest);
  }
  function remember(item) {
    decoded.set(item.frame.tick, item);
    if (decoded.size > 96) decoded.delete(decoded.keys().next().value);
    return item;
  }
  function at(t) {
    if (t < 0 || t >= archive.length) return;
    if (decoded.has(t)) return decoded.get(t);
    const { raw, shots, releases, departures, ...item } = archive[t];
    const frame = game.state(raw);
    frame.shots = shots;
    return remember({ frame, ...item });
  }
  function seek(tick) {
    if (!latest) reset();
    while (archive.length < tick + horizon + longestFlight && latest.frame.result < 0) append();
    cursor = Math.max(0, Math.min(tick, archive.length - 1));
    return at(cursor);
  }
  function advance() {
    return seek(cursor + 1);
  }
  function reset() {
    game.reset();
    scores.reset();
    sightings.reset();
    for (const list of [...plans, ...responses]) list.length = 0;
    if (!orders) controllers = teams.map((t) => createPolicy(policies[t]));
    archive.length = 0;
    decoded.clear();
    latest = undefined;
    append();
    return seek(0);
  }
  // Idle prefetch is exclusive to a completed command tape. Live policy
  // decisions stay at the ordinary look-ahead. Never expose the write head.
  function prefetch() {
    if (!orders || latest.frame.result >= 0) return false;
    append();
    return latest.frame.result < 0;
  }
  function cues(pov) {
    const next = new Map();
    if (pov !== -1) return next;
    for (let t = cursor; t < cursor + horizon && t < archive.length; t++) {
      for (const shot of archive[t].releases ?? []) {
        if (shot.source && !next.has(shot.source)) next.set(shot.source, shot);
      }
    }
    return next;
  }
  function departures(pov) {
    if (pov !== -1) return;
    const result = new Map();
    for (let t = cursor + 1; t < cursor + horizon && t < archive.length; t++) {
      for (const e of archive[t].departures ?? []) if (e.from <= cursor) result.set(e.producer, e);
    }
    return result;
  }
  function paths(pov) {
    if (pov !== -1) return;
    const paths = new Map();
    for (let t = cursor; t < cursor + horizon && t < archive.length; t++) {
      const item = at(t);
      // The eighth pose never consumes the ninth, including after a seek.
      const points =
        t === cursor + horizon - 1
          ? waypoints(null, item.frame)
          : (item.points ??= waypoints(
              at(t - 1)?.frame,
              item.frame,
              at(t + 1)?.frame,
              archive[t + 1]?.releases,
            ));
      for (const u of points) {
        if (!paths.has(u.id)) paths.set(u.id, []);
        paths.get(u.id).push(u);
      }
    }
    return paths;
  }
  // The order log is authoritative even when two disabled vehicles touch.
  // This association is presentation-only and never added to an agent view.
  function repairs(pov) {
    const { jobs, frame } = at(cursor),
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
    if (pov !== -1) return;
    for (let t = cursor; t < cursor + horizon && t < archive.length; t++) {
      if (archive[t].collapse) return archive[t].collapse;
    }
  }
  function stats(pov = -1) {
    const item = at(cursor);
    const report = scores.read(pov === -1 ? item.score : item.decision, item.views[pov], item.frame);
    for (const side of report.teams) {
      if (side.hidden || side.active === false) continue;
      const view = item.views[side.team];
      if (!view?.strength) continue;
      side.strength = view.strength;
      const plan = recentPlan(plans[side.team], view.tick);
      if (plan) side.plan = plan;
      side.factions = game.setup.factions;
      side.outlook = view.outlook;
      const itemized = responses[side.team].findLast((a) => a.tick <= view.tick);
      if (itemized && view.tick - itemized.tick <= 30 * HZ) {
        side.reaction = { ...itemized, status: receiptStatus(itemized, view) };
      }
    }
    return report;
  }
  function history(pov = -1) {
    const item = at(cursor);
    return scores.history(pov === -1 ? item.score : item.decision, pov);
  }
  return { reset, advance, prefetch, cues, paths, departures, seek, repairs, collapse, stats, history };
}
