// Two public baseline policies. No access to the engine or to the other process.
export function policy({ team, tick, own, enemies, contacts, materials, precision }, style) {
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
  // Vanguard broadcasts a false heavy contact on the opposite flank.
  for (const d of of('drone')) {
    const mirror = (x, y) => (team ? { x: 47 - x, y: 29 - y } : { x, y });
    if (tick === 0) send(d, 'move', heavy ? mirror(13, 13) : mirror(30, 5));
    if (!heavy && tick === 70) send(d, 'mimic');
    const echo = contacts.find(
      (c) => c.at === tick && c.channel === 'ground' && Math.hypot(c.x - d.x, c.y - d.y) < 14,
    );
    if (heavy && echo && !d.recovery) send(d, 'scan');
    const vehicle = contacts.find((c) => c.at === tick && c.channel === 'scan' && c.band === 'vehicle');
    if (heavy && vehicle) send(d, 'move', { x: vehicle.x, y: vehicle.y });
  }
  // Commit two starting vehicles to a back road. No hidden enemy lookups.
  const flank =
    !heavy && tick <= 200
      ? of('tank')
          .filter((u) => !u.down)
          .slice(0, 2)
      : [];
  for (const [i, u] of flank.entries()) {
    const via = (x, y) => (team ? { x, y } : { x: 47 - x, y: 29 - y });
    if (tick === 0) send(u, 'move', via(25 - 1.85 * i, 4.55 + 0.96 * i));
    if (tick === 90) {
      send(u, 'silent');
      send(u, 'move', via(7, 7 + 1.59 * i));
    }
    if (tick === 200) {
      send(u, 'normal');
      send(u, 'push', via(4, 10));
    }
  }
  const wreck = of('tank').find((u) => u.down && Math.hypot(u.x - base.x, u.y - base.y) < 10);
  if (wreck && trucks.length && !trucks.some((u) => u.order === 'repair'))
    send(trucks[0], 'repair', { target: wreck.id });
  if (tick >= push && !danger) {
    for (const u of force) if (!flank.includes(u) && u.order === 'idle' && !u.siege) send(u, 'push', dest);
  }
  if (danger)
    for (const u of force)
      if (!flank.includes(u) && u.order === 'idle')
        send(u, 'push', { x: base.x + (team ? -4 : 4), y: base.y });
  return out;
}
