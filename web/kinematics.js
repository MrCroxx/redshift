import { HZ, W, H } from '../engine.js';

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export function ease(v) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}
export const mix = (a, b, t) => a + (b - a) * t;
export const arc = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Same tile-space disks as radius() in src/lib.rs. Air and ground
// movements use separate collision planes.
import { flying, radius, large } from '../roster.js';
const yaw = (angle) => Math.PI / 2 - angle;
const bearing = (shot) => Math.atan2(shot.bx - shot.x, shot.by - shot.y);
const hold = (angle) => ({ end: angle, speed: 0 });
export function recoil(age) {
  if (age < 0 || age >= 0.45) return 0;
  return Math.sin(age * 22) * Math.exp(-age * 9) * 1.79 * (1 - ease((age - 0.31) / 0.14));
}

// Angular velocities are radians per simulation step. Integrate once per
// tick and sample the same C1 curve at every display rate, even across +/-pi.
function steer(last, goal, rate, limit, remaining, locked) {
  const { end: start, speed: initial } = last;
  // If momentum carries us across the antipode, keep the original turn.
  const target = locked ? last.target : start + arc(goal - start);
  const error = target - start;
  let end, speed;
  // At mid-traverse the Hermite velocity is 1.5 * displacement / time
  // minus a quarter of the incoming velocity. Braking against a previous
  // turn can exceed the speed limit even when the new target is nearby.
  if (
    remaining > 1 &&
    (locked ? last.cruise : Math.abs((1.5 * error) / remaining - initial * 0.25) > 0.55)
  ) {
    // A long traverse needs a cruise phase. Reserve one tick for spinning
    // up and one for braking, integrating the initial velocity exactly.
    speed = locked ? last.cruise : (error - 0.5 * initial) / (remaining - 1);
    end = start + 0.5 * (initial + speed);
    return { start, initial, end, speed, target, cruise: speed };
  } else if (remaining > 0) {
    // The next segment of a Hermite move, braking to rest at the release
    // tick. There is no shot-frame override and no need to turn the hull.
    const a = ((3 * error) / remaining - 2 * initial) / remaining;
    const b = (initial - (2 * error) / remaining) / (remaining * remaining);
    end = start + initial + a + b;
    speed = initial + 2 * a + 3 * b;
  } else {
    // Closed-form, critically damped response. Limit how far ahead the
    // servo can command to keep short path corrections from whipping it.
    const d = clamp(error, -limit / rate, limit / rate);
    const v = initial - rate * d;
    const decay = Math.exp(-rate);
    end = start + d + (v - d) * decay;
    speed = (initial - rate * v) * decay;
  }
  return { start, initial, end, speed, target };
}
function angleAt({ start, initial, end, speed }, t) {
  return mix(start, end, ease(t)) + t * (1 - t) * (initial * (1 - t) - speed * t);
}

// The same tangent belongs to both sides of each tick. Harmonic means
// flatten stops and reversals and bound each axis to the simulated step.
function tangent(a, b) {
  return a * b > 0 ? (2 * a * b) / (a + b) : 0;
}
function segment(start, end, speed, next) {
  return { start, end, initial: speed ?? 0, speed: tangent(end - start, next - end) };
}

// Compensate for the steering lag with a short weighted path tangent.
// A stationary driver can pivot toward the first substantial movement.
// Once rolling, favour the next two steps over distant turns, and keep
// reversing through short backing manoeuvres instead of spinning in place.
function course(last, startX, startZ, path) {
  let x = 0,
    z = 0;
  const tank = path[0].kind === 'tank';
  const weights = [0.66, 1, 0.83, 0.41, 0.13];
  let i = 0;
  for (const b of path) {
    const dx = b.x - startX,
      dz = b.y - startZ;
    startX = b.x;
    startZ = b.y;
    if (!i && Math.hypot(dx, dz) < 0.06) continue;
    const w = weights[i++];
    x += w * dx;
    z += w * dz;
    if (i === weights.length) break;
  }
  if (Math.hypot(x, z) < 0.084) return;
  let heading = Math.atan2(x, z);
  if (tank && last && Math.abs(arc(heading - last.hull.end)) > 2.13) heading += Math.PI;
  return heading;
}

