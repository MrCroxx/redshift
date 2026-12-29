import { surveyRoutes } from './scouting.js';
import { planning, firstProduction } from './branches.js';
import { studies } from './openings.js';
import { mobile, flying, specialty, doctrine, industry } from '../roster.js';
import { createAssessment } from './assessment.js';
import { expedition } from './expedition.js';
import { manoeuvre, recruit, reconnaissanceOrders } from './manoeuvre.js';
import { bearing, combat, dist, large, radius, step } from './field.js';
import { tactics } from './tactics.js';
import { crews } from './crews.js';
import { network } from './network.js';
import { fieldCrew } from './field-crew.js';
import {
  at,
  near,
  readyWorker,
  point,
  foundationPlanner,
  releaseLane,
  expansionSites,
  safeApproach,
} from './foundations.js';

// One policy per faction and per match. Only the JSONL observation and
// remembered public sightings feed these decisions, including in duels.
export function campaign(start, style, micro, remember, onDecision, scouting = true) {
  const { team, faction, map, roster, projects, limit } = start;
  const human = faction === 'human',
    shell = faction === 'shell',
    array = faction === 'array';
  const native = specialty[faction],
    d = doctrine[faction],
    rules = roster[faction];
  const bases = map.bases.map(point),
    origin = bases[team];
  const mid = {
    x: bases.reduce((v, p) => v + p.x, 0) / bases.length,
    y: bases.reduce((v, p) => v + p.y, 0) / bases.length,
  };
  const flank = team % 2 ? -1 : 1;
  const factory = shell
    ? step(origin, bearing(origin, mid), 6.11)
    : array
      ? step(origin, bearing(origin, mid) + flank * 0.656, 5.39)
      : step(origin, bearing(origin, mid) - flank * 0.352, 4.57);
  const anchorages = expansionSites(map, team, start.deposits);
  const assess = createAssessment(start);
  const theatre = expedition(start, style, origin, mid, anchorages);
  const routes = scouting ? surveyRoutes(start, style) : null;
  const targetBelts = bases.flatMap((_, i) => (i === team ? [] : expansionSites(map, i, start.deposits)));
  const key = (p) => Math.round(p.x) + Math.round(p.y) * map.width;
  const heritage = human
    ? ['weapons', 'specialty', 'mobility', 'armour']
    : shell
      ? ['armour', 'specialty', 'mobility', 'weapons']
      : ['specialty', 'mobility', 'weapons', 'armour'];
  const supply = new Map(),
    hostiles = new Map(),
    unsafe = new Map(),
    meetings = new Map();
  const blockedUntil = new Map();
  const prototype = firstProduction(start);
  const relay = array ? network(mid, flank) : null;
  for (const [i, p] of bases.entries())
    if (i !== team) hostiles.set(key(p), { ...p, team: i, kind: 'hq', known: false });
  let states = new Map(),
    objective,
    committed = 0,
    pioneer,
    salvager,
    published;
  let lastExpansion = -300;
  let expedited = 0;
  function track(view) {
    for (const d of view.deposits) if (d.remaining != null) supply.set(key(d), d.remaining);
    for (const [i, p] of hostiles) {
      if (view.fog[i] === 2 || view.active?.[p.team] === false) hostiles.delete(i);
    }
    for (const e of view.enemies) {
      if (e.kind === 'hq' || e.kind === 'factory')
        hostiles.set(key(e), { ...e, team: e.team ?? 1 - team, known: true });
      if (combat(e)) for (const p of anchorages) if (dist(e, p) < 8) unsafe.set(key(p), view.tick + 260);
    }
    for (const p of targetBelts) if (view.fog[key(p)] === 2) meetings.set(key(p), view.tick);
  }
  return function decide(observation) {
    if (observation.active?.[team] === false) return [];
    track(observation);
    const situation = assess(observation);
    const { view, board, home } = situation;
    const { tick, own, enemies, tech, contacts } = view;
    const of = (k) => own.filter((u) => u.kind === k);
    const bases = of('hq'),
      factories = of('factory'),
      trucks = of('truck');
    const armed = enemies.filter(combat);
    const commands = [];
    const used = new Set();
    const send = (u, op, args = {}) => {
      if (!u?.id) return;
      used.add(u.id);
      commands.push({ id: u.id, op, ...args });
    };
    releaseLane(view, board, used, send);
    if (shell) crews(view, board, home, new Set(), send);
    const force = own.filter((u) => !u.yielding && combat(u));
    const plan = theatre.decide(situation, force);
    const { threats, opening } = plan;
    const { allIn, brace, alarm, shore, mining: fastBase } = opening;
    const emergency = plan.urgent || (alarm && opening.early);
    const tree = industry[faction];
    const queued = own.flatMap((u) => u.queue);
    const has = (k) =>
      of(k).filter((u) => !u.down && !u.vacant).length + queued.filter((q) => q === k).length;
    const count = (k) => of(k).length + trucks.filter((u) => !u.site && u.blueprint === k).length;
    const { site, clear, rescueApproach } = foundationPlanner(map, view, board);
    let budget = view.materials,
      fine = view.precision,
      slots =
        start.rules.capacity -
        queued.length -
        own.filter((u) => mobile(u.kind)).length -
        own.filter((u) => u.order === 'leave' || u.service).length;
    const can = (rule, reserve = 0) => budget >= rule.price + reserve && fine >= rule.rare;
    const pay = (rule) => {
      budget -= rule.price;
      fine -= rule.rare;
    };
    function train(f, k) {
      if (!f || f.build || f.queue.length >= 5 || !can(rules[k]) || slots <= 0) return false;
      send(f, 'train', { kind: k, ...(k === plan.request.priority && { intent: 'counter' }) });
      queued.push(k);
      pay(rules[k]);
      slots--;
      return true;
    }
    const depots = own.filter(
      (u) => !u.build && (u.kind === 'hq' || u.kind === 'depot' || (u.kind === 'beacon' && u.sources[0])),
    );
    const available = (rebuilding = false) =>
      trucks.filter(
        (u) =>
          readyWorker(u, { allowCargo: rebuilding && depots.length === 0 }) &&
          !used.has(u.id) &&
          u.id !== pioneer?.id &&
          u.id !== salvager?.id &&
          u.id !== relay?.id,
      );
    let built = false;
    function build(kind, goal, worker, reach = 5, intent) {
      if (built || !can(rules[kind])) return false;
      const p = site(kind, goal, reach);
      if (!p) return false;
      const u = worker || near(p, available());
      if (!u) return false;
      send(u, 'build', { kind, ...p, ...(intent && { intent }) });
      pay(rules[kind]);
      built = true;
      return true;
    }
    for (const b of own.filter((u) => u.build && !u.growing)) {
      const crew = trucks.find((u) => u.order === 'build' && u.site === b.id);
      if (crew) continue;
      const replacement =
        near(b, available()) || (['hq', 'factory'].includes(b.kind) && near(b, available(true)));
      if (replacement) send(replacement, 'resume', { target: b.id, intent: 'resume' });
    }
    const mines = view.deposits.filter((d) => (supply.get(key(d)) ?? d.capacity) > 0);
    const canMine = tick < limit - 215 && mines.some((d) => dist(d, home) < 27);
    const workers = trucks.filter((u) => !u.deploy && !u.station && !u.refit && u.order !== 'link');
    const paying = workers.filter((u) => u.order === 'mine' && !used.has(u.id));
    const baseFree = bases.filter((u) => !u.build && !u.queue.length);
    const barracks = factories.filter((f) => !f.build);
    // Rescue takes precedence over optional spending. A surviving truck
    // must deliver its package before the public survival clock expires.
    if (!count('hq')) {
      // Prefer an empty hauler. With no depot left, the last loaded worker
      // can carry its sealed cargo through construction and unload afterwards.
      const empty = available();
      const workersHere = (empty.length ? empty : available(true)).sort(
        (a, b) =>
          threats.filter((e) => dist(a, e) < 8).length - threats.filter((e) => dist(b, e) < 8).length,
      );
      const seed = workersHere.find(
        (u) =>
          shell &&
          !u.cargo &&
          !u.kit &&
          budget >= 105 &&
          clear({ x: Math.round(u.x), y: Math.round(u.y) }, 'hq', u),
      );
      if (seed) {
        send(seed, 'root', { intent: 'rescue' });
        budget -= 105;
        built = true;
      } else if (workersHere.length) {
        const w = workersHere[0],
          goal = step(w, bearing(w, mid) + Math.PI * 0.5, 2.4);
        if (
          !build('hq', goal, w, 6) &&
          !count('factory') &&
          !build('factory', goal, w, 6) &&
          view.rescue
        ) {
          const to = rescueApproach(w);
          if (to && (w.order !== 'move' || dist(to, at(w)) > 0.6))
            send(w, 'move', { ...to, intent: 'rescue' });
        }
      }
    }
    if (!count('factory') && (count('hq') || !can(rules.hq)))
      build('factory', dist(home, origin) < 5 ? factory : step(home, bearing(home, mid), 5));
    const bunker = shore && !count('turret');
    if (bunker) build('turret', opening.defensivePoint, undefined, 3, 'fortify');
    if (opening.siege && count('turret') < 2) {
      const threat = near(home, threats) || mid;
      build('turret', step(home, bearing(home, threat) + flank * 0.68, 4), undefined, 3, 'fortify');
    }
    const targetWorkers = allIn
      ? opening.probe
        ? 4
        : 3
      : brace && !opening.withdraw && force.length < 4
        ? 4
        : Math.min(
            mines.length,
            (tick < 160 ? (shell ? 3 : 4) : tick < 410 ? 5 : 6) +
              (array
                ? 1 + Number(trucks.some((u) => u.station))
                : Number(human && !!(salvager || trucks.some((u) => u.order === 'repair')))) +
              Math.max(0, count('hq') - 1) * 2,
          );
    if (
      baseFree.length &&
      canMine &&
      has('truck') < targetWorkers &&
      (!emergency || paying.length < 2) &&
      (!bunker || budget >= rules.turret.price + rules.truck.price) &&
      (!paying.length || !tick || tick >= 175 || budget >= 100) &&
      (paying.length < 3 || force.length || built || !tick)
    )
      train(baseFree.at(-1), 'truck');
    // Save resources for a first combatant, or for a lost mineral line.
    const reserve = !paying.length && !has('truck') && canMine && !emergency ? 50 : 0;
    // A scout and a temporarily armed miner can screen a column.
    // Neither can replace the ranged line left to defend an expansion.
    const lineReady = array
      ? force.some((u) => u.stats.fix)
      : human
        ? force.filter((u) => u.stats.recovery).length >= 2
        : force.some((u) => u.kind === 'tank' || u.kind === 'spitter');
    const comfortable =
      (lineReady || force.length >= 6 || tick > 900) &&
      (force.length >= 4 ||
        (force.length >= 3 && tick > 900 && paying.length >= 4 && !plan.alerts.length)) &&
      !emergency &&
      workers.length >= 3;
    const lab = of('lab').find((u) => !u.build);
    const shop = of(tree.site).find((u) => !u.build);
    const industryPlan = planning({
      view,
      plan,
      style,
      projects,
      force,
      miners: paying.length,
      home,
      mid,
      limit,
      has,
      count,
    });
    const { branch, deck, aircraft } = industryPlan;
    const trial = prototype({
      view,
      has,
      train,
      slots,
      fine,
      safe:
        !emergency &&
        !allIn &&
        !pioneer &&
        force.length >= 2 &&
        !plan.response.atRisk &&
        paying.length >= 2,
    });
    const proposal = industryPlan.build;
    let branchHold = trial;
    if (proposal && ((!pioneer && !trial) || proposal.intent === 'cover-air')) {
      const { kind, goal, intent } = proposal;
      const ready = budget >= rules[kind].price + (proposal.reserve ? 0 : 74);
      if (ready && can(rules[kind]))
        build(kind, goal, undefined, branch.airfield === kind ? 7 : 4, intent);
      else if (proposal.reserve && fine >= rules[kind].rare) branchHold = rules[kind];
    }
    const basePlan = studies(
      view,
      plan,
      style,
      heritage,
      lab,
      shop,
      projects,
      limit,
      bases.filter((u) => !u.build).length,
      paying.length,
      force,
    );
    // A paid air strike needs metal as well as a blueprint. Delay
    // optional research for the first heavy hull.
    const finisher =
      style === 'airwing' && aircraft === branch.bomber && !has(aircraft) && fine >= rules[aircraft].rare;
    const alternate = !finisher && industryPlan.study;
    const { next, host, pursue, upgrade, investing } = alternate
      ? {
          next: alternate,
          host: industryPlan.host,
          pursue: true,
          upgrade: false,
          investing: true,
        }
      : basePlan;
    const direction = bearing(home, mid);
    const flankAngle = team === 1 ? -1 : 1;
    const needWorkshop =
      upgrade && !finisher && !count(tree.site) && !pioneer && !industryPlan.siegeFirst && !branchHold;
    const wantLab =
      (!brace || force.length >= 5) &&
      !count('lab') &&
      !allIn &&
      (!fastBase || bases.length >= 2 || tick > 990) &&
      !pioneer &&
      !emergency &&
      !bunker &&
      tick >= 370 &&
      !branchHold &&
      !alternate &&
      !finisher &&
      (comfortable ||
        budget >= 180 ||
        (plan.request.hard && force.length >= 3) ||
        (style === 'siege' && force.length >= 3)) &&
      pursue;
    const wantStudy =
      host &&
      !finisher &&
      pursue &&
      investing &&
      !pioneer &&
      (!fastBase || bases.length >= 2 || tick > 990) &&
      !bunker &&
      !branchHold &&
      (alternate ||
        comfortable ||
        force.length >= 3 ||
        budget > 220 ||
        (depots.length >= 2 && paying.length >= 6));
    // Once the first laboratory project is funded, build the tooling during
    // the study. Do not burn its components on a second general upgrade.
    if (wantLab) build('lab', step(home, direction + flankAngle * 1.33, 4.8));
    if (needWorkshop)
      build(tree.site, step(home, direction - flankAngle * 1.52, 5), undefined, 5, 'tooling');
    const saveForDesign =
      !alternate &&
      industryPlan.readyLab &&
      !tech.includes('mastery') &&
      (needWorkshop || (count(tree.site) && !shop));
    if (wantStudy && !saveForDesign && can(projects[next], force.length < 4 ? 45 : 0)) {
      send(host, 'research', { tech: next, ...(alternate && { intent: 'specialize' }) });
      pay(projects[next]);
    }
    if (
      deck &&
      aircraft &&
      !commands.some((a) => a.id === deck.id && a.op === 'train') &&
      (!pioneer || plan.response.atRisk) &&
      !branchHold
    ) {
      const cost = rules[aircraft];
      const reserving = !!(wantStudy && !saveForDesign && !used.has(host.id));
      if (!reserving || plan.response.atRisk) {
        if (
          !train(deck, aircraft) &&
          industryPlan.reserve &&
          slots > 0 &&
          fine >= cost.rare &&
          !emergency
        )
          branchHold = cost;
      }
    }
    const secured = (p) => depots.some((u) => dist(u, p) < 7.9);
    const options = anchorages.filter(
      (p) =>
        !secured(p) &&
        !(unsafe.get(key(p)) > tick) &&
        !(blockedUntil.get(key(p)) > tick) &&
        mines.filter((d) => dist(d, p) < 9).length >= 2,
    );
    if (pioneer) {
      const u = trucks.find((v) => v.id === pioneer.id),
        goal = pioneer.goal;
      if (!u || u.order === 'build' || tick - pioneer.start > 195 || unsafe.get(key(goal)) > tick) {
        if (u && u.order !== 'build') send(u, 'mine', { intent: 'abort-expansion' });
        blockedUntil.set(key(goal), tick + 250);
        pioneer = null;
      } else {
        const p = { x: Math.round(u.x), y: Math.round(u.y) };
        if (shell && dist(goal, u) < 3 && budget >= 105 && clear(p, 'hq', u)) {
          send(u, 'root', { intent: 'colony' });
          built = true;
          budget -= 105;
          pioneer = null;
          lastExpansion = tick;
        } else if (
          (!shell || tick - pioneer.start > 100) &&
          dist(goal, u) < 5.6 &&
          build('hq', goal, u, 4)
        ) {
          pioneer = null;
          lastExpansion = tick;
        } else if (u.order !== 'move' || u.still > 28) {
          const to =
            shell && board.clear(goal, goal, radius(u)) ? goal : safeApproach(home, goal, board, u);
          send(u, 'move', { ...to, intent: 'survey' });
        }
      }
    }
    const expand =
      !branchHold &&
      !pioneer &&
      (!brace || fastBase) &&
      !allIn &&
      !emergency &&
      !bunker &&
      tick >= (fastBase ? 180 : 520) &&
      tick < limit - 650 &&
      (comfortable || (fastBase && paying.length >= 3 && (force.length > 0 || tick >= 310))) &&
      tick - lastExpansion > 425 &&
      count('hq') < (tick > 1860 ? 3 : 2) &&
      !bases.some((b) => b.build) &&
      options.length > 0 &&
      (fastBase || count('lab') || tick >= 950);
    if (expand && budget >= (shell ? 85 : 105)) {
      const score = (p) =>
        dist(p, home) * 0.44 -
        mines.filter((d) => d.capacity > 240 && dist(d, p) <= start.mining.localRadius).length * 1.55 +
        plan.riskAt(p) * 4 -
        mines
          .filter((d) => dist(p, d) < 9)
          .reduce((n, d) => n + Math.min(d.capacity, supply.get(key(d)) ?? d.capacity) / 240, 0);
      const goal = options.slice().sort((a, b) => score(a) - score(b))[0],
        u = near(goal, available());
      if (u) {
        pioneer = { id: u.id, goal, start: tick };
        const to =
          shell && board.clear(goal, goal, radius(u)) ? goal : safeApproach(home, goal, board, u);
        send(u, 'move', { ...to, intent: 'survey' });
      }
    }
    // Physical logistics. Each job ties up one otherwise useful hauler.
    if (array && !allIn && !brace) {
      relay.direct({
        barracks,
        trucks,
        paying,
        bases,
        armed,
        mines,
        beacons: of('beacon').filter((v) => !v.build),
        own,
        tick,
        board,
        emergency,
        budget,
        available,
        send,
      });
    }
    if (
      shell &&
      !allIn &&
      !brace &&
      !fastBase &&
      !has('warden') &&
      !trucks.some((u) => u.refit) &&
      paying.length >= (emergency || tick < 175 ? 3 : 6) &&
      // A militia shell costs an entire ore route. Replace losses only
      // from a surplus or against an attack on the mineral line.
      (tick < 175 ||
        (emergency &&
          paying.length >= 4 &&
          threats.some((e) => !flying(e.kind) && dist(e, home) < 10))) &&
      can(rules.warden) &&
      (force.length || tick < 175) &&
      !pioneer
    ) {
      const u = near(home, available());
      if (u) {
        send(u, 'refit', { intent: 'arm' });
        pay(rules.warden);
      }
    }
    if (human && !allIn && !brace) {
      const assignment = fieldCrew(
        view,
        plan,
        board,
        home,
        force,
        trucks.filter((u) => !used.has(u.id)),
        available(),
        salvager,
        budget,
        send,
      );
      budget -= assignment.paid || 0;
      salvager = assignment.id ? assignment : null;
    }
    const saving = !!branchHold || !!pioneer || expand || (needWorkshop && !count(tree.site));
    if (
      !allIn &&
      !brace &&
      !fastBase &&
      !saving &&
      !bunker &&
      !built &&
      can(rules[native.post]) &&
      !emergency &&
      ((!count(native.post) &&
        force.length >= 2 &&
        (style !== 'survey' || force.length >= 4 || !has('drone'))) ||
        (bases.length > 1 &&
          count(native.post) < 2 &&
          paying.length >= 4 &&
          budget > 180 &&
          !bases.at(-1).build))
    ) {
      const anchor = count(native.post) ? bases.at(-1) : home;
      const goal = theatre.post(anchor, native.post, board, view, clear, plan);
      if (goal) build(native.post, goal, undefined, 1, 'listen');
    }
    if (
      !allIn &&
      !brace &&
      !built &&
      !bunker &&
      !saving &&
      plan.fort &&
      count(d.fort) < Math.min(3, Math.max(1, bases.length)) &&
      (threats.length || (count('lab') && budget >= rules[d.fort].price + 45)) &&
      !pioneer
    )
      build(d.fort, plan.fortGoal, undefined, 4, 'fortify');
    if (
      !allIn &&
      !saving &&
      !bunker &&
      !count(native.support) &&
      (force.length >= 4 || (human && force.length >= 3 && contacts.some((c) => c.channel === 'scan'))) &&
      (count('lab') || (shell && lineReady)) &&
      !emergency &&
      can(rules[native.support])
    )
      build(native.support, step(home, direction + 0.45, 6));
    const defend = near(home, threats);
    if (
      !allIn &&
      !saving &&
      !count('turret') &&
      (defend || (bases.length > 1 && (budget > 100 || force.length < 3)))
    ) {
      const base = defend ? near(defend, bases) || home : bases.at(-1);
      build('turret', step(base, bearing(base, defend || mid), 4.6));
    }
    if (
      !built &&
      !allIn &&
      !saving &&
      count('factory') === 1 &&
      budget >= 205 &&
      force.length >= 4 &&
      count('hq') > 0 &&
      !pioneer
    )
      build('factory', step(bases.at(-1) || home, direction + 0.8, 4.6));
    // Save for a meaningful purchase rather than spending each deposit
    // on a single escort. Release that saving when the apron is threatened.
    const wantKit = needWorkshop && !count(tree.site);
    const waiting = wantStudy && !saveForDesign && !used.has(host.id) && force.length >= 3;
    const priority =
      branchHold ??
      (wantKit
        ? rules[tree.site]
        : waiting
          ? projects[next]
          : wantLab && !count('lab')
            ? rules.lab
            : null);
    const hold =
      emergency || allIn
        ? 0
        : Math.max(
            reserve,
            bunker && !count('turret')
              ? rules.turret.price
              : pioneer
                ? shell
                  ? 105
                  : 165
                : expand
                  ? shell
                    ? 85
                    : 130
                  : priority && fine >= priority.rare
                    ? priority.price
                    : 0,
          );
    const earmark = !emergency && priority ? priority.rare : 0;
    for (const f of barracks) {
      if (used.has(f.id) || f.blocked || f.queue.length >= (shell ? 2 : 1) || slots <= 0) continue;
      const target = recruit(view, plan, has, lab, style);
      // Save the next delivery for a heavier gun, but never waste a clear
      // production line while there is surplus ore and no precision stock.
      let k = target;
      if (
        fine - earmark < rules[target].rare ||
        (emergency && !brace && budget < rules[target].price && has('guard') < 2)
      ) {
        k = 'guard';
        if (shell && lab && has('guard') && fine - earmark >= rules.slug.rare && !has('slug')) k = 'slug';
        else if (
          !shell &&
          has('guard') >= 2 &&
          rules[branch.light].rare <= fine - earmark &&
          has(branch.light) * 2 < has('guard')
        ) {
          k = branch.light;
        } else if (budget >= hold + 120 && has('guard') >= 3) {
          k =
            [native.fighter, d.scout].find(
              (k) => rules[k].rare <= fine - earmark && has(k) < has('guard') / 2,
            ) || k;
        }
      }
      if (can(rules[k], hold)) train(f, k);
    }
    // This is the only extra privilege of an express order. The same
    // components would finance a laboratory, weapons, or a recovery push.
    for (const f of barracks) {
      const live = commands.find((a) => a.id === f.id && a.op === 'train');
      const kind = f.queue[0] ?? live?.kind;
      if (!kind || f.expedited || f.blocked) continue;
      const work = f.queue.length ? f.left : rules[kind].time;
      const rushing = allIn && expedited < 1 && rules[kind].time >= 65;
      const intercept = opening.resist && expedited < 1 && force.length < 3 && work >= 45;
      if ((rushing || intercept) && work >= 30 && fine >= start.rules.expedite.precision) {
        send(f, 'expedite', { intent: 'mobilize' });
        fine -= start.rules.expedite.precision;
        expedited++;
      }
    }
    // Use actual apron distances, remembered depletion and dangerous
    // approaches to switch a hauler to a free, higher-throughput ore face.
    const claimed = new Set(trucks.filter((u) => u.order === 'mine').map((u) => key(at(u))));
    const efficiency = (d) => {
      const depot = near(d, depots);
      if (!depot || armed.some((e) => board.inRange(e, d, e, 1.6))) return 0;
      return (
        (d.capacity > 240
          ? 30 + (fine < 10 ? 14 : 4) * (dist(d, depot) <= start.mining.localRadius ? 2 : 1)
          : 20) /
        ((tech.includes('sorting') ? 2.6 : 3.6) +
          (2 * Math.max(1, dist(d, depot) - 3)) / rules.truck.speed)
      );
    };
    for (const u of workers) {
      if (
        used.has(u.id) ||
        u.id === pioneer?.id ||
        u.id === salvager?.id ||
        u.id === relay?.id ||
        u.kit ||
        u.order === 'build' ||
        u.order === 'repair'
      )
        continue;
      if (u.cargo || u.kit) {
        if (u.order !== 'mine') send(u, 'mine', { intent: 'restore-income' });
        continue;
      }
      const e = armed.find((e) => board.inRange(e, u, e, 1.1));
      if (e && depots.length && dist(u, near(u, depots)) > 3) {
        const b = near(u, depots),
          p = step(b, bearing(b, e) + 1.3, 3.15);
        if (board.clear(p, p, radius(u))) send(u, 'move', { ...p, intent: 'evacuate' });
        continue;
      }
      if (!depots.length || (u.order === 'mine' && u.work)) continue;
      const current = mines.find((d) => key(d) === key(at(u)));
      const free = mines.filter((d) => !claimed.has(key(d)) && efficiency(d) > 0);
      const bid = (d) => efficiency(d) - 0.042 * dist(d, u);
      const d = free.reduce((a, d) => (!a || bid(d) > bid(a) ? d : a), null);
      if (
        d &&
        (!current || u.order !== 'mine' || (dist(u, current) > 4 && bid(d) > efficiency(current) + 0.42))
      ) {
        claimed.add(key(d));
        send(u, 'mine', { x: d.x, y: d.y, intent: d.capacity > 240 ? 'rich' : 'reassign' });
      } else if (u.order !== 'mine') send(u, 'mine');
    }
    // Enemy starting sites are public. All later targeting uses remembered
    // optical contacts, or a sweep of the ore belts when those go stale.
    const army = plan.column;
    const active = [...hostiles.values()];
    const still = objective && hostiles.get(key(objective));
    if (!still || tick >= committed || plan.launched) {
      // Break a blind tie by circling the basin. A known weak industry,
      // a local threat or a guarded approach can all change that choice.
      const score = (e) => {
        const distance = dist(army, e) * 0.77 + dist(home, e) * 0.23;
        const pressure = plan.riskAt(e);
        const vulnerable = e.known && e.hp < e.max * 0.64;
        const attacking = plan.threats.some((u) => u.team === e.team);
        return (
          distance +
          Math.min(12, pressure * 1.8) -
          (e.kind === 'factory' ? 4 : 0) -
          (vulnerable ? 8 : 0) -
          (e.known ? 6 : 0) -
          (attacking ? 6 : 0) -
          (e.team === (team + 1) % map.bases.length ? 5 : 0) -
          (still === e ? 2.5 : 0)
        );
      };
      objective = active.sort((a, b) => score(a) - score(b))[0];
      committed = tick + 18 * start.hz;
    } else objective = still;
    const patrol = targetBelts
      .slice()
      .sort(
        (a, b) =>
          (meetings.get(key(a)) ?? -1) - (meetings.get(key(b)) ?? -1) || dist(a, army) - dist(b, army),
      )[0];
    const search = contacts.find((c) => c.at === tick && c.channel !== 'emission' && c.band !== 'air');
    const target = plan.opportunity || objective || search || patrol || mid;
    const destination = plan.seize ? theatre.crossing(home, target, board, plan) : target;
    const note = { ...plan.note };
    if (plan.launch && !plan.alerts.length && !plan.seenAdvantage) {
      const p = plan.seize ? destination : target;
      note.goal = { x: Math.round(p.x), y: Math.round(p.y) };
    }
    const mission = routes?.(view, plan, board, force, used, send);
    const reserved = mission?.reserved;
    plan.reserved = reserved;
    const line = reserved ? force.filter((u) => !reserved.has(u.id)) : force;
    reconnaissanceOrders(view, plan, board, line, home, destination, patrol, send);
    // A field workshop follows a damaged column, but never drives through
    // the front rank in order to reach a fallen or isolated chassis.
    for (const bay of of('tender')) {
      if (used.has(bay.id)) continue;
      const choices = line.filter((v) => bay.stats.maintenance.targets.includes(v.kind) && v.hp > 0);
      const target =
        near(
          bay,
          choices.filter((v) => v.hp < v.max),
        ) || near(bay, choices);
      const behind = target ? step(target, bearing(target, home), 1.65) : plan.stage;
      if (dist(bay, behind) > 1.35 && (bay.order !== 'move' || dist(behind, at(bay)) > 1.3))
        send(bay, 'move', { x: behind.x, y: behind.y, intent: 'maintenance' });
    }
    states = remember(force, states);
    const free = micro
      ? tactics(view, board, states, line, home, send)
      : line.filter((u) => !u.deploy && !u.siege);
    manoeuvre(view, plan, board, free, line, states, home, destination, send);
    // A displayed patrol waypoint must be a real destination. A scout
    // receiving a local retreat or firing order can depart the patrol.
    delete note.scout;
    const scout = mission?.scout || plan.firstScout;
    if (scout) {
      const order = commands.findLast((a) => a.id === scout.id && a.op !== 'scan');
      const op = order?.op ?? scout.order;
      if (['push', 'move'].includes(op)) {
        const p = order ?? at(scout);
        note.scout = { x: Math.round(p.x), y: Math.round(p.y) };
      }
    }
    if (mission) note.mission = mission.intent;
    const r = plan.response;
    if (r.witness && !allIn) {
      const { type, source, side, level, x, y, at, until, kind, band, count } = r.witness;
      note.intel = {
        type,
        source,
        side,
        level,
        x,
        y,
        at,
        until,
        action: r.action,
        ...(kind && { kind }),
        ...(band && { band }),
        ...(count && { count }),
      };
    }
    onDecision?.({ ...note, tick, team });
    // Notes ride an accepted order, never an extra no-op or a hidden info
    // request. The controller can remain completely silent for an interval.
    if (
      commands.length &&
      (!published ||
        note.mode !== published.mode ||
        note.reason !== published.reason ||
        note.opening !== published.opening ||
        note.intel?.type !== published.type ||
        note.intel?.level !== published.level ||
        note.mission !== published.mission ||
        tick - published.tick >= 10 * start.hz)
    ) {
      commands[0].decision = note;
      published = {
        mode: note.mode,
        reason: note.reason,
        opening: note.opening,
        tick,
        type: note.intel?.type,
        level: note.intel?.level,
        mission: note.mission,
      };
    }
    return commands.slice(0, 64);
  };
}
