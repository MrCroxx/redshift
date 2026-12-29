import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { engine, W, H } from '../engine.js';
import { caldera, factions, doctrine, fighter, mobile, flying } from '../roster.js';
import { inspectUnit, perSecond, hit, forceReport } from '../field-guide.js';
import { arrival, compareAt, power, reconnaissance, createAssessment } from '../agents/assessment.js';
import { expedition } from '../agents/expedition.js';
import { field, dist } from '../agents/field.js';
import { tactics } from '../agents/tactics.js';
import { screenGuns, establishPair } from '../agents/network.js';
import { shellColumn } from '../agents/crews.js';
import { fieldCrew } from '../agents/field-crew.js';
import { createPolicy } from '../agents/policy.js';
import { firstProduction } from '../agents/branches.js';
import { recruit } from '../agents/manoeuvre.js';
import { readPlan, recentPlan, decisionCue } from '../decisions.js';
import { buildFactories } from './muster.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bytes = Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64');
const g = engine(bytes, caldera);
const open = g.observe(0, g.state());
const { roster } = open;

test('offline catalogue and first agent packet agree, without requiring a privileged game state', () => {
  const catalogue = JSON.parse(
    execFileSync(process.execPath, ['arena.mjs', '--catalog'], { encoding: 'utf8' }),
  );
  assert.deepEqual(catalogue.roster, roster);
  for (const key of ['rules', 'projects', 'mining', 'sensors', 'limit', 'hz', 'interval'])
    assert.deepEqual(catalogue[key], open[key]);
  for (const key of ['map', 'team', 'own', 'enemies', 'strength', 'deposits', 'fog', 'materials'])
    assert(!(key in catalogue));
  assert.equal(catalogue.rules.version, 4);
  assert.deepEqual(catalogue.rules.construction, {
    contact: 'flat edge',
    clearance: 0.14,
    dockTicks: 3,
    shellAutonomy: 0.35,
  });
  assert.equal(open.mining.precisionPerRichLoad, 1);
  assert.equal(Object.values(roster).flatMap(Object.values).length, 92);
  for (const f of factions) {
    for (const [k, s] of Object.entries(roster[f])) {
      assert(s.name && s.description && s.roles.length);
      assert.equal(s.layer, flying(k) ? 'air' : mobile(k) ? 'ground' : 'building');
      assert.equal(
        s.footprint,
        mobile(k) ? null : ['hq', 'factory', 'hangar', 'roost', 'gantry'].includes(k) ? 3 : 1,
      );
      const make = s.production;
      assert(roster[f][make.by].commands.includes(make.op), f + ' ' + k);
      if (s.damage) assert.equal(s.targets.includes('air'), s.air);
    }
    const { scout, heavy, fort } = doctrine[f];
    assert(roster[f][scout].speed > roster[f][heavy].speed);
    assert(roster[f][scout].roles.includes('scout'));
    assert.deepEqual(roster[f][fort].production, { op: 'build', by: 'truck' });
    assert.deepEqual(roster[f][heavy].production, { op: 'train', by: 'factory', requires: 'lab' });
    const game = engine(bytes, { factions: [f, f] });
    const [factory] = buildFactories(game, 0);
    const train = (kind) => game.apply(0, { op: 'train', kind, id: factory.id });
    assert.notEqual(train(heavy), 'ok');
    assert.equal(train(scout), 'ok');
    assert(!('roster' in game.observe(0, game.state())));
  }
  assert.equal(roster.human.outrider.sensors.scan, 11);
  assert.equal(roster.shell.snare.sensors.tremor, 16);
  assert.equal(roster.array.needle.sensors.bearing, 'always');
  assert.equal(roster.shell.spitter.secondary.mode, 'burst');
  assert.equal(roster.array.arc.secondary.mode, 'chain');
});

const origin = { x: 10, y: 35 },
  mid = { x: 47, y: 35 };
