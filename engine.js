import { signals, passive, sweep } from './sensors.js';
// Both spectators and the headless arena use this ABI. Only observe() crosses
// the boundary to an agent. Positions are measured in tiles, time in ticks.
export const W = 48,
  H = 30,
  HZ = 10,
  LIMIT = 6000,
  INTERVAL = 10;
export const kinds = ['hq', 'factory', null, 'turret', 'truck', 'guard', 'tank', 'drone'];
export const ops = [
  'idle',
  'move',
  'push',
  'focus',
  'stop',
  'train',
  'build',
  'mine',
  'deploy',
  'repair',
  'rally',
  'cancel',
  'silent',
  'normal',
  'scan',
  'mimic',
];
const errors = [
  'ok',
  'invalid',
  'blocked',
  'not-ore',
  'out-of-reach',
  'insufficient',
  'queue-full',
  'unit-cap',
  'deployed',
  'ground-only',
  'already-repairing',
  'sensor-cooldown',
  'silent-mode',
  'ore-busy',
];
export function engine(bytes) {
  const w = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  w.reset();
  const grid = (ptr) => new Uint8Array(w.memory.buffer, ptr, W * H).slice();
  const land = grid(w.ground());
  const mining = { cut: w.cut_ticks(), unload: w.unload_ticks(), payload: w.payload() };
  const costs = Object.fromEntries(
    kinds.flatMap((k, i) => (k ? [[k, [w.price(i), w.rare(i), w.duration(i)]]] : [])),
  );
  function state() {
    const ptr = w.view(),
      mem = w.memory.buffer;
    const [tick, result, m0, p0, m1, p1, n, s, k0, k1, count] = new Float32Array(mem, ptr, 11);
    const stride = 33;
    const a = new Float32Array(mem, ptr, 11 + stride * n + 6 * s + 4 * count);
    const units = [],
      shots = [],
      deposits = [];
    let i = 11;
    for (let j = 0; j < n; j++, i += stride) {
      const [
        id,
        team,
        k,
        x,
        y,
        hp,
        max,
        face,
        aim,
        order,
        gx,
        gy,
        cd,
        build,
        left,
        cargo,
        work,
        down,
        siege,
        deploy,
        rx,
        ry,
        q1,
        q2,
        q3,
        q4,
        q5,
        silent,
        pulse,
        mimic,
        recovery,
        sight,
        kit,
      ] = a.subarray(i, i + stride);
      units.push({
        id,
        team,
        kind: kinds[k],
        x,
        y,
        hp,
        max,
        face,
        aim,
        order: ops[order],
        ...(kinds[k] === 'truck' && {
          kit: !!kit,
          fill:
            cargo > 0
              ? (cargo / mining.payload) * (ops[order] === 'mine' ? 1 - work / mining.unload : 1)
              : ops[order] === 'mine' && !kit
                ? work / mining.cut
                : 0,
        }),
        gx,
        gy,
        cd,
        build,
        left,
        cargo,
        work,
        down,
        siege,
        deploy,
        rx,
        ry,
        silent: !!silent,
        pulse,
        mimic,
        recovery,
        sight,
        queue: [q1, q2, q3, q4, q5].filter(Boolean).map((v) => kinds[v]),
      });
    }
    for (let j = 0; j < s; j++, i += 6) {
      const [x, y, bx, by, k, team] = a.subarray(i, i + 6);
      shots.push({ x, y, bx, by, k, team });
    }
    for (let j = 0; j < count; j++, i += 4) {
      const [x, y, remaining, capacity] = a.subarray(i, i + 4);
      deposits.push({ x, y, remaining, capacity });
    }
    return {
      tick,
      deposits,
      result: result === -1 && tick >= LIMIT ? 2 : result,
      units,
      shots,
      mats: [m0, m1],
      fine: [p0, p1],
      kills: [k0, k1],
    };
  }
  let prev = state(),
    intel = [[], []];
  function reset() {
    w.reset();
    prev = state();
    intel = [[], []];
  }
  function step() {
    w.step();
    if (w.clock() % INTERVAL !== 0 || w.clock() === prev.tick) return;
    const frame = state();
    intel = [0, 1].map((team) => signals(team, frame, prev, grid(w.fog(team)), W, intel[team]));
    prev = frame;
  }
  function observe(team, frame, feedback = []) {
    const { tick, units, mats, fine } = frame,
      fog = grid(w.fog(team));
    const own = units.filter((u) => u.team === team);
    const enemies = units
      .filter((u) => u.team !== team && fog[Math.round(u.x) + W * Math.round(u.y)] === 2)
      .map(({ id, kind, x, y, hp, max, down, siege }) => ({ id, kind, x, y, hp, max, down, siege }));
    return {
      team,
      tick,
      deposits: frame.deposits.map(({ x, y, remaining, capacity }) => ({
        x,
        y,
        capacity,
        remaining: fog[x + W * y] === 2 ? remaining : null,
      })),
      materials: mats[team],
      precision: fine[team],
      own,
      enemies,
      contacts: intel[team].map((c) => ({ ...c })),
      fog: Array.from(fog),
      feedback,
      ...(tick === 0
        ? {
            map: {
              width: W,
              height: H,
              terrain: Array.from(land),
              bases: [
                [6, 17],
                [41, 12],
              ],
            },
            costs,
            mining,
            sensors: { passive, sweep },
            hz: HZ,
            limit: LIMIT,
            interval: INTERVAL,
          }
        : {}),
    };
  }
  function apply(team, a) {
    if (!a || typeof a !== 'object') return errors[1];
    const { id = 0, x = 0, y = 0, target = 0 } = a,
      op = ops.indexOf(a.op);
    const designated = op === 7 && ('x' in a || 'y' in a);
    if (designated && (a.x == null || a.y == null)) return errors[1];
    const arg = op === 5 || op === 6 ? kinds.indexOf(a.kind) : op === 7 ? +designated : target;
    if (
      op < 1 ||
      ![id, arg].every((v) => Number.isSafeInteger(v) && v >= 0 && v < 2 ** 32) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      x >= W ||
      y < 0 ||
      y >= H
    )
      return errors[1];
    return errors[w.order(team, id, op, x, y, arg)];
  }
  function resolve(frame, commands) {
    const replies = [[], []],
      accepted = [];
    // Rotate initiative for conflicting placements on a shared expansion.
    const first = (frame.tick / INTERVAL) & 1;
    for (const team of [first, 1 - first]) {
      for (const a of commands[team].slice(0, 64)) {
        const status = apply(team, a);
        replies[team].push(status);
        if (status === 'ok') accepted.push([team, a]);
      }
    }
    return { replies, accepted };
  }
  return { land, state, observe, resolve, apply, step, reset };
}
