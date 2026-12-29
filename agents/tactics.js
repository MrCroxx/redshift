import { flying } from '../roster.js';
import { hit } from '../field-guide.js';
import { bearing, combat, dist, gap, large, radius, range, segmentDistance, step } from './field.js';

const angles = [0, 0.5, -0.5, 1, -1, 1.42, -1.42];
const ready = (u) => !u.silent && !u.deploy && u.cd <= 10;
const armor = { hq: 3, factory: 2, turret: 2, tank: 3, truck: 1, guard: 0, drone: 0 };
const priority = {
  tank: 11,
  guard: 8,
  turret: 9,
  truck: 5,
  hq: 4,
  factory: 2,
  drone: 2,
  flak: 9,
  bulwark: 7,
  lance: 12,
  warden: 7,
  fan: 8,
  listener: 4,
  augur: 4,
  well: 2,
  reef: 4,
  microphone: 2,
  jammer: 3,
  beacon: 5,
  prism: 5,
  outrider: 7,
  breaker: 12,
  skitter: 8,
  spitter: 11,
  needle: 9,
  arc: 11,
  bastion: 11,
  snare: 9,
  lens: 10,
  lab: 4,
  mortar: 13,
  gunship: 15,
  urchin: 10,
  borer: 12,
  kite: 10,
  driver: 15,
  armory: 6,
  spire: 6,
  ring: 6,
};
// For types without a specific priority use the public tactical roles.
function threatPriority(e) {
  const roles = e.stats?.roles || [];
  if (roles.includes('bomber') || roles.includes('siege')) return 15;
  if (roles.includes('anti-support')) return 13;
  if (roles.includes('interceptor') || roles.includes('protection')) return 12;
  if (roles.includes('slow') || roles.includes('anti-group')) return 11;
  if (roles.includes('relay') || roles.includes('skirmisher')) return 10;
  if (roles.includes('repair') || roles.includes('defence')) return 9;
  if (roles.includes('scout') || roles.includes('airfield')) return 7;
  if (roles.includes('arsenal')) return 6;
  return e.stats?.damage ? 8 : roles.includes('research') ? 4 : 1;
}
const expectedHit = (u, e) =>
  u.stats ? hit(u, e) : u.kind === 'guard' ? 8 - armor[e.kind] : 34 - Math.max(0, armor[e.kind] - 2);
const harm = (u) =>
  u.siege ? 56 : u.stats?.damage || { tank: 33, guard: 7, turret: 16, hq: 10 }[u.kind] || 0;

