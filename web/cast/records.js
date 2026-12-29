// Scorekeeping lives on the playback side of the observation boundary.
// Each displayed tick has its own cursor. Pre-reading a volley must never
// reveal a casualty, an unloading truck or a queue completion early.
import { fighter, mobile, airfield } from '../../roster.js';
import { HZ, INTERVAL } from '../../engine.js';

export function material(rule, kind) {
  // The Warden price is a refit fee. Its chassis is still the paid harvester.
  return (rule[kind]?.price ?? 0) + (kind === 'warden' ? rule.truck.price : 0);
}
export const combatReady = (u) =>
  fighter(u.kind) && !u.down && !u.vacant && !u.refit && u.order !== 'leave';
export const mining = (u) =>
  u.kind === 'truck' && u.order === 'mine' && !u.refit && !u.station && !u.deploy;

function side() {
  return {
    ore: 0,
    deliveries: 0,
    refined: 0,
    localLoads: 0,
    rushCost: 0,
    trained: 0,
    built: 0,
    lost: 0,
    mobileLost: 0,
    buildingLost: 0,
    restored: 0,
    disabled: 0,
    transfers: 0,
    lossCost: 0,
    lossFine: 0,
    byKind: {},
    latest: null,
  };
}

function record(totals, e, rule) {
  switch (e.type) {
    case 'delivery':
      totals.ore += e.amount;
      totals.refined += e.precision ?? 0;
      if (e.precision > 1) totals.localLoads++;
      totals.deliveries++;
      break;
    case 'trained':
      totals.trained++;
      break;
    case 'built':
      totals.built++;
      break;
    case 'repaired':
      totals.restored++;
      break;
    case 'disabled':
      totals.disabled++;
      break;
    case 'boarded':
      totals.transfers++;
      break;
    case 'lost': {
      totals.lost++;
      totals[mobile(e.kind) ? 'mobileLost' : 'buildingLost']++;
      totals.lossCost += material(rule, e.kind);
      totals.lossFine += rule[e.kind].rare;
      const prior = totals.byKind[e.kind];
      totals.byKind = { ...totals.byKind, [e.kind]: { count: (prior?.count || 0) + 1, last: e } };
      totals.latest = e;
    }
  }
}

// At most two live helpers. They advance the clock on multiples of three,
// so an ETA using only the average multiplier can be off by a tick.
export function workTicks(left, helpers, tick, expedited = false) {
  const rate = expedited ? 2 : 1;
  if (!helpers) return Math.ceil(left / rate);
  let lo = 0,
    hi = left;
  while (lo < hi) {
    const n = (lo + hi) >> 1;
    const bonus = helpers * Math.floor(((tick % 3) + n) / 3);
    if (n * rate + bonus >= left) hi = n;
    else lo = n + 1;
  }
  return lo;
}

export function production(u, rule, tick, meta, helpers = 0, projects, line = false) {
  let kind = u.kind,
    type,
    duration,
    remaining,
    blocked = false;
  const waiting = [];
  if (u.build) {
    type = 'build';
    duration = rule[kind].time;
    remaining = u.build;
  } else if (u.project && !line) {
    type = 'research';
    duration = projects[u.project].time;
    remaining = u.study;
  } else if (u.order === 'build' && !u.site) {
    type = 'dispatch';
    kind = u.blueprint;
    remaining = duration = rule[kind].time;
  } else if (u.queue.length) {
    type = 'train';
    [kind] = u.queue;
    duration = meta.duration;
    remaining = u.left;
    blocked = meta.blocked;
    waiting.push(...u.queue.slice(1));
  } else if (u.refit) {
    type = 'refit';
    kind = u.kind === 'truck' ? 'warden' : 'truck';
    duration = kind === 'warden' ? rule.warden.time : 8 * HZ;
    remaining = u.refit;
  } else if (u.order === 'repair' || u.order === 'board' || u.order === 'leave') {
    type = u.order;
    duration = { repair: 8, board: 5, leave: 3 }[type] * HZ;
    remaining = duration - u.work;
    blocked = remaining <= 0;
  } else return null;
  const reduced = type === 'train' && duration < rule[kind].time;
  const stalled = type === 'build' && !u.growing && !u.builder;
  const moving = type === 'dispatch' || ((type === 'repair' || type === 'board') && !u.work);
  const eta = stalled || blocked || moving ? null : workTicks(remaining, helpers, tick, u.expedited);
  // Keep prepaid growth visible when the second chamber becomes the
  // active job. Its remaining wall clock is shorter than the full cycle.
  const progress = blocked
    ? 1
    : Math.max(0, Math.min(1, 1 - remaining / (reduced ? rule[kind].time : duration)));
  return {
    u,
    kind,
    type,
    stalled,
    duration,
    remaining,
    waiting,
    helpers,
    reduced,
    moving,
    blocked,
    eta,
    progress,
  };
}