const map = {
  ...open.map,
  terrain: Array(W * H).fill(0),
  bases: [
    [10, 35],
    [84, 35],
  ],
};
const start = { ...open, map, own: [], fog: Array(W * H).fill(0), active: [true, true] };
function unit(kind, id, x, y, team = 0, race = team ? 'shell' : 'human', changes = {}) {
  const { hp, sight } = roster[race][kind];
  return inspectUnit(roster, {
    ...open.own[0],
    kind,
    id,
    team,
    faction: race,
    x,
    y,
    hp,
    max: hp,
    sight,
    ...changes,
  });
}
const home = unit('hq', 1, 10, 35);
const guards = (n, team = 0, x = 26) =>
  Array.from({ length: n }, (_, i) => unit('guard', 10 + 100 * team + i, x, 33 + i, team));

test('a local estimate respects approach time, range, armour, burst shape, siege and impaired weapons', () => {
  const b = field(map, { own: [], enemies: [] }),
    p = { x: 30, y: 35 };
  const rifle = unit('guard', 2, 27, 35),
    hull = unit('tank', 3, 33, 36, 1);
  const wounded = { ...rifle, hp: rifle.max / 4 };
  assert(power(wounded) < power(rifle) && power({ ...rifle, cd: 6 }) < power(rifle));
  assert(power(rifle, [hull]) < power(rifle, [unit('drone', 99, 27, 32, 1)]));
  const boss = unit('breaker', 4, 25, 36);
  assert.equal(hit(boss, home), boss.stats.damage + boss.stats.vsBuilding);
  const direct = unit('flak', 7, 25, 36),
    air = unit('drone', 8, 26, 38, 1);
  assert.equal(hit(direct, air), 22);
  assert.equal(hit(inspectUnit(roster, direct, ['specialty', 'weapons']), air), 23);
  const mortar = inspectUnit(roster, { ...hull, siege: true }, ['weapons']);
  assert.equal(hit(mortar, rifle), 56);
  assert.equal(arrival(mortar, hull, b), Infinity);
  assert.equal(arrival(unit('bastion', 5, 29, 35), p, b), Infinity);
  assert.equal(arrival(unit('bastion', 5, 25, 35), p, b), 0);
  const spread = [hull, { ...hull, id: 42, x: 39 }],
    clustered = [hull, { ...hull, id: 42, x: 34 }];
  const cyst = unit('spitter', 6, 28, 34, 1);
  assert(power(cyst, clustered) > power(cyst, spread));
  const baseline = compareAt(p, [rifle], [hull], b);
  const unavailable = [
    { ...rifle, x: 83 },
    { ...rifle, silent: true },
    { ...hull, deploy: 9 },
    { ...hull, down: 35 },
    { ...hull, vacant: true },
    { ...hull, service: 33 },
    { ...home, build: 4 },
  ];
  assert.deepEqual(compareAt(p, [rifle, ...unavailable], [hull], b), baseline);
  assert.equal(compareAt(p, [rifle], [hull], b).ready, 1);
  assert(power(hull) > 0 && perSecond(boss, air) === 0);
});

test('team totals separate static arms, exclude blind contacts and never apply the observer’s technology to an enemy', () => {
  const rifle = unit('guard', 2, 27, 35),
    enemy = { ...rifle, team: 2, id: 65536 },
    post = unit('bastion', 3, 26, 33);
  const report = forceReport(
    roster,
    0,
    ['weapons'],
    [home, post, rifle, { ...rifle, deploy: 1 }],
    [enemy, { ...post, team: 1, constructing: true }, { ...enemy, team: 1, vacant: true }],
  );
  assert.equal(report.own.army.units, 1);
  assert.equal(report.own.defence.units, 2);
  assert.equal(report.visible[0].team, 2);
  assert.equal(report.visible[0].army.units, 1);
  assert(report.own.army.groundDps > report.visible[0].army.groundDps);
  assert.equal(open.rules.reference.buildingArmour, roster.human.hq.armour);
  // A guard hits a structure for three, versus seven on a tank.
  assert.equal(report.visible[0].army.buildingDps, 5);
  assert.equal(report.own.army.buildingDps, 6.67);
  assert.equal(report.visible[1].defence.units + report.visible[1].army.units, 0);
  assert.equal(report.visible[1].army.buildingDps, 0);
  const breaker = forceReport(roster, 0, [], [unit('borer', 6, 28, 36, 0, 'shell')], []);
  assert(breaker.own.army.buildingDps > breaker.own.army.groundDps);
  assert.equal(breaker.own.army.airDps, 0);
  assert.deepEqual(open.strength.visible, []);
  assert.equal(open.strength.own.army.groundDps, 0);
  assert.equal(open.strength.own.defence.units, 1);
});

