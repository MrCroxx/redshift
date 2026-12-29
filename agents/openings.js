import { mobile, fighter, industry, flying } from '../roster.js';
import { armed, power } from './assessment.js';
import { dist, bearing, step } from './field.js';

// Keep a short warning after losing sight of a column. A lone scout can
// change the patrol, but is not enough to recall an army and freeze research.
export function openings(start, style, origin, middle) {
  const { hz, faction, map } = start;
  const rush = style === 'rush',
    greedy = style === 'expand',
    guard = style === 'hold';
  const route = Math.min(
    ...map.bases.filter((_, i) => i !== start.team).map(([x, y]) => dist(origin, { x, y })),
  );
  const march = route / start.roster[faction].guard.speed;
  let warning = -1,
    committed = -1,
    attackEnded = false,
    repelled = false,
    shed = 0,
    previous = [];
  return function observe({ view, known, reports, home }, force) {
    const { tick, own } = view;
    const seconds = tick / hz;
    const depots = own.filter((u) => u.kind === 'hq' && !u.build);
    const factory = own.find((u) => u.kind === 'factory' && !u.build);
    const nearby = known.filter(
      (u) =>
        u.age <= hz * 4 &&
        mobile(u.kind) &&
        armed(u) &&
        !flying(u.kind) &&
        dist(home, u) < Math.min(28, route * 0.38),
    );
    const push = nearby.length >= 2 && nearby.reduce((n, u) => n + power(u), 0) > 1.5;
    const noise = reports.filter((c) => c.physical && dist(c.report, home) < 21);
    if (push) warning = tick + hz * 12;
    const incoming = nearby.reduce((n, u) => n + power(u), 0);
    const garrison = own
      .filter((u) => dist(home, u) < 14 && armed(u) && u.kind !== 'hq')
      .reduce((n, u) => n + power(u), 0);
    const danger = tick <= warning;
    const alarm = danger && garrison < incoming * 1.15 + 2;
    const seen = known.some(
      (u) => u.age < 6 * hz && (u.kind === 'lab' || (u.kind === 'hq' && dist(u, home) < route - 8)),
    );
    const turret = own.find((u) => u.kind === 'turret' && !u.build && dist(u, home) < 10);
    const ids = own.filter((u) => !u.down && !u.vacant && fighter(u.kind)).map((u) => u.id);
    if (rush && !attackEnded) {
      if (committed < 0 && force.length >= 3) committed = tick;
      if (committed >= 0) {
        // A truck clearing the runway or a vehicle in service can be
        // absent from the column for several observations without dying.
        shed += previous.filter((id) => !own.some((u) => u.id === id && !u.down && !u.vacant)).length;
        const breaking = known.some((u) => !mobile(u.kind) && u.hp < u.max * 0.6 && u.age <= hz * 5);
        const cutLosses =
          shed >= 3 && force.filter((u) => dist(u, home) > route * 0.45).length < 2 && !breaking;
        if (cutLosses || tick - committed > hz * (march * 2 + 56) || (alarm && shed >= 2)) {
          attackEnded = true;
          repelled = cutLosses || alarm;
        }
      } else if (seconds > march + 55) attackEnded = true;
      previous = ids;
    }
    const allIn = rush && !attackEnded;
    const rebuild = repelled && depots.length === 1 && own.filter((u) => u.kind === 'truck').length < 6;
    const early = seconds < 2 * march + 68 && depots.length < 2;
    const pressure = style === 'vanguard' && seconds < march + 28;
    const scoutCover = style === 'parallax' && seconds < march + 14;
    const caution =
      !!factory &&
      !allIn &&
      early &&
      !seen &&
      !greedy &&
      (guard ||
        pressure ||
        scoutCover ||
        (style === 'foundry' && seconds < march + 52) ||
        (noise.length > 0 && seconds < march + 58));
    const brace = !!factory && !allIn && (caution || (danger && early) || rebuild);
    const shore =
      brace &&
      !turret &&
      (force.length >= 2 || alarm) &&
      (guard ||
        style === 'foundry' ||
        (pressure && force.length >= 3) ||
        push ||
        noise.length > 0 ||
        rebuild);
    const safe = !alarm && !!turret && force.length >= 3 && garrison >= 4;
    const mining =
      (greedy || safe || (seconds >= march + 39 && force.length >= 3 && !!factory && !danger)) &&
      !allIn &&
      early &&
      !alarm;
    const siege =
      guard && danger && !!turret && early && !allIn && nearby.length >= 3 && garrison < incoming + 2;
    const resist = guard && danger && early;
    const probe = committed >= 0 && (known.some((u) => !u.age) || tick - committed > march * hz);
    const stance = allIn
      ? 'rush'
      : rebuild
        ? 'recover'
        : brace
          ? 'screen'
          : mining
            ? 'expand'
            : view.tech.includes('mastery')
              ? 'breakthrough'
              : depots.length > 1
                ? 'industry'
                : style === 'parallax'
                  ? 'science'
                  : 'balanced';
    const defensivePoint = turret || step(home, bearing(home, middle), 4.35);
    return {
      stance,
      allIn,
      probe,
      resist,
      siege,
      wave: allIn && committed >= 0,
      brace,
      alarm,
      mining,
      shore,
      early,
      defensivePoint,
      withdraw: repelled && rebuild,
      read: push
        ? 'column'
        : alarm
          ? 'recent'
          : noise.length
            ? 'signal'
            : seen
              ? 'investment'
              : 'unknown',
    };
  };
}

