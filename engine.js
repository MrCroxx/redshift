import { signals, passive, sweep } from './sensors.js';
import { acoustics, propagation } from './acoustics.js';
import { config, kinds, readCatalog, factions } from './roster.js';
export { kinds };
// Both spectators and the headless arena use this ABI. Only observe() crosses
// the boundary to an agent. Positions are measured in tiles, time in ticks.
export const W = 60,
  H = 38,
  HZ = 10,
  LIMIT = 6000,
  INTERVAL = 10;

export const base = [7, 21];
export const bases = [base, [W - 1 - base[0], H - 1 - base[1]]];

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
  'refit',
  'link',
  'leave',
  'board',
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
  'refitting',
  'cargo-loaded',
  'link-full',
  'shell-claimed',
];
// Evaluate one terrain cell using the same tile centre and f32 distance
// as Game::see. Used for the spectator probe and shot attribution only.
export function tileSight(game, u, p) {
  const ground = game.land[p.x + p.y * W];
  const high = game.land[Math.round(u.x) + W * Math.round(u.y)] === 2;
  const flying = u.kind === 'drone';
  const base = u.build ? 3 : u.sight;
  const reach = flying
    ? base
    : high
      ? base + (u.build ? 0 : 2.5)
      : ground === 2 && game.setup !== null
        ? Math.max(2, base - 1.75)
        : base;
  const round = Math.fround,
    x = round(u.x - p.x),
    y = round(u.y - p.y);
  const d = round(Math.sqrt(round(round(x * x) + round(y * y))));
  const clear = flying || ground === 1 || game.clear(u, p);
  const seen = !u.down && !u.vacant && clear && d <= reach;
  return { seen, clear, reach, d, bonus: reach - base };
}

