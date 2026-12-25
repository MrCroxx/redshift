import { campaign } from './campaign.js';
import { assignBuilders } from './foundations.js';
import { expedition } from './expedition.js';
import { crews } from './crews.js';
import { bearing, combat, dist, field, radius, range, step } from './field.js';
import { tactics } from './tactics.js';

function remember(force, prior) {
  const states = new Map();
  for (const u of force) {
    const m = prior.get(u.id) || {
      stuck: 0,
      fallUntil: 0,
      coverUntil: 0,
      yieldUntil: 0,
      packed: -Infinity,
    };
    const before = m.previous;
    m.loss = before ? Math.max(0, before.hp - u.hp) : 0;
    m.moved = before ? dist(u, before) : 0;
    const stalled =
      before &&
      m.moved < 0.75 &&
      ['move', 'push', 'focus'].includes(u.order) &&
      u.cd === 0 &&
      before.cd <= 10 &&
      dist(u, { x: u.gx, y: u.gy }) > 1.15;
    m.stuck = stalled ? m.stuck + 1 : 0;
    m.previous = u;
    states.set(u.id, m);
  }

  return states;
}

// Each controller belongs to one team in one game. Only the observation
// stream crosses this boundary, both in the browser and in a JSONL process.
export function createPolicy(style, { micro = true } = {}) {
  const heavy = style === 'foundry';
  let theatre, map, costs, states, raiders, attack, evacuating, front, sortieAt, launches;
  function support(view, board, threats, mirror, send) {
    const { own, enemies, tick } = view;
    const of = (kind) => own.filter((u) => u.kind === kind);
    const home = of('hq')[0],
      trucks = of('truck').filter((t) => t.order !== 'build' && !t.station && !t.refit && !t.deploy),
      factories = of('factory');
    // Deduct purchases locally before assigning the remaining budget. A truck being sent to a wreck
    // competes with the production queue for the same stock of materials.
    let { materials, precision } = view;
    let capacity =
      55 -
      own.reduce(
        (n, u) =>
          n +
          u.queue.length +
          Number(!!radius(u) || u.kind === 'drone') +
          Number(u.order === 'leave' || !!u.service),
        0,
      );
    function buy(u, kind) {
      const [m, p] = costs[kind];
      if (materials < m || precision < p || capacity <= 0) return false;
      send(u, 'train', { kind });
      materials -= m;
      precision -= p;
      capacity--;
      return true;
    }
    if (!factories.length && materials >= costs.factory[0] && precision >= costs.factory[1]) {
      // Prefer the forward apron. Reserve a second site for a rebuild
      // if a returning column or a disabled hull occupies the first one.
      const site = [
        [12, 21],
        [11, 24],
        [7, 26],
        [3, 24],
        [11, 18],
      ]
        .map(([x, y]) => mirror(x, y))
        .find(
          (p) =>
            board.clear(p, p, 1.49) &&
            (!front || front.surveyed(view.fog, p, 1)) &&
            ![...own, ...enemies].some(
              (u) => radius(u) && Math.max(Math.abs(p.x - u.x), Math.abs(p.y - u.y)) < 1.5 + radius(u),
            ),
        );
      if (site) {
        send(home, 'build', { kind: 'factory', ...site });
        materials -= costs.factory[0];
        precision -= costs.factory[1];
      }
    }
    const canMine = view.deposits.some((d) => d.remaining !== 0);
    if (
      !front &&
      canMine &&
      !home.queue.length &&
      trucks.length < 3 &&
      (!trucks.length || factories.length || materials >= costs.truck[0] + costs.factory[0])
    ) {
      const enqueued = buy(home, 'truck');
      // Passive income reaches the cost of a guard before it reaches the
      // cost of a truck. When safe, break that loop after losing all miners.
      if (!enqueued && !trucks.length && !threats.length) return;
    }
    for (const id of evacuating.keys()) if (!trucks.some((u) => u.id === id)) evacuating.delete(id);
    // An empty truck cannot shoot back. Preserve loaded deliveries and
    // interrupted repair kits, and resume work only once the raid has passed.
    for (const u of trucks) {
      const exposed = threats.some((e) => board.inRange(e, u, e, 1.2));
      if (exposed && u.order === 'mine' && !u.cargo && dist(home, u) > 3.5) {
        const p = step(home, bearing(home, u), 3.05);
        send(u, 'move', { ...p, intent: 'evacuate' });
        evacuating.set(u.id, tick + 30);
      } else if (evacuating.has(u.id) && tick >= evacuating.get(u.id)) {
        if (exposed && tick - evacuating.get(u.id) < 40) continue;
        send(u, 'mine');
        evacuating.delete(u.id);
      }
    }
    if (!trucks.some((u) => u.order === 'repair')) {
      let job,
        best = Infinity;
      for (const wreck of of('tank').filter((v) => v.down && dist(home, v) < 13)) {
        if (enemies.some((e) => !e.down && range(e) && dist(e, wreck) < range(e) - 0.6)) continue;
        for (const u of trucks) {
          if (evacuating.has(u.id) || u.order !== 'mine' || (!u.kit && materials < 24)) continue;
          const value = dist(u, wreck) + (u.cargo ? 1.7 : 0) - (u.kit ? 3 : 0);
          if (value < best) {
            job = { u, wreck };
            best = value;
          }
        }
      }
      if (job) {
        send(job.u, 'repair', { target: job.wreck.id });
        if (!job.u.kit) materials -= 24;
      }
    }
    if (front) {
      front.logistics(view, board, threats, home, send, {
        canBoth: (a, b) =>
          materials >= costs[a][0] + costs[b][0] && precision >= costs[a][1] + costs[b][1],
        can: (k) => materials >= costs[k][0] && precision >= costs[k][1],
        rare: (k) => precision >= costs[k][1],
        pay(k) {
          materials -= costs[k][0];
          precision -= costs[k][1];
        },
        buy,
      });
      return;
    }
    const tanks = of('tank'),
      guards = of('guard').length;
    // After losing the last gun, the cheaper guard can otherwise consume
    // each new delivery forever. Keep a screen and save for replacement armour.
    const replaceArmour =
      guards > 0 &&
      !threats.length &&
      precision >= costs.tank[1] &&
      !tanks.some((u) => !u.down) &&
      !factories.some((f) => f.queue.includes('tank'));
    for (const f of factories)
      if (!f.build && !f.queue.length) {
        if (replaceArmour) {
          buy(f, 'tank');
          break;
        }
        if (!of('drone').length && guards && tanks.length && !threats.length && buy(f, 'drone')) break;
        const tank = heavy ? tanks.length <= guards : guards > tanks.length * 2;
        if (!tank || !buy(f, 'tank')) buy(f, 'guard');
      }
  }

  function scout({ own, tick, contacts, enemies }, board, mirror, send) {
    const of = (kind) => own.filter((u) => u.kind === kind);
    // Direct scouts to uncertain contacts. Only a sighting permits focus fire.
    if (!front)
      for (const d of of('drone')) {
        // One patrol covers the outer apron. The opposing drone crosses
        // the mineral approach and mimics a motor beyond optical range.
        if (!launches.has(d.id)) {
          launches.set(d.id, tick);
          send(d, 'move', heavy ? mirror(14.5, 22.5) : mirror(42.5, 24.7));
        }
        if (!heavy && tick - launches.get(d.id) === 70 && !d.recovery) send(d, 'mimic');
        const echo = contacts.find((c) => c.at === tick && c.channel === 'ground' && dist(c, d) < 14);
        if (heavy && echo && !d.recovery) send(d, 'scan');
        const vehicle = contacts.find(
          (c) => c.at === tick && c.channel === 'scan' && c.band === 'vehicle',
        );
        if (heavy && vehicle) send(d, 'move', { x: vehicle.x, y: vehicle.y });
      }
    const flank = own.filter((u) => combat(u) && raiders.has(u.id));
    if (!flank.length) return;
    const elapsed = tick - sortieAt;
    if (front)
      return front.raid({ elapsed, enemies }, flank, states, board, (id) => raiders.delete(id), send);
    for (const u of flank) {
      const ore = mirror(52, 23);
      if (
        elapsed >= 260 ||
        states.get(u.id).loss > 0 ||
        enemies.some((e) => (e.kind === 'truck' || e.kind === 'factory') && board.inRange(u, e))
      ) {
        if (u.silent) send(u, 'normal');
        send(u, 'push', ore);
        raiders.delete(u.id);
      } else if (!elapsed) send(u, 'move', mirror(28, 30));
      else if (elapsed >= 90 && !u.silent) {
        send(u, 'silent');
        send(u, 'move', ore);
      }
    }
  }

  return function decide(view) {
    if (!view.tick) {
      theatre = view.setup ? campaign(view, style, micro, remember) : null;
      front = view.setup && view.setup.factions.length === 2 ? expedition(view, heavy) : null;
    }
    if (theatre?.track(view)) return theatre.decide(view);
    if (front) view = front.stats(view);
    const { team, tick, own, enemies } = view;
    const of = (kind) => own.filter((u) => u.kind === kind);
    const home = of('hq')[0];
    if (!home) return [];
    if (tick === 0) {
      map = view.map;
      costs = view.costs;
      states = new Map();
      evacuating = new Map();
      raiders = new Set();
      sortieAt = null;
      launches = new Map();
      attack = false;
    }
    const board = field(map, view);
    const mirror = (x, y) => (team ? { x: map.width - 1 - x, y: map.height - 1 - y } : { x, y });
    const [x, y] = map.bases[1 - team],
      enemyHQ = { x, y };
    const out = [];
    const send = (u, op, args = {}) => out.push({ id: u.id, op, ...args });
    if (front && view.faction === 'shell') crews({ ...view, map }, board, home, raiders, send);
    const force = own.filter(combat),
      trucks = of('truck'),
      factories = of('factory');
    states = remember(force, states);

    // Limit the response to the nearest defenders needed for this raid.
    const assets = [...factories, ...trucks].filter((v) => dist(home, v) < 12);
    const threats = enemies.filter(
      (e) => combat(e) && (dist(home, e) < 11 || assets.some((v) => dist(v, e) < 7.5)),
    );
    // Assign the first trained escort to the flank only if home is safe.
    // Measure infiltration from deployment, not the match clock.
    if (!heavy && !attack && !threats.length && sortieAt == null) {
      const scout = force.find((u) => u.kind === 'guard');
      if (scout) {
        sortieAt = tick;
        raiders.add(scout.id);
      }
    }
    const army = force.filter((u) => !raiders.has(u.id));
    const closest = (u) => Math.min(...threats.map((e) => dist(u, e)));
    const defense = new Set(
      threats.length
        ? army
            .filter((u) => closest(u) < 14)
            .sort((a, b) => closest(a) - closest(b))
            .slice(0, threats.length + 2)
        : [],
    );
    if (
      !attack &&
      (threats.length ||
        (front
          ? front.ready(
              view,
              army,
              force.filter((u) => raiders.has(u.id)),
            )
          : tick >= 650 || (army.length >= (heavy ? 5 : 3) && army.some((u) => u.kind === 'tank'))))
    )
      attack = true;

    support(view, board, threats, mirror, send);
    scout(view, board, mirror, send);
    const alert = front?.collect(view, board, home, send);

    // For controlled scrimmages, leave the same opening, production and
    // front assignment intact while delegating all combat to the engine.
    const available = micro ? tactics(view, board, states, army, home, send) : army;
    if (front && micro) front.station(view, board, available, states, home, defense, attack, alert, send);
    if (front && micro && attack) front.advance(view, board, available, states, army, defense, send);
    for (const u of available) {
      const m = states.get(u.id);
      if (m.coverUntil > tick) {
        if (u.order !== 'idle' && u.order !== 'move') send(u, 'stop');
        continue;
      }
      if (!attack) continue;
      const defend = defense.has(u);
      const objective = defend ? threats.reduce((a, b) => (dist(u, a) <= dist(u, b) ? a : b)) : enemyHQ;
      // Attack a frontage instead of assigning every unit to the same
      // blocked HQ centre. Existing orders survive small shifts of the line.
      const angle = bearing(objective, home);
      const slot = front ? Math.ceil(u.id / 2) : u.id;
      const offset = ((slot % 5) - 2) * 0.29;
      let goal = defend
        ? { x: objective.x, y: objective.y }
        : step(objective, angle + offset, front ? range(u) - 0.55 : u.kind === 'tank' ? 4.9 : 3.6);
      if (!board.clear(goal, goal, radius(u))) goal = { x: objective.x, y: objective.y };
      if (
        u.order === 'push' &&
        m.defend === defend &&
        dist(goal, { x: u.gx, y: u.gy }) < (defend ? 2.5 : 0.6)
      )
        continue;
      if (u.order === 'move' && m.moving === 'bypass' && m.moved > 0.8 && m.yieldUntil >= tick + 20)
        continue;
      if (u.order === 'idle' && dist(goal, u) < 0.4) continue;
      send(u, 'push', goal);
      m.defend = defend;
    }
    return assignBuilders(view, out).slice(0, 64);
  };
}
