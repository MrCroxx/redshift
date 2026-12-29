import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../engine.js';
import { branches, factions, technology, caldera, kinds } from '../roster.js';
import { discoveries, receipt, receiptStatus, reconReplay, signature } from '../recon-replay.js';
import { readPlan } from '../decisions.js';
import { playback } from '../web/playback.js';
import { focusReport } from '../web/intel.js';
import {
  affected,
  options,
  related,
  previewKind,
  projectGate,
  searchTerms,
  sourceLabel,
} from '../web/expedition/handbook.js';
import { response } from '../agents/scouting.js';
import { audit, results, mixedFixtures, mixedResults } from './scouting-study.mjs';

const bytes = Buffer.from(
  readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/id="core">([^<]+)/)[1],
  'base64',
);

test('a real forward probe buys air defence time against the same opponent from the same seat', () => {
  const setup = { map: 'rift', factions: ['human', 'array'] };
  const pair = [];
  for (const style of ['survey', 'patrol']) {
    const log = { orders: [] },
      clips = reconReplay({ team: 0, topic: 'flight' });
    const run = audit(setup, [style, 'airwing'], {
      until: 1150,
      record(t, views, batch) {
        clips.orders(views, batch);
        if (batch.length) log.orders.push([t, batch]);
      },
    });
    pair.push(run);
    assert.deepEqual(run.failed, []);
    assert(run.teams[0].delivered.drone);
    const { discovery, response: counter } = clips.clips;
    const [ours, opponent] = run.teams.map((t) => t.first);
    assert.equal(discovery.team, 0);
    assert.equal(counter.team, 0);
    assert.equal(counter.tick, ours.orderBattery);
    assert(ours.battery > counter.tick);
    if (style === 'patrol') {
      assert.equal(ours.probe, undefined);
      assert.equal(discovery.tick, ours.planeSeen);
      assert(opponent.strike < ours.battery);
      continue;
    }
    assert(ours.probe < discovery.tick);
    assert.equal(discovery.tick, ours.deckSeen);
    assert(discovery.tick < counter.tick);
    assert(ours.battery < opponent.launch);
    assert.equal(ours.defended, opponent.strike);
    // Prefetch must not pull a future report, dispatch or completion
    // back through the presentation cursor on a backward seek.
    const tape = playback(engine(bytes, setup), log);
    const inspect = (tick) => {
      tape.seek(tick);
      const { teams } = tape.stats(0);
      const rival = tape.stats(1).teams[0];
      for (const hidden of [teams[1], rival]) {
        assert(hidden.hidden);
        for (const key of ['plan', 'outlook', 'reaction', 'jobs', 'strength'])
          assert(!Object.hasOwn(hidden, key), key);
      }
      return teams[0];
    };
    const finished = inspect(ours.battery + 10);
    assert.equal(finished.reaction.status, '已建成');
    const before = inspect(discovery.tick - 1);
    assert(!before.outlook.some((w) => w.type === 'flight'));
    assert(!before.reaction);
    const sighting = inspect(discovery.tick);
    assert(sighting.outlook.some((w) => w.kind === 'gantry' && w.level === 'likely'));
    assert.equal(focusReport(sighting, discovery).text, '起降平台 · 目视');
    assert(!sighting.reaction);
    const dispatch = inspect(counter.tick);
    assert.equal(dispatch.reaction.kind, 'flakpost');
    assert.deepEqual(dispatch.reaction.evidence, discovery);
    assert.equal(focusReport(dispatch, counter).text, '高射炮台 · 已派工');
    assert.equal(inspect(ours.battery - 20).reaction.status, '施工中');
    tape.reset();
    assert.deepEqual(inspect(counter.tick).reaction, dispatch.reaction);
  }
  const [probe, patrol] = results(pair);
  assert.equal(probe.readyBeforeStrike, 1);
  assert.equal(patrol.readyBeforeStrike, 0);
  assert.equal(probe.deckBeforeLaunch, 1);
  assert.equal(patrol.medianLead, null);
  assert.deepEqual([probe.onFieldAtStrike, patrol.onFieldAtStrike], [1, 0]);
});

