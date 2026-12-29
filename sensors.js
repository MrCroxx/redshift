import { flying } from './roster.js';
import { receivers } from './signatures.js';
import { acoustics, channel, reception, signature } from './acoustics.js';
// Public receiver ranges in map tiles. A ground return is Doppler, not sight.
export const passive = {
  hq: 13,
  factory: 0,
  turret: 10,
  truck: 0,
  guard: 10,
  tank: 8,
  drone: 0,
  flak: 10,
  bulwark: 7,
  lance: 9,
  fan: 8,
  beacon: 14,
  prism: 12,
  outrider: 12,
  breaker: 8,
  skitter: 8,
  spitter: 7,
  needle: 15,
  arc: 9,
  bastion: 9,
  lens: 13,
  mortar: 7,
  urchin: 8,
  driver: 8,
  marksman: 10,
  ram: 7,
  howler: 8,
  leech: 7,
  slug: 8,
  aegis: 8,
  geyser: 8,
  dart: 11,
  fuse: 8,
  weaver: 14,
  obelisk: 9,
  tripod: 16,
  spectrum: 11,
  halo: 11,
  flakpost: 10,
  anemone: 8,
};
export const sweep = 14;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const weight = {
  guard: 1,
  truck: 2,
  tank: 3,
  drone: 1,
  flak: 2,
  listener: 2,
  bulwark: 3,
  augur: 1,
  fan: 2,
  lance: 3,
  warden: 2,
  pilot: 1,
  outrider: 2,
  breaker: 3,
  skitter: 1,
  spitter: 3,
  needle: 2,
  arc: 2,
  mortar: 3,
  gunship: 3,
  urchin: 2,
  borer: 3,
  kite: 1,
  driver: 3,
  picket: 1,
  falcon: 2,
  condor: 3,
  manta: 1,
  wasp: 2,
  medusa: 3,
  iris: 1,
  razor: 2,
  eclipse: 3,
  marksman: 1,
  ram: 3,
  tender: 2,
  howler: 3,
  leech: 1,
  slug: 2,
  aegis: 3,
  geyser: 3,
  dart: 1,
  fuse: 2,
  weaver: 2,
  obelisk: 3,
};
const movement = [null, signature.foot, signature.light, signature.heavy];
export function baseline(hits) {
  for (let i = 0; i < hits.length; i++)
    for (let j = i + 1; j < hits.length; j++) if (dist(hits[i], hits[j]) >= 3) return [hits[i], hits[j]];
  return null;
}
export const scanRadius = (u) => acoustics.scan[u.kind] || sweep;
export function radarRadius(u) {
  return u.station ? (u.kind === 'fan' ? 16 : 13) : passive[u.kind] || 0;
}

