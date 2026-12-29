import {
  mobile,
  airfield,
  flying,
  fighter,
  radius as footprints,
  supportsAir,
  large,
  firingDistance as gap,
} from '../roster.js';
export { large, gap };
// The footprint is solid. Reserve the narrow strip just outside a
// production exit for moving traffic, including both nursery mouths.
export function runway(g, p, r = 0, far = 3.33) {
  if (!large(g) || airfield(g.kind) || !Number.isFinite(g.face)) return false;
  const dx = p.x - g.x,
    dy = p.y - g.y,
    c = Math.cos(g.face),
    s = Math.sin(g.face);
  const along = dx * c + dy * s,
    across = Math.abs(dy * c - dx * s);
  return along > 1.5 - r && along < far + r && across < r + (g.brood ? 1.38 : 0.93);
}

// A local planner built from the same map and visible units as a JSONL client.
// Distances and expected hits are estimates from the public unit rules. The
// simulator still owns pathfinding, target legality, cooldowns and collision.
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const step = (p, angle, length) => ({
  x: p.x + Math.cos(angle) * length,
  y: p.y + Math.sin(angle) * length,
});
export const combat = (u) =>
  !u.down && !u.vacant && !u.refit && !u.service && u.order !== 'leave' && fighter(u.kind);
export const radius = (u) => (flying(u.kind) ? 0 : footprints[u.kind] || 0);
export const range = (u) =>
  u.siege ? 9.5 : u.stats?.range || { guard: 4.25, tank: 5.5, turret: 6.6, hq: 6 }[u.kind] || 0;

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
  const structures = units.filter((u) => !mobile(u.kind));
  const ground = units.filter(radius);
  function clear(a, b, r) {
    if (b.x < 0 || b.y < 0 || b.x > width - 1 || b.y > height - 1) return false;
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
  // Predict an array firing solution from friendly observations only. An
  // opponent's cooldown, stillness and radio topology are never provided.
  const level = (p) => terrain[Math.round(p.x) + width * Math.round(p.y)] === 2;
  const eyes = own.filter(
    (u) =>
      u.faction === 'array' &&
      !u.build &&
      !u.silent &&
      !u.resin &&
      !u.deploy &&
      (u.station ||
        ['beacon', 'needle', 'lens', 'iris', 'tripod'].includes(u.kind) ||
        (['guard', 'kite', 'weaver'].includes(u.kind) &&
          (u.still >= 10 || u.stats?.sensors?.bearing === 'always'))),
  );
  const drones = own.filter(
    (u) => u.kind === 'drone' || u.kind === 'iris' || (u.kind === 'weaver' && !u.resin),
  );
  function bearingPair(p, e, shooter = p, candidate) {
    if (flying(e.kind)) return null;
    const seen = [];
    // A projected guard anchors after one second at rest. Replace its
    // old position so that a mobile sensor can never pair with itself.
    const sources =
      candidate && !candidate.resin ? [candidate, ...eyes.filter((v) => v.id !== candidate.id)] : eyes;
    for (const v of sources) {
      if (v === shooter || (shooter.id != null && v.id === shooter.id)) continue;
      const reach = v.sight + (flying(v.kind) ? 0 : level(v) ? 2.5 : level(e) ? -1.75 : 0);
      const a = dist(v, e);
      if (a > reach || (!flying(v.kind) && !clear(v, e, 0))) continue;
      if (
        (dist(v, p) > 7 || !clear(v, p, 0)) &&
        !drones.some(
          (d) =>
            d !== v &&
            (v.id == null || d.id !== v.id) &&
            dist(d, p) <= 11 &&
            dist(d, v) <= 11 &&
            (d.kind !== 'weaver' || (clear(d, v, 0) && clear(d, p, 0))),
        )
      )
        continue;
      for (const peer of seen) {
        const b = dist(peer, e),
          c = dist(peer, v);
        if (c >= 3 && a * a + b * b - c * c <= Math.sqrt(3) * a * b) return [peer, v];
      }
      seen.push(v);
    }
    return null;
  }
  function inRange(u, e, p = u, pad = 0) {
    if (u.down || u.vacant || u.constructing || !range(u) || (!supportsAir(u.kind) && flying(e.kind)))
      return false;
    const d = gap(p, e);
    if (d < (u.stats?.minRange ?? 0)) return false;
    const reach = flying(e.kind)
      ? (u.stats?.antiAir?.range ?? (u.kind === 'flak' ? 8.5 : range(u)))
      : range(u);
    const extra =
      d > reach + pad &&
      d <= reach + pad + (u.stats?.fix ?? 3) &&
      u.faction === 'array' &&
      ['lance', 'tank', 'lens', 'driver', 'eclipse', 'obelisk'].includes(u.kind) &&
      u.team === own[0]?.team &&
      bearingPair(p, e, u);
    return (
      (d <= reach + pad || !!extra) &&
      (u.siege ? d >= 2.5 : u.stats?.indirect || flying(u.kind) || flying(e.kind) || clear(p, e, 0))
    );
  }
  // Reserve landing positions, not the whole route. Allow allies to vacate a
  // corridor, but never deliberately choose to drive through a wreck or enemy.
  const reserved = new Map();
  const at = (u) => reserved.get(u.id) || u;
  function lane(u, p, swap = false) {
    if (flying(u.kind)) {
      if (
        p.x < 0 ||
        p.x >= width ||
        p.y < 0 ||
        p.y >= height ||
        units.some(
          (v) =>
            flying(v.kind) &&
            v.id !== u.id &&
            dist(at(v), p) < footprints[v.kind] + footprints[u.kind] + 0.04,
        )
      )
        return;
      return [];
    }
    const r = radius(u);
    if (!clear(u, p, r)) return;
    const blockers = [];
    for (const other of ground) {
      if (u.id === other.id) continue;
      const otherAt = at(other),
        gap = r + radius(other);
      const occupied = dist(otherAt, p) < gap + 0.04;
      if (occupied && !swap) return;
      if (!occupied && segmentDistance(u, p, otherAt) >= Math.min(gap, dist(u, otherAt) - 0.001))
        continue;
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
  return { clear, inRange, bearingPair, lane, reserved, at, high: level };
}