test('remembered positions decay, clear on revisiting an empty tile and merge simultaneous decoy reports', () => {
  const read = reconnaissance(start);
  const [r] = guards(1, 1, 48),
    fort = unit('turret', 770, 55, 36, 1);
  const data = (tick, enemies = [], fog = start.fog, contacts = []) =>
    read({ ...start, tick, enemies, fog, contacts }, [home]);
  assert.equal(data(10, [r, fort]).known.length, 2);
  const stale = data(40).known.find((u) => u.id === r.id);
  assert(stale.confidence < 1 && stale.confidence > 0 && stale.age === 30);
  assert.deepEqual(
    data(130).known.map((u) => u.id),
    [fort.id],
  );
  const recheck = start.fog.slice();
  recheck[fort.x + W * fort.y] = 2;
  assert.equal(data(150, [], recheck).known.length, 0);
  assert.equal(data(160, [fort]).known.length, 1);
  assert.equal(data(160 + 90 * start.hz).known.length, 0);
  const echoes = ['ground', 'sound', 'scan'].map((channel) => ({
    x: 25,
    y: 32,
    radius: 3,
    channel,
    at: 1100,
    band: channel === 'scan' ? 'air' : 'heavy',
    quality: channel === 'scan' ? 'class' : 'size',
  }));
  const { reports, known } = data(1100, [], start.fog, echoes);
  assert.equal(known.length, 0);
  assert.equal(reports.length, 1);
  assert(reports[0].possibleFeint && !reports[0].physical);
  assert.equal(data(1110, [], start.fog, echoes).reports.length, 0);
});

// Give an independent controller a position, not a simulator or an opponent.
function analyse(army, enemies = [], extra = [], contacts = [], tick = 350, style = 'foundry') {
  const view = {
    ...start,
    tick,
    own: [home, unit('truck', 9, 6, 33), ...army, ...extra],
    enemies,
    contacts,
  };
  const situation = createAssessment(start)(view);
  const result = expedition(start, style, home, mid, []).decide(
    situation,
    situation.view.own.filter((u) => fighter(u.kind)),
  );
  return { view, result };
}

test('one tick can lead to holding, exploiting a local opening, regrouping or securing a pass', () => {
  const small = guards(2);
  const frail = guards(2, 1, 31).map((u) => ({ ...u, hp: 7 }));
  const armour = Array.from({ length: 3 }, (_, i) => unit('tank', 101 + i, 31, 34 + i, 1));
  const backed = [...small, unit('tank', 28, 25, 34), unit('tank', 29, 25, 36)];
  assert.equal(analyse(small).result.note.mode, 'muster');
  assert.equal(analyse(small, frail).result.note.mode, 'engage');
  assert.equal(analyse(small, armour).result.note.mode, 'regroup');
  assert.equal(analyse(backed).result.note.mode, 'secure');
  assert.equal(
    analyse([...small, ...backed.slice(2).map((u) => ({ ...u, x: 70 }))]).result.note.mode,
    'muster',
  );
  const loneScout = unit('skitter', 100, 38, 36, 1);
  assert.equal(analyse(small, [loneScout]).result.note.mode, 'muster');
  const { view, result } = analyse(backed, armour);
  const counts = (k) => ({ guard: 3, tank: 1, outrider: 1 })[k] || 0;
  assert.equal(recruit(view, result, counts, true, 'foundry'), 'breaker');
  assert.notEqual(recruit(view, result, counts, false, 'foundry'), 'breaker');
  assert.equal(
    recruit(view, analyse(backed, [unit('drone', 104, 29, 37, 1)]).result, counts, true, 'foundry'),
    'flak',
  );
});

