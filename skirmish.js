// The observer may bookmark a meeting only if all three teams actually
// fired into the same area. Kills, map centre and spawn order are irrelevant.
export function skirmishes() {
  let recent = [],
    best = 0,
    mark,
    expansion,
    rebuild,
    rescue = [];
  const sites = new Map();
  return {
    advance(frame) {
      for (const u of frame.units) {
        if (u.kind !== 'hq') continue;
        if (u.build && !sites.has(u.id)) {
          const site = { tick: frame.tick, id: u.id, team: u.team, x: u.x, y: u.y };
          // The countdown is cleared by a valid foundation. Read the
          // previous tick and wait for completion before offering this cut.
          const recovering = !!rescue[u.team];
          sites.set(u.id, { site, recovering });
          if (!recovering && frame.units.some((v) => v.kind === 'hq' && v.team === u.team && !v.build))
            expansion ??= site;
        }
        if (!u.build && !rebuild && sites.get(u.id)?.recovering)
          rebuild = { ...sites.get(u.id).site, end: frame.tick };
      }
      rescue = frame.rescue ?? [];
      if (!frame.shots.length) return;
      recent = recent.filter((p) => frame.tick - p.tick < 30);
      for (const s of frame.shots)
        recent.push({ x: (s.x + s.bx) / 2, y: (s.y + s.by) / 2, team: s.team, tick: frame.tick });
      for (const shot of recent.slice(-frame.shots.length)) {
        const local = recent.filter((p) => Math.hypot(p.x - shot.x, p.y - shot.y) < 9.5);
        const count = [0, 0, 0];
        for (const p of local) count[p.team]++;
        if (!Math.min(...count)) continue;
        // The harmonic mean rewards sustained fire from all three sides.
        // One burst weapon cannot outweigh a balanced exchange on its own.
        const score = 3 / (1 / count[0] + 1 / count[1] + 1 / count[2]);
        if (score > best) {
          best = score;
          mark = { tick: local[0].tick, end: frame.tick, x: shot.x, y: shot.y, volleys: count };
        }
      }
    },
    summary() {
      return { crossfire: mark, expansion, rebuild };
    },
  };
}