const deployed = (u) =>
  u.kind === 'fan' || u.kind === 'truck'
    ? u.deploy
      ? u.station
        ? u.deploy / 10
        : 1 - u.deploy / 40
      : +!!u.station
    : u.deploy
      ? u.siege
        ? u.deploy / 12
        : 1 - u.deploy / 35
      : Number(Boolean(u.siege));
function transition(old, target, time, length) {
  if (old?.target === target) return old;
  const start = old ? level(old, time) : target;
  return { start, target, time, length };
}
function level(change, time) {
  return mix(change.start, change.target, ease((time - change.time) / change.length));
}

// A partly grown shell stays in its own chamber during a queue
// shift. Return from a release or cancellation over several frames.
function fabrication(last, u) {
  const main = u.queue?.length && !u.build && !u.constructing ? (u.progress ?? 0) : 0;
  const other = u.brood?.progress ?? 0;
  const left = u.brood?.right ? other : main;
  const right = u.brood?.right ? main : other;
  const press = ease(main / 0.74) * (1 - ease((main - 0.76) / 0.24));
  const power = u.blocked ? 0 : ease(main / 0.095) * (1 - ease((main - 0.87) / 0.13));
  function stroke(value, prior) {
    const start = prior?.end ?? value;
    return { start, end: start + clamp(value - start, -0.157, 0.113) };
  }
  // Keep the hoist on a continuous rotation. A cancelled job may
  // jump back to zero from any angle. Limit its return stroke and
  // unwrap a normal rollover through the nearest whole turn.
  const start = last?.turn.end ?? main;
  const delta = main - start - Math.round(main - start);
  const turn = { start, end: start + clamp(delta, -0.056, 0.056) };
  return {
    turn,
    door: stroke(ease((main - 0.14) / 0.276), last?.door),
    advance: stroke(press, last?.advance),
    power: stroke(power, last?.power),
    ...(u.brood && { left: stroke(left, last?.left), right: stroke(right, last?.right) }),
  };
}
function sampleLine(m, ratio) {
  if (!m.line) return;
  const { turn, advance, power, left, right, door } = m.line;
  const sample = (v) => mix(v.start, v.end, ratio);
  return {
    fraction: sample(turn),
    door: sample(door),
    advance: sample(advance),
    power: sample(power),
    ...(left && { chambers: [sample(left), sample(right)] }),
  };
}

