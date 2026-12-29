import { branches, industry, flying } from '../roster.js';
import { bearing, dist, step } from './field.js';
import { near } from './foundations.js';

// Bid against the same ore and components as an expansion or an extra tank.
// Never reserve for a branch the player cannot yet unlock. An expiring
// warning releases its reservation without cancelling a paid order.
export function planning({ view, plan, style, projects, force, miners, home, mid, limit, has, count }) {
  const { tick, own, tech, faction } = view;
  const branch = branches[faction],
    r = plan.response;
  const get = (k) => own.find((u) => u.kind === k && !u.build);
  const lab = get('lab');
  const deck = get(branch.airfield);
  const yard = get(branch.arsenal);
  const chain = industry[faction];
  const ordinary = tech.some((k) => projects[k].byFaction[faction] === 'lab');
  const defended = count('turret') || force.length >= 4;
  const bases = own.filter((u) => u.kind === 'hq' && !u.build);
  const economy = miners >= 4 && force.length >= 3;
  const secure = !plan.urgent && !plan.opening.alarm && miners >= 3 && force.length >= 2;
  const rebuild = plan.opening.withdraw || !get('hq') || !get('factory');
  const active = !plan.opening.allIn && !rebuild;
  const breach = style === 'siege' || (r.fort && tech.length > 0 && !r.atRisk);
  const counterSiege = r.siege && !r.deployed && !r.fort && (bases.length > 1 || force.length >= 5);
  const aviation = style === 'airwing' || style === 'survey' || style === 'parallax' || counterSiege;
  const warning = active && r.needAir;
  const earlyDeck = style === 'airwing' || (counterSiege && defended);
  const emergency = warning && r.atRisk;
  const respond = warning && r.deployed;
  const timeFor = (n) => tick + 10 * n < limit;
  const airSuppressed = r.antiAir.length >= 2;
  const direction = bearing(home, mid);
  const side = view.team % 2 ? -1 : 1;
  // Anchor fixed AA *between* the mineral workers and the observed approach.
  let build;
  const protect = near(r.flight || home, bases) || home;
  const covered = own.some((u) => u.kind === branch.battery && dist(u, protect) < 11);
  const battery =
    warning &&
    !covered &&
    count(branch.battery) < Math.min(2, bases.length) &&
    (emergency || !airSuppressed || (respond && bases.length > 1));
  if (battery) {
    const probe = r.flight;
    const angle = bearing(protect, probe);
    build = { kind: branch.battery, goal: step(protect, angle, 5.2), intent: 'cover-air', reserve: true };
  } else if (active && secure) {
    if (
      !count(branch.airfield) &&
      timeFor(62) &&
      ((earlyDeck && tick > 280) ||
        (aviation && economy && tick >= 940 && defended && (bases.length > 1 || force.length >= 6)) ||
        (respond && economy && defended && tick >= 1120 && (!airSuppressed || bases.length > 1)) ||
        (bases.length > 1 && force.length >= 6 && tick > 2000 && tech.length >= 2))
    )
      build = {
        kind: branch.airfield,
        goal: step(home, direction + side * 2.12, 5.6),
        intent: counterSiege ? 'flank-yard' : 'flight-deck',
        reserve: !!(earlyDeck || r.needAir),
      };
    else if (
      lab &&
      !count(branch.arsenal) &&
      timeFor(72) &&
      ((breach && economy) || (ordinary && tech.length >= 2 && defended && force.length >= 5))
    )
      build = {
        kind: branch.arsenal,
        goal: step(home, direction - side * 2.2, 5),
        intent: r.fort ? 'counter-siege' : 'arsenal',
        reserve: !!breach,
      };
    else if (
      !count(branch.survey) &&
      timeFor(45) &&
      (((style === 'survey' || style === 'parallax') && tick >= 720 && force.length >= 4) ||
        (economy && defended && tick > 1280 && (r.verify || bases.length >= 2)))
    )
      build = {
        kind: branch.survey,
        goal: step(bases.at(-1) || home, direction + side * 0.46, 6),
        intent: 'surveillance',
      };
    else if (
      !count(branch.support) &&
      defended &&
      economy &&
      timeFor(55) &&
      (bases.length > 1 || tick > 1510) &&
      (tech.length || own.some((u) => u.project))
    ) {
      const vulnerable = bases.at(-1) || home;
      const ore = near(
        vulnerable,
        view.deposits.filter((d) => d.capacity > 240 && d.remaining !== 0),
      );
      build = {
        kind: branch.support,
        goal: step(vulnerable, bearing(vulnerable, ore || mid), faction === 'human' ? 5 : 3.45),
        intent: 'logistics',
      };
    }
  }
  // Aircraft can launch while their own deck is researching. Require a
  // finished host and the correct previous lab work before charging either.
  const wants = [];
  // Limit specialist investment. A line that just saw a hangar should
  // still reach its first lab upgrade, not buy a whole air force on credit.
  if (respond && deck && !airSuppressed) wants.push('interception');
  if (style === 'airwing' && deck) wants.push('payload');
  if (breach && yard) wants.push('ballistics');
  if (r.siege && ordinary) wants.push('dispersion');
  if (get(branch.survey) && ordinary) {
    const interference =
      view.contacts.some((c) => c.channel === 'scan' && c.quality === 'presence') ||
      view.enemies.some((e) => !e.constructing && (e.kind === 'jammer' || e.kind === 'veil'));
    if (interference) wants.push('filter');
    if (style === 'survey') wants.push('survey');
  }
  if (aviation && deck && ordinary && (counterSiege || bases.length >= 2)) wants.push('payload');
  if (tech.length >= 2 && (tech.includes('mastery') || !get(chain.site))) {
    if (deck) wants.push('payload');
    if (yard) wants.push('ballistics');
    if (respond) wants.push('interception');
    if (tech.length >= 4 || tech.includes('armour')) {
      if (plan.request.hard || count(branch.escort)) wants.push('adaptation');
      if (tech.includes('payload')) wants.push('avionics');
      wants.push(
        'logistics',
        'survey',
        'composite',
        'interception',
        'adaptation',
        'dispersion',
        'filter',
      );
    }
  }
  const tooling = ordinary && get(chain.site) && !tech.includes('mastery');
  // A defended industrial line will exploit a completed workshop before
  // branching again. Respond to an active raid ahead of either design.
  const finishDesign = tooling && !emergency && ['foundry', 'hold', 'expand'].includes(style);
  const study =
    active &&
    secure &&
    !finishDesign &&
    !own.some((u) => u.project) &&
    wants.find((k) => {
      const p = projects[k];
      return (
        !tech.includes(k) &&
        get(p.byFaction[faction]) &&
        (!p.requiresAny || p.requiresAny.some((x) => tech.includes(x))) &&
        tick + p.time + 180 < limit
      );
    });
  let aircraft;
  if (deck && active && !deck.queue.length) {
    const fleet = own.filter((u) => flying(u.kind));
    const target = respond && (!airSuppressed || emergency) ? 2 : 1;
    const countWings = has(branch.interceptor);
    const heavy = has(branch.bomber);
    if (style === 'airwing' && tech.includes('payload') && !heavy && !emergency) aircraft = branch.bomber;
    else if (respond && countWings < target) aircraft = branch.interceptor;
    else if (tech.includes('payload') && heavy < 2 && (!heavy || countWings)) aircraft = branch.bomber;
    else if (
      !has(branch.eye) &&
      !emergency &&
      (style === 'survey' || style === 'parallax' || fleet.length || !aviation) &&
      force.length >= 4
    )
      aircraft = branch.eye;
    else if (countWings < target) aircraft = branch.interceptor;
    else if (!has(branch.eye) && !emergency && force.length >= 4) aircraft = branch.eye;
    else if (economy && force.length >= 7 && fleet.length < 5)
      aircraft = tech.includes('payload') ? branch.bomber : branch.interceptor;
  }
  return {
    build,
    study,
    host: study && get(projects[study].byFaction[faction]),
    deck,
    aircraft,
    reserve: !!(
      build?.reserve ||
      study ||
      ((force.length >= 4 || respond || style === 'airwing') &&
        [branch.bomber, branch.interceptor].includes(aircraft))
    ),
    siegeFirst: !!(breach && lab && (!yard || !tech.includes('ballistics'))),
    readyLab: ordinary,
    branch,
  };
}

