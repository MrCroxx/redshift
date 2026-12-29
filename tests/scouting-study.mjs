// Reproduce the information available before the first combat flight.
// The paired patrol control has the same orders available, budget, units
// and opening policy. Only the dedicated deep scouting assignment differs.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { engine, HZ, INTERVAL, LIMIT } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import {
  airfield,
  factions,
  landscapes,
  branches,
  industry,
  technology,
  flying,
  fighter,
  kinds,
} from '../roster.js';
import { skirmishes } from '../skirmish.js';
const bytes = Buffer.from(
  readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/id="core">([^<]+)/)[1],
  'base64',
);
export function audit(setup, styles, { until = Infinity, write, record } = {}) {
  const game = engine(bytes, setup, { compactFog: true }),
    policies = styles.map((s) => createPolicy(s));
  const teams = styles.map((style, t) => ({
    style,
    faction: setup.factions[t],
    first: {},
    delivered: {},
    used: {},
    projects: {},
    early: { mined: 0, workersLost: 0, airHits: 0, airLosses: 0, groundHits: 0 },
  }));
  const failed = [],
    scene = skirmishes(styles.length === 3);
  let f = game.state(),
    feedback = teams.map(() => []),
    orderCount = 0;
  while (f.result < 0 && f.tick < until) {
    const observations = [];
    const commands = policies.map((agent, t) => {
      if (!f.active[t]) return [];
      const v = game.observe(t, f, feedback[t]),
        team = teams[t],
        times = team.first;
      if (v.enemies.length) times.sight ??= f.tick;
      for (const e of v.enemies) {
        if (airfield(e.kind)) times.deckSeen ??= f.tick;
        if (flying(e.kind) && fighter(e.kind)) times.planeSeen ??= f.tick;
      }
      for (const c of v.contacts)
        if (c.at === f.tick) {
          times[c.channel] ??= f.tick;
          if (c.band === 'flight') times.flightSignal ??= f.tick;
        }
      for (const entry of v.outlook) {
        if (entry.level !== 'clue') times[entry.type] ??= f.tick;
      }
      if (record) observations[t] = v;
      const batch = agent(v);
      write?.(t, v, batch);
      return batch;
    });
    const { accepted, replies } = game.resolve(f, commands);
    feedback = replies;
    orderCount += accepted.length;
    record?.(f.tick, observations, accepted);
    for (const [t, a] of accepted) {
      const team = teams[t],
        times = team.first,
        b = branches[team.faction];
      if (a.op === 'build' && airfield(a.kind)) times.orderDeck ??= f.tick;
      if (a.op === 'move' && ['check-yard', 'check-ore'].includes(a.intent)) times.probe ??= f.tick;
      if (a.intent === 'cover-air' && a.op === 'build' && a.kind === b.battery)
        times.orderBattery ??= f.tick;
      if (a.intent === 'cut-expansion') times.raid ??= f.tick;
      if (a.intent === 'punish-lab') times.disrupt ??= f.tick;
      if (a.intent === 'verify-site') times.verify ??= f.tick;
      if (a.intent === 'fortify') times.fortify ??= f.tick;
      if (a.intent === 'counter-siege') times.batteryYard ??= f.tick;
      if (a.intent === 'flank-yard') times.flank ??= f.tick;
      if (a.intent === 'watch-sky') times.sky ??= f.tick;
      if (a.intent === 'second-bearing') times.bearing ??= f.tick;
      if (a.op === 'research' && a.tech === 'interception') times.orderAA ??= f.tick;
    }
    for (const [t, list] of replies.entries())
      for (const [j, error] of list.entries())
        if (error !== 'ok') failed.push({ tick: f.tick, team: t, error, order: commands[t][j] });
    for (let i = 0; i < INTERVAL && f.result < 0; i++) {
      const previous = f;
      game.step();
      f = game.state();
      scene.advance(f);
      for (const { team: t, type, kind, amount } of game.spectator().events) {
        const { first, delivered, projects, faction } = teams[t];
        if (type === 'built' && kind === 'hq') first.settled ??= f.tick;
        if (type === 'trained' || type === 'built') {
          delivered[kind] ??= f.tick;
          if (flying(kind) && fighter(kind)) first.launch ??= f.tick;
          if (kind === branches[faction].battery) first.battery ??= f.tick;
        }
        if (f.tick <= 180 * HZ) {
          const a = teams[t].early;
          if (type === 'lost' && kind === 'truck') a.workersLost++;
          if (type === 'lost' && flying(kind) && fighter(kind)) a.airLosses++;
          if (type === 'delivery') a.mined += amount;
        }
        if (type === 'researched') projects[amount] ??= f.tick;
      }
      for (const shot of f.shots) {
        // The compact shot tag 8 is deployed artillery, not a listener.
        const team = teams[shot.team],
          k = shot.k === 8 ? 'tank' : kinds[shot.k];
        team.used[k] ??= f.tick;
        if (flying(k) && fighter(k) && team.first.strike === undefined) {
          team.first.strike = f.tick;
          // Count only a finished, surviving battery on the previous
          // frame. Being in place does not imply the target is in range.
          if (teams.length === 2) {
            const defender = teams[1 - shot.team],
              battery = branches[defender.faction].battery;
            if (
              previous.units.some(
                (u) => u.team !== shot.team && u.kind === battery && !u.build && !u.down,
              )
            )
              defender.first.defended = f.tick;
          }
        }
        if (f.tick <= 180 * HZ) team.early[flying(k) ? 'airHits' : 'groundHits']++;
        if (shot.bounce) team.first.chain ??= f.tick;
      }
    }
  }
  return { setup, styles, winner: f.result, tick: f.tick, orderCount, teams, failed, ...scene.summary() };
}
export function fixtures(foe = 'airwing') {
  const tests = [];
  for (const map of Object.keys(landscapes))
    for (const a of factions)
      for (const b of factions)
        for (const seat of [0, 1])
          for (const policy of ['survey', 'patrol']) {
            tests.push([{ map, factions: [a, b] }, seat ? [foe, policy] : [policy, foe]]);
          }
  return tests;
}
// Fixed combinations, not repeated seeds. Each faction plays each
// controller in each starting position equally often.
export function mixedFixtures() {
  const styles = [
    'vanguard',
    'survey',
    'rush',
    'airwing',
    'siege',
    'expand',
    'foundry',
    'parallax',
    'hold',
  ];
  const cases = [];
  for (const a of factions)
    for (const b of factions) {
      if (a === b) continue;
      const c = factions.find((f) => f !== a && f !== b);
      for (const [i, style] of styles.entries())
        for (let j = 0; j < 5; j++) {
          const second = styles[(i + 2 * j + 1) % styles.length];
          const third = styles[(i + 5 + 3 * j + Math.floor(j / 2)) % styles.length];
          cases.push([{ map: 'caldera', factions: [a, b, c] }, [style, second, third]]);
        }
    }
  return cases;
}