test('an expanding force checks siege strength before marching but still fights a local opening', () => {
  const field = (army, enemies = []) =>
    analyse(army, enemies, [unit('hq', 70, 6, 27)], [], 850, 'expand').result.note;
  const rifles = guards(5);
  const guns = [...rifles.slice(0, 3), unit('tank', 76, 26, 34), unit('tank', 77, 26, 36)];
  const waiting = field(rifles),
    fitted = field(guns);
  assert.equal(waiting.mode, 'muster');
  assert.equal(fitted.mode, 'secure');
  assert(waiting.need > fitted.need);
  const exposed = guards(2, 1, 31).map((u) => ({ ...u, hp: 7 }));
  assert.equal(field(rifles, exposed).mode, 'engage');
  assert.equal(analyse(guards(3), [], [], [], 350, 'rush').result.note.mode, 'advance');
});

test('a two-front attack gets disjoint local reserves, while a rumour gets a scouting order only', () => {
  const expansion = unit('hq', 2, 55, 35);
  const locals = [unit('tank', 3, 13, 34), unit('tank', 4, 54, 34), unit('guard', 5, 33, 30)];
  const invaders = [unit('guard', 110, 19, 34, 1), unit('guard', 111, 64, 36, 1)];
  const { result } = analyse(locals, invaders, [expansion]);
  assert.equal(result.note.mode, 'intercept');
  assert.equal(result.alerts.length, 2);
  assert(result.screens.get(3).x < 20);
  assert(result.screens.get(4).x > 50);
  assert(!result.screens.has(5));
  const sound = { channel: 'sound', at: 350, quality: 'presence', x: 21.5, y: 33.5, radius: 3 };
  const recon = unit('outrider', 18, 24, 30);
  const { view, result: search } = analyse([...locals, recon], [], [expansion], [sound]);
  assert.equal(search.note.theirs, 0);
  assert.equal(search.screens.size, 0);
  assert.equal(search.scoutGoal.x, sound.x);
  const notes = [];
  const think = createPolicy('foundry', { onDecision: (d) => notes.push(d) });
  think({ ...start, own: [home] });
  const commands = think(view);
  assert(commands.some((a) => a.op === 'scan' && a.evidence?.channel === 'sound'));
  assert(!commands.some((a) => a.op === 'focus' || a.intent === 'intercept'));
  assert.equal(notes.at(-1).tick, 350);
  assert.equal(notes.at(-1).theirs, 0);
  assert(commands[0].decision);
});

test('spawn separation delays encounters through travel, without any scripted movement lock', () => {
  for (const setup of [
    caldera,
    { map: 'basin', factions: ['human', 'shell'] },
    { map: 'rift', factions: ['array', 'shell'] },
  ]) {
    const game = engine(bytes, setup);
    assert.deepEqual([W, H], [96, 70]);
    for (const [t, [x, y]] of game.homes.entries()) {
      assert(game.homes.every(([a, b], i) => i === t || Math.hypot(x - a, y - b) >= 62));
      const v = game.observe(t, game.state());
      assert.equal(v.enemies.length + v.contacts.length, 0);
      assert(!v.own.some((u) => fighter(u.kind)));
      assert.equal(game.apply(t, { op: 'move', id: v.own[1].id, x: 48, y: 35 }), 'ok');
    }
    for (let i = 0; i < 100; i++) game.step();
    for (const t of game.teams) {
      const v = game.observe(t, game.state());
      assert(Math.hypot(v.own[1].x - game.homes[t][0], v.own[1].y - game.homes[t][1]) > 10);
      assert.equal(v.enemies.length, 0);
    }
  }
});

