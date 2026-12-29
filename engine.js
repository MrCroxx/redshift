import { describeRoster, forceReport, reference } from './field-guide.js';
import { projectName, projectEffect } from './lexicon.js';
import { scoutBook } from './intelligence.js';
import { signals, passive, sweep } from './sensors.js';
import { acoustics, propagation } from './acoustics.js';
import {
  config,
  kinds,
  readCatalog,
  factions,
  technology,
  industry,
  branches,
  flying as airborne,
} from './roster.js';
export { kinds };
// Both spectators and the headless arena use this ABI. Only observe() crosses
// the boundary to an agent. Positions are measured in tiles, time in ticks.
export const W = 96,
  H = 70,
  HZ = 10,
  LIMIT = 12 * 60 * HZ,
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
  'salvage',
  'root',
  'research',
  'resume',
  'expedite',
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
  'already-researched',
  'lab-busy',
  'construction-busy',
  'lab-required',
  'workshop-required',
  'mastery-required',
  'study-required',
  'already-expedited',
];
// Evaluate one terrain cell using the same tile centre and f32 distance
// as Game::see. Used for the spectator probe and shot attribution only.
export function tileSight(game, u, p) {
  const ground = game.land[p.x + p.y * W];
  const high = game.land[Math.round(u.x) + W * Math.round(u.y)] === 2;
  const flying = airborne(u.kind);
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

export function engine(bytes, options, { compactFog = false } = {}) {
  const w = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  if (w.board_width() !== W || w.board_height() !== H) throw new Error('Mismatched simulation grid');
  const setup = config(options),
    sides = setup?.factions ?? ['human', 'human'];
  const teams = sides.map((_, t) => t);
  const freeForAll = teams.length === 3;
  const indices = sides.map((f) => factions.indexOf(f));
  const init = () => {
    if (!setup) w.reset();
    else if (freeForAll) w.caldera(...indices);
    else w.configure(...indices, setup.map === 'rift');
  };
  init();
  const grid = (ptr) => new Uint8Array(w.memory.buffer, ptr, W * H).slice();
  const land = grid(w.ground());
  const mining = {
    cut: w.cut_ticks(),
    unload: w.unload_ticks(),
    payload: w.payload(),
    ...(setup && {
      richPayload: 30,
      precisionPerRichLoad: 1,
      localPrecisionBonus: 1,
      localRadius: w.local_radius(),
      passivePrecisionInterval: w.fine_interval(),
      sortedCut: w.sorted_cut_ticks(),
    }),
  };
  const projectPtr = w.projects();
  const projectStats = new Float32Array(w.memory.buffer, projectPtr, technology.length * 6);
  const projects = Object.fromEntries(
    technology.map((name, i) => {
      const [price, rare, time, ...hosts] = projectStats.subarray(i * 6, i * 6 + 6);
      const byFaction = Object.fromEntries(factions.map((f, j) => [f, kinds[hosts[j]]]));
      const requiresAny = ['mastery', 'ballistics'].includes(name)
        ? technology.slice(0, 5)
        : name === 'dispersion'
          ? ['armour']
          : null;
      const notesByFaction = Object.fromEntries(
        factions.map((f) => [f, { name: projectName(name, f), effect: projectEffect(name, f) }]),
      );
      return [
        name,
        { price, rare, time, byFaction, notesByFaction, ...(requiresAny && { requiresAny }) },
      ];
    }),
  );
  const catalog = describeRoster(readCatalog(w), projects);
  const guideRules = {
    version: 4,
    capacity: w.capacity(),
    units: { time: 'tick', distance: 'tile', speed: 'tile/s' },
    reference,
    construction: {
      contact: 'flat edge',
      clearance: +w.tool_reach().toFixed(3),
      dockTicks: w.dock_ticks(),
      shellAutonomy: 0.35,
    },
    vision: { highGround: 2.5, uphill: -1.75 },
    crossfire: { spacing: 3, angle: 30, uplink: 7, relay: 11 },
    industry,
    branches,
    flightDeck: {
      exit: 'vertical',
      separateQueue: true,
      capacity: 5,
      requiresGroundBaseForSurvival: true,
    },
    expedite: { by: 'factory', precision: w.expedite_price(), extraWork: 1, refundable: false },
    research: {
      serial: true,
      avionics: { airSpeed: 1.1 },
      payload: { unlocks: Object.fromEntries(factions.map((f) => [f, branches[f].bomber])) },
      survey: { scoutSight: 1.5, signalRange: 3 },
      filter: { rejectMimic: true, jammedScan: 'layer' },
      ballistics: { unlocks: Object.fromEntries(factions.map((f) => [f, branches[f].siege])) },
      composite: { buildingArmour: 1 },
      logistics: { loadedSpeed: 1.18 },
      interception: { antiAirRange: 0.85, antiAirDamage: 2 },
      adaptation: {
        human: { repair: 13 },
        shell: { coverRange: 4.2, drain: 9 },
        array: { mobileBearing: ['guard', 'kite', 'weaver'] },
      },
      dispersion: { secondaryFactor: 2 / 3 },
      sorting: { cut: mining.sortedCut },
      mastery: {
        requiresCompleted: 1,
        byFaction: Object.fromEntries(factions.map((f) => [f, industry[f].site])),
        unlocks: Object.fromEntries(factions.map((f) => [f, industry[f].apex])),
      },
      weapons: { directDamage: 1 },
      armour: { mobileArmour: 1 },
      mobility: { groundCombatSpeed: 1.08 },
      specialty: {
        human: { guardPen: 1, flakPen: 1 },
        shell: { shield: 6, resin: 30 },
        array: { fix: 3.6 },
      },
    },
  };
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
  const shotStride = 12,
    stride = 57,
    flags = freeForAll ? 14 : 11,
    header = flags + 1 + teams.length * 2;
  function packet() {
    const ptr = w.view(),
      mem = w.memory.buffer;
    const head = new Float32Array(mem, ptr, 11);
    return new Float32Array(mem, ptr, header + stride * head[6] + shotStride * head[7] + 4 * head[10]);
  }
  function state(a = packet()) {
    const [tick, result, m0, p0, m1, p1, n, s, k0, k1, count] = a;
    const units = [],
      shots = [],
      deposits = [];
    let i = header;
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
        project,
        study,
        blueprint,
        construction,
        growing,
        concentrate,
        incubation,
        right,
        blocked,
        saved,
        expedited,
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
          ...(setup && {
            concentrate: !!concentrate,
            ...(concentrate && {
              cutSite: { x: (concentrate - 1) % W, y: Math.floor((concentrate - 1) / W) },
            }),
          }),
          fill:
            cargo > 0
              ? Math.min(1, cargo / mining.payload) *
                (ops[order] === 'mine' ? 1 - work / mining.unload : 1)
              : ops[order] === 'mine' && !kit
                ? Math.min(
                    1,
                    work /
                      (setup && a[flags + 1 + teams.length + team] & (1 << technology.indexOf('sorting'))
                        ? mining.sortedCut
                        : mining.cut),
                  )
                : 0,
        }),
        gx,
        gy,
        cd,
        resin,
        ...(project && { project: technology[project - 1], study }),
        ...(order === 6 && { blueprint: kinds[blueprint], site: construction }),
        ...(build && {
          duration: catalog[sides[team]][kinds[k]].time,
          builder: construction,
          growing: !!growing,
        }),
        build,
        left,
        ...(kinds[k] === 'factory' &&
          sides[team] === 'shell' && {
            brood: {
              right: !!right,
              work: Math.floor(incubation / 2),
              progress: q2 ? Math.floor(incubation / 2) / catalog.shell[kinds[q2]].time : 0,
            },
          }),
        ...(q1 && {
          blocked: !!blocked,
          ...(expedited && { expedited: true }),
          progress: blocked ? 1 : 1 - left / catalog[sides[team]][kinds[q1]].time,
        }),
        ...(saved && { saved: true }),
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
    for (let j = 0; j < s; j++, i += shotStride) {
      const [x, y, bx, by, k, team, source, target, salvo, chain, cx, cy] = a.subarray(i, i + shotStride);
      shots.push({
        x,
        y,
        bx,
        by,
        k,
        team,
        source,
        target,
        salvo,
        faction: sides[team],
        ...(chain && { bounce: { target: chain, x: cx, y: cy } }),
      });
    }
    for (let j = 0; j < count; j++, i += 4) {
      const [x, y, remaining, capacity] = a.subarray(i, i + 4);
      deposits.push({ x, y, remaining, capacity });
    }
    return {
      tick,
      deposits,
      result: result === -1 && tick >= LIMIT ? sides.length : result,
      units,
      shots,
      mats: freeForAll ? [m0, m1, a[11]] : [m0, m1],
      fine: freeForAll ? [p0, p1, a[12]] : [p0, p1],
      kills: freeForAll ? [k0, k1, a[13]] : [k0, k1],
      active: teams.map((t) => !!(a[flags] & (1 << t))),
      rescue: teams.map((t) => a[flags + 1 + t]),
      tech: teams.map((t) => technology.filter((_, i) => a[flags + 1 + teams.length + t] & (1 << i))),
    };
  }
  let prev = state(),
    intel = teams.map(() => []);
  const homes = teams.map((t) => {
    const hq = prev.units.find((u) => u.team === t && u.kind === 'hq');
    return [hq.x, hq.y];
  });
  const impulses = [];
  const makeBooks = () =>
    teams.map((team) => scoutBook({ team, hz: HZ, map: { width: W, height: H, bases: homes } }));
  let scouts = makeBooks();
  let outlook = teams.map(() => []);
  // A visible host ID would reveal how many unseen units were manufactured
  // before it. Assign a stable local identifier on first optical contact.
  // Advance these books even when replaying orders without calling observe().
  const firstTrack = 65536;
  const books = teams.map(() => new Map());
  const targets = teams.map(() => []);
  function sightings(team, units, fog) {
    const visible = units.filter(
      (u) => u.team !== team && fog[Math.round(u.x) + W * Math.round(u.y)] === 2,
    );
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
    for (const team of teams) {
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
    intel = teams.map(() => []);
    scouts = makeBooks();
    outlook = teams.map(() => []);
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
        const receivers = teams.map(() => []);
        for (let i = 0; i < m * 5; i += 5)
          receivers[data[i + 3]].push({
            x: data[i],
            y: data[i + 1],
            kind: kinds[data[i + 2]],
            still: data[i + 4],
          });
        for (let i = m * 5; i < data.length; i += 4) {
          const team = data[i + 3];
          for (const receiver of teams) {
            const listeners = receivers[receiver];
            if (receiver !== team && listeners.length)
              impulses.push({ x: data[i], y: data[i + 1], k: data[i + 2], team, receiver, listeners });
          }
        }
      }
    }
    if (tick % INTERVAL !== 0) return;
    const frame = state();
    intel = teams.map((team) => {
      const fog = grid(w.fog(team));
      if (setup) recordSightings(team, frame.units, fog);
      return signals(team, frame, prev, fog, W, intel[team], terrain, impulses);
    });
    impulses.length = 0;
    prev = frame;
    // Only redacted public contacts enter the analysis. Advance even when
    // a replay viewer skips observations or prefetches several turns.
    if (setup)
      outlook = teams.map((team) => {
        const fog = grid(w.fog(team));
        return scouts[team]({
          tick,
          contacts: intel[team],
          enemies: visibleEnemies(team, frame.units, fog),
          fog,
          active: freeForAll ? frame.active : undefined,
        });
      });
  }
  function visibleEnemies(team, units, fog) {
    if (!teams.includes(team)) throw new RangeError('Invalid team');
    // Keep a stable book for non-decision inspection as well.
    let preview = firstTrack + books[team].size;
    return sightings(team, units, fog).map(
      ({
        id,
        kind,
        faction,
        x,
        y,
        hp,
        max,
        down,
        siege,
        station,
        vacant,
        build,
        face,
        resin,
        team: owner,
      }) => ({
        ...(freeForAll && { team: owner }),
        ...(setup && build && { constructing: true }),
        ...(setup && resin > 0 && { coated: true }),
        ...(setup && (kind === 'hq' || kind === 'factory') && { face }),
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
  }
  function observe(team, frame, feedback = []) {
    if (!teams.includes(team)) throw new RangeError('Invalid team');
    const { tick, units, mats, fine } = frame,
      fog = grid(w.fog(team));
    const own = units.filter((u) => u.team === team);
    const enemies = visibleEnemies(team, units, fog);
    return {
      team,
      faction: sides[team],
      ...(freeForAll && { active: [...frame.active] }),
      ...(setup && {
        rescue: frame.rescue[team],
        tech: [...frame.tech[team]],
        outlook: outlook[team].map((r) => ({ ...r })),
        strength: forceReport(catalog, team, frame.tech[team], own, enemies),
      }),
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
      // grid() owns a copy, independent of later WASM steps. The browser
      // can keep it in one byte per tile for the entire replay. JSONL
      // clients keep the ordinary indexed array used by the wire protocol.
      fog: compactFog ? fog : Array.from(fog),
      feedback,
      ...(tick === 0
        ? {
            ...(setup && { setup, roster: catalog, projects, rules: guideRules }),
            map: {
              width: W,
              height: H,
              terrain: Array.from(land),
              bases: homes.map((p) => p.slice()),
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
    if (!teams.includes(team) || !a || typeof a !== 'object') return errors[1];
    const { id = 0, x = 0, y = 0, target = 0 } = a,
      op = ops.indexOf(a.op);
    const designated = op === 7 && ('x' in a || 'y' in a);
    if (designated && (a.x == null || a.y == null)) return errors[1];
    const arg =
      op === 5 || op === 6
        ? kinds.indexOf(a.kind)
        : op === 22
          ? technology.indexOf(a.tech) + 1
          : op === 7
            ? +designated
            : target;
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
    const replies = teams.map(() => []),
      accepted = [];
    // Rotate initiative for conflicting placements on a shared expansion.
    const first = Math.floor(frame.tick / INTERVAL) % teams.length;
    for (const slot of teams) {
      const team = (first + slot) % teams.length;
      for (const a of (commands[team] ?? []).slice(0, 64)) {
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
      'withdrawn',
      'salvaged',
      'researched',
    ];
    const ptr = w.spectator();
    const [n, jobs] = new Float32Array(w.memory.buffer, ptr, 2);
    const packet = new Float32Array(w.memory.buffer, ptr + 8, n * 8 + jobs * 3);
    const events = [],
      lines = new Map();
    let i = 0;
    for (let j = 0; j < n; j++, i += 8) {
      const [tag, team, k, id, x, y, amount, precision] = packet.subarray(i, i + 8);
      const type = changes[tag];
      events.push({
        type,
        team,
        faction: sides[team],
        kind: kinds[k],
        id,
        x,
        y,
        ...(type === 'trained' ? { producer: amount, amount: 0 } : { amount }),
        ...(type === 'delivery' && { precision }),
      });
    }
    for (let j = 0; j < jobs; j++, i += 3) {
      lines.set(packet[i], { duration: packet[i + 1], blocked: !!packet[i + 2] });
    }
    return { events, lines };
  }
  return {
    setup,
    teams,
    homes,
    projects,
    rules: setup ? guideRules : undefined,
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
