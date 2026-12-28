import { HZ } from './engine.js';
import { kinds, mobile, industry } from './roster.js';

// The observer may bookmark a meeting only if all three teams actually
// fired into the same area. Kills, map centre and spawn order are irrelevant.
export function skirmishes(triple = true) {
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
      if (!triple || !frame.shots.length) return;
      recent = recent.filter((p) => frame.tick - p.tick < 30);
      for (const s of frame.shots)
        recent.push({
          x: (s.x + s.bx) / 2,
          y: (s.y + s.by) / 2,
          team: s.team,
          tick: frame.tick,
          unit: mobile(kinds[s.k]) ? s.source : 0,
        });
      for (const shot of recent.slice(-frame.shots.length)) {
        const local = recent.filter((p) => Math.hypot(p.x - shot.x, p.y - shot.y) < 9.5);
        const count = [0, 0, 0];
        for (const p of local) count[p.team]++;
        if (!Math.min(...count)) continue;
        // The harmonic mean rewards sustained fire from all three sides.
        // One burst weapon cannot outweigh a balanced exchange on its own.
        const strength = 3 / (1 / count[0] + 1 / count[1] + 1 / count[2]);
        // Prefer several independent attackers over a lone roof gun
        // returning fire after its entire force has already fallen.
        const active = local.filter((p) => p.unit);
        const armies = new Set(active.map((p) => p.team)).size;
        const shooters = new Set(active.map((p) => p.unit)).size;
        const score = strength + Math.min(9, shooters) * 0.29 + (armies === 3 ? 2.35 : 0);
        if (score > best) {
          best = score;
          // Give each side equal weight in the centre, regardless of
          // cooldown. The trigger shot may come from the edge of the fight.
          const centre = (axis) => local.reduce((sum, p) => sum + p[axis] / count[p.team], 0) / 3;
          mark = { tick: local[0].tick, end: frame.tick, x: centre('x'), y: centre('y'), volleys: count };
        }
      }
    },
    summary() {
      return { crossfire: mark, expansion, rebuild };
    },
  };
}

// Award a construction chapter only to a real, completed production line.
// Remember its original docking side for the spectator's camera. No site
// positions or future events are inserted into the agent observation.
export const siteChapters = { human: 'construction', shell: 'growth', array: 'unfold' };
export function siteReplay() {
  const queue = new Map(),
    clips = {};
  function advance(frame) {
    for (const u of frame.units) {
      if (u.kind !== 'factory') continue;
      const key = siteChapters[u.faction];
      if (clips[key]) continue;
      const pending = queue.get(u.id);
      if (!pending) {
        if (!u.builder || u.build !== u.duration) continue;
        const w = frame.units.find((v) => v.id === u.builder && v.site === u.id && v.team === u.team);
        if (w)
          queue.set(u.id, {
            id: u.id,
            team: u.team,
            tick: frame.tick,
            x: u.x,
            y: u.y,
            worker: w.id,
            dx: w.x - u.x,
            dy: w.y - u.y,
          });
      } else if (!u.build) {
        clips[key] = { ...pending, end: frame.tick };
      }
    }
  }
  return { advance, clips };
}

