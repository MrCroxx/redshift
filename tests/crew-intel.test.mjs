import { buildFactories, muster } from './muster.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import { evidence, sector } from '../evidence.js';
import { sectorLine } from '../web/intel.js';
import { signalReplay } from '../signal-replay.mjs';

const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const match = () => engine(bytes, { factions: ['human', 'shell'] });
const step = (g, n) => {
  for (let i = 0; i < n; i++) g.step();
};
const observe = (g, t = 0) => g.observe(t, g.state());
const unit = (g, t, k) => observe(g, t).own.find((v) => v.kind === k);

test('opposing production cannot leave holes in friendly serials, even if a unit emerges first', () => {
  const a = match(),
    b = match();
  const train = (g, t, kind) => g.apply(t, { op: 'train', id: unit(g, t, 'factory').id, kind });
  for (const g of [a, b]) buildFactories(g, 0, 1);
  assert.equal(train(a, 1, 'augur'), 'ok');
  for (const g of [a, b]) {
    assert.equal(train(g, 0, 'tank'), 'ok');
    step(g, 92);
  }
  assert.equal(observe(a, 1).own.length, observe(b, 1).own.length + 1);
  assert.deepEqual(
    observe(a).own.map((u) => [u.id, u.kind]),
    observe(b).own.map((u) => [u.id, u.kind]),
  );
  assert.deepEqual(observe(a).enemies, []);
  assert.deepEqual(observe(b).enemies, []);
});

test('only current local optical tracks are legal focus targets, irrespective of debug reads and rewinds', () => {
  const a = match(),
    b = match();
  for (const g of [a, b]) muster(g, ['drone', 'guard']);
  const drone = unit(a, 0, 'drone'),
    guard = unit(a, 0, 'guard');
  const lookout = { x: a.homes[1][0] - 7, y: a.homes[1][1] + 3 };
  const flight = 210;
  const focus = (g, target) => g.apply(0, { id: guard.id, op: 'focus', target });
  for (const g of [a, b]) assert.equal(g.apply(0, { op: 'move', id: drone.id, ...lookout }), 'ok');
  for (let t = 1; t <= flight; t++) {
    a.step();
    b.step();
    observe(a);
    observe(a, 1);
  }
  const view = observe(a);
  assert.deepEqual(view, observe(b));
  assert(view.enemies.length > 1);
  const e = view.enemies.find((v) => v.kind === 'hq');
  const actual = a
    .state()
    .units.find((u) => u.team === 1 && u.kind === e.kind && u.x === e.x && u.y === e.y);
  assert.notEqual(actual.id, e.id);
  assert.equal(focus(a, actual.id), 'invalid');
  assert.equal(focus(a, e.id), 'ok');
  assert.equal(a.apply(0, { id: guard.id, op: 'stop' }), 'ok');
  assert.equal(a.apply(0, { id: drone.id, op: 'move', x: 6, y: 17 }), 'ok');
  step(a, flight);
  assert.equal(observe(a).enemies.length, 0);
  assert.equal(focus(a, e.id), 'invalid');
  assert.equal(a.apply(0, { id: drone.id, op: 'move', ...lookout }), 'ok');
  step(a, flight);
  assert(observe(a).enemies.some((u) => u.id === e.id && u.kind === e.kind));
  a.reset();
  assert.equal(focus(a, e.id), 'invalid');
});

test('the wire format preserves the shell, pilot and ownership across two crew changes', () => {
  const g = match();
  muster(g, ['tank'], ['tank']);
  const hull = unit(g, 1, 'tank'),
    before = observe(g, 1);
  const leave = (t, id) => g.apply(t, { op: 'leave', id });
  assert.equal(leave(0, unit(g, 0, 'tank').id), 'invalid');
  assert.equal(leave(1, unit(g, 1, 'truck').id), 'invalid');
  assert.equal(leave(1, hull.id), 'ok');
  step(g, 30);
  const empty = unit(g, 1, 'tank'),
    pilot = unit(g, 1, 'pilot');
  assert.equal(empty.id, hull.id);
  assert(empty.vacant && !empty.crewHP);
  assert.equal(pilot.hp, hull.crewHP);
  assert.equal(empty.sources[0], pilot.id);
  assert.equal(g.apply(1, { op: 'push', id: empty.id, x: 5, y: 14 }), 'invalid');
  assert.equal(g.apply(1, { op: 'board', id: pilot.id, target: hull.id }), 'ok');
  step(g, 49);
  assert.equal(unit(g, 1, 'pilot').boarding, hull.id);
  step(g, 1);
  assert.equal(unit(g, 1, 'tank').boarded, pilot.id);
  assert.equal(unit(g, 1, 'tank').hp, hull.hp);
  assert.equal(observe(g, 1).own.length, before.own.length);
  assert.equal(leave(1, hull.id), 'ok');
  step(g, 30);
  assert.equal(unit(g, 1, 'pilot').id, pilot.id);
  assert.equal(unit(g, 1, 'pilot').hp, pilot.hp);
});

