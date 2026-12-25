import { muster } from './muster.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signals } from '../sensors.js';
import { engine } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import { perspective } from '../web/intel.js';

const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const tower = { id: 1, team: 0, x: 5, y: 8, kind: 'hq' };
const guard = { id: 2, team: 0, x: 8, y: 8, kind: 'guard' };
const tank = { id: 91, team: 1, x: 16, y: 8, kind: 'tank' };
const drone = { id: 92, team: 1, x: 16, y: 8, kind: 'drone', mimic: 51 };
const read = (units, tick = 20, history = []) =>
  signals(
    0,
    { units, tick },
    { units: units.map((u) => ({ ...u, x: u.x - 1 })) },
    new Uint8Array(1440),
    48,
    history,
  );
test('coarse contacts do not leak ids, sub-tile positions, individual counts or decoy flags', () => {
  const one = read([tower, tank]);
  assert.deepEqual(one, [
    { channel: 'ground', quality: 'presence', band: null, x: 17.5, y: 9.5, radius: 3, at: 20 },
  ]);
  assert.deepEqual(read([tower, tank, { ...tank, id: 93, x: 16.6 }]), one);
  assert.deepEqual(read([tower, drone]), one);
  assert.equal(read([tower, { ...guard, x: 7 }, tank])[0].band, null);
  assert.equal(read([tower, guard, tank])[0].band, 'heavy');
  assert.deepEqual(read([tower, guard, tank]), read([tower, guard, drone]));
});
test('stale reports depend on elapsed time, never on hidden deaths', () => {
  const seen = read([tower, tank]);
  const after = read([tower], 30, seen);
  assert.equal(after[0].at, 20);
  assert(after[0].radius > seen[0].radius);
  assert.deepEqual(after, read([tower, tank], 30, seen));
  assert.deepEqual(read([tower], 60, after), []);
});
test('quiet movement suppresses passive contacts while an active sweep still sees a vehicle', () => {
  const quiet = { ...tank, silent: true };
  assert.deepEqual(read([tower, quiet]), []);
  const scan = { ...tower, kind: 'drone', pulse: 1 };
  assert.equal(read([scan, quiet])[0].band, 'vehicle');
  assert.equal(read([scan, drone])[0].band, 'air');
  assert.equal(read([scan, drone, quiet])[0].band, 'mixed');
});
test('scan and mimic share a cooldown, silent troops cannot fire or deploy, reset clears sensors', () => {
  const g = engine(bytes),
    start = g.observe(0, g.state());
  muster(g, ['tank', 'drone']);
  const obs = g.observe(0, g.state());
  const d = obs.own.find((u) => u.kind === 'drone'),
    tank = obs.own.find((u) => u.kind === 'tank');
  assert.equal(g.apply(0, { op: 'scan', id: d.id }), 'ok');
  assert.equal(g.apply(0, { op: 'mimic', id: d.id }), 'sensor-cooldown');
  assert.equal(g.apply(0, { op: 'silent', id: tank.id }), 'ok');
  for (const op of ['deploy', 'push', 'focus']) assert.equal(g.apply(0, { op, id: tank.id }), 'silent-mode');
  assert.equal(g.apply(0, { op: 'normal', id: tank.id }), 'ok');
  assert.equal(g.apply(0, { op: 'deploy', id: tank.id }), 'ok');
  for (let i = 0; i < 120; i++) g.step();
  assert.equal(g.apply(0, { op: 'mimic', id: d.id }), 'ok');
  g.reset();
  assert.deepEqual(g.observe(0, g.state()), start);
});
test('spectator and agent agree at the three bookmarked decisions, without hidden shots or units', () => {
  const g = engine(bytes);
  const controllers = [createPolicy('foundry'), createPolicy('vanguard')];
  const marks = [];
  for (let i = 0; i <= 600 && marks.length < 3; i++) {
    if (i % 10 === 0) {
      const f = g.state(),
        views = [0, 1].map((t) => g.observe(t, f)),
        [a, b] = views;
      const shown = perspective(f, a);
      assert.deepEqual(
        shown.units.filter((u) => u.team === 1).map((u) => u.id),
        a.enemies.map((u) => u.id),
      );
      assert.deepEqual(shown.shots, []);
      const fresh = a.contacts.filter((c) => c.at === a.tick);
      if (!marks.length && fresh.length) {
        assert.equal(fresh[0].channel, 'ground');
        assert.equal(fresh[0].quality, 'presence');
        assert.equal(a.enemies.length, 0);
        assert(b.own.some((u) => u.mimic));
        marks.push(i);
      } else if (marks.length === 1 && fresh.some((c) => c.channel === 'scan')) {
        assert.equal(b.contacts[0].channel, 'emission');
        assert.equal(a.enemies.length, 0);
        assert.deepEqual(
          fresh.map((c) => c.band),
          ['mixed'],
        );
        assert.equal(
          g.apply(0, {
            op: 'focus',
            id: a.own.find((u) => u.kind === 'guard').id,
            target: b.own.find((u) => u.kind === 'guard').id,
          }),
          'invalid',
        );
        marks.push(i);
      } else if (marks.length === 2 && a.enemies.length) {
        assert.deepEqual(
          a.enemies.map((u) => u.kind),
          ['guard'],
        );
        assert(!a.enemies.some((u) => u.kind === 'drone'));
        marks.push(i);
      }
      g.resolve(
        f,
        views.map((v, t) => controllers[t](v)),
      );
    }
    g.step();
  }
  assert.equal(marks.length, 3);
  assert.equal(marks[1] - marks[0], 10);
  assert(marks[2] > marks[1]);
});
