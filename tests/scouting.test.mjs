import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scoutBook } from '../intelligence.js';
import { signals } from '../sensors.js';
import { propagation } from '../acoustics.js';
import {
  branches,
  factions,
  kinds,
  technology,
  flying,
  fighter,
  supportsAir,
  caldera,
  radius,
  upgraded,
} from '../roster.js';
import { engine } from '../engine.js';
import { createPolicy } from '../agents/policy.js';
import { sector } from '../evidence.js';
const bytes = Buffer.from(
  readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/id="core">([^<]+)/)[1],
  'base64',
);
const w = 52,
  h = 34;
const zeros = () => new Uint8Array(w * h);
const land = (value = 0) => ({ ...propagation(zeros().fill(value), w), clear: () => true });
const earth = land(2);
const unit = (kind, x, y, id = 1, team = 0) => ({ kind, x, y, id, team, still: 20 });
const conceal = (
  units,
  { tick = 30, previous = units, fog = zeros(), tech = [], history = [], board = earth } = {},
) => signals(0, { tick, units, tech: [tech] }, { units: previous }, fog, w, history, board);
const by = (channel) => (c) => c.channel === channel;
test('all 92 entries and their independent air queues agree with Rust, including project-specific gates', () => {
  const game = engine(bytes, caldera),
    v = game.observe(0, game.state());
  const labels = new Set();
  for (const f of factions) {
    for (const { name, role } of Object.values(v.roster[f])) {
      assert(name && role && name.length <= 6 && !labels.has(name), name);
      labels.add(name);
    }
    for (const { notesByFaction } of Object.values(v.projects)) {
      const { name, effect } = notesByFaction[f];
      assert(name && effect && name.length <= 7, name);
    }
  }
  assert.equal(labels.size, 92);
  for (const tech of ['weapons', 'armour', 'mobility', 'avionics', 'survey', 'sorting', 'dispersion']) {
    assert.equal(new Set(Object.values(v.projects[tech].notesByFaction).map((n) => n.name)).size, 1);
  }
  assert.equal(kinds.length, 77);
  assert.equal(technology.length, 16);
  assert.equal(new Set(kinds).size, kinds.length);
  for (const f of factions) {
    const branch = branches[f],
      r = v.roster[f];
    assert.equal(Object.values(r).filter((x) => x.layer === 'building').length, 13);
    assert.equal(Object.values(r).filter((x) => x.layer === 'air').length, f === 'shell' ? 4 : 5);
    assert.equal(Object.values(r).filter((x) => x.layer === 'ground').length, f === 'shell' ? 15 : 12);
    for (const [k, u] of Object.entries(r)) {
      if (u.layer !== 'building') {
        assert(Math.abs(u.radius - radius[k]) < 0.001, k);
        assert.equal(fighter(k), !!u.damage, k);
      }
      assert.equal(flying(k), u.layer === 'air');
      assert.equal(supportsAir(k), u.air, k);
      assert(r[u.production.by].commands.includes(u.production.op));
      if (u.production.requires) assert(r[u.production.requires]);
      if (u.production.requiresTech) {
        const { name, effect } = v.projects[u.production.requiresTech].notesByFaction[f];
        assert(!name.startsWith('解锁'), name);
        assert(effect.includes(u.name), effect);
      }
      for (const p of u.projects || []) assert.equal(v.projects[p].byFaction[f], k);
      const all = upgraded(u, k, f, technology);
      if (u.antiAir) assert(Math.abs(all.antiAir.range - u.antiAir.range - 0.85) < 1e-6);
      if (flying(k)) assert(Math.abs(all.speed - u.speed * 1.1) < 0.001);
    }
    for (const [p, project] of Object.entries(v.projects)) {
      const host = r[project.byFaction[f]];
      assert(host.projects.includes(p));
      assert(host.commands.includes('research'));
    }
    for (const k of [branch.eye, branch.interceptor, branch.bomber])
      assert.equal(r[k].production.by, branch.airfield);
    assert.equal(r[branch.airfield].exit.direction, 'vertical');
    assert.equal(r[branch.bomber].requiresTech, 'payload');
    assert.equal(r[branch.siege].requiresTech, 'ballistics');
    assert.equal(r[branch.airfield].requires, 'factory');
  }
});
test('frequency intercept reveals a coarse active line, never the model, count, owner or progress', () => {
  const ear = unit('picket', 5, 10),
    a = { ...unit('roost', 20, 10, 2, 2), left: 33, queue: ['medusa'] };
  const c = conceal([ear, a]);
  assert.deepEqual(c, [
    { channel: 'spectrum', quality: 'signature', band: 'flight', x: 21.5, y: 9.5, radius: 3, at: 30 },
  ]);
  assert.deepEqual(
    conceal([ear, { ...a, team: 1, left: 1, id: 99, queue: ['wasp', 'manta'] }, { ...a, x: 21 }]),
    c,
  );
  for (const patch of [{ left: 0 }, { blocked: true }, { build: 4 }, { x: 25 }])
    assert.deepEqual(conceal([ear, { ...a, ...patch }]), []);
  const blocked = { ...earth, clear: () => false };
  assert.deepEqual(conceal([{ ...ear, kind: 'listener' }, a], { board: blocked }), []);
  assert.deepEqual(conceal([ear, a], { board: blocked }), c);
  assert(conceal([ear, { ...a, x: 25 }], { tech: ['survey'] }).length);
  const same = unit('veil', 21, 10, 42, 2),
    third = { ...same, team: 1 };
  assert.equal(conceal([ear, a, same]).find(by('spectrum')).quality, 'presence');
  assert.equal(conceal([ear, a, third]).find(by('spectrum')).band, 'flight');
});
test('shells hear real excavation through rock, lose it across soil, and see the wakes of moving aircraft only', () => {
  const well = unit('hollow', 5, 9),
    cut = { ...unit('truck', 24, 9, 2, 1), work: 11, order: 'mine', cargo: 0 };
  const work = (xs) => xs.filter(by('work'));
  assert.equal(work(conceal([well, cut]))[0].band, 'mining');
  assert.deepEqual(work(conceal([well, cut], { board: land(0) })), []);
  assert.deepEqual(work(conceal([well, cut, unit('mantle', 23, 9, 6, 1)])), []);
  const site = { ...cut, kind: 'lab', build: 74, order: 'idle' };
  assert.deepEqual(work(conceal([well, site])), []);
  assert.equal(work(conceal([well, site], { previous: [{ ...site, build: 84 }] }))[0].band, 'foundation');
  const ray = unit('manta', 7, 8),
    plane = unit('condor', 21, 8, 3, 1);
  assert.deepEqual(conceal([ray, plane]), []);
  assert.equal(conceal([ray, plane], { previous: [{ ...plane, x: 19 }] })[0].channel, 'wake');
  assert.deepEqual(work(conceal([well, plane], { previous: [{ ...plane, x: 19 }] })), []);
});
test('array survey needs an active pulse and two independent viewpoints and cannot become a weapon lock', () => {
  const s = { ...unit('iris', 10, 12), pulse: 1 },
    p = unit('needle', 14, 18, 2),
    b = unit('hangar', 24, 12, 3, 1);
  const read = (us, board) => conceal(us, { board }).filter(by('echo'));
  assert.deepEqual(read([s, b]), []);
  assert.deepEqual(read([{ ...s, pulse: 0 }, p, b]), []);
  assert.deepEqual(read([s, { ...p, y: 12 }, b]), []);
  assert.deepEqual(read([s, { ...p, resin: 3 }, b]), []);
  assert.deepEqual(read([s, p, b], { ...earth, clear: () => false }), []);
  const [e] = read([s, p, b]);
  assert.equal(e.band, 'flight');
  assert.equal(e.radius, 3);
  assert.equal(sector(e), sector(b));
  assert(!('id' in e || 'target' in e));
});
test('electronic filtering removes a false ground column and restores only layer under interference', () => {
  const u = unit('guard', 14, 9),
    d = { ...unit('drone', 20, 9, 2, 1), mimic: 10 };
  assert(conceal([u, d], { tick: 20 }).some(by('ground')));
  assert.deepEqual(conceal([u, d], { tick: 20, tech: ['filter'] }), []);
  const a = [{ ...unit('picket', 9, 9), pulse: 1 }, d, unit('jammer', 20, 8, 3, 1)];
  assert.equal(conceal(a).find(by('scan')).quality, 'presence');
  const back = conceal(a, { tech: ['filter'] }).find(by('scan'));
  assert.equal(back.quality, 'layer');
  assert.equal(back.band, 'air');
  assert.equal(back.radius, 3);
});
const map = {
  width: w,
  height: h,
  bases: [
    [4, 16],
    [47, 16],
    [24, 29],
  ],
};
const init = () => scoutBook({ team: 0, hz: 10, map });
const packet = (tick, enemies = [], contacts = [], fog = zeros()) => ({ tick, enemies, contacts, fog });
test('a scan cannot identify a commander or an opening, even when it repeats', () => {
  let log = init();
  const c = { channel: 'scan', quality: 'class', band: 'air', x: 23.5, y: 15.5 };
  for (let t = 0; t <= 180; t += 10) {
    const [r] = log(packet(t, [], [{ ...c, at: t }]));
    assert.equal(r.level, 'clue');
    assert.equal(r.side, null);
  }
  const eye = unit('picket', 24, 16, 7, 2);
  const estimates = log(packet(190, [eye]));
  assert(estimates.every((x) => x.side === null));
  assert.deepEqual(log(packet(290)), []);
});
test('evidence ages, stays independent between sides, and is disproved by a return visit', () => {
  let log = init();
  const airfield = unit('hangar', 40, 16, 7, 1);
  const expansion = unit('hq', 23, 15, 8, 2);
  const first = log(packet(30, [airfield, expansion]));
  assert(first.some((n) => n.side === 1 && n.type === 'flight' && n.level === 'likely'));
  assert(first.some((n) => n.side === 2 && n.type === 'expansion' && n.level === 'observed'));
  // A mutation by an observer cannot modify retained memory.
  first[0].type = 'fog';
  assert.deepEqual(
    log(packet(40)).map((r) => r.type),
    ['expansion', 'flight'],
  );
  assert.equal(log(packet(50, [unit('condor', 35, 12, 9, 1)]))[0].level, 'observed');
  const fog = zeros();
  fog[40 + 16 * w] = 2;
  const r = log(packet(400, [], [], fog));
  assert(r.every((n) => n.type !== 'flight'));
  assert.equal(r[0].level, 'likely');
  assert.deepEqual(log(packet(760)), []);
  assert.throws(() => log(packet(100)), RangeError);
});
test('only a coherent ground column qualifies as early pressure', () => {
  const log = init(),
    a = unit('guard', 28, 14, 1, 1),
    b = { ...a, x: 28, y: 17, id: 2 },
    c = { ...a, x: 29, y: 18, id: 3 };
  assert.deepEqual(log(packet(500, [a, b, { ...c, team: 2 }])), []);
  assert.deepEqual(log(packet(510, [a, b, { ...c, x: 44 }])), []);
  assert.deepEqual(log(packet(520, [a, b, c])), []);
  const [p] = log(
    packet(
      530,
      [a, b, c].map((v) => ({ ...v, x: v.x - 2 })),
    ),
  );
  assert.equal(p.type, 'pressure');
  assert.equal(p.count, 3);
});
test('the complete strategic log can be independently reproduced from each restricted JSONL stream', () => {
  const game = engine(bytes, caldera, { compactFog: true });
  const policies = ['foundry', 'parallax', 'vanguard'].map((t) => createPolicy(t)),
    readers = policies.map((_, t) => scoutBook(game.observe(t, game.state())));
  let f = game.state(),
    total = 0,
    feed = policies.map(() => []);
  for (let j = 0; j < 132 && f.result < 0; j++) {
    const commands = policies.map((p, t) => {
      const v = game.observe(t, f, feed[t]);
      const before = v.outlook;
      delete v.outlook;
      assert.deepEqual(readers[t](v), before);
      total += before.length;
      return p({ ...v, outlook: before });
    });
    feed = game.resolve(f, commands).replies;
    for (let n = 0; n < 10 && f.result < 0; n++) {
      game.step();
      f = game.state();
    }
  }
  assert(total > 0);
  game.reset();
  assert.deepEqual(game.observe(0, game.state()).outlook, []);
});