// Only the replay director receives these receipts. A paid order can still
// be cancelled or block indefinitely, so never predict a future release.
export const lineChapters = { human: 'dispatch', shell: 'brood', array: 'linkup' };
export function productionReplay() {
  const clips = {},
    pairs = new Map(),
    uplinks = new Map();
  function advance(previous, frame, events) {
    const { tick, units } = frame;
    if (!clips.linkup) {
      for (const v of units) {
        if (v.kind !== 'truck' || !v.link || v.sources[0] !== v.link) continue;
        const f = units.find((u) => u.id === v.link && u.kind === 'factory' && u.team === v.team);
        if (!f?.left || f.blocked) continue;
        const old = previous.units.find((u) => u.id === f.id);
        if (!old || tick % 3 || old.left - f.left <= 1 + Number(!!f.expedited)) continue;
        // Follow one actual worker for the entire approach. Two simultaneous
        // sockets must not keep resetting one another's timer.
        let run = uplinks.get(v.id);
        if (!run || run.clip.id !== f.id || tick - run.last > 3) {
          const clip = { ...gate(f, tick), worker: v.id, dx: v.x - f.x, dy: v.y - f.y };
          run = { clip, last: tick };
          uplinks.set(v.id, run);
        }
        run.last = tick;
        if (tick - run.clip.tick >= 12) {
          clips.linkup = { ...run.clip, end: tick + 15 };
          break;
        }
      }
    }
    // A cancelled second egg cannot earn a chapter if an unrelated
    // replacement of the same type later comes out of that mouth.
    for (const [id, pair] of pairs) {
      const f = units.find((u) => u.id === id);
      if (!f || tick - pair.tick > 12 * HZ) pairs.delete(id);
      else if (f.brood?.right !== pair.right) {
        const prev = previous.units.find((u) => u.id === id);
        if (f.queue[0] !== pair.second || f.left > prev.left) pairs.delete(id);
      }
    }
    for (const e of events) {
      if (e.type !== 'trained' || e.kind === 'truck') continue;
      const f = previous.units.find((v) => v.id === e.producer && v.kind === 'factory');
      if (!f || !units.some((v) => v.id === f.id)) continue;
      if (f.faction === 'human' && ['tank', 'flak', 'breaker'].includes(e.kind)) {
        if (!clips.dispatch || (e.kind === 'tank' && clips.dispatch.kind !== 'tank'))
          clips.dispatch = { ...gate(f, tick), kind: e.kind, unit: e.id, end: tick + 19 };
      }
      if (!f.brood || clips.brood) continue;
      const prior = pairs.get(f.id);
      if (prior && f.brood.right !== prior.right && e.kind === prior.second)
        clips.brood = { ...prior, other: e.id, end: tick };
      pairs.delete(f.id);
      if (f.brood.work > 0 && f.queue[1])
        pairs.set(f.id, {
          ...gate(f, tick),
          unit: e.id,
          kind: e.kind,
          second: f.queue[1],
          right: f.brood.right,
          work: f.brood.work,
        });
    }
  }
  function gate(f, tick) {
    return { tick, id: f.id, team: f.team, x: f.x, y: f.y, dx: Math.cos(f.face), dy: Math.sin(f.face) };
  }
  return { advance, clips };
}

// Chapters are receipts from the recorded game. Neither a chosen policy
// nor a production order is evidence that an attack actually took place.
export const strategyChapters = ['mobilize', 'incursion', 'research', 'advanced'];
export function strategyReplay() {
  const clips = {};
  function advance(previous, frame, events = []) {
    const { tick, shots, units } = frame;
    if (!clips.research) {
      const project = events.find((e) => e.type === 'researched');
      if (project)
        clips.research = { tick, id: project.id, team: project.team, x: project.x, y: project.y };
    }
    if (!clips.mobilize) {
      const line = units.find((u) => u.expedited && u.kind === 'factory');
      if (line)
        clips.mobilize = {
          tick,
          id: line.id,
          team: line.team,
          x: line.x,
          y: line.y,
          kind: line.queue[0],
        };
    }
    for (const shot of shots) {
      if (clips.advanced && clips.incursion) break;
      const kind = kinds[shot.k];
      if (!mobile(kind)) continue;
      const item = {
        tick,
        id: shot.source,
        team: shot.team,
        kind,
        target: shot.target,
        x: (shot.x + shot.bx) / 2,
        y: (shot.y + shot.by) / 2,
        span: Math.hypot(shot.x - shot.bx, shot.y - shot.by),
      };
      if (!clips.advanced && Object.values(industry).some((tree) => tree.apex === kind))
        clips.advanced = item;
      if (!clips.incursion) {
        const target = previous.units.find((u) => u.id === shot.target);
        if (!target || target.team === shot.team) continue;
        const home = previous.units.find(
          (u) =>
            u.kind === 'hq' &&
            !u.build &&
            u.team === target.team &&
            Math.hypot(u.x - shot.bx, u.y - shot.by) <= 8,
        );
        if (home) clips.incursion = { ...item, base: home.id };
      }
    }
  }
  return { advance, clips };
}