export function engine(bytes, options) {
  const w = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  const setup = config(options),
    sides = setup?.factions ?? ['human', 'human'];
  const init = () =>
    setup ? w.configure(...sides.map((f) => factions.indexOf(f)), setup.map === 'rift') : w.reset();
  init();
  const grid = (ptr) => new Uint8Array(w.memory.buffer, ptr, W * H).slice();
  const land = grid(w.ground());
  const mining = { cut: w.cut_ticks(), unload: w.unload_ticks(), payload: w.payload() };
  const catalog = readCatalog(w);
  const costs = sides.map((f) =>
    Object.fromEntries(
      Object.entries(catalog[f])
        .filter(([k]) => setup || kinds.indexOf(k) <= 7)
        .map(([k, v]) => [k, [v.price, v.rare, v.time]]),
    ),
  );
  const clear = (a, b) => !!w.clear(a.x, a.y, b.x, b.y);
  const terrain = setup ? { ...propagation(land, W), clear } : null;
  // The output region belongs to the next WASM call. Copy it only when a
  // spectator keeps a compressed frame beyond this turn of the simulation.
  const stride = 46;
  function packet() {
    const ptr = w.view(),
      mem = w.memory.buffer;
    const head = new Float32Array(mem, ptr, 11);
    return new Float32Array(mem, ptr, 11 + stride * head[6] + 9 * head[7] + 4 * head[10]);
  }
  function state(a = packet()) {
    const [tick, result, m0, p0, m1, p1, n, s, k0, k1, count] = a;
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
        station,
        still,
        refit,
        a1,
        a2,
        link,
        relay1,
        relay2,
        crewHP,
        vacant,
        boarded,
        boarding,
        resin,
      ] = a.subarray(i, i + stride);
      units.push({
        id,
        team,
        kind: kinds[k],
        faction: sides[team],
        station: !!station,
        still,
        refit,
        sources: [a1, a2],
        ...(sides[team] === 'shell' && { crewHP, vacant: !!vacant, boarded, boarding }),
        ...(a2 && { relays: [relay1, relay2] }),
        link,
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
        resin,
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
    for (let j = 0; j < s; j++, i += 9) {
      const [x, y, bx, by, k, team, source, target, salvo] = a.subarray(i, i + 9);
      shots.push({ x, y, bx, by, k, team, source, target, salvo, faction: sides[team] });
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
  const impulses = [];
  // A visible host ID would reveal how many unseen units were manufactured
  // before it. Assign a stable local identifier on first optical contact.
  // Advance these books even when replaying orders without calling observe().
  const firstTrack = 65536;
  const books = [new Map(), new Map()];
  const targets = [[], []];
  function sightings(team, units, fog) {
    const visible = units.filter((u) => u.team !== team && fog[Math.round(u.x) + W * Math.round(u.y)] === 2);
    if (setup) {
      const sign = team ? -1 : 1;
      visible.sort((a, b) => sign * (a.x - b.x || a.y - b.y) || a.kind.localeCompare(b.kind));
    }
    return visible;
  }
  function recordSightings(team, units, fog) {
    const book = books[team];
    for (const u of sightings(team, units, fog)) {
      if (book.has(u.id)) continue;
      book.set(u.id, firstTrack + book.size);
      targets[team].push(u.id);
    }
  }
  function startBooks() {
    if (!setup) return;
    for (const team of [0, 1]) {
      books[team].clear();
      targets[team].length = 0;
      recordSightings(team, prev.units, grid(w.fog(team)));
    }
  }
  startBooks();
  function reset() {
    init();
    impulses.length = 0;
    prev = state();
    startBooks();
    intel = [[], []];
  }
  function step() {
    w.step();
    const tick = w.clock();
    if (tick === prev.tick) return;
    if (terrain) {
      const ptr = w.impulses();
      if (ptr) {
        const [m, n] = new Float32Array(w.memory.buffer, ptr, 2),
          data = new Float32Array(w.memory.buffer, ptr + 8, m * 5 + n * 4);
        const receivers = [[], []];
        for (let i = 0; i < m * 5; i += 5)
          receivers[data[i + 3]].push({
            x: data[i],
            y: data[i + 1],
            kind: kinds[data[i + 2]],
            still: data[i + 4],
          });
        for (let i = m * 5; i < data.length; i += 4) {
          const team = data[i + 3],
            listeners = receivers[1 - team];
          if (listeners.length)
            impulses.push({ x: data[i], y: data[i + 1], k: data[i + 2], team, listeners });
        }
      }
    }
    if (tick % INTERVAL !== 0) return;
    const frame = state();
    intel = [0, 1].map((team) => {
      const fog = grid(w.fog(team));
      if (setup) recordSightings(team, frame.units, fog);
      return signals(team, frame, prev, fog, W, intel[team], terrain, impulses);
    });
    impulses.length = 0;
    prev = frame;
  }
  function observe(team, frame, feedback = []) {
    const { tick, units, mats, fine } = frame,
      fog = grid(w.fog(team));
    const own = units.filter((u) => u.team === team);
    // Non-decision inspection (debug frame or final score) must never
    // allocate a permanent identifier in a later decision snapshot.
    let preview = firstTrack + books[team].size;
    const enemies = sightings(team, units, fog).map(
      ({ id, kind, faction, x, y, hp, max, down, siege, station, vacant }) => ({
        id: setup ? (books[team].get(id) ?? preview++) : id,
        kind,
        faction,
        x,
        y,
        hp,
        max,
        down,
        siege,
        station,
        ...(faction === 'shell' && { vacant }),
      }),
    );
    return {
      team,
      faction: sides[team],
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
            ...(setup && { setup, roster: catalog }),
            map: {
              width: W,
              height: H,
              terrain: Array.from(land),
              bases: bases.map((p) => p.slice()),
            },
            costs: costs[team],
            mining,
            sensors: { passive, sweep, ...(setup && { acoustics }) },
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
    if (setup && op === 3) {
      // Resolve only the caller's track. Rust also rechecks visibility and
      // target class so a stale sighting cannot be used for blind fire.
      const unit = targets[team]?.[arg - firstTrack];
      return unit ? errors[w.order(team, id, op, x, y, unit)] : errors[1];
    }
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
  // Only playback asks for the receipt of a completed tick. The queue
  // metadata and event log stay out of state(), observe() and both bots.
  function spectator() {
    const changes = [
      'lost',
      'delivery',
      'trained',
      'built',
      'disabled',
      'repaired',
      'converted',
      'boarded',
      'exited',
    ];
    const ptr = w.spectator();
    const [n, jobs] = new Float32Array(w.memory.buffer, ptr, 2);
    const packet = new Float32Array(w.memory.buffer, ptr + 8, n * 7 + jobs * 3);
    const events = [],
      lines = new Map();
    let i = 0;
    for (let j = 0; j < n; j++, i += 7) {
      const [tag, team, k, id, x, y, amount] = packet.subarray(i, i + 7);
      events.push({ type: changes[tag], team, faction: sides[team], kind: kinds[k], id, x, y, amount });
    }
    for (let j = 0; j < jobs; j++, i += 3) {
      lines.set(packet[i], { duration: packet[i + 1], blocked: !!packet[i + 2] });
    }
    return { events, lines };
  }
  return {
    setup,
    catalog,
    mining,
    capacity: w.capacity(),
    clear,
    terrain,
    land,
    state,
    snapshot: () => packet().slice(),
    observe,
    resolve,
    apply,
    step,
    reset,
    spectator,
  };
}
