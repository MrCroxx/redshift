import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { engine, INTERVAL, tileSight } from '../engine.js';
import { caldera, config, controllers, large, radius, kinds } from '../roster.js';
import { playback } from '../web/playback.js';
import { perspective } from '../web/intel.js';
import { framing, volleyDirector } from '../web/director.js';
import { createPolicy } from '../agents/policy.js';
import { skirmishes } from '../skirmish.js';

test('Caldera requires three unique sides and broadcasts a real local encounter', () => {
  assert.deepEqual(config({ factions: caldera.factions }), caldera);
  assert.throws(() => config({ map: 'caldera', factions: ['array', 'array', 'shell'] }));
  assert.throws(() => config({ ...caldera, map: 'rift' }));
  const encounter = skirmishes();
  const frame = (tick, team, x) => ({ tick, units: [], shots: [{ team, x, y: 10, bx: x + 1, by: 11 }] });
  encounter.advance(frame(0, 0, 5));
  encounter.advance(frame(1, 1, 6));
  encounter.advance(frame(2, 2, 45));
  assert.equal(encounter.summary().crossfire, undefined);
  encounter.advance(frame(5, 2, 7));
  assert.deepEqual(encounter.summary().crossfire.volleys, [1, 1, 1]);
  const exchange = (tick, hits) =>
    encounter.advance({
      tick,
      units: [],
      shots: hits.flatMap((n, team) => Array(n).fill(frame(tick, team, 6).shots[0])),
    });
  exchange(50, [5, 6, 6]);
  exchange(100, [2, 50, 2]);
  assert.deepEqual(encounter.summary().crossfire.volleys, [5, 6, 6]);
  const clash = (tick, armed) =>
    encounter.advance({
      tick,
      units: [],
      shots: [0, 1, 2].flatMap((team) =>
        Array.from({ length: team === 0 ? 8 : 4 }, (_, i) => ({
          team,
          k: armed ? 6 : 0,
          source: 1 + team * 8 + i,
          x: 10 + 3 * team,
          y: 8,
          bx: 10 + 3 * team,
          by: 12,
        })),
      ),
    });
  clash(142, false);
  assert.equal(encounter.summary().crossfire.tick, 50);
  clash(204, true);
  assert.deepEqual(encounter.summary().crossfire, {
    tick: 204,
    end: 204,
    x: 13,
    y: 10,
    volleys: [8, 4, 4],
  });
  const choose = volleyDirector();
  const salvo = frame(0, 0, 5).shots;
  const a = choose(0, salvo, null);
  assert.deepEqual(choose(1, frame(1, 1, 42).shots, a), a);
  const visible = {
    tick: 12,
    team: 2,
    contacts: [],
    own: [{ kind: 'guard', x: 12, y: 14, team: 2 }],
    enemies: [],
  };
  const homes = [
      [16, 32],
      [44, 32],
      [30, 8],
    ],
    focus = { x: 28, y: 17 };
  const overview = {
    tick: 12,
    units: [
      ...visible.own,
      { kind: 'guard', x: 19, y: 13, team: 1 },
      { kind: 'tank', x: 22, y: 18, team: 0 },
    ],
  };
  assert(framing(overview, null, focus, { ...a, x: 17, y: 14 }, 16 / 9, homes).width >= 34);
  assert.deepEqual(
    framing(overview, visible, focus, a, 16 / 9, homes),
    framing({ units: [] }, visible, focus, null, 16 / 9, homes),
  );
});

