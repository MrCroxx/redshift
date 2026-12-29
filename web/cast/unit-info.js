import { W } from '../../engine.js';
import { flying, large, upgraded } from '../../roster.js';
import { radarRadius, scanRadius } from '../../sensors.js';
import { channel, reception } from '../../acoustics.js';
import { unitName, catalogText, projectName } from '../../lexicon.js';
import { statusOf, seconds, etaText, jobLabels, percent } from './common.js';

const abilities = {
  human: {
    picket: '留空截收 · 主动扫描',
    falcon: '机动截击 · 对空优先',
    condor: '对地轰炸 · 有友伤',
    marksman: '打击后勤 · 近距盲区',
    ram: '装甲突击 · 近距破片',
    tender: '随队维修 · 消耗材料',
    howler: '越障攻坚 · 近距盲区',
    hangar: '垂直升降 · 飞行研发',
    spectrum: '截获生产信号',
    flakpost: '长程拦截 · 近防自卫',
    depot: '卸矿 · 后勤研发',
    works: '攻坚与装甲研发',
    armory: '迫击炮车 · 研发突击炮艇',
    mortar: '越障曲射 · 近距盲区 · 有友伤',
    gunship: '空中突袭 · 仅对地 · 破坏建筑',
    outrider: '移动射击 · 近程扫描 · 追踪',
    breaker: '破障弹 · 对建筑 +24 · 穿甲 4',
    bastion: '远程反甲 · 近处盲区 2.75 格',
    hq: '矿料回收 · 训练矿车 · 近防炮',
    factory: '装配部队 · 设定集结点',
    turret: '固定火力 · 对空警戒',
    guard: '步枪连射 · 移动射击 · 静默',
    tank: '电磁钳炮 · 曲射部署 · 战地抢修',
    flak: '双炮轮射 · 防空优先 · 对空 8.5 格',
    truck: '采运 · 装配 · 抢修 · 回收',
    lab: '攻防 · 机动 · 高效采掘 · 穿甲弹芯',
    drone: '主动扫描 · 模拟重车',
    listener: '被动听音 · 静默行驶',
    microphone: '固定听音 · 双站判重',
    jammer: '扫描干扰 · 回波模糊',
  },
  shell: {
    manta: '飞行尾流 · 侦察',
    wasp: '空中树脂 · 减速截击',
    medusa: '对地蚀液 · 区域减速',
    leech: '近战 · 回收组织',
    slug: '钙针减速 · 近距盲区',
    aegis: '甲裙掩护 · 不叠加',
    geyser: '越障抛射 · 群体腐蚀',
    roost: '空中孵育 · 飞行研发',
    hollow: '地层施工与采掘探测',
    anemone: '对空刺雨 · 地表自卫',
    mantle: '抑制地振 · 后勤研发',
    vent: '甲裙与压力研发',
    spire: '棘冠虫 · 研发攻城螺',
    urchin: '远程防空 · 近距护卫 · 离壳',
    borer: '贴身破城 · 攻击建筑恢复耐久 · 离壳',
    skitter: '贴身切割 · 反采集与侦察 · 静默',
    spitter: '破片扩散 · 对地群攻 · 离壳',
    snare: '地振监听 · 滞液减速',
    hq: '矿料回收 · 孵育 · 喷射防御',
    factory: '双腔预育 · 交替出壳',
    turret: '固定喷射 · 对空防御',
    guard: '硬棘喷射 · 静默 · 离壳',
    tank: '黏液减速 · 展开抛射 · 离壳',
    bulwark: '合壳震击 · 正面盾甲 · 离壳',
    truck: '采运 · 培植 · 改装 · 扎根',
    lab: '攻防 · 机动 · 高效采掘 · 硬化树脂',
    warden: '棘刺护卫 · 卸甲复工 · 离壳',
    pilot: '接管空壳 · 静止听振',
    drone: '主动扫描 · 模拟重车',
    augur: '感知地振 · 静默行进',
    well: '穿岩听振 · 双站判重',
    reef: '修补壳体 · 空壳加速',
  },
  array: {
    iris: '主动测绘 · 空中继传',
    razor: '机动截击 · 连续脉冲',
    eclipse: '空对地穿刺 · 交叉观测',
    dart: '高速侧切 · 移动射击',
    fuse: '近距跳弧 · 二次打击',
    weaver: '移动中继 · 光学基线',
    obelisk: '交叉观测 · 次生震荡',
    gantry: '飞行组装 · 航空研发',
    tripod: '主动测绘 · 交叉基线',
    halo: '优先拦截空中编队',
    veil: '干扰回波 · 后勤研发',
    matrix: '相位与投射研发',
    ring: '测距翼 · 研发攻城轨炮',
    kite: '空中拦截 · 悬停测距',
    driver: '远程穿甲 · 交叉观测增伤',
    needle: '移动观测 · 被动测距 · 对空',
    arc: '近距跳弧 · 次级伤害 10',
    lens: '交叉观测 · 远距目视 · 对空',
    hq: '矿料回收 · 制造采集机 · 光束防御',
    factory: '部队制造 · 采集机加速',
    turret: '短轨束流 · 对空警戒',
    guard: '移动射击 · 驻停观测 · 静默',
    tank: '双臂投射 · 交叉观测增程',
    lance: '远程贯穿 · 交叉观测增程',
    truck: '采运 · 贴靠装配 · 接入 · 观测',
    lab: '攻防 · 机动 · 高效采掘 · 协同测距',
    fan: '展开观测 · 主动扫描',
    drone: '中继视线 · 扫描 · 模拟重车',
    prism: '主动扫描 · 揭示静默移动',
    beacon: '光学定位 · 交叉观测',
  },
};

