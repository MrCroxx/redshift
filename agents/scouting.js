import { branches, doctrine, flying } from '../roster.js';
import { dist, bearing, step, radius } from './field.js';
import { near, point, at, expansionSites } from './foundations.js';
import { armed } from './assessment.js';

// The grade belongs to the evidence, not to a hidden ground truth label.
// One anonymous signature can buy a closer look, never an emergency building.
export function response(view, home, force) {
  const records = view.outlook || [];
  const strong = (type) => records.find((r) => r.type === type && r.level !== 'clue');
  const flight = strong('flight');
  const rush = strong('pressure');
  const siege = strong('artillery');
  const base = strong('expansion');
  const fort = strong('defence');
  const lab = strong('research');
  const verify = records.find((r) => r.level === 'clue' && r.side === null && r.at >= view.tick - 40);
  const recent = (r) => r && view.tick - r.at <= 120;
  const pressure =
    rush &&
    recent(rush) &&
    (dist(home, rush) < 26 || (view.tick <= 1150 && (!flight || dist(rush, flight) > 18)));
  const weakLine = force.length < 6;
  // A visible airfield announces production capacity, not an air raid.
  const deployed = !!flight && flying(flight.kind);
  const atRisk =
    deployed && view.own.some((u) => ['hq', 'factory', 'truck'].includes(u.kind) && dist(u, flight) < 24);
  const needAir = !!flight;
  const antiAir = view.own.filter((v) => !v.build && !v.down && !v.vacant && v.stats?.antiAir);
  const surprise = !!pressure && weakLine;
  const covered = antiAir.length > 0;
  const ready = force.length >= 3 && !surprise && !atRisk;
  // Attacking a second depot is a timed opportunity. An old static sighting
  // is still a search point, not proof that the mine remains undefended.
  const raid = ready && base && view.tick - base.at < 250;
  const exploit = ready && lab && view.tick - lab.at < 150 && !fort && !siege;
  const cases = [
    [atRisk && flight, 'intercept'],
    [surprise && rush, 'brace'],
    [!covered && flight, 'cover'],
    [raid && base, 'harass'],
    [deployed && flight, 'intercept'],
    [siege, 'outflank'],
    [exploit && lab, 'pressure'],
    [fort, 'breach'],
    [flight, 'cover'],
    [verify, 'verify'],
  ];
  const [witness, action] = cases.find(([entry]) => entry) || [];
  return {
    flight,
    siege,
    fort,
    base,
    lab,
    verify,
    surprise,
    needAir,
    antiAir,
    atRisk,
    deployed,
    raid,
    exploit,
    witness,
    action,
  };
}

