// Two public baseline policies. No access to the engine or to the other process.
export function policy({ team, tick, own, enemies, materials, precision }, style) {
  const heavy = style === 'foundry',
    out = [];
  const send = (u, op, args = {}) => out.push({ id: u.id, op, ...args });
  const of = (k) => own.filter((u) => u.kind === k);
  const base = of('hq')[0],
    trucks = of('truck'),
    factories = of('factory');
  const dest = team ? { x: 6, y: 17 } : { x: 41, y: 12 };
  const force = own.filter((u) => ['tank', 'guard'].includes(u.kind) && !u.down);
  const push = heavy ? 240 : 110;
  const danger = enemies.some((e) => Math.hypot(e.x - base.x, e.y - base.y) < 9);
  if (!base.queue.length && trucks.length < 2) send(base, 'train', { kind: 'truck' });
  for (const f of factories)
    if (!f.build && f.queue.length === 0) {
      const tank =
        precision >= 5 &&
        materials >= 90 &&
        (heavy ? of('tank').length <= of('guard').length : of('guard').length > of('tank').length * 2);
      if (tank || materials >= 45) send(f, 'train', { kind: tank ? 'tank' : 'guard' });
    }
  if (!factories.length) send(base, 'build', { kind: 'factory', x: base.x, y: base.y + (team ? -4 : 4) });
  if (tick === 30) for (const d of of('drone')) send(d, 'move', { x: team ? 26 : 21, y: team ? 15 : 14 });
  const wreck = of('tank').find((u) => u.down && Math.hypot(u.x - base.x, u.y - base.y) < 10);
  if (wreck && trucks.length && !trucks.some((u) => u.order === 'repair'))
    send(trucks[0], 'repair', { target: wreck.id });
  if (tick >= push && !danger) {
    for (const u of force) if (u.order === 'idle' && !u.siege) send(u, 'push', dest);
  }
  if (danger)
    for (const u of force) if (u.order === 'idle') send(u, 'push', { x: base.x + (team ? -4 : 4), y: base.y });
  return out;
}