function counts(units, rule) {
  let army = 0,
    value = 0,
    workers = 0,
    miners = 0,
    cargo = 0,
    population = 0,
    queued = 0,
    damaged = 0,
    support = 0;
  for (const u of units) {
    queued += u.queue.length;
    if (mobile(u.kind)) population++;
    if (u.order === 'leave') queued++;
    if (u.kind === 'truck') {
      workers++;
      cargo += u.cargo;
      if (mining(u)) miners++;
    } else if (combatReady(u)) {
      army++;
      value += material(rule, u.kind);
    } else if (mobile(u.kind) && !fighter(u.kind)) support++;
    if (!u.build && u.hp < u.max) damaged++;
  }
  return { army, value, workers, miners, cargo, population, queued, damaged, support };
}

export function scorebook(game) {
  let totals;
  const events = [],
    samples = [],
    deliveries = (game.teams ?? [0, 1]).map(() => []);
  function reset() {
    events.length = samples.length = 0;
    for (const list of deliveries) list.length = 0;
    totals = deliveries.map(() => side());
  }
  // Count accepted charges even if the order finishes, is cancelled,
  // or the factory is destroyed before the next observation. An archived
  // score already owns a copy of these counters.
  function expedite(team) {
    totals[team].rushCost += game.rules.expedite.precision;
  }
  function append(frame, receipt = game.spectator()) {
    const { events: changes, lines } = receipt;
    const { tick } = frame;
    if (changes.length) {
      totals = totals.map((s) => ({ ...s }));
      for (const change of changes) {
        const e = { ...change, tick };
        events.push(e);
        record(totals[e.team], e, game.catalog[e.faction]);
        if (e.type === 'delivery') deliveries[e.team].push(e);
      }
    }
    const teams = totals.map((total, t) => {
      const recent = deliveries[t];
      while (recent.length && recent[0].tick <= tick - 30 * HZ) recent.shift();
      const units = frame.units.filter((u) => u.team === t);
      const faction = game.setup?.factions[t] ?? 'human';
      const active = counts(units, game.catalog[faction]);
      const point = {
        tick,
        materials: frame.mats[t],
        precision: frame.fine[t],
        army: active.army,
        value: active.value,
        miners: active.miners,
        ore: total.ore,
        lossCost: total.lossCost,
        lost: total.lost,
        recent: recent.reduce((n, e) => n + e.amount, 0),
      };
      return {
        ...active,
        ...total,
        ...point,
        point,
        team: t,
        faction,
        kills: frame.kills[t],
        tech: frame.tech?.[t] ?? [],
        rescue: frame.rescue?.[t] ?? 0,
        ...(frame.active && { active: frame.active[t] }),
      };
    });
    if (tick % INTERVAL === 0 || frame.result >= 0) samples.push(teams.map((t) => t.point));
    return { tick, teams, lines, nEvents: events.length, nSamples: samples.length };
  }
  function read(snapshot, view, frame) {
    const { tick, teams, lines } = snapshot;
    return {
      tick,
      pov: view?.team ?? -1,
      teams: teams.map((side) => {
        const { team, faction } = side;
        if (view && view.team !== team) {
          return {
            team,
            faction,
            hidden: true,
            tick,
            units: view.enemies
              .filter((e) => e.team == null || e.team === team)
              .map((e) => ({ ...e, team })),
          };
        }
        const rule = game.catalog[faction],
          jobs = [],
          facilities = [];
        const units = view?.own ?? frame.units.filter((u) => u.team === team);
        for (const u of units) {
          let helpers = 0;
          if (u.kind === 'factory')
            helpers = units.filter((v) => v.kind === 'truck' && v.sources[0] === u.id).length;
          if (
            u.kind === 'hq' ||
            u.kind === 'factory' ||
            airfield(u.kind) ||
            rule[u.kind].projects?.length
          )
            facilities.push(u);
          const job = production(u, rule, tick, lines.get(u.id), helpers, game.projects);
          if (job) jobs.push(job);
          // Flight operations and design work have independent clocks.
          if (job?.type === 'research' && u.queue.length)
            jobs.push(production(u, rule, tick, lines.get(u.id), helpers, game.projects, true));
        }
        jobs.sort((a, b) => Number(a.type !== 'train') - Number(b.type !== 'train') || a.u.id - b.u.id);
        const masked = view
          ? {
              latest: null,
              byKind: Object.fromEntries(
                Object.entries(side.byKind).map(([k, v]) => [k, { count: v.count }]),
              ),
            }
          : {};
        return {
          ...side,
          ...masked,
          hq: facilities.find((u) => u.kind === 'hq') ?? null,
          capacity: game.capacity,
          units,
          jobs,
          facilities,
          kills: view ? null : side.kills,
        };
      }),
    };
  }
  function history(snapshot, pov) {
    // Slice at the *presented* head, including when going backwards. Team
    // mode has no enemy series and no omniscient timeline of precise events.
    const points = samples.slice(0, snapshot.nSamples);
    if (points.at(-1)?.[0].tick !== snapshot.tick) points.push(snapshot.teams.map((t) => t.point));
    return {
      samples: pov === -1 ? points : points.map((pair) => pair.map((v, t) => (t === pov ? v : null))),
      events: pov === -1 ? events.slice(0, snapshot.nEvents) : [],
    };
  }
  return { reset, append, expedite, read, history };
}
