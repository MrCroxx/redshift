import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { engine, INTERVAL } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import { advanceMotion, arc, sampleMotion } from '../web/kinematics.js';
import { playback } from '../web/playback.js';
import { model } from '../web/models.js';
import { emitter, releasePoint } from '../web/pulse.js';
import { poseActor, muzzle } from '../web/pose.js';
import { impact, contact, debris, barragePath } from '../web/damage.js';
import { wreck } from '../web/wreck.js';

const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const ground = () => 0;
const near = (a, b, tol = 1e-6) => assert(Math.abs(a - b) <= tol, a + ' differs from ' + b);
function vehicle() {
  const root = new T.Group();
  const body = model('tank', 0, new T.MeshStandardMaterial());
  const pivot = body.getObjectByName('Turret');
  root.add(body);
  body.scale.setScalar(0.718);
  return { root, body, pivot, lights: [], pulse: emitter(pivot) };
}

test('presentation buffer never advances team intel, end state or orders at the visible tick', () => {
  const game = engine(bytes),
    tape = playback(engine(bytes));
  const controllers = [createPolicy('foundry'), createPolicy('vanguard')];
  const orders = [];
  let item = tape.reset(),
    count = 0;
  while (true) {
    const frame = game.state();
    assert.equal(item.frame.tick, frame.tick);
    assert.deepEqual(item.frame.units, frame.units);
    assert.deepEqual(item.frame.kills, frame.kills);
    assert.deepEqual(
      item.frame.shots.map(({ x, y, bx, by, k, team }) => ({ x, y, bx, by, k, team })),
      frame.shots,
    );
    for (const team of [0, 1]) {
      assert.equal(tape.cues(team).size, 0);
      assert.equal(tape.paths(team), undefined);
      assert(item.views[team].tick <= frame.tick);
      if (frame.tick % INTERVAL === 0 || frame.result >= 0)
        assert.deepEqual(item.views[team], game.observe(team, frame));
    }
    for (const s of tape.cues(-1).values()) {
      assert(s.tick >= frame.tick && s.tick < frame.tick + 8);
      assert(s.source && s.target);
      count++;
    }
    if (frame.result >= 0) {
      assert.equal(item.frame.result, frame.result);
      assert.strictEqual(tape.advance(), item);
      break;
    }
    if (frame.tick % INTERVAL === 0) {
      const { accepted } = game.resolve(
        frame,
        controllers.map((decide, t) => decide(game.observe(t, frame))),
      );
      if (accepted.length) orders.push([frame.tick, accepted]);
    }
    game.step();
    item = tape.advance();
  }
  assert(count > 0);
  const replay = playback(engine(bytes), { orders });
  const initial = replay.reset();
  let f = initial;
  while (f.frame.result < 0) f = replay.advance();
  assert.deepEqual(f, item);
  assert.deepEqual(replay.reset(), initial);
});

