import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { engine, W, H, INTERVAL, tileSight } from '../engine.js';
import { formations, factions, specialty, radius } from '../roster.js';
import { createPolicy } from '../agents/policy.js';
import { field } from '../agents/field.js';
import { playback } from '../web/playback.js';
import { perspective } from '../web/intel.js';
import { inspectTile } from '../web/expedition/probe.js';
import { catalogText } from '../web/expedition/lexicon.js';
const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const initial = (f, map = 'basin') => engine(bytes, { factions: [f, f], map });

test('the field planner respects sight lines and cannot turn a drone or a hostile guard into a second bearing', () => {
  const map = { width: W, height: H, terrain: new Uint8Array(W * H) };
  const unit = (kind, x, y) => ({ kind, x, y, team: 0, faction: 'array', sight: 9 });
  const gun = { ...unit('lance', 6, 10), stats: { range: 6.6 } };
  const a = unit('beacon', 20, 14);
  const b = { ...unit('guard', 8, 15), still: 10 };
  const relay = unit('drone', 13, 13);
  const enemy = { ...unit('tank', 14, 10), team: 1 };
  const board = (...allies) => field(map, { own: [gun, ...allies], enemies: [enemy, { ...b, team: 1 }] });
  assert.equal(board(a, relay).inRange(gun, enemy), false);
  assert.equal(board(a, b).inRange(gun, enemy), false);
  assert.equal(board(a, relay, { ...b, still: 9 }).inRange(gun, enemy), false);
  assert.equal(board(a, relay, { ...b, silent: true }).inRange(gun, enemy), false);
  const net = board(a, relay, b);
  assert.deepEqual(net.bearingPair(gun, enemy), [a, b]);
  assert.equal(net.inRange(gun, enemy), true);
  assert.equal(net.bearingPair(gun, { ...enemy, kind: 'drone' }), null);
  assert.equal(net.inRange({ ...gun, team: 1 }, enemy), false);
  map.terrain[W * 10 + 10] = 1;
  assert.deepEqual(net.bearingPair(gun, enemy), [a, b]);
  assert.equal(net.inRange(gun, enemy), false);
  map.terrain[W * 12 + 17] = 1;
  assert.equal(net.bearingPair(gun, enemy), null);
});

test('validated setups, per-side costs, catalogue, order permissions and resets share one set of rules', () => {
  assert.throws(() => initial('retired'));
  assert.throws(() => initial('human', 'missing'));
  assert.throws(() => engine(bytes, { factions: ['shell'] }));
  for (const [i, f] of factions.entries()) {
    const game = initial(f, 'rift');
    const before = game.state();
    const v = game.observe(0, before);
    assert.equal(v.faction, f);
    assert.deepEqual(Object.keys(v.costs).sort(), Object.keys(catalogText[f]).sort());
    assert.deepEqual(Object.keys(v.roster[f]).sort(), Object.keys(v.costs).sort());
    for (const [kind, s] of Object.entries(v.roster[f])) {
      assert.deepEqual(v.costs[kind], [s.price, s.rare, s.time]);
      assert.equal(s.radius, radius[kind] ?? 0);
      assert(s.hp > 0 && s.sight > 0);
    }
    const of = (k) => v.own.find((u) => u.kind === k);
    const factory = of('factory').id;
    const wrong = specialty[factions[(i + 1) % 3]];
    assert.equal(game.apply(0, { id: factory, op: 'train', kind: wrong.fighter }), 'invalid');
    assert.equal(game.apply(0, { op: 'build', kind: wrong.post, x: 10, y: 16 }), 'invalid');
    assert.equal(game.apply(0, { id: factory, op: 'train', kind: 'warden' }), 'invalid');
    assert.deepEqual(game.state(), before);
    assert.equal(game.apply(0, { id: factory, op: 'train', kind: specialty[f].observer }), 'ok');
    assert.equal(game.apply(0, { id: factory, op: 'train', kind: specialty[f].fighter }), 'ok');
    for (let tick = 0; tick < 140; tick++) game.step();
    assert.equal(game.state().units.filter((u) => u.team === 0 && u.kind === specialty[f].fighter).length, 2);
    game.reset();
    assert.deepEqual(game.state(), before);
    assert.deepEqual(game.observe(0, game.state()), v);
  }
});

