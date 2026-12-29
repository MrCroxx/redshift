import { flying } from '../roster.js';
import { bearing, dist, radius, runway, step, range, gap } from './field.js';
import { near } from './foundations.js';

// A coupler with no paid work to accelerate costs a whole ore route.
// Release it after a short gap between paid orders.
export function network(mid, flank) {
  const lastBusy = new Map();
  let relay;
  function direct({
    barracks,
    trucks,
    paying,
    bases,
    armed,
    mines,
    beacons,
    own,
    tick,
    board,
    emergency,
    budget,
    available,
    send,
  }) {
    const busy = barracks.filter((b) => b.queue.length && !b.blocked);
    for (const f of busy) lastBusy.set(f.id, tick);
    for (const u of trucks.filter((v) => v.order === 'link')) {
      if (
        !barracks.some((f) => f.id === u.link) ||
        tick - (lastBusy.get(u.link) ?? 0) > 55 ||
        paying.length < 3 ||
        (u.still > 110 && !u.sources[0])
      )
        send(u, 'mine', { intent: 'restore-income' });
    }
    const production = busy.find((b) => !trucks.some((u) => u.link === b.id));
    if (production && paying.length >= 5 && (budget >= 90 || production.left >= 62)) {
      const u = near(production, available());
      if (u && dist(u, production) < Math.min(9, production.left * 0.16))
        send(u, 'link', { target: production.id, intent: 'accelerate' });
    }
    // The beacon needs a real path back to a depot. A deployed node
    // also supplies an angle on the contested approach.
    const served = mines.filter((d) => bases.some((h) => !h.build && dist(h, d) < 9));
    const usable = beacons.filter((b) => mines.some((d) => !served.includes(d) && dist(d, b) < 9.5));
    if (!relay && tick >= 340 && paying.length >= 5 && usable.length && !emergency) {
      const pair = usable
        .flatMap((b) => bases.filter((h) => !h.build && dist(b, h) < 17).map((h) => ({ b, h })))
        .sort((p, q) => dist(p.b, mid) - dist(q.b, mid))[0];
      if (!pair) return;
      const { b, h } = pair;
      const angle = bearing(h, b);
      const goal = [flank, -flank]
        .flatMap((s) =>
          [0.74, 1.08, 0.43, 0].map((a) => step(h, angle + s * a, Math.min(8.45, dist(h, b) * 0.82))),
        )
        .filter(
          (p) =>
            dist(b, p) < 8.15 &&
            dist(p, b) > 3.1 &&
            board.clear(h, p, 0) &&
            board.clear(b, p, 0) &&
            board.clear(p, p, 0.52) &&
            !own.some((g) => runway(g, p, 0.55)) &&
            !armed.some((e) => board.inRange(e, p, e, 1.25)),
        )
        .sort((a, b) => dist(a, mid) - dist(b, mid))[0];
      const u = goal && near(goal, available());
      if (u && dist(u, goal) < 15) {
        relay = { id: u.id, goal, beacon: b.id, start: tick };
        send(u, 'move', { ...goal, intent: 'baseline' });
      }
    } else if (relay) {
      const u = trucks.find((v) => v.id === relay.id);
      const b = beacons.find((v) => v.id === relay.beacon);
      if (!u) relay = null;
      else if (!u.deploy) {
        const cut =
          !b ||
          !bases.some((h) => !h.build && dist(u, h) <= 10 && board.clear(h, u, 0)) ||
          dist(b, u) > 9 ||
          !board.clear(b, u, 0);
        if (u.station && (cut || paying.length < 3 || armed.some((e) => board.inRange(e, u)))) {
          send(u, 'deploy', { intent: 'fold' });
          relay = null;
        } else if (!u.station && !cut && dist(u, relay.goal) < 0.77)
          send(u, 'deploy', { intent: 'anchor' });
        else if (!u.station && (!b || tick - relay.start > 112 || paying.length < 3)) {
          send(u, 'mine', { intent: 'restore-income' });
          relay = null;
        }
      }
    }
  }
  return {
    direct,
    get id() {
      return relay?.id;
    },
  };
}