const deck = {
  type: 'flight',
  side: 1,
  at: 20,
  since: 10,
  until: 680,
  kind: 'gantry',
  source: 'sight',
  level: 'likely',
  x: 40,
  y: 28,
};
const clue = {
  type: 'flight',
  side: null,
  at: 20,
  since: 20,
  until: 120,
  source: 'spectrum',
  level: 'clue',
  band: 'flight',
  x: 41.5,
  y: 29.5,
};
const worker = { kind: 'truck', id: 3, team: 0, x: 8, y: 9 };
const unit = { id: 5, team: 0, kind: 'tank', x: 13, y: 8 };
const view = { team: 0, faction: 'human', tick: 20, own: [worker, unit], outlook: [deck] };
const order = { op: 'build', id: 3, kind: 'flakpost', x: 12, y: 10, intent: 'cover-air' };

test('anonymous, stale, unrelated, invalid and unaccepted orders cannot claim credit for a counter', () => {
  const a = receipt(view, order);
  assert.equal(a.report, deck);
  assert.equal(receipt(view, { ...order, id: 5 }), undefined);
  assert.equal(receipt(view, { ...order, id: 74 }), undefined);
  assert.equal(receipt(view, { ...order, intent: 'flight-deck' }), undefined);
  assert.equal(receipt({ ...view, own: [{ ...worker, team: 2 }] }, order), undefined);
  for (const r of [
    clue,
    { ...deck, source: 'scan' },
    { ...deck, side: 0 },
    { ...deck, until: 20 },
    { ...deck, at: 30 },
    { ...deck, level: 'clue' },
  ]) {
    assert.equal(receipt({ ...view, outlook: [r] }, order), undefined);
  }
  const c = reconReplay();
  c.orders([view], []);
  assert.deepEqual(c.clips, {});
  c.orders([view], [[0, order]]);
  assert.equal(c.clips.response.tick, view.tick);
  const rerouted = { ...view, tick: 30, own: [{ ...worker, blueprint: order.kind, gx: 12, gy: 16 }] };
  assert.equal(receiptStatus(a, rerouted), '现场无建筑');
  const raid = { op: 'push', intent: 'cut-expansion', id: 5, x: 61, y: 28, kind: '<markup>' };
  const enemy = { ...deck, kind: 'hq', type: 'expansion' };
  const other = { ...enemy, x: 60, side: 2 };
  assert(!receipt({ ...view, outlook: [enemy] }, raid));
  const move = receipt({ ...view, outlook: [enemy, other] }, raid);
  assert.equal(move.report.side, 2);
  assert(!('kind' in move));
});

test('same-tick foundations stay distinct and stale contacts never snap to a hidden target', () => {
  const sequence = discoveries();
  const first = { ...deck, at: 10 };
  sequence.observe({ ...view, tick: 10, outlook: [first] });
  const another = { ...deck, x: 50 };
  sequence.observe({ ...view, outlook: [another] });
  assert.deepEqual(sequence.at(0, deck), { tick: 10, team: 0, x: 40, y: 28 });
  assert.equal(sequence.at(0, another).tick, 20);
  const side = { ...view, factions: ['human', 'array'], tick: 30 };
  assert.equal(focusReport(side, deck).text, '起降平台 · 上次目视');
  assert(!focusReport({ ...side, hidden: true }, deck));
  assert(!focusReport(side, another));
});

test('a spectral clue prompts verification only and carries no precise target or rival tag', () => {
  const packet = { ...view, outlook: [clue] };
  assert.equal(signature(packet), clue);
  assert(!signature({ ...packet, tick: 30 }));
  const cue = reconReplay();
  cue.orders([packet], [[0, order]]);
  assert.deepEqual(cue.clips, { signature: { team: 0, tick: 20, x: 41.5, y: 29.5 } });
  assert.deepEqual(focusReport(packet, clue), {
    team: 0,
    tick: 20,
    x: 41.5,
    y: 29.5,
    channel: 'spectrum',
  });
  const plan = response(packet, worker, [unit]);
  assert.equal(plan.action, 'verify');
  assert(!plan.needAir);
  const note = {
    mode: 'muster',
    reason: 'escort',
    x: 11,
    y: 11,
    ready: 1,
    seen: 0,
    guards: 0,
    assembled: 1,
    ours: 1,
    theirs: 0,
    need: 3,
  };
  const read = (intel) => readPlan({ ...note, intel }, 20, {}, packet.outlook).intel;
  const estimate = { ...clue, action: 'verify' };
  assert.equal(read(estimate).action, 'verify');
  for (const patch of [
    { x: 42 },
    { side: 0 },
    { action: '__proto__' },
    { action: 'intercept' },
    { kind: 'gantry' },
    { source: 'wake' },
    { count: 2 },
    { at: 21 },
    { until: 19 },
  ]) {
    assert(!read({ ...estimate, ...patch }));
  }
});

