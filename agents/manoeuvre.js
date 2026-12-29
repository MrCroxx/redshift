import { rushOrder } from './openings.js';
import { industry, doctrine, specialty, mobile, branches, flying } from '../roster.js';
import { at, near } from './foundations.js';
import { bearing, dist, step, radius, range, large } from './field.js';
import { establishPair, screenGuns } from './network.js';
import { shellColumn } from './crews.js';
import { armed } from './assessment.js';

// Decide what is missing before comparing optional reinforcements. Each
// factory reserves its proposed unit in has() before the next one bids.
export function recruit(view, plan, has, lab, style) {
  const { faction, own } = view;
  const d = doctrine[faction],
    n = specialty[faction];
  const { request, urgent } = plan;
  const phase = plan.opening;
  const workshop = industry[faction];
  const factoryReady = own.some((u) => u.kind === workshop.site && !u.build);
  const tree = branches[faction];
  const unlock = (k) => {
    const s = view.roster[faction][k];
    return (
      (!s.requires ||
        (s.requires === 'lab' ? lab : own.some((u) => u.kind === s.requires && !u.build))) &&
      (!s.requiresTech || view.tech?.includes(s.requiresTech))
    );
  };
  if (phase?.allIn) return rushOrder(faction, has);
  const strength = own.filter((u) => mobile(u.kind) && !u.down && !u.vacant && u.stats?.damage);
  if (style === 'survey' && !urgent && view.tick < 420 && !has('drone')) return 'drone';
  if (style === 'survey' && !urgent && !has(d.scout) && strength.length < 2) return d.scout;
  if (
    plan.response?.needAir &&
    plan.response.deployed &&
    (!plan.response.antiAir.length || plan.response.atRisk)
  ) {
    if (has(request.priority) < 2 && unlock(request.priority)) return request.priority;
    if (has('guard') < 2) return 'guard';
  }
  if (
    !urgent &&
    strength.length >= 2 &&
    unlock(tree.siege) &&
    !has(tree.siege) &&
    (style === 'siege' || !unlock(workshop.apex) || has(workshop.apex))
  )
    return tree.siege;
  if (style === 'siege' && !urgent && has('guard') && !has(tree.light)) return tree.light;
  if (
    style === 'survey' &&
    !urgent &&
    strength.length >= 5 &&
    !has('drone') &&
    !has(tree.eye) &&
    !has(tree.airfield)
  )
    return 'drone';
  if (plan.response?.raid && !urgent && !has(tree.light)) return tree.light;
  if (faction === 'shell' && has('guard') && lab) {
    // A dedicated slow lets the armoured line catch a moving gun.
    if (!has('slug') && (request.standoff || request.armour || request.crowded)) return 'slug';
    if (unlock('aegis') && !has('aegis') && strength.length >= 2) return 'aegis';
    if (unlock('geyser') && (request.forts || request.standoff) && !has('geyser') && strength.length >= 2)
      return 'geyser';
  }
  if (faction === 'array' && !urgent && has('guard') && strength.length >= 2) {
    // Advance a linked gun with two spotters rather than feeding
    // another light chassis to an entrenched gun.
    if (!has('tank') && has('lance')) return 'tank';
    if (!has('lance') && (request.standoff || request.forts || request.armour)) return 'lance';
    if (has('lance') + has('tank') >= 2 && lab && !has('weaver') && (request.standoff || request.forts))
      return 'weaver';
    if (unlock('obelisk') && !has('obelisk') && (request.standoff || request.crowded || request.forts))
      return 'obelisk';
  }
  if (phase?.brace || (phase?.alarm && phase.early)) {
    // Do not spend the last of a siege budget on an unarmed listener.
    if (request.air && has('guard') && faction === 'human' && !has('flak')) return 'flak';
    if (!has('guard')) return 'guard';
    const anchor = faction === 'array' && has('tank') ? 'lance' : 'tank';
    if (!has(anchor)) return anchor;
    if (request.priority && !has(request.priority) && unlock(request.priority)) return request.priority;
    if (!has(n.fighter)) return n.fighter;
    if (has('guard') < 2) return 'guard';
    if (has(anchor) < 2) return faction === 'array' ? 'tank' : anchor;
  }
  // A home alarm or verified counter can interrupt any opening.
  if (urgent && !has('guard') && !has('tank')) return 'guard';
  if (
    request.priority &&
    !has(request.priority) &&
    unlock(request.priority) &&
    (request.air || urgent || plan.enemy || plan.alerts?.length)
  )
    return request.priority;
  if (factoryReady && unlock(workshop.apex) && !has(workshop.apex) && has('guard') && !urgent)
    return workshop.apex;
  if (factoryReady && !has(workshop.line) && (has('tank') || request.air || request.hard))
    return workshop.line;
  const opener = {
    human:
      style === 'vanguard'
        ? ['guard', 'outrider', 'flak', 'tank']
        : ['guard', 'tank', 'outrider', 'flak'],
    shell:
      style === 'vanguard'
        ? ['skitter', 'bulwark', 'guard', 'tank']
        : ['skitter', 'bulwark', 'tank', 'guard'],
    array: ['guard', 'tank', 'needle', 'lance'],
  }[faction];
  const ready = strength;
  if (!urgent && strength.length >= 4 && unlock(tree.assault) && !has(tree.assault)) return tree.assault;
  if (!urgent && strength.length >= 5 && unlock(tree.escort) && !has(tree.escort)) return tree.escort;
  if (!urgent && ready.length < 4) {
    const next = opener.find((k) => !has(k));
    if (next) return next;
  }
  if (!has('guard') || (urgent && has('guard') < 2 && !has('tank'))) return 'guard';
  if (!has(d.scout) && !urgent) return d.scout;
  if (
    faction === 'array' &&
    !urgent &&
    has('lance') &&
    has('tank') &&
    has('needle') + has('iris') + has('weaver') < 2
  )
    return 'needle';
  if (faction === 'shell' && !urgent) {
    // Resin slows targets for the shield and closes the gap for the
    // raiders. A refitted worker is useful but cannot fill this role.
    if (!has('tank')) return 'tank';
    if (has('skitter') < 2 && has('bulwark')) return 'skitter';
  }
  const first = style === 'foundry' ? 'tank' : n.fighter;
  if (!has(first)) return first;
  if (!has(n.observer) && !urgent) return n.observer;
  if (!has('tank')) return 'tank';
  if (!has(n.fighter)) return n.fighter;
  if (lab && !has(d.heavy)) return d.heavy;
  if (!has('drone') && !urgent) return 'drone';
  const counts = ready;
  const mix = [
    ['guard', 2.5 + (counts.length > 7 ? 1 : 0) + (urgent ? 1 : 0)],
    ['tank', 2.4 + (request.armour || request.standoff ? 1 : 0) + (style === 'foundry' ? 0.5 : 0)],
    [n.fighter, 2.35 + (request.air && faction === 'human' ? 2 : 0)],
    [d.scout, 1 + (style === 'vanguard' ? 0.65 : 0)],
  ];
  mix.push([tree.light, plan.response?.raid ? 2.7 : 1.3]);
  if (unlock(tree.assault)) mix.push([tree.assault, request.crowded ? 2.9 : 1.9]);
  if (unlock(tree.escort) && !has(tree.escort)) mix.push([tree.escort, 1.9]);
  if (unlock(tree.siege)) mix.push([tree.siege, request.forts ? 3.25 : 2.1]);
  if (factoryReady) {
    mix.push([workshop.line, request.air || request.crowded ? 2.4 : 1.5]);
    if (unlock(workshop.apex)) mix.push([workshop.apex, request.forts || request.standoff ? 3.2 : 2.25]);
  }
  if (lab) mix.push([d.heavy, request.hard ? 3.7 : 1.65]);
  let answer,
    best = -Infinity;
  for (const [kind, weight] of mix) {
    const score = weight / (1 + has(kind)) + (request.priority === kind ? 0.18 : 0);
    if (score > best) {
      answer = kind;
      best = score;
    }
  }
  return answer;
}

