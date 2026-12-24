// Run locally against a trusted, frozen policy on today's identical Wasm core.
// Keep version-specific policy code out of the measurement and the opponent.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { engine, HZ, INTERVAL } from '../engine.js';
import { createPolicy } from '../agents/policy.js';

const arg = process.argv[2];
if (!arg) throw Error('Usage: node tests/scrimmage.mjs --macro-only | path/to/reference.mjs');
async function loadReference(file) {
  if (file === '--macro-only') return (style) => createPolicy(style, { micro: false });
  const reference = await import(pathToFileURL(resolve(file)));
  return reference.createPolicy ?? ((style) => (view) => reference.policy(view, style));
}
const opponent = await loadReference(arg);
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const game = engine(Buffer.from(html.match(/id="core">([^<]+)/)[1], 'base64'));
const styles = ['foundry', 'vanguard'];
const radius = { guard: 0.405, tank: 0.68, truck: 0.56 };
const stats = ['current', arg === '--macro-only' ? 'macro-only' : 'reference'].map((version) => ({
  version,
  wins: 0,
  orders: 0,
  rejected: 0,
  moving: 0,
  stalled: 0,
  longest: 0,
  critical: 0,
  survived: 0,
}));

// This is a proxy for blocking. Being stationary to shoot, reload, deploy
// or finish a move is not sufficient evidence of a traffic jam.
function measure() {
  const fired = new Set(),
    streak = new Map(),
    injured = new Map();
  let prior = new Map();
  function sample({ tick, units }, current) {
    const now = new Map(units.map((u) => [u.id, u]));
    for (const [id, wound] of injured) {
      if (tick !== wound.tick + 3 * HZ) continue;
      wound.side.critical++;
      if (now.has(id) && !now.get(id).down) wound.side.survived++;
    }
    for (const u of units) {
      const p = prior.get(u.id),
        side = stats[u.team === current ? 0 : 1];
      if (!p || u.down || !['guard', 'tank'].includes(u.kind)) {
        streak.delete(u.id);
        continue;
      }
      if (u.hp < p.hp && u.hp <= u.max / 3 && !injured.has(u.id)) injured.set(u.id, { tick, side });
      const moving = ['push', 'move', 'focus'].includes(u.order);
      if (moving) side.moving++;
      const dx = u.gx - u.x,
        dy = u.gy - u.y;
      const blocked =
        moving &&
        !u.siege &&
        !u.deploy &&
        !u.cd &&
        p.cd <= INTERVAL &&
        !fired.has(u.id) &&
        Math.hypot(p.x - u.x, p.y - u.y) < 0.5 &&
        Math.hypot(dx, dy) > 1.2 &&
        units.some(
          (v) =>
            v.team === u.team &&
            v.id !== u.id &&
            radius[v.kind] &&
            (v.x - u.x) * dx + (v.y - u.y) * dy > 0 &&
            Math.hypot(v.x - u.x, v.y - u.y) < radius[u.kind] + radius[v.kind] + 0.66,
        );
      if (!blocked) {
        streak.delete(u.id);
        continue;
      }
      side.stalled++;
      const n = (streak.get(u.id) || 0) + 1;
      streak.set(u.id, n);
      side.longest = Math.max(n, side.longest);
    }
    prior = now;
    fired.clear();
  }
  function shots(units, events) {
    for (const s of events) {
      const u = units.find((v) => v.team === s.team && v.x === s.x && v.y === s.y && v.kind !== 'drone');
      if (u) fired.add(u.id);
    }
  }
  return { sample, shots };
}

function play(ours, theirs, current, delay) {
  game.reset();
  const roles = current ? [theirs, ours] : [ours, theirs];
  const players = roles.map((style, t) => (t === current ? createPolicy : opponent)(style));
  const meter = measure();
  let frame = game.state(),
    replies = [[], []];
  while (frame.result < 0) {
    if (frame.tick % INTERVAL === 0) {
      meter.sample(frame, current);
      const commands = players.map((decide, t) => {
        const orders = decide(game.observe(t, frame, replies[t]));
        if (orders.length > 64) throw Error('Too many orders');
        // Apply the same perturbation to each side at its usual opening.
        const start = roles[t] === 'foundry' ? 24 * HZ : 11 * HZ;
        if (frame.tick < start || frame.tick >= start + delay * HZ) return orders;
        return orders.filter((a) => a.op !== 'push');
      });
      ({ replies } = game.resolve(frame, commands));
      for (const [t, statuses] of replies.entries()) {
        const side = stats[t === current ? 0 : 1];
        side.orders += statuses.length;
        side.rejected += statuses.filter((s) => s !== 'ok').length;
      }
    }
    const before = frame.units;
    game.step();
    frame = game.state();
    meter.shots(before, frame.shots);
  }
  if (frame.result === 2) return 'D';
  const won = frame.result === current;
  stats[won ? 0 : 1].wins++;
  return won ? 'W' : 'L';
}

let games = 0;
for (let delay = 0; delay <= 8; delay++) {
  const results = [];
  for (const ours of styles)
    for (const theirs of styles) for (const team of [0, 1]) results.push(play(ours, theirs, team, delay));
  games += results.length;
  console.log('delay', delay, 's', results.join(' '));
}
console.log(JSON.stringify({ games, draws: games - stats[0].wins - stats[1].wins, stats }, null, 2));
