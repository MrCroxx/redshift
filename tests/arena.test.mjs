import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { engine, INTERVAL } from '../engine.js';
import { policy } from '../agents/policy.js';

const template = readFileSync('index.html', 'utf8');
const bytes = Buffer.from(template.match(/id="core">([^<]+)/)[1], 'base64');
test('observations mask enemy positions, orders and economy', () => {
  const g = engine(bytes),
    frame = g.state();
  for (const team of [0, 1]) {
    const view = g.observe(team, frame);
    assert(view.own.every((u) => u.team === team));
    assert.deepEqual(view.enemies, []);
    assert.equal(view.materials, 215);
    assert(!('mats' in view));
    const enemy = frame.units.find((u) => u.team !== team);
    assert.equal(g.apply(team, { id: enemy.id, op: 'train', kind: 'truck' }), 'invalid');
    assert.equal(
      g.apply(team, { id: view.own.find((u) => u.kind === 'guard').id, op: 'focus', target: enemy.id }),
      'invalid',
    );
  }
  const drone = frame.units.find((u) => u.team === 0 && u.kind === 'drone');
  g.apply(0, { id: drone.id, op: 'move', x: 41, y: 12 });
  for (let i = 0; i < 61; i++) g.step();
  const seen = g.observe(0, g.state()).enemies;
  assert(seen.length > 0);
  assert(seen.every((u) => !('queue' in u || 'order' in u || 'gx' in u)));
});
test('invalid and foreign orders do not spend resources', () => {
  const g = engine(bytes);
  const before = g.state();
  const result = g.resolve(before, [
    [
      { op: 'train', id: 1, kind: 'tank' },
      { op: 'build', kind: 'mine', x: 8, y: 13 },
      { op: 'move', id: 5, x: NaN },
    ],
    [],
  ]);
  assert.deepEqual(result.accepted, []);
  assert.deepEqual(g.state(), before);
});
test('external two-process match replays identically at every simulation tick', () => {
  const dir = mkdtempSync(join(tmpdir(), 'redshift-'));
  try {
    const output = join(dir, 'match.html');
    execFileSync(process.execPath, ['arena.mjs'], { env: { ...process.env, REPLAY: output } });
    const replay = JSON.parse(readFileSync(output, 'utf8').match(/id="record">([^<]+)/)[1]);
    const a = engine(bytes),
      b = engine(bytes);
    const entries = new Map(replay.orders);
    for (let t = 0; t < replay.tick; t++) {
      if (t % INTERVAL === 0) {
        const f = a.state();
        const { accepted } = a.resolve(
          f,
          ['foundry', 'vanguard'].map((s, i) => policy(a.observe(i, f), s)),
        );
        assert.deepEqual(accepted, entries.get(t) || []);
        for (const [team, order] of entries.get(t) || []) assert.equal(b.apply(team, order), 'ok');
      }
      a.step();
      b.step();
      assert.deepEqual(b.state(), a.state());
    }
    assert([0, 1].includes(replay.result));
    assert.equal(replay.result, b.state().result);
    assert.deepEqual(replay.kills, b.state().kills);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
