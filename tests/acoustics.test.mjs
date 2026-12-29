import { W, H } from '../engine.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { propagation, reception } from '../acoustics.js';
import { signals } from '../sensors.js';
import { inspectTile, sampleNames } from '../web/expedition/probe.js';
import { reportLine } from '../web/intel.js';
import { coverage } from '../web/expedition/layers.js';

const width = 32,
  height = 18;
const land = () => new Uint8Array(width * height);
function terrain(values = land()) {
  return { ...propagation(values, width), clear: () => true };
}
const unit = (kind, x, y = 8, id = 1, team = 0) => ({ team, id, kind, x, y, still: 30 });
const tank = unit('tank', 15, 8, 66, 1);
const ear = unit('listener', 6),
  mic = unit('microphone', 3, 10, 2);
const geophone = unit('augur', 9, 8, 3),
  well = unit('well', 3, 8, 4);
function hear(
  units,
  {
    map = terrain(),
    previous = units.map((u) => (u.team ? { ...u, x: u.x - 1 } : u)),
    impulses = [],
    tick = 20,
    fog = land(),
    history = [],
  } = {},
) {
  return signals(0, { units, tick }, { units: previous }, fog, width, history, map, impulses);
}

test('air travels around basalt and cannot slip between two touching rock corners', () => {
  const a = unit('x', 3),
    b = unit('x', 11);
  const walls = land();
  assert.equal(terrain().loss('air', a, b), 800);
  for (let y = 4; y <= 12; y++) walls[7 + width * y] = 1;
  const detour = terrain(walls);
  assert(detour.loss('air', a, b) > 1300);
  assert.equal(detour.loss('air', a, b), detour.loss('air', b, a));
  const path = detour.trace('air', a, b);
  assert.equal(path[0].loss, detour.loss('air', a, b));
  assert.equal(path.at(-1).loss, 0);
  assert(path.some((p) => p.y < 4 || p.y > 12));
  for (let i = 1; i < path.length; i++) {
    assert.equal(walls[path[i].x + width * path[i].y], 0);
    assert(path[i].loss < path[i - 1].loss);
    assert(Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) < 1.5);
  }
  for (let y = 0; y < height; y++) walls[7 + width * y] = 1;
  const sealed = terrain(walls);
  assert.equal(sealed.loss('air', a, b), 65535);
  assert(sealed.loss('seismic', a, b) < terrain().loss('seismic', a, b));
  const tight = propagation([0, 1, 1, 0], 2);
  assert.equal(tight.loss('air', { x: 0, y: 0 }, { x: 1, y: 1 }), 65535);
  assert(tight.loss('seismic', { x: 0, y: 0 }, { x: 1, y: 1 }) < 300);
});

test('crests and ore have measurable costs while a rocky seam carries vibration farther', () => {
  const flat = terrain(),
    rock = land(),
    ridge = land(),
    ore = land();
  for (let y = 0; y < height; y++)
    for (let x = 7; x <= 13; x++) {
      rock[x + width * y] = 1;
      ridge[x + width * y] = 2;
      ore[x + width * y] = 3;
    }
  for (const material of [ridge, ore]) {
    const world = terrain(material);
    assert(world.loss('air', ear, tank) > flat.loss('air', ear, tank));
    assert(world.loss('seismic', ear, tank) < flat.loss('seismic', ear, tank));
  }
  const through = terrain(rock);
  assert.deepEqual(
    hear([ear, mic, well, tank], { map: through }).map((c) => c.channel),
    ['tremor'],
  );
  assert(!hear([ear, mic, well, tank], { map: through }).some((c) => c.band));
  const motion = { ...ear, x: 1, still: 0 };
  assert(!hear([motion, tank]).length);
  assert.equal(hear([{ ...motion, still: 10 }, tank]).length, 1);
  assert.equal(reception({ ...ear, build: 1 }), 0);
});