test('all 18 openers are rotationally symmetric and both maps expose 20 workable ore faces', () => {
  for (const map of ['basin', 'rift'])
    for (const left of factions)
      for (const right of factions) {
        const g = engine(bytes, { factions: [left, right], map });
        const f = g.state();
        assert.deepEqual(g.land, g.land.slice().reverse());
        assert.equal(f.deposits.length, 20);
        const a = f.units.filter((u) => u.team === 0),
          b = f.units.filter((u) => u.team === 1);
        assert.equal(a.length, b.length);
        for (const [i, u] of a.entries())
          assert(Math.abs(u.x + b[i].x - W + 1) + Math.abs(u.y + b[i].y - H + 1) < 0.0001);
        assert(a.every((u) => u.faction === left) && b.every((u) => u.faction === right));
        for (const v of [g.observe(0, f), g.observe(1, f)]) {
          assert.equal(v.enemies.length, 0);
          assert.equal(v.contacts.length, 0);
          assert(v.deposits.filter((d) => d.remaining == null).length >= 10);
        }
      }
  assert.notDeepEqual(initial('shell').land, initial('shell', 'rift').land);
});

function checkPositions(frame, land) {
  const moving = frame.units.filter((u) => radius[u.kind]);
  for (const [i, u] of moving.entries()) {
    const r = radius[u.kind];
    for (let j = 0; j < i; j++) {
      const v = moving[j];
      if ((u.kind === 'drone') !== (v.kind === 'drone')) continue;
      assert(
        Math.hypot(u.x - v.x, u.y - v.y) >= r + radius[v.kind] - 0.00012,
        'overlap ' + u.id + ' and ' + v.id + ' at ' + frame.tick,
      );
    }
    if (u.kind === 'drone') continue;
    for (let x = Math.round(u.x - r); x <= Math.round(u.x + r); x++)
      for (let y = Math.round(u.y - r); y <= Math.round(u.y + r); y++) {
        const t = land[x + W * y];
        assert(
          x >= 0 && x < W && y >= 0 && y < H && (t === 0 || t === 2),
          'blocked terrain ' + u.id + ' at ' + frame.tick,
        );
      }
    for (const v of frame.units)
      if (!radius[v.kind]) {
        const gap = ['hq', 'factory'].includes(v.kind) ? 1.5 : 0.5;
        assert(
          Math.max(Math.abs(u.x - v.x), Math.abs(u.y - v.y)) >= r + gap - 0.0001,
          'building collision ' + u.id + ' at ' + frame.tick,
        );
      }
  }
}