export function directResponse(view, plan, opening) {
  if (!plan || opening.allIn) return;
  // Exploit the opponent's up-front deck cost with a protected
  // expansion. The opportunity closes the moment ground troops approach.
  if (
    plan.flight &&
    !plan.deployed &&
    plan.antiAir.length &&
    opening.early &&
    !opening.alarm &&
    !opening.withdraw &&
    !plan.surprise
  ) {
    opening.mining = true;
    opening.stance = 'expand';
  }
  const pressure = plan.surprise && opening.early;
  if (pressure) {
    opening.brace = true;
    opening.alarm = true;
    opening.shore = !view.own.some((u) => u.kind === 'turret');
    opening.stance = 'screen';
    opening.read = 'column';
    opening.mining = false;
  }
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const inside = (p, map) => ({ x: clamp(p.x, 1, map.width - 2), y: clamp(p.y, 1, map.height - 2) });

// Revisit mineral approaches and production flanks instead of orbiting the
// centre. All candidate sites are derived from public starts and deposits.
// Reach is measured from the eye, never from its destination.
export function surveyRoutes(start, style) {
  const { map, team, hz, faction } = start,
    tree = branches[faction];
  const sites = map.bases.map(point),
    home = sites[team];
  const enemies = sites.map((p, i) => ({ ...p, side: i })).filter((p) => p.side !== team);
  const goals = [];
  for (const e of enemies) {
    const towards = bearing(e, home);
    // Sample two flanks of the public start. The corner nearest the
    // back edge requires crossing the frontage, so visit the long side first.
    for (const sign of [1, -1]) {
      const angle = towards + sign * 1.62;
      const edge = inside(step(e, angle, 22), map);
      const points = [0, 0.55, 1.03, 1.6]
        .map((s, i) => inside(step(e, angle + sign * s, i === 0 ? 10 : 8.8), map))
        .filter((p) => dist(e, p) > 7.7);
      if (points.length)
        goals.push({ ...points[0], side: e.side, intent: 'check-yard', watch: e, edge, points });
    }
    const belts = expansionSites(map, e.side, start.deposits);
    for (const p of belts.filter((p) => dist(p, e) < 29).slice(0, 3)) {
      goals.push({ ...p, side: e.side, intent: 'check-ore', watch: p });
    }
  }
  const visited = new Map();
  let job,
    previous = -1;
  function retire(tick, failed) {
    if (job) visited.set(job.goal, tick + (failed ? 8 * hz : 0));
    job = null;
  }
  function select(view, plan, u) {
    const now = view.tick;
    const spot = plan.response?.verify;
    if (job && job.goal.points && job.id === u.id && dist(u, job.goal.watch) < 23) return job;
    if (
      spot &&
      dist(u, spot) < 26 &&
      (!job || dist(job.goal, spot) > 8) &&
      plan.checkedAt(spot) < spot.at
    ) {
      job = {
        id: u.id,
        goal: { ...spot, watch: spot, intent: 'verify-site' },
        since: now,
        until: now + 13 * hz,
      };
    }
    if (job) return job;
    let best,
      score = -Infinity;
    for (const g of goals) {
      if (view.active?.[g.side] === false) continue;
      const at = visited.get(g) ?? -9999;
      const known = plan.checkedAt(g);
      const ore = g.intent === 'check-ore';
      const recency = Math.min(65, (now - Math.max(at, known < 0 ? -9999 : known)) / hz);
      const opening = now < 90 * hz;
      const prior = ore ? (opening ? 5 : 11) : opening ? 24 : 4;
      const blocked = plan.known.some(
        (e) =>
          armed(e) &&
          (!flying(u.kind) || e.stats.air) &&
          dist(g, e) < (flying(u.kind) ? (e.stats.antiAir?.range ?? e.stats.range) : e.stats.range) + 2,
      );
      const weight =
        prior +
        recency -
        (blocked ? 16 : 0) -
        0.31 * dist(g, u) -
        (g.side === previous && enemies.length > 1 ? 21 : 0) +
        (g.side === (team + 1) % sites.length ? 1 : 0);
      if (weight > score) {
        score = weight;
        best = g;
      }
    }
    if (!best) return;
    const duration = ((dist(u, best) / u.stats.speed) * 1.5 + 10) * hz;
    const path = [];
    if (best.points) {
      if (dist(u, best.watch) > 31) {
        const middle = { x: (u.x + best.edge.x) * 0.5, y: (u.y + best.edge.y) * 0.5 };
        const tangent = bearing(home, best.watch);
        const sign = Math.sin(bearing(best.watch, best.edge) - tangent) > 0 ? 1 : -1;
        path.push(inside(step(middle, tangent + (sign * Math.PI) / 2, 9), map), best.edge);
      }
      path.push(...best.points);
    } else path.push(best);
    job = { id: u.id, goal: best, path, since: now, until: now + duration + 8 * hz };
    return job;
  }
  return function dispatch(view, plan, board, force, used, send) {
    const { tick, own } = view;
    const eligible = (u) =>
      !u.deploy &&
      !u.build &&
      !u.refit &&
      !u.vacant &&
      !u.down &&
      !u.yielding &&
      !used.has(u.id) &&
      !u.service &&
      u.order !== 'leave' &&
      !plan.screens.has(u.id) &&
      !u.station;
    const surveyor = own.find((u) => u.kind === tree.eye && eligible(u));
    const drone = own.find((u) => u.kind === 'drone' && eligible(u));
    const ground = own.find(
      (u) => u.kind === doctrine[faction].scout && eligible(u) && u.hp >= u.max * 0.46,
    );
    const committed = plan.opening.allIn;
    const forward = style === 'survey' || style === 'parallax' || style === 'airwing';
    const safe = !plan.urgent && (!plan.opening.brace || force.length >= 3 || forward);
    const coveringBase = plan.response.atRisk || plan.response.surprise || plan.alerts.length > 0;
    const escort =
      safe &&
      !coveringBase &&
      (force.length >= 3 || (forward && !plan.opening.alarm)) &&
      (!plan.launch || tick < 100 * hz || forward || force.length >= 6);
    const candidates = [surveyor, (!plan.launch || forward || !ground) && drone, escort && ground].filter(
      Boolean,
    );
    const u =
      candidates.find((v) => v.id === job?.id && v.hp > v.max * 0.46) ??
      candidates.find((v) => v.hp >= v.max * 0.46) ??
      candidates[0];
    const local = plan.reports.some(
      ({ report: c }) => u && dist(c, u) <= (u.stats?.sensors.scan || 0) + c.radius && dist(c, home) < 22,
    );
    if (!u || committed || (local && (!forward || plan.urgent))) {
      if (job) retire(tick, true);
      return;
    }
    // A vulnerable opening scout has already earned its keep once
    // it sees the deck. Use the expected flight path as an early warning
    // line until the first interception; then resume the mineral sweep.
    const volley = plan.response.flight ?? plan.response.siege;
    if (
      forward &&
      u.kind === 'drone' &&
      volley &&
      !plan.response.deployed &&
      tick < 95 * hz &&
      !plan.response.surprise &&
      u.hp >= u.max * 0.46 &&
      job?.goal.intent !== 'watch-sky'
    ) {
      if (job) retire(tick, false);
      const point = inside(
        step(home, bearing(home, volley), Math.min(19, 0.39 * dist(home, volley))),
        map,
      );
      job = {
        id: u.id,
        goal: { ...point, watch: point, intent: 'watch-sky' },
        since: tick,
        until: Math.min(tick + 29 * hz, 95 * hz),
      };
    }
    if (job && (job.id !== u.id || tick >= job.until || view.active?.[job.goal.side] === false))
      retire(tick, true);
    if (job?.path?.length) {
      const p = job.path[0];
      if (
        dist(u, p) < 2.8 ||
        (!flying(u.kind) && u.still >= 20 && tick > job.since + 3 * hz) ||
        (tick > job.since + hz * 2 &&
          plan.checkedAt(p) === tick &&
          job.path.length > job.goal.points?.length)
      )
        job.path.shift();
    }
    if (
      job &&
      job.goal.intent !== 'watch-sky' &&
      (job.path
        ? !job.path.length
        : dist(u, job.goal) < 3 || (tick > job.since + hz * 2 && plan.checkedAt(job.goal) === tick))
    ) {
      previous = job.goal.side;
      retire(tick, false);
    }
    const mission = select(view, plan, u);
    if (!mission) return;
    const { goal } = mission;
    const aircraft = flying(u.kind);
    const target = goal.watch;
    const threats = view.enemies.filter((e) => armed(e) && (!aircraft || e.stats.air));
    const exposure = (v) => (aircraft ? v.stats.antiAir?.range : v.stats.range) ?? v.stats.range;
    const danger = near(
      u,
      threats.filter((e) => dist(e, u) < exposure(e) + 1.55),
    );
    let aim = mission.path?.[0] || goal,
      intent = goal.intent;
    if (u.silent) send(u, 'normal', { intent: 'surface' });
    // A deep probe should never stand still to duel a tower. A damaged
    // scout returns along a different angle before trying another flank.
    if (u.hp < u.max * 0.46 || danger) {
      const hurt = u.hp < u.max * 0.46;
      const away = danger ? bearing(danger, u) : bearing(u, home);
      const offsets = [0, 0.62, -0.62, 1.18, -1.18, 1.62, -1.62, 2, -2];
      const next = aim;
      if (!danger && hurt) aim = step(home, bearing(home, plan.stage), 4);
      else
        aim = offsets
          .map((d) => inside(step(u, away + d, 6.5), map))
          .sort((a, b) => {
            const score = (p) =>
              dist(p, hurt ? home : next) +
              threats.reduce((s, e) => s + Math.max(0, exposure(e) + 2.3 - dist(p, e)) * 6, 0) +
              (!aircraft && !board.clear(p, p, radius(u)) ? 18 : 0);
            return score(a) - score(b);
          })[0];
      intent = 'withdraw-eye';
      if (hurt || mission.diverted > 3) retire(tick, true);
      else mission.diverted = (mission.diverted || 0) + 1;
    }
    if (!aircraft && !board.clear(aim, aim, radius(u))) {
      let best,
        score = Infinity;
      for (let r = 1; r <= 6; r++)
        for (let n = 0; n < 12; n++) {
          const q = inside(step(aim, (n * Math.PI) / 6, r), map);
          if (!board.clear(q, q, radius(u))) continue;
          const v =
            r + dist(q, u) * 0.1 - (board.high(q) ? 2 : 0) - (board.clear(q, target, 0) ? 1.7 : 0);
          if (v < score) {
            score = v;
            best = q;
          }
        }
      aim = best ?? aim;
    }
    const scan = u.stats.sensors.scan;
    if (scan && !u.recovery && (danger || dist(u, target) <= scan + 2 || dist(u, goal) <= scan + 1))
      send(u, 'scan', { intent: 'search' });
    if (dist(u, aim) > 1.15 && (u.order !== 'move' || dist(at(u), aim) > 1.2 || u.still > 22)) {
      send(u, 'move', { x: aim.x, y: aim.y, intent });
    } else if (dist(u, aim) <= 1.15 && u.order !== 'idle' && dist(at(u), aim) > 1.3)
      send(u, 'stop', { intent });
    const reserved = new Set([u.id]);
    // A second receiver makes triangulation meaningful. It takes a
    // different angle and never stands in the first unit's footprint.
    if (
      faction === 'array' &&
      u.kind === 'iris' &&
      ground &&
      safe &&
      !coveringBase &&
      force.length >= 4 &&
      !plan.launch &&
      !danger &&
      u.hp >= u.max * 0.46 &&
      dist(u, target) < 30
    ) {
      // A relay alone cannot scan structures. Do not detach a spotter from
      // a fighting gun, or march it into a known ground-only weapon.
      const far = inside(
        step(
          target,
          bearing(target, home) +
            (Math.sin(bearing(target, u) - bearing(target, home)) > 0 ? 0.61 : -0.61),
          12.5,
        ),
        map,
      );
      if (
        board.clear(far, target, 0) &&
        board.clear(far, far, radius(ground)) &&
        !plan.known.some(
          (e) => armed(e) && (board.inRange(e, far, e, 1.25) || board.inRange(e, ground, e, 2.35)),
        )
      ) {
        if (ground.order !== 'move' || dist(at(ground), far) > 2)
          send(ground, 'move', { ...far, intent: 'second-bearing' });
        reserved.add(ground.id);
      }
    }
    return { reserved, scout: u, aim, goal, intent };
  };
}
