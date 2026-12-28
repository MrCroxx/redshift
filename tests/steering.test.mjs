import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { radius, large } from '../roster.js';
import { engine, W, H } from '../engine.js';
import { playback } from '../web/playback.js';
import { advanceMotion, sampleMotion, sampleFormation } from '../web/kinematics.js';
import { aimTurret } from '../web/motion.js';
import * as T from 'three';

const wasm = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b);

test('a new foundation clears the builder along the open face beside a rock', () => {
  const land = new Uint8Array(W * H);
  land[12 + 9 * W] = 1;
  const truck = { id: 1, kind: 'truck', x: 10.94, y: 9.22, aim: 0, face: 0 };
  const prior = advanceMotion(null, truck, 0);
  const actors = [
    { motion: advanceMotion(prior, { ...truck, x: 10.95, y: 8.98 }, 1) },
    { motion: advanceMotion(null, { id: 2, kind: 'snare', x: 10, y: 10, aim: 0, face: 0 }, 1) },
  ];
  for (let i = 0; i <= 6; i++) {
    const pose = sampleFormation(actors, i / 6, 0, land).get(1);
    assert.ok(pose.z <= 9.5 - radius.truck + 1e-6);
    assert.ok(pose.x <= 11.5 - radius.truck + 1e-6);
  }
});

test('intermediate formations remain separated and team cameras cannot preview a collapse', () => {
  const game = engine(wasm);
  const tape = playback(game),
    states = new Map();

  const collapses = new Set();
  const observed = new Set();
  let structures = [];
  for (let { frame } = tape.reset(); ; { frame } = tape.advance()) {
    if (structures.some((id) => !frame.units.some((u) => u.id === id))) observed.add(frame.tick);
    structures = frame.units.filter((u) => u.kind === 'factory' || u.kind === 'hq').map((u) => u.id);
    assert.equal(tape.collapse(0), undefined);
    assert.equal(tape.collapse(1), undefined);
    const loss = tape.collapse(-1);
    if (loss) {
      assert.ok(loss.tick >= frame.tick && loss.tick - frame.tick <= 7);
      collapses.add(loss.tick);
    }
    const paths = tape.paths(-1),
      cues = tape.cues(-1);
    const mobile = frame.units.filter((u) => radius[u.kind]);
    const actors = frame.units.map((u) => {
      const motion = advanceMotion(
        states.get(u.id),
        u,
        frame.tick,
        cues.get(u.id),
        null,
        -1,
        paths.get(u.id),
      );
      states.set(u.id, motion);
      return { motion };
    });
    for (let k = 1; k <= 6; k++) {
      const poses = sampleFormation(actors, k / 6, 0, game.land);
      for (const [i, u] of mobile.entries()) {
        const a = poses.get(u.id);
        if (u.kind !== 'drone')
          for (const v of frame.units) {
            if (radius[v.kind]) continue;
            const gap = Math.max(Math.abs(a.x - v.x), Math.abs(a.z - v.y));
            assert.ok(
              gap >= (large(v) ? 1.5 : 0.5) + radius[u.kind] - 0.0001,
              'building clip ' + u.id + ' at tick ' + frame.tick,
            );
          }
        for (let j = 0; j < i; j++) {
          const v = mobile[j];
          if ((u.kind === 'drone') !== (v.kind === 'drone')) continue;
          const b = poses.get(v.id);
          assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= radius[u.kind] + radius[v.kind] - 0.0001);
        }
      }
    }
    if (frame.result >= 0) {
      // The last factory can fall before the rescue clock expires.
      // Compare collapse cues against actual structure losses below.
      assert(collapses.size > 0);
      if (!collapses.has(frame.tick)) {
        const loss = Math.max(...collapses);
        assert.equal(frame.tick - loss, 20 * 10);
        assert(tape.seek(loss).frame.rescue.some((ticks) => ticks === 20 * 10));
      }
      break;
    }
  }
  // A direct HQ kill can leave both factories intact. Every actual collapse
  // must have a cue, and no cue may predict a loss that never happened.
  assert.deepEqual(collapses, observed);
});