test('both controllers save the last five materials for a miner and remember visible depletion in fog', () => {
  for (const style of ['foundry', 'vanguard'])
    for (const race of ['human', 'shell', 'array']) {
      const g = engine(bytes, { factions: [race, 'array'] });
      const start = observe(g);
      const policy = createPolicy(style);
      policy(start);
      const own = start.own.filter((u) => ['hq', 'factory'].includes(u.kind));
      const later = (tick, materials, remaining) =>
        policy({
          ...start,
          tick,
          own,
          materials,
          deposits: start.deposits.map((d) => ({ ...d, remaining })),
        });
      const spending = (a) => ['build', 'train'].includes(a.op);
      assert.equal(later(1600, 45, 144).filter(spending).length, 0);
      assert(later(1610, 50, null).some((a) => a.op === 'train' && a.kind === 'truck'));
      later(1620, 45, 0);
      assert(!later(1630, 50, null).some((a) => a.kind === 'truck'));
      assert(!later(start.limit - 20, 50, 144).some((a) => a.kind === 'truck'));
    }
});

test('signal interpretation and the replay use only contemporaneous evidence from the reported sector', () => {
  const sound = { channel: 'sound', x: 5.5, y: 5.5, radius: 3, quality: 'size', band: 'heavy', at: 20 };
  const echo = { ...sound, channel: 'ground' };
  const scan = { ...sound, channel: 'scan', quality: 'class', band: 'air', x: 4.5, y: 6.5, radius: 1.5 };
  const mark = { ...sound, team: 0, tick: 20 };
  const v = {
    team: 0,
    tick: 20,
    contacts: [sound, echo],
    enemies: [],
    own: [{ id: 12, kind: 'drone', x: 8, y: 8 }],
  };
  assert.equal(sector(scan), sector(sound));
  assert(evidence(v, sound).possibleFeint);
  assert.match(sectorLine(v, mark), /诱饵/);
  assert.equal(sectorLine({ ...v, team: 1 }, mark), '');
  assert.equal(sectorLine({ ...v, tick: 10 }, mark), '');
  const mixed = { ...v, contacts: [sound, scan, { ...echo, channel: 'tremor' }] };
  assert(!evidence(mixed, sound).possibleFeint);
  assert.match(sectorLine(mixed, mark), /飞行器/);
  const jam = { ...v, contacts: [{ ...scan, quality: 'presence', band: null }] };
  assert.match(sectorLine(jam, mark), /受扰/);
  assert.doesNotMatch(sectorLine({ ...v, enemies: [{ kind: 'tank', x: 7.5, y: 5 }] }, mark), /野牛坦克/);
  assert.match(sectorLine({ ...v, enemies: [{ kind: 'tank', x: 7.49, y: 5 }] }, mark), /野牛坦克/);
  const rejected = signalReplay(),
    follow = signalReplay();
  const act = { id: 12, op: 'scan', evidence: sound };
  rejected.advance(
    [v],
    [
      [0, { ...act, id: 999 }],
      [0, { ...act, evidence: echo }],
      [1, act],
    ],
  );
  assert.equal(rejected.best.sound.responded, false);
  follow.advance([v], [[0, act]]);
  const initial = follow.best.sound;
  assert(initial.responded);
  follow.advance([{ ...v, tick: 30, contacts: [{ ...scan, at: 30 }] }], []);
  assert(follow.best.sound.score > initial.score);
  assert(!JSON.stringify(follow.best.sound).includes('air'));
});
