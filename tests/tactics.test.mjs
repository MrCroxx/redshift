import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPolicy } from '../agents/policy.js';
import { dist, field, radius, segmentDistance } from '../agents/field.js';
import { findCooperation } from '../tactics-replay.mjs';

const open = {
  width: 48,
  height: 30,
  terrain: Array(48 * 30).fill(0),
  bases: [
    [6, 17],
    [41, 12],
  ],
};
const costs = { guard: [45, 0], tank: [90, 5], truck: [50, 0], factory: [120, 10] };
function unit(id, kind, x, y, extra = {}) {
  const max = { guard: 84, tank: 210, hq: 1150, truck: 90, factory: 540 }[kind];
  return {
    id,
    kind,
    x,
    y,
    team: 0,
    hp: max,
    max,
    down: 0,
    order: 'idle',
    face: 0,
    cd: 0,
    queue: [],
    gx: 41,
    gy: 12,
    deploy: 0,
    siege: 0,
    ...extra,
  };
}
const hq = unit(1, 'hq', 6, 17);
const factory = unit(2, 'factory', 10, 13);
const guard = unit(3, 'guard', 20, 10);
const front = unit(4, 'tank', 21.42, 10);
const enemy = { id: 8, kind: 'tank', x: 23, y: 10, hp: 210, max: 210, siege: 0, down: 0 };
function view(tick, units, enemies = [], extra = {}) {
  return {
    team: 0,
    tick,
    own: [hq, factory, ...units],
    enemies,
    contacts: [],
    materials: 0,
    precision: 0,
    deposits: [{ remaining: null }],
    ...(!tick && { map: open, costs }),
    ...extra,
  };
}
function start(units, extra = {}) {
  const decide = createPolicy('foundry');
  decide(view(0, units, [], extra));
  return decide;
}

test('a fresh hit triggers a safe retreat, chip damage and a ready kill do not', () => {
  const run = (hp, target = enemy) => start([guard])(view(10, [{ ...guard, hp }], [target]));
  const [exit] = run(14);
  assert.equal(exit.intent, 'withdraw');
  assert(dist(exit, enemy) > 5.5);
  assert(dist(exit, hq) < dist(guard, hq));
  const shot = [{ id: guard.id, op: 'focus', target: enemy.id }];
  assert.deepEqual(run(76), shot);
  assert.deepEqual(run(14, { ...enemy, hp: 5 }), shot);
  // The same HP can mean a new hit in one match and an old wound in another.
  const hurt = { ...guard, hp: 14 };
  const a = start([guard]),
    b = start([hurt]);
  assert.deepEqual(b(view(10, [hurt], [enemy])), shot);
  assert.equal(a(view(10, [hurt], [enemy]))[0].intent, 'withdraw');
  a(view(0, [hurt]));
  assert.deepEqual(a(view(10, [hurt], [enemy])), shot);
});

test('a retreat cannot be cancelled by the push clock and repeated hits delay re-entry', () => {
  const decide = start([guard]);
  const wounded = { ...guard, hp: 19 };
  const [exit] = decide(view(650, [wounded], [enemy]));
  assert.equal(exit.intent, 'withdraw');
  const moving = { ...wounded, order: 'move', x: guard.x - 1, gx: exit.x, gy: exit.y };
  assert.deepEqual(decide(view(660, [moving], [enemy])), []);
  const safe = { ...wounded, x: exit.x, y: exit.y };
  assert.deepEqual(decide(view(670, [safe])), []);
  assert.equal(decide(view(680, [safe]))[0].op, 'push');
  const hit = { ...safe, hp: 11 };
  const [again] = decide(view(690, [hit], [{ ...enemy, x: safe.x + 3 }]));
  assert.equal(again.intent, 'withdraw');
  const sheltered = { ...hit, x: again.x, y: again.y };
  for (let tick = 700; tick < 740; tick += 10) assert.deepEqual(decide(view(tick, [sheltered])), []);
  assert.equal(decide(view(740, [sheltered]))[0].op, 'push');
});

