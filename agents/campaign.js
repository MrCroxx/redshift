import { mobile, specialty, upgraded } from '../roster.js';
import { bearing, combat, dist, field, large, radius, range, step } from './field.js';
import { tactics } from './tactics.js';
import { crews } from './crews.js';
import {
  at,
  near,
  readyWorker,
  point,
  foundationPlanner,
  expansionSites,
  safeApproach,
} from './foundations.js';

// A campaign begins at turn one in the caldera, or once a duel leaves
// its opening. This file only sees the ordinary controller protocol.
export function campaign(start, style, micro, remember) {
  const { team, faction, map, roster, projects, limit } = start;
  const full = map.bases.length === 3,
    heavy = style === 'foundry';
  const human = faction === 'human',
    shell = faction === 'shell',
    array = faction === 'array';
  const native = specialty[faction],
    rules = roster[faction];
  const bases = map.bases.map(point),
    origin = bases[team];
  const mid = full ? { x: 30, y: 23.3 } : { x: 29.5, y: 18.5 };
  const factory = full
    ? point(
        [
          [20, 30],
          [40, 30],
          [30, 13],
        ][team],
      )
    : step(origin, bearing(origin, mid), 5);
  const anchorages = expansionSites(map, team, start.deposits);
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
  for (const [i, p] of bases.entries())
    if (i !== team) hostiles.set(key(p), { ...p, team: i, kind: 'hq', known: false });
  let engaged = full,
    states = new Map(),
    objective,
    committed = 0,
    pioneer,
    salvager,
    relay;
  let seeded = 0,
    lastExpansion = -300,
    nextScout = 0;
  function track(view) {
    for (const d of view.deposits) if (d.remaining != null) supply.set(key(d), d.remaining);
    for (const [i, p] of hostiles) {
      if (view.fog[i] === 2 || view.active?.[p.team] === false) hostiles.delete(i);
    }
    for (const e of view.enemies) {
      if (large(e)) hostiles.set(key(e), { ...e, team: e.team ?? 1 - team, known: true });
      if (combat(e)) for (const p of anchorages) if (dist(e, p) < 8) unsafe.set(key(p), view.tick + 260);
    }
    for (const p of targetBelts) if (view.fog[key(p)] === 2) meetings.set(key(p), view.tick);
    engaged ||=
      !view.own.some((u) => u.kind === 'hq' && dist(u, origin) < 0.1) ||
      !hostiles.has(key(bases[1 - team])) ||
      (view.tick >= 670 &&
        view.own.filter(combat).length >= 3 &&
        view.own.filter((u) => u.kind === 'truck').length >= 2) ||
      (view.tick >= 1050 && view.own.some((u) => u.kind === 'factory')) ||
      view.own.some(
        (u) => u.build && !u.growing && !view.own.some((v) => v.order === 'build' && v.site === u.id),
      );
    return engaged;
  }
  function decide(observation) {
    if (observation.active?.[team] === false) return [];
    const annotate = (u) => ({
      ...u,
      stats: upgraded(
        roster[u.faction][u.kind],
        u.kind,
        u.faction,
        u.team === team ? observation.tech : [],
      ),
    });
    const view = {
      ...observation,
      map,
      own: observation.own.map(annotate),
      enemies: observation.enemies.map(annotate),
    };
    const { tick, own, enemies, tech, contacts } = view;
    const of = (k) => own.filter((u) => u.kind === k),
      board = field(map, view);
    const bases = of('hq'),
      factories = of('factory'),
      trucks = of('truck');
    const home =
      bases.find((u) => !u.build) || bases[0] || factories[0] || near(origin, trucks) || origin;
    const armed = enemies.filter(combat);
    const sites = [...bases, ...factories];
    const threats = armed.filter(
      (e) =>
        sites.some((h) => dist(e, h) < 9.4) || trucks.some((u) => u.order === 'mine' && dist(e, u) < 5),
    );
    const emergency = armed.some((e) => dist(e, home) < 8.3);
    const commands = [];
    const used = new Set();
    const send = (u, op, args = {}) => {
      if (!u?.id) return;
      used.add(u.id);
      commands.push({ id: u.id, op, ...args });
    };
    if (shell) crews(view, board, home, new Set(), send);
    const force = own.filter(combat);
    const queued = own.flatMap((u) => u.queue);
    const has = (k) => of(k).length + queued.filter((q) => q === k).length;
    const count = (k) => of(k).length + trucks.filter((u) => !u.site && u.blueprint === k).length;
    const { site, clear, rescueApproach } = foundationPlanner(map, view, board);
    let budget = view.materials,
      fine = view.precision,
      slots =
        55 -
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
      send(f, 'train', { kind: k });
      pay(rules[k]);
      slots--;
      return true;
    }
    const depots = own.filter(
      (u) => !u.build && (u.kind === 'hq' || (u.kind === 'beacon' && u.sources[0])),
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
    function build(kind, goal, worker, reach = 5) {
      if (built || !can(rules[kind])) return false;
      const p = site(kind, goal, reach);
      if (!p) return false;
      const u = worker || near(p, available());
      if (!u) return false;
      send(u, 'build', { kind, ...p });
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
    const targetWorkers = Math.min(
      mines.length,
      (tick < 160 ? 4 : tick < 410 ? 5 : 6) + (array ? 1 : 0) + Math.max(0, count('hq') - 1) * 2,
    );
    if (
      baseFree.length &&
      canMine &&
      has('truck') < targetWorkers &&
      (!emergency || paying.length < 2) &&
      (!paying.length || !tick || tick >= 175 || budget >= 100) &&
      (paying.length < 3 || force.length || built || !tick)
    )
      train(baseFree.at(-1), 'truck');
    // Save resources for a first combatant, or for a lost mineral line.
    const reserve = !paying.length && !has('truck') && canMine && !emergency ? 50 : 0;
    const comfortable = force.length >= 3 && !emergency && workers.length >= 3;
    const lab = of('lab').find((u) => !u.build);
    const next = heritage.find((k) => !tech.includes(k));
    const pursue = next && tick + projects[next].time + 95 < limit && !of('lab').some((u) => u.project);
    if (
      lab &&
      pursue &&
      (comfortable || (force.length >= 2 && budget > 145) || budget > 220) &&
      can(projects[next], force.length < 4 ? 45 : 0)
    ) {
      send(lab, 'research', { tech: next });
      pay(projects[next]);
    }
    const direction = bearing(home, mid);
    if (
      !count('lab') &&
      tick >= 370 &&
      !emergency &&
      (comfortable || budget >= 170) &&
      pursue &&
      can(rules.lab)
    )
      build('lab', step(home, direction + (team === 1 ? -1 : 1) * 1.33, 4.8));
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
      !pioneer &&
      tick >= 520 &&
      tick < limit - 650 &&
      comfortable &&
      tick - lastExpansion > 425 &&
      count('hq') < (tick > 1860 ? 3 : 2) &&
      !bases.some((b) => b.build) &&
      options.length > 0 &&
      (count('lab') || tick >= 950);
    if (expand && budget >= (shell ? 85 : 120)) {
      const goal = options[0],
        u = near(goal, available());
      if (u) {
        pioneer = { id: u.id, goal, start: tick };
        const to =
          shell && board.clear(goal, goal, radius(u)) ? goal : safeApproach(home, goal, board, u);
        send(u, 'move', { ...to, intent: 'survey' });
      }
    }
    // Physical logistics. Each job ties up one otherwise useful hauler.
    if (array) {
      const link = trucks.find((u) => u.order === 'link');
      if (!link && barracks.length && paying.length >= 4 && (force.length >= 2 || budget >= 90)) {
        const u = near(barracks[0], available());
        if (u) send(u, 'link', { target: barracks[0].id, intent: 'accelerate' });
      } else if (link && paying.length < 2) send(link, 'mine', { intent: 'restore-income' });
      if (!relay && tick >= 340 && paying.length >= 4 && count('beacon')) {
        const goal = step(home, direction - 0.78, 6.9);
        const u = near(goal, available());
        if (u && board.clear(goal, goal, radius(u))) {
          relay = { id: u.id, goal };
          send(u, 'move', { ...goal, intent: 'baseline' });
        }
      } else if (relay) {
        const u = trucks.find((u) => u.id === relay.id);
        if (!u || (!count('beacon') && !u.station)) relay = null;
        else if (!u.deploy) {
          if (u.station && (!count('beacon') || !bases.length || paying.length < 2)) {
            send(u, 'deploy', { intent: 'fold' });
            relay = null;
          } else if (!u.station && (dist(u, relay.goal) < 1.1 || u.still > 30))
            send(u, 'deploy', { intent: 'anchor' });
        }
      }
    }
    if (
      shell &&
      !has('warden') &&
      !trucks.some((u) => u.refit) &&
      paying.length >= 3 &&
      can(rules.warden) &&
      force.length &&
      !pioneer
    ) {
      const u = near(home, available());
      if (u) {
        send(u, 'refit', { intent: 'arm' });
        pay(rules.warden);
      }
    }
    if (human) {
      const wreck = of('tank').find((u) => u.down && !armed.some((e) => board.inRange(e, u, e, 0.4)));
      if (wreck && budget >= 24 && !trucks.some((u) => u.order === 'repair')) {
        const u = near(wreck, available());
        if (u && dist(u, wreck) < 17) {
          send(u, 'repair', { target: wreck.id });
          budget -= 24;
        }
      }
      if (salvager) {
        const u = trucks.find((v) => v.id === salvager.id);
        if (!u || u.cargo || tick - salvager.start > 150) {
          if (u && !u.cargo) send(u, 'mine', { intent: 'restore-income' });
          salvager = null;
        } else if (u.order !== 'salvage' && (dist(u, salvager.p) < 1.7 || u.still > 20))
          send(u, 'salvage', { intent: 'recover' });
      } else if (paying.length >= 4 && armed.length && force.length >= 3 && !emergency) {
        const point = near(home, armed),
          front = near(point, force);
        const p = step(front, bearing(front, home), 2.3);
        const u = near(p, available());
        if (u && dist(u, p) < 18 && dist(front, point) < 7 && board.clear(p, p, radius(u))) {
          send(u, 'move', { ...p, intent: 'scrap' });
          salvager = { id: u.id, p, start: tick };
        }
      }
    }
    if (!count(native.post) && force.length >= 2 && can(rules[native.post]) && !emergency)
      build(native.post, step(home, direction - (array ? 0.5 : 0.23), 7.2));
    if (
      !count(native.support) &&
      force.length >= 3 &&
      (count('lab') || shell) &&
      !emergency &&
      can(rules[native.support])
    )
      build(native.support, step(home, direction + 0.45, 6));
    const defend = near(home, threats);
    if (!count('turret') && ((defend && budget >= 95) || (bases.length > 1 && budget > 150))) {
      const base = defend ? near(defend, bases) || home : bases.at(-1);
      build('turret', step(base, bearing(base, defend || mid), 4.6));
    }
    if (
      !built &&
      factories.length === 1 &&
      budget >= 205 &&
      force.length >= 4 &&
      count('hq') > 0 &&
      !pioneer
    )
      build('factory', step(bases.at(-1) || home, direction + 0.8, 4.6));
    // Save for a meaningful purchase rather than spending each deposit
    // on a single escort. Release that saving when the apron is threatened.
    const hold = emergency
      ? 0
      : Math.max(
          reserve,
          pioneer
            ? shell
              ? 105
              : 165
            : expand
              ? 130
              : comfortable && pursue && lab && fine >= projects[next].rare
                ? projects[next].price
                : comfortable && !count('lab') && tick >= 370 && pursue && fine >= rules.lab.rare
                  ? rules.lab.price
                  : 0,
        );
    // Save scarce components while the research team is ready. Recruit
    // basic escorts if the line would otherwise consume the whole reserve.
    const earmark =
      lab && pursue && !emergency && !used.has(lab.id) && force.length >= 2 ? projects[next].rare : 0;
    const line = [
      'guard',
      native.fighter,
      'tank',
      'guard',
      native.observer,
      'tank',
      'drone',
      'guard',
      native.fighter,
      'tank',
    ];
    for (const f of barracks) {
      if (f.queue.length >= (shell ? 2 : 1) || slots <= 0) continue;
      const target =
        force.length >= 3 && !has(native.observer)
          ? native.observer
          : (force.length >= 4 || (array && force.length >= 2 && has('lance'))) && !has('drone')
            ? 'drone'
            : !has('guard')
              ? 'guard'
              : !has(native.fighter)
                ? native.fighter
                : !has('tank')
                  ? 'tank'
                  : line[seeded % line.length];
      const k =
        fine - earmark < rules[target].rare || (emergency && budget < rules[target].price)
          ? 'guard'
          : target;
      if (can(rules[k], hold) && train(f, k)) seeded++;
    }
    // Use actual apron distances, remembered depletion and dangerous
    // approaches to switch a hauler to a free, higher-throughput ore face.
    const claimed = new Set(trucks.filter((u) => u.order === 'mine').map((u) => key(at(u))));
    const efficiency = (d) => {
      const depot = near(d, depots);
      if (!depot || armed.some((e) => board.inRange(e, d, e, 1.6))) return 0;
      return (
        (d.capacity > 240 ? 30 : 20) / (3.6 + (2 * Math.max(1, dist(d, depot) - 3)) / rules.truck.speed)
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
      if (u.order === 'mine' && u.cargo) continue;
      const e = armed.find((e) => board.inRange(e, u, e, 1.1));
      if (e && depots.length && dist(u, near(u, depots)) > 3) {
        const b = near(u, depots),
          p = step(b, bearing(b, e) + 1.3, 3.15);
        if (board.clear(p, p, radius(u))) send(u, 'move', { ...p, intent: 'evacuate' });
        continue;
      }
      if (u.cargo || !depots.length || (u.order === 'mine' && u.work)) continue;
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
    const army = near(mid, force) || home;
    const active = [...hostiles.values()];
    const still = objective && hostiles.get(key(objective));
    if (!still || tick >= committed) {
      const score = (e) =>
        dist(army, e) +
        (e.kind === 'factory' ? -3 : 0) +
        (e.known ? -3 : 0) +
        (e.team === (team + 1) % map.bases.length ? -1.2 : 0) +
        (e.hp ? (e.hp / e.max) * 3 : 0);
      objective = active.sort((a, b) => score(a) - score(b))[0];
      committed = tick + 210;
    } else objective = still;
    const patrol = targetBelts
      .slice()
      .sort(
        (a, b) =>
          (meetings.get(key(a)) ?? -1) - (meetings.get(key(b)) ?? -1) || dist(a, army) - dist(b, army),
      )[0];
    const search = contacts.find((c) => c.at === tick && c.channel !== 'emission' && c.band !== 'air');
    const target = objective || search || patrol || mid;
    const opening = full && tick < (heavy ? 610 : 560);
    const push = opening ? mid : target;
    const observer = of(native.observer);
    for (const u of [...observer, ...of('drone')]) {
      if (u.deploy) continue;
      const air = u.kind === 'drone';
      const center = air && (!objective || (tick > 1480 && objective.known)) ? patrol : push;
      const screen = near(center, force) || home;
      const gun =
        array &&
        air &&
        near(
          screen,
          force.filter((v) => ['tank', 'lance'].includes(v.kind)),
        );
      const p =
        gun && armed.length
          ? step(gun, bearing(gun, home), 1.65)
          : air
            ? step(center, bearing(center, home), 3.7)
            : step(screen, bearing(screen, home) + (team % 2 ? 0.48 : -0.48), 2.6);
      const goal = {
        x: Math.max(0.6, Math.min(map.width - 1.6, p.x)),
        y: Math.max(0.6, Math.min(map.height - 1.6, p.y)),
      };
      if (u.station) {
        if (dist(u, screen) > 9 || armed.some((e) => dist(e, u) < 4.25))
          send(u, 'deploy', { intent: 'fold' });
        else if (!u.recovery && tick >= nextScout) {
          send(u, 'scan');
          nextScout = tick + 40;
        }
      } else if (u.kind === 'fan' && dist(u, goal) < 2.1 && dist(u, push) < 15)
        send(u, 'deploy', { intent: 'anchor' });
      else {
        if (air && !u.recovery && contacts.some((c) => dist(c, u) < 12)) send(u, 'scan');
        if (dist(u, goal) > 1.6 && (u.order !== 'move' || dist(goal, at(u)) > 2.4)) send(u, 'move', goal);
      }
    }
    for (const p of of('prism')) if (!p.build && !p.recovery && contacts.length) send(p, 'scan');
    states = remember(force, states);
    const free = micro
      ? tactics(view, board, states, force, home, send)
      : force.filter((u) => !u.deploy && !u.siege);
    const defenders = new Set(
      threats.length
        ? [...free]
            .sort((a, b) => dist(a, near(a, threats)) - dist(b, near(b, threats)))
            .slice(0, emergency ? threats.length + 2 : threats.length)
        : [],
    );
    for (const u of free) {
      const m = states.get(u.id);
      if (
        m.coverUntil > tick ||
        (u.order === 'move' && m.moving === 'bypass' && m.moved > 0.8 && m.yieldUntil >= tick + 20)
      )
        continue;
      const defend = defenders.has(u);
      const t = defend ? near(u, threats) : push;
      const offset = ((Math.floor(u.id / map.bases.length) % 5) - 2) * 0.3;
      const distance = defend
        ? 0.1
        : opening
          ? range(u) > 5
            ? 3.25
            : 1.1
          : large(t)
            ? Math.max(1.65, range(u) - 0.9)
            : 0.4;
      let p = step(t, bearing(t, home) + offset, distance);
      if (!board.clear(p, p, radius(u)) || m.stuck >= 3) p = { x: t.x, y: t.y };
      if ((u.order === 'push' && dist(p, at(u)) < 1.3) || (u.order === 'idle' && dist(p, u) < 0.49))
        continue;
      send(u, 'push', { x: p.x, y: p.y, intent: defend ? 'intercept' : opening ? 'ridge' : 'advance' });
    }
    return commands.slice(0, 64);
  }
  return { track, decide };
}
