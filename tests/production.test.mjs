import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { engine } from '../engine.js';
import { formations, radius } from '../roster.js';
import { apron, buildFactories } from './muster.mjs';
import { playback } from '../web/playback.js';
import { loadingPose, exitRun } from '../web/line-path.js';
import { advanceMotion, sampleMotion } from '../web/kinematics.js';
import { productionReplay } from '../skirmish.js';
const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');

test('the paid model rolls out of its actual door, without an early unit, private order, or premature kill target', () => {
  for (const [setup, team] of [
    [formations[0], 0],
    [formations[0], 1],
    [formations[1], 0],
  ]) {
    const g = engine(bytes, setup),
      [f] = buildFactories(g, team);
    const t = g.state().tick,
      order = { op: 'train', kind: 'guard', id: f.id };
    const tape = playback(g, {
      orders: [
        [0, [[team, apron(team)]]],
        [
          t,
          [
            [team, order],
            [team, order],
          ],
        ],
      ],
    });
    const tick = t + g.catalog[f.faction].guard.time;
    const before = tape.seek(tick - 1).frame,
      producer = before.units.find((u) => u.id === f.id);
    assert(!before.units.some((u) => u.kind === 'guard'));
    const e = tape.departures(-1).get(f.id);
    assert.equal(e.tick, tick);
    assert(e.from < tick - 1);
    for (const t of [0, 1]) assert.equal(tape.departures(t), undefined);
    assert.equal(tape.stats().teams[team].trained, 0);
    const last = loadingPose(producer, producer, tick - 1, 1, e);
    const born = tape.seek(tick).frame;
    const guard = born.units.find((u) => u.id === e.id);
    assert.equal(guard.kind, 'guard');
    assert.equal(tape.stats().teams[team].trained, 1);
    assert(Math.abs(f.x + last.x - guard.x) < 1e-6);
    assert(Math.abs(f.y + last.z - guard.y) < 1e-6);
    const actual = born.units.find((u) => u.id === f.id);
    assert.equal(loadingPose(actual, producer, tick, 0), undefined);
    assert.equal(loadingPose({ ...producer, queue: undefined }, producer, tick - 1, 0.9, e), undefined);
    tape.seek(tick + 50);
    tape.seek(tick - 1);
    assert.deepEqual(tape.departures(-1).get(f.id), e);
  }
});

test('a crossing unit delays the ramp animation and a held order stays behind the threshold', () => {
  const f = { id: 7, x: 10, y: 10, kind: 'factory', face: 0, queue: ['guard'], left: 1, progress: 1 };
  const e = { id: 10, kind: 'guard', producer: 7, x: 11.54 + radius.guard, y: 10 };
  const blocker = { kind: 'truck', x: 12, y: 10 };
  const lookup = (t) => ({ frame: { units: t === 27 ? [f, blocker] : [f] } });
  const departure = exitRun(e, 30, lookup);
  assert.equal(departure.from, 28);
  assert.equal(loadingPose(f, f, 27, 0.8, departure).run, 0);
  const held = { ...f, blocked: true };
  assert.equal(exitRun(e, 30, () => ({ frame: { units: [held] } })).from, 30);
  const p = loadingPose(held, held, 33, 1);
  assert(p.x + radius.guard < 1.5);
});

test('a stopped or cancelled motor does not rewind a full revolution in one render interval', () => {
  const u = {
    id: 1,
    kind: 'factory',
    faction: 'array',
    x: 10,
    y: 10,
    face: 0,
    aim: 0,
    queue: ['tank'],
    progress: 0.54,
  };
  let change = advanceMotion(null, u, 52);
  const stopped = { ...u, queue: [], progress: undefined };
  for (let tick = 53; tick < 72; tick++) {
    const last = change;
    change = advanceMotion(change, stopped, tick);
    const start = sampleMotion(change, 0).line;
    const end = sampleMotion(change, 1).line;
    assert.equal(sampleMotion(last, 1).line.fraction, start.fraction);
    assert(Math.abs(end.fraction - start.fraction) < 0.06);
    assert(Math.abs(end.advance - start.advance) < 0.16);
  }
  assert.equal(sampleMotion(change, 1).line.power, 0);
});

