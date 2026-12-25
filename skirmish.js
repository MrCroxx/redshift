// The observer may bookmark a meeting only if all three teams actually
// fired into the same area. Kills, map centre and spawn order are irrelevant.
export function skirmishes() {
  let recent = [],
    best = 0,
    mark;
  const active = new Set();
  const sites = [];
  return {
    advance(frame) {
      for (const u of frame.units) {
        if (u.build && u.kind === 'hq' && !active.has(u.id)) {
          active.add(u.id);
          sites.push({ tick: frame.tick, id: u.id, team: u.team, x: u.x, y: u.y });
        }
      }
      if (!frame.shots.length) return;
      recent = recent.filter((p) => frame.tick - p.tick < 30);
      for (const s of frame.shots)
        recent.push({ x: (s.x + s.bx) / 2, y: (s.y + s.by) / 2, team: s.team, tick: frame.tick });
      for (const shot of recent.slice(-frame.shots.length)) {
        const local = recent.filter((p) => Math.hypot(p.x - shot.x, p.y - shot.y) < 9.5);
        const count = [0, 0, 0];
        for (const p of local) count[p.team]++;
        if (!Math.min(...count)) continue;
        const score = local.length + Math.min(...count) * 4;
        if (score > best) {
          best = score;
          mark = { tick: local[0].tick, end: frame.tick, x: shot.x, y: shot.y, volleys: count };
        }
      }
    },
    summary() {
      return { crossfire: mark, expansion: sites[0] };
    },
  };
}
