import { advance, muster } from './muster.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { engine, INTERVAL, W, H } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import { playback } from '../web/playback.js';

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
    assert.deepEqual(
      view.own.map((u) => u.kind),
      ['hq', 'truck', 'truck', 'truck'],
    );
    assert.equal(g.apply(team, { op: 'train', id: view.own[0].id, kind: 'guard' }), 'invalid');
  }
  const army = muster(g, ['drone', 'guard'], ['guard']);
  for (const team of [0, 1]) {
    const guard = army.find((u) => u.team === team && u.kind === 'guard');
    const enemy = army.find((u) => u.team !== team);
    assert.equal(g.apply(team, { id: guard.id, op: 'focus', target: enemy.id }), 'invalid');
  }
  const drone = army.find((u) => u.kind === 'drone');
  assert.equal(
    g.apply(0, { id: drone.id, op: 'move', x: g.homes[1][0] - 6, y: g.homes[1][1] - 3 }),
    'ok',
  );
  advance(g, 160);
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
// Check the published replay coordinates independently of the Rust solver.
function checkFootprints({ units, tick }, land) {
  const radius = { guard: 0.33, truck: 0.51, tank: 0.55, drone: 0.55 };
  const mobile = units.filter((u) => radius[u.kind]);
  for (const [i, u] of mobile.entries()) {
    const r = radius[u.kind],
      air = u.kind === 'drone';
    for (let j = 0; j < i; j++) {
      const v = mobile[j];
      if (air === (v.kind === 'drone')) {
        assert(
          Math.hypot(u.x - v.x, u.y - v.y) >= r + radius[v.kind] - 0.0001,
          'overlapping units ' + u.id + ' and ' + v.id + ' at ' + tick,
        );
      }
    }
    if (air) continue;
    for (let y = Math.round(u.y - r); y <= Math.round(u.y + r); y++)
      for (let x = Math.round(u.x - r); x <= Math.round(u.x + r); x++) {
        assert(x >= 0 && x < W && y >= 0 && y < H);
        const tile = land[y * W + x];
        assert(tile !== 1 && tile !== 3, 'blocked tile under ' + u.id + ' at ' + tick);
      }
    for (const v of units) {
      if (radius[v.kind]) continue;
      assert(
        Math.max(Math.abs(u.x - v.x), Math.abs(u.y - v.y)) >=
          r + (v.kind === 'turret' ? 0.5 : 1.5) - 0.0001,
        'building ' + v.id + ' under ' + u.id + ' at ' + tick,
      );
    }
  }
}
function runArena(dir, name, ...args) {
  const result = execFileSync(process.execPath, [resolve('arena.mjs'), ...args], {
    cwd: dir,
    env: { ...process.env, FACTIONS: 'classic', REPLAY: name },
    encoding: 'utf8',
  });
  return JSON.parse(result).output;
}