test('each catalogue can navigate all unlocks, primary research hosts and actual upgrade recipients', () => {
  const { catalog, projects } = engine(bytes, caldera);
  for (const f of factions) {
    const tree = branches[f],
      roster = catalog[f];
    const { product } = options(roster, tree.airfield);
    assert.deepEqual(product.toSorted(), [tree.eye, tree.interceptor, tree.bomber].toSorted());
    assert(!options(roster, 'factory').product.some((p) => product.includes(p)));
    assert(sourceLabel(roster, tree.bomber).startsWith(roster[tree.airfield].name));
    assert(related(roster, f, tree.eye).includes('survey'));
    assert(!related(roster, f, tree.bomber).includes('mobility'));
    assert(related(roster, f, tree.interceptor).includes('avionics'));
    assert(!affected('sorting', f, tree.assault, roster[tree.assault]));
    for (const tech of technology) {
      const host = projects[tech].byFaction[f];
      const example = previewKind(roster, f, tech, host);
      assert(example, tech);
      assert(related(roster, f, host).includes(tech));
      assert(affected(tech, f, example, roster[example]), f + ' ' + tech + ' ' + example);
      assert.equal(!!projectGate(projects[tech], f), !!projects[tech].requiresAny?.length);
    }
  }
});

test('field names are unique, but common roles and old lookups work across factions', () => {
  const { catalog, projects } = engine(bytes, caldera);
  const index = [];
  for (const faction of factions) {
    const r = catalog[faction],
      tree = branches[faction];
    for (const [kind, spec] of Object.entries(r))
      index.push({ faction, kind, terms: searchTerms({ kind, faction }, spec) });
    const find = (word) =>
      index
        .filter((u) => u.faction === faction && u.terms.some((t) => t.includes(word)))
        .map((u) => u.kind);
    assert(find('机库').includes(tree.airfield));
    assert(find('防空').includes(tree.battery));
    assert(find('轰炸机').includes(tree.bomber));
    assert(find('截击机').includes(tree.interceptor));
    assert(find('侦察机').includes(tree.eye));
    assert(find('矿车').includes('truck'));
    assert.equal(
      new Set(Object.values(projects).map((p) => p.notesByFaction[faction].name)).size,
      technology.length,
    );
    if (faction === 'human') {
      for (const word of ['野牛', '电磁坦克']) assert.deepEqual(find(word), ['tank']);
    }
  }
});

test('three-sided comparisons cover the same roles in each seat and only credit delivered weapons', () => {
  const cases = mixedFixtures();
  assert.equal(cases.length, 270);
  assert.equal(new Set(cases.map((c) => JSON.stringify(c))).size, 270);
  const counts = new Map();
  for (const [{ factions: sides }, styles] of cases) {
    assert.equal(new Set(sides).size, 3);
    for (const [i, f] of sides.entries()) {
      const key = [i, f, styles[i]].join('/');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  assert.equal(counts.size, 3 * 3 * 9);
  assert.deepEqual([...new Set(counts.values())], [10]);
  const projects = { [technology.indexOf('payload') + 1]: 13 };
  const teams = factions.map((faction, i) => {
    const bomber = branches[faction].bomber;
    return {
      faction,
      projects,
      delivered: i ? { [bomber]: 54 } : {},
      used: { [bomber]: i === 2 ? 58 : 28 },
    };
  });
  const summary = mixedResults([{ setup: caldera, winner: 3, teams }]);
  assert.equal(summary.draws, 1);
  assert.deepEqual(summary.delivery.payload, { researched: 3, delivered: 2, fired: 1 });
});

test('air chapter favours a local engagement over an unrelated salvo on another front', () => {
  const replay = reconReplay();
  const shot = { x: 2, y: 4, bx: 6, by: 4, k: kinds.indexOf('falcon'), target: 2 };
  const planes = [
    { id: 1, x: 2, y: 4, kind: 'falcon' },
    { id: 2, x: 6, y: 4, kind: 'razor' },
  ];
  const far = { x: 50, y: 26, bx: 51, by: 26, k: kinds.indexOf('guard') };
  replay.advance({ units: planes }, { tick: 1, shots: [shot, ...Array(8).fill(far)] }, []);
  replay.advance(
    { units: [...planes, { id: 3, x: 3, y: 6, kind: 'flak' }] },
    { tick: 2, shots: [shot] },
    [],
  );
  assert.deepEqual(replay.clips.airbattle, { tick: 2, x: 4, y: 4 });
});
