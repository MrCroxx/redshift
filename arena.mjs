import { reconReplay, overviewChapters } from './recon-replay.js';
import { decisionCue } from './decisions.js';
import {
  skirmishes,
  strategyReplay,
  strategyChapters,
  siteChapters,
  siteReplay,
  lineChapters,
  productionReplay,
} from './skirmish.js';
import { signalReplay, terrainReplay } from './signal-replay.mjs';
import {
  formations,
  config,
  firingDistance,
  caldera,
  controllers,
  openingStyles,
  teamNames,
} from './roster.js';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { engine, HZ, INTERVAL } from './engine.js';
import { writeTimestampedHtml } from './html-export.mjs';
import { findCooperation } from './tactics-replay.mjs';

const baseline = fileURLToPath(new URL('./agents/baseline.mjs', import.meta.url));
const template = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const args = process.argv.slice(2);
const series = args[0] === '--series';
const melee = args[0] === '--ffa';
const comparison = args[0] === '--openings';
const recon = args[0] === '--recon';
const share = recon || comparison || series || melee || args[0] === '--share';
if (share) args.shift();
const bytes = Buffer.from(template.match(/id="core">([^<]+)/)[1], 'base64');
if (args[0] === '--catalog') {
  const g = engine(bytes, caldera);
  const { hz, interval, limit, rules, roster, projects, mining, sensors } = g.observe(0, g.state());
  // Match-independent, so a client can inspect both armies before launching.
  console.log(JSON.stringify({ hz, interval, limit, rules, roster, projects, mining, sensors }));
} else await main();