test('the three JSONL teams reconstruct every decision, factory site, tech and elimination from the exported tape', () => {
  // This seating produces both a three-way exchange and an actual
  // emergency rebuild. Neither chapter is mandatory in a general match.
  const featured = caldera;
  const styles = ['airwing', 'foundry', 'rush'];
  const dir = mkdtempSync(join(tmpdir(), 'redshift-ffa-'));
  try {
    const summary = JSON.parse(
      execFileSync(process.execPath, [resolve('arena.mjs'), '--ffa', ...styles], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          REPLAY: 'Caldera',
          FACTIONS: featured.factions.join(','),
          REPLAY_CUE: 'opening',
        },
      }),
    );
    assert.match(summary.output, /^Caldera-\d{8}-\d{6}-\d{3}\.html$/);
    const html = readFileSync(join(dir, summary.output), 'utf8');
    const log = JSON.parse(html.match(/id="record">([^<]+)/)[1]);
    const bytes = Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64');
    assert.deepEqual(log.setup, featured);
    assert(log.crossfire.volleys.every((n) => n > 0));
    assert(log.expansion);
    assert(log.decision?.tick > 0 && log.decision.tick % INTERVAL === 0);
    let chains = 0;
    assert(log.result >= 0 && log.result < 3);
    const game = engine(bytes, featured),
      tape = playback(engine(bytes, featured, { compactFog: true }), log);
    const orders = new Map(log.orders),
      scenes = skirmishes(),
      expanded = new Set(),
      sites = new Set(),
      tech = new Set(),
      builders = new Set();
    assert.deepEqual(log.names, ['airwing', 'Foundry', 'rush']);
    assert(log.airbattle?.tick > 0);
    const policies = styles.map((style) => createPolicy(style));
    let latest = tape.reset(),
      feedback = [[], [], []],
      trio = true,
      duel = false;
    assert.deepEqual(game.teams, [0, 1, 2]);
    for (let tick = 0; tick <= log.tick; tick++) {
      const f = game.state();
      assert.equal(f.tick, tick);
      assert.deepEqual(latest.frame.units, f.units);
      assert.deepEqual(latest.frame.tech, f.tech);
      for (const [i, s] of f.shots.entries())
        if (s.bounce) {
          chains++;
          assert(['arc', 'fuse'].includes(kinds[s.k]));
          assert.notEqual(s.bounce.target, s.target);
          const { kind, ...actual } = latest.frame.shots[i].bounce;
          assert(kind);
          assert.deepEqual(actual, s.bounce);
        }
      if (!tick) {
        assert.equal(f.deposits.length, 54);
        assert.equal(f.deposits.filter((d) => d.capacity === 480).length, 18);
        for (const t of game.teams)
          assert.deepEqual(
            f.units
              .filter((u) => u.team === t)
              .map((u) => u.kind)
              .sort(),
            ['hq', 'truck', 'truck', 'truck'],
          );
      }
      if (trio && !f.active.every(Boolean)) trio = false;
      if (!trio && f.active.filter(Boolean).length === 2) duel = true;
      for (const u of f.units) {
        if (u.build) {
          sites.add(u.id);
          if (u.builder) {
            const worker = f.units.find((v) => v.id === u.builder);
            assert.equal(worker.kind, 'truck');
            assert.equal(worker.team, u.team);
            assert.equal(worker.site, u.id);
            const sx = Math.abs(worker.x - u.x),
              sy = Math.abs(worker.y - u.y);
            const edge = large(u) ? 1.5 : 0.5;
            const gap = Math.max(sx, sy) - edge - radius.truck;
            assert(gap >= -0.0001 && gap <= 0.1401 && Math.min(sx, sy) <= edge - 0.0999);
            assert(worker.work >= 3 && worker.order === 'build');
            assert(!u.growing);
            builders.add(u.team);
          }
        } else if (u.kind === 'hq' && sites.has(u.id)) expanded.add(u.team);
      }
      scenes.advance(f);
      for (const t of game.teams) if (f.tech[t].length) tech.add(t);
      if (f.result >= 0) {
        assert.equal(tick, log.tick);
        assert.equal(f.result, log.result);
        assert.deepEqual(f.kills, log.kills);
        break;
      }
      if (tick % INTERVAL === 0) {
        const views = game.teams.map((t) => game.observe(t, f, feedback[t]));
        for (const [t, v] of views.entries()) {
          assert(latest.views[t].fog instanceof Uint8Array);
          assert.deepEqual(latest.views[t].fog, Uint8Array.from(v.fog));
          const masked = perspective(f, v);
          assert(!('mats' in masked || 'tech' in masked));
          assert.equal(masked.shots.length, 0);
          const board = tape.stats(t);
          assert.equal(board.teams.length, 3);
          assert.deepEqual(board.teams[t].tech, v.tech);
          for (const enemy of board.teams.filter((s) => s.team !== t)) {
            assert(enemy.hidden);
            assert(
              !(
                'jobs' in enemy ||
                'tech' in enemy ||
                'materials' in enemy ||
                'strength' in enemy ||
                'plan' in enemy
              ),
            );
            assert.deepEqual(
              enemy.units.map((u) => u.id),
              v.enemies.filter((u) => u.team === enemy.team).map((u) => u.id),
            );
          }
        }
        const turn = game.resolve(
          f,
          policies.map((think, t) => (f.active[t] ? think(views[t]) : [])),
        );
        assert.deepEqual(turn.accepted, orders.get(tick) ?? []);
        assert(turn.replies.flat().every((r) => r === 'ok'));
        feedback = turn.replies;
      }
      game.step();
      latest = tape.advance();
    }
    assert.deepEqual(scenes.summary(), {
      crossfire: log.crossfire,
      expansion: log.expansion,
      rebuild: log.rebuild,
    });
    assert(chains > 0);
    const { tick: commit, team: commander } = log.decision;
    // The whole game is prefetched. Never show the note one tick early,
    // or expose another team's estimates via an observer switch.
    tape.seek(commit - 1);
    assert((tape.stats(commander).teams[commander].plan?.tick ?? -1) < commit);
    const packet = tape.seek(commit).views[commander];
    const side = tape.stats(commander).teams[commander];
    assert.deepEqual(side.strength, packet.strength);
    assert.equal(side.plan.tick, commit);
    assert.deepEqual(side.plan, {
      ...orders.get(commit).find(([team, a]) => team === commander && a.decision)[1].decision,
      tick: commit,
    });
    assert(!tape.stats((commander + 1) % 3).teams[commander].plan);
    for (const [key, faction] of [
      ['construction', 'human'],
      ['growth', 'shell'],
      ['unfold', 'array'],
    ]) {
      const { id, tick, end, worker } = log[key];
      const site = (t) => tape.seek(t).frame.units.find((u) => u.id === id);
      assert.equal(site(tick - 1), undefined);
      assert.equal(site(tick).faction, faction);
      assert.equal(site(tick).builder, worker);
      assert.equal(site(end).build, 0);
      assert.equal(site(end - 1).builder, faction === 'shell' ? 0 : worker);
      assert.equal(!!site(end - 1).growing, faction === 'shell');
    }
    const { rebuild } = log;
    assert(rebuild);
    assert(tape.seek(rebuild.tick - 1).frame.rescue[rebuild.team] > 0);
    const recovered = tape.seek(rebuild.end).frame.units.find((u) => u.id === rebuild.id);
    assert.equal(recovered.kind, 'hq');
    assert.equal(recovered.build, 0);
    assert(duel);
    assert.equal(builders.size, 3);
    assert.equal(expanded.size, 3);
    assert(tech.size >= 2);
    const target = tape.seek(log.expansion.tick).frame.units.find((u) => u.id === log.expansion.id);
    assert(target.build > 0);
    assert.equal(
      tape.stats().teams[log.expansion.team].jobs.find((j) => j.u.id === target.id).type,
      'build',
    );
    const opening = tape.seek(0);
    assert.equal(opening.frame.units.length, 12);
    const fresh = engine(bytes, featured);
    for (const t of game.teams) {
      const wire = fresh.observe(t, fresh.state());
      assert(Array.isArray(wire.fog));
      assert.deepEqual(Array.from(opening.views[t].fog), wire.fog);
    }
    assert(tape.stats().teams.every((s) => !s.tech.length && s.active));
    assert.equal(tape.seek(log.tick).frame.result, log.result);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the last loaded hauler surveys open ground and commissions a paid base using only new sight', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const game = engine(Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64'), caldera);
  const decide = createPolicy(controllers[2]);
  const start = game.observe(2, game.state(), []);
  decide(start);
  // This basalt pocket offers no legal 3x3 footprint in sight. No
  // coordinates from a hidden enemy or an omniscient frame are supplied.
  const unit = start.own.find((u) => u.kind === 'truck');
  function observe(tick, x, y) {
    const truck = { ...unit, x, y, cargo: 20, fill: 1, order: 'mine' };
    const fog = start.map.terrain.map((_, i) =>
      tileSight(game, truck, { x: i % start.map.width, y: Math.floor(i / start.map.width) }).seen ? 2 : 0,
    );
    return {
      ...start,
      tick,
      rescue: 200 - (tick - 3200),
      own: [truck],
      enemies: [],
      materials: 738,
      precision: 0,
      fog,
      contacts: [],
      deposits: start.deposits.map((d) => ({ ...d, remaining: null })),
    };
  }
  const move = decide(observe(3200, 25, 3)).find((a) => a.id === unit.id);
  assert.equal(move?.op, 'move');
  assert.equal(move.intent, 'rescue');
  const view = observe(3220, move.x, move.y);
  const build = decide(view).find((a) => a.id === unit.id);
  assert.equal(build?.op, 'build');
  assert.equal(build.kind, 'hq');
  for (let y = build.y - 2; y <= build.y + 2; y++)
    for (let x = build.x - 2; x <= build.x + 2; x++) assert.equal(view.fog[y * start.map.width + x], 2);
});