export function rushOrder(faction, has) {
  const order = {
    human: ['guard', 'guard', 'tank', 'guard', 'flak'],
    shell: ['bulwark', 'guard', 'guard', 'skitter', 'tank'],
    array: ['guard', 'lance', 'needle', 'guard', 'tank'],
  }[faction];
  const expected = {};
  for (const kind of order) {
    expected[kind] = (expected[kind] || 0) + 1;
    if (has(kind) < expected[kind]) return kind;
  }
  return has('tank') * 3 <= has('guard') ? 'tank' : 'guard';
}

// Research and fabrication compete for the same stock. Prioritize a
// necessary counter over a long project while a mineral line is exposed.
export function studies(view, plan, style, heritage, lab, shop, projects, limit, bases, miners, force) {
  const { tick, tech, faction, own } = view;
  const { allIn, alarm, mining } = plan.opening;
  const first =
    plan.response?.siege && !tech.includes('armour')
      ? 'armour'
      : plan.request.standoff
        ? 'mobility'
        : plan.request.armour
          ? 'weapons'
          : plan.request.crowded
            ? 'armour'
            : plan.request.forts
              ? 'mobility'
              : heritage[0];
  const oreFirst =
    !tech.length &&
    (mining ||
      style === 'expand' ||
      (miners >= 4 && !alarm && (bases >= 2 || style === 'hold' || style === 'foundry')));
  const steady = force.length >= 3 && miners >= 4 && !plan.urgent;
  const investing =
    !allIn &&
    !alarm &&
    (steady ||
      force.length >= 6 ||
      view.materials >= 260 ||
      (miners >= 5 && force.length >= 2 && bases >= 2));
  const busy = own.some((u) => u.project);
  const studied = tech.some((k) => projects[k]?.byFaction?.[faction] === 'lab');
  const advanced = studied && !tech.includes('mastery');
  const target = industry[faction];
  const demand =
    (plan.request.air && faction !== 'human') ||
    (faction === 'human' && plan.request.crowded) ||
    (faction === 'array' && plan.request.standoff);
  const upgrade =
    investing &&
    lab &&
    !shop &&
    (studied || ((busy || demand) && bases > 1)) &&
    (bases > 1 || force.length >= 5) &&
    tick + projects.mastery.time + 260 < limit;
  const priority = [
    ...(oreFirst ? ['sorting'] : []),
    ...(advanced && shop ? ['mastery'] : []),
    first,
    ...(miners >= 5 ? ['sorting'] : []),
    ...heritage,
    'sorting',
  ];
  const next = priority.find((k) => !tech.includes(k));
  const host = next === 'mastery' ? shop : lab;
  const pursue =
    next &&
    !busy &&
    !allIn &&
    !alarm &&
    tick + projects[next].time + (next === 'mastery' ? 270 : 95) < limit;
  return { next, host, upgrade, investing, pursue, target };
}
