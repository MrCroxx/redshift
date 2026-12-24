import { HZ } from '../engine.js';

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export function ease(v) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}
export const mix = (a, b, t) => a + (b - a) * t;
export const arc = (a) => Math.atan2(Math.sin(a), Math.cos(a));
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
  if (remaining > 0) {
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

const deployed = (u) => (u.deploy ? (u.siege ? u.deploy / 12 : 1 - u.deploy / 35) : Number(Boolean(u.siege)));
function transition(old, target, time, length) {
  if (old?.target === target) return old;
  const start = old ? level(old, time) : target;
  return { start, target, time, length };
}
function level(change, time) {
  return mix(change.start, change.target, ease((time - change.time) / change.length));
}

// Each actor owns only the current interval and six ticks of impact impulses.
// No mesh transforms are integrated in render time, so changing detail levels,
// pausing or rendering several ticks in one frame cannot reset a servo.
export function advanceMotion(last, u, tick, cue, impact, observer = -1) {
  const observedEnemy = observer !== -1 && u.team !== observer;
  const prior = observedEnemy ? u : last?.u || u,
    time = tick / HZ,
    dx = u.x - prior.x,
    dz = u.y - prior.y,
    travel = Math.hypot(dx, dz),
    tank = u.kind === 'tank',
    tracked = tank || u.kind === 'truck',
    infantry = u.kind === 'guard',
    lead = cue ? cue.tick - tick : -1;
  const shot = lead === 0 ? cue : last?.shot;
  let heading = yaw(u.face);
  if (tracked && last) {
    // Ignore sub-track-length avoidance sidesteps when selecting a new
    // heading. A collision can change face even with no forward travel.
    heading = travel > 0.085 ? Math.atan2(dx, dz) : last.heading;
    // Reverse out of the mining bay with the tools still facing the seam.
    if (travel > 0.085 && u.kind === 'truck' && u.order === 'mine' && u.cargo > 0) heading += Math.PI;
  }
  if (infantry && travel < 0.01) heading = cue ? bearing(cue) : yaw(u.aim);
  const hull = steer(last?.hull || hold(heading), heading, tracked ? 1.06 : 1.5, tracked ? 0.49 : 0.85);
  const goal = cue ? bearing(cue) : tracked && u.aim === u.face ? heading : yaw(u.aim);
  // A unit produced in contact can fire on the very next tick. Give it a
  // plausible initial pose instead of spinning through a half turn at birth.
  const initial = hold(cue && lead <= 3 ? goal : yaw(u.aim));
  const aim = steer(last?.aim || initial, goal, 1.32, 0.65, lead, cue && last?.cue === cue);
  const along = dx * Math.sin(angleAt(hull, 0.5)) + dz * Math.cos(angleAt(hull, 0.5));
  const distance = (last?.distance || 0) + travel;
  const stride = (last?.stride || 0) + along;
  const moving = clamp(travel / 0.2);
  const run = mix(last?.run || 0, moving, 0.71);
  const disabled = transition(last?.disabled, Number(Boolean(u.down)), time, u.down ? 0.52 : 0.78);
  const work = transition(last?.work, +(u.work > 0), time, 0.32);
  const scan = transition(last?.scan, +(u.pulse > 0), time, 0.35);
  const cutter = (last?.cutter || 0) + mix(travel * 1.56, 11 / HZ, level(work, time + 0.5 / HZ));
  const hits = last?.hits?.filter((h) => tick - h.tick < 6) || [];
  if (impact) hits.push(impact);
  const hit = impact || last?.hit;
  return {
    prior,
    u,
    tick,
    heading,
    hull,
    aim,
    along,
    travel,
    stride,
    distance,
    prevRun: last?.run || 0,
    run,
    disabled,
    work,
    scan,
    cutter,
    prevCutter: last?.cutter || 0,
    shot,
    hit,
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
  const fired = shot ? time - shot.tick / HZ : Infinity;
  const struck = hit ? time - hit.tick / HZ : Infinity;
  const countdown = cue ? cue.tick / HZ - time : Infinity;
  const down = level(m.disabled, time);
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
    struck,
    fired,
    x: mix(prior.x, u.x, ratio),
    z: mix(prior.y, u.y, ratio),
    stride: m.stride - m.along * (1 - ratio),
    distance: m.distance - m.travel * (1 - ratio),
    run: mix(m.prevRun, m.run, ratio),
    yawSpeed: mix(m.hull.initial, m.hull.speed, ratio),
    work: level(m.work, time),
    scan: level(m.scan, time),
    cutter: mix(m.prevCutter, m.cutter, ratio),
    deploy: mix(deployed(prior), deployed(u), ratio),
  };
}
