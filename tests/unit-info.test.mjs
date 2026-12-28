import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, W, tileSight } from '../engine.js';
import { formations } from '../roster.js';
import { playback } from '../web/playback.js';
import { unitInfo } from '../web/cast/unit-info.js';
import { sightTiles, fireTiles } from '../web/cast/sight.js';
import { trails } from '../web/cast/vitals.js';
import { apron } from './muster.mjs';

const bytes = Buffer.from(readFileSync('index.html', 'utf8').match(/id="core">([^<]+)/)[1], 'base64');
const game = () => engine(bytes, formations[0]);
const unit = (g, faction, kind) => ({
  id: 7,
  team: 0,
  faction,
  kind,
  x: 8,
  y: 16,
  order: 'idle',
  queue: [],
  hp: 100,
  max: 100,
  still: 11,
  cargo: 0,
  work: 0,
  sight: g.catalog[faction][kind].sight,
});
const side = { jobs: [] };
test('every field guide entry has a live card, and identified opponents disclose no private state', () => {
  const g = game();
  let n = 0;
  for (const [f, list] of Object.entries(g.catalog))
    for (const [k, rule] of Object.entries(list)) {
      const u = unit(g, f, k);
      const info = unitInfo(g, side, u);
      if (rule.scanCooldown) {
        const scanning = unitInfo(g, side, {
          ...u,
          station: k === 'fan',
          recovery: rule.scanCooldown / 2,
        });
        assert.match(scanning.live, /扫描冷却/);
        assert.equal(scanning.progress, 0.5);
      }
      assert(info.title && info.description && info.live && info.status, f + '/' + k);
      assert(!/NaN|undefined|Infinity/.test(JSON.stringify(info)));
      assert(
        info.stats.every(
          ([label, v]) => label && v != null && (typeof v === 'string' || Number.isFinite(v)),
        ),
      );
      if (rule.damage) assert(Math.abs(info.reach - rule.range) < 1e-6);
      const enemy = unitInfo(
        g,
        { hidden: true },
        {
          ...u,
          queue: ['tank'],
          cd: 19,
          order: 'focus',
          resin: 8,
          crewHP: 777,
          work: 7,
          recovery: 17,
          cargo: 18,
        },
      );
      assert.equal(enemy.reach, 0);
      assert.equal(enemy.progress, undefined);
      assert.equal(enemy.status, '目视');
      assert.deepEqual(enemy, unitInfo(g, { hidden: true }, u));
      n++;
    }
  assert.equal(n, 56);
});