test('the match keeps turret velocity continuous and lines up every shot on the actual release tick', () => {
  const tape = playback(engine(bytes));
  const previous = new Map();
  const tank = vehicle();
  let shots = 0;
  for (let { frame } = tape.reset(); ; { frame } = tape.advance()) {
    const { tick, units } = frame;
    const cues = tape.cues(-1),
      paths = tape.paths(-1);
    for (const u of units.filter((u) => u.kind === 'tank')) {
      const last = previous.get(u.id);
      const cue = cues.get(u.id);
      const m = advanceMotion(last, u, tick, cue, null, -1, paths.get(u.id));
      if (last) {
        for (const joint of ['aim', 'hull']) {
          near(m[joint].start, last[joint].end);
          near(m[joint].initial, last[joint].speed);
        }
      }
      // Sampling more frames cannot feed back into the angular solution.
      const mid = sampleMotion(m, 0.5);
      for (let j = 0; j < 6; j++) {
        const a = sampleMotion(m, j / 6),
          b = sampleMotion(m, (j + 1) / 6);
        assert(Math.abs(arc(a.aim - b.aim)) < 0.1, 'turret jump at tick ' + tick);
        assert(Math.abs(arc(a.hull - b.hull)) < 0.07, 'hull jump at tick ' + tick);
      }
      assert.deepEqual(sampleMotion(m, 0.5), mid);
      if (cue?.tick === tick) {
        shots++;
        near(sampleMotion(m, 0).x, cue.x);
        near(sampleMotion(m, 0).z, cue.y);
        near(arc(m.aim.start - Math.atan2(cue.bx - cue.x, cue.by - cue.y)), 0);
        near(m.aim.initial, 0);
        tank.motion = m;
        const slope = (x, z) => 0.036 * x - 0.021 * z;
        poseActor(tank, 0, slope);
        const start = muzzle(tank);
        const end = contact(cue, slope);
        const forward = tank.pivot.getWorldDirection(new T.Vector3());
        if (cue.k === 8) {
          const path = barragePath(cue, start, end);
          near(path.getTangent(0).dot(forward), 1);
          assert(path.getPoint(0.5).y > (start.y + end.y) / 2 + 2);
          near(path.getPoint(1).distanceTo(end), 0);
        } else near(end.sub(start).normalize().dot(forward), 1);
      }
      previous.set(u.id, m);
    }
    if (frame.result >= 0) break;
  }
  assert(shots > 0);
  tank.pulse.dispose();
  tank.wear?.dispose();
});

const base = { id: 1, kind: 'tank', team: 0, hp: 210, max: 210, x: 7, y: 2, face: 0, aim: 0 };
test('short turns cross the angle wrap and hidden enemies never traverse unobserved space', () => {
  const unit = { ...base, aim: -Math.PI / 2 - 0.05 };
  const first = advanceMotion(null, unit, 0);
  const next = advanceMotion(first, { ...unit, aim: -Math.PI / 2 + 0.05 }, 1);
  assert(next.aim.end < first.aim.end && next.aim.end > first.aim.end - 0.1);
  const revealed = advanceMotion(first, { ...unit, x: 10 }, 10, undefined, null, 1);
  near(sampleMotion(revealed, 0.1).x, 10);
  near(revealed.travel, 0);
});

test('successive hits preserve momentum, disable and repair move rigid parts without squashing the hull', () => {
  const a = vehicle(),
    b = vehicle();
  const initialMaterial = a.body.material;
  const low = { ...base, hp: 9 },
    down = { ...base, hp: 42, down: true };
  const side = { x: 1, y: 2, bx: 7, by: 2, kind: 'tank', tick: 1, k: 6, target: base.id };
  let m = advanceMotion(null, base, 0);
  m = advanceMotion(m, low, 1, null, impact(base, low, [side], 1));
  const end = sampleMotion(m, 1);
  assert(end.shock > 0);
  const blow = impact(low, down, [{ ...side, x: 7, y: 9, tick: 2 }], 2);
  assert(blow, 'disable still triggers an impact when the disabled hp pool increases');
  m = advanceMotion(m, down, 2, null, blow);
  near(sampleMotion(m, 0).heave, end.heave);
  near(sampleMotion(m, 0).down, 0);
  for (let tick = 3; tick <= 9; tick++) m = advanceMotion(m, down, tick);
  a.motion = m;
  poseActor(a, 0.5, ground);
  assert(a.body.position.y < 0 && a.pivot.rotation.x > 0.1);
  near(a.body.scale.x, a.body.scale.y);
  assert.notEqual(a.body.material, initialMaterial);
  assert.equal(b.body.rotation.z, 0);
  const repaired = { ...base, hp: 126 };
  for (let tick = 10; tick <= 19; tick++) {
    m = advanceMotion(m, repaired, tick);
    if (tick === 10) near(sampleMotion(m, 0).down, 1);
    if (tick === 14) assert(sampleMotion(m, 0).down > 0 && sampleMotion(m, 0).down < 1);
  }
  a.motion = m;
  poseActor(a, 0, ground);
  near(a.body.position.y, 0);
  near(a.pivot.rotation.x, 0);
  near(a.body.scale.x, a.body.scale.y);
  a.pulse.dispose();
  b.pulse.dispose();
  a.wear.dispose();
});