test('a pursuit that catches up to a retreating unit prompts a safer second leg without another hit', () => {
  const decide = start([guard]);
  const hurt = { ...guard, hp: 14 };
  const [exit] = decide(view(10, [hurt], [enemy]));
  const moving = { ...hurt, order: 'move', x: guard.x - 2, gx: exit.x, gy: exit.y };
  const pursuit = { ...enemy, x: 21 };
  assert(dist(exit, pursuit) < 5.5);
  const [reroute] = decide(view(20, [moving], [pursuit]));
  assert.equal(reroute.intent, 'withdraw');
  assert(dist(reroute, pursuit) > 5.5);
});

test('a stationary screen opens a lane for the rear, but a firing tank keeps its shot', () => {
  const rear = { ...guard, order: 'push' };
  const units = [rear, front];
  const [yielding] = start(units)(view(10, units));
  assert.equal(yielding.id, front.id);
  assert.equal(yielding.intent, 'yield');
  assert.equal(yielding.assist, rear.id);
  assert(segmentDistance(rear, { x: 27, y: 10 }, yielding) > radius(rear) + radius(front));
  const sighting = { ...enemy, x: 26.4 };
  const actions = start(units)(view(10, units, [sighting]));
  assert.equal(actions.find((a) => a.id === rear.id).intent, 'bypass');
  assert.deepEqual(
    actions.find((a) => a.id === front.id),
    { id: front.id, op: 'focus', target: sighting.id },
  );
  const reloading = { ...rear, cd: 5 };
  assert.deepEqual(start(units)(view(10, [reloading, front])), []);
  assert.deepEqual(start(units)(view(10, [{ ...rear, x: 18.9 }, front])), []);
});

test('movement respects terrain, disabled hulls and reserved destinations', () => {
  const terrain = open.terrain.slice();
  terrain[19 + 10 * open.width] = 3;
  terrain[22 + 10 * open.width] = 1;
  const map = { ...open, terrain };
  const wreck = { ...front, down: 1 };
  const board = field(map, view(10, [guard, wreck], [enemy]));
  assert.equal(board.inRange(guard, enemy), false);
  assert.equal(board.lane(guard, { x: 17, y: 10 }), undefined);
  assert.equal(board.lane(guard, { x: 21, y: 10 }, true), undefined);
  const destination = { x: 20, y: 13 };
  const other = { ...front, x: 23, y: 13 };
  const traffic = field(open, view(10, [guard, other]));
  assert.deepEqual(traffic.lane(guard, destination), []);
  traffic.reserved.set(other.id, destination);
  assert.equal(traffic.lane(guard, destination, true), undefined);
  const hit = { ...guard, hp: 15 };
  // The ridge currently shields us. Breaking cover would expose the squad.
  assert.deepEqual(start([guard], { map })(view(10, [hit], [enemy])), []);
  // With direct fire coming from the east and ore to the west, turn along the wall.
  const behind = structuredClone(map);
  behind.terrain[22 + 10 * open.width] = 0;
  const [exit] = start([guard], { map: behind })(view(10, [hit], [{ ...enemy, x: 24.5 }]));
  assert.equal(exit.intent, 'withdraw');
  assert(board.clear(guard, exit, radius(guard)));
  // The smaller footprint can cut diagonally past the corner. Check the
  // actual swept square at the ore face, including between the endpoints.
  for (let i = 0; i <= 20; i++) {
    const x = guard.x + ((exit.x - guard.x) * i) / 20,
      y = guard.y + ((exit.y - guard.y) * i) / 20;
    assert(Math.max(Math.abs(19 - x), Math.abs(10 - y)) >= 0.5 + radius(guard));
  }
  assert(dist(exit, { x: 24.5, y: 10 }) > 5.5);
});