test('steering previews reduce sideways travel without drifting off the simulated track', () => {
  const tape = playback(engine(wasm)),
    actors = new Map();
  let lateral = 0,
    total = 0,
    starts = 0,
    badStarts = 0;
  for (let { frame } = tape.reset(); ; { frame } = tape.advance()) {
    const paths = tape.paths(-1),
      cues = tape.cues(-1);
    for (const u of frame.units.filter((u) => u.kind === 'tank')) {
      const prev = actors.get(u.id);
      const m = advanceMotion(prev, u, frame.tick, cues.get(u.id), null, -1, paths.get(u.id));
      const end = sampleMotion(m, 1);
      assert.ok(Math.hypot(end.x - u.x, end.z - u.y) <= 0.096001);
      for (const axis of ['x', 'z']) {
        const channel = m[axis];
        if (prev) {
          near(channel.start, prev[axis].end);
          near(channel.initial, prev[axis].speed);
        }
        for (const f of [0.1, 0.33, 0.6, 0.91]) {
          const value = sampleMotion(m, f)[axis];
          assert.ok((value - channel.start) * (value - channel.end) < 1e-12);
        }
      }
      for (const s of frame.shots.filter((s) => s.target === u.id)) {
        near(m.x.start, s.bx);
        near(m.z.start, s.by);
      }
      // Score the pose against raw, unfiltered displacement, including
      // avoidance corrections. Reversing along the tracks is valid.
      const dx = u.x - m.prior.x,
        dz = u.y - m.prior.y;
      const d = Math.hypot(dx, dz);
      if (d > 0.085) {
        const p = sampleMotion(m, 0.5);
        const across = Math.abs(dx * Math.cos(p.hull) - dz * Math.sin(p.hull));
        lateral += across;
        total += d;
        if (prev.raw < 0.015) {
          starts++;
          if (across > d * 0.5) badStarts++;
        }
      }
      actors.set(u.id, { ...m, raw: d });
    }
    if (frame.result >= 0) break;
  }
  assert.ok(total > 100 && lateral / total < 0.09);
  assert.ok(starts > 10 && badStarts / starts < 0.2);
});

test('a turret isolates its firing axis from track roll, braking and slope changes', () => {
  const body = new T.Group(),
    head = new T.Group();
  body.add(head);
  for (let i = 0; i < 48; i++) {
    const aim = i * 0.23;
    body.rotation.set(Math.sin(i * 0.3) * 0.28, 0.64 * i, Math.cos(i * 0.2) * 0.19, 'YXZ');
    aimTurret(head, body, { aim, weight: 0, kick: 0, down: 0 }, null);
    const f = head.getWorldDirection(new T.Vector3());
    near(f.x, Math.sin(aim));
    near(f.z, Math.cos(aim));
    near(f.y, 0);
  }
});

test('seeking retains exactly the same intel, orders and preview horizon as playing forward', () => {
  const tape = playback(engine(wasm));
  const pick = (t) => {
    const { frame, views } = tape.seek(t);
    assert.equal(frame.tick, t);
    assert.equal(tape.cues(0).size, 0);
    assert.equal(tape.paths(1), undefined);
    return { frame, views, cues: tape.cues(-1), paths: tape.paths(-1), repairs: tape.repairs(-1) };
  };
  const targets = [0, 80, 90, 110, 239, 253, 258, 306, 322, 343, 430, 464, 603, 720, 723];
  const saved = new Map(targets.map((t) => [t, structuredClone(pick(t))]));
  for (const t of [
    720, 603, 723, 306, 343, 322, 253, 306, 239, 258, 464, 430, 464, 80, 110, 90, 0, 723,
  ]) {
    assert.deepEqual(pick(t), saved.get(t));
  }
});
