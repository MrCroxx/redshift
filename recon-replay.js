// A counter is credited only on acceptance of an order matching a
// current, non-anonymous report. No controller name, winner, scripted
// timestamp or opposing queue is used to infer an intention.
import { airfield, branches, fighter, flying, kinds, mobile } from './roster.js';

export const overviewChapters = ['signature', 'discovery', 'response', 'airbattle'];
const spot = ({ x, y }) => ({ x, y });
const point = (team, tick, where) => ({ team, tick, ...spot(where) });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const optical = (r) =>
  r.level !== 'clue' &&
  Number.isInteger(r.side) &&
  (r.source === 'sight' || r.source === 'formation') &&
  !!r.kind;
const key = (team, r) =>
  [team, r.type, r.side, r.kind, r.source, r.since, ...(mobile(r.kind) ? [] : [r.x, r.y])].join('/');

// Recover the first frame in this run of real observations even if there
// was no accepted order on that frame. A moving target may have moved.
// Two simultaneous foundations in the same sector stay distinct.
export function discoveries() {
  const first = new Map();
  return {
    reset() {
      first.clear();
    },
    observe(view) {
      for (const w of view.outlook || []) {
        if (w.at !== view.tick || !optical(w)) continue;
        const k = key(view.team, w);
        if (!first.has(k)) first.set(k, point(view.team, view.tick, w));
      }
    },
    at(team, w) {
      return first.get(key(team, w)) ?? point(team, w.at, w);
    },
  };
}

const mobileAA = { human: 'flak', shell: 'urchin', array: 'kite' };
export function receipt(view, order, observations) {
  const { team, tick, outlook, faction } = view;
  if (!outlook?.length) return;
  const { op, kind, id, intent } = order;
  const b = branches[faction];
  const builds = op === 'build',
    move = op === 'push' || op === 'move';
  let type;
  if (builds) {
    if (kind === b.battery && intent === 'cover-air') type = 'flight';
    if (kind === b.airfield && intent === 'flank-yard') type = 'artillery';
    if (kind === b.arsenal && intent === 'counter-siege') type = 'defence';
    if (kind === 'turret' && intent === 'fortify') type = 'pressure';
  } else if (op === 'train' && intent === 'counter' && kind === mobileAA[faction]) type = 'flight';
  else if (move && intent === 'cut-expansion') type = 'expansion';
  else if (move && intent === 'punish-lab') type = 'research';
  if (!type) return;
  const unit = view.own.find((u) => u.id === id && u.team === team);
  if (!unit || unit.down || unit.vacant || unit.build) return;
  if (builds ? unit.kind !== 'truck' : move ? !fighter(unit.kind) : unit.kind !== 'factory') return;
  const p = op === 'train' ? unit : order;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
  const report = outlook.find(
    (r) =>
      r.type === type &&
      optical(r) &&
      r.side !== team &&
      r.at <= tick &&
      tick < r.until &&
      (!move || distance(p, r) <= 14),
  );
  if (!report) return;
  const evidence = observations?.at(team, report) ?? point(team, report.at, report);
  return { op, team, tick, id, ...spot(p), ...(!move && { kind }), report, evidence };
}

// Read completion from the same side's current snapshot. A worker may
// be reassigned to an identical building at a different location.
export function receiptStatus(item, view) {
  if (item.op !== 'build') return item.op === 'train' ? '已排产' : '已下令';
  const site = view.own.find((u) => u.kind === item.kind && u.x === item.x && u.y === item.y);
  if (site) return site.build ? '施工中' : '已建成';
  const builder = view.own.find((u) => u.id === item.id);
  if (
    view.tick === item.tick ||
    (builder?.blueprint === item.kind && builder.gx === item.x && builder.gy === item.y)
  )
    return '已派工';
  return '现场无建筑';
}

const signatureSources = ['spectrum', 'work', 'wake', 'echo'];
export function signature(view) {
  const list = view.outlook ?? [];
  return list.find(
    (r) =>
      r.at === view.tick && r.level === 'clue' && r.side === null && signatureSources.includes(r.source),
  );
}

const airborne = (k) => flying(k) && fighter(k);
const bombers = new Set(Object.values(branches).map((b) => b.bomber));

// An engagement takes place around the aircraft, not anywhere on the
// same tick. Reward flak, escorts and ground support within the shot.
function airAction(where, kind, target, units, shots) {
  const close = (p) =>
    Math.abs(p.x - where.x) < 7 && Math.abs(p.y - where.y) < 7 && distance(p, where) < 7;
  let air = 0,
    ground = 0;
  for (const u of units) {
    if (u.down || !close(u) || !fighter(u.kind)) continue;
    if (flying(u.kind)) air++;
    else ground++;
  }
  const volleys = shots.filter((s) => close(s) || close({ x: s.bx, y: s.by })).length;
  return (
    Number(airborne(target)) * 32 +
    Number(bombers.has(kind)) * 16 +
    Math.min(air, 7) * 9 +
    Math.min(ground, 12) * 2 +
    Math.min(volleys, 6) * 5
  );
}
export function reconReplay({ team, topic } = {}) {
  const reports = discoveries(),
    launch = new Set();
  const clips = {};
  let best = -1,
    volley = -1,
    signal = -1;
  const importance = {
    flight: 50,
    pressure: 22,
    expansion: 25,
    research: 21,
    defence: 27,
    artillery: 30,
  };
  const follow = (t) => team == null || team === t;
  function orders(views, batch) {
    for (const v of views) {
      if (!follow(v.team)) continue;
      reports.observe(v);
      const s = signature(v);
      if (!s) continue;
      const verify = batch.some(
        ([t, c]) => t === v.team && c.intent === 'verify-site' && c.op === 'move' && distance(c, s) < 5,
      );
      const rank = Number(verify) * 80 + (importance[s.type] ?? 10);
      if (rank > signal) {
        signal = rank;
        clips.signature = point(v.team, v.tick, s);
      }
    }
    for (const [t, cmd] of batch) {
      if (!follow(t)) continue;
      const a = receipt(views[t], cmd, reports);
      if (!a) continue;
      const w = a.report;
      const early = airfield(w.kind) && !launch.has(w.side);
      // A review can emphasise one subject, but only an actual accepted
      // counter can become the paired discovery and response chapters.
      const rank =
        Number(topic === w.type) * 100 +
        importance[w.type] +
        Number(a.op === 'build') * 8 +
        Number(early) * 12;
      if (rank > best) {
        best = rank;
        clips.discovery = a.evidence;
        clips.response = point(t, a.tick, a);
      }
    }
  }
  function advance(previous, frame, events) {
    for (const e of events) if (e.type === 'trained' && airborne(e.kind)) launch.add(e.team);
    for (const shot of frame.shots) {
      if (!airborne(kinds[shot.k])) continue;
      const target = previous.units.find((u) => u.id === shot.target);
      if (!target) continue;
      const where = { x: (shot.x + shot.bx) / 2, y: (shot.y + shot.by) / 2 };
      const rank = airAction(where, kinds[shot.k], target.kind, previous.units, frame.shots);
      if (rank <= volley) continue;
      volley = rank;
      clips.airbattle = { tick: frame.tick, ...where };
    }
  }
  return { orders, advance, clips };
}
