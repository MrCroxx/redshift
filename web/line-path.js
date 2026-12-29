// A stage prop is part of a paid factory order, never a combatant.
// Only the open spectator sees its final roll onto a cleared apron.
import { flying, radius, airfield } from '../roster.js';
import { ease, mix } from './kinematics.js';

export function exitRun(e, tick, lookup) {
  const r = radius[e.kind];
  let from = tick;
  for (let t = tick - 1; t >= Math.max(0, tick - 7); t--) {
    const units = lookup(t).frame.units;
    const line = units.find((u) => u.id === e.producer);
    if (!line || line.queue[0] !== e.kind || line.blocked) break;
    if (airfield(line.kind)) {
      if (
        units.some(
          (u) => flying(u.kind) && Math.hypot(u.x - line.x, u.y - line.y) < radius[u.kind] + r + 0.04,
        )
      )
        break;
      from = t;
      continue;
    }
    // Check the corridor all the way to the exit disc, not just its
    // centre. A crossing hauler gets the right of way until it leaves.
    const c = Math.cos(line.face),
      s = Math.sin(line.face);
    const occupied = units.some((u) => {
      if (!radius[u.kind] || flying(u.kind) !== flying(e.kind)) return false;
      const dx = u.x - e.x,
        dz = u.y - e.y;
      return (
        Math.hypot(Math.max(0, dx * c + dz * s, -1.4 - dx * c - dz * s), dz * c - dx * s) <
        radius[u.kind] + r + 0.01
      );
    });
    if (occupied) break;
    from = t;
  }
  return { ...e, tick, from };
}

// Distances are measured in field tiles. The rig always has the size
// and joints of the unit it will release. The work lift brings the
// chassis up through the floor and rolls it between the two cheeks.
export function loadingPose(u, prior, tick, ratio, departure) {
  const kind = u.queue?.[0];
  if (!kind || u.build || u.constructing) return;
  const p = mix(
    prior.queue?.[0] === kind && prior.left >= u.left ? (prior.progress ?? 0) : 0,
    u.progress ?? 0,
    ratio,
  );
  const run =
    departure?.kind === kind && tick >= departure.from && tick < departure.tick
      ? ease((tick + ratio - departure.from) / (departure.tick - departure.from))
      : 0;
  return rampPose(u, kind, p, run, departure);
}

export function rampPose(u, kind, p, run, departure) {
  if (airfield(u.kind)) {
    // A vertical release never owns space on the apron. The deck stays
    // below the flight layer until a legal take-off has been recorded.
    const lift = ease((p - 0.41) / 0.337);
    if (!lift) return;
    return {
      x: 0,
      z: 0,
      kind,
      run,
      depth: 0,
      lift,
      height: -0.853 + 1.397 * lift + 0.125 * ease((p - 0.77) / 0.19),
      vertical: true,
    };
  }
  const shell = !!u.brood,
    array = u.faction === 'array',
    hq = u.kind === 'hq';
  const side = shell ? (u.brood.right ? 0.7 : -0.7) : 0;
  const c = Math.cos(u.face),
    s = Math.sin(u.face);
  const lift = ease((p - (shell ? 0.62 : 0.31)) / (shell ? 0.24 : 0.34));
  if (!lift) return;
  const depth = mix(hq ? 0.51 : array ? 0.03 : 0.46, 1.418 - radius[kind], ease((p - 0.61) / 0.31));
  const x = mix(c * depth + s * side, departure ? departure.x - u.x : 0, run);
  const z = mix(s * depth - c * side, departure ? departure.y - u.y : 0, run);
  const h = (array ? 0.157 : shell ? 0.056 : 0.12) * (1 - run);
  return { x, z, kind, run, depth, lift, height: h - 1.26 * (1 - lift) };
}
