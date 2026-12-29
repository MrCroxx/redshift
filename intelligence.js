// The strategic log consumes exactly the public decision packet. It can
// also be rebuilt by an external agent with no simulator or replay access.
// Entries describe evidence for a possibility, never an opponent's policy.
import { airfield, branches, fighter, flying, industry, mobile } from './roster.js';
import { sector } from './evidence.js';

export const hypotheses = {
  pressure: '地面集结',
  expansion: '外围扩张',
  flight: '航空部署',
  construction: '地基施工',
  artillery: '远程攻坚',
  defence: '阵地防御',
  research: '科技投入',
};
export const certainty = { clue: '线索', likely: '推测', observed: '目视' };
export const evidenceNames = {
  sight: '光学侦察',
  formation: '编队目视',
  spectrum: '频谱截收',
  work: '地层作业',
  echo: '视差回波',
  wake: '飞行尾流',
  scan: '主动扫描',
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const order = ['clue', 'likely', 'observed'];
const priority = {
  construction: 0,
  flight: 6,
  pressure: 5,
  artillery: 4,
  expansion: 3,
  defence: 2,
  research: 1,
};
const fresh = (u) => !u.down && !u.vacant && !u.constructing;
const places = Object.values(branches);
const arsenal = new Set(places.map((x) => x.arsenal));
const guns = new Set([...places.map((x) => x.siege), 'mortar', 'driver']);
const defences = new Set(['turret', 'bastion', 'snare', 'lens', ...places.map((x) => x.battery)]);
const labs = new Set(['lab', ...Object.values(industry).map((x) => x.site)]);
// Memory uses simulation time. An obscured demolition never prunes a
// building by magic. A scout returning to an empty foundation does.
export function scoutBook({ team, hz, map }) {
  const home = map.bases.map(([x, y]) => ({ x, y }));
  const cell = (u) => Math.round(u.x) + Math.round(u.y) * map.width;
  const notes = new Map(),
    movement = new Map();
  const sideOf = (u) => u.team ?? 1 - team;
  let last = -1;
  return function read({ tick, contacts, enemies, fog, active }) {
    if (tick < last) throw new RangeError('Rebuild the scouting log when rewinding');
    last = tick;
    const visible = enemies.filter((u) => fresh(u) || u.constructing);
    for (const [id, p] of movement) if (tick - p.at > 5 * hz) movement.delete(id);
    for (const [key, n] of notes) {
      const lost = n.side != null && active?.[n.side] === false;
      const cleared =
        n.kind &&
        !mobile(n.kind) &&
        fog[cell(n)] === 2 &&
        !visible.some((e) => sideOf(e) === n.side && e.kind === n.kind && cell(n) === cell(e));
      // A contact has no enduring identity. Only a fully inspected sector
      // invalidates it before its natural expiry.
      if (tick >= n.until || lost || cleared || (!n.kind && swept(n, fog))) notes.delete(key);
    }
    function swept(n, fog) {
      for (let y = Math.floor(n.y / 4) * 4; y < Math.min(map.height, Math.floor(n.y / 4) * 4 + 4); y++)
        for (let x = Math.floor(n.x / 4) * 4; x < Math.min(map.width, Math.floor(n.x / 4) * 4 + 4); x++)
          if (fog[y * map.width + x] !== 2) return false;
      return true;
    }
    function add(e, type, source, level, seconds, count) {
      const sight = source === 'sight' || source === 'formation';
      const side = sight ? sideOf(e) : null;
      const key =
        type + ':' + side + ':' + (sight && !mobile(e.kind) ? cell(e) : sight ? source : sector(e));
      const old = notes.get(key);
      const since = old && tick - old.at <= 2 * hz ? old.since : tick;
      const record = {
        type,
        level,
        source,
        side,
        since,
        at: tick,
        until: tick + seconds * hz,
        x: Math.round(e.x * 2) * 0.5,
        y: Math.round(e.y * 2) * 0.5,
        ...(sight ? { kind: e.kind } : { band: e.band }),
        ...(count > 1 && { count }),
      };
      if (old?.at === tick && order.indexOf(old.level) >= order.indexOf(level)) return;
      notes.set(key, record);
    }
    for (const c of contacts) {
      if (c.at !== tick || !c.band || c.band === 'mixed' || c.quality === 'presence') continue;
      // Never guess the owner of a sound in a three-way battle. Repeated
      // hits, including an air decoy, do not promote a clue to a sighting.
      if (c.band === 'flight' || (c.band === 'air' && ['wake', 'scan'].includes(c.channel)))
        add(c, 'flight', c.channel, 'clue', 10);
      else if (c.band === 'mining' || c.band === 'base') {
        if (home.every((h) => dist(h, c) > 9)) add(c, 'expansion', c.channel, 'clue', 14);
      } else if (c.band === 'foundation') add(c, 'construction', c.channel, 'clue', 12);
      else if (c.band === 'research') add(c, 'research', c.channel, 'clue', 14);
      else if (c.band === 'assembly' && tick < 125 * hz) add(c, 'pressure', c.channel, 'clue', 9);
    }
    for (let side = 0; side < home.length; side++) {
      if (side === team || active?.[side] === false) continue;
      const sight = visible.filter((e) => sideOf(e) === side);
      for (const e of sight) {
        const k = e.kind;
        if (airfield(k)) add(e, 'flight', 'sight', 'likely', 66);
        else if (flying(k) && fighter(k)) add(e, 'flight', 'sight', 'observed', 27);
        else if (k === 'hq' && dist(e, home[side]) > 6) add(e, 'expansion', 'sight', 'observed', 63);
        else if (arsenal.has(k)) add(e, 'artillery', 'sight', 'likely', 45);
        else if (guns.has(k) || e.siege) add(e, 'artillery', 'sight', 'observed', 27);
        else if (labs.has(k)) add(e, 'research', 'sight', 'observed', 39);
        else if (defences.has(k)) add(e, 'defence', 'sight', 'observed', 44);
      }
      // A lone scout, sparse decoy returns and distant groups cannot add
      // up to an attack column. Location and time constrain the inference.
      const line = sight.filter((e) => fighter(e.kind) && !flying(e.kind));
      for (const lead of line) {
        if (dist(lead, home[side]) < 10 || (tick > 135 * hz && dist(lead, home[team]) > 25)) continue;
        const group = line.filter((e) => dist(lead, e) < 10);
        const near = dist(lead, home[team]) < 23;
        // Troops gathering in front of an enemy base can be defending
        // their own ore. For a distant group, look for an actual advance
        // on our approach. A first contact at intermediate range is
        // already actionable when it has passed the enemy half.
        const march = group.filter((e) => {
          const p = movement.get(e.id);
          return p && dist(p, home[team]) - dist(e, home[team]) > 0.7;
        });
        const moving =
          (dist(lead, home[team]) < 30 && group.every((e) => !movement.has(e.id))) ||
          march.length >= 2 ||
          dist(lead, home[team]) < dist(lead, home[side]);
        if (group.length >= (near ? 2 : 3) && (near || moving)) {
          add(lead, 'pressure', 'formation', near ? 'observed' : 'likely', 15, group.length);
          break;
        }
      }
      for (const u of line) movement.set(u.id, { at: tick, x: u.x, y: u.y });
      const plants = sight.filter((e) => e.kind === 'factory');
      if (tick < 110 * hz && plants.length > 1)
        add(plants[0], 'pressure', 'formation', 'likely', 19, plants.length);
    }
    // Keep the strongest witness per opponent and hypothesis. Unattributed
    // clues are kept separately from named optical tracks.
    const best = new Map();
    for (const n of notes.values()) {
      const age = tick - n.at;
      const level = order[Math.max(0, order.indexOf(n.level) - Number(age * 2 > n.until - n.at))];
      const report = { ...n, level };
      const key = n.side + ':' + n.type;
      const old = best.get(key);
      if (
        !old ||
        order.indexOf(level) > order.indexOf(old.level) ||
        (level === old.level && n.at > old.at)
      )
        best.set(key, report);
    }
    return [...best.values()].sort(
      (a, b) =>
        order.indexOf(b.level) - order.indexOf(a.level) ||
        priority[b.type] - priority[a.type] ||
        b.at - a.at,
    );
  };
}