test('fire is assigned only to visible targets and a lethal shot frees the next gun', () => {
  const units = [guard, { ...guard, id: 4, y: 11 }];
  const decide = start(units);
  const echo = { channel: 'scan', band: 'vehicle', x: 23, y: 10, at: 10 };
  assert.deepEqual(decide(view(10, units, [], { contacts: [echo] })), []);
  const low = { ...enemy, hp: 5 };
  const other = { ...enemy, id: 9, y: 11 };
  const shots = decide(view(20, units, [low, other]));
  assert.deepEqual(
    shots.map((a) => a.target),
    [low.id, other.id],
  );
  assert.deepEqual(decide(view(30, units, [], { contacts: [echo] })), []);
});

test('a spotter enables siege, friendly splash risk prevents it and triggers packing', () => {
  const gun = { ...front, x: 20 };
  const scout = { ...guard, x: 23 };
  const target = { ...enemy, x: 27.4 };
  const decide = start([gun, scout]);
  const orders = decide(view(10, [gun, scout], [target]));
  assert.equal(orders[0].intent, 'siege');
  assert.deepEqual(start([gun])(view(10, [gun], [target])), []);
  const contact = { ...scout, x: 26 };
  assert(!start([gun, contact])(view(10, [gun, contact], [target])).some((a) => a.op === 'deploy'));
  const pack = decide(view(50, [{ ...gun, siege: 1 }, contact], [target]));
  assert.equal(pack.find((a) => a.id === gun.id).intent, 'pack');
});

test('the last miner is replaced before spending passive income on more guards when safe', () => {
  const decide = createPolicy('foundry');
  assert.deepEqual(decide(view(0, [], [], { materials: 45 })), []);
  assert.deepEqual(decide(view(10, [], [], { materials: 50 })), [{ id: hq.id, op: 'train', kind: 'truck' }]);
  const raid = { ...enemy, x: 12, y: 15 };
  assert.deepEqual(start([])(view(10, [], [raid], { materials: 45 })), [
    { id: factory.id, op: 'train', kind: 'guard' },
  ]);
  const truck = unit(5, 'truck', 5, 9, { order: 'mine' });
  const nearby = { ...enemy, x: 8, y: 9 };
  const run = start([truck]);
  const [exit] = run(view(10, [truck], [nearby]));
  assert.equal(exit.intent, 'evacuate');
  assert.deepEqual(run(view(40, [{ ...truck, order: 'idle' }])), [{ id: truck.id, op: 'mine' }]);
  assert.deepEqual(start([truck])(view(10, [{ ...truck, cargo: 12 }], [nearby])), []);
});

test('an intact infantry screen saves up for lost armour unless the base is under attack', () => {
  const force = [
    guard,
    unit(5, 'truck', 5, 9, { order: 'mine' }),
    unit(6, 'truck', 4, 9, { order: 'mine' }),
    unit(7, 'truck', 7, 10, { order: 'mine' }),
  ];
  const decide = start(force);
  assert.deepEqual(decide(view(10, force, [], { materials: 45, precision: 5 })), []);
  const buy = (orders) => orders.find((a) => a.op === 'train')?.kind;
  assert.equal(buy(decide(view(20, force, [], { materials: 90, precision: 5 }))), 'tank');
  assert.equal(buy(start(force)(view(10, force, [], { materials: 45, precision: 0 }))), 'guard');
  const raid = { ...enemy, x: 12, y: 15 };
  assert.equal(buy(start(force)(view(10, force, [raid], { materials: 45, precision: 5 }))), 'guard');
});

test('the observer skips a claimed manoeuvre when the blocker never moved', () => {
  const sample = findCooperation();
  sample({ tick: 0, units: [guard, front] }, []);
  const hit = { ...guard, hp: 16 };
  const orders = [
    [0, { id: guard.id, op: 'move', intent: 'withdraw', x: 23, y: 10 }],
    [0, { id: front.id, op: 'move', intent: 'yield', assist: guard.id, x: front.x, y: 12 }],
  ];
  assert.equal(sample({ tick: 10, units: [hit, front] }, orders), undefined);
  assert.equal(sample({ tick: 30, units: [{ ...hit, x: 21 }, front] }, []), undefined);
});
