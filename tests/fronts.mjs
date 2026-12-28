// A reproducible matrix: two maps, nine ordered faction pairs and both
// assignments of the controllers. Repeating deterministic games is not
// statistical evidence of balance, so each opening is run only once.
import { readFileSync } from 'node:fs';
import { engine, INTERVAL, HZ } from '../engine.js';
import { factions, landscapes, caldera, controllers } from '../roster.js';
import { createPolicy } from '../agents/policy.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bytes = Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64');
const inc = (counts, k) => (counts[k] = (counts[k] ?? 0) + 1);
function run(setup, styles) {
  const game = engine(bytes, setup);
  const states = {},
    first = {};
  const decide = styles.map((s) => createPolicy(s, { onDecision: ({ mode }) => inc(states, mode) }));
  const contacts = {},
    actions = {},
    built = {},
    failed = [],
    details = {
      commands: 0,
      barrages: 0,
      locks: 0,
      extended: 0,
      relayed: 0,
      transfers: 0,
      assisted: 0,
      repaired: 0,
      ore: 0,
      peak: 0,
    };
  let f = game.state(),
    feedback = game.teams.map(() => []);
  while (f.result < 0) {
    const views = decide.map((_, i) => game.observe(i, f, feedback[i]));
    for (const v of views) {
      if (v.contacts.length) first.signal ??= f.tick;
      if (v.enemies.length) first.sight ??= f.tick;
      for (const c of v.contacts) if (c.at === v.tick) inc(contacts, c.channel);
    }
    const orders = decide.map((agent, t) => (f.active[t] ? agent(views[t]) : []));
    const { accepted, replies } = game.resolve(f, orders);
    feedback = replies;
    for (const [team, list] of replies.entries()) {
      for (const [j, error] of list.entries())
        if (error !== 'ok') failed.push({ team, tick: f.tick, error, order: orders[team][j] });
    }
    for (const [, a] of accepted) {
      details.commands++;
      if (a.intent) inc(actions, a.intent);
      if (a.op === 'build' || a.op === 'train') inc(built, a.kind);
    }
    for (let i = 0; i < INTERVAL && f.result < 0; i++) {
      const previous = f;
      game.step();
      f = game.state();
      details.peak = Math.max(details.peak, f.units.length);
      if (f.shots.length) first.shot ??= f.tick;
      for (const u of f.units) {
        if (u.kind === 'reef' && u.sources[0]) details.repaired++;
        if (u.boarded) details.transfers++;
        if (u.kind === 'truck' && u.sources[0] && f.tick % 3 === 0) details.assisted++;
        if (u.kind === 'truck' && u.order === 'mine' && !u.cargo && !u.work) {
          details.ore += previous.units.find((p) => p.id === u.id)?.cargo || 0;
        }
        if (!u.sources[1]) continue;
        const p = previous.units.find((p) => p.id === u.id);
        const shot = f.shots.find((s) => s.source === u.id);
        if (!shot) continue;
        details.locks++;
        if (u.relays.some(Boolean)) details.relayed++;
        const target = previous.units.find((v) => v.id === shot.target);
        const margin = ['hq', 'factory'].includes(target?.kind) ? 1 : 0;
        const d = Math.hypot(
          Math.max(0, Math.abs(p.x - shot.bx) - margin),
          Math.max(0, Math.abs(p.y - shot.by) - margin),
        );
        if (d > game.catalog.array[u.kind].range + 1e-4) details.extended++;
      }
      for (const s of f.shots) if (s.k === 8) details.barrages++;
    }
  }
  return {
    setup,
    styles,
    tick: f.tick,
    winner: setup.factions[f.result] ?? 'draw',
    side: f.result,
    kills: f.kills,
    ...details,
    first,
    states,
    contacts,
    actions,
    built,
    failed,
  };
}
const start = performance.now(),
  games = [];
for (const map of Object.keys(landscapes))
  for (const a of factions)
    for (const b of factions)
      for (const styles of [
        ['foundry', 'vanguard'],
        ['vanguard', 'foundry'],
      ]) {
        games.push(run({ map, factions: [a, b] }, styles));
      }
if (process.argv.includes('--ffa') || process.argv.includes('--rotations')) {
  for (const a of factions)
    for (const b of factions)
      if (a !== b) {
        const setup = { ...caldera, factions: [a, b, factions.find((c) => a !== c && b !== c)] };
        for (let turn = 0; turn < (process.argv.includes('--rotations') ? 3 : 1); turn++) {
          games.push(
            run(
              setup,
              controllers.map((_, t) => controllers[(t + turn) % controllers.length]),
            ),
          );
        }
      }
}
function split(rows) {
  if (!rows.length) return;
  const wins = {},
    seats = {};
  for (const g of rows) {
    if (g.setup.factions[0] !== g.setup.factions[1]) inc(wins, g.winner);
    if (g.winner !== 'draw') inc(seats, g.side);
  }
  const times = {};
  for (const k of ['signal', 'sight', 'shot']) {
    const values = rows
      .map((g) => g.first[k])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!values.length) continue;
    const n = values.length;
    times[k] = {
      count: n,
      min: values[0] / HZ,
      median: (values[Math.floor(n / 2)] + values[Math.floor((n - 1) / 2)]) / (2 * HZ),
      max: values.at(-1) / HZ,
    };
  }
  return {
    count: rows.length,
    times,
    winsExcludingMirrors: wins,
    winsBySeat: seats,
    draws: rows.filter((g) => g.winner === 'draw').length,
  };
}
const duels = split(games.filter((g) => g.styles.length === 2));
const maps = {};
for (const g of games) inc(maps, g.setup.map);
const summary = {
  count: games.length,
  maps,
  winsExcludingMirrors: duels.winsExcludingMirrors,
  orders: games.reduce((n, g) => n + g.commands, 0),
  rejected: games.reduce((n, g) => n + g.failed.length, 0),
  draws: games.filter((g) => g.winner === 'draw').length,
  duels,
  caldera: split(games.filter((g) => g.styles.length === 3)),
  elapsedMs: Math.round(performance.now() - start),
};
if (process.argv.includes('--json')) console.log(JSON.stringify({ summary, games }));
else {
  console.table(
    games.map((g) => ({
      map: g.setup.map,
      factions: g.setup.factions.join(' / '),
      orange: g.styles[0],
      ticks: g.tick,
      sight: g.first.sight / HZ,
      shot: g.first.shot / HZ,
      winner: g.winner,
      side: g.side,
      locks: g.locks,
      extended: g.extended,
      relay: g.relayed,
      transfers: g.transfers,
      rejected: g.failed.length,
    })),
  );
  console.dir(summary, { depth: null });
}
if (summary.rejected) process.exitCode = 1;
