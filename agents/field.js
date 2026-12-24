// A local planner built from the same map and visible units as a JSONL client.
// Distances and expected hits are estimates from the public unit rules. The
// simulator still owns pathfinding, target legality, cooldowns and collision.
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const step = (p, angle, length) => ({
  x: p.x + Math.cos(angle) * length,
  y: p.y + Math.sin(angle) * length,
});
export const combat = (u) => !u.down && (u.kind === 'guard' || u.kind === 'tank');
export const radius = (u) => ({ guard: 0.405, tank: 0.68, truck: 0.56 })[u.kind] || 0;
export const range = (u) => (u.siege ? 9.5 : { guard: 4.25, tank: 5.5, turret: 6.6, hq: 6 }[u.kind] || 0);
export const large = (u) => u.kind === 'hq' || u.kind === 'factory';
export const gap = (p, e) =>
  large(e)
    ? Math.hypot(Math.max(0, Math.abs(p.x - e.x) - 1), Math.max(0, Math.abs(p.y - e.y) - 1))
    : dist(p, e);

export function segmentDistance(a, b, p) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const f = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
  return Math.hypot(p.x - a.x - f * x, p.y - a.y - f * y);
}

// Check a swept segment against the square footprint of one obstacle.
function intersects(a, b, x, y, half) {
  let enter = 0,
    exit = 1;
  for (const [delta, offset] of [
    [b.x - a.x, x - a.x],
    [b.y - a.y, y - a.y],
  ]) {
    if (Math.abs(delta) < 1e-6) {
      if (Math.abs(offset) > half) return false;
    } else {
      const t = (offset - half) / delta,
        u = (offset + half) / delta;
      enter = Math.max(enter, Math.min(t, u));
      exit = Math.min(exit, Math.max(t, u));
    }
  }
  return enter <= exit;
}

export function field(map, { own, enemies }) {
  const { width, height, terrain } = map;
  const units = [...own, ...enemies];
  const structures = units.filter((u) => large(u) || u.kind === 'turret');
  const ground = units.filter(radius);
  function clear(a, b, r) {
    const x0 = Math.round(Math.min(a.x, b.x) - r),
      x1 = Math.round(Math.max(a.x, b.x) + r);
    const y0 = Math.round(Math.min(a.y, b.y) - r),
      y1 = Math.round(Math.max(a.y, b.y) + r);
    if (x0 < 0 || y0 < 0 || x1 >= width || y1 >= height) return false;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = terrain[x + y * width];
        if ((t === 1 || (r && t === 3)) && intersects(a, b, x, y, 0.5 + r)) return false;
      }
    return !r || !structures.some((u) => intersects(a, b, u.x, u.y, (large(u) ? 1.5 : 0.5) + r));
  }
  function inRange(u, e, p = u, pad = 0) {
    if (u.down || !range(u) || (u.kind === 'tank' && e.kind === 'drone')) return false;
    const d = gap(p, e);
    return d <= range(u) + pad && (u.siege ? d >= 2.5 : e.kind === 'drone' || clear(p, e, 0));
  }
  // Reserve landing positions, not the whole route. Allow allies to vacate a
  // corridor, but never deliberately choose to drive through a wreck or enemy.
  const reserved = new Map();
  const at = (u) => reserved.get(u.id) || u;
  function lane(u, p, swap = false) {
    const r = radius(u);
    if (!clear(u, p, r)) return;
    const blockers = [];
    for (const other of ground) {
      if (u.id === other.id) continue;
      const otherAt = at(other),
        gap = r + radius(other);
      const occupied = dist(otherAt, p) < gap + 0.04;
      if (occupied && !swap) return;
      if (!occupied && segmentDistance(u, p, otherAt) >= Math.min(gap, dist(u, otherAt) - 0.001)) continue;
      if (
        !combat(other) ||
        other.team !== u.team ||
        other.siege ||
        other.deploy ||
        other.silent ||
        reserved.has(other.id)
      )
        return;
      blockers.push(other);
    }
    return blockers;
  }
  return { clear, inRange, lane, reserved, at };
}