export function visionRange(game, u) {
  if (u.down || u.vacant) return 0;
  if (u.build) return 3;
  const high = game.land[Math.round(u.x) + W * Math.round(u.y)] === 2 && !flying(u.kind);
  return u.sight + (high ? 2.5 : 0);
}
const round = (v) => +v.toFixed(2);
const ready = (u) =>
  !u.down && !u.vacant && !u.build && !u.deploy && !u.refit && !u.silent && u.order !== 'leave';

// All mutable values below come from the displayed scorebook snapshot.
// An identified enemy gets public catalogue data, never private telemetry.
export function unitInfo(game, side, u) {
  const { kind: k, faction: f } = u;
  const hidden = !!side.hidden;
  const rule = upgraded(game.catalog[f][k], k, f, hidden ? [] : side.tech);
  const locked = !hidden && !!u.sources?.[1] && !!rule.fix;
  const gun = u.siege ? rule.siegeWeapon : rule;
  const reach = gun.range + (locked ? rule.fix : 0);
  const sight = hidden ? rule.sight : visionRange(game, u);
  const sightLabel = !hidden && sight > u.sight ? '高地目视' : '目视';
  const cycle = gun.cycle - (locked ? rule.cycleReduction : 0);
  const damage = gun.damage + (locked ? (rule.lockDamage ?? 0) : 0),
    pen = gun.pen;
  const stats = [
    ['装甲', rule.armour],
    [sightLabel, round(sight)],
  ];
  const more = [];
  const speed =
    (u.cargo && rule.loadedSpeed ? rule.loadedSpeed : rule.speed) *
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
      [
        u.siege ? '曲射' : '射程',
        u.siege ? '2.5–9.5' : rule.minRange ? rule.minRange + '–' + round(reach) : round(reach),
      ],
    );
    more.push('攻击间隔 ' + seconds(cycle), rule.air ? '对地 / 对空' : '仅对地');
    if (rule.antiAir) {
      const air = rule.antiAir;
      more.push('对空 ' + air.range + ' 格 · 伤害 ' + air.damage + ' · 穿甲 ' + air.pen);
    }
    if (game.setup && rule.vsBuilding)
      more.push('对建筑 ' + (rule.vsBuilding > 0 ? '+' : '') + rule.vsBuilding);
    if (rule.vsSupport) more.push('对后勤 +' + rule.vsSupport);
    if (rule.secondary) {
      const effect = rule.secondary;
      more.push(
        { chain: '跳弧 ', burst: '破裂 ', splash: '溅射 ' }[effect.mode] +
          effect.range +
          ' 格 · 伤害 ' +
          effect.damage +
          (effect.friendlyFire ? ' · 有友伤' : ''),
      );
    }
    if (rule.restoreOnBuilding) more.push('命中建筑最多恢复 ' + rule.restoreOnBuilding);
    if (rule.lockDamage) more.push('交叉观测伤害 +' + rule.lockDamage + (locked ? '（已生效）' : ''));
    if (k === 'bulwark') more.push('正面装甲 +' + (rule.shield ?? 4));
    if (rule.resin && !u.siege) more.push('黏液 ' + seconds(rule.resin));
    if (u.siege) more.push('1.8 格溅射 · 有友伤');
  } else if (rule.speed) stats.push(['移速', round(speed)]);
  if (!hidden && k === 'truck')
    stats.push(['货舱', u.cargo + ' 材料' + (u.concentrate ? ' · 富矿' : '')]);
  if (rule.maintenance)
    more.push('每秒修复 ' + rule.maintenance.heal + ' · 消耗 ' + rule.maintenance.materials + ' 材料');
  if (rule.cover) more.push('掩护 ' + rule.cover.range + ' 格 · 直击减伤 ' + rule.cover.reduction);
  if (rule.drain) more.push('撕咬回收 ' + rule.drain);
  if (rule.splashFactor) more.push('溅射减伤 1/3');
  const sense = rule.sensors || {};
  for (const [key, name] of Object.entries({
    spectrum: '截收',
    work: '作业地振',
    wake: '尾流',
    cartography: '测绘',
    damping: '隔震',
    jamming: '干扰',
  })) {
    if (sense[key]) more.push(name + ' ' + sense[key] + (key === 'work' ? ' 基准' : ' 格'));
  }
  if (hidden)
    return {
      title: abilities[f][k],
      description: catalogText[f][k][1],
      stats,
      status: statusOf({ down: u.down, vacant: u.vacant, siege: u.siege, station: u.station }),
      live: (u.coated ? '黏液减速 · ' : '') + '仅目视 · 指令、冷却和生产未知',
      detail: '公开参数　' + more.join('　'),
      reach: 0,
      airReach: 0,
    };
  const jobs = side.jobs.filter((j) => j.u.id === u.id);
  let progress = null,
    alarm = false;
  const lines = [];
  if (u.resin) {
    lines.push('黏液减速 ' + seconds(u.resin));
    if (
      f === 'array' &&
      ['guard', 'needle', 'fan', 'truck', 'kite', 'weaver', 'iris', 'tripod'].includes(k)
    )
      lines.push('测距中断 · 仍可目视');
    alarm = true;
  }
  for (const job of jobs) {
    const name =
      job.type === 'research'
        ? projectName(u.project, f)
        : ['train', 'refit', 'dispatch'].includes(job.type)
          ? unitName({ kind: job.kind, faction: f })
          : '';
    lines.push(jobLabels[job.type] + name + ' ' + percent(job.progress) + ' · ' + etaText(job));
    if (u.build)
      more.push(u.growing ? '自行生长' : u.builder ? '施工单位 #' + u.builder : '等待工兵接手');
    if (u.brood && job.waiting.length)
      lines.push(
        (u.brood.right ? '左腔' : '右腔') +
          '预育 · ' +
          unitName({ kind: job.waiting[0], faction: f }) +
          ' ' +
          percent(u.brood.progress),
      );
    const waiting = job.waiting.slice(u.brood ? 1 : 0);
    if (waiting.length)
      more.push('待产 ' + waiting.map((kind) => unitName({ kind, faction: f })).join('、'));
    if (u.expedited) more.push('赶工中 · 本单每步多完成 1 工时');
    if (job.helpers) more.push(job.helpers + ' 台接入加速');
    if (job.reduced) more.push('已接续预育进度');
    progress ??= job.progress;
  }
  if (k === 'truck' && u.order === 'build' && u.site) {
    const target = side.units.find((v) => v.id === u.site);
    if (target)
      lines.push(
        (target.builder === u.id ? '施工中' : '前往接手') + ' · ' + unitName(target) + ' #' + target.id,
      );
  }
  if (!side.hidden && f === 'human' && ['tank', 'breaker', 'flak'].includes(k) && !u.down)
    more.push(u.saved ? '已抢修过 · 再次失能将报废' : '首次失能可抢修 · 恢复 60% 耐久');
  if (u.down) {
    lines.push('失能 · 等待抢修');
    alarm = true;
  } else if (u.vacant) lines.push('等待乘员接管');
  else if (u.deploy) lines.push((u.siege || u.station ? '收拢' : '展开') + ' ' + seconds(u.deploy));
  else if (!jobs.length) {
    if (u.silent) lines.push('静默 · 武器关闭');
    if (locked) lines.push(u.relays?.some(Boolean) ? '空中中继增程' : '交叉观测增程');
    if (k === 'truck') {
      if (u.kit) lines.push('携带抢修套件');
      if (u.order === 'mine' && u.work) {
        const ticks = u.cargo
          ? game.mining.unload
          : side.tech?.includes('sorting')
            ? game.mining.sortedCut
            : game.mining.cut;
        progress = u.work / ticks;
        lines.push('剩余 ' + seconds(ticks - u.work));
      } else if (u.order === 'link')
        lines.push(u.sources?.[0] ? '已接入 #' + u.sources[0] : '前往装配厂');
      else if (u.order === 'build') lines.push('施工 · #' + u.site);
      else if (u.order === 'salvage') lines.push('等候回收 · 4 格');
      else if (u.cargo) lines.push('载矿 ' + u.cargo + ' · 返航');
      else if (!u.station) lines.push('货舱空载');
    }
    if (rule.projects?.length) lines.push('研究空闲');
    if (k === 'beacon' && u.sources?.[0]) lines.push('卸矿在线 · #' + u.sources[0]);
    if (large(u)) lines.push('产线空闲');
    if (damage && ready(u)) {
      lines.push(u.cd > 0 ? '装填 ' + seconds(u.cd) : '武器就绪');
      if (u.cd) progress = 1 - u.cd / cycle;
    }
    if (u.pulse) lines.push('扫描脉冲 ' + seconds(u.pulse));
    else if (u.mimic) lines.push('模拟声纹 ' + seconds(u.mimic));
    if (rule.scanCooldown && (k !== 'fan' || u.station)) {
      const radius = scanRadius(u);
      stats.push(['扫描', radius]);
      lines.push(u.recovery ? '扫描冷却 ' + seconds(u.recovery) : '扫描就绪');
      if (u.recovery) progress = 1 - u.recovery / rule.scanCooldown;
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
  if (side.tech?.length) more.push('已研发 ' + side.tech.map((v) => projectName(v, f)).join('、'));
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
    airReach: ready(u) && !u.siege && rule.air ? (rule.antiAir?.range ?? rule.range) : 0,
  };
}
