import { apron, buildFactories } from './muster.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, INTERVAL } from '../engine.js';
import { playback } from '../web/playback.js';
import { combatReady, material, workTicks } from '../web/cast/records.js';
import { formations, mobile } from '../roster.js';
const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');

test('the factory clock distinguishes prepaid shells from the next fresh order', () => {
  const g = engine(bytes, formations[0]);
  const [{ id }] = buildFactories(g, 1);
  const start = g.state().tick;
  const order = (kind) => [1, { op: 'train', id, kind }];
  const tape = playback(g, {
    orders: [
      [0, [[1, apron(1)]]],
      [start, [order('guard'), order('tank')]],
    ],
  });
  tape.reset();
  const line = (t) => {
    tape.seek(start + t);
    return tape.stats().teams[1].jobs.find((j) => j.u.id === id);
  };
  const { guard, tank } = g.catalog.shell;
  assert.deepEqual(line(1).waiting, ['tank']);
  assert.equal(line(1).eta, guard.time - 1);
  assert.equal(line(guard.time - 1).reduced, false);
  const second = line(guard.time);
  assert.equal(second.kind, 'tank');
  assert.equal(second.reduced, true);
  const accrued = Math.floor(Math.min(guard.time, tank.time) / 2);
  assert.equal(second.progress, 1 - (tank.time - accrued) / tank.time);
  assert.equal(second.eta, tank.time - accrued);
  assert.equal(second.u.brood.work, 0);
  assert.equal(second.u.brood.right, true);
  assert.equal(line(guard.time - 1).u.brood.progress, Math.floor((guard.time - 1) / 2) / tank.time);
  assert.equal(line(guard.time + second.eta), undefined);
  assert.equal(tape.stats().teams[1].trained, 2);
  assert.equal(line(guard.time - 1).kind, 'guard');
  assert.equal(tape.stats().teams[1].trained, 0);
});

test('factory ETAs use the actual phase of the node clock', () => {
  for (let i = 0; i < 3; i++)
    for (let left = 1; left <= 160; left++)
      for (let n = 0; n <= 2; n++) {
        let tick = i,
          rem = left;
        while (rem > 0) rem -= ++tick % 3 === 0 ? 1 + n : 1;
        assert.equal(workTicks(left, n, i), tick - i);
      }
});

test('presented scores agree with actual losses, shipments and living units through victory and long seeks', () => {
  const types = new Set();
  for (const setup of formations) {
    const game = engine(bytes, setup),
      tape = playback(game);
    let saved;
    for (let item = tape.reset(); ; item = tape.advance()) {
      const { frame } = item,
        { tick, teams } = tape.stats();
      assert.equal(tick, frame.tick);
      for (const s of teams) {
        const t = s.team;
        assert.equal(s.materials, frame.mats[t]);
        assert.equal(s.precision, frame.fine[t]);
        assert.equal(s.lost, frame.kills[1 - t]);
        assert.equal(s.kills, frame.kills[t]);
        assert.equal(s.lost, s.mobileLost + s.buildingLost);
        assert.equal(s.population, s.units.filter((u) => mobile(u.kind)).length);
        assert.equal(s.army, s.units.filter(combatReady).length);
        for (const j of s.jobs) {
          assert(j.progress >= 0 && j.progress <= 1 && (j.eta === null || j.eta > 0));
          if (j.reduced) types.add('overlap');
          if (j.helpers) types.add('assisted');
        }
      }
      if (tick === 121) saved = structuredClone([tape.stats(), tape.history()]);
      if (frame.result >= 0) break;
    }
    const { samples, events } = tape.history(),
      end = tape.stats();
    for (const e of events) types.add(e.type);
    assert.equal(samples.at(-1)[0].tick, end.tick);
    for (const s of end.teams) {
      const changes = events.filter((e) => e.team === s.team);
      const deliveries = changes.filter((e) => e.type === 'delivery');
      const losses = changes.filter((e) => e.type === 'lost');
      assert.equal(
        s.ore,
        deliveries.reduce((n, e) => n + e.amount, 0),
      );
      assert.equal(s.lost, losses.length);
      assert.equal(
        s.lossCost,
        losses.reduce((n, e) => n + material(game.catalog[e.faction], e.kind), 0),
      );
      assert.equal(s.transfers, changes.filter((e) => e.type === 'boarded').length);
      for (const pair of samples) {
        const p = pair[s.team];
        assert.equal(
          p.recent,
          deliveries
            .filter((e) => e.tick <= p.tick && e.tick > p.tick - 300)
            .reduce((n, e) => n + e.amount, 0),
        );
      }
    }
    const first = events.find((e) => e.type === 'lost');
    for (const delta of [-1, 0, 3, -1]) {
      tape.seek(first.tick + delta);
      // An area attack can eliminate several units in the first volley.
      const lost = events.filter(
        (e) => e.team === first.team && e.type === 'lost' && e.tick <= first.tick + delta,
      );
      assert.equal(tape.stats().teams[first.team].lost, lost.length);
      assert(tape.history().events.every((e) => e.tick <= first.tick + delta));
    }
    tape.seek(121);
    assert.deepEqual([tape.stats(), tape.history()], saved);
    tape.reset();
    assert.deepEqual(tape.history().events, []);
  }
  for (const required of ['boarded', 'disabled', 'built', 'delivery', 'assisted', 'overlap'])
    assert(types.has(required), required);
});

