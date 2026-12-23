// Rates and ranges are gameplay tuning in map tiles. All positions in reports
// are fixed cell centres. Never send a tracking ID or an independently jittered
// coordinate: repeated samples of a stationary contact must not defeat masking.
export const passive = { hq: 13, factory: 0, mine: 9, turret: 10, truck: 0, guard: 10, tank: 8, drone: 0 };
export const sweep = 14;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const weight = { guard: 1, truck: 2, tank: 3, drone: 1 };
const signalRange = [0, 0.62, 0.83, 1];
export function signals(team, frame, previous, fog, width, history) {
  const { tick, units } = frame,
    reports = new Map();
  const own = units.filter((u) => u.team === team && !u.down && !u.build);
  const listeners = own.filter((u) => passive[u.kind]);
  const illuminated = (point) => fog[Math.round(point.x) + width * Math.round(point.y)] === 2;
  const prior = new Map(previous.units.map((u) => [u.id, u]));
  // Packets sharing an area are combined before delivery. A heavy response
  // might be a convoy. No hidden actor count, order or per-source identifier.
  function report(u, channel, quality, band = null) {
    const step = quality === 'class' ? 2 : 4;
    const x = Math.floor((u.x + 0.5) / step) * step + (step - 1) / 2;
    const y = Math.floor((u.y + 0.5) / step) * step + (step - 1) / 2;
    const key = channel + ':' + x + ':' + y;
    const old = reports.get(key);
    if (old) {
      if (quality === 'class' && old.band !== band) old.band = 'mixed';
      if (quality === 'size' && old.quality !== 'class') {
        old.quality = 'size';
        old.band = old.band === 'heavy' || band === 'heavy' ? 'heavy' : 'light';
      }
      return;
    }
    reports.set(key, { channel, quality, band, x, y, radius: step === 2 ? 1.5 : 3, at: tick });
  }
  for (const u of units) {
    if (u.team === team || u.down || !weight[u.kind] || illuminated(u)) continue;
    if (u.pulse && own.some((v) => dist(v, u) <= 20)) report(u, 'emission', 'presence');
    if (own.some((v) => v.pulse && dist(v, u) <= sweep)) {
      report(u, 'scan', 'class', u.kind === 'drone' ? 'air' : u.kind === 'guard' ? 'foot' : 'vehicle');
      continue;
    }
    if (tick % 20 !== 0 || u.silent) continue;
    const before = prior.get(u.id);
    const decoy = u.kind === 'drone' && u.mimic;
    if (!decoy && (u.kind === 'drone' || !before || dist(u, before) < 0.05)) continue;
    const mass = decoy ? 3 : weight[u.kind];
    const hits = listeners.filter((v) => dist(v, u) <= passive[v.kind] * signalRange[mass]);
    if (!hits.length) continue;
    const resolved = hits.some((v) => hits.some((w) => dist(v, w) >= 3));
    report(u, 'ground', resolved ? 'size' : 'presence', resolved ? (mass === 3 ? 'heavy' : 'light') : null);
  }
  // Memory belongs to the recipient. Do not delete stale reports in response
  // to hidden deaths, stopping or a hidden unit changing its mode.
  const result = [...reports.values()];
  const cell = (p) => Math.floor((p.x + 0.5) / 4) + ',' + Math.floor((p.y + 0.5) / 4);
  const fresh = new Set(result.map(cell));
  for (const c of history) {
    if (tick - c.at >= 40 || fresh.has(cell(c))) continue;
    result.push({ ...c, radius: (c.quality === 'class' ? 1.5 : 3) + (tick - c.at) * 0.21 });
  }
  return result.sort((a, b) => b.at - a.at || a.x - b.x || a.y - b.y || a.channel.localeCompare(b.channel));
}
