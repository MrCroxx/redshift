import { flying, fighter, large } from '../roster.js';
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const combatant = (u) => fighter(u.kind) && !u.down && !u.vacant && !u.refit;
const centre = (lo, hi) => (lo + hi) / 2;

// Fit an *area* of fighting, not the length of the most recent tracer.
// Project the flank and depth on approximate screen axes. Extra headroom
// keeps the rear line below the HUD on a wide desktop or a tall handset.
export function framing(frame, intel, focus, event, aspect, homes) {
  const tick = intel?.tick ?? frame.tick;
  const all = intel ? [...intel.own, ...intel.enemies] : frame.units;
  const line = all.filter(combatant);
  const triple = homes.length === 3;
  const home = homes[intel?.team ?? 0];
  const point = { x: home[0], y: home[1] };
  let spot;
  if (intel) {
    const intruder = intel.enemies.find(combatant) ?? intel.enemies[0];
    const contact = intel.contacts.find((v) => tick - v.at <= 20);
    spot = intruder || contact;
    // Forward motion of our own army is observable. Hidden exchanges on
    // another front never affect this camera or the size of its footprint.
    if (!spot && line.length)
      spot = line.reduce((p, u) => (distance(point, u) > distance(point, p) ? u : p));
    spot ??= intel.own.find((u) => u.kind === 'hq') || intel.own[0] || point;
  } else if (event && (tick - event.tick <= 50 || event.holdUntil > tick)) spot = event;
  else if (line.length) {
    let best = -Infinity;
    for (const p of line) {
      let friends = 0,
        others = 0;
      for (const u of line) {
        const d = distance(p, u);
        if (d > 13) continue;
        if (p.team === u.team) friends += 1 - d / 17;
        else others += 1 - d / 15;
      }
      const score =
        Math.min(6, friends) +
        others * 2.8 -
        distance(p, focus) * 0.154 +
        Math.min(1.55, distance(p, point) * 0.046);
      if (score > best) {
        best = score;
        spot = p;
      }
    }
  }
  if (!spot) {
    const [x, y] = home;
    return { x: x + 2.5, y: y - (triple ? 1.7 : 2.4), width: Math.max(25, 16 * aspect) };
  }
  const nearby = line.filter((p) => distance(spot, p) < (triple ? 12.8 : 11.9));
  const teams = new Set(nearby.map((u) => u.team));
  const goal = [spot, ...nearby];
  // Include a firing base, local reserves and reinforcements about to
  // enter this theatre. Do not chase distant miners or lone air patrols.
  for (const u of all) {
    const d = distance(u, spot);
    if ((large(u) && d < 9.5) || (u.kind === 'turret' && d < 8.5) || (flying(u.kind) && d < 7.8))
      goal.push(u);
    else if (d < 15 && combatant(u) && u.order === 'push' && distance(spot, { x: u.gx, y: u.gy }) < 7.5)
      goal.push(u);
  }
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const yaw = 0.136,
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  for (const v of goal) {
    const x = v.x * c - v.y * s,
      y = v.x * s + v.y * c;
    const pad = large(v) ? 1.65 : 0.65;
    left = Math.min(left, x - pad);
    right = Math.max(right, x + pad);
    top = Math.min(top, y - pad);
    bottom = Math.max(bottom, y + pad);
  }
  const x = centre(left, right),
    y = centre(top, bottom);
  const centreBias = event && !intel && event.holdUntil > tick ? 0.44 : 0.18;
  const min = teams.size === 3 ? 34 : teams.size >= 2 ? 29 : 25.5;
  const width = Math.min(
    52,
    Math.max(min, right - left + 6, (bottom - top + 5.4) * aspect * 1.08, aspect * 15.2),
  );
  return {
    x: (x * c + y * s) * (1 - centreBias) + spot.x * centreBias,
    y: (y * c - x * s) * (1 - centreBias) + spot.y * centreBias - 0.49,
    width,
  };
}

// Keep a short window of actual exchanges. A distant rifle shot should
// not cut away from a sustained assault or a simultaneous 3-way engagement.
export function volleyDirector() {
  let recent = [],
    frame = -1;
  return (tick, shots, prior) => {
    if (frame > tick || tick - frame > 20) recent = [];
    frame = tick;
    recent = recent.filter((v) => tick - v.tick <= 19);
    for (const s of shots)
      recent.push({
        x: (s.x + s.bx) / 2,
        y: (s.y + s.by) / 2,
        tick,
        team: s.team,
        span: Math.hypot(s.x - s.bx, s.y - s.by),
      });
    if (!shots.length || prior?.holdUntil > tick) return prior;
    const hot = prior && tick - prior.tick < 24;
    let best,
      score = -Infinity;
    for (const p of recent.slice(-shots.length)) {
      const local = recent.filter((q) => distance(p, q) < 8.5);
      const persistent = hot && distance(p, prior) < 9;
      const sides = new Set(local.map((q) => q.team)).size;
      const merit = local.length + sides * 3 + (persistent ? 7 : 0);
      if (merit > score) {
        score = merit;
        const n = local.length;
        best = {
          ...p,
          x: local.reduce((a, q) => a + q.x, 0) / n,
          y: local.reduce((a, q) => a + q.y, 0) / n,
          score: merit - (persistent ? 7 : 0),
        };
      }
    }
    if (hot && distance(prior, best) > 9 && score < Math.max(9, (prior.score || 0) * 1.25)) return prior;
    return best;
  };
}