const bound = (p, map) => ({
  x: Math.max(0.65, Math.min(map.width - 1.65, p.x)),
  y: Math.max(0.65, Math.min(map.height - 1.65, p.y)),
});
const due = (u, op, p, threshold = 1.2) => u.order !== op || dist(p, at(u)) > threshold;
const approaching = (u, point, desired = 0.95) => dist(u, point) > desired;
const pad = (p, u, board, map) => {
  p = bound(p, map);
  if (u.stats?.layer === 'air' || u.kind === 'drone' || board.clear(p, p, radius(u))) return p;
  for (const r of [1.5, 3, 5])
    for (let i = 0; i < 8; i++) {
      const q = step(p, (i * Math.PI) / 4, r);
      if (board.clear(q, q, radius(u))) return q;
    }
  return p;
};

export function reconnaissanceOrders(view, plan, board, force, home, target, patrol, send) {
  const { own, enemies, map, faction } = view;
  const sensor = specialty[faction].observer;
  const threat = (p) => enemies.some((e) => armed(e) && board.inRange(e, p, e, 1.2));
  const enemy = plan.enemy;
  const focal = plan.launch ? plan.column : plan.stage;
  const reports = plan.reports.slice();
  const used = new Set();
  for (const u of own.filter(
    (u) =>
      !plan.reserved?.has(u.id) &&
      (u.kind === sensor ||
        u.kind === 'drone' ||
        u.kind === branches[faction].eye ||
        u.kind === 'prism' ||
        u.kind === 'outrider' ||
        u.kind === 'tripod'),
  )) {
    const tower = u.kind === 'prism' || u.kind === 'tripod',
      air = flying(u.kind),
      truck = u.kind === 'outrider';
    if (u.deploy || u.build || u.yielding) continue;
    const active = u.stats.sensors.scan && (u.kind !== 'fan' || u.station);
    let scanned = false;
    if (active && !u.recovery) {
      const idx = reports.findIndex(
        ({ report: c }) =>
          dist(c, u) <= u.stats.sensors.scan + c.radius && c.channel !== 'scan' && c.band !== 'air',
      );
      if (idx >= 0) {
        const [{ report }] = reports.splice(idx, 1);
        send(u, 'scan', { intent: 'verify', evidence: report });
        scanned = true;
      } else if (tower && view.tick % 40 === 0) {
        send(u, 'scan', { intent: 'search' });
      } else if (
        (truck || air) &&
        !enemies.length &&
        ((plan.launch && dist(u, target) < 16) ||
          (truck && dist(u, home) > 22 && dist(u, plan.scoutGoal) < 9))
      ) {
        send(u, 'scan', { intent: 'sweep' });
        scanned = true;
      }
    }
    if (tower || truck) continue;
    if (u.station) {
      if (dist(u, focal) > 12 || threat(u)) send(u, 'deploy', { intent: 'fold' });
      continue;
    }
    // Trace only the freshest unresolved returns. Ground observers stop
    // behind an escort because motion itself reduces pickup sensitivity.
    const lead = plan.column;
    const clue = reports.find((c) => !used.has(c) && dist(c.report, u) < 24);
    const shooter =
      faction === 'array' &&
      air &&
      near(
        lead,
        force.filter((v) => ['tank', 'lance', 'driver', 'eclipse', 'obelisk'].includes(v.kind)),
      );
    let goal,
      intent = 'listen',
      evidence;
    if (threat(u)) {
      goal = step(u, bearing(u, home), 7);
      intent = 'evade';
    } else if (air && clue) {
      used.add(clue);
      evidence = clue.report;
      goal = step(evidence, bearing(evidence, u), 4);
      intent = 'verify';
    } else if (air && shooter && enemy && dist(shooter, enemy) < 15) {
      goal = step(shooter, bearing(shooter, home), 1.75);
      intent = 'relay';
    } else if (air) {
      const next = plan.launch && (!enemy || dist(enemy, lead) > 12) ? patrol || target : plan.scoutGoal;
      goal = step(next, bearing(next, home), 3.4);
      intent = 'patrol';
      if (
        u.kind === 'drone' &&
        !scanned &&
        !u.recovery &&
        plan.launch &&
        !reports.length &&
        dist(u, goal) < 3.5 &&
        view.tick % 40 === 0
      )
        send(u, 'mimic', { intent: 'decoy' });
    } else {
      // Prefer a high shoulder parallel to the line. Staying a few tiles
      // behind the lead still lets the listener hear an approaching column.
      const centre = plan.launch ? lead : plan.stage;
      const toward = plan.clue?.report || target;
      goal = step(centre, bearing(centre, toward) + (view.team % 2 ? -2.3 : 2.3), 3.25);
      let value = Infinity;
      const ideal = goal;
      for (let a = 0; a < 8; a++) {
        const q = step(ideal, (a * Math.PI) / 4, 2.25);
        if (!board.clear(q, q, radius(u)) || threat(q)) continue;
        const v = dist(q, toward) - (board.high(q) ? 3 : 0) - (board.clear(q, toward, 0) ? 1.2 : 0);
        if (v < value) {
          value = v;
          goal = q;
        }
      }
      if (dist(u, goal) < 2.8 && u.kind === 'fan' && !threat(u)) {
        send(u, 'deploy', { intent: 'anchor' });
        continue;
      }
    }
    goal = pad(goal, u, board, map);
    if (approaching(u, goal, air ? 1.6 : 2.4) && due(u, 'move', goal, air ? 2.8 : 3.5))
      send(u, 'move', { ...goal, intent, ...(evidence && { evidence }) });
    else if (!air && dist(u, goal) < 2.25 && u.order === 'move') send(u, 'stop', { intent: 'listen' });
  }
}

