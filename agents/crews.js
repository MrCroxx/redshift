import { dist, range, radius, bearing, step, combat } from './field.js';

// Inputs are annotated copies of the decision snapshot. Mark a shell as
// reserved before the line commander hands out attacks and retreats.
export function crews(view, board, home, raiders, send) {
  const { own, enemies, tick } = view;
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
    const anchor = view.team ? { x: width - 1 - 22, y: height - 1 - 26 } : { x: 22, y: 26 };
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
  const cap = own.reduce((n, u) => n + u.queue.length + Number(!!radius(u) || u.kind === 'drone'), 0);
  if (cap >= 55) return;
  const candidates = own.filter(
    (u) =>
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
    if (supported(u)) {
      u.service = true;
      send(u, 'leave', { intent: 'reline' });
      return;
    }
    const bed = beds.find((v) => dist(u, v) < 14 && dist(u, v) > 4.5);
    if (!bed || u.hp > u.max * 0.63 || tick < 80) continue;
    const p = step(bed, bearing(bed, u), 3.1);
    if (!board.clear(u, p, radius(u)) || !board.lane(u, p) || engaged(p, 3.2)) continue;
    if (u.order !== 'move' || dist(p, { x: u.gx, y: u.gy }) > 0.9)
      send(u, 'move', { ...p, intent: 'dock' });
    u.service = true;
    return;
  }
}
