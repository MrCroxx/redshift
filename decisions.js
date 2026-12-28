// A controller may attach one optional explanation to any ordinary order.
// Treat even a local recording as untrusted. Do not put arbitrary agent
// strings, coordinates, private unit objects or HTML in the viewer.
import { W, H, HZ } from './engine.js';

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

export function readPlan(raw, tick, catalog) {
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
  return {
    tick,
    mode,
    reason,
    ...coord(raw),
    ...tag(raw, 'opening', stances),
    ...tag(raw, 'read', signals),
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
  return item && tick - item.tick <= 15 * HZ ? item : undefined;
};