// A second sightline is a maneuver, not another unit in the firing
// column. Use only visible targets. Try a short step onto a flank, then
// check height, terrain, radio path and the angle at the target again.
export function establishPair(view, board, plan, free, force, observers) {
  const targets = view.enemies.filter((u) => !u.down && !u.vacant && !flying(u.kind));
  const orders = new Map();
  if (!targets.length) return orders;
  const eyes = [...free].filter(
    (v) =>
      ['needle', 'guard', 'kite', 'weaver', 'iris'].includes(v.kind) &&
      !observers.has(v.id) &&
      !v.silent &&
      !v.resin &&
      v.hp > 0.56 * v.max &&
      !plan.screens.has(v.id) &&
      v !== plan.sentry,
  );
  if (!eyes.length) return orders;
  const guns = force.filter((v) => v.stats?.fix && !v.deploy);
  for (const g of guns) {
    const target = near(
      g,
      targets.filter(
        (t) => gap(g, t) <= range(g) + g.stats.fix && board.clear(g, t, 0) && !board.bearingPair(g, t),
      ),
    );
    if (!target) continue;
    const toward = bearing(g, target);
    let best;
    for (const eye of eyes) {
      if (dist(g, eye) > 9.6) continue;
      for (const side of [-1, 1])
        for (const a of [0.72, 1.21, 1.73]) {
          const q = step(g, toward + side * a, 4.95);
          const travel = dist(eye, q);
          if (
            travel > 9 ||
            (flying(eye.kind)
              ? !board.lane(eye, q)
              : !board.clear(q, q, radius(eye)) ||
                !board.clear(eye, q, radius(eye)) ||
                view.own.some((v) => v.id !== eye.id && dist(v, q) < radius(eye) + radius(v) + 0.12)) ||
            view.enemies.some((t) => board.inRange(t, { ...q, kind: eye.kind }, t, 0.27))
          )
            continue;
          const pair = board.bearingPair(g, target, g, { ...eye, ...q });
          if (!pair) continue;
          const peer = pair.find((v) => v.id !== eye.id);
          const cost = travel - (!flying(eye.kind) && board.high(q) ? 1.85 : 0) - dist(q, peer) * 0.16;
          if (!best || cost < best.cost) best = { eye, q, peer, cost };
        }
    }
    if (!best) continue;
    observers.add(best.peer.id);
    orders.set(best.eye.id, best.q);
    // A pair can range for several guns. Do not split the entire line.
    break;
  }
  return orders;
}

// Keep two observers on different shoulders of the advancing gun.
// They can fight and evade independently. When a shot is already
// possible the live pair in manoeuvre() always takes precedence.
export function screenGuns(view, board, plan, free, force, destination, observers, orders) {
  if (!plan.launch || plan.alerts.length || plan.raid || orders.size || observers.size) return;
  const gun = near(
    destination,
    force.filter(
      (u) =>
        u.stats?.fix && !u.deploy && !u.siege && !plan.screens.has(u.id) && dist(u, plan.column) < 12,
    ),
  );
  if (!gun) return;
  const danger = view.enemies.filter((u) => !u.down && !u.vacant && !flying(u.kind));
  const focus = near(gun, danger);
  const target = focus && dist(focus, gun) < 13 ? focus : destination;
  if (dist(gun, target) < 4.8) return;
  const heading = bearing(gun, target);
  const eyes = [...free]
    .filter(
      (u) =>
        ['needle', 'guard', 'kite', 'weaver', 'iris'].includes(u.kind) &&
        u !== plan.sentry &&
        !plan.screens.has(u.id) &&
        !u.silent &&
        !u.resin &&
        u.hp > u.max * 0.5 &&
        dist(gun, u) < 14,
    )
    .sort(
      (a, b) => Number(b.kind === 'needle') - Number(a.kind === 'needle') || dist(gun, a) - dist(gun, b),
    );
  const sides = new Set([-1, 1]);
  for (const eye of eyes) {
    let best;
    // At a ridge or in a pass favour the nearest safe shoulder.
    // Leaving a gap is better than asking a scout to cross a cliff.
    for (const side of sides)
      for (const angle of [0.78, 1.12, 1.52]) {
        const q = step(gun, heading + side * angle, 4.56);
        const r = radius(eye);
        if (
          !board.clear(gun, q, 0) ||
          (flying(eye.kind)
            ? !board.lane(eye, q)
            : !board.clear(q, q, r) ||
              view.own.some((v) => v !== eye && dist(q, v) < r + radius(v) + 0.08)) ||
          view.enemies.some((e) => board.inRange(e, { ...q, kind: eye.kind }, e, 0.25))
        )
          continue;
        const cost =
          dist(q, eye) +
          2.1 * angle +
          (flying(eye.kind) || board.clear(eye, q, r) ? 0 : 3) -
          (!flying(eye.kind) && board.high(q) ? 1.55 : 0) -
          (board.clear(q, target, 0) ? 1 : 0);
        if (!best || cost < best.cost) best = { side, q, cost };
      }
    if (!best) continue;
    orders.set(eye.id, best.q);
    sides.delete(best.side);
    if (!sides.size) break;
  }
}