test('order explanations are bounded, optional and cannot carry arbitrary UI strings', () => {
  const packet = {
    mode: 'muster',
    reason: 'escort',
    x: 21,
    y: 18,
    ours: 1,
    theirs: 0,
    need: 4,
    assembled: 3,
    seen: 0,
    ready: 2,
    guards: 1,
    counter: 'breaker',
    goal: { x: 11, y: 5 },
    scout: { x: 23, y: 51 },
  };
  const read = (d) => readPlan({ ...packet, ...d }, 100, roster.human);
  const valid = read({ foo: 'unknown', goal: { ...packet.goal, raw: 'do not echo' } });
  assert.deepEqual(valid, { tick: 100, ...packet });
  for (const bad of [
    { mode: 'constructor' },
    { reason: '__proto__' },
    { mode: '<b>muster</b>' },
    { x: -1 },
    { x: W },
    { y: H },
    { ours: Infinity },
    { theirs: NaN },
    { ready: 1.2 },
    { seen: '3' },
    { need: null },
    { assembled: -1 },
  ])
    assert.equal(read(bad), undefined);
  const filtered = read({ counter: '__proto__', goal: { x: 10, y: -10 }, scout: { x: 1, y: '2' } });
  for (const key of ['counter', 'goal', 'scout']) assert(!(key in filtered));
  assert.equal(recentPlan([valid], 99), undefined);
  assert.equal(recentPlan([valid], 100), valid);
  assert.equal(recentPlan([valid], 251), undefined);
  assert.equal(decisionCue([[100, [[0, { decision: packet }]]]], caldera, roster), undefined);
  const log = [];
  const decide = createPolicy('foundry', { onDecision: (p) => log.push(p) });
  const actions = decide(open);
  const annotated = actions.filter((a) => a.decision);
  assert.equal(log.length, 1);
  assert.equal(annotated.length, 1);
  assert.deepEqual(log[0], { ...annotated[0].decision, team: open.team, tick: 0 });
});

test('a standalone agent can estimate different response windows, forces and rival teams from JSONL alone', () => {
  const wire = (o) => JSON.parse(JSON.stringify(o));
  const assess = createAssessment(wire(open));
  const initial = assess(wire(open));
  assert.equal(initial.estimate(initial.home).theirs, 0);
  const rival = unit('guard', 65536, 25, 35, 1),
    another = unit('tank', 65537, 25, 36, 2, 'array');
  const point = { x: 25, y: 35 };
  const ai = createAssessment(wire(start));
  const packet = wire({
    team: 0,
    tick: 20,
    tech: ['armour'],
    fog: start.fog,
    contacts: [],
    own: [home, unit('guard', 200, 24, 35), unit('tank', 201, 13, 35)],
    enemies: [rival, another],
  });
  const snap = wire(packet);
  const s = ai(packet);
  assert.deepEqual(packet, snap);
  assert.equal(s.estimate(point, { within: 1 }).ready, 1);
  assert.equal(s.estimate(point).ready, 2);
  assert.equal(s.estimate(point).seen, 2);
  assert.equal(s.estimate(point, { against: 2 }).seen, 1);
  assert.equal(s.estimate(point, { units: s.view.own.slice(-1) }).ready, 1);
  assert.equal(s.view.own[1].stats.armour, roster.human.guard.armour + 1);
  assert.equal(s.view.enemies[0].stats.armour, roster.shell.guard.armour);
  assert.throws(() => s.estimate(point, { within: 0 }));
  assert.throws(() => s.estimate({ x: W, y: 2 }));
  const later = ai({ ...packet, tick: 40, enemies: [] });
  assert.equal(later.estimate(point).seen, 0);
  assert(later.estimate(point).theirs < s.estimate(point).theirs);
  assert(later.estimate(point).theirs > 0);
  assert.throws(() => ai({ ...packet, team: 1, tick: 50 }));
  assert.throws(() => ai(packet));
});

test('a scout and the paid production package depend on the faction, even under one commander', () => {
  const first = [];
  for (const faction of factions) {
    const has = new Set();
    const pick = () =>
      recruit(
        { ...open, faction, own: [] },
        { request: {} },
        (k) => Number(has.has(k)),
        false,
        'foundry',
      );
    for (let i = 0; i < 3; i++) has.add(pick());
    first.push([...has]);
  }
  assert.deepEqual(first, [
    ['guard', 'tank', 'outrider'],
    ['skitter', 'bulwark', 'tank'],
    ['guard', 'tank', 'needle'],
  ]);
  assert.equal(roster.human.flak.recovery.limit, 1);
  assert.equal(roster.human.outrider.recovery, undefined);
  assert.deepEqual(roster.shell.factory.exit.offsets, [-0.7, 0.7]);
  assert.equal(roster.shell.factory.incubation.cap, 0.5);
  assert.equal(roster.array.factory.couplers.docking, 3);
});