// Each actor owns only the current interval and six ticks of impact impulses.
// No mesh transforms are integrated in render time, so changing detail levels,
// pausing or rendering several ticks in one frame cannot reset a servo.
export function advanceMotion(last, u, tick, cue, impact, observer = -1, path) {
  const observedEnemy = observer !== -1 && u.team !== observer;
  const points = observer === -1 ? path : undefined;
  const prior = observedEnemy ? u : last?.u || u,
    time = tick / HZ,
    startX = points ? (last?.x?.end ?? prior.x) : prior.x,
    startZ = points ? (last?.z?.end ?? prior.y) : prior.y,
    point = points?.[0] ?? u,
    dx = point.x - startX,
    dz = point.y - startZ,
    travel = Math.hypot(dx, dz),
    tank = u.kind === 'tank',
    truck = u.kind === 'truck',
    tracked = tank || truck,
    infantry = u.kind === 'guard',
    lead = cue ? cue.tick - tick : -1;
  const shot = lead === 0 ? cue : last?.shot;
  const next = points?.[1] || point;
  const x = points && segment(startX, point.x, last?.x?.speed, next.x);
  const z = points && segment(startZ, point.y, last?.z?.speed, next.y);
  const courseYaw = points && !u.down && !truck ? course(last, startX, startZ, points) : undefined;
  let heading = yaw(u.face);
  if (courseYaw != null) {
    heading = courseYaw;
  } else if (tank && last) {
    // Ignore sub-track-length avoidance sidesteps when selecting a new
    // heading. A collision can change face even with no forward travel.
    heading = travel > 0.085 ? Math.atan2(dx, dz) : last.heading;
  }
  if (infantry && travel < 0.01 && courseYaw == null) heading = cue ? bearing(cue) : yaw(u.aim);
  // Trucks already steer in the simulation. Sample the actual wheel heading,
  // including a pivot at rest, without lagging behind a loaded turn.
  let hull;
  if (truck) {
    const start = last?.hull.end ?? heading;
    const raw = start + arc(heading - start);
    const inbound = arc(heading - yaw(prior.face));
    const outbound = points ? arc(yaw(next.face) - heading) : inbound;
    // A cubic B-spline rounds the ends of a pivot without a one-frame
    // overspeed when a stationary truck makes a short heading correction.
    const end = raw + (outbound - inbound) / 6;
    hull = { start, end, initial: last?.hull.speed ?? 0, speed: (inbound + outbound) / 2 };
  } else {
    hull = steer(last?.hull || hold(heading), heading, tank ? 1.19 : 1.5, tank ? 0.82 : 1.27);
  }
  const goal = cue ? bearing(cue) : tracked && u.aim === u.face ? heading : yaw(u.aim);
  // A unit produced in contact can fire on the very next tick. Give it a
  // plausible initial pose instead of spinning through a half turn at birth.
  const initial = hold(cue && lead <= 3 ? goal : yaw(u.aim));
  const aim = steer(last?.aim || initial, goal, 1.32, 0.65, lead, cue && last?.cue === cue);
  const along = dx * Math.sin(angleAt(hull, 0.5)) + dz * Math.cos(angleAt(hull, 0.5));
  // The sprung mass trails the driven wheels. A sudden stop loads the
  // opposite end of the suspension before the body returns to level.
  const speed = mix(last?.speed || 0, along, 0.52);
  const load = mix(last?.load || 0, clamp((speed - along) * 9, -1, 1), 0.64);
  const distance = (last?.distance || 0) + travel;
  const stride = (last?.stride || 0) + along;
  const moving = clamp(travel / 0.2);
  const run = mix(last?.run || 0, moving, 0.71);
  const disabled = transition(last?.disabled, Number(Boolean(u.down)), time, u.down ? 0.52 : 0.78);
  const work = transition(
    last?.work,
    +(u.work > 0 && u.order === 'mine' && !u.cargo && !u.kit),
    time,
    0.27,
  );
  const extension = transition(last?.extension, +!!u.job, time, u.job ? 0.78 : 0.48);
  // A moving needle keeps the rangefinder exposed. A sentry opens
  // its two optical stops while settling, reaching full span at 1 s.
  const optical = u.faction === 'array' && (u.kind === 'guard' || u.kind === 'needle');
  const measured = !u.silent && !u.coated && !u.resin && (u.kind === 'needle' || (u.still ?? 0) >= 4);
  const aperture = optical ? transition(last?.aperture, +measured, time, measured ? 0.6 : 0.29) : null;
  const scan = transition(last?.scan, +(u.pulse > 0), time, 0.35);
  const empty = u.faction === 'shell' ? transition(last?.empty, +!!u.vacant, time, 0.49) : null;
  const cutter = (last?.cutter || 0) + (8.5 / HZ) * level(work, time + 0.5 / HZ);
  const hits = last?.hits?.filter((h) => tick - h.tick < 6) || [];
  if (impact) hits.push(impact);
  const hit = impact || last?.hit;
  let failure = last?.failure;
  if (u.down && !last?.u.down) {
    // Freeze the damaged corner in vehicle coordinates. A second round
    // should rock the chassis without swapping the collapsed suspension.
    const incoming = (hit?.angle ?? hull.start + Math.PI) - hull.start;
    const side = -Math.sin(incoming);
    const nose = -Math.cos(incoming);
    const left = (hit?.angle ?? hull.start + Math.PI) - aim.start;
    failure = { side, nose, jaw: Math.sin(left) > 0 ? -1 : 1 };
  }
  return {
    prior,
    u,
    tick,
    hatch: last?.hatch,
    line: large(u) ? fabrication(last?.line, u) : undefined,
    online: prior.build && !u.build ? time + 1 / HZ : last?.online,
    shipment: truck ? transition(last?.shipment, +(u.order === 'build' && !u.site), time, 0.58) : null,
    heading,
    hull,
    aim,
    x,
    z,
    speed,
    load,
    prevLoad: last?.load || 0,
    along,
    travel,
    stride,
    distance,
    prevRun: last?.run || 0,
    run,
    disabled,
    work,
    extension,
    job: u.job ?? last?.job,
    empty,
    aperture,
    scan,
    cutter,
    prevCutter: last?.cutter || 0,
    shot,
    hit,
    failure,
    cue,
    hits: hits.length ? hits : null,
    restricted: observer !== -1,
  };
}

