// All integration fixtures pay the same costs and wait through the same
// construction and training clocks as a live agent.
import assert from 'node:assert/strict';
import { W, H } from '../engine.js';

export const apron = (team) => ({
  op: 'build',
  kind: 'factory',
  x: team ? W - 13 : 12,
  y: team ? H - 22 : 21,
});
export function advance(game, ticks) {
  for (let i = 0; i < ticks; i++) game.step();
}
export function buildFactories(game, ...teams) {
  for (const team of teams) assert.equal(game.apply(team, apron(team)), 'ok');
  const factories = game.state().units.filter((u) => u.kind === 'factory');
  assert.equal(factories.length, teams.length);
  const clock = Math.max(...factories.map((u) => game.catalog[u.faction].factory.time));
  advance(game, clock);
  const ready = game.state().units.filter((u) => u.kind === 'factory' && !u.build);
  assert.equal(ready.length, teams.length);
  return ready;
}
export function muster(game, ...orders) {
  const teams = orders.flatMap((list, team) => (list.length ? [team] : []));
  for (const f of buildFactories(game, ...teams)) {
    for (const kind of orders[f.team])
      assert.equal(game.apply(f.team, { op: 'train', id: f.id, kind }), 'ok');
  }
  const end = game.state().tick + 500;
  for (;;) {
    const { units, tick } = game.state();
    if (
      teams.every((team) =>
        orders[team].every(
          (kind) =>
            units.filter((u) => u.team === team && u.kind === kind).length ===
            orders[team].filter((v) => v === kind).length,
        ),
      )
    )
      return units;
    assert(tick < end, 'training blocked');
    game.step();
  }
}