test('a double hatch bookmark needs both paid releases from one nursery', () => {
  const hatch = {
    kind: 'factory',
    team: 0,
    faction: 'shell',
    id: 42,
    x: 10,
    y: 10,
    face: 0,
    queue: ['guard', 'tank'],
    brood: { right: false, work: 21 },
  };
  const first = { type: 'trained', producer: 42, kind: 'guard', id: 48 };
  const second = { ...first, id: 50, kind: 'tank' };
  const scene = productionReplay();
  const next = { ...hatch, queue: ['tank'], brood: { right: true, work: 0 } };
  scene.advance({ units: [hatch] }, { tick: 26, units: [next] }, [first]);
  assert.equal(scene.clips.brood, undefined);
  scene.advance({ units: [next] }, { tick: 27, units: [next] }, [{ ...second, producer: 44 }]);
  assert.equal(scene.clips.brood, undefined);
  scene.advance({ units: [next] }, { tick: 95, units: [next] }, [second]);
  assert.deepEqual([scene.clips.brood.unit, scene.clips.brood.other], [48, 50]);
  const cancelled = productionReplay();
  cancelled.advance({ units: [hatch] }, { tick: 26, units: [next] }, [first]);
  cancelled.advance({ units: [{ ...next, left: 24 }] }, { tick: 27, units: [{ ...next, left: 89 }] }, []);
  cancelled.advance({ units: [next] }, { tick: 116, units: [next] }, [second]);
  assert.equal(cancelled.clips.brood, undefined);
});

test('two powered sockets can share a factory but cannot pool unrelated partial connections', () => {
  const scene = productionReplay();
  const f = {
    id: 2,
    kind: 'factory',
    faction: 'array',
    team: 0,
    x: 14,
    y: 16,
    face: 0,
    queue: ['tank'],
    left: 110,
  };
  const v = { id: 3, kind: 'truck', team: 0, link: f.id, x: 14, y: 18.11, sources: [f.id, 0] };
  let prev = { units: [f] };
  for (let tick = 3; tick <= 15; tick += 3) {
    const frame = { tick, units: [{ ...f, left: 110 - 2 * tick }, { ...v, id: 30 + tick }, v] };
    scene.advance(prev, frame, []);
    prev = frame;
    if (tick < 15) assert.equal(scene.clips.linkup, undefined);
  }
  assert.equal(scene.clips.linkup.worker, v.id);
  assert.equal(scene.clips.linkup.tick, 3);
});

test('a sentry opens at rest, a moving needle holds its lens steady, and resin closes both', () => {
  for (const kind of ['guard', 'needle']) {
    const u = { id: 44, team: 0, kind, faction: 'array', x: 25, y: 22, aim: 0, face: 0, still: 0 };
    let m = advanceMotion(null, u, 0);
    assert.equal(sampleMotion(m, 0).aperture, kind === 'guard' ? 0 : 1);
    for (let t = 1; t <= 10; t++) m = advanceMotion(m, { ...u, still: t }, t);
    assert.equal(sampleMotion(m, 0).aperture, 1);
    m = advanceMotion(m, { ...u, still: 11, resin: 25 }, 11);
    assert.equal(sampleMotion(m, 0).aperture, 1);
    m = advanceMotion(m, { ...u, still: 12, resin: 24 }, 12);
    const mid = sampleMotion(m, 0.5).aperture;
    assert(mid > 0 && mid < 1);
    m = advanceMotion(m, { ...u, still: 14, resin: 22 }, 14);
    assert.equal(sampleMotion(m, 0).aperture, 0);
    const enemy = advanceMotion(null, { ...u, coated: true }, 15, undefined, undefined, 1);
    assert.equal(sampleMotion(enemy, 0).aperture, 0);
  }
});