export function sampleMotion(m, ratio, tail = 0) {
  const { u, prior, tick, hit, shot, cue } = m;
  const time = (tick + ratio) / HZ + tail;
  const hull = angleAt(m.hull, ratio);
  const aim = angleAt(m.aim, ratio);
  const x = m.x ? angleAt(m.x, ratio) : mix(prior.x, u.x, ratio);
  const z = m.z ? angleAt(m.z, ratio) : mix(prior.y, u.y, ratio);
  const progress =
    m.travel > 0
      ? clamp(Math.hypot(x - (m.x?.start ?? prior.x), z - (m.z?.start ?? prior.y)) / m.travel)
      : 0;
  const fired = shot ? time - shot.tick / HZ : Infinity;
  const struck = hit ? time - hit.tick / HZ : Infinity;
  const countdown = cue ? cue.tick / HZ - time : Infinity;
  const down = level(m.disabled, time);
  const failedFor = u.down ? Math.max(0, time - m.disabled.time) : 0;
  const outage =
    u.down && !m.disabled.start
      ? ease(failedFor / 0.13) * (1 - 0.44 * Math.exp(-(((failedFor - 0.207) / 0.041) ** 2)))
      : down;
  const acquiring = cue && cue.tick > tick && countdown < 0.32;
  const lock = acquiring ? cue : shot;
  const weight = acquiring ? ease(1 - countdown / 0.32) : 1 - ease((fired - 0.1) / 0.36);
  const charged = m.restricted && u.cd > 0 ? (u.cd - ratio) / HZ : countdown;
  const charge = !u.silent && !u.deploy && !u.down && charged >= 0 ? ease(1 - charged / 0.6) : 0;
  const kick = recoil(fired);
  let heave = 0,
    roll = 0;
  if (m.hits)
    for (const h of m.hits) {
      const t = time - h.tick / HZ;
      const impulse = Math.sin(t * 21) * Math.exp(-t * 7.7) * h.force * (1 - ease((t - 0.42) / 0.18));
      heave += Math.cos(h.angle - hull) * impulse;
      roll += Math.sin(h.angle - hull) * impulse;
    }
  const shock = Math.hypot(heave, roll);
  return {
    time,
    hull,
    aim,
    lock,
    weight,
    charge,
    kick,
    shock,
    heave,
    roll,
    down,
    empty: m.empty ? level(m.empty, time) : 0,
    outage,
    line: sampleLine(m, ratio),
    failure: m.failure,
    struck,
    fired,
    x,
    z,
    load: mix(m.prevLoad, m.load, ease(ratio)),
    stride: m.stride - m.along * (1 - progress),
    distance: m.distance - m.travel * (1 - progress),
    run: mix(m.prevRun, m.run, ratio),
    yawSpeed: mix(m.hull.initial, m.hull.speed, ratio),
    work: level(m.work, time),
    shipment: m.shipment ? level(m.shipment, time) : 0,
    fill: mix(prior.fill ?? 0, u.fill ?? 0, ratio),
    extension: level(m.extension, time),
    scan: level(m.scan, time),
    aperture: m.aperture ? level(m.aperture, time) : 0,
    cutter: mix(m.prevCutter, m.cutter, ratio),
    deploy: mix(deployed(prior), deployed(u), ratio),
    loft: u.kind === 'tank' ? 0.69 * ease(mix(deployed(prior), deployed(u), ratio)) * (1 - down) : 0,
  };
}

