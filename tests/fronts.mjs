// A reproducible matrix: two maps, nine ordered faction pairs and both
// assignments of the controllers. Repeating deterministic games is not
// statistical evidence of balance, so each opening is run only once.
import { readFileSync } from 'node:fs';
import { engine, INTERVAL } from '../engine.js';
import { factions, landscapes } from '../roster.js';
import { createPolicy } from '../agents/policy.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bytes = Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64');
const inc = (counts, k) => (counts[k] = (counts[k] ?? 0) + 1);
function run(setup, styles) {
  const game = engine(bytes, setup);
  const decide = styles.map((s) => createPolicy(s));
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
    feedback = [[], []];
  while (f.result < 0) {
    const views = decide.map((_, i) => game.observe(i, f, feedback[i]));
    for (const v of views) for (const c of v.contacts) if (c.at === v.tick) inc(contacts, c.channel);
    const orders = decide.map((agent, t) => agent(views[t]));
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
      for (const u of f.units) {
        if (u.kind === 'reef' && u.sources[0]) details.repaired++;
        if (u.boarded) details.transfers++;
        if (u.kind === 'truck' && u.sources[0] && f.tick % 3 === 0) details.assisted++;
        if (u.kind === 'truck' && u.order === 'mine' && !u.cargo && !u.work) {
          details.ore += previous.units.find((p) => p.id === u.id)?.cargo || 0;
        }
        if (!u.sources[1]) continue;
        const p = previous.units.find((p) => p.id === u.id);
        const shot = f.shots.find(
          (s) => s.team === p.team && s.x === p.x && s.y === p.y && [6, 13].includes(s.k),
        );
        if (!shot) continue;
        details.locks++;
        if (u.relays.some(Boolean)) details.relayed++;
        const target = previous.units.find(
          (v) => v.team !== p.team && v.x === shot.bx && v.y === shot.by && v.kind !== 'drone',
        );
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
const wins = {},
  maps = {},
  orders = games.reduce((n, g) => n + g.commands, 0);
for (const g of games) {
  if (g.setup.factions[0] !== g.setup.factions[1]) inc(wins, g.winner);
  inc(maps, g.setup.map);
}
const summary = {
  count: games.length,
  maps,
  winsExcludingMirrors: wins,
  orders,
  rejected: games.reduce((n, g) => n + g.failed.length, 0),
  draws: games.filter((g) => g.side === 2).length,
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
      winner: g.winner,
      side: g.side,
      locks: g.locks,
      extended: g.extended,
      relay: g.relayed,
      transfers: g.transfers,
      rejected: g.failed.length,
    })),
  );
  console.log(summary);
}
if (summary.rejected) process.exitCode = 1;