test('the card follows the paid construction clock, debuffs, cross-fixes and actual weapon modes', () => {
  const g = game(),
    tape = playback(g, { orders: [[0, [[0, apron(0)]]]] });
  tape.reset();
  let foundation = 0;
  while (foundation < 70 && !tape.seek(foundation).frame.units.some((u) => u.kind === 'factory'))
    foundation++;
  assert(foundation > 0 && foundation < 70);
  const check = (t) => {
    tape.seek(foundation + t);
    const team = tape.stats().teams[0];
    return unitInfo(
      g,
      team,
      team.units.find((u) => u.kind === 'factory'),
    );
  };
  assert.match(check(24).live, /建造 20% · 9.6s/);
  assert.match(check(120).live, /产线空闲/);
  assert(Math.abs(check(24).progress - 0.2) < 1e-6);
  const flak = unitInfo(g, side, { ...unit(g, 'human', 'flak'), cd: 3, resin: 17 });
  assert.match(flak.title, /双炮轮射/);
  assert.match(flak.live, /黏液减速 1.7s.*装填 0.3s/);
  assert.match(flak.detail, /移速 1.98.*对空 8.5 格 · 伤害 22 · 穿甲 1/);
  assert.equal(flak.alarm, true);
  const lance = unit(g, 'array', 'lance');
  const active = unitInfo(g, side, { ...lance, sources: [1, 2], relays: [0, 3] });
  assert.match(active.live, /中继增程/);
  assert.equal(active.reach, unitInfo(g, side, lance).reach + 3);
  assert.equal(unitInfo(g, side, { ...lance, silent: true }).reach, 0);
  const tank = { ...unit(g, 'shell', 'tank'), siege: true };
  const gun = unitInfo(g, side, tank);
  assert.match(gun.detail, /溅射 · 有友伤/);
  assert.equal(gun.reach, 9.5);
  assert.equal(unitInfo(g, side, { ...tank, vacant: true }).reach, 0);
});
test('fire lanes use the real launch layer, blind zone and anti-air weapon', () => {
  const gameWithWall = { ...game(), clear: () => false };
  const origin = { x: 42, y: 27 };
  const at = (f, k) => ({ ...unit(gameWithWall, f, k), ...origin });
  const idx = origin.x + W * origin.y;
  const gun = at('human', 'mortar');
  const mask = fireTiles(gameWithWall, gun, 7.8);
  assert.equal(mask[idx + 3], 0);
  assert.equal(mask[idx + 4], 255);
  assert.equal(mask[idx + 8], 0);
  assert.equal(fireTiles(gameWithWall, at('human', 'gunship'), 5.1)[idx + 5], 255);
  assert.equal(fireTiles(gameWithWall, at('array', 'driver'), 7.25)[idx + 5], 0);
  for (const [f, k, r] of [
    ['human', 'flak', 8.5],
    ['shell', 'urchin', 8.1],
    ['array', 'kite', 6.7],
  ]) {
    const u = at(f, k);
    assert.equal(unitInfo(gameWithWall, side, u).airReach, r);
    assert.equal(unitInfo(gameWithWall, { hidden: true }, u).airReach, 0);
    assert.equal(unitInfo(gameWithWall, side, { ...u, down: 7 }).airReach, 0);
    const air = fireTiles(gameWithWall, u, r, 'air');
    assert.equal(air[idx + Math.floor(r)], 255);
    assert.equal(air[idx + Math.ceil(r)], 0);
  }
  assert.equal(unitInfo(gameWithWall, side, gun).airReach, 0);
  const classic = engine(bytes);
  assert.doesNotMatch(unitInfo(classic, side, at('human', 'guard')).detail, /对建筑/);
});

test('one observer, direct and deployed fire distinguish terrain, blind zones and elevation', () => {
  const g = game(),
    gun = { ...unit(g, 'shell', 'tank'), x: 19, y: 18 };
  const eye = { ...unit(g, 'shell', 'guard'), x: 16, y: 17 };
  const target = { x: 15, y: 10 },
    i = target.x + W * target.y;
  const key = gun.x + W * gun.y;
  assert.equal(tileSight(g, eye, target).seen, true);
  assert.equal(sightTiles(g, eye)[i], 255);
  assert.equal(sightTiles(g, gun)[i], 0);
  assert(unitInfo(g, side, eye).stats.some(([label]) => label === '高地目视'));
  assert.equal(g.clear(gun, target), false);
  const direct = fireTiles(g, gun, 9.5);
  const mortar = fireTiles(g, { ...gun, siege: true }, 9.5);
  assert.equal(direct[i], 0);
  assert.equal(mortar[i], 255);
  assert.equal(direct[key + 1], 255);
  assert.equal(mortar[key + 2], 0);
  assert.equal(mortar[key + 3], 255);
  assert.equal(mortar[key + 10], 0);
  assert(!fireTiles(g, gun, 0).some(Boolean));
});
test('recent damage pauses with the tape and vanishes after a heal, gap, jump or POV change', () => {
  const damage = trails();
  const step = (hp, t, pov = -1, kind = 'guard') =>
    damage([{ id: 1, kind, hp, max: 100 }], t, pov).get(1).chip;
  assert.equal(step(100, 10), 1);
  assert.equal(step(75, 11), 1);
  step(75, 12);
  const chip = step(75, 13);
  assert(chip > 0.75 && chip < 1);
  assert.equal(step(75, 13), chip);
  assert.equal(step(80, 14), 0.8);
  assert.equal(step(50, 15), 0.8);
  assert.equal(step(49, 15, 0), 0.49);
  assert.equal(step(40, 13, 0), 0.4);
  assert.equal(step(39, 17, 0), 0.39);
  assert.equal(step(27, 18, 0, 'tank'), 0.27);
  damage([], 19, 0);
  assert.equal(step(19, 20, 0, 'tank'), 0.19);
});
