import { flying } from '../roster.js';
import { bearing, dist, large, radius, step, runway } from './field.js';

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
  const obstacles = [...own, ...enemies].filter((u) => !flying(u.kind));
  const pending = own
    .filter((u) => u.order === 'build' && !u.site)
    .map((u) => ({ ...at(u), kind: u.blueprint }));
  const sponsors = own.filter((u) => !u.build && ['factory', 'hq', 'truck'].includes(u.kind));
  // Leave a standing place on at least one side. Public terrain, visible
  // structures and friendly kits are enough to rule out a sealed pocket.
  function accessible(p, r) {
    const hull = radius({ kind: 'truck' });
    const offset = r + 0.5 + hull + (view.rules?.construction?.clearance ?? 0.14) / 2;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      for (const side of r ? [0, -0.62, 0.62, -1.24, 1.24] : [0, -0.32, 0.32]) {
        const q = { x: p.x + dx * offset - dy * side, y: p.y + dy * offset + dx * side };
        if (
          board.clear(q, q, hull) &&
          !pending.some(
            (u) => Math.max(Math.abs(u.x - q.x), Math.abs(u.y - q.y)) <= hull + (large(u) ? 1.5 : 0.5),
          )
        )
          return true;
      }
    }
    return false;
  }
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
    // Preserve each launch lane, including the offset mouths of a
    // shell factory. Scaffolds have a facing too.
    if (own.some((g) => runway(g, p, r + 0.62, 5.84))) return false;
    // A travelling kit has no facing yet. Keep a turning apron on
    // every possible face until its worker sets the foundations.
    if (pending.some((g) => large(g) && Math.max(Math.abs(p.x - g.x), Math.abs(p.y - g.y)) < 4.55 + r))
      return false;
    // Don't seal the last usable face or put a wall across the apron.
    return (
      !deposits.some((d) => dist(p, d) < r + 2.17) &&
      board.clear(p, p, r + 0.48) &&
      (!!root || accessible(p, r))
    );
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

// Rank expansion pads from the public mineral survey, independently of
// ownership or remaining deposits. A farm needs a clear working ring and
// at least two ore faces nearby. Distance and enemy approaches decide risk.
export function expansionSites(map, team, deposits) {
  const starts = map.bases.map(point);
  const home = starts[team],
    rivals = starts.filter((p) => p !== home);
  const sites = [];
  const { width, height, terrain } = map;
  // Sample each tile once even where several seams share it.
  const visited = new Uint8Array(width * height);
  for (const ore of deposits) {
    if (dist(home, ore) > 52) continue;
    for (let y = Math.max(3, ore.y - 7); y <= Math.min(height - 4, ore.y + 7); y++) {
      for (let x = Math.max(3, ore.x - 7); x <= Math.min(width - 4, ore.x + 7); x++) {
        const i = x + y * width;
        if (visited[i]) continue;
        visited[i] = 1;
        const p = { x, y },
          travel = dist(home, p);
        if (travel < 10 || travel > 47) continue;
        const exposure = dist(near(p, rivals), p);
        if (exposure < 11 || exposure < travel * 0.64) continue;
        let blocked = false;
        for (let j = y - 2; j <= y + 2 && !blocked; j++)
          for (let k = x - 2; k <= x + 2; k++) {
            const tile = terrain[j * width + k];
            if (tile === 1 || tile === 3) {
              blocked = true;
              break;
            }
          }
        if (blocked) continue;
        let count = 0,
          value = 0;
        for (const d of deposits) {
          const a = dist(d, p);
          if (a < 3.58) {
            blocked = true;
            break;
          }
          if (a > 8.4) continue;
          // Discount the starting seams, already served by the home base.
          if (dist(d, home) < 9.5) continue;
          count++;
          value += (d.capacity / 240) * (10 - a);
        }
        if (!blocked && count >= 2)
          sites.push({ p, score: value - 0.97 * travel - Math.max(0, travel + 7 - exposure) * 0.6 });
      }
    }
  }
  const chosen = [];
  for (const { p } of sites.sort((a, b) => b.score - a.score)) {
    if (chosen.every((v) => dist(p, v) > 10)) chosen.push(p);
    if (chosen.length === 6) break;
  }
  return chosen;
}
export function safeApproach(from, goal, board, worker) {
  for (const d of [0, 0.7, -0.7, 1.57, -1.57, 2.5, -2.5, Math.PI]) {
    const q = step(goal, bearing(goal, from) + d, 2.36);
    if (board.clear(q, q, radius(worker))) return q;
  }
  return goal;
}

// Friendly units can temporarily pass through a door, but may not
// park on a finished chassis. Do not try to move a hostile blockader.
export function releaseLane(view, board, used, send) {
  const exits = view.own.filter((g) => g.blocked && large(g));
  for (const u of view.own) {
    if (
      used.has(u.id) ||
      !radius(u) ||
      u.still < 8 ||
      u.siege ||
      u.deploy ||
      u.station ||
      u.down ||
      u.vacant ||
      u.refit ||
      u.silent ||
      u.work ||
      !['idle', 'push', 'focus', 'mine', 'salvage', 'move'].includes(u.order)
    )
      continue;
    const g = exits.find((g) => runway(g, u, radius(u)));
    if (!g) continue;
    const sign = (u.y - g.y) * Math.cos(g.face) - (u.x - g.x) * Math.sin(g.face) < 0 ? -1 : 1;
    for (const a of [1.13, -1.13, 0.48, -0.48, 0, 1.48, -1.48]) {
      const q = step(u, g.face + sign * a, 2.17);
      if (
        !board.clear(u, q, radius(u)) ||
        exits.some((e) => runway(e, q, radius(u))) ||
        [...view.own, ...view.enemies].some(
          (v) => v !== u && dist(q, v) < radius(u) + radius(v) + 0.09,
        ) ||
        view.enemies.some((e) => board.inRange(e, q) && !board.inRange(e, u))
      )
        continue;
      u.yielding = true;
      send(u, 'move', { ...q, intent: 'yield' });
      break;
    }
  }
}