test('restricted dashboards see only the selected decision and masked contacts, even after seeking', () => {
  const tape = playback(engine(bytes, formations[0]));
  tape.reset();
  for (const t of [0, 9, 101, 307, 426, 427, 499, 453, 29]) {
    const { views } = tape.seek(t);
    for (const team of [0, 1]) {
      const stats = tape.stats(team),
        view = views[team],
        hidden = stats.teams[1 - team];
      assert.equal(stats.tick, Math.floor(t / INTERVAL) * INTERVAL);
      assert.equal(stats.teams[team].kills, null);
      assert.deepEqual(stats.teams[team].units, view.own);
      assert.deepEqual(hidden, {
        team: 1 - team,
        faction: formations[0].factions[1 - team],
        hidden: true,
        tick: view.tick,
        units: view.enemies.map((e) => ({ ...e, team: 1 - team })),
      });
      const { events, samples } = tape.history(team);
      assert.equal(events.length, 0);
      assert(samples.every((p) => p[1 - team] === null && p[team].tick <= view.tick));
      assert(!('events' in view || 'lines' in view || 'lossCost' in view));
    }
  }
});

test('independent optical footprints reconstruct exactly the current visible tiles for both teams', async () => {
  const { sightTiles } = await import('../web/cast/sight.js');
  let compared = 0;
  for (const setup of [null, ...formations]) {
    const g = engine(bytes, setup);
    const tape = playback(g);
    tape.reset();
    for (const t of [0, 20, 170, 280, 313, 460, 717]) {
      const { views } = tape.seek(t);
      for (const v of views) {
        const union = new Uint8Array(v.fog.length);
        for (const u of v.own) {
          const cells = sightTiles(g, u);
          for (let i = 0; i < union.length; i++) union[i] |= cells[i];
        }
        assert.deepEqual(
          union,
          Uint8Array.from(v.fog, (n) => (n === 2 ? 255 : 0)),
          JSON.stringify({ setup, t, team: v.team }),
        );
        compared++;
      }
    }
  }
  assert.equal(compared, 98);
});

test('pointer panning and zoom use an inverse of the rendered camera basis', async () => {
  const { offset, translate } = await import('../web/cast/navigation.js');
  for (const yaw of [-Math.PI, -1.3, 0, 0.63, 2.78])
    for (const pitch of [0.48, 0.85, 1.37, 1.49]) {
      const pose = { x: 12, y: 3.75, yaw, pitch };
      const d = offset(pose, 357, -178, 0.01);
      assert(Math.abs((d.x * Math.cos(yaw) - d.y * Math.sin(yaw)) / 0.01 - 357) < 1e-8);
      assert(
        Math.abs((Math.sin(pitch) * (d.x * Math.sin(yaw) + d.y * Math.cos(yaw))) / 0.01 + 178) < 1e-8,
      );
      const pin = { x: pose.x + d.x, y: pose.y + d.y };
      translate(pose, 357, -178, 0.01 - 0.006);
      const after = offset(pose, 357, -178, 0.006);
      assert(Math.abs(pose.x + after.x - pin.x) < 1e-8);
      assert(Math.abs(pose.y + after.y - pin.y) < 1e-8);
    }
});
