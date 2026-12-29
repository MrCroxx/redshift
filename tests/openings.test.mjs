import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, HZ } from '../engine.js';
import { factions, industry, technology, formations } from '../roster.js';
import { readPlan } from '../decisions.js';
import { playback } from '../web/playback.js';
import { workTicks } from '../web/cast/records.js';
import { unitInfo } from '../web/cast/unit-info.js';
import { strategyReplay, productionReplay } from '../skirmish.js';
import { buildFactories, apron } from './muster.mjs';
import { runOpening, summarize } from './openings.mjs';

const bytes = Buffer.from(
  readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/id="core">([^<]+)/)[1],
  'base64',
);

test('each faction advertises its actual research hosts, costs and counter options', () => {
  const g = engine(bytes, formations[0]),
    first = g.observe(0, g.state());
  const { roster, rules, mining, projects } = first;
  assert.deepEqual(rules.industry, industry);
  assert.deepEqual(rules.expedite, { by: 'factory', precision: 6, extraWork: 1, refundable: false });
  assert.equal(mining.passivePrecisionInterval, 15 * HZ);
  assert.equal(mining.localRadius, 9);
  assert.equal(projects.sorting.time, 45 * HZ);
  assert.equal(projects.mastery.time, 65 * HZ);
  assert.deepEqual([mining.cut, mining.sortedCut], [3 * HZ, 2 * HZ]);
  for (const faction of factions) {
    const { site, line, apex } = industry[faction],
      r = roster[faction];
    assert(r.factory.commands.includes('expedite'));
    assert.equal(r[site].production.requires, 'lab');
    assert.deepEqual(r[site].projects, ['mastery']);
    assert.deepEqual(
      r.lab.projects,
      technology.filter((k) => projects[k].byFaction[faction] === 'lab'),
    );
    assert.equal(r[line].production.requires, site);
    assert.deepEqual(r[apex].production, {
      op: 'train',
      by: 'factory',
      requires: site,
      requiresTech: 'mastery',
    });
    assert.equal(r[apex].air, false);
    assert(r.guard.vsBuilding < 0);
    assert(r[apex].vsBuilding > 0);
    for (const other of factions.filter((f) => f !== faction)) {
      for (const k of Object.values(industry[other])) assert(!r[k]);
    }
  }
  assert(roster.human.mortar.secondary.friendlyFire);
  assert(roster.shell.urchin.antiAir.range > roster.shell.urchin.range);
  assert.equal(roster.array.kite.sensors.bearing, 'stationary-10');
  assert(roster.shell.borer.commands.includes('leave'));
  assert.equal(roster.array.driver.lockDamage, 26);
  assert.equal(roster.shell.borer.restoreOnBuilding, 14);
});
test('a purchased rush accelerates only the current head and survives tape rewinds', () => {
  const setup = formations[0],
    live = engine(bytes, setup),
    order = apron(0, live);
  const [factory] = buildFactories(live, 0);
  const before = live.state(),
    t = before.tick,
    id = factory.id;
  const train = { id, op: 'train', kind: 'guard' },
    expedite = { id, op: 'expedite' };
  assert.equal(live.apply(0, expedite), 'invalid');
  const commands = [train, train, expedite, expedite];
  const turn = live.resolve(before, [commands, []]);
  assert.deepEqual(turn.replies[0], ['ok', 'ok', 'ok', 'already-expedited']);
  assert.equal(live.state().fine[0], before.fine[0] - 6);
  const tape = playback(engine(bytes, setup), {
    orders: [
      [0, [[0, order]]],
      [t, turn.accepted],
    ],
  });
  const stats = live.catalog.human.guard;
  const finish = t + Math.ceil(stats.time / 2);
  const line = (s) => s.units.find((u) => u.id === id);
  const clips = strategyReplay();
  for (let tick = t + 1; tick <= finish; tick++) {
    const prev = live.state();
    live.step();
    const state = live.state(),
      own = live.observe(0, state).own;
    clips.advance(prev, state);
    const shot = tape.seek(tick);
    assert.deepEqual(line(shot.frame), line(state));
    assert.equal(line(state).left, own.find((u) => u.id === id).left);
    const job = tape.stats().teams[0].jobs.find((j) => j.u.id === id);
    // Commanders only receive decision snapshots. Lookahead or a
    // spectator watching at ten Hz must not disclose an order early.
    const known = tape.stats(0).teams[0].jobs.find((j) => j.u.id === id);
    if (tick < t + HZ) assert(!known);
    if (tick % HZ === 0) assert.equal(known.eta, job.eta);
    assert.equal(!!job.u.expedited, tick < finish);
    assert.equal(job.eta, tick < finish ? finish - tick : stats.time);
    assert.equal(tape.stats().teams[0].rushCost, 6);
    assert.equal(tape.stats(0).teams[0].rushCost, tick < t + HZ ? 0 : 6);
    assert.equal(tape.stats(1).teams[0].rushCost, undefined);
    assert.equal(tape.stats(1).teams[0].jobs, undefined);
    assert.equal(shot.frame.units.filter((u) => u.kind === 'guard').length, Number(tick === finish));
  }
  assert.equal(clips.clips.mobilize.tick, t + 1);
  assert.equal(clips.clips.mobilize.kind, 'guard');
  assert.equal(line(tape.seek(t + 1).frame).left, stats.time - 2);
  assert.equal(line(tape.seek(t).frame).left, 0);
  assert.equal(tape.stats().teams[0].rushCost, 0);
});
test('expedite and one or two array helpers are additive without phantom link-up chapters', () => {
  for (let helpers = 0; helpers <= 2; helpers++)
    for (let t = 0; t < 3; t++)
      for (const expedited of [true, false]) {
        for (let work = 1; work <= 164; work++) {
          let left = work,
            n = 0;
          while (left > 0) {
            n++;
            left -= 1 + Number(expedited) + ((n + t) % 3 === 0 ? helpers : 0);
          }
          assert.equal(workTicks(work, helpers, t, expedited), n);
        }
      }
  const scene = productionReplay();
  const worker = { kind: 'truck', id: 3, team: 0, link: 2, sources: [2, 0] };
  const frame = (tick) => ({
    tick,
    units: [worker, { kind: 'factory', id: 2, team: 0, left: 74 - tick * 2, expedited: true }],
  });
  for (let t = 1; t <= 26; t++) scene.advance(frame(t - 1), frame(t), []);
  assert(!scene.clips.linkup);
});
test('private intent, active damage and delivery clocks stay on the correct side', () => {
  const g = engine(bytes, formations[0]);
  const plan = {
    x: 9,
    y: 6,
    mode: 'muster',
    reason: 'escort',
    ours: 1,
    theirs: 0,
    ready: 1,
    seen: 0,
    assembled: 1,
    need: 3,
    guards: 1,
    opening: 'rush',
    read: 'column',
  };
  assert.deepEqual(readPlan(plan, 10), { ...plan, tick: 10 });
  assert(!('opening' in readPlan({ ...plan, opening: '<x>' }, 10)));
  assert(!('read' in readPlan({ ...plan, read: 'constructor' }, 10)));
  const driver = { ...g.state().units[0], kind: 'driver', faction: 'array', sources: [34, 51] };
  const rule = g.catalog.array.driver;
  const own = unitInfo(g, { jobs: [], tech: [] }, driver),
    other = unitInfo(g, { hidden: true }, driver);
  assert.equal(Object.fromEntries(own.stats)['伤害'], rule.damage + rule.lockDamage);
  assert.equal(Object.fromEntries(other.stats)['伤害'], rule.damage);
  assert(!other.detail.includes('已生效'));
  const truck = { ...g.state().units.find((u) => u.kind === 'truck'), work: 10, order: 'mine' };
  assert.equal(unitInfo(g, { jobs: [], tech: ['sorting'] }, truck).progress, 0.5);
  assert.equal(unitInfo(g, { jobs: [], tech: [] }, truck).progress, 1 / 3);
});
test('the same early attack can break a greedy opening and fall behind a surviving defender', () => {
  const setup = { map: 'rift', factions: ['human', 'shell'] };
  const [race, held] = ['expand', 'hold'].map((style) => runOpening(setup, ['rush', style]));
  for (const g of [race, held]) {
    assert.deepEqual(g.failures, []);
    assert(g.teams[0].expedites > 0);
    assert(g.firstShot > 20 * HZ);
    assert(!g.teams[0].at.expanded || g.teams[0].at.expanded > g.firstShot);
  }
  assert.equal(race.winner, 'rush');
  assert(race.teams[1].at.breach < 180 * HZ);
  assert.equal(held.winner, 'hold');
  assert(held.intact);
  const [attacker, defender] = held.teams;
  assert(defender.oreAt240 > attacker.oreAt240);
  assert(defender.at.expanded < (attacker.at.expanded ?? Infinity));
  assert(defender.tech.mastery > defender.at.researched);
  assert(defender.at.apex > defender.tech.mastery);
  const reverse = { ...held, styles: held.styles.toReversed(), teams: held.teams.toReversed() };
  const report = summarize([reverse], ['rush', 'hold']);
  assert.deepEqual(report.oreAt240, [attacker.oreAt240, defender.oreAt240]);
  assert.deepEqual(report.wins, [0, 1]);
  assert.equal(report.advancedDeployed, 1);
  assert.equal(report.advancedEngaged, 0);
});

test('the opening audit credits the first shot to its team after the actual delivery', () => {
  const game = runOpening({ map: 'basin', factions: ['array', 'human'] }, ['expand', 'expand']);
  const [array, human] = game.teams;
  assert(array.at.apexShot > array.at.apex);
  assert(array.at.apexShot <= game.tick);
  assert(!human.at.apexShot || human.at.apexShot > human.at.apex);
  for (const { at } of game.teams) if (at.lineShot) assert(at.lineShot >= at.line);
});