export function tactics(view, field, states, force, home, order) {
  const { own, enemies, tick } = view;
  const guns = enemies.filter((e) => !e.down && !e.vacant && !e.constructing && range(e));
  const friendly = own.filter(combat);
  const active = force.filter((u) => !u.deploy && !u.siege && !u.silent);
  const available = new Set(active);
  const mem = (u) => states.get(u.id);
  const nearest = (u, targets) => targets.reduce((a, b) => (!a || dist(u, b) < dist(u, a) ? b : a), null);
  const reachable = new Map(active.map((u) => [u, enemies.filter((e) => field.inRange(u, e))]));
  function move(u, p, intent, assist) {
    order(u, 'move', { x: p.x, y: p.y, intent, ...(assist && { assist: assist.id }) });
    field.reserved.set(u.id, p);
    available.delete(u);
    mem(u).moving = intent;
  }
  const exposure = (p, unit = p) => {
    // A ground position and the airspace over it have different counters.
    const air = flying(unit.kind);
    const target = air ? { ...p, kind: unit.kind } : p;
    return guns.reduce(
      (value, e) =>
        value +
        (field.inRange(e, target, e, 0.4) ? (air ? (e.stats?.antiAir?.damage ?? harm(e)) : harm(e)) : 0),
      0,
    );
  };
  // Shift the blocker sideways to a separate patch of ground. Never ask
  // both units to dodge each other, or send the screening unit into more fire.
  function shoulder(blocker, from, to, urgent) {
    if (!available.has(blocker)) return;
    const m = mem(blocker);
    if (m.yieldUntil > tick || m.fallUntil > tick) return;
    const targets = reachable.get(blocker);
    const vulnerable = m.loss && blocker.hp < blocker.max * 0.5;
    const nearShot = targets.length && blocker.kind === 'tank' && blocker.cd < 7;
    if (!urgent && mem(from).stuck < 3 && (vulnerable || nearShot)) return;
    const a = bearing(from, to),
      baseRisk = exposure(blocker);
    let best,
      score = Infinity;
    const offsets = mem(from).stuck >= 3 ? [0, 0.42, -0.42, 0.96, -0.96] : [0, 0.42, -0.42];
    for (const side of [-1, 1])
      for (const offset of offsets)
        for (const d of [0.76, 1.45, 2.05]) {
          const p = step(blocker, a + (side * Math.PI) / 2 + offset, d);
          if (segmentDistance(from, to, p) < radius(from) + radius(blocker) + 0.15) continue;
          if (field.lane(blocker, p)?.length !== 0) continue;
          const risk = exposure(p, blocker);
          if (risk > baseRisk + 4) continue;
          const covers = targets.some((e) => field.inRange(blocker, e, p));
          if (!urgent && targets.length && !covers) continue;
          const cost = Math.abs(1.32 - d) + (covers ? -1 : 0) + risk * 0.06 + Math.abs(offset);
          if (cost < score) {
            score = cost;
            best = p;
          }
        }
    return best;
  }
  function yieldLane(u, p, forUnit) {
    move(u, p, 'yield', forUnit);
    mem(u).yieldUntil = tick + 40;
  }

  function withdraw() {
    // Withdraw the most endangered units first. A single hit on a healthy
    // vehicle is rarely worth sacrificing its next volley. A unit exposed to
    // several weapons needs room *before* its last hit point disappears.
    const hurt = active
      .filter((u) => {
        const m = mem(u);
        if (m.loss) return true;
        // A pursuer may have caught up before the next shot. Replan only
        // when the current position and the previous exit are both lethal.
        if (m.coverUntil <= tick || u.hp > u.max * 0.27 || exposure(u) < u.hp) return false;
        return u.order !== 'move' || exposure({ x: u.gx, y: u.gy }, u) >= u.hp;
      })
      .sort((a, b) => a.hp / a.max - b.hp / b.max);
    for (const u of hurt) {
      if (!available.has(u)) continue;
      const m = mem(u),
        pressure = guns.filter((e) => field.inRange(e, u, e, 0.45));
      // If the last step already put solid cover between us and a nearby
      // gun, keep it. Do not mistake a hit from the last decision window
      // for a reason to run around the corner and expose the unit again.
      if (
        !pressure.length &&
        guns.some((e) => !e.siege && gap(e, u) <= range(e) + 0.45 && !field.clear(e, u, 0))
      )
        continue;
      const burst = pressure.reduce(
        (n, e) => n + (flying(u.kind) ? (e.stats?.antiAir?.damage ?? harm(e)) : harm(e)),
        0,
      );
      // Leave the line only when a second burst may be lethal or reserves
      // can take over. Isolated units keep firing through chip damage.
      const supported = friendly.some(
        (v) => v !== u && v.hp / v.max > 0.55 && dist(u, v) < 6 && !(mem(v)?.fallUntil > tick),
      );
      const urgent = u.hp <= Math.max(burst, m.loss) * 1.12 || u.hp <= u.max * 0.27;
      if (!urgent && (u.hp > u.max * 0.48 || !supported || m.loss < 0.08 * u.max)) continue;
      if (!urgent && m.coverUntil > tick) continue;
      if (m.loss && m.fallUntil > tick && u.order === 'move' && m.moved > 0.65) continue;
      const finish = reachable.get(u).some((e) => !e.down && range(e) && e.hp <= expectedHit(u, e));
      if (u.cd === 0 && finish && pressure.length === 1) continue;
      const threat = nearest(u, pressure.length ? pressure : guns);
      const dir = threat ? bearing(threat, u) : bearing(u, home);
      let best,
        score = -Infinity;
      const initial = exposure(u);
      // Against a wall, try a tangent along the tile edge before giving up.
      // Last resort: a short step into space vacated by a covering ally.
      for (const mode of ['retreat', 'wall', 'tight']) {
        if (mode !== 'retreat' && (best || !urgent)) break;
        const tight = mode === 'tight';
        const headings = mode === 'wall' ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : angles;
        for (const delta of headings)
          for (const d of tight ? [1.35] : [2.1, 3.2, 4.15]) {
            const p = step(u, mode === 'wall' ? delta : dir + delta, d);
            if (mode === 'wall' && threat && dist(threat, p) <= dist(threat, u)) continue;
            const lane = field.lane(u, p, tight);
            if (!lane || lane.length > 1) continue;
            const blocker = lane[0];
            if (blocker && mem(blocker)?.loss) continue;
            const room = blocker && shoulder(blocker, u, p, true);
            if (blocker && !room) continue;
            const risk = exposure(p, u);
            if (risk > initial || (risk === initial && (!m.loss || mode !== 'retreat'))) continue;
            const allies = friendly.filter((v) => v !== u && dist(field.at(v), p) < 4.8);
            const safety = threat ? Math.min(3.8, dist(threat, p) - dist(threat, u)) : 0;
            const value =
              (initial - risk) * 0.22 +
              safety +
              Math.min(2, allies.length) * 0.9 +
              (dist(u, home) - dist(p, home)) * 0.35 -
              d * 0.62 -
              (blocker ? 0.85 : 0);
            if (value > score) {
              best = { p, blocker, room };
              score = value;
            }
          }
      }
      if (!best) continue;
      if (best.blocker) yieldLane(best.blocker, best.room, u);
      move(u, best.p, 'withdraw');
      m.fallUntil = tick + 20;
      // A second retreat in quick succession signals an unsafe re-entry.
      // Hold a little longer but keep firing from the new position.
      m.coverUntil = tick + (m.coverUntil && tick < m.coverUntil + 20 ? 50 : 30);
    }
    for (const u of active) {
      if (!available.has(u)) continue;
      const m = mem(u);
      if ((m.fallUntil > tick || m.yieldUntil >= tick + 30) && u.order === 'move' && m.moved > 0.55) {
        field.reserved.set(u.id, { x: u.gx, y: u.gy });
        available.delete(u);
      }
    }
  }
  // Mobile weapons keep their target while driving. Screen a fast
  // close-range attacker with a short lateral step, keeping it inside
  // the weapon arc and leaving a separate lane for the heavier chassis.
  function kite() {
    const rush = guns.filter((e) => range(e) < 2.2 && e.stats?.speed);
    if (!rush.length) return;
    for (const u of available) {
      if (!u.stats?.mobileFire || mem(u).coverUntil > tick || mem(u).yieldUntil > tick) continue;
      const threat = nearest(
        u,
        rush.filter((e) => field.inRange(u, e) && dist(e, u) < range(e) + e.stats.speed * 1.18),
      );
      if (!threat) continue;
      const away = bearing(threat, u);
      const pressure = exposure(u);
      let best,
        score = 0;
      for (const a of [0, 0.58, -0.58, 1.07, -1.07])
        for (const d of [2.36, 1.54]) {
          const q = step(u, away + a, Math.min(d, u.stats.speed * 0.95));
          if (field.lane(u, q)?.length !== 0 || !field.inRange(u, threat, q) || exposure(q) > pressure)
            continue;
          const separation = Math.min(...rush.map((e) => dist(q, e) - range(e)));
          const value = separation + 0.34 * (dist(u, home) - dist(q, home)) - 0.08 * d;
          if (value > score) {
            best = q;
            score = value;
          }
        }
      if (best) move(u, best, 'kite');
    }
  }
  function standoff() {
    for (const u of available) {
      const min = u.stats?.minRange || 0;
      const secondary = u.stats?.secondary;
      const air = flying(u.kind) && !u.stats?.air;
      if (!min && !air) continue;
      const targets = reachable.get(u);
      const opensFire =
        secondary?.friendlyFire &&
        targets.length &&
        targets.every((e) => own.some((v) => !flying(v.kind) && dist(e, v) < secondary.range));
      const threatened = air
        ? guns.filter((e) => field.inRange(e, u, e, 0.47))
        : guns.filter((e) => !flying(e.kind) && gap(u, e) < min + 0.39);
      // Against a single AA gun in the open it can be worth finishing
      // the gun. Do not hover over a defended valley with no viable shot.
      if (
        air &&
        threatened.length === 1 &&
        targets.some((e) => e === threatened[0] && e.hp <= expectedHit(u, e) && u.cd <= 4)
      )
        continue;
      if (!opensFire && !threatened.length) continue;
      const threat = nearest(u, threatened) || nearest(u, targets);
      const away = bearing(threat, u);
      const initial = exposure(u);
      let best,
        score = -Infinity;
      for (const turn of angles) {
        for (const stepLength of air ? [3.6, 5.2] : [1.69, 2.62]) {
          const q = step(u, away + turn, stepLength);
          if (field.lane(u, q)?.length !== 0) continue;
          const risk = exposure(q, u);
          if (risk > initial) continue;
          const distance = gap(q, threat);
          if (distance < gap(u, threat) + 0.4) continue;
          const canReply = !opensFire && field.inRange(u, threat, q);
          const value =
            (initial - risk) * 0.21 +
            Math.min(distance, air ? 9 : min + 1.38) +
            (canReply ? 1.42 : 0) +
            (dist(u, home) - dist(q, home)) * 0.18 -
            stepLength * 0.29;
          if (value > score) {
            score = value;
            best = q;
          }
        }
      }
      // Moving a mortar ceases fire. A full order cycle gives the screen
      // room to clear its blast radius. Re-evaluate next observation.
      if (best) move(u, best, air ? 'evade' : opensFire ? 'hold-fire' : 'fall-back');
    }
  }
  function artillery() {
    // Use a screened tank for indirect fire when its normal weapon cannot
    // reach. Release it when the spotter loses sight or enemies rush inside.
    const emplaced = friendly.filter((v) => v.siege || v.deploy);
    for (const u of force.filter((u) => u.kind === 'tank' && u.faction !== 'array' && !u.deploy)) {
      const m = mem(u),
        targets = enemies.filter((e) => !e.down && !flying(e.kind) && gap(u, e) <= 9.5);
      const close = guns.some((e) => dist(u, e) < 4.6 && field.inRange(e, u, e, 1));
      const unsafe = targets.some(
        (e) => gap(u, e) >= 2.5 && own.some((v) => v.id !== u.id && !flying(v.kind) && dist(v, e) < 1.85),
      );
      if (u.siege) {
        if (targets.length) m.spotted = tick;
        if (close || unsafe || tick - m.spotted >= 25) {
          order(u, 'deploy', { intent: 'pack' });
          m.packed = tick;
        }
        continue;
      }
      if (!available.has(u) || m.coverUntil > tick || tick - m.packed < 80 || u.cd > 4) continue;
      if (m.loss || unsafe || close || reachable.get(u).some((e) => !e.down && range(e))) continue;
      if (emplaced.some((v) => dist(u, v) < 7)) continue;
      // The gun is immobile throughout setup. Keep direct fire if a
      // visible charger can reach it before the first indirect shot.
      if (
        guns.some(
          (e) =>
            range(e) < 2.2 &&
            dist(u, e) <= range(e) + (e.stats?.speed * (u.stats?.siegeWeapon?.setup ?? 35)) / 10 &&
            field.clear(e, u, radius(e)),
        )
      )
        continue;
      const siege = targets.some(
        (e) =>
          gap(u, e) >= 3.5 &&
          (large(e) ||
            (e.kind !== 'truck' &&
              !flying(e.kind) &&
              friendly.some(
                (v) =>
                  v !== u &&
                  dist(v, e) < dist(u, e) - 1.2 &&
                  dist(u, v) < 6.6 &&
                  !(mem(v)?.fallUntil > tick),
              ))),
      );
      if (!siege) continue;
      m.spotted = tick + 35;
      order(u, 'deploy', { intent: 'siege' });
      emplaced.push(u);
      available.delete(u);
    }
  }
  function clearTraffic() {
    // Low progress alone is not a traffic jam. Exclude units delivering fire,
    // reloading on target or about to reach their goal. Prefer a healthy screen
    // that can keep its firing arc; otherwise route the rear unit around it.
    for (const u of active) {
      const m = mem(u);
      if (!available.has(u) || !m.stuck || reachable.get(u).length || m.yieldUntil > tick) continue;
      const goal = { x: u.gx, y: u.gy },
        dir = u.face;
      const front = step(u, dir, 2.55);
      const blocked = m.stuck >= 3 && m.moved < 0.2;
      const blocker = nearest(
        u,
        own.filter(
          (v) =>
            v !== u &&
            (combat(v) || (blocked && radius(v))) &&
            dist(v, u) < radius(u) + radius(v) + 0.9 &&
            dist(front, v) < (blocked ? 2.76 : 2.43) &&
            segmentDistance(u, front, v) < radius(u) + radius(v) + 0.23,
        ),
      );
      if (!blocker) continue;
      const room = shoulder(blocker, u, front, false);
      if (room) {
        yieldLane(blocker, room, u);
        available.delete(u);
        continue;
      }
      let best,
        score = -Infinity;
      for (const side of [-1, 1])
        for (const offset of [0.76, 1.16, 1.58, 1.91, 2.36])
          for (const d of [2.08, 1.21]) {
            const p = step(u, dir + side * offset, d);
            if (field.lane(u, p)?.length !== 0) continue;
            const value =
              dist(u, goal) -
              dist(p, goal) +
              d * 0.48 -
              0.12 * exposure(p) +
              (guns.some((e) => field.inRange(u, e, p)) ? 2 : 0);
            if (value > score) {
              best = p;
              score = value;
            }
          }
      // A unit pinned between an anchored gun and a ridge may have to
      // back out of a pocket before the normal pathfinder can turn it.
      if (blocked && !best) {
        for (let i = 0; i < 24; i++) {
          const p = step(u, dir + (i * Math.PI) / 12, 1.35);
          if (field.lane(u, p)?.length !== 0) continue;
          const value = dist(u, goal) - dist(p, goal) - 0.12 * exposure(p);
          if (value > score) {
            best = p;
            score = value;
          }
        }
      }
      if (best) {
        move(u, best, 'bypass');
        m.yieldUntil = tick + 30;
      }
    }
  }
  function focusFire() {
    // Allocate only ready shots. Count expected damage so a whole platoon
    // doesn't all spend its next round finishing one badly damaged guard.
    const assigned = new Map();
    for (const u of [...available].sort((a, b) => a.cd - b.cd || a.id - b.id)) {
      const m = mem(u);
      const list = reachable.get(u);
      if (!list.length) continue;
      let target,
        score = -Infinity;
      for (const e of list) {
        const remaining = e.hp - (assigned.get(e.id) || 0);
        const value =
          (e.down || e.vacant
            ? -12
            : (u.stats?.antiAir || u.kind === 'flak') && flying(e.kind)
              ? 16
              : (priority[e.kind] ?? threatPriority(e))) +
          (remaining <= 0 ? -30 : remaining <= expectedHit(u, e) ? 8 : 5 * (1 - remaining / e.max)) -
          gap(u, e) * 0.45 +
          (m.focus === e.id ? 0.5 : 0) +
          (u.stats?.coating && !e.coated && e.stats?.speed
            ? e.stats.sensors.bearing
              ? 6
              : e.stats.mobileFire || e.stats.speed > 3
                ? 3.2
                : 0
            : 0) +
          (u.stats?.vsBuilding > 0 && !radius(e) && !flying(e.kind)
            ? u.stats.restoreOnBuilding
              ? 12
              : 6
            : 0) +
          (u.stats?.bonusTargets?.includes(e.kind) ? 7 : 0) -
          (u.stats?.secondary?.friendlyFire
            ? own.filter((v) => !flying(v.kind) && dist(e, v) < u.stats.secondary.range).length * 12
            : 0) +
          (u.stats?.secondary &&
          enemies.some((v) => v !== e && !flying(v.kind) && dist(e, v) < u.stats.secondary.range)
            ? 3
            : 0);
        if (value > score) {
          score = value;
          target = e;
        }
      }
      if (ready(u)) {
        assigned.set(target.id, (assigned.get(target.id) || 0) + expectedHit(u, target));
        if (u.order !== 'focus' || m.focus !== target.id) order(u, 'focus', { target: target.id });
        m.focus = target.id;
      } else if (u.order === 'move' && m.moving !== 'withdraw') order(u, 'stop');
      available.delete(u);
    }
  }

  // Each phase reserves the units it has ordered. Route decisions cannot
  // cancel a retreat or a safe shot made earlier in the same decision.
  withdraw();
  standoff();
  kite();
  artillery();
  clearTraffic();
  focusFire();
  return available;
}