export function mixedResults(games) {
  const wins = Object.fromEntries(
    factions.map((f) => [f, games.filter((g) => g.setup.factions[g.winner] === f).length]),
  );
  const teams = games.flatMap((g) => g.teams);
  const delivery = {};
  for (const [tech, kind] of [
    ['mastery', (f) => industry[f].apex],
    ['ballistics', (f) => branches[f].siege],
    ['payload', (f) => branches[f].bomber],
  ]) {
    const id = technology.indexOf(tech) + 1;
    const done = teams.filter((t) => t.projects[id] != null);
    const built = done.filter((t) => t.delivered[kind(t.faction)] >= t.projects[id]);
    const fired = built.filter((t) => t.used[kind(t.faction)] >= t.delivered[kind(t.faction)]);
    delivery[tech] = { researched: done.length, delivered: built.length, fired: fired.length };
  }
  return { games: games.length, wins, draws: games.filter((g) => g.winner === 3).length, delivery };
}

export function results(games) {
  const median = (items) => {
    const list = items.filter(Number.isFinite).sort((a, b) => a - b),
      n = list.length;
    return n ? (list[(n - 1) >> 1] + list[n >> 1]) / (2 * HZ) : null;
  };
  return ['survey', 'patrol'].map((style) => {
    const rows = games
      .filter((g) => g.teams.length === 2 && g.styles.includes(style))
      .map((g) => {
        const i = g.styles.indexOf(style);
        return {
          winner: g.winner === i,
          draw: g.winner === g.teams.length,
          limit: g.tick === LIMIT,
          own: g.teams[i].first,
          rival: g.teams[1 - i].first,
          lost: g.teams[i].early.workersLost,
          hits: g.teams[1 - i].early.airHits,
        };
      });
    const before = (row, key, deadline) => row.own[key] < row.rival[deadline];
    const count = (predicate) => rows.filter(predicate).length;
    const early = rows.filter((r) => before(r, 'deckSeen', 'launch'));
    return {
      style,
      games: rows.length,
      wins: count((r) => r.winner),
      draws: count((r) => r.draw),
      atLimit: count((r) => r.limit),
      enemyLaunch: count((r) => r.rival.launch),
      enemyStrike: count((r) => r.rival.strike),
      deckBeforeLaunch: early.length,
      medianLead: median(early.map((r) => r.rival.launch - r.own.deckSeen)),
      orderedBeforeStrike: count((r) => before(r, 'orderBattery', 'strike')),
      readyBeforeStrike: count((r) => before(r, 'battery', 'strike')),
      onFieldAtStrike: count((r) => r.own.defended),
      observedExpansion: count((r) => r.own.expansion),
      observedSiege: count((r) => r.own.artillery),
      workersLost180: rows.reduce((n, r) => n + r.lost, 0),
      enemyAirHits180: rows.reduce((n, r) => n + r.hits, 0),
    };
  });
}
// Partition only independent games. The output is in fixture order for
// reproducible comparisons across machines, including a single JS thread.
function run(testCases) {
  return testCases.map(([setup, styles]) => audit(setup, styles));
}
async function tournament(cases, jobs) {
  if (jobs === 1) return run(cases);
  const chunks = [];
  const span = Math.ceil(cases.length / jobs);
  for (let i = 0; i < cases.length; i += span) {
    const casesHere = cases.slice(i, i + span);
    chunks.push(
      new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { scouting: casesHere } });
        w.once('message', resolve);
        w.once('error', reject);
        w.once('exit', (code) => {
          if (code) reject(Error('Scouting study worker exited with ' + code));
        });
      }),
    );
  }
  return (await Promise.all(chunks)).flat();
}
if (!isMainThread && workerData?.scouting) {
  parentPort.postMessage(run(workerData.scouting));
} else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = process.argv.slice(2);
  const jobs = Number(
    options.find((x) => x.startsWith('--jobs='))?.slice(7) ?? Math.min(4, availableParallelism()),
  );
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 16) throw Error('--jobs must be between 1 and 16');
  const mixed = options.includes('--ffa');
  const opponents = options.includes('--all') ? ['airwing', 'siege', 'rush', 'expand'] : ['airwing'];
  const games = await tournament(mixed ? mixedFixtures() : opponents.flatMap(fixtures), jobs);
  const rejected = games.reduce((sum, g) => sum + g.failed.length, 0);
  const summary = mixed ? mixedResults(games) : results(games);
  const splits = mixed
    ? null
    : Object.fromEntries(
        opponents.map((style) => [style, results(games.filter((g) => g.styles.includes(style)))]),
      );
  if (rejected) process.exitCode = 1;
  if (options.includes('--json')) console.log(JSON.stringify({ summary, splits, rejected, games }));
  else if (mixed) {
    console.log(
      'Games',
      games.length,
      'Winners',
      summary.wins,
      'Draws',
      summary.draws,
      'Rejected orders',
      rejected,
    );
    console.table(summary.delivery);
  } else {
    for (const [foe, rows] of Object.entries(splits)) {
      console.log('Opponent', foe);
      console.table(rows);
    }
    if (opponents.length > 1) console.table(summary);
    console.log('Rejected orders', rejected);
  }
}
