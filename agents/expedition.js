import { response, directResponse } from './scouting.js';
import { openings } from './openings.js';
import { perSecond } from '../field-guide.js';
import { mobile, flying, doctrine, specialty } from '../roster.js';
import { bearing, dist, large, step } from './field.js';
import { near, point } from './foundations.js';
import { arrival, armed, compareAt, power } from './assessment.js';
import { channel, propagation, acoustics, signature } from '../acoustics.js';

const highest = (list, score) => {
  let best,
    value = -Infinity;
  for (const item of list) {
    const n = score(item);
    if (n > value) {
      best = item;
      value = n;
    }
  }
  return best;
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const rounded = (p) => ({ x: Math.round(p.x), y: Math.round(p.y) });

function ground(map) {
  const { terrain, width: w, height: h } = map;
  const index = (p) => Math.round(p.y) * w + Math.round(p.x);
  const high = (p) => terrain[index(p)] === 2;
  function clear(p) {
    if (p.x < 2 || p.x >= w - 2 || p.y < 2 || p.y >= h - 2) return false;
    const i = index(p);
    for (const d of [0, -1, 1, -w, w, -1 - w, 1 - w, w - 1, w + 1]) if (terrain[i + d] & 1) return false;
    return true;
  }
  // Seek a shoulder that actually sees the approach. A ridge behind a
  // wall loses to a flat, open crossing.
  function post(goal, watch, board, r = 5) {
    const pts = [];
    for (let x = Math.round(goal.x) - r; x <= goal.x + r; x++)
      for (let y = Math.round(goal.y) - r; y <= goal.y + r; y++) {
        const p = { x, y };
        if (clear(p) && board.clear(p, p, 0.6)) pts.push(p);
      }
    return (
      highest(pts, (p) => (high(p) ? 3.4 : 0) + (board.clear(p, watch, 0) ? 2.7 : 0) - dist(p, goal)) ||
      goal
    );
  }
  return { post, high, index };
}

// Pick actual approaches to each asset. Newly opened mines and multiple
// simultaneous threats each get their own local estimate and response.
function protection(view, board, sites, known, force) {
  const screens = new Map(),
    defences = view.own.filter((u) => !mobile(u.kind) && armed(u));
  const alerts = [];
  const suspects = known.filter((u) => armed(u) && mobile(u.kind) && u.age <= 50);
  const sources = [
    ...sites,
    ...view.own.filter((u) => u.kind === 'truck' && ['mine', 'build'].includes(u.order)),
  ];
  for (const e of suspects) {
    const asset = near(e, sources);
    const d = dist(e, asset);
    if (d > (large(asset) ? 13.5 : 9.5)) continue;
    let alarm = alerts.find((a) => dist(e, a.p) < 8);
    if (!alarm) {
      alarm = { p: e, asset, d, hostiles: [], risk: 0 };
      alerts.push(alarm);
    }
    alarm.hostiles.push(e);
    if (d < alarm.d) Object.assign(alarm, { asset, d, p: e });
    alarm.risk += power(e) * Math.max(0.4, 1.7 - d / 10);
  }
  for (const a of alerts.sort((a, b) => b.risk - a.risk)) {
    // Interpose between the attackers and the exposed workers. An echo
    // alone never brings the entire field army back.
    const p = step(a.p, bearing(a.p, a.asset), Math.min(3, a.d * 0.48));
    a.pivot = p;
    const b = compareAt(p, defences, a.hostiles, board, 5);
    let need = Math.max(0, b.theirs * 1.28 - b.ours * 0.68);
    const nearby = force.filter((u) => !screens.has(u.id) && !u.siege && !u.deploy);
    const eta = (u) => arrival(u, p, board);
    for (const u of nearby.sort((a, b) => eta(a) - eta(b))) {
      if (need <= 0) break;
      if (eta(u) > 11 && dist(a.p, a.asset) > 8) continue;
      screens.set(u.id, p);
      need -= power(u, a.hostiles);
    }
  }
  return { screens, alerts };
}

function preferences(faction, known, threats) {
  const solid = known.filter((u) => u.confidence > 0.42 && !u.down && !u.vacant);
  const ground = solid.filter((u) => armed(u) && mobile(u.kind) && !flying(u.kind));
  const crowded = ground.some((u) => ground.filter((v) => v !== u && dist(v, u) < 3.2).length >= 1);
  const armour = ground.filter((u) => u.stats.armour >= 2).length;
  const forts = solid.some((u) => !mobile(u.kind) && u.stats.damage && u.kind !== 'hq');
  const air = solid.some((u) => flying(u.kind));
  const d = doctrine[faction];
  const standoff = ground.some((u) => u.siege || u.stats.range >= 6.2);
  const hard = (faction === 'human' && (forts || armour > 0)) || (faction !== 'human' && crowded);
  return {
    armour,
    crowded,
    forts,
    air,
    hard,
    standoff,
    priority:
      air && (faction === 'human' || solid.some((u) => armed(u) && flying(u.kind)))
        ? { human: 'flak', shell: 'urchin', array: 'kite' }[faction]
        : standoff && faction !== 'array'
          ? 'tank'
          : hard
            ? d.heavy
            : armour
              ? faction === 'array'
                ? 'lance'
                : 'tank'
              : threats.length && faction === 'shell'
                ? 'bulwark'
                : null,
  };
}

// New construction and patrols are sited from the same map and contacts
// available to a separate JSONL process. No enemy order, fog, supply or
// technology is read by a controller.
export function expedition(start, style, origin, mid, belts) {
  const { team, faction, map, hz, limit, roster } = start;
  const race = doctrine[faction],
    native = specialty[faction];
  const rivals = map.bases.map(point).filter((_, i) => i !== team);
  const atlas = ground(map);
  const readOpening = openings(start, style, origin, mid);
  const routes =
    rivals.length === 2
      ? rivals
      : [mid, step(mid, bearing(origin, mid) + 1.57, 18), step(mid, bearing(origin, mid) - 1.57, 18)];
  const survey = channel(native.post);
  let rock;
  let launch = false,
    launchedAt = -1,
    consolidated = false,
    stage,
    lastHold = -1,
    nextReview = 0;
  const baseline = { foundry: 5.05, vanguard: 4.1, parallax: 4.65 }[style] ?? 4.5;
  let patrol, crossroads, investigation, raid;
  const visit = new Map();
  const mark = (p) => atlas.index(p);
  const camp = (home, toward, board) => {
    const angle = bearing(home, toward);
    return atlas.post(
      step(home, angle, clamp(dist(home, toward) * 0.46, 8, 16)),
      step(home, angle, 20),
      board,
    );
  };
  function decide({ view, board, home, sites, known, reports, checkedAt, estimate }, force) {
    const { tick, own } = view;
    const opening = readOpening({ view, known, reports, home }, force);
    const reaction = response(view, home, force);
    directResponse(view, reaction, opening);
    const bases = own.filter((u) => u.kind === 'hq' && !u.build);
    const { alerts, screens } = protection(view, board, sites, known, force);
    const threats = alerts.flatMap((a) => a.hostiles);
    const dangers = known.filter(armed);
    const actual = dangers.filter((u) => !u.age && mobile(u.kind));
    const alert = alerts[0],
      clue = reports[0];
    if (!stage || dist(home, stage) > 22 || !board.clear(stage, stage, 0.6))
      stage = camp(home, mid, board);
    if (opening.brace) stage = opening.defensivePoint;
    else if (dist(stage, home) < 8) stage = camp(home, mid, board);

    const scoutType = (u) => u.kind === race.scout;
    const scouts = force.filter(scoutType);
    // Use a cohesive column to locate the front. A single far-ranging
    // scout must not drag an army across the entire map.
    const firstScout = opening.allIn
      ? null
      : scouts.find((u) => u.id === patrol?.scout) || near(stage, scouts);
    const reserve = force.filter((u) => !screens.has(u.id) && u !== firstScout);
    const fit = reserve.filter((u) => armed(u) && u.hp >= u.max * 0.38);
    const column =
      highest(fit, (u) => fit.filter((v) => dist(u, v) < 8).length * 4 - dist(u, mid) * 0.25) ||
      near(mid, reserve) ||
      home;
    const enemy = near(column, actual) || near(column, dangers);
    const urgent = !!alert && (alert.d < 9 || alert.risk > 2.5);
    const atRisk = enemy && dist(column, enemy) < 15;
    const contact = alert ? alert.pivot : atRisk ? enemy : launch ? column : stage;
    const eligible = own.filter((u) => !screens.has(u.id) || !!alert);
    const local = estimate(contact, { units: eligible });
    const strength = fit.reduce((a, u) => a + power(u, actual), 0);
    const assembled = fit.filter((u) => dist(u, stage) < 10).reduce((a, u) => a + power(u, actual), 0);
    const line = fit.some((u) => u.stats.armour >= 2 || u.stats.range >= 5 || u.stats.secondary);
    const exposed =
      atRisk &&
      !enemy.age &&
      (local.seen >= 2 ||
        enemy.stats.armour >= 2 ||
        (enemy.hp < enemy.max * 0.6 && dist(column, enemy) < 9));
    const seenAdvantage = !!(
      !alert &&
      exposed &&
      local.theirs > 0 &&
      local.ours >= local.theirs * 1.24 &&
      local.ready >= 2
    );
    const wasOut = launch;
    const support = own.some((u) => u.kind === 'factory' && u.queue.length > 0);
    // A greedy opener has just split its income between two exposed
    // depots. Before the first sortie, muster a larger escort if a
    // full-health HQ would take over 25 seconds of uninterrupted fire.
    // Local interceptions and a visible advantage still take priority.
    let muster = baseline;
    if (style === 'expand' && launchedAt < 0 && !urgent) {
      const hq = { kind: 'hq', stats: roster[faction].hq };
      const breachDps = fit.reduce((n, u) => n + perSecond(u, hq), 0);
      if (breachDps * 25 < hq.stats.hp) muster = 7.25;
    }
    const need =
      muster +
      Math.min(
        2.4,
        dangers.filter((e) => e.age < 5 * hz && (e.siege || e.stats.range > 6)).length * 0.55,
      );
    const columnReady =
      faction !== 'shell' ||
      style === 'vanguard' ||
      fit.some((v) => (v.kind === 'tank' || v.kind === 'spitter') && dist(v, stage) < 9) ||
      fit.length >= 5;
    const ready =
      columnReady && strength >= need && assembled >= need * 0.65 && (line || fit.length >= 5);
    const closing = tick > limit - 90 * hz;
    const recovering = launchedAt >= 0;
    // A clear opening justifies committing before the nominal muster.
    // Keep the previous decision between thresholds to avoid one-tick reversals.
    const boxed = !alert && atRisk && local.theirs > 1.5 && local.ours < local.theirs * 0.72;
    const regroup =
      launch &&
      tick >= nextReview &&
      !urgent &&
      !closing &&
      ((boxed && strength < local.theirs * 1.22) || (strength < 1.65 && support)) &&
      tick - launchedAt > 90;
    const aging = lastHold >= 0 && tick - lastHold > 32 * hz;
    const noIncome =
      !own.some((u) => u.kind === 'truck' && (u.order === 'mine' || u.cargo)) &&
      !support &&
      view.materials < 40 &&
      tick > 1000;
    // A lab is a short window: once its defenders regroup, the next
    // sighting may describe a fortified position rather than an opening.
    const opportunity =
      (!alert &&
        !boxed &&
        !opening.allIn &&
        !opening.withdraw &&
        ((reaction.raid && assembled >= 3.25 && reaction.base) ||
          (reaction.exploit && assembled >= 4 && reaction.lab))) ||
      null;
    const screen =
      !opportunity &&
      opening.brace &&
      !closing &&
      (opening.withdraw || opening.resist || (!seenAdvantage && fit.length < 7));
    // Pick the final order before changing the timers. A braced column
    // waiting in front of its own turret has not started a campaign.
    if (opening.allIn) launch = opening.wave;
    else if (screen || regroup) launch = false;
    else if (!launch)
      launch = !!(
        closing ||
        opportunity ||
        seenAdvantage ||
        (tick >= nextReview &&
          ((ready && !boxed) ||
            (aging && fit.length >= 2) ||
            (recovering && strength > 4.6 && assembled > 2.5) ||
            (noIncome && fit.length >= 2)))
      );
    if (launch !== wasOut) {
      if (launch) launchedAt = tick;
      else lastHold = tick;
      nextReview = tick + (launch ? 10 : 6) * hz;
    }
    if (
      !consolidated &&
      (fit.filter((u) => dist(u, crossroads || mid) < 8).length >= 2 ||
        (launchedAt >= 0 && tick - launchedAt > 22 * hz) ||
        tick > 140 * hz)
    )
      consolidated = true;
    const seize = launch && !opening.allIn && !consolidated && !seenAdvantage && !opportunity;
    const mode = alert
      ? 'intercept'
      : launch && seenAdvantage
        ? 'engage'
        : launch
          ? seize
            ? 'secure'
            : 'advance'
          : boxed || recovering
            ? 'regroup'
            : 'muster';
    const reason = alert
      ? 'asset'
      : launch && seenAdvantage
        ? 'advantage'
        : closing
          ? 'deadline'
          : launch
            ? seize
              ? 'junction'
              : 'commit'
            : boxed
              ? 'outmatched'
              : recovering
                ? 'replacements'
                : line
                  ? 'reinforce'
                  : 'escort';

    // Keep separate watch points, one per approach. Rotate through blind
    // approaches after observation. A query is a search, never focus fire.
    const points = routes.map((p) => step(home, bearing(home, p), Math.min(21, dist(p, home) * 0.46)));
    const outposts = bases.filter((u) => u !== home).map((h) => step(h, bearing(h, mid), 8));
    if (!outposts.length && belts.length) outposts.push(belts[0]);
    // A screened forward patrol can reach beyond the first ring. Send
    // one scout, not the escorts waiting for armour or for a second bearing.
    const probe = force.length >= 3 && !alerts.length;
    if (probe || launch) points.push(mid);
    points.push(...outposts);
    for (const p of points) if (checkedAt(p) === tick) visit.set(mark(p), tick);
    if (!patrol || tick >= patrol.until || (checkedAt(patrol.p) === tick && tick >= patrol.since + 40)) {
      const p = highest(points, (p) => {
        const unseen = tick - (visit.get(mark(p)) ?? -12 * hz);
        const load = dangers.filter((e) => dist(e, p) < 8).length;
        const risk = reports.filter((c) => dist(c.report, p) < 10).length;
        return (
          Math.min(35, unseen / hz) +
          risk * 6 -
          load * 4 -
          dist(p, firstScout || home) * 0.22 +
          (atlas.high(p) ? 2 : 0) +
          (p === mid && probe && checkedAt(p) < 0 ? 7 : 0)
        );
      });
      patrol = { scout: firstScout?.id, p: rounded(p), since: tick, until: tick + 12 * hz };
    }
    if (clue) investigation = { p: clue.report, until: tick + 5 * hz };
    else if (
      investigation &&
      (tick >= investigation.until ||
        checkedAt(investigation.p) === tick ||
        actual.some((e) => dist(e, investigation.p) < 6))
    )
      investigation = null;
    const scoutGoal = investigation?.p ?? patrol.p;
    const request = preferences(faction, known, threats);
    if (!opening.allIn) {
      if (reaction.needAir && (!reaction.antiAir.length || reaction.deployed)) {
        request.air = true;
        request.priority = { human: 'flak', shell: 'urchin', array: 'kite' }[faction];
      } else if (reaction.siege) request.standoff = true;
      else if (reaction.fort) request.forts = true;
    }
    const riskAt = (p) =>
      dangers.filter((e) => dist(p, e) < 14).reduce((v, u) => v + power(u), 0) +
      reports.filter((c) => c.physical && dist(c.report, p) < 11).length;
    const weak =
      highest(bases, (h) => {
        const coverage = own.filter(
          (u) => !mobile(u.kind) && u.stats.damage && u.kind !== 'hq' && dist(h, u) < 10,
        );
        return riskAt(h) * 4 - coverage.length * 4 + (h !== home ? 3 : 0) + (h.hp < h.max ? 3 : 0);
      }) || home;
    const axis = [...dangers, ...reports.map((c) => c.report)].filter((p) => dist(p, weak) < 20);
    const approach = near(weak, axis) || (weak === home ? mid : near(weak, rivals));
    const anchor = alert?.asset || weak;
    const fortGoal = step(anchor, bearing(anchor, alert?.p || approach), faction === 'human' ? 3.8 : 5.6);
    const risk = alerts.length || clue?.physical;
    const secure = (planWeak) => !own.some((u) => u.kind === race.fort && dist(u, planWeak) < 11);
    const fort = secure(anchor) && (risk || bases.length > 1 || force.length >= 5) ? race.fort : null;

    // Leave a sentry between an exposed second base and the least
    // recently observed approach. Do not recall a unit already at the front.
    let sentry, watch;
    if (launch && !alert && !closing && fit.length >= 5 && bases.length > 1 && secure(weak)) {
      const available = fit.filter((u) => !u.siege && dist(u, weak) < 17 && dist(u, column) > 10);
      sentry = highest(available, (u) => -dist(weak, u) - (u.stats.range > 5 ? 6 : 0));
      if (sentry) {
        const axis = highest(routes, (p) => -checkedAt(step(weak, bearing(weak, p), 11)) - dist(p, weak));
        watch = atlas.post(
          step(weak, bearing(weak, axis), 6),
          step(weak, bearing(weak, axis), 12),
          board,
          3,
        );
      }
    }

    // When the enemy commits long guns to the line, approach a mining lane
    // beyond that line. The scout has no knowledge of what is actually there.
    if (
      raid &&
      (tick >= raid.until ||
        !launch ||
        alert ||
        raid.id !== firstScout?.id ||
        (checkedAt(raid.p) === tick &&
          !view.enemies.some((e) => e.kind === 'truck' && dist(e, raid.p) < 8)))
    )
      raid = null;
    if (
      !raid &&
      launch &&
      !seize &&
      !alert &&
      firstScout &&
      fit.length >= 4 &&
      (request.standoff || request.forts) &&
      actual.length >= 2 &&
      faction !== 'array'
    ) {
      const mine = highest(
        view.deposits.filter(
          (p) =>
            p.capacity > 240 &&
            dist(p, home) > 25 &&
            checkedAt(p) < tick - 16 * hz &&
            dist(p, firstScout) < 45 &&
            dist(p, near(p, rivals)) < 24 &&
            dist(p, column) > 12 &&
            riskAt(p) < 1.6,
        ),
        (p) => -dist(p, firstScout) - 0.55 * dist(p, near(p, rivals)) - 0.28 * dist(p, column),
      );
      if (mine) raid = { p: mine, id: firstScout.id, until: tick + 16 * hz };
    }

    // A fresh loss or a new sighting is a reason to change posture. Attach
    // bounded, public annotations to real orders for reproducible analysis.
    const note = {
      opening: opening.stance,
      read: opening.read,
      mode,
      reason,
      x: Math.round(contact.x),
      y: Math.round(contact.y),
      ours: local.ours,
      theirs: local.theirs,
      ready: local.ready,
      seen: local.seen,
      assembled: Math.round(assembled * 10) / 10,
      need: Math.round(need * 10) / 10,
      guards: screens.size + Number(!!sentry),
      ...(request.priority && { counter: request.priority }),
    };
    return {
      opening,
      response: reaction,
      opportunity,
      alerts,
      threats,
      screens,
      urgent,
      request,
      known,
      reports,
      clue,
      scoutGoal,
      firstScout,
      raid,
      investigation,
      stage,
      launch,
      launched: !wasOut && launch,
      column,
      sentry,
      watch,
      seize,
      mode,
      reason,
      seenAdvantage,
      enemy,
      fort,
      fortGoal,
      riskAt,
      note,
      checkedAt,
    };
  }

  // In a three-way fight a shared rich deposit is an alternative to the
  // junction. Pick one once per push to avoid oscillating between passes.
  function crossing(home, target, board, plan) {
    if (crossroads && !plan.launched) return crossroads;
    const halfway = { x: (home.x + target.x) / 2, y: (home.y + target.y) / 2 };
    const goals = [mid];
    for (const d of start.deposits) {
      if (d.capacity > 240 && dist(d, halfway) < 10 && !goals.some((p) => dist(p, d) < 6)) goals.push(d);
    }
    // A clear central ridge commands all three entrances. Once spotters
    // report a defended junction, the longer flank becomes a better buy.
    const control = rivals.length === 2 ? (style === 'parallax' ? 11 : style === 'vanguard' ? 14 : 9) : 0;
    const choice = highest(
      goals,
      (p) => -dist(home, p) - dist(p, target) - plan.riskAt(p) * 4 + (p === mid ? control : 2),
    );
    const approach = step(choice, bearing(choice, home), 3.5);
    crossroads = atlas.post(approach, target, board, 4);
    return crossroads;
  }

  // Compare candidate foundations by usable detector budget towards actual
  // approaches. A second station buys a baseline only when separated.
  function post(home, kind, board, view, clear, plan) {
    const goals = [...routes, ...plan.reports.map((c) => c.report)].map((q) =>
      step(home, bearing(home, q), Math.min(15, dist(home, q))),
    );
    const other = view.own.filter((u) => u.kind === kind && !u.build);
    if (survey) rock ??= propagation(map.terrain, map.width);
    const budget = survey
      ? acoustics[survey][kind] * 100 * signature.heavy[survey]
      : roster[faction][kind].sight;
    const fields = survey ? goals.map((q) => rock.field(survey, q)) : null;
    const options = [];
    for (let a = -1.36; a <= 1.36; a += 0.16)
      for (const r of [5, 6, 7, 8]) {
        const p = rounded(step(home, bearing(home, mid) + a, r));
        if (clear(p, kind) && !other.some((u) => dist(p, u) < 4)) options.push(p);
      }
    return highest(options, (p) => {
      let value = atlas.high(p) ? 1.55 : 0;
      for (const [i, q] of goals.entries()) {
        const loss = survey ? fields[i][mark(p)] : board.clear(p, q, 0) ? dist(p, q) : Infinity;
        if (loss <= budget) value += 1.4 - loss / budget;
      }
      return value + dist(home, p) * 0.08 - plan.riskAt(p) * 0.5;
    });
  }
  return { decide, post, crossing };
}