// A design can finish just as the last delivery is spent on escorts.
// Give the first vehicle a single budget window. Time runs even under
// attack. A blocked yard, a lost prerequisite or a cash-starved mine
// cannot freeze spending and losing the vehicle never renews the bid.
export function firstProduction({ roster, faction, hz }) {
  const rules = roster[faction];
  const branch = branches[faction];
  const designs = [industry[faction].apex, branch.siege, branch.bomber];
  const deadline = new Map();
  return function bid({ view: { tick, tech, own }, has, train, slots, fine, safe }) {
    for (const k of designs) {
      if (!tech.includes(rules[k].requiresTech)) continue;
      if (has(k)) deadline.set(k, 0);
      else if (!deadline.has(k)) deadline.set(k, tick + 25 * hz);
    }
    if (!safe || slots <= 0) return;
    for (const [k, until] of deadline) {
      const spec = rules[k];
      if (
        tick >= until ||
        fine < spec.rare ||
        (spec.requires && !own.some((v) => v.kind === spec.requires && !v.build))
      )
        continue;
      const yard = own.find(
        (u) => u.kind === spec.production.by && !u.build && !u.blocked && !u.queue.length,
      );
      if (!yard) continue;
      if (!train(yard, k)) return spec;
      deadline.set(k, 0);
      return;
    }
  };
}