// The micro layer has first refusal on flight paths, shots and rescues.
// These assignments concern only units still free after that pass.
export function manoeuvre(view, plan, board, free, force, states, home, target, send) {
  const { map, enemies, faction } = view;
  const screen = plan.screens;
  for (const u of force)
    if (
      u.kind === 'skitter' &&
      u.silent &&
      (plan.launch ||
        enemies.length ||
        plan.clue ||
        u.order !== 'move' ||
        dist(u, plan.scoutGoal) < 4 ||
        dist(at(u), plan.scoutGoal) > 3 ||
        screen.has(u.id))
    )
      send(u, 'normal', { intent: 'surface' });
  const threat = enemies.filter(armed);
  const staging = !plan.launch;
  const wave = faction === 'shell' ? shellColumn(plan, force, target, threat) : null;
  const observers = new Set();
  if (faction === 'array')
    for (const u of force) {
      if (!['lance', 'tank', 'driver', 'obelisk', 'eclipse'].includes(u.kind)) continue;
      for (const e of enemies)
        if (board.inRange(u, e)) for (const v of board.bearingPair(u, e) || []) observers.add(v.id);
    }
  const flanks = faction === 'array' ? establishPair(view, board, plan, free, force, observers) : null;
  if (flanks) screenGuns(view, board, plan, free, force, target, observers, flanks);
  const guns = force.filter((u) => range(u) >= 5.2);
  const lead = near(
    target,
    force.filter((u) => u !== plan.firstScout && !screen.has(u.id) && dist(u, plan.column) < 12),
  );
  const cover = near(target, guns);
  const opportunity = plan.seenAdvantage && plan.enemy;
  // Only units close enough to exploit a local opening should divert. A
  // straggler will not chase a retreating target from the opposite base.
  for (const u of free) {
    const m = states.get(u.id);
    if (
      m.coverUntil > view.tick ||
      u.silent ||
      (u.order === 'move' && m.moving === 'bypass' && m.moved > 0.8 && m.yieldUntil >= view.tick + 20)
    )
      continue;
    const patrol = u === plan.firstScout;
    let p,
      intent,
      evidence,
      op = 'push';
    const assigned = screen.get(u.id);
    const engage = opportunity && dist(u, opportunity) < 15;
    const advance = engage ? opportunity : target;
    const angle = bearing(advance, home);
    const slot = Math.floor(u.id / map.bases.length);
    const offset = ((slot % 5) - 2) * 0.34;
    if (flying(u.kind) && u.stats?.antiAir && plan.response?.flight && !assigned) {
      const incursion = near(
        u,
        enemies.filter((e) => flying(e.kind) && armed(e)),
      );
      const escort = near(
        u,
        force.filter((v) => flying(v.kind) && !v.stats.air),
      );
      const front = plan.response.flight;
      // A report can send an interceptor to a sector. Only a visible
      // target is eligible for the focus order in the micro layer.
      p =
        incursion ||
        escort ||
        (dist(home, front) < 25
          ? front
          : plan.launch
            ? plan.column
            : step(home, bearing(home, front), 9));
      intent = 'air-patrol';
    } else if (flying(u.kind) && !u.stats?.air && !assigned && plan.launch) {
      const flank = plan.response?.base || target;
      const guns = plan.known.filter((e) => armed(e) && e.stats.antiAir);
      const a = bearing(flank, home),
        route = step(flank, a + (slot % 2 ? 1 : -1) * 1.28, 11);
      const risk = (p) => guns.filter((v) => dist(v, p) < v.stats.antiAir.range + 2).length;
      const sidestep = dist(u, flank) > 15 && (risk(step(flank, a, 6)) || !risk(route));
      p = sidestep ? route : flank;
      intent = 'air-raid';
    } else if (plan.opening?.brace && assigned && dist(home, assigned) > 16) {
      p = step(plan.stage, bearing(home, assigned) + offset * 1.2, range(u) > 5 ? 1.7 : 2.7);
      intent = 'picket';
    } else if (assigned && plan.opening?.brace && dist(home, assigned) > 7) {
      const intruder = near(u, threat);
      if (intruder && dist(home, intruder) < 14) {
        p = step(intruder, bearing(intruder, home) + offset * 0.65, Math.max(1, range(u) - 1.6));
      } else {
        p = step(plan.stage, bearing(home, assigned) + offset * 1.2, range(u) > 5 ? 1.7 : 2.8);
      }
      intent = 'intercept';
    } else if (assigned) {
      p = step(assigned, bearing(assigned, home) + offset, Math.min(2, range(u) * 0.28));
      intent = 'intercept';
    } else if (plan.sentry === u) {
      p = plan.watch;
      intent = 'picket';
    } else if (observers.has(u.id)) {
      if (u.order !== 'idle') send(u, 'stop', { intent: 'spot' });
      continue;
    } else if (flanks?.has(u.id)) {
      p = flanks.get(u.id);
      op = u.kind === 'guard' ? 'move' : 'push';
      intent = 'baseline';
    } else if (wave?.has(u.id)) {
      p = wave.get(u.id);
      intent = p.kind ? 'engage' : 'screen';
    } else if (patrol && (plan.clue || staging || force.length >= 4)) {
      const suspect = plan.clue?.report;
      const danger = near(u, threat);
      if (danger && dist(danger, u) < range(danger) + 2.3 && (!lead || dist(lead, u) > 6)) {
        p = step(u, bearing(u, home), 5);
        op = 'move';
        intent = 'evade';
      } else if (suspect) {
        p = step(suspect, bearing(suspect, u), Math.min(4, dist(suspect, u) * 0.45));
        intent = 'verify';
        evidence = suspect;
      } else if (plan.investigation || staging) {
        p = plan.scoutGoal;
        intent = 'patrol';
      } else if (plan.raid) {
        const prize = near(
          u,
          enemies.filter((e) => e.kind === 'truck' && dist(e, plan.raid.p) < 8),
        );
        p = prize || step(plan.raid.p, bearing(plan.raid.p, home), 2);
        intent = 'raid';
      } else if (faction === 'array' && cover) {
        p = step(cover, bearing(cover, advance) + (view.team % 2 ? -0.74 : 0.74), 4.8);
        intent = 'baseline';
      } else {
        const worker = near(
          u,
          enemies.filter((e) => ['truck', 'listener', 'augur', 'fan'].includes(e.kind)),
        );
        if (worker && dist(u, worker) < 14 && !threat.some((e) => dist(e, worker) < 6)) {
          p = worker;
          intent = 'raid';
        } else {
          p = step(lead || home, bearing(lead || home, advance) + (view.team % 2 ? -0.66 : 0.66), 6.4);
          intent = 'screen';
        }
      }
    } else if (
      !plan.alerts.length &&
      plan.launch &&
      !plan.seize &&
      !plan.seenAdvantage &&
      plan.request.standoff &&
      dist(u, plan.column) > 16 &&
      dist(home, u) < dist(home, plan.column) &&
      u.hp > 0.4 * u.max
    ) {
      // Fresh arrivals catch the main group instead of walking alone
      // into a long-range ambush on a different route.
      p = step(plan.column, bearing(plan.column, home) + offset, 2.6);
      intent = 'reinforce';
    } else if (staging) {
      if (plan.opening?.brace) {
        p = step(plan.stage, bearing(home, target) + offset * 2.4, range(u) > 5 ? 0.9 : 2.25);
        intent = 'picket';
      } else if (plan.reason === 'outmatched' && threat.some((e) => dist(u, e) < range(e) + 3.4)) {
        p = step(u, bearing(u, home), 6);
        op = 'move';
        intent = 'regroup';
      } else {
        // Long guns sit behind the screen, with enough frontage for the
        // next column to pass. Keep two observation angles for the Array.
        p = step(
          plan.stage,
          bearing(plan.stage, home) + (range(u) > 5 ? offset : Math.PI + offset * 1.8),
          range(u) > 5 ? 2.35 : 2.85,
        );
        intent = plan.mode === 'regroup' ? 'regroup' : 'assemble';
      }
    } else {
      const distance = plan.seize
        ? range(u) > 5
          ? 3.25
          : 1.1
        : large(advance)
          ? Math.max(1.5, range(u) - 0.95)
          : 0.5;
      p = step(advance, angle + offset, distance);
      intent = plan.seize
        ? 'ridge'
        : engage
          ? 'engage'
          : plan.opportunity?.type === 'research'
            ? 'punish-lab'
            : plan.opportunity
              ? 'cut-expansion'
              : 'advance';
      if (
        !plan.seize &&
        faction === 'array' &&
        u.kind === 'guard' &&
        cover &&
        dist(u, cover) < 9 &&
        threat.some((e) => dist(cover, e) < 12)
      ) {
        p = step(cover, bearing(cover, advance) + (slot % 2 ? -0.79 : 0.79), 4.25);
        intent = 'baseline';
      }
    }
    if (
      u.kind === 'skitter' &&
      intent === 'patrol' &&
      dist(home, u) > 17 &&
      dist(u, p) > 4 &&
      !enemies.length &&
      !plan.clue
    ) {
      send(u, 'silent', { intent: 'infiltrate' });
      op = 'move';
    }
    p = pad(p, u, board, map);
    if (m.stuck >= 3 && intent === 'advance') p = bound(advance, map);
    if (!approaching(u, p, staging ? 1.1 : 0.66)) {
      if (u.order !== 'idle' && dist(at(u), p) > 1.5) send(u, 'stop', { intent });
      continue;
    }
    if (due(u, op, p, 1.55)) send(u, op, { x: p.x, y: p.y, intent, ...(evidence && { evidence }) });
  }
}