test('array escorts form a baseline around a gun without giving up their responding reserve', () => {
  const gun = unit('lance', 1, 21, 25, 0, 'array');
  const a = unit('guard', 2, 21, 23, 0, 'array'),
    b = unit('needle', 3, 19, 27, 0, 'array');
  const own = [gun, a, b],
    view = { own, enemies: [] },
    board = field(map, view);
  const orders = new Map(),
    plan = { launch: true, alerts: [], column: gun, screens: new Map() };
  const toward = { x: 45, y: 25 };
  screenGuns(view, board, plan, own, own, toward, new Set(), orders);
  assert.equal(orders.size, 2);
  assert(orders.get(2).y < 25 && orders.get(3).y > 25);
  for (const p of orders.values()) assert(dist(gun, p) < 7 && board.clear(gun, p, 0));
  orders.clear();
  plan.screens.set(3, toward);
  screenGuns(view, board, plan, own, own, toward, new Set(), orders);
  assert(!orders.has(3));
  plan.screens.clear();
  const target = unit('truck', 100, 29, 25, 1);
  const anchor = unit('beacon', 4, 24, 21, 0, 'array');
  const sight = { own: [...own, anchor], enemies: [target] };
  const board2 = field(map, sight),
    fixed = new Set();
  const solution = establishPair(sight, board2, plan, [b], own, fixed);
  assert(solution.has(b.id) && fixed.has(anchor.id));
  const projected = { ...b, ...solution.get(b.id) };
  assert(board2.bearingPair(gun, target, gun, projected));
  const cliff = { ...map, terrain: map.terrain.slice() };
  cliff.terrain[25 * W + 25] = 1;
  assert.equal(establishPair(sight, field(cliff, sight), plan, [b], own, new Set()).size, 0);
});

test('a service crew backs away from a contested wreck and takes only one prepaid kit to the field', () => {
  const wreck = unit('breaker', 4, 27, 31, 0, 'human', { down: true, saved: true, hp: 45 });
  const worker = unit('truck', 10, 23, 31, 0, 'human', { order: 'mine', kit: true });
  const second = unit('truck', 11, 26, 31);
  const own = [home, wreck, worker, second];
  const run = (enemies, budget) => {
    const view = { own, enemies },
      orders = [];
    const result = fieldCrew(
      view,
      { stage: home },
      field(map, view),
      home,
      [],
      [worker, second],
      [second],
      null,
      budget,
      (u, op, p) => orders.push([u.id, op, p.target]),
    );
    return { result, orders };
  };
  const job = run([], 0);
  assert.equal(job.result.paid, 0);
  assert.deepEqual(job.orders, [[worker.id, 'repair', wreck.id]]);
  const foe = unit('guard', 83, 27, 34, 1);
  assert.deepEqual(run([foe], 120).orders, []);
  worker.order = 'repair';
  worker.work = 10;
  assert.notEqual(run([unit('flak', 84, 24, 33, 1, 'human')], 120).orders[0][1], 'repair');
});

test('an escort can keep moving and firing at a closing hull without blocking the friendly gun', () => {
  const car = unit('flak', 13, 23, 28);
  const guard = unit('guard', 14, 24, 30);
  const shield = unit('bulwark', 89, 25, 28, 1);
  const view = { ...start, own: [home, car, guard], enemies: [shield] };
  const states = new Map([car, guard].map((v) => [v.id, { fallUntil: 0, yieldUntil: 0, coverUntil: 0 }]));
  const commands = [],
    board = field(map, view);
  tactics(view, board, states, [car, guard], home, (u, op, args) =>
    commands.push({ id: u.id, op, ...args }),
  );
  const cmd = commands.find((c) => c.id === car.id);
  assert.equal(cmd.intent, 'kite');
  assert.equal(cmd.op, 'move');
  assert(dist(cmd, shield) > dist(car, shield));
  assert(board.inRange(car, shield, cmd));
});

