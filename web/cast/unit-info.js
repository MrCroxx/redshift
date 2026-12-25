import { W } from '../../engine.js';
import { large } from '../../roster.js';
import { radarRadius, scanRadius } from '../../sensors.js';
import { channel, reception } from '../../acoustics.js';
import { unitName, catalogText } from '../expedition/lexicon.js';
import { statusOf, seconds, etaText, jobLabels, percent } from './common.js';

const abilities = {
  human: {
    hq: '矿料回收 · 训练矿车 · 近防炮',
    factory: '装配部队 · 设定集结点',
    turret: '固定火力 · 对空警戒',
    guard: '步枪连射 · 移动射击 · 静默',
    tank: '电磁钳炮 · 曲射部署 · 战地抢修',
    flak: '双炮轮射 · 防空优先 · 对空 8.5 格',
    truck: '切矿 · 运矿 · 抢修失能车辆',
    drone: '主动扫描 · 模拟重车',
    listener: '被动听音 · 静默行驶',
    microphone: '固定听音 · 双站判重',
    jammer: '扫描干扰 · 回波模糊',
  },
  shell: {
    hq: '矿料回收 · 孵育 · 喷射防御',
    factory: '连续成壳 · 接续加速',
    turret: '固定喷射 · 对空防御',
    guard: '硬棘喷射 · 静默 · 离壳',
    tank: '黏液减速 · 展开抛射 · 离壳',
    bulwark: '近身钳击 · 正面盾甲 · 离壳',
    truck: '掘矿 · 运矿 · 改装护卫壳',
    warden: '棘刺护卫 · 卸甲复工 · 离壳',
    pilot: '接管空壳 · 静止听振',
    drone: '主动扫描 · 模拟重车',
    augur: '感知地振 · 静默行进',
    well: '穿岩听振 · 双站判重',
    reef: '修补壳体 · 空壳加速',
  },
  array: {
    hq: '矿料回收 · 制造节点 · 光束防御',
    factory: '部队制造 · 采集节点加速',
    turret: '短轨束流 · 对空警戒',
    guard: '移动射击 · 驻停观测 · 静默',
    tank: '双臂投射 · 交叉观测增程',
    lance: '远程贯穿 · 交叉观测增程',
    truck: '采矿 · 接入生产 · 展开观测',
    fan: '展开观测 · 主动扫描',
    drone: '中继视线 · 扫描 · 模拟重车',
    prism: '主动扫描 · 揭示静默移动',
    beacon: '光学定位 · 交叉观测',
  },
};

export function visionRange(game, u) {
  if (u.down || u.vacant) return 0;
  if (u.build) return 3;
  const high = game.land[Math.round(u.x) + W * Math.round(u.y)] === 2 && u.kind !== 'drone';
  return u.sight + (high ? 2.5 : 0);
}
const round = (v) => +v.toFixed(2);
const scanner = (u) => u.kind === 'drone' || u.kind === 'prism' || (u.kind === 'fan' && u.station);
const ready = (u) =>
  !u.down && !u.vacant && !u.build && !u.deploy && !u.refit && !u.silent && u.order !== 'leave';

