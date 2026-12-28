import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, W, H } from '../engine.js';
import { perspective } from '../web/intel.js';

const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const mineral = (view, x, y) => view.deposits.find((v) => v.x === x && v.y === y);

test('the public map has mirrored finite rocks and no mine building or construction cost', () => {
  const game = engine(bytes);
  const view = game.observe(0, game.state());
  assert.deepEqual(view.mining, { cut: 30, unload: 6, payload: 20 });
  assert(!('mine' in view.costs));
  assert(!('null' in view.costs));
  assert.equal(view.deposits.length, 48);
  assert.equal(view.map.terrain.filter((t) => t === 3).length, view.deposits.length);
  assert.equal(view.deposits.filter((d) => d.capacity === 480).length, 16);
  assert(!view.map.terrain.includes(4));
  for (const { x, y, capacity } of view.deposits) {
    assert([240, 480].includes(capacity));
    assert.equal(mineral(view, W - 1 - x, H - 1 - y).capacity, capacity);
    assert.equal(view.map.terrain[x + y * W], 3);
  }
  assert.equal(game.apply(0, { op: 'build', kind: 'mine', x: 7, y: 14 }), 'invalid');
  assert.equal(game.state().mats[0], view.materials);
});

test('agents can reserve ore by tile and repeated orders preserve cutting progress', () => {
  const game = engine(bytes);
  const order = { op: 'mine', id: 3, x: 7, y: 14 };
  assert.equal(game.apply(0, { op: 'mine', id: 3, x: 5 }), 'invalid');
  assert.equal(game.apply(0, { ...order, x: 6, y: 17 }), 'not-ore');
  assert.equal(game.apply(0, order), 'ok');
  assert.equal(game.apply(0, { ...order, id: 4 }), 'ore-busy');
  for (let i = 0; i < 30; i++) {
    if (i % 10 === 0) assert.equal(game.apply(0, order), 'ok');
    game.step();
  }
  const truck = game.state().units.find((u) => u.id === 3);
  assert.deepEqual([truck.gx, truck.gy], [7, 14]);
  assert(truck.work > 10 && truck.work < 30);
  assert.equal(truck.fill, truck.work / 30);
  assert.equal(game.apply(0, { op: 'stop', id: 3 }), 'ok');
  assert.equal(game.apply(0, { ...order, id: 4 }), 'ok');
  assert.equal(game.apply(0, { op: 'mine', id: 3 }), 'ok');
  game.step();
  const next = game.state().units.find((u) => u.id === 3);
  assert.notDeepEqual([next.gx, next.gy], [7, 14]);
  assert.equal(next.work, 0);
});

test('team views never receive other harvests through map data or interpolated ore', () => {
  const game = engine(bytes);
  for (let i = 0; i < 50; i++) game.step();
  const frame = game.state();
  const orange = game.observe(0, frame),
    blue = game.observe(1, frame);
  for (const view of [frame, orange, perspective(frame, orange)])
    assert.equal(mineral(view, 7, 14).remaining, 220);
  for (const view of [blue, perspective(frame, blue)]) assert.equal(mineral(view, 7, 14).remaining, null);
  for (const view of [orange, blue]) {
    for (const { x, y, remaining } of view.deposits) {
      assert.equal(remaining, view.fog[x + W * y] === 2 ? mineral(frame, x, y).remaining : null);
    }
  }
  const truck = orange.own.find((u) => u.id === 3);
  assert.equal(truck.cargo, 20);
  assert.equal(truck.fill, 1);
  assert.equal(truck.kit, false);
  assert.equal(orange.materials, 225);
});

test('ore moves from deposits to cargo to HQ exactly once including automatic reassignment', () => {
  const game = engine(bytes);
  let frame = game.state();
  const initial = frame.mats.reduce((a, b) => a + b) + frame.deposits.reduce((n, d) => n + d.capacity, 0);
  const first = frame.units.find((u) => u.id === 3);
  for (let i = 1; i <= 1250; i++) {
    game.step();
    frame = game.state();
    const reserve = frame.deposits.reduce((n, d) => n + d.remaining, 0);
    const cargo = frame.units.reduce((n, u) => n + u.cargo, 0);
    assert.equal(frame.mats[0] + frame.mats[1] + cargo + reserve, initial + 2 * Math.floor(i / 5));
    assert(frame.units.filter((u) => u.kind === 'truck').every((u) => u.fill >= 0 && u.fill <= 1));
  }
  assert.equal(mineral(frame, first.gx, first.gy).remaining, 0);
  const reassigned = frame.units.find((u) => u.id === first.id);
  assert.notDeepEqual([reassigned.gx, reassigned.gy], [first.gx, first.gy]);
  assert(mineral(frame, reassigned.gx, reassigned.gy).remaining < 240);
});

test('each side can reach all forty-eight deposits, turn around and deliver with a parked teammate', () => {
  const game = engine(bytes);
  for (const team of [0, 1]) {
    for (const { x, y, capacity } of game.state().deposits) {
      game.reset();
      const [hauler, ...parked] = game.observe(team, game.state()).own.filter((u) => u.kind === 'truck');
      const { id } = hauler;
      for (const truck of parked) assert.equal(game.apply(team, { op: 'stop', id: truck.id }), 'ok');
      // The back corner of the enemy mineral line is protected by the HQ.
      // Approach its flank before cutting, just as a scouting agent can.
      const flank = (team ? x === 3 && y === 14 : x === W - 4 && y === H - 15)
        ? team
          ? { x: 13, y: 11 }
          : { x: W - 14, y: H - 12 }
        : null;
      const drill = { op: 'mine', id, x, y };
      assert.equal(game.apply(team, flank ? { op: 'move', id, ...flank } : drill), 'ok');
      let full = false,
        paid = false,
        last = hauler;
      for (let tick = 1; tick <= 850; tick++) {
        game.step();
        const frame = game.state();
        const u = frame.units.find((v) => v.id === id);
        assert(u, 'lost hauler approaching ' + [team, x, y]);
        if (flank && u.order === 'move' && Math.hypot(u.x - flank.x, u.y - flank.y) < 0.6)
          assert.equal(game.apply(team, drill), 'ok');
        const dx = u.x - last.x,
          dy = u.y - last.y;
        assert(dx * Math.cos(u.face) + dy * Math.sin(u.face) >= -1e-5);
        assert(Math.abs(dx * Math.sin(u.face) - dy * Math.cos(u.face)) < 1e-5);
        assert(Math.abs(u.face - last.face) <= 0.321);
        if (u.cargo > 0) {
          assert.deepEqual([u.gx, u.gy], [x, y]);
          full = true;
        } else if (full) {
          assert.equal(frame.mats[team], 215 + Math.floor(tick / 5) + (capacity > 240 ? 30 : 20));
          paid = true;
          break;
        }
        last = u;
      }
      assert(paid, 'failed return from ' + [team, x, y].join(','));
    }
  }
});
