import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { engine } from '../engine.js';
import { formations } from '../roster.js';
import { playback } from '../web/playback.js';
import { quality, shadowClock } from '../web/quality.js';
import { nearestHit } from '../web/picking.js';
import { buildBody } from '../web/expedition/rig.js';

const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');

test('prefetch and arbitrary seeks never advance the visible frame, decision, or score', () => {
  const base = engine(bytes, formations[0]);
  let steps = 0;
  const game = {
    ...base,
    step() {
      steps++;
      base.step();
    },
  };
  const hq = base.state().units.find((u) => !u.team && u.kind === 'hq').id;
  const log = { orders: [[0, [[0, { op: 'train', kind: 'truck', id: hq }]]]] };
  const tape = playback(game, log);
  const take = () =>
    structuredClone([tape.stats(), tape.stats(0), tape.history(), tape.paths(-1), tape.cues(-1)]);
  tape.reset();
  const opening = take();
  const initial = tape.seek(39),
    observed = take();
  for (let i = 0; i < 320; i++) tape.prefetch();
  assert.deepEqual(take(), observed);
  const far = steps;
  assert.equal(tape.seek(280).frame.tick, 280);
  assert.equal(tape.stats().teams[0].trained, 1);
  tape.seek(0);
  assert.deepEqual(take(), opening);
  const rewound = tape.seek(39);
  assert.deepEqual(rewound.frame, initial.frame);
  assert.deepEqual(rewound.views, initial.views);
  assert.deepEqual(take(), observed);
  assert.equal(steps, far);
  const live = playback(game);
  live.reset();
  const ready = steps;
  assert.equal(live.prefetch(), false);
  assert.equal(steps, ready);
});

test('adaptive resolution waits for sustained pressure, recovers slowly and obeys manual modes', () => {
  const q = quality();
  const px = () => q.ratio(1500, 900, 2);
  const initial = px();
  for (let i = 0; i < 20; i++) q.sample(1);
  assert.equal(px(), initial);
  for (let i = 0; i < 110; i++) q.sample(1 / 35);
  assert(px() < initial);
  for (let i = 0; i < 1200; i++) q.sample(1 / 90);
  assert.equal(px(), initial);
  q.choose('smooth');
  assert(px() <= 1 && q.economical);
  q.choose('high');
  for (let i = 0; i < 256; i++) q.sample(1 / 25);
  assert(px() > initial);
  q.choose('__proto__');
  assert.equal(q.mode, 'high');
  assert(quality(true).ratio(1920, 1080, 2) < 1);
});

test('shadow refresh follows the slower clock and invalidates on cuts, zooms and rewinds', () => {
  for (const [hz, speed, expected] of [
    [30, 4, 30],
    [30, 1, 30],
    [12, 4, 12],
    [30, 0.5, 15],
  ]) {
    const due = shadowClock();
    let passes = 0;
    for (let i = 0; i < 120; i++) if (due((i * speed) / 120, i / 120, hz)) passes++;
    assert.equal(passes, expected);
  }
  const due = shadowClock();
  assert(due(20, 15, 30));
  assert(!due(20, 16, 30));
  assert(due(20, 16, 30, true));
  assert(due(0, 16, 30));
  assert(due(0, 0, 30));
});

test('accelerated picking hits the same articulated surface as an exhaustive raycast', () => {
  for (const kind of ['tank', 'factory', 'drone']) {
    const body = buildBody({ kind, faction: 'shell', team: 0 }, true);
    body.position.set(0, 0, 1);
    body.scale.setScalar(0.89);
    body.rotation.set(0.03, 0.63, 0.02);
    body.updateMatrixWorld(true);
    const ray = new T.Raycaster();
    let hits = 0;
    for (let i = 0; i < 24; i++) {
      const origin = new T.Vector3(3 * Math.sin(i), 0.1 + i * 0.16, 1 + 3 * Math.cos(i));
      ray.set(origin, new T.Vector3(((i % 5) - 2) * 0.23, 0.28, 1).sub(origin).normalize());
      const slow = ray.intersectObject(body, true)[0],
        fast = nearestHit(body, ray);
      assert.equal(!!fast, !!slow);
      if (!slow) continue;
      hits++;
      assert(fast.point.distanceTo(slow.point) < 1e-5);
      assert.equal(fast.object.uuid, slow.object.uuid);
    }
    assert(hits > 0);
  }
});
