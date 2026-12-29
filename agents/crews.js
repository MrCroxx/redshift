import { mobile } from '../roster.js';
import { dist, range, radius, bearing, step, combat, runway } from './field.js';

import { near } from './foundations.js';

// Inputs are annotated copies of the decision snapshot. Mark a shell as
// reserved before the line commander hands out attacks and retreats.
export function crews(view, board, home, raiders, send) {
  const { own, enemies, tick } = view;
  const obstructs = (p, r) => own.some((g) => runway(g, p, r));
  const beds = own.filter((u) => u.kind === 'reef' && !u.build);
  const pilots = own.filter((u) => u.kind === 'pilot');
  const open = own.filter((u) => u.vacant);
  const opening = own.filter((u) => u.order === 'leave');
  const engaged = (u, pad = 2) => enemies.some((e) => range(e) && board.inRange(e, u, e, pad));
  const supported = (u) => beds.some((b) => dist(b, u) <= 4.5 && board.clear(b, u, 0));
  const idle = new Set(pilots.filter((u) => u.order !== 'board'));
  const claimed = new Set(pilots.map((u) => u.boarding));
  for (const shell of opening)
    if (shell.work >= 30 || engaged(shell, 0.4)) send(shell, 'stop', { intent: 'seal' });

  for (const hull of open) {
    if (claimed.has(hull.id) || !idle.size) continue;
    const pilot = [...idle].sort((a, b) => dist(a, hull) - dist(b, hull))[0];
    idle.delete(pilot);
    // The bed still has five seconds of double-sided access while sealing.
    if (
      hull.max - hull.hp > 60 &&
      supported(hull) &&
      view.materials &&
      !engaged(hull, 4) &&
      hull.still < 145
    )
      continue;
    send(pilot, 'board', { target: hull.id, intent: 'reclaim' });
  }
  for (const pilot of idle) {
    if (engaged(pilot)) {
      if (dist(pilot, home) > 4)
        send(pilot, 'move', { ...step(home, bearing(home, pilot), 3), intent: 'evade' });
      continue;
    }
    // An unclaimed pilot can sit on exposed rock in a flank pass. While
    // moving the pilot cannot pick up a vibration, so let it settle there.
    const { terrain, width, height } = view.map;
    const centre = { x: (width - 1) / 2, y: (height - 1) / 2 };
    const anchor = step(home, bearing(home, centre) + 0.49, Math.min(22, dist(home, centre) * 0.72));
    let site,
      cost = Infinity;
    for (let i = 0; i < terrain.length; i++) {
      if (terrain[i] !== 2) continue;
      const p = { x: i % width, y: Math.floor(i / width) };
      const score = dist(p, anchor) + dist(p, home) * 0.21;
      if (score < cost && board.clear(p, p, radius(pilot)) && !engaged(p, 2)) {
        site = p;
        cost = score;
      }
    }
    if (site && dist(site, pilot) > 1.3 && pilot.order !== 'move')
      send(pilot, 'move', { ...site, intent: 'outpost' });
  }

  if (
    !beds.length ||
    opening.length ||
    open.length ||
    own.filter(combat).length < 3 ||
    view.materials < 5
  )
    return;
  const cap = own.reduce((n, u) => n + u.queue.length + Number(mobile(u.kind)), 0);
  if (cap >= 55) return;
  const candidates = own.filter(
    (u) =>
      !u.yielding &&
      combat(u) &&
      u.crewHP &&
      !u.boarded &&
      !u.siege &&
      !u.silent &&
      !u.deploy &&
      !raiders.has(u.id) &&
      !engaged(u, 3.2) &&
      u.max - u.hp >= Math.min(51, u.max * 0.4),
  );
  candidates.sort((a, b) => b.max - b.hp - (a.max - a.hp));
  for (const u of candidates) {
    if (supported(u) && !obstructs(u, radius(u))) {
      u.service = true;
      send(u, 'leave', { intent: 'reline' });
      return;
    }
    // With longer supply lines a safe repair bed can be around a corner.
    // Let normal pathfinding handle the return trip, reserving only the
    // docking tile. Never walk a damaged shell toward observed enemy guns.
    const bed = beds.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
    if (!bed || dist(u, bed) > Math.min(38, 15 * u.stats.speed) || u.hp > u.max * 0.66 || tick < 80)
      continue;
    const p = [0, 0.65, -0.65, 1.3, -1.3, 2.3, -2.3, Math.PI]
      .map((a) => step(bed, bearing(bed, u) + a, 3.15))
      .find(
        (q) =>
          board.clear(q, q, radius(u)) &&
          board.clear(bed, q, 0) &&
          !obstructs(q, radius(u)) &&
          !engaged(q, 3.2) &&
          !own.some((v) => v !== u && dist(v, q) < radius(u) + (radius(v) || 0.62)),
      );
    if (!p) continue;
    if (u.order !== 'move' || dist(p, { x: u.gx, y: u.gy }) > 0.9)
      send(u, 'move', { ...p, intent: 'dock' });
    u.service = true;
    return;
  }
}

// A shield has to face the fire to work. Let it take the near shoulder
// of a resin gun, keeping the faster shells within one rush of support.
// A real raid or an alarm can detach units from this formation.
export function shellColumn(plan, force, target, threat) {
  if (!plan.launch || plan.urgent) return;
  const line = force.filter((u) => !plan.screens.has(u.id) && !u.silent && !u.deploy && !u.siege);
  const gun =
    near(
      target,
      line.filter((u) => ['tank', 'spitter', 'slug', 'geyser'].includes(u.kind)),
    ) ||
    near(
      target,
      line.filter((u) => u.kind === 'bulwark'),
    );
  if (!gun) return;
  const enemy = near(gun, threat);
  const goal = enemy && dist(gun, enemy) < 13 ? enemy : target;
  const heading = bearing(gun, goal);
  const orders = new Map();
  for (const u of line) {
    if (
      u === gun ||
      !['guard', 'skitter', 'warden', 'bulwark', 'leech', 'aegis'].includes(u.kind) ||
      (plan.firstScout === u && (plan.raid || plan.clue)) ||
      dist(gun, u) > 18
    )
      continue;
    const shield = u.kind === 'bulwark',
      flanker = ['skitter', 'leech'].includes(u.kind);
    const side = (u.y - gun.y) * Math.cos(heading) - (u.x - gun.x) * Math.sin(heading);
    const lane = (Math.sign(side) || 1) * (shield ? 0.12 : flanker ? 0.79 : 0.66);
    if (enemy && dist(enemy, gun) < 7.3) {
      if (flanker || shield) orders.set(u.id, enemy);
    } else if (dist(goal, gun) > 7.3) {
      const spread = u.kind === 'aegis' ? 1.62 : shield ? 3.26 : flanker ? 4.86 : 2.46;
      orders.set(u.id, step(gun, heading + lane, spread));
    }
  }
  return orders;
}
