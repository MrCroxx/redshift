// Both readers consume production and research dependencies exported by
// the simulator. A selected project compares a single upgrade to base stats.
import { technology, upgraded, airfield } from '../../roster.js';
import { projectName } from '../../lexicon.js';

// Keep field terms searchable across factions. A player can look up
// anti-air or a bomber before they know the local name or its factory.
const aliases = {
  human: {
    marksman: '狙击手',
    ram: '突击坦克 近战',
    tank: '电磁坦克 重坦 架炮',
    picket: '侦察机 电侦',
    flakpost: '防空炮',
    spectrum: '电侦站',
    condor: '重型轰炸机 友伤',
    drone: '侦察机 诱饵',
  },
  shell: {
    bulwark: '撞击贝 盾牌',
    tank: '黏液螺 坦克 架炮',
    urchin: '防空虫',
    leech: '吸盘虫',
    slug: '长针螺',
    geyser: '喷酸虫',
    drone: '诱饵蝶 侦察机',
    manta: '侦察鳐 侦察机 预警机',
    wasp: '截击蜂 截击机 制空',
    medusa: '酸液水母 轰炸机',
    roost: '飞行巢 机库',
    reef: '修复巢 维修',
    snare: '黏液陷阱',
    lab: '进化池',
    vent: '喷射囊',
  },
  array: {
    guard: '哨兵',
    needle: '侦察机甲',
    fan: '观测机 侦察',
    tank: '脉冲炮 坦克',
    arc: '电弧机',
    driver: '攻城机',
    dart: '突击机甲',
    fuse: '电击机甲',
    obelisk: '震荡炮',
    iris: '测绘碟 侦察机 预警机',
    razor: '截击翼 截击机 制空',
    eclipse: '攻击翼 轰炸机',
    hq: '控制核心',
    factory: '组装厂',
    gantry: '飞行平台 机库',
    tripod: '测绘站',
    ring: '同步站',
    matrix: '投射站',
  },
};
const generic = {
  hq: '基地',
  truck: '采矿车 矿车 工人 建造',
  factory: '兵营 工厂',
  lab: '科技 研究所',
  turret: '炮塔',
};
export function searchTerms(u, spec) {
  return [
    u.kind,
    spec.name,
    spec.role,
    aliases[u.faction]?.[u.kind] ?? '',
    generic[u.kind] ?? '',
    spec.antiAir ? '防空 制空' : '',
    spec.layer === 'air' ? '空军 飞行器' : '',
  ];
}

export const layers = { ground: '地面', air: '空中', building: '建筑' };
export const shelves = { all: '全部', ...layers, research: '研究' };
export const productionLine = (k) => k === 'factory' || airfield(k);
export function sourceLabel(roster, k) {
  const { op, by } = roster[k].production;
  return roster[by].name + (op === 'build' ? '施工' : op === 'refit' ? '改装' : '生产');
}

export function options(roster, k) {
  const product = [],
    unlocks = [];
  for (const [kind, spec] of Object.entries(roster)) {
    if (spec.production.by === k && spec.production.op !== 'build') product.push(kind);
    if (spec.requires === k) unlocks.push(kind);
  }
  return { product, unlocks };
}
const directions = ['spectrum', 'work', 'wake', 'cartography'];
export function affected(tech, f, k, u) {
  if (!tech) return false;
  if (u.requiresTech === tech) return true;
  if (tech === 'sorting') return k === 'truck';
  if (tech === 'filter')
    return Object.keys(u.sensors).some((k) => ['motion', 'scan', 'sound', ...directions].includes(k));
  const base = upgraded(u, k, f, []),
    next = upgraded(u, k, f, [tech]);
  // The core rounds speeds only on an upgrade. Check the properties that
  // actually change, so mere presentation precision cannot add a project.
  return (
    Math.abs(next.speed - u.speed) > 0.001 ||
    next.armour !== base.armour ||
    next.damage !== base.damage ||
    next.pen !== base.pen ||
    next.sight !== base.sight ||
    next.antiAir?.range !== base.antiAir?.range ||
    next.loadedSpeed !== base.loadedSpeed ||
    next.maintenance?.heal !== base.maintenance?.heal ||
    next.drain !== base.drain ||
    next.cover?.range !== base.cover?.range ||
    next.splashFactor !== base.splashFactor ||
    next.sensors.bearing !== base.sensors.bearing ||
    directions.some((x) => base.sensors[x] !== next.sensors[x]) ||
    (tech === 'specialty' &&
      ((f === 'shell' && ['tank', 'bulwark'].includes(k)) || (f === 'array' && !!u.fix)))
  );
}
export function related(roster, f, k) {
  const u = roster[k];
  return technology.filter((t) => u.projects?.includes(t) || affected(t, f, k, u));
}
export function projectGate(project, f) {
  const needs = project.requiresAny;
  if (!needs?.length) return '';
  if (needs.length === 1) return '需先完成' + projectName(needs[0], f);
  return '需先完成任一基础研究';
}
export function previewKind(roster, f, tech, current) {
  if (roster[current] && affected(tech, f, current, roster[current])) return current;
  return (
    Object.keys(roster).find((k) => affected(tech, f, k, roster[k])) ??
    Object.keys(roster).find((k) => roster[k].projects?.includes(tech))
  );
}
