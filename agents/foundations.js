import { bearing, dist, large, radius, step } from './field.js';

export const near = (p, units) =>
  units.reduce((best, u) => (!best || dist(u, p) < dist(best, p) ? u : best), null);
export const readyWorker = (u, { allowCargo = false } = {}) =>
  u.kind === 'truck' &&
  (allowCargo || (!u.cargo && !u.kit)) &&
  !u.refit &&
  !u.deploy &&
  !u.station &&
  !['build', 'link', 'repair', 'salvage'].includes(u.order);
export const point = ([x, y]) => ({ x, y });
export const at = (u) => ({ x: u.gx, y: u.gy });

// An agent can reserve a site in its own plans. Only a physical
// worker can place it. Never infer occupancy from a rejected fog probe.
export function foundationPlanner(map, view, board) {
  const { width, height, terrain } = map,
    { own, enemies, fog, deposits } = view;
  const obstacles = [...own, ...enemies].filter((u) => u.kind !== 'drone');
  const pending = own
    .filter((u) => u.order === 'build' && !u.site)
    .map((u) => ({ ...at(u), kind: u.blueprint }));
  const sponsors = own.filter((u) => !u.build && (large(u) || u.kind === 'truck'));
  function clear(p, kind, root) {
    const r = large({ kind }) ? 1 : 0;
    if (!sponsors.some((u) => dist(p, u) <= (large(u) ? 9.5 : 4.98))) return false;
    for (let y = p.y - r - 1; y <= p.y + r + 1; y++)
      for (let x = p.x - r - 1; x <= p.x + r + 1; x++) {
        const inside = Math.abs(x - p.x) <= r && Math.abs(y - p.y) <= r;
        if (x < 0 || x >= width || y < 0 || y >= height) {
          if (inside) return false;
          continue;
        }
        const i = x + y * width;
        if (terrain[i] === 1 || terrain[i] === 3) {
          if (inside) return false;
          continue;
        }
        if (fog[i] !== 2) return false;
      }
    const conflict = (u) =>
      Math.max(Math.abs(p.x - u.x), Math.abs(p.y - u.y)) <
      r + (large(u) ? 3 : radius(u) ? 0.51 + radius(u) : 1.5);
    if (obstacles.some((u) => u !== root && conflict(u)) || pending.some(conflict)) return false;
    // Don't seal the last usable face or put a wall across the apron.
    return !deposits.some((d) => dist(p, d) < r + 2.17) && board.clear(p, p, r + 0.48);
  }
  function site(kind, goal, reach = 5) {
    let best,
      bid = Infinity;
    for (let y = Math.round(goal.y) - reach; y <= goal.y + reach; y++)
      for (let x = Math.round(goal.x) - reach; x <= goal.x + reach; x++) {
        const p = { x, y },
          d = dist(p, goal);
        if (d > reach || d >= bid || !clear(p, kind)) continue;
        const score = d + enemies.filter((e) => !e.down && board.inRange(e, p, e, 1)).length * 4;
        if (score < bid) {
          bid = score;
          best = p;
        }
      }
    return best;
  }
  // Only for an actual rescue clock. A worker boxed in by mineral beds
  // needs a new line of sight before ordering a 3x3 foundation. Use the
  // public ground and known threats to pick a survey position, then leave
  // the placement decision to clear() on the next observation.
  function rescueApproach(worker) {
    let best,
      bid = Infinity;
    const cx = Math.round(worker.x),
      cy = Math.round(worker.y);
    for (let y = Math.max(3, cy - 10); y <= Math.min(height - 4, cy + 10); y++)
      for (let x = Math.max(3, cx - 10); x <= Math.min(width - 4, cx + 10); x++) {
        const p = { x, y };
        if (!board.clear(p, p, 2.42) || deposits.some((d) => dist(d, p) < 3.17)) continue;
        for (const [dx, dy] of [
          [2.32, 0],
          [-2.32, 0],
          [0, 2.32],
          [0, -2.32],
        ]) {
          const q = { x: x + dx, y: y + dy };
          const d = dist(q, worker);
          if (d < 0.45 || d >= bid || !board.clear(q, q, radius(worker))) continue;
          const cost =
            d +
            (board.clear(worker, q, radius(worker)) ? 0 : 3) +
            enemies.filter((e) => board.inRange(e, q, e, 1.5)).length * 10;
          if (cost < bid) {
            bid = cost;
            best = q;
          }
        }
      }
    return best;
  }
  return { site, clear, rescueApproach };
}

// Legacy duel openers use the same construction protocol. Resolve their
// suggested sites after repair/crew orders so a worker can't be used twice.
export function assignBuilders(view, commands) {
  const pending = view.own.filter((u) => u.order === 'build' && !u.site);
  const busy = new Set(commands.filter((a) => a.op !== 'build').map((a) => a.id));
  const assigned = new Set();
  return commands.flatMap((a) => {
    if (a.op !== 'build') return [a];
    if (assigned.has(a.kind) || pending.some((u) => u.blueprint === a.kind)) return [];
    const worker = near(
      a,
      view.own.filter((u) => readyWorker(u) && !busy.has(u.id)),
    );
    if (!worker) return [];
    busy.add(worker.id);
    assigned.add(a.kind);
    return [{ ...a, id: worker.id }];
  });
}

// Public rich belts and their sheltered approaches. Each starting zone
// has more than one option if a site has been seen under attack or drained.
export function expansionSites(map, team, deposits) {
  const reverse = ([x, y]) => [map.width - 1 - x, map.height - 1 - y];
  const starts = map.bases.map(point);
  if (starts.length === 2) {
    const sites = [
      [10, 33],
      [20, 6],
      [18, 30],
      [7, 8],
    ];
    return (team ? sites.map(reverse) : sites).map(point).map(anchorage);
  }
  return [
    [
      [22, 34],
      [13, 19],
      [18, 9],
      [38, 34],
    ],
    [
      [47, 19],
      [38, 34],
      [42, 9],
      [22, 34],
    ],
    [
      [18, 9],
      [42, 9],
      [13, 19],
      [47, 19],
    ],
  ][team]
    .map(point)
    .map(anchorage);
  // Pick a usable apron near each belt, not a tile in the mineral itself.
  // This is computed once from public rock and elevation, before first sight.
  function anchorage(goal) {
    let best = goal,
      score = Infinity;
    for (let dy = -5; dy <= 5; dy++)
      for (let dx = -5; dx <= 5; dx++) {
        const p = { x: goal.x + dx, y: goal.y + dy };
        if (p.x < 3 || p.y < 3 || p.x >= map.width - 3 || p.y >= map.height - 3) continue;
        const ore = deposits.filter((d) => dist(p, d) < 10);
        if (ore.length < 2 || ore.some((d) => dist(p, d) < 3.6)) continue;
        let rock = 0;
        for (let y = p.y - 3; y <= p.y + 3; y++)
          for (let x = p.x - 3; x <= p.x + 3; x++) {
            if (map.terrain[x + y * map.width] === 1)
              rock += Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= 2 ? 50 : 1;
          }
        const value =
          dist(goal, p) +
          rock * 0.5 -
          ore.reduce((n, d) => n + (d.capacity / 480) * (10 - dist(p, d)) * 0.29, 0);
        if (value < score) {
          best = p;
          score = value;
        }
      }
    return best;
  }
}
export function safeApproach(from, goal, board, worker) {
  for (const d of [0, 0.7, -0.7, 1.57, -1.57, 2.5, -2.5, Math.PI]) {
    const q = step(goal, bearing(goal, from) + d, 2.36);
    if (board.clear(q, q, radius(worker))) return q;
  }
  return goal;
}