test('passive channels fuse independent receivers but never distinguish a decoy by identity', () => {
  const decoy = { ...tank, id: 200, kind: 'drone', mimic: 12 };
  const one = hear([ear, tank]);
  assert.equal(one[0].quality, 'presence');
  assert.equal(hear([ear, { ...mic, x: 6, y: 7 }, tank])[0].quality, 'presence');
  const two = hear([ear, mic, tank]);
  assert.deepEqual(two, [
    { channel: 'sound', quality: 'size', band: 'heavy', x: 13.5, y: 9.5, radius: 3, at: 20 },
  ]);
  assert.deepEqual(hear([ear, mic, decoy]), two);
  assert.deepEqual(hear([ear, mic, decoy, tank]), two);
  assert.deepEqual(hear([geophone, well, decoy]), []);
  assert.equal(hear([geophone, well, tank])[0].band, 'heavy');
  assert.deepEqual(hear([ear, mic, { ...tank, silent: true }]), []);
  assert.equal(hear([ear, mic, { ...geophone, x: 11 }, { ...tank, silent: true }])[0].channel, 'tremor');
  assert.equal(hear([ear, geophone, { ...tank, kind: 'guard', silent: true }]).length, 0);
  assert.deepEqual(hear([ear, mic, tank], { previous: [ear, mic, tank] }), []);
});

test('mining vibration and transient artillery impulses survive sampling, hidden deaths do not erase history', () => {
  const miner = { ...tank, kind: 'truck', work: 5, cargo: 0, order: 'mine' };
  const own = [ear, well];
  const cut = hear([...own, miner], { previous: [miner] });
  assert.deepEqual(
    cut.map((c) => c.channel),
    ['sound', 'tremor', 'work'],
  );
  const shot = { x: tank.x, y: tank.y, k: 8, team: 1 };
  const bang = hear(own, { impulses: [shot, shot] });
  assert.deepEqual(
    bang,
    cut.filter((c) => c.channel !== 'work'),
  );
  assert.equal(cut.find((c) => c.channel === 'work').band, 'mining');
  // The microphones may have been destroyed or completed after this shot.
  assert.deepEqual(hear([], { impulses: [{ ...shot, listeners: own }] }), bang);
  assert.deepEqual(hear(own, { impulses: [{ ...shot, listeners: [] }] }), []);
  const moving = { ...ear, x: 0, still: 0 };
  assert.deepEqual(hear(own, { impulses: [{ ...shot, listeners: [moving] }] }), []);
  assert.deepEqual(hear(own, { impulses: [{ ...shot, team: 0 }] }), []);
  const fog = land();
  fog[15 + 8 * width] = 2;
  assert.deepEqual(hear([...own, miner], { fog, impulses: [shot] }), []);
  assert.deepEqual(
    hear(own, { tick: 30, history: bang }),
    hear([...own, tank], { tick: 30, previous: [tank], history: bang }),
  );
  assert.deepEqual(hear(own, { tick: 60, history: bang }), []);
});

test('an operational jammer degrades EM but not physical sensing and advertises only a coarse emission', () => {
  const pulse = { ...unit('prism', 2, 7), pulse: 1 };
  const jammer = unit('jammer', 19, 8, 71, 1);
  const read = (extra) => hear([pulse, ear, mic, tank, ...extra]);
  const scan = (r) => r.find((c) => c.channel === 'scan');
  assert.equal(scan(read([])).quality, 'class');
  assert.deepEqual(read([{ ...jammer, build: 5 }]), read([]));
  assert.equal(scan(read([{ ...jammer, x: 23.1 }])).quality, 'class');
  const masked = read([jammer]);
  assert.deepEqual(scan(masked), {
    channel: 'scan',
    quality: 'presence',
    band: null,
    x: 13.5,
    y: 9.5,
    radius: 3,
    at: 20,
  });
  assert.equal(masked.find((c) => c.channel === 'sound').band, 'heavy');
  assert.equal(masked.find((c) => c.channel === 'emission').quality, 'presence');
  assert(!masked.some((c) => c.id || c.source || c.team || c.target || c.hp));
  const post = { ...unit('beacon', 3) };
  assert.equal(hear([post, tank]).length, 1);
  assert.deepEqual(hear([post, tank], { map: { ...terrain(), clear: () => false } }), []);
  const corner = hear([
    { ...mic, x: 29, y: 15 },
    { ...tank, x: 31, y: 17 },
  ])[0];
  assert(corner.y <= height - 1 && corner.x <= width - 1);
});