test('all six recorded matches exactly reproduce live orders, intelligence, bookmarks and collisions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'redshift-triangle-'));
  try {
    const info = JSON.parse(
      execFileSync(process.execPath, [resolve('arena.mjs'), '--series'], {
        cwd: dir,
        env: { ...process.env, REPLAY: 'Series', REPLAY_CUE: 'combat' },
        encoding: 'utf8',
      }),
    );
    assert.match(info.output, /^Series-\d{8}-\d{6}-\d{3}\.html$/);
    const html = readFileSync(join(dir, info.output), 'utf8');
    assert(!/<(?:script|img|link)\b[^>]*\s(?:src|href)=["'](?!data:)/i.test(html));
    assert(!html.includes('__GAME__'));
    const { matches } = JSON.parse(html.match(/id="record">([^<]+)/)[1]);
    assert.equal(matches.length, 6);
    for (let i = 0; i < 3; i++) {
      const {
        map,
        factions: [a, b],
      } = matches[i].setup;
      assert.deepEqual(matches[i + 3].setup, { map, factions: [b, a] });
    }
    assert.deepEqual(
      matches.map((m) => m.setup),
      formations,
    );
    const reports = new Set(),
      deployed = new Set(),
      effects = new Set();
    for (const log of matches) {
      const g = engine(bytes, log.setup),
        replay = playback(engine(bytes, log.setup), log);
      const bots = ['foundry', 'vanguard'].map((s) => createPolicy(s));
      let shown = replay.reset();
      const orders = new Map(log.orders);
      const marks = [log.sound, log.tremor].filter(Boolean);
      let previous;
      for (let t = 0; t <= log.tick; t++) {
        const f = g.state();
        assert.equal(shown.frame.tick, t);
        assert.deepEqual(shown.frame.units, f.units);
        assert.deepEqual(shown.frame.deposits, f.deposits);
        checkPositions(f, g.land);
        for (const u of f.units) {
          deployed.add(u.kind);
          if (u.kind === 'truck' && u.sources[0]) effects.add('link');
          if (u.kind === 'reef' && u.sources[0]) effects.add('patch');
          if (u.station) effects.add('station');
          if (u.sources[1]) effects.add('baseline');
          if (u.refit) effects.add('refit');
        }
        if (log.transfer?.exit === t || log.transfer?.end === t) {
          const c = log.transfer,
            hull = f.units.find((u) => u.id === c.id);
          if (t === c.exit) {
            assert(hull.vacant);
            assert.equal(hull.hp, c.before);
            assert.equal(hull.sources[0], c.pilot);
            assert.equal(f.units.find((u) => u.id === c.pilot).kind, 'pilot');
          } else {
            assert(!hull.vacant);
            assert.equal(hull.hp, c.after);
            assert.equal(hull.boarded, c.returned);
            assert.equal(previous.units.find((u) => u.id === c.returned).boarding, c.id);
            assert(!f.units.some((u) => u.id === c.returned));
            effects.add('transfer');
          }
        }
        if (log.ridge?.shot === t) {
          const c = log.ridge;
          const shooter = previous.units.find((u) => u.id === c.id);
          const target = { x: c.bx, y: c.by };
          const tile = { x: Math.round(c.bx), y: Math.round(c.by) };
          const hit = shown.frame.shots.find((s) => s.source === c.id && s.bx === c.bx && s.by === c.by);
          assert(hit);
          assert.equal(c.indirect, hit.k === 8);
          assert.equal(c.blocked, !g.terrain.clear(shooter, target));
          assert(c.high || c.blocked);
          assert(!tileSight(g, shooter, tile).seen);
          const team = previous.units.filter((u) => u.team === c.team);
          const actual = team.filter((u) => tileSight(g, u, tile).seen);
          assert(actual.length && actual.length === c.total);
          assert.equal(
            c.high,
            actual.every(
              (u) =>
                g.land[Math.round(u.x) + W * Math.round(u.y)] === 2 &&
                Math.hypot(u.x - tile.x, u.y - tile.y) > u.sight,
            ),
          );
          for (const eye of c.observers) {
            const u = actual.find((v) => v.id === eye.id);
            assert.equal(u.kind, eye.kind);
            assert.deepEqual([u.x, u.y], [eye.x, eye.y]);
            const check = tileSight(g, u, tile);
            assert.equal(check.reach, eye.reach);
            assert.equal(check.d, eye.d);
          }
          if (c.high) effects.add('high');
          if (c.blocked) effects.add('blocked');
          if (c.blocked && c.high) effects.add('ridge');
        }
        if (log.cross?.shot === t) {
          const shot = shown.frame.shots.find((s) => s.source === log.cross.id);
          assert(shot);
          assert.equal(shot.bx, log.cross.bx);
          assert.equal(shot.by, log.cross.by);
          const gun = f.units.find((u) => u.id === log.cross.id);
          assert.deepEqual(
            gun.sources,
            log.cross.observers.map((v) => v.id),
          );
          assert.deepEqual(
            gun.relays,
            log.cross.observers.map((v) => v.relay?.id ?? 0),
          );
          assert.equal(log.cross.kind, gun.kind);
          assert.equal(log.cross.range, g.catalog.array[gun.kind].range);
          const at = (p) => previous.units.find((u) => u.id === p.id && u.x === p.x && u.y === p.y);
          assert(at(log.cross));
          for (const eye of log.cross.observers) {
            assert.equal(at(eye).team, gun.team);
            if (eye.relay) {
              effects.add('relay');
              assert.equal(at(eye.relay).kind, 'drone');
              assert.equal(at(eye.relay).team, gun.team);
            }
          }
          if (log.cross.extended) {
            assert(log.cross.distance > log.cross.range && log.cross.distance <= log.cross.range + 3);
            effects.add('extended');
          }
        }
        if (f.result >= 0) {
          assert.equal(t, log.tick);
          assert.equal(f.result, log.result);
          assert.deepEqual(f.kills, log.kills);
          break;
        }
        if (t % INTERVAL === 0) {
          const views = [0, 1].map((side) => g.observe(side, f));
          assert.deepEqual(shown.views, views);
          for (const v of views) {
            const restricted = perspective(f, v);
            assert.deepEqual(restricted.shots, []);
            assert.deepEqual(
              restricted.units.filter((u) => u.team !== v.team).map((u) => u.id),
              v.enemies.map((u) => u.id),
            );
            assert(
              v.enemies.every(
                (u) =>
                  !(
                    'sources' in u ||
                    'relays' in u ||
                    'order' in u ||
                    'link' in u ||
                    'pulse' in u ||
                    'refit' in u ||
                    'crewHP' in u ||
                    'boarded' in u ||
                    'boarding' in u ||
                    'still' in u
                  ),
              ),
            );
            for (const c of v.contacts) {
              assert.deepEqual(Object.keys(c).sort(), [
                'at',
                'band',
                'channel',
                'quality',
                'radius',
                'x',
                'y',
              ]);
              reports.add(c.channel);
            }
          }
          const { accepted, replies } = g.resolve(
            f,
            bots.map((decide, team) => decide(views[team])),
          );
          assert(
            replies.flat().every((s) => s === 'ok'),
            'rejected order at ' + t,
          );
          assert.deepEqual(accepted, orders.get(t) ?? []);
          for (const m of marks.filter((c) => c.tick === t)) {
            const c = views[m.team].contacts.find(
              (c) => c.at === t && c.x === m.x && c.y === m.y && c.channel === m.channel,
            );
            assert(c);
            assert.equal(c.band, m.band);
            if (m.responded)
              assert(
                accepted.some(
                  ([team, a]) =>
                    team === m.team && a.id === m.response.id && a.op === m.response.op && a.evidence === c,
                ),
              );
          }
        }
        previous = f;
        shown = replay.advance();
        g.step();
      }
      if (log.cross) assert.equal(replay.seek(log.cross.shot).frame.tick, log.cross.shot);
      for (const m of marks)
        assert(
          replay.seek(m.tick).views[m.team].contacts.some((c) => c.channel === m.channel && c.at === m.tick),
        );
      assert.equal(replay.reset().frame.tick, 0);
    }
    for (const k of ['ground', 'sound', 'tremor', 'scan', 'emission']) assert(reports.has(k), k);
    for (const k of [
      'station',
      'patch',
      'link',
      'refit',
      'baseline',
      'extended',
      'transfer',
      'relay',
      'high',
      'blocked',
      'ridge',
    ])
      assert(effects.has(k), k);
    for (const actual of Object.values(specialty))
      for (const k of Object.values(actual)) assert(deployed.has(k), k);
    for (const k of ['warden', 'pilot', 'turret']) assert(deployed.has(k), k);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('map probe measures the same optical cells as the decision fog and never consults hidden units', () => {
  for (const setup of formations) {
    const g = engine(bytes, setup);
    for (const t of [0, 1]) {
      const v = g.observe(t, g.state());
      for (let i = 0; i < W * H; i++) {
        const point = { x: i % W, y: Math.floor(i / W) };
        const result = inspectTile(g, v.own, point, true);
        assert.equal(result.rays[0].valid, v.fog[i] === 2, 'tile ' + i);
      }
      const p = { x: 21, y: 7 };
      const probe = inspectTile(g, v.own, p);
      assert(probe.rays.every((r) => r.points.every((p) => !('team' in p) || p.team === t)));
    }
  }
});