test('external two-process match replays identically at every simulation tick', () => {
  const dir = mkdtempSync(join(tmpdir(), 'redshift-'));
  try {
    const output = runArena(dir, '');
    assert.match(output, /^match-\d{8}-\d{6}-\d{3}\.html$/);
    const replay = JSON.parse(readFileSync(join(dir, output), 'utf8').match(/id="record">([^<]+)/)[1]);
    const shared = runArena(dir, '', '--share');
    assert.match(shared, /^Redshift-\d{8}-\d{6}-\d{3}\.html$/);
    const share = readFileSync(join(dir, shared), 'utf8');
    assert(share.includes('<main data-cue="combat">'));
    assert.deepEqual(JSON.parse(share.match(/id="record">([^<]+)/)[1]), replay);
    assert.deepEqual(Buffer.from(share.match(/id="core">([^<]+)/)[1], 'base64'), bytes);
    assert(!/<(?:script|img|link)\b[^>]*\s(?:src|href)=["'](?!data:)/i.test(share));
    const a = engine(bytes),
      b = engine(bytes);
    const controllers = [createPolicy('foundry'), createPolicy('vanguard')];
    const entries = new Map(replay.orders);
    assert(replay.combat.tick > 0 && replay.combat.tick < replay.tick);
    assert(replay.damage.tick < replay.damage.end && replay.damage.end < replay.tick);
    // An accepted salvage order must not create a bookmark unless the
    // truck actually completed the repair before the wreck was destroyed.
    let recovered;
    const disabled = new Set();
    assert(replay.mining.tick < replay.mining.end && replay.mining.end < replay.combat.tick);
    const cue = replay.tactics;
    assert(cue.tick < cue.end && cue.end < replay.tick);
    const at = (frame, mark) => frame.units.find((u) => u.id === mark.id && u.team === cue.team);
    const checkMove = (frame, mark, intent) => {
      const u = at(frame, mark);
      assert.deepEqual([u.x, u.y], [mark.x, mark.y]);
      const [, cmd] = entries.get(frame.tick).find(([t, c]) => t === cue.team && c.id === mark.id);
      assert.deepEqual([cmd.op, cmd.intent, cmd.x, cmd.y], ['move', intent, mark.gx, mark.gy]);
      if (intent === 'yield') assert.equal(cmd.assist, cue.retreat.id);
    };
    const miner = (frame) => frame.units.find((u) => u.id === replay.mining.id);
    checkFootprints(a.state(), a.land);
    for (let t = 0; t < replay.tick; t++) {
      if (t % INTERVAL === 0) {
        const f = a.state();
        const { accepted, replies } = a.resolve(
          f,
          controllers.map((decide, i) => decide(a.observe(i, f))),
        );
        assert(replies.flat().every((status) => status === 'ok'));
        assert.deepEqual(accepted, entries.get(t) || []);
        for (const [team, order] of entries.get(t) || []) assert.equal(b.apply(team, order), 'ok');
      }
      if (t === replay.mining.end - 1) assert.equal(miner(a.state()).cargo, replay.mining.amount);
      a.step();
      b.step();
      const frame = a.state();
      if (frame.tick === (cue.first?.tick ?? cue.tick) - INTERVAL) {
        assert.equal(at(frame, cue.retreat).hp, cue.before);
      }
      if (frame.tick === cue.first?.tick) checkMove(frame, cue.first, 'withdraw');
      if (frame.tick === cue.tick) {
        assert.equal(at(frame, cue.retreat).hp, cue.hp);
        assert(cue.hp < cue.before);
        checkMove(frame, cue.retreat, 'withdraw');
        checkMove(frame, cue.helper, 'yield');
      }
      if (frame.tick === cue.end) {
        for (const mark of [cue.retreat, cue.helper]) {
          const u = at(frame, mark);
          assert(!u.down);
          assert(
            Math.hypot(mark.gx - u.x, mark.gy - u.y) <
              Math.hypot(mark.gx - mark.x, mark.gy - mark.y) - 0.65,
          );
        }
      }
      if (frame.tick === replay.mining.tick) {
        const truck = miner(frame);
        assert.equal(truck.work, 1);
        assert.deepEqual([truck.gx, truck.gy], [replay.mining.x, replay.mining.y]);
      }
      if (frame.tick === replay.mining.end) assert.equal(miner(frame).cargo, 0);
      for (const u of frame.units) {
        if (u.down) disabled.add(u.id);
        else if (disabled.delete(u.id)) recovered ??= { id: u.id, tick: frame.tick };
      }
      if (frame.tick === replay.damage.tick) {
        const u = frame.units.find((u) => u.id === replay.damage.id);
        assert.ok(u.down);
        assert.equal(u.x, replay.damage.x);
        assert.equal(u.y, replay.damage.y);
      }
      if (frame.tick === replay.damage.end)
        assert.ok(!frame.units.some((u) => u.id === replay.damage.id));
      if (frame.tick === replay.combat.tick) {
        assert(frame.shots.filter((s) => s.k === 6 || s.k === 8).length >= 2);
        assert(
          frame.shots.some(
            (s) => (s.x + s.bx) / 2 === replay.combat.x && (s.y + s.by) / 2 === replay.combat.y,
          ),
        );
      }
      checkFootprints(frame, a.land);
      assert.deepEqual(b.state(), frame);
    }
    assert.equal(replay.repair?.id, recovered?.id);
    assert.equal(replay.repair?.end, recovered?.tick);
    assert([...entries.values()].some((list) => list.some(([, cmd]) => cmd.op === 'repair')));
    assert([0, 1].includes(replay.result));
    assert.equal(replay.result, b.state().result);
    assert.deepEqual(replay.kills, b.state().kills);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a real rescue is bookmarked only on recovery and the opposing observer never receives work orders', () => {
  const dir = mkdtempSync(join(tmpdir(), 'redshift-repair-'));
  try {
    const agent = (file, ...args) => JSON.stringify([process.execPath, resolve(file), ...args]);
    const output = runArena(
      dir,
      join(dir, 'rescue.html'),
      '--share',
      agent('agents/baseline.mjs', 'foundry'),
      agent('tests/fixtures/ore-scout.mjs'),
    );
    assert.match(output, /rescue-\d{8}-\d{6}-\d{3}\.html$/);
    const log = JSON.parse(readFileSync(output, 'utf8').match(/id="record">([^<]+)/)[1]);
    const tape = playback(engine(bytes), log);
    // This opening also produces the two-stage factory and HQ collapse.
    const collapses = new Set();
    for (let { frame } = tape.reset(); ; { frame } = tape.advance()) {
      assert.equal(tape.collapse(0), undefined);
      assert.equal(tape.collapse(1), undefined);
      const loss = tape.collapse(-1);
      if (loss) {
        assert(loss.tick >= frame.tick && loss.tick <= frame.tick + 7);
        collapses.add(loss.tick);
      }
      if (frame.result >= 0) break;
    }
    assert(collapses.size >= 2);
    const { id, team, tick, end } = log.repair;
    const target = (t) => tape.seek(t).frame.units.find((u) => u.id === id);
    assert.ok(target(tick - 1).down);
    assert.equal(tape.repairs(-1).size, 0);
    for (let i = tick; i < end; i++) {
      const u = target(i);
      const jobs = tape.repairs(team);
      const task = [...jobs.values()].find((j) => j.id === id);
      assert.deepEqual(task, { id, x: u.x, y: u.y, work: i - tick + 1 });
      assert.equal(tape.repairs(1 - team).size, 0);
      assert.deepEqual(tape.repairs(-1), jobs);
      assert.ok(u.down);
    }
    assert.equal(target(end).down, 0);
    assert.equal(tape.repairs(-1).size, 0);
    assert.ok(target(tick).down);
    assert.equal([...tape.repairs(-1).values()][0].work, 1);
    assert.equal(target(end).down, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