test('six terrain probes match actual reports for every cell and specialist channel', () => {
  const board = new Uint8Array(W * H);
  for (let y = 2; y < 24; y++) board[11 + y * W] = 1;
  for (let y = 0; y < 14; y++) board[18 + y * W] = 2;
  const terrain = { ...propagation(board, W), clear: (a, b) => a.x < 11 && b.x < 11 };
  const game = { terrain, land: board };
  const fog = new Uint8Array(board.length);
  for (const [u, mode] of [
    [ear, 'air'],
    [well, 'seismic'],
    [unit('beacon', 4), 'radar'],
  ]) {
    for (const sample of Object.keys(sampleNames)) {
      const field = coverage(game, [u], sample).get(mode)?.field;
      for (let i = 0; i < board.length; i++) {
        const p = { x: i % W, y: Math.floor(i / W) };
        const source = { ...tank, ...p };
        if (sample === 'foot') source.kind = 'guard';
        if (sample === 'quiet') source.silent = true;
        if (sample === 'cutting')
          Object.assign(source, { kind: 'truck', order: 'mine', work: 10, cargo: 0 });
        if (sample === 'mimic') Object.assign(source, { kind: 'drone', mimic: 5 });
        const before = { ...source };
        if (!['cutting', 'siege', 'mimic'].includes(sample)) before.x -= 0.35;
        const impulses = sample === 'siege' ? [{ ...p, k: 8, team: 1 }] : [];
        const reports = signals(
          0,
          { tick: 20, units: [u, source] },
          { units: [u, before] },
          fog,
          W,
          [],
          terrain,
          impulses,
        );
        const detected = reports.length > 0;
        const probe = inspectTile(game, [u], p, false, sample);
        const msg = mode + ' ' + sample + ' ' + i;
        assert.equal(detected, !!field?.[i], msg);
        assert.equal(probe.rays[0].valid, detected, msg);
      }
    }
  }
  const pair = inspectTile(game, [mic, ear], { x: 8, y: 8 });
  assert.match(pair.labels[0], /双站可辨轻重/);
  assert.notDeepEqual(pair.rays[0].points.at(-1), pair.rays[0].second.at(-1));
  assert(!inspectTile(game, [well], { x: 6, y: 8 }, false, 'mimic').rays[0].valid);
});

test('same-tick reports keep evidence associated with the correct channel', () => {
  const messages = [
    { at: 50, channel: 'emission' },
    { at: 50, channel: 'sound', band: 'heavy' },
    { at: 50, channel: 'sound', band: 'heavy' },
    { at: 50, channel: 'scan', band: 'air' },
    { at: 40, channel: 'ground', band: 'light' },
  ];
  assert.equal(reportLine(messages, true), '辐射 · 辐射源　空气声 · 重型信号　主动扫描 · 飞行器');
});

test('an exposed pilot listens from rest and appears in an active sweep without giving passive returns', () => {
  const scout = unit('pilot', 10);
  assert.equal(reception({ ...scout, still: 9 }), 0);
  assert.equal(reception({ ...scout, still: 10 }), 1300);
  assert.equal(hear([scout, tank])[0].channel, 'tremor');
  assert.deepEqual(hear([{ ...scout, still: 8 }, tank]), []);
  assert.deepEqual(hear([{ ...unit('guard', 10), vacant: true }, tank]), []);
  const pilot = { ...tank, kind: 'pilot' };
  assert.deepEqual(hear([unit('beacon', 8), ear, well, pilot]), []);
  assert.deepEqual(
    hear([{ ...unit('drone', 10), pulse: 1 }, ear, well, pilot]).map((c) => [c.channel, c.band]),
    [['scan', 'foot']],
  );
});
