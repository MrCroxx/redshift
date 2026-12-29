// Each geometry, pair of races and starting seat appears on both sides
// of each comparison. Repeat games with identical inputs add no evidence.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { engine, HZ, INTERVAL } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import { factions, industry, kinds, landscapes, technology } from '../roster.js';

const bytes = Buffer.from(
  readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/id="core">([^<]+)/)[1],
  'base64',
);
const firstWindow = 180 * HZ,
  incomeWindow = 240 * HZ;
const seconds = (t) => (t == null ? null : t / HZ);
function side(faction) {
  return { faction, ore: 0, fine: 0, local: 0, expedites: 0, at: {}, trained: {}, tech: {} };
}
function receipt(team, event, frame) {
  const { tick } = frame;
  const { kind, type, amount, precision } = event;
  const { at, trained, tech, faction } = team;
  if (type === 'delivery') {
    team.ore += amount;
    team.fine += precision;
    if (precision > 1) team.local++;
  } else if (type === 'trained') {
    const { line, apex } = industry[faction];
    trained[kind] = (trained[kind] || 0) + 1;
    if (kind === line) at.line ??= tick;
    if (kind === apex) at.apex ??= tick;
  } else if (type === 'built' && kind === 'hq') {
    if (
      frame.units.some((u) => !u.build && u.kind === 'hq' && u.team === event.team && u.id !== event.id)
    )
      at.expanded ??= tick;
  } else if (type === 'lost') {
    if (kind === 'hq' || kind === 'factory') at.breach ??= tick;
  } else if (type === 'researched') {
    at.researched ??= tick;
    tech[technology[amount - 1]] = tick;
  }
}
export function runOpening(setup, styles) {
  const game = engine(bytes, setup, { compactFog: true });
  const teams = setup.factions.map(side);
  const agents = styles.map((style) => createPolicy(style));
  let frame = game.state(),
    feedback = teams.map(() => []),
    firstShot;
  const failures = [];
  while (frame.result < 0) {
    const commands = agents.map((agent, t) => agent(game.observe(t, frame, feedback[t])));
    const { accepted, replies } = game.resolve(frame, commands);
    feedback = replies;
    for (const [t, orders] of replies.entries())
      for (const [j, error] of orders.entries())
        if (error !== 'ok') failures.push({ team: t, tick: frame.tick, order: commands[t][j], error });
    for (const [t, cmd] of accepted) if (cmd.op === 'expedite') teams[t].expedites++;
    for (let i = 0; i < INTERVAL && frame.result < 0; i++) {
      game.step();
      frame = game.state();
      if (frame.shots.length) firstShot ??= frame.tick;
      // Building a prototype and getting it to the fight are separate milestones.
      // Shots retain the source kind even if the attacker died on this tick.
      for (const { team, k } of frame.shots) {
        const { at, faction } = teams[team];
        const { line, apex } = industry[faction];
        if (kinds[k] === line) at.lineShot ??= frame.tick;
        if (kinds[k] === apex) at.apexShot ??= frame.tick;
      }
      for (const e of game.spectator().events) receipt(teams[e.team], e, frame);
      if (frame.tick === incomeWindow) for (const team of teams) team.oreAt240 = team.ore;
    }
  }
  // Do not classify a game that ended during the window as a held push.
  // If either player lost production, the initial raid did real damage.
  const intact = frame.tick >= firstWindow && teams.every((u) => (u.at.breach ?? Infinity) > firstWindow);
  return {
    setup,
    styles,
    winner: styles[frame.result] ?? 'draw',
    tick: frame.tick,
    firstShot,
    intact,
    teams,
    failures,
  };
}
const median = (list) => {
  const ordered = list.filter(Number.isFinite).sort((a, b) => a - b);
  const n = ordered.length;
  return n ? (ordered[(n - 1) >> 1] + ordered[n >> 1]) / 2 : null;
};
export function summarize(games, pair) {
  const count = (set, style) => set.filter((g) => g.winner === style).length;
  const held = games.filter((g) => g.intact);
  const economic = held.filter((g) => g.tick >= incomeWindow);
  const [a, b] = pair;
  const each = (group, metric) =>
    pair.map((style) => group.map((g) => metric(g.teams[g.styles.indexOf(style)])));
  // Include non-completers in the denominators of milestone counts.
  // Compare incomes for exactly the same pairs still playing at t=240.
  return {
    styles: pair,
    games: games.length,
    wins: [count(games, a), count(games, b)],
    draws: count(games, 'draw'),
    firstThreeMinutes: games.filter((g) => g.tick <= firstWindow).length,
    durationSeconds: seconds(median(games.map((g) => g.tick))),
    specialistEngaged: games.filter((g) => g.teams.some((u) => u.at.lineShot)).length,
    advancedDeployed: games.filter((g) => g.teams.some((u) => u.at.apex)).length,
    advancedEngaged: games.filter((g) => g.teams.some((u) => u.at.apexShot)).length,
    intactAt180: held.length,
    intactWins: [count(held, a), count(held, b)],
    intactExpanded: each(held, (u) => u.at.expanded <= firstWindow).map((v) => v.filter(Boolean).length),
    intactResearched: each(held, (u) => u.at.researched <= incomeWindow).map(
      (v) => v.filter(Boolean).length,
    ),
    incomePairs: economic.length,
    oreAt240: each(economic, (u) => u.oreAt240).map(median),
    rejected: games.reduce((n, g) => n + g.failures.length, 0),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pairs = [
    ['rush', 'expand'],
    ['rush', 'hold'],
    ['rush', 'foundry'],
    ['expand', 'hold'],
    ['foundry', 'vanguard'],
  ];
  const report = [];
  for (const pair of pairs) {
    const games = [];
    for (const map of Object.keys(landscapes))
      for (const a of factions)
        for (const b of factions)
          for (const styles of [pair, [...pair].reverse()])
            games.push(runOpening({ map, factions: [a, b] }, styles));
    const summary = summarize(games, pair);
    report.push({ summary, games });
    if (summary.rejected) process.exitCode = 1;
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(report));
  else
    console.table(
      report.map(({ summary: s }) => ({
        pair: s.styles.join(' / '),
        wins: s.wins.join(' / '),
        draws: s.draws,
        seconds: s.durationSeconds,
        intact: s.intactAt180,
        'intact wins': s.intactWins.join(' / '),
        'two bases by 180': s.intactExpanded.join(' / '),
        '4m ore': s.oreAt240.join(' / '),
        '4m pairs': s.incomePairs,
        'line fired': s.specialistEngaged,
        'apex built': s.advancedDeployed,
        'apex fired': s.advancedEngaged,
        rejected: s.rejected,
      })),
    );
}
