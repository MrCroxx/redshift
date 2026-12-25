import { upgraded, specialty, observer, supportsAir } from '../roster.js';
import { combat, dist, bearing, step, radius, range } from './field.js';
import { scanRadius, radarRadius } from '../sensors.js';
import { channel, propagation, signature, acoustics } from '../acoustics.js';
import { evidence } from '../evidence.js';

// Per-controller memory. Inputs are public terrain, rules, prior orders and
// their own view. A contact marks a search area, never a legal target id.
export function expedition(start, heavy) {
  const { map, roster, faction, team } = start;
  const { width, height, terrain } = map;
  const native = specialty[faction];
  const mid = (height - 1) / 2;
  const launches = new Map();
  const human = faction === 'human',
    shell = faction === 'shell',
    array = faction === 'array';
  const mirror = (x, y) => (team ? { x: width - 1 - x, y: height - 1 - y } : { x, y });
  const cell = (p) => Math.round(p.x) + width * Math.round(p.y);
  const plateau = Array.from(terrain, (t, i) =>
    t === 2 ? { x: i % width, y: Math.floor(i / width) } : null,
  ).filter(Boolean);
  const near = (p, list) => list.reduce((a, b) => (!a || dist(p, a) > dist(p, b) ? b : a), null);
  // Sample the centres of open passes on the public terrain. Propagation is
  // reciprocal: solve once from each pass, then score many possible posts.
  const medium = channel(native.post);
  const rock = medium && propagation(terrain, width);
  const passes = [];
  for (const x of [width / 2 - 6, width / 2, width / 2 + 6]) {
    let start = 0;
    for (let y = 0; y <= height; y++) {
      const m = terrain[cell(mirror(x, y))];
      if (y < height && (m === 0 || m === 2)) continue;
      if (y - start >= 3) {
        const target = mirror(x, Math.floor((start + y - 1) / 2));
        passes.push({ target, field: medium && rock.field(medium, target) });
      }
      start = y + 1;
    }
  }
  function valueOfSite(p, board, kind, fixed) {
    const threshold = medium
      ? acoustics[medium][kind] * 100 * signature.heavy[medium]
      : radarRadius({ kind, station: kind === 'fan' });
    let value = 0;
    for (const { target, field } of passes) {
      const loss = medium ? field[cell(p)] : board.clear(p, target, 0) ? dist(p, target) : Infinity;
      if (loss > threshold) continue;
      value += 0.6 + 0.45 * (1 - loss / threshold);
      // A second separated receiver can resolve weight as well as presence.
      if (
        fixed &&
        dist(p, fixed) >= 3 &&
        (medium
          ? field[cell(fixed)] <= acoustics[medium][fixed.kind] * 100 * signature.heavy[medium]
          : dist(fixed, target) <= radarRadius(fixed) && board.clear(fixed, target, 0))
      )
        value += 0.57;
    }
    return value;
  }
  const missing = new Map();
  const reserves = new Map();
  let mobilePost = 0,
    baseline,
    converted = -Infinity,
    guardMine = 0,
    lastGun = -Infinity,
    lastSearch = -Infinity;
  function stats(view) {
    // Don't mutate the observation kept by the replay.
    const annotate = (u) => ({
      ...u,
      stats: upgraded(roster[u.faction][u.kind], u.kind, u.faction, u.team === team ? view.tech : []),
    });
    return { ...view, own: view.own.map(annotate), enemies: view.enemies.map(annotate) };
  }

  function surveyed(fog, p, radius = 0) {
    const r = radius + 1;
    for (let y = Math.max(0, p.y - r); y <= Math.min(height - 1, p.y + r); y++)
      for (let x = Math.max(0, p.x - r); x <= Math.min(width - 1, p.x + r); x++) {
        const i = x + y * width;
        if ((terrain[i] === 0 || terrain[i] === 2) && fog[i] !== 2) return false;
      }
    return true;
  }

  function choosePost(view, board, goal, home, kind) {
    const { own, enemies, fog } = view;
    const bases = own.filter((u) => !u.build && ['hq', 'factory'].includes(u.kind));
    const obstacles = [...own, ...enemies].filter((u) => u.kind !== 'drone');
    let best,
      score = Infinity;
    for (let i = 0; i < terrain.length; i++) {
      if (fog[i] !== 2 || (terrain[i] !== 0 && terrain[i] !== 2)) continue;
      const p = { x: i % width, y: Math.floor(i / width) };
      if (
        dist(p, goal) > 6 ||
        dist(home, p) < 3.5 ||
        !bases.some((b) => dist(b, p) <= 9.5) ||
        !board.clear(p, p, 0.49) ||
        !surveyed(fog, p)
      )
        continue;
      if (obstacles.some((u) => Math.max(Math.abs(p.x - u.x), Math.abs(p.y - u.y)) < 0.55 + radius(u)))
        continue;
      if (
        kind === 'turret' &&
        (view.deposits.some((d) => dist(p, d) < 2.25) || !board.clear(p, goal, 0) || dist(p, goal) > 4.25)
      )
        continue;
      // Keep the factory apron and main road clear even when unoccupied.
      if (
        bases.some((u) => dist(u, p) < 3.8) ||
        enemies.some((e) => range(e) && dist(e, p) < range(e) + 1)
      )
        continue;
      const reach = kind === native.post ? valueOfSite(p, board, kind) : 0;
      const value =
        dist(p, goal) - reach - (terrain[i] === 2 ? 2.1 : 0) + (Math.abs(p.y - mid) < 1 ? 1.3 : 0);
      if (value < score) {
        best = p;
        score = value;
      }
    }
    return best;
  }

  function logistics(view, board, threats, home, send, bank) {
    const { own, tick, enemies, contacts } = view;
    const of = (k) => own.filter((v) => v.kind === k);
    const factories = of('factory').filter((f) => !f.build);
    const trucks = of('truck').filter((u) => u.order !== 'build' && !u.refit && !u.station && !u.deploy);
    const miners = trucks.filter((t) => t.order === 'mine');
    const active = own.filter(combat);
    for (const kind of [native.post, native.support, native.fighter, native.observer, 'drone']) {
      if (of(kind).length) missing.delete(kind);
      else if (!missing.has(kind)) missing.set(kind, tick);
    }

    const newThreat = contacts.some(
      (c) => c.at === tick && c.channel !== 'emission' && dist(c, home) < 14,
    );
    const post = !of(native.post).length,
      support = !of(native.support).length;
    // Remember exhausted seams after they fall back into fog. A hauler
    // must have time to repay its cost before the match limit. In particular,
    // a 45-material guard must not consume the last five units of savings.
    const payback = Math.ceil(roster[faction].truck.price / start.mining.payload);
    const candidates = view.deposits.filter((d) => {
      if (d.remaining != null) reserves.set(cell(d), d.remaining);
      const r = dist(d, home);
      const haul =
        start.mining.cut + start.mining.unload + (2 * r * start.hz) / roster[faction].truck.speed;
      return (
        r <= 21 &&
        (reserves.get(cell(d)) ?? d.capacity) > 0 &&
        tick + roster[faction].truck.time + haul * payback < start.limit &&
        !enemies.some((e) => combat(e) && board.inRange(e, d, e, 1.8))
      );
    });
    const canPay =
      candidates.reduce((ore, d) => ore + (reserves.get(cell(d)) ?? d.capacity), 0) >=
      (trucks.length + 1) * roster[faction].truck.price;
    const recover =
      canPay &&
      candidates.length > trucks.length &&
      !home.queue.length &&
      !threats.length &&
      (!trucks.length || (trucks.length < 2 && tick >= 850));
    if (recover && !bank.buy(home, 'truck')) return;
    if (!factories.length) return;
    // A forward listening site first. Replace lost sites only when defensible.
    let built = false;
    if (
      ((post && active.length >= 1) || (support && active.length >= 3)) &&
      (!threats.length || active.length >= 5)
    ) {
      const k = post ? native.post : native.support;
      if (bank.can(k) && tick - missing.get(k) >= 120 && (tick < 560 || active.length >= 4)) {
        const target = post ? mirror(19, 16) : shell ? mirror(16, 20) : mirror(13, 25);
        const site = choosePost(view, board, target, home, k);
        if (site) {
          send(home, 'build', { kind: k, ...site });
          bank.pay(k);
          built = true;
        }
      }
    }
    if (array) {
      const relay = of('truck').find((t) => t.id === mobilePost);
      if (relay && !relay.deploy) {
        const goal = baseline;
        if (
          !relay.station &&
          (tick > 620 || miners.length < 2 || threats.some((e) => dist(relay, e) < 5.5))
        ) {
          send(relay, 'mine', { intent: 'restore-income' });
          mobilePost = 0;
        } else if (relay.station) {
          if (tick > 565 || miners.length < 2 || threats.some((e) => dist(relay, e) < 5.5))
            send(relay, 'deploy', { intent: 'fold' });
        } else if (dist(relay, goal) < 1.6 || (relay.still > 25 && dist(relay, goal) < 3))
          send(relay, 'deploy', { intent: 'anchor' });
      }
      const f = factories[0];
      const wired = trucks.find((t) => t.order === 'link');
      if (
        wired &&
        !mobilePost &&
        miners.length >= 2 &&
        tick >= 270 &&
        tick < 500 &&
        active.length >= 3 &&
        !threats.length
      ) {
        const goal = near(
          mirror(19, 16),
          plateau.filter((p) => board.clear(p, p, radius(wired))),
        );
        if (goal && dist(goal, home) < 15) {
          send(wired, 'move', { ...goal, intent: 'baseline' });
          mobilePost = wired.id;
          baseline = goal;
        }
      } else if (
        wired &&
        (tick > 500 || miners.length === 0 || (tick > 200 && !f.queue.length && !bank.can('guard')))
      )
        send(wired, 'mine', { intent: 'restore-income' });
      else if (
        !wired &&
        !mobilePost &&
        miners.length >= 3 &&
        tick < 380 &&
        (f.queue.length || bank.can('guard'))
      ) {
        const t = near(
          f,
          miners.filter((t) => !t.cargo),
        );
        if (t) send(t, 'link', { target: f.id, intent: 'accelerate' });
      }
    }
    if (
      shell &&
      !of('warden').length &&
      !of('truck').some((t) => t.refit) &&
      tick - converted >= 200 &&
      miners.length >= 2 &&
      bank.can('warden') &&
      (threats.length || newThreat || (miners.length >= 3 && active.length >= 1))
    ) {
      const t = near(
        home,
        miners.filter((t) => !t.cargo),
      );
      if (t) {
        send(t, 'refit', { intent: 'arm' });
        bank.pay('warden');
        converted = tick;
      }
    }
    if (
      !recover &&
      !home.queue.length &&
      trucks.length < 4 &&
      (active.length || trucks.length < 3) &&
      canPay &&
      candidates.length > trucks.length &&
      (trucks.length < 2 || !threats.length) &&
      tick < 850
    )
      bank.buy(home, 'truck');
    else if (
      shell &&
      !recover &&
      !home.queue.length &&
      !of('pilot').length &&
      !own.some((u) => u.order === 'leave' || u.service) &&
      (own.some((u) => u.vacant) ||
        (miners.length >= 2 &&
          active.length >= 4 &&
          !threats.length &&
          !support &&
          tick >= 120 &&
          tick < 790 &&
          bank.canBoth('pilot', 'guard')))
    )
      bank.buy(home, 'pilot');

    // Leave enough raw material to complete a two-site network. A deeper
    // queue is a poor trade before the first anchorage or repair bay is up.
    if (
      support &&
      (!built || post) &&
      tick < 540 &&
      !threats.length &&
      active.length >= 3 &&
      !bank.canBoth(native.support, 'guard')
    )
      return;
    // Protect the haul road after actual signs of a raid. A lone acoustic
    // return may be a decoy: require an intrusion, tremor or classified scan.
    const haulRoad = mirror(7, 15);
    const alarm =
      enemies.some((e) => combat(e) && dist(e, haulRoad) < 9) ||
      contacts.some(
        (c) =>
          c.at === tick &&
          dist(c, haulRoad) < 13 &&
          (c.channel === 'tremor' || c.band === 'foot' || c.band === 'vehicle'),
      );
    if (alarm && tick - lastGun > 270 && tick >= guardMine && !of('turret').length) {
      guardMine = tick + 130;
      lastGun = tick;
    }
    if (
      !built &&
      tick < guardMine &&
      !of('turret').length &&
      miners.length >= 2 &&
      active.length >= 4 &&
      bank.rare('turret')
    ) {
      const site = choosePost(view, board, mirror(10, 14), home, 'turret');
      if (site && bank.can('turret')) {
        send(home, 'build', { kind: 'turret', ...site, intent: 'protect' });
        bank.pay('turret');
        lastGun = tick;
        guardMine = 0;
      } else if (
        site &&
        threats.length <= 1 &&
        active.length >= 5 &&
        tick > 90 &&
        active.some((u) => u.kind === 'tank' || u.kind === 'lance')
      )
        return;
    }
    // Keep a prepaid second mould when possible. Do not queue a specialist
    // twice if a replacement is already being manufactured.
    for (const f of factories) {
      if (f.queue.length > (active.length >= 3 ? 1 : 0)) continue;
      const counted = (k) =>
        of(k).filter((v) => !v.down && !v.vacant).length +
        factories.reduce((n, f) => n + f.queue.filter((v) => v === k).length, 0);
      const options = [];
      if (!counted('guard')) options.push('guard');
      if (human && enemies.some((e) => e.kind === 'drone') && !counted('flak')) options.push('flak');
      if (!counted(native.fighter) && counted('guard')) options.push(native.fighter);
      if (array && active.length >= 2 && !counted('drone') && tick - missing.get('drone') >= 100)
        options.push('drone');
      if (
        !counted('tank') &&
        counted('guard') &&
        (active.some((u) => u.kind === native.fighter) ||
          (tick > 720 && tick < start.limit - 300 && active.length === 1)) &&
        !threats.length &&
        bank.rare('tank')
      ) {
        bank.buy(f, 'tank');
        continue;
      }
      if (
        active.length >= 3 &&
        !threats.length &&
        !counted(native.observer) &&
        tick - missing.get(native.observer) >= 40
      )
        options.push(native.observer);
      if (active.length >= 3 && !counted('drone') && tick - missing.get('drone') >= 60)
        options.push('drone');
      if (counted('guard') >= 2 && counted(native.fighter) < (array ? 2 : 1))
        options.push(native.fighter);
      if (counted('guard') > counted('tank') * (heavy ? 1 : 1.6)) options.push('tank');
      // If a screen is already alive, save for its missing specialist
      // instead of converting every incoming shipment to another guard.
      if (!threats.length && counted('guard') >= 1 && options.length && bank.rare(options[0])) {
        bank.buy(f, options[0]);
        continue;
      }
      options.push('guard');
      for (const k of options) if (bank.buy(f, k)) break;
    }
  }

  function collect(view, board, home, send) {
    const { tick, contacts, own, enemies } = view;
    const army = own.filter(combat);

    const emplacements = own.filter((u) => observer(u.kind) || u.kind === 'prism');
    // Corroboration matters. A ground and engine signal may both come from
    // one airborne decoy. Bedrock vibration is stronger evidence of a raid.
    const fresh = contacts.filter((c) => c.at === tick && !enemies.some((e) => dist(c, e) < 2));
    const readings = new Map(fresh.map((c) => [c, evidence(view, c)]));
    const rank = (c) => {
      const area = readings.get(c);
      return (
        (c.channel === 'tremor' ? 5 : c.channel === 'emission' ? 1 : 2) +
        (c.band === 'heavy' ? 3 : 0) +
        (c.quality === 'class' ? 4 : 0) +
        (dist(c, home) < 15 ? 6 : 0) +
        (area.physical && area.channels.size > 1 ? 2 : 0)
      );
    };
    fresh.sort((a, b) => rank(b) - rank(a));
    const alert = fresh[0];

    let swept = false;
    for (const u of emplacements) {
      if (u.build || u.deploy) continue;
      const danger = enemies.filter((e) => board.inRange(e, u, e, 1.65));
      const fixed = u.kind === 'prism';
      const canScan = (fixed || u.station) && !u.recovery && !swept;
      if (
        canScan &&
        (fresh.some((c) => dist(c, u) <= scanRadius(u) + 1) ||
          (enemies.length === 0 && tick % 120 === 40))
      ) {
        const evidence = fresh.find((c) => dist(c, u) <= scanRadius(u) + 1);
        send(u, 'scan', { intent: 'survey', ...(evidence && { evidence }) });
        swept = true;
      }
      if (fixed) continue;
      if (u.station) {
        const trailing = army.length && army.every((v) => dist(u, v) > 13);
        if (
          (danger.length && (u.hp < u.max * 0.65 || !army.some((a) => dist(a, u) < 5))) ||
          (trailing && !enemies.length && u.still > 90)
        )
          send(u, 'deploy', { intent: 'fold' });
        continue;
      }
      if (danger.length) {
        send(u, 'move', { ...homePoint(home), intent: 'evacuate' });
        continue;
      }
      const point = array ? mirror(22.5, 19.5) : mirror(20, 17);
      // Anchor a sensor to the reverse shoulder. A ridge improves sight,
      // connects the geophone to rock and separates the two optical baselines.
      const anchor = own.find((v) => v.kind === native.post);
      let ridge,
        score = Infinity;
      for (const p of plateau) {
        if (
          dist(p, point) > 6 ||
          !board.clear(p, p, radius(u)) ||
          enemies.some((e) => board.inRange(e, p, e, 1.3))
        )
          continue;
        const cost = dist(p, point) - valueOfSite(p, board, u.kind, anchor);
        if (cost < score) {
          score = cost;
          ridge = p;
        }
      }
      let goal = ridge || point;
      const advancing = army.filter((v) => dist(v, home) > 16);
      if (advancing.length >= 3 && !army.some((v) => dist(u, v) < 8) && !alert) {
        const rear = near(home, advancing);
        const next = step(rear, bearing(rear, home), 3.4);
        if (board.clear(next, next, radius(u))) goal = next;
      }
      if (dist(goal, u) < 1.05 || (u.still > 18 && dist(goal, u) < 3 && terrain[cell(u)] === 2)) {
        if (array) send(u, 'deploy', { intent: 'anchor' });
        else if (u.order !== 'idle') send(u, 'stop');
      } else if (u.order !== 'move' || dist(goal, { x: u.gx, y: u.gy }) > 1)
        send(u, 'move', { ...goal, intent: 'listen' });
    }

    const dangerAt = (p) =>
      enemies.some((e) => supportsAir(e.kind) && board.inRange(e, { ...p, kind: 'drone' }, e, 1.25));
    for (const d of own.filter((v) => v.kind === 'drone')) {
      if (!launches.has(d.id)) {
        launches.set(d.id, tick);
        send(d, 'move', { ...mirror(23, heavy ? 16 : 23), intent: 'screen' });
        continue;
      }
      if (!heavy && tick - launches.get(d.id) === 60 && !d.recovery && !alert)
        send(d, 'mimic', { intent: 'feint' });
      else if (!swept && !d.recovery && alert && dist(alert, d) < 14 && alert.channel !== 'scan') {
        send(d, 'scan', { intent: 'verify', evidence: alert });
        swept = true;
      }
      const troop = near(alert || mirror(38, mid), army);
      const fallback = troop ? step(troop, bearing(troop, home), 3.9) : home;
      let goal, intent;
      if (dangerAt(d)) {
        goal = fallback;
        intent = 'evade';
      } else if (alert && tick - lastSearch >= 20) {
        // Spend a scout, not the whole line. Observe from a standoff point.
        const peek = step(alert, bearing(alert, d), 5.8);
        if (!dangerAt(peek)) {
          goal = peek;
          intent = 'verify';
          lastSearch = tick;
        }
      } else if (!alert && troop && (!enemies.length || array) && tick % 40 === 0) {
        const v = step(troop, bearing(troop, home), array ? 2.1 : -3);
        if (!dangerAt(v)) {
          goal = v;
          intent = array ? 'relay' : 'screen';
        }
      }
      if (goal && dist(goal, d) > 1 && (d.order !== 'move' || dist(goal, { x: d.gx, y: d.gy }) > 1.5))
        send(d, 'move', {
          x: Math.min(width - 1, Math.max(0, goal.x)),
          y: Math.min(height - 1, Math.max(0, goal.y)),
          intent,
          ...(intent === 'verify' ? { evidence: alert } : {}),
        });
    }
    return fresh.find(
      (c) =>
        dist(c, home) < 14 &&
        rank(c) >= 9 &&
        c.channel !== 'emission' &&
        c.band !== 'air' &&
        !readings.get(c).possibleFeint,
    );
  }
  const homePoint = (home) => step(home, bearing(home, mirror(20, mid)), 4);
  const assembly = mirror(20, mid);
  const battery = (u) => ['tank', 'lance', 'flak', 'bulwark'].includes(u.kind);
  // An infantry detachment can move quietly through the upper pass without
  // shedding heavy-driver tremors. A discovery, return fire or the marshal
  // signal ends the infiltration; target only observed workers.
  function raid(view, flank, states, board, release, send) {
    const entry = mirror(28, 30.5);
    const ore = mirror(52, 23);
    for (const u of flank) {
      const miner = near(
        u,
        view.enemies.filter((e) => e.kind === 'truck' && board.inRange(u, e)),
      );
      const exposed =
        states.get(u.id).loss > 0 || view.enemies.some((e) => board.inRange(e, u) && dist(e, u) < 4);
      if (miner || exposed || view.elapsed >= 260) {
        if (u.silent) send(u, 'normal');
        if (miner) send(u, 'focus', { target: miner.id, intent: 'disrupt' });
        else send(u, 'push', { ...ore, intent: 'disrupt' });
        release(u.id);
      } else if (!view.elapsed) send(u, 'move', { ...entry, intent: 'flank' });
      else if (!u.silent && (dist(u, entry) < 2.3 || view.elapsed >= 90)) {
        send(u, 'silent');
        send(u, 'move', { ...ore, intent: 'infiltrate' });
      }
    }
  }
  function ready(view, army, flank) {
    const { tick, contacts, enemies } = view;
    if (heavy) return (army.length >= 6 && army.some(battery)) || tick >= 750;
    // Send the screen over the saddle when its support can follow. A
    // cut-off escort cannot indefinitely delay the rest of the expedition.
    const support = army.filter(battery);
    const corridor = mirror(width / 2, mid);
    const guns = enemies.filter((e) => combat(e) && dist(e, corridor) < 9);
    const warning = contacts.some(
      (c) =>
        tick - c.at <= 10 &&
        dist(c, corridor) < 7 &&
        (c.band === 'heavy' || c.band === 'vehicle' || c.channel === 'tremor'),
    );
    const flankEngaged = !flank.length || flank.some((u) => dist(u, mirror(52, 23)) < 6.5);
    // Distant signs of armour are a reason to await the flank or a second
    // observation. Do not infer IDs or the number of units from the report.
    if (tick >= 650) return true;
    if (army.length < 3 || (!flankEngaged && (warning || guns.length > 1))) return false;
    const batteryReady =
      support.filter((u) => dist(u, assembly) < 5.1).length >= Math.min(2, support.length);
    return batteryReady && support.length > 0 && (flankEngaged || tick >= 440);
  }
  function assemble(units, board, send) {
    const taken = [];
    for (const [i, u] of units.filter(battery).entries()) {
      const target = mirror(u.kind === 'bulwark' ? 21 : 19, i % 2 ? mid + 1 : mid - 1.1);
      const point = near(
        target,
        plateau.filter(
          (p) =>
            dist(p, assembly) < 4 &&
            board.clear(p, p, radius(u)) &&
            taken.every((q) => dist(p, q) > 1.52),
        ),
      );
      if (!point) continue;
      if (u.order === 'idle' && dist(u, point) < 3.6 && dist(u, assembly) < 4.9) {
        taken.push(u);
        continue;
      }
      taken.push(point);
      if (dist(u, point) > 1.25 && (u.order !== 'push' || dist(point, { x: u.gx, y: u.gy }) > 1))
        send(u, 'push', { ...point, intent: 'assemble' });
      else if (dist(u, point) <= 1.25 && u.order === 'push' && dist(point, { x: u.gx, y: u.gy }) > 1)
        send(u, 'stop', { intent: 'assemble' });
    }
  }
  let breakOut = false,
    rallyAt,
    gatherUntil = 0,
    rebuildSince = null;
  function advance(view, board, available, states, army, defense, send) {
    rallyAt ??= view.tick;
    const frontline = mirror(width / 2 - 1.5, mid);
    const point = (p) => dist(p, frontline);
    const nearPass = army.filter((u) => point(u) < 5.35 && u.hp > u.max * 0.4);
    // After losing the front, group reinforcements behind the ridge. Don't
    // draw defenders, flanking parties, or units already in combat away.
    if (heavy || breakOut) {
      const free = army.filter((u) => dist(u, assembly) < 12 && u.hp > u.max * 0.4 && !defense.has(u));
      // A lone replacement arriving every production cycle will feed a
      // fortified pass indefinitely. Stage an escort and a heavy weapon
      // together, while remaining free to defend against a real incursion.
      const rebuilding =
        view.tick > 720 &&
        view.tick < start.limit - 280 &&
        !defense.size &&
        !nearPass.length &&
        army.length === free.length &&
        free.length > 0 &&
        free.length < 4 &&
        !(free.length >= 2 && free.some(battery)) &&
        !view.enemies.some((e) => combat(e) && dist(e, assembly) < 9);
      if (!rebuilding) rebuildSince = null;
      else rebuildSince ??= view.tick;
      const fallen =
        army.some((u) => states.get(u.id).loss > 0 && point(u) < 9) ||
        view.contacts.some((c) => c.at === view.tick && c.band === 'heavy' && point(c) < 8);
      if (view.tick >= gatherUntil + 90 && !defense.size && !nearPass.length && fallen && free.length < 4)
        gatherUntil = view.tick + 55;
      const staging = rebuilding && view.tick - rebuildSince < 390;
      if ((staging || view.tick < gatherUntil) && !defense.size && free.length < 4) {
        for (const u of free) {
          if (
            !available.has(u) ||
            states.get(u.id).coverUntil > view.tick ||
            u.order === 'focus' ||
            point(u) < 6
          )
            continue;
          if (dist(u, assembly) < 4) {
            if (u.order !== 'idle') send(u, 'stop', { intent: 'regroup' });
          } else if (u.order !== 'push' || dist(assembly, { x: u.gx, y: u.gy }) > 2)
            send(u, 'push', { ...assembly, intent: 'regroup' });
          available.delete(u);
        }
      }
      return;
    }
    // Move in two bounds. When the leading guns arrive hold the pass until
    // the escort catches up, or a better mission requires breaking formation.
    const threats = view.enemies.filter((u) => combat(u) && point(u) < 10);
    if (
      view.tick - rallyAt >= 140 ||
      (nearPass.length >= Math.max(4, threats.length + 1) &&
        nearPass.some(battery) &&
        nearPass.some((u) => !battery(u)))
    ) {
      breakOut = true;
      return;
    }
    for (const u of available) {
      const m = states.get(u.id);
      if (
        defense.has(u) ||
        m.coverUntil > view.tick ||
        m.yieldUntil > view.tick ||
        u.order === 'focus' ||
        dist(u, mirror(52, 16)) < 12
      )
        continue;
      const station = mirror(
        battery(u) && u.kind !== 'bulwark' ? 26.8 : 29.6,
        mid - 1.2 + 1.2 * (Math.ceil(u.id / 2) % 3),
      );
      if (point(u) < 5.35 && dist(u, station) < 2.4) {
        if (u.order !== 'idle') send(u, 'stop', { intent: 'overwatch' });
      } else if (u.order !== 'push' || dist(station, { x: u.gx, y: u.gy }) > 1) {
        const p = board.clear(station, station, radius(u)) ? station : frontline;
        send(u, 'push', { ...p, intent: 'escort' });
      }
      available.delete(u);
    }
  }

  function station(view, board, available, states, home, defense, attack, alert, send) {
    const { tick, own, enemies } = view;
    const candidates = [...available].filter(
      (u) => !defense.has(u) && states.get(u.id).coverUntil <= tick && u.order !== 'focus',
    );
    // Preserve an injured shell near a working reef, but not if retreat
    // crosses the front. Restoration only starts when it stops.
    if (shell) {
      const reef = own.find((v) => v.kind === 'reef' && !v.build);
      if (reef)
        for (const u of candidates) {
          if (
            u.hp / u.max > 0.62 ||
            dist(u, reef) > 7 ||
            enemies.some((e) => board.inRange(e, u, e, 0.5))
          )
            continue;
          const p = step(reef, bearing(reef, u), 2.75);
          if (dist(reef, u) > 4.2 && board.clear(u, p, radius(u)))
            send(u, 'move', { ...p, intent: 'mend' });
          else if (dist(reef, u) <= 4.2) {
            if (u.order !== 'idle') send(u, 'stop');
          } else continue;
          available.delete(u);
        }
    }
    if (alert && !defense.size) {
      const sentry = near(
        alert,
        candidates.filter((u) => available.has(u) && u.kind === 'guard' && dist(u, home) < 15),
      );
      if (sentry) {
        const goal = step(alert, bearing(alert, home), Math.min(3, dist(alert, home) / 2));
        if (board.clear(goal, goal, radius(sentry))) {
          send(sentry, 'push', { ...goal, intent: 'intercept', evidence: alert });
          available.delete(sentry);
        }
      }
    }
    if (array) {
      const cover = new Set();
      for (const shooter of own) {
        if (!['lance', 'tank'].includes(shooter.kind) || shooter.silent) continue;
        for (const e of enemies) {
          if (e.down || e.kind === 'drone' || !board.inRange(shooter, e)) continue;
          for (const v of board.bearingPair(shooter, e) || []) cover.add(v.id);
        }
      }
      for (const u of candidates) {
        if (!available.has(u) || !cover.has(u.id)) continue;
        if (u.order !== 'idle') send(u, 'stop', { intent: 'spot' });
        available.delete(u);
      }
    }
    if (!attack && !heavy)
      assemble(
        candidates.filter((u) => available.has(u)),
        board,
        send,
      );
    // Place two guards on different shoulders before the first push. A
    // second stationary bearing, not the relay itself, unlocks array range.
    if (!attack || (array && tick < 550 && enemies.some((e) => dist(e, home) < 22))) {
      const guards = candidates.filter((u) => available.has(u) && u.kind === 'guard').slice(0, 2);
      for (const [i, u] of guards.entries()) {
        const target = mirror(i ? 21 : array ? 22 : 19, i ? 19 : 16);
        const p = near(
          target,
          plateau.filter(
            (p) => board.clear(p, p, radius(u)) && !enemies.some((e) => board.inRange(e, p, e, 1)),
          ),
        );
        if (!p || dist(p, u) > 11) continue;
        if (dist(p, u) > 1.2) {
          if (u.order !== 'push' || dist(p, { x: u.gx, y: u.gy }) > 1)
            send(u, 'push', { ...p, intent: 'overwatch' });
        } else if (u.order !== 'idle') send(u, 'stop');
        available.delete(u);
      }
    }
  }
  return { stats, logistics, collect, station, surveyed, ready, raid, advance };
}