function connect(spec, team) {
  const policies = [...controllers, ...openingStyles];
  const index = spec ? policies.indexOf(spec) : team;
  const cmd = index < 0 ? JSON.parse(spec) : [process.execPath, baseline, policies[index]];
  if (!Array.isArray(cmd) || !cmd.length || !cmd.every((v) => typeof v === 'string'))
    throw Error('Expected a command array');
  const proc = spawn(cmd[0], cmd.slice(1), { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  let fault;
  proc.on('error', (e) => (fault = e));
  proc.stdin.on('error', (e) => (fault = e));
  return {
    name: index < 0 ? 'Agent ' + (team + 1) : (teamNames[index] ?? spec),
    async act(view) {
      if (fault) throw fault;
      proc.stdin.write(JSON.stringify(view) + '\n');
      let timer;
      try {
        const response = await Promise.race([
          lines.next(),
          new Promise((_, fail) => {
            timer = setTimeout(
              () => fail(Error('timeout')),
              Number(process.env.AGENT_TIMEOUT_MS || 5000),
            );
          }),
        ]);
        if (response.done) throw fault || Error('agent disconnected');
        const result = JSON.parse(response.value);
        if (!Array.isArray(result) || result.length > 64) throw Error('expected up to 64 commands');
        return result;
      } catch (e) {
        throw Error('team ' + team + ', tick ' + view.tick + ' — ' + e.message);
      } finally {
        clearTimeout(timer);
      }
    },
    stop() {
      proc.stdin.end();
      proc.kill('SIGKILL');
    },
  };
}

async function play(setup, agentsForMatch = args, perspective) {
  const game = engine(bytes, setup);
  const agents = [],
    orders = [];
  let replies = game.teams.map(() => []);
  try {
    for (const t of game.teams) agents.push(connect(agentsForMatch[t], t));
    let frame = game.state();
    const sites = siteReplay(),
      lines = productionReplay();
    const meetings = setup && skirmishes(game.teams.length === 3);
    const strategy = setup && strategyReplay(),
      intelligence = setup && reconReplay(perspective);
    let firstShot, firstVolley, damage, repair, mining, tactics, cross;
    const acoustics = signalReplay();
    const terrain = terrainReplay(game);
    let bestLock = -1;
    const locks = new Map();
    const hatches = new Map();
    let transfer;
    const cooperation = findCooperation();
    const runs = new Map();
    const disabled = new Map(),
      mechanics = new Map();
    while (frame.result < 0) {
      const views = agents.map((_, t) => game.observe(t, frame, replies[t]));
      const commands = await Promise.all(
        agents.map((agent, t) => (frame.active?.[t] === false ? [] : agent.act(views[t]))),
      );
      const turn = game.resolve(frame, commands);
      replies = turn.replies;
      if (setup) {
        acoustics.advance(views, turn.accepted);
        intelligence.orders(views, turn.accepted);
      }
      if (turn.accepted.length) orders.push([frame.tick, turn.accepted]);
      tactics ??= cooperation(frame, turn.accepted);
      for (const [, cmd] of turn.accepted) if (cmd.op === 'repair') mechanics.set(cmd.target, cmd.id);
      for (let n = 0; n < INTERVAL && frame.result < 0; n++) {
        const previous = frame;
        game.step();
        frame = game.state();
        const { tick, shots, units } = frame;
        sites.advance(frame);
        const { events } = game.spectator();
        lines.advance(previous, frame, events);
        meetings?.advance(frame);
        strategy?.advance(previous, frame, events);
        intelligence?.advance(previous, frame, events);
        if (setup && shots.length) terrain.advance(previous, frame);
        if (setup)
          for (const u of units) {
            if (u.vacant && u.sources[0]) {
              hatches.set(u.id, {
                id: u.id,
                team: u.team,
                x: u.x,
                y: u.y,
                tick: tick - 3 * HZ,
                exit: tick,
                pilot: u.sources[0],
                before: u.hp,
              });
            }
            if (u.boarded && hatches.has(u.id)) {
              const event = hatches.get(u.id);
              hatches.delete(u.id);
              if (
                tick - event.tick <= 18 * HZ &&
                (!transfer || u.hp - event.before > transfer.after - transfer.before)
              )
                transfer = { ...event, returned: u.boarded, end: tick, after: u.hp };
            }
            if (!u.sources[1]) continue;
            const p = locks.get(u.id);
            const from = previous.units.find((v) => v.id === u.id);
            const fired = shots.find((s) => s.source === u.id);
            const streak =
              p?.end === tick - 1 && p.pair === u.sources.join() && !(fired && p.shot)
                ? p
                : { tick, team: u.team, id: u.id, x: u.x, y: u.y, pair: u.sources.join() };
            streak.end = tick;
            if (fired && !streak.shot) {
              // Measure to the target's footprint, as the combat simulation
              // does. A hit on the near edge of a factory can be in normal range.
              const target = previous.units.find((v) => v.id === fired.target);
              const distance = firingDistance(from, target);
              streak.kind = u.kind;
              streak.faction = u.faction;
              streak.range = game.catalog.array[u.kind].range;
              streak.extended = distance > streak.range + 0.0001;
              streak.distance = +distance.toFixed(2);
              streak.shot = tick;
              streak.bx = fired.bx;
              streak.by = fired.by;
              streak.x = fired.x;
              streak.y = fired.y;
              streak.observers = u.sources.map((id, i) => {
                const v = previous.units.find((v) => v.id === id);
                const d = previous.units.find((v) => v.id === u.relays[i]);
                const relay = d && { id: d.id, x: d.x, y: d.y };
                return { id, x: v.x, y: v.y, ...(relay && { relay }) };
              });
            }
            locks.set(u.id, streak);
            if (!streak.shot) continue;
            // A bridged radio path is rarer and explains why an aircraft
            // matters even when both ground observers can see the target.
            const rank =
              (streak.observers.some((v) => v.relay) ? 10000 : 0) +
              (streak.extended ? 1000 : 0) +
              Math.min(999, streak.end - streak.tick);
            if (rank > bestLock) {
              bestLock = rank;
              cross = { ...streak };
            }
          }
        // Bookmark an uninterrupted trip only after ore reaches the apron.
        if (!mining || tick < mining.end + 2 * HZ) {
          for (const u of units) {
            if (u.kind !== 'truck' || (mining && u.id >= mining.id)) continue;
            if (u.order !== 'mine') {
              runs.delete(u.id);
              continue;
            }
            if (!u.cargo && !u.kit && u.work === 1) {
              runs.set(u.id, { id: u.id, team: u.team, tick, x: u.gx, y: u.gy });
            }
            const from = previous.units.find((v) => v.id === u.id);
            const run = runs.get(u.id);
            if (run && from?.cargo > 0 && !u.cargo) {
              mining = { ...run, end: tick, amount: from.cargo };
              break;
            }
          }
        }
        if (!firstVolley) {
          const tanks = shots.filter((s) => [6, 8, 13].includes(s.k));
          const hit = tanks[0] ?? shots[0];
          if (hit) {
            const cue = { tick, x: (hit.x + hit.bx) / 2, y: (hit.y + hit.by) / 2 };
            firstShot ??= cue;
            if (tanks.length >= 2 || (setup && tanks.length && tick >= 100)) firstVolley = cue;
          }
        }
        // Bookmark an actual disable followed by destruction. Prefer the
        // engagement already featured at the start of the shared replay.
        for (const { id, team, kind, down, x, y } of units) {
          if (down && !disabled.has(id)) disabled.set(id, { id, team, kind, tick, x, y });
        }
        for (const [id, entry] of disabled) {
          const survivor = units.find((u) => u.id === id);
          if (survivor?.down) continue;
          disabled.delete(id);
          if (survivor) {
            const truck = previous.units.find((u) => u.id === mechanics.get(id));
            if (truck && !repair)
              repair = {
                ...entry,
                tick: tick - truck.work,
                end: tick,
                x: (truck.x + entry.x) / 2,
                y: (truck.y + entry.y) / 2,
              };
            continue;
          }
          if (tick - entry.tick > 6 * HZ) continue;
          const distance = ({ x, y }) =>
            firstVolley ? Math.hypot(firstVolley.x - x, firstVolley.y - y) : 0;
          if (!damage || (distance(damage) > 4 && distance(entry) <= 4)) damage = { ...entry, end: tick };
        }
      }
    }
    return {
      ...(setup && { setup, ...acoustics.best, ...terrain.best, cross, transfer }),
      ...meetings?.summary(),
      ...strategy?.clips,
      ...intelligence?.clips,
      ...sites.clips,
      ...lines.clips,
      decision: decisionCue(orders, setup, game.catalog),
      combat: firstVolley ?? firstShot,
      damage,
      repair,
      mining,
      tactics,
      names: agents.map((a) => a.name),
      orders,
      result: frame.result,
      tick: frame.tick,
      kills: frame.kills,
    };
  } finally {
    for (const a of agents) a.stop();
  }
}

async function main() {
  const cue = process.env.REPLAY_CUE || (series || melee || comparison || recon ? 'opening' : 'combat');
  if (
    ![
      'opening',
      'decision',
      ...overviewChapters,
      'crossfire',
      'expansion',
      'rebuild',
      ...strategyChapters,
      ...Object.values(siteChapters),
      ...Object.values(lineChapters),
      'combat',
      'mining',
      'repair',
      'damage',
      'tactics',
      'sound',
      'tremor',
      'cross',
      'transfer',
      'ridge',
    ].includes(cue)
  )
    throw Error('Unknown replay cue: ' + cue);
  if (recon && (args.length || process.env.FACTIONS || process.env.BATTLEFIELD))
    throw Error(
      '--recon uses paired, fixed maps and seats. For other matchups use --share survey airwing',
    );
  if (comparison && (args.length || process.env.FACTIONS === 'classic'))
    throw Error('--openings compares the built-in policies on a two-faction map');
  const selected = melee
    ? config({ factions: process.env.FACTIONS?.split(',') ?? caldera.factions, map: caldera.map })
    : process.env.FACTIONS === 'classic'
      ? null
      : config({
          factions:
            process.env.FACTIONS?.split(',') ??
            (comparison ? ['shell', 'shell'] : formations[0].factions),
          map: process.env.BATTLEFIELD || (comparison ? 'basin' : undefined),
        });
  const matches = [];
  if (recon) {
    for (const [map, factions, styles, topic] of [
      ['rift', ['human', 'array'], ['survey', 'airwing'], 'flight'],
      ['rift', ['human', 'array'], ['patrol', 'airwing'], 'flight'],
      ['basin', ['shell', 'human'], ['survey', 'expand'], 'expansion'],
      ['basin', ['shell', 'array'], ['survey', 'siege'], 'artillery'],
      ['basin', ['array', 'human'], ['survey', 'siege'], 'research'],
      ['rift', ['shell', 'human'], ['survey', 'rush'], 'pressure'],
    ]) {
      const team = styles.findIndex((s) => s === 'survey' || s === 'patrol');
      matches.push(await play(config({ map, factions }), styles, { team, topic }));
    }
  } else if (comparison) {
    if (selected.factions.length !== 2) throw Error('--openings requires two factions');
    for (const pair of [
      ['rush', 'expand'],
      ['rush', 'hold'],
      ['expand', 'hold'],
      ['expand', 'expand'],
    ])
      matches.push(await play(selected, pair));
  } else for (const setup of series ? formations : [selected]) matches.push(await play(setup));
  const log = series || comparison || recon ? { matches } : matches[0];
  const page =
    share && matches.some((m) => m[cue])
      ? template.replace('<main>', '<main data-cue="' + cue + '">')
      : template;
  const output = writeTimestampedHtml(
    process.env.REPLAY ||
      (recon
        ? 'Redshift-Scouting'
        : comparison
          ? 'Redshift-Openings'
          : series
            ? 'Redshift-Fronts'
            : selected?.map === caldera.map
              ? 'Redshift-Caldera'
              : share
                ? 'Redshift'
                : 'match'),
    page.replace(
      'id="record">null',
      () => 'id="record">' + JSON.stringify(log).replaceAll('<', '\\u003c'),
    ),
  );
  const brief = (log) => ({ ...log, orders: log.orders.length });
  console.log(
    JSON.stringify({
      ...(series || comparison || recon ? { matches: matches.map(brief) } : brief(log)),
      output,
    }),
  );
}