export function signals(team, frame, previous, fog, width, history, terrain = null, impulses = []) {
  const { tick, units } = frame,
    reports = new Map();
  const own = units.filter((u) => u.team === team && !u.down && !u.vacant && !u.build && !u.refit);
  const listeners = own.filter((u) => radarRadius(u) && !(terrain && u.silent));
  const pickups = terrain ? own.filter((u) => reception(u)) : [];
  const tech = frame.tech?.[team] ?? [];
  const filter = tech.includes('filter');
  const jammers = terrain
    ? units.filter((u) => u.team !== team && (u.kind === 'jammer' || u.kind === 'veil') && !u.build)
    : [];
  const baffles = terrain ? units.filter((u) => u.team !== team && u.kind === 'mantle' && !u.build) : [];
  const jammed = (p) => jammers.some((v) => v.team === p.team && dist(v, p) <= acoustics.jamming);
  const muffled = (p) => baffles.some((v) => v.team === p.team && dist(v, p) <= acoustics.damping);
  const detect = terrain ? receivers(own, tech, terrain, report) : null;
  const illuminated = (point) => fog[Math.round(point.x) + width * Math.round(point.y)] === 2;
  const prior = new Map(previous.units.map((u) => [u.id, u]));
  // Fixed nested cells prevent averaging repeated observations to recover
  // coordinates. Coalesce simultaneous returns BEFORE crossing the agent ABI.
  function report(u, channel, quality, band = null) {
    const step = quality === 'class' ? 2 : 4;
    const centre = (v, n) => {
      const lo = Math.floor((v + 0.5) / step) * step;
      return (lo + Math.min(n, lo + step) - 1) * 0.5;
    };
    const x = centre(u.x, width),
      y = centre(u.y, fog.length / width);
    const key = channel + ':' + x + ':' + y;
    const old = reports.get(key);
    if (old) {
      if (['signature', 'layer'].includes(quality) || ['signature', 'layer'].includes(old.quality)) {
        if (old.quality === 'presence' || quality === 'presence')
          Object.assign(old, { quality: 'presence', band: null });
        else if (old.band !== band) old.band = 'mixed';
      }
      if (quality === 'class' && old.band !== band) old.band = 'mixed';
      if (quality === 'size' && old.quality !== 'class') {
        old.quality = 'size';
        old.band = old.band === 'heavy' || band === 'heavy' ? 'heavy' : 'light';
      }
      return;
    }
    reports.set(key, { channel, quality, band, x, y, radius: step === 2 ? 1.5 : 3, at: tick });
  }
  function listen(source, mode, level, heavy, receivers = pickups) {
    const hits = receivers.filter(
      (v) => channel(v.kind) === mode && terrain.loss(mode, v, source) <= reception(v) * level,
    );
    if (!hits.length) return;
    const resolved = baseline(hits);
    report(
      source,
      mode === 'air' ? 'sound' : 'tremor',
      resolved ? 'size' : 'presence',
      resolved ? (heavy ? 'heavy' : 'light') : null,
    );
  }
  for (const u of units) {
    if (u.team === team || u.down || u.vacant || illuminated(u)) continue;
    if (
      (u.pulse || (['jammer', 'veil'].includes(u.kind) && !u.build)) &&
      own.some((v) => dist(v, u) <= acoustics.exposure)
    )
      report(u, 'emission', 'presence');
    const before = prior.get(u.id);
    const shielded = jammed(u),
      damped = muffled(u);
    if (detect) detect(u, before, shielded, damped);
    if (!weight[u.kind]) continue;
    const scanned = own.some((v) => v.pulse && dist(v, u) <= scanRadius(v));
    if (scanned) {
      if (shielded && filter) report(u, 'scan', 'layer', flying(u.kind) ? 'air' : 'ground');
      else if (shielded) report(u, 'scan', 'presence');
      else report(u, 'scan', 'class', flying(u.kind) ? 'air' : weight[u.kind] === 1 ? 'foot' : 'vehicle');
      if (!terrain) continue;
    }
    // The unshelled pilot has no motor or metal chassis. Only active
    // ranging and direct sight distinguish it from the ground clutter.
    if (u.kind === 'pilot') continue;
    const decoy = !filter && u.kind === 'drone' && u.mimic;
    const moving = before && dist(u, before) >= 0.05;
    const mass = decoy ? 3 : weight[u.kind];
    if (pickups.length && (!flying(u.kind) || decoy)) {
      const cutting = u.kind === 'truck' && u.order === 'mine' && u.work > 0 && u.cargo === 0;
      const source = decoy
        ? signature.mimic
        : cutting
          ? signature.cutting
          : !moving
            ? null
            : u.silent
              ? mass === 3
                ? signature.quiet
                : null
              : movement[mass];
      if (source?.air) listen(u, 'air', source.air * (damped ? 0.5 : 1), mass === 3);
      if (source?.seismic) listen(u, 'seismic', source.seismic * (damped ? 0.38 : 1), mass === 3);
    }
    if (scanned || tick % 20 !== 0 || u.silent || (!decoy && (flying(u.kind) || !moving))) continue;
    const hits = listeners.filter(
      (v) => dist(v, u) <= radarRadius(v) * movement[mass].ground && (!terrain || terrain.clear(v, u)),
    );
    if (!hits.length) continue;
    const resolved = !shielded && baseline(hits);
    report(
      u,
      'ground',
      resolved ? 'size' : 'presence',
      resolved ? (mass === 3 ? 'heavy' : 'light') : null,
    );
  }
  if (terrain)
    for (const p of impulses) {
      if ((p.receiver != null && p.receiver !== team) || p.team === team || illuminated(p)) continue;
      const heavy = [
        6, 8, 13, 24, 26, 29, 32, 33, 35, 37, 43, 46, 49, 51, 53, 56, 57, 61, 68, 69, 70,
      ].includes(p.k);
      const source =
        p.k === 33 || (p.k >= 41 && p.k <= 49)
          ? signature.aircraft
          : [8, 32, 53, 57].includes(p.k)
            ? signature.siege
            : heavy
              ? signature.cannon
              : signature.gun;
      listen(p, 'air', source.air, heavy, p.listeners);
      if (source.seismic) listen(p, 'seismic', source.seismic, true, p.listeners);
    }
  // A hidden death or a stop command cannot delete the recipient's memory.
  const result = [...reports.values()];
  const cell = (p) => Math.floor((p.x + 0.5) / 4) + ',' + Math.floor((p.y + 0.5) / 4);
  const fresh = new Set(result.map(cell));
  for (const c of history) {
    if (tick - c.at >= 40 || fresh.has(cell(c))) continue;
    result.push({ ...c, radius: (c.quality === 'class' ? 1.5 : 3) + (tick - c.at) * 0.21 });
  }
  return result.sort(
    (a, b) => b.at - a.at || a.x - b.x || a.y - b.y || a.channel.localeCompare(b.channel),
  );
}
