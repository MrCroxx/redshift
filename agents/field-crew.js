import { at, near } from './foundations.js';
import { bearing, combat, dist, radius, step, runway } from './field.js';

// A recovery truck is a miner with a paid tool. Follow the armoured
// column, but never dispatch two crews or start a repair in direct fire.
export function fieldCrew(view, plan, board, home, force, trucks, available, previous, budget, send) {
  const { own, enemies } = view;
  const active = trucks.find((v) => v.order === 'repair');
  const unsafe = (p) => enemies.some((e) => board.inRange(e, p, e, 0.36));
  const fallback = (u) => {
    const rear = step(u, bearing(u, home), 4.7);
    if (board.clear(rear, rear, radius(u)) && !unsafe(rear))
      send(u, 'move', { ...rear, intent: 'evacuate' });
    else send(u, 'mine', { intent: 'restore-income' });
  };
  if (active) {
    if (unsafe(active) && (active.work < 64 || active.hp < active.max * 0.34)) fallback(active);
    return {};
  }
  const assistant = trucks.find(
    (v) =>
      v.id === previous?.id &&
      !v.cargo &&
      !v.deploy &&
      !v.station &&
      ['move', 'salvage', 'idle'].includes(v.order),
  );
  const crews = [...available];
  if (assistant) crews.push(assistant);
  // A loaded kit survives an interrupted repair until its refund at a depot.
  for (const u of trucks)
    if (u.kit && ['move', 'mine', 'idle'].includes(u.order) && !crews.includes(u)) crews.push(u);
  let best;
  for (const wreck of own) {
    if (!wreck.down || unsafe(wreck)) continue;
    for (const u of crews) {
      const d = dist(u, wreck);
      const cost = u.kit ? 0 : wreck.stats.recovery.cost;
      if (budget < cost || d > 22 || unsafe(u)) continue;
      const score = d - (u.kit ? 5 : 0) - (u === assistant ? 4 : 0) - wreck.stats.price / 35;
      if (!best || score < best.score) best = { u, wreck, score, cost };
    }
  }
  if (best) {
    const { u, wreck, cost } = best;
    if (assistant && assistant !== u) send(assistant, 'mine', { intent: 'restore-income' });
    send(u, 'repair', { target: wreck.id, intent: 'repair' });
    return { paid: cost };
  }
  if (assistant && unsafe(assistant)) {
    fallback(assistant);
    return {};
  }
  const armour = force.filter((v) => v.stats.recovery && !v.saved);
  const lead = near(plan.enemy || plan.stage, armour);
  const moving =
    lead &&
    (plan.launch || dist(lead, home) > 6) &&
    (enemies.some((e) => dist(lead, e) < 18) ||
      (plan.clue && dist(lead, plan.clue.report) < 17) ||
      lead.hp < lead.max * 0.62);
  const enemy = near(home, enemies.filter(combat));
  const front = moving ? lead : near(enemy || home, force);
  if (
    !front ||
    (!moving && (!enemy || dist(front, enemy) > 8)) ||
    force.length < 3 ||
    (!assistant && available.length < 1) ||
    trucks.length < 4 ||
    (plan.urgent && dist(front, home) > 14)
  ) {
    if (assistant) send(assistant, 'mine', { intent: 'restore-income' });
    return {};
  }
  const rear = bearing(front, home);
  const p = [0.29, -0.45, 0.94, -1.13, 0]
    .map((a) => step(front, rear + a, moving ? 3.36 : 2.72))
    .find(
      (p) =>
        !unsafe(p) &&
        board.clear(p, p, 0.51) &&
        board.clear(front, p, 0) &&
        !own.some((v) => runway(v, p, 0.51) || (v !== assistant && dist(p, v) < 0.69 + radius(v))),
    );
  const u = assistant || near(front, available);
  if (!p || !u || dist(u, p) > 27) {
    if (assistant) send(assistant, 'mine', { intent: 'restore-income' });
    return {};
  }
  if (dist(u, p) > 2.14 && (u.order !== 'move' || dist(at(u), p) > 3.19))
    send(u, 'move', { ...p, intent: 'scrap' });
  else if (u.order !== 'salvage' && (dist(u, p) < 1.75 || u.still > 22))
    send(u, 'salvage', { intent: 'recover' });
  return { id: u.id };
}
