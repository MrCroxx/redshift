// All integration fixtures pay the same costs and wait through the same
// construction and training clocks as a live agent.
import assert from 'node:assert/strict';
import { W, H } from '../engine.js';

export const apron = (team, game) => ({
  id:
    game
      ?.state()
      .units.filter((u) => u.kind === 'truck' && u.team === team)
      .at(-1).id ?? 7 + team,
  op: 'build',
  kind: 'factory',
  x: team ? W - 13 : 12,
  y: team ? H - 22 : 21,
});
export function advance(game, ticks) {
  for (let i = 0; i < ticks; i++) game.step();
}
export function buildFactories(game, ...teams) {
  for (const team of teams) assert.equal(game.apply(team, apron(team, game)), 'ok');
  const deadline = game.state().tick + game.catalog.human.factory.time + 100;
  while (
    game.state().tick < deadline &&
    !teams.every((team) =>
      game.state().units.some((u) => u.team === team && u.kind === 'factory' && !u.build),
    )
  )
    game.step();
  advance(game, (10 - (game.state().tick % 10)) % 10);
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