test('wrecks separate at their existing transforms, emit once per event and expire on replay time', () => {
  const a = vehicle(),
    other = a.body.clone();
  a.motion = advanceMotion(null, base, 0);
  poseActor(a, 0, ground);
  const p = muzzle(a),
    bursts = [];
  const w = wreck(a, 5, ground, (p) => bursts.push(p));
  w.update(5);
  near(releasePoint(a.pivot).distanceTo(p), 0);
  assert.equal(bursts.length, 1);
  w.update(5.2);
  const pos = a.pivot.getWorldPosition(new T.Vector3());
  w.update(5.2);
  assert(a.pivot.getWorldPosition(new T.Vector3()).equals(pos));
  assert.equal(bursts.length, 1);
  w.update(5.5);
  assert.equal(bursts.length, 2);
  assert.equal(other.getObjectByName('jawL').parent, other.getObjectByName('Turret'));
  assert.equal(w.update(10), false);
  a.wear.dispose();
});

test('debris is pooled, paused poses are stable, and flight is independent of render rate', () => {
  function sample(rate) {
    const scene = new T.Scene(),
      fx = debris(scene, ground);
    fx.burst(new T.Vector3(2, 0.9, 3), 0.7, 40, 1, 12);
    fx.draw(0);
    for (let i = 1; i <= rate / 2; i++) fx.draw(i / rate);
    const mesh = scene.children[1];
    const matrices = mesh.instanceMatrix.array.slice(0, mesh.count * 16);
    assert(mesh.count === 12);
    fx.draw(0.5);
    assert.deepEqual(matrices, mesh.instanceMatrix.array.slice(0, mesh.count * 16));
    fx.draw(4);
    assert(scene.children.every((m) => !m.count));
    fx.burst(new T.Vector3(), 0, 900, 1, 500);
    fx.draw(0);
    assert(scene.children.every((m) => m.count <= m.instanceMatrix.count));
    fx.clear();
    assert(scene.children.every((m) => !m.count));
    return matrices;
  }
  const low = sample(20),
    high = sample(120);
  low.forEach((v, i) => near(v, high[i]));
});

test('trucks pivot first, drive forward on both legs and stop the cutters before unloading', () => {
  const tape = playback(engine(bytes));
  for (const pov of [-1, 0]) {
    let m,
      travel = 0,
      turning = 0,
      full = 0,
      empty = 0;
    for (let { frame } = tape.reset(); frame.tick < 100; { frame } = tape.advance()) {
      const u = frame.units.find((u) => u.id === 3);
      const prev = m;
      m = advanceMotion(m, u, frame.tick, null, null, pov, tape.paths(pov)?.get(u.id));
      if (!prev) continue;
      const start = sampleMotion(m, 0);
      const last = sampleMotion(prev, 1);
      for (const key of ['cutter', 'work', 'fill', 'hull', 'stride']) near(start[key], last[key]);
      if (m.travel > 0.01) {
        assert.ok(m.along > m.travel * 0.93, 'truck slid at tick ' + frame.tick);
        if (u.cargo) full += m.along;
        else empty += m.along;
        travel += m.travel;
      }
      const end = sampleMotion(m, 1);
      if (u.cargo && m.travel === 0) turning += Math.abs(arc(end.hull - start.hull));
      if (u.work && u.cargo) {
        near(start.cutter, end.cutter);
        near(end.work, 0);
        assert(end.fill < start.fill || u.work === 1);
      }
      if (u.work > 7 && !u.cargo) assert(end.work > 0.99 && end.cutter > start.cutter);
    }
    assert(travel > 7 && full > 3 && empty > 3 && turning > 1.4);
  }
});