// A smoothed corner can cut a footprint that neither simulation endpoint
// touches. Resolve against the squares in the presented view only. This
// constraint also applies after two passing movers push one another apart.
function outside(p, x, y, span, end) {
  const dx = p.x - x,
    dz = p.z - y;
  if (Math.abs(dx) >= span || Math.abs(dz) >= span) return false;
  // At ground breaking, the previous pose can still occupy the new site.
  // Use the face the simulation actually cleared. The nearest face alone
  // can push a truck into an adjacent rock and then back into the site.
  const alongX = Math.abs(end.x - x) >= span - 1e-5;
  const alongZ = Math.abs(end.y - y) >= span - 1e-5;
  if (alongX !== alongZ ? alongX : Math.abs(dx) > Math.abs(dz))
    p.x = x + (Math.sign(dx) || Math.sign(end.x - x) || 1) * span;
  else p.z = y + (Math.sign(dz) || Math.sign(end.y - y) || 1) * span;
  return true;
}

function constrain(a, buildings, land) {
  if (a.air) return false;
  const { pose: p, r, end } = a;
  let changed = false;
  for (const v of buildings) if (outside(p, v.x, v.y, (large(v) ? 1.5 : 0.5) + r, end)) changed = true;
  if (land) {
    const x0 = Math.max(0, Math.round(p.x - r)),
      x1 = Math.min(W - 1, Math.round(p.x + r));
    const z0 = Math.max(0, Math.round(p.z - r)),
      z1 = Math.min(H - 1, Math.round(p.z + r));
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const cell = land[x + z * W];
        if ((cell === 1 || cell === 3) && outside(p, x, z, 0.5 + r, end)) changed = true;
      }
  }
  return changed;
}

export function sampleFormation(actors, ratio, tail = 0, land) {
  const samples = new Map(),
    mobile = [],
    buildings = [];
  for (const { motion } of actors) {
    const { u, travel } = motion;
    const pose = sampleMotion(motion, ratio, tail);
    samples.set(u.id, pose);
    const r = radius[u.kind];
    // The shutter opens at the firing pose. A neighbouring smoothed
    // path may yield to it, but cannot shift the recorded muzzle.
    if (r) {
      const firing = ratio === 0 && motion.shot?.tick === motion.tick;
      mobile.push({ pose, r, travel: firing ? 0 : travel, end: u, air: flying(u.kind) });
    } else buildings.push(u);
  }
  for (const a of mobile) if (a.travel) constrain(a, buildings, land);
  for (let pass = 0; pass < 10; pass++) {
    let corrected = false;
    for (let i = 1; i < mobile.length; i++)
      for (let j = 0; j < i; j++) {
        const a = mobile[i],
          b = mobile[j];
        if (a.air !== b.air || !(a.travel + b.travel)) continue;
        const x = a.pose.x - b.pose.x,
          z = a.pose.z - b.pose.z,
          min = a.r + b.r;
        const d2 = x * x + z * z;
        if (d2 >= min * min - 1e-7 || d2 === 0) continue;
        const push = (min / Math.sqrt(d2) - 1) / (a.travel + b.travel);
        a.pose.x += x * push * a.travel;
        a.pose.z += z * push * a.travel;
        b.pose.x -= x * push * b.travel;
        b.pose.z -= z * push * b.travel;
        if (a.travel) constrain(a, buildings, land);
        if (b.travel) constrain(b, buildings, land);
        corrected = true;
      }
    if (!corrected) break;
  }
  return samples;
}