// All mutable values below come from the displayed scorebook snapshot.
// An identified enemy gets public catalogue data, never private telemetry.
export function unitInfo(game, side, u) {
  const { kind: k, faction: f } = u;
  const rule = game.catalog[f][k];
  const hidden = !!side.hidden;
  const locked = !hidden && !!u.sources?.[1] && f === 'array';
  const reach = u.siege ? 9.5 : rule.range + (locked ? 3 : 0);
  const sight = hidden ? rule.sight : visionRange(game, u);
  const sightLabel = !hidden && sight > u.sight ? '高地目视' : '目视';
  const cycle = u.siege ? 26 : rule.cycle - (locked ? 4 : 0);
  const damage = u.siege ? 56 : rule.damage;
  const pen = u.siege ? 2 : rule.pen;
  const stats = [
    ['装甲', rule.armour],
    [sightLabel, round(sight)],
  ];
  const more = [];
  const speed =
    rule.speed *
    (hidden
      ? 1
      : u.siege || u.station || u.deploy || u.refit || u.down || u.vacant
        ? 0
        : (u.resin ? 0.65 : 1) * (u.silent ? 0.55 : 1));
  if (rule.speed && damage) more.push('移速 ' + round(speed) + ' 格/秒');
  if (damage) {
    stats.push(
      ['伤害', damage],
      ['穿甲', pen],
      [u.siege ? '曲射' : '射程', u.siege ? '2.5–9.5' : round(reach)],
    );
    more.push('攻击间隔 ' + seconds(cycle), rule.air ? '对地 / 对空' : '仅对地');
    if (k === 'flak') more.push('对空 8.5 格 · 伤害 22 · 穿甲 1');
    if (u.siege) more.push('1.8 格溅射 · 有友伤');
  } else if (rule.speed) stats.push(['移速', round(speed)]);
  if (!hidden && k === 'truck') stats.push(['货舱', u.cargo + '/' + game.mining.payload]);
  if (hidden)
    return {
      title: abilities[f][k],
      description: catalogText[f][k][1],
      stats,
      status: statusOf({ down: u.down, vacant: u.vacant, siege: u.siege, station: u.station }),
      live: '仅目视 · 指令、冷却和生产未知',
      detail: '公开参数　' + more.join('　'),
      reach: 0,
    };
  const job = side.jobs.find((j) => j.u.id === u.id);
  let progress = null,
    alarm = false;
  const lines = [];
  if (u.resin) {
    lines.push('黏液减速 ' + seconds(u.resin));
    alarm = true;
  }
  if (job) {
    const name = ['train', 'refit'].includes(job.type) ? unitName({ kind: job.kind, faction: f }) : '';
    lines.push(jobLabels[job.type] + name + ' ' + percent(job.progress) + ' · ' + etaText(job));
    if (job.waiting.length)
      more.push('待产 ' + job.waiting.map((kind) => unitName({ kind, faction: f })).join('、'));
    if (job.helpers) more.push(job.helpers + ' 台接入加速');
    if (job.reduced) more.push('连续成壳加速');
    progress = job.progress;
  }
  if (u.down) {
    lines.push('失能 · 等待抢修');
    alarm = true;
  } else if (u.vacant) lines.push('等待乘员接管');
  else if (u.deploy) lines.push((u.siege || u.station ? '收拢' : '展开') + ' ' + seconds(u.deploy));
  else if (!job) {
    if (u.silent) lines.push('静默 · 武器关闭');
    if (locked) lines.push(u.relays?.some(Boolean) ? '空中中继增程' : '交叉观测增程');
    if (k === 'truck') {
      if (u.kit) lines.push('携带抢修套件');
      if (u.order === 'mine' && u.work) {
        const ticks = u.cargo ? game.mining.unload : game.mining.cut;
        progress = u.work / ticks;
        lines.push('剩余 ' + seconds(ticks - u.work));
      } else if (u.order === 'link') lines.push(u.sources?.[0] ? '已接入 #' + u.sources[0] : '前往制造台');
      else if (u.cargo) lines.push('载矿 ' + u.cargo + ' · 返航');
      else if (!u.station) lines.push('货舱空载');
    }
    if (large(u)) lines.push('产线空闲');
    if (damage && ready(u)) {
      lines.push(u.cd > 0 ? '装填 ' + seconds(u.cd) : '武器就绪');
      if (u.cd) progress = 1 - u.cd / cycle;
    }
    if (u.pulse) lines.push('扫描脉冲 ' + seconds(u.pulse));
    else if (u.mimic) lines.push('模拟声纹 ' + seconds(u.mimic));
    if (scanner(u)) {
      const radius = scanRadius(u);
      stats.push(['扫描', radius]);
      lines.push(u.recovery ? '扫描冷却 ' + seconds(u.recovery) : '扫描就绪');
      if (u.recovery) progress = 1 - u.recovery / { drone: 120, fan: 110, prism: 90 }[k];
    }
    if (channel(k)) {
      const label = channel(k) === 'air' ? '听音' : '地振';
      const budget = reception(u) / 100;
      stats.push([label + '阈值', round(budget)]);
      lines.push(!budget ? '停稳后开始接收' : u.still < 10 ? '移动接收 · 灵敏度下降' : '稳定接收');
    }
    if (k === 'reef') lines.push(u.sources?.[0] ? '修补中 · #' + u.sources[0] : '等待受伤壳体');
    if (k === 'jammer') lines.push('干扰开启 · 8 格');
    if (k === 'fan' && !u.station) lines.push('收拢 · 可展开');
    if (f === 'array' && k === 'guard' && u.still >= 10 && !u.silent) lines.push('观测就绪');
  }
  if (u.crewHP > 0) more.push('乘员耐久 ' + u.crewHP);
  if (radarRadius(u) && !(u.silent && game.setup) && !u.build && !u.down && !u.vacant && !u.refit)
    more.push('地面探测 ' + radarRadius(u) + ' 格');
  if (!lines.length) lines.push(k === 'beacon' ? '观测就绪' : '运作正常');
  return {
    title: abilities[f][k],
    description: catalogText[f][k][1],
    stats,
    status: statusOf(u),
    alarm,
    live: lines.join(' · '),
    detail: more.join('　'),
    progress,
    reach: ready(u) ? reach : 0,
  };
}
