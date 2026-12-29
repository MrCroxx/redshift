// A controller may attach one optional explanation to any ordinary order.
// Treat even a local recording as untrusted. Do not put arbitrary agent
// strings, coordinates, private unit objects or HTML in the viewer.
import { W, H, HZ } from './engine.js';
import { kinds } from './roster.js';
import { hypotheses, certainty, evidenceNames } from './intelligence.js';
export const missions = {
  'watch-sky': '监视来袭航线',
  'withdraw-eye': '侦察撤离',
  'check-yard': '绕查生产区',
  'check-ore': '探查矿带',
  'verify-site': '核查信号',
  'second-bearing': '部署第二观测点',
};
export const reactions = {
  brace: '守住矿线',
  cover: '布置防空',
  intercept: '拦截空袭',
  outflank: '从空中绕袭',
  harass: '袭扰分矿',
  pressure: '抢攻研发区',
  breach: '转向攻坚',
  verify: '复核信号',
};
// A controller may choose any order. The viewer only captions a
// reaction when the recorded evidence supports that particular reading.
const responseType = {
  brace: 'pressure',
  cover: 'flight',
  intercept: 'flight',
  outflank: 'artillery',
  harass: 'expansion',
  pressure: 'research',
  breach: 'defence',
};
const bands = new Set(['flight', 'air', 'mining', 'base', 'foundation', 'research', 'assembly']);
// Only accept an annotation that could be a public observation. At
// playback time require an exact match in this side's decision packet.
function intelligence(raw, tick, outlook) {
  if (!raw) return;
  const { type, level, source, at, until, side, action, x, y, kind, band, count } = raw;
  const valid = (d, key) => typeof key === 'string' && Object.hasOwn(d, key);
  if (
    !valid(hypotheses, type) ||
    !valid(certainty, level) ||
    !valid(evidenceNames, source) ||
    !valid(reactions, action) ||
    !Number.isInteger(at) ||
    at < 0 ||
    at > tick ||
    !Number.isInteger(until) ||
    until <= tick ||
    until > at + 90 * HZ ||
    ![x, y].every((v) => typeof v === 'number' && Number.isInteger(v * 2)) ||
    x < 0 ||
    y < 0 ||
    x >= W ||
    y >= H
  )
    return;
  if (
    action === 'verify'
      ? level !== 'clue' || side !== null
      : level === 'clue' || responseType[action] !== type
  )
    return;
  const sight = source === 'sight' || source === 'formation';
  if (
    sight
      ? ![0, 1, 2].includes(side) || !kinds.includes(kind) || !kind || band != null
      : side !== null || level !== 'clue' || !bands.has(band) || kind != null || count != null
  )
    return;
  if (count != null && (!Number.isInteger(count) || count < 2 || count > 256)) return;
  const note = {
    type,
    level,
    source,
    at,
    until,
    side,
    x,
    y,
    ...(sight ? { kind } : { band }),
    ...(count && { count }),
  };
  if (outlook && !outlook.some((o) => Object.keys(note).every((k) => o[k] === note[k]))) return;
  return { ...note, action };
}

export const modes = {
  muster: '集结',
  secure: '抢占通道',
  advance: '推进',
  engage: '迎战',
  regroup: '重整',
  intercept: '拦截',
};
export const reasons = {
  escort: '等待重火力或更多护卫',
  reinforce: '等待后续部队到位',
  junction: '先占通往矿带的路口',
  commit: '沿既定方向推进',
  advantage: '附近可及时参战的兵力占优',
  replacements: '整队，等待增援',
  outmatched: '接战处兵力不足',
  asset: '保护生产或采集单位',
  deadline: '决胜时间所剩不多',
};
// External controllers may opt in, without making a strategy label
// visible in the opponent's observation or trusting arbitrary markup.
export const stances = {
  rush: '孤注快攻',
  recover: '止损补矿',
  screen: '守住矿线',
  expand: '抢开分矿',
  industry: '多矿生产',
  science: '投资研发',
  breakthrough: '进阶突破',
  balanced: '稳步推进',
};
export const signals = {
  column: '敌军逼近',
  recent: '近期遇袭',
  signal: '听到动静',
  investment: '发现投资',
  unknown: '尚无确证',
};
const tag = (raw, key, values) =>
  typeof raw[key] === 'string' && Object.hasOwn(values, raw[key]) ? { [key]: raw[key] } : {};
const amount = (v) => Number.isFinite(v) && v >= 0 && v < 10000;
const square = (p) =>
  Number.isInteger(p?.x) && Number.isInteger(p.y) && p.x >= 0 && p.x < W && p.y >= 0 && p.y < H;
const coord = (p) => ({ x: p.x, y: p.y });

export function readPlan(raw, tick, catalog, outlook) {
  if (
    !square(raw) ||
    typeof raw.mode !== 'string' ||
    !Object.hasOwn(modes, raw.mode) ||
    typeof raw.reason !== 'string' ||
    !Object.hasOwn(reasons, raw.reason) ||
    ![raw.ours, raw.theirs, raw.assembled, raw.need].every(amount) ||
    ![raw.ready, raw.seen, raw.guards].every((v) => Number.isInteger(v) && amount(v))
  )
    return;
  const { mode, reason, ours, theirs, ready, seen, assembled, need, guards } = raw;
  const intel = intelligence(raw.intel, tick, outlook);
  return {
    tick,
    mode,
    reason,
    ...coord(raw),
    ...tag(raw, 'opening', stances),
    ...tag(raw, 'read', signals),
    ...tag(raw, 'mission', missions),
    ...(intel && { intel }),
    ours,
    theirs,
    ready,
    seen,
    assembled,
    need,
    guards,
    ...(square(raw.goal) && { goal: coord(raw.goal) }),
    ...(square(raw.scout) && { scout: coord(raw.scout) }),
    ...(typeof raw.counter === 'string' &&
      catalog &&
      Object.hasOwn(catalog, raw.counter) && { counter: raw.counter }),
  };
}

// Prefer the first actual local numerical decision over a generic marker
// at a fixed number of seconds. No annotation means no invented chapter.
export function decisionCue(orders, setup, roster) {
  if (!setup) return;
  let first;
  for (const [tick, batch] of orders)
    for (const [team, cmd] of batch) {
      if (!cmd.decision) continue;
      const p = readPlan(cmd.decision, tick, roster[setup.factions[team]]);
      if (!p || p.ready < 2 || p.theirs <= 0 || !p.seen) continue;
      const cue = { team, tick, x: p.x, y: p.y };
      first ??= cue;
      if ((p.mode === 'engage' || p.mode === 'regroup') && p.seen >= 2) return cue;
    }
  return first;
}
export const recentPlan = (plans, tick) => {
  const item = plans.findLast((p) => p.tick <= tick);
  if (!item || tick - item.tick > 15 * HZ) return;
  if (item.intel && item.intel.until <= tick) {
    const { intel, ...rest } = item;
    return rest;
  }
  return item;
};