test('a shell column guards the resin gun, lets its scout split off and releases the screen in danger', () => {
  const gun = { id: 10, kind: 'tank', x: 20, y: 20 },
    shield = { id: 11, kind: 'bulwark', x: 20, y: 21 },
    wing = { id: 12, kind: 'skitter', x: 20, y: 19 },
    scout = { id: 13, kind: 'skitter', x: 23, y: 22 };
  const plan = { launch: true, screens: new Map(), firstScout: scout, raid: true },
    force = [gun, shield, wing, scout];
  const aim = { x: 48, y: 20 },
    enemy = { x: 26, y: 21 };
  const march = shellColumn(plan, force, aim, []);
  assert.deepEqual([...march.keys()], [shield.id, wing.id]);
  assert(march.get(shield.id).x > gun.x && march.get(shield.id).y < gun.y + 1);
  assert(march.get(wing.id).y < gun.y - 2);
  const clash = shellColumn(plan, force, aim, [enemy]);
  assert.equal(clash.get(shield.id), enemy);
  assert.equal(clash.get(wing.id), enemy);
  plan.urgent = true;
  assert.equal(shellColumn(plan, force, aim, []), undefined);
});

test('a freshly researched design only reserves a single safe window on its own production line', () => {
  for (const faction of factions) {
    const bid = firstProduction({ ...open, faction });
    const tree = open.rules.branches[faction],
      ship = tree.bomber,
      cost = roster[faction][ship];
    const yard = unit(tree.airfield, 5, 10, 11, 0, faction, { queue: [] });
    const mine = unit('hq', 6, 14, 10, 0, faction);
    const done = { tick: 1100, own: [yard, mine], tech: ['payload'] };
    const unused = () => assert.fail('unexpected purchase');
    const now = { view: done, has: () => 0, train: unused, fine: cost.rare, safe: true, slots: 1 };
    assert.equal(bid({ ...now, view: { ...done, tech: [] } }), undefined);
    for (const blocked of [
      { safe: false },
      { slots: 0 },
      { fine: cost.rare - 1 },
      { view: { ...done, own: [mine] } },
      { view: { ...done, own: [{ ...yard, queue: [tree.eye] }] } },
      { view: { ...done, own: [{ ...yard, blocked: true }] } },
    ])
      assert.equal(bid({ ...now, ...blocked }), undefined);
    const save = { ...now, train: () => false };
    assert.equal(bid(save), cost);
    assert.equal(bid({ ...save, view: { ...done, tick: 1349 } }), cost);
    assert.equal(bid({ ...now, view: { ...done, tick: 1350 } }), undefined);
    assert.equal(bid({ ...now, view: { ...done, tick: 1600 } }), undefined);
    const first = firstProduction({ ...open, faction });
    const attempts = [];
    assert.equal(
      first({
        ...now,
        train: (host, k) => {
          attempts.push([host.id, k]);
          return true;
        },
      }),
      undefined,
    );
    assert.deepEqual(attempts, [[yard.id, ship]]);
    assert.equal(first(now), undefined);
    const paid = firstProduction({ ...open, faction });
    paid({ ...now, has: (k) => Number(k === ship) });
    assert.equal(paid(now), undefined);
  }
});

test('an unfamiliar heavy gun or bomber outranks an ordinary rifleman in the same firing arc', () => {
  const guard = unit('guard', 12, 23, 28);
  for (const key of ['geyser', 'medusa']) {
    const light = unit('guard', 88, 26, 28, 1);
    const danger = unit(key, 89, 26, 29, 1);
    const view = { ...start, own: [home, guard], enemies: [light, danger] };
    const state = new Map([[guard.id, { fallUntil: 0, yieldUntil: 0, coverUntil: 0 }]]);
    const shots = [];
    tactics(view, field(map, view), state, [guard], home, (u, op, args) => shots.push({ op, ...args }));
    assert.deepEqual(shots, [{ op: 'focus', target: danger.id }]);
  }
});
