import { assessment } from './assessment.js';
import { fighter, mobile, openingNames } from '../../roster.js';
import { unitName, projectName } from '../../lexicon.js';
import {
  byId,
  clock,
  etaText,
  eventRow,
  faction,
  fill,
  icon,
  jobLabels,
  percent,
  statusOf,
  updateText,
} from './common.js';
import { portrait } from './sheet.js';
import { combatReady, material, mining } from './records.js';

const tabs = {
  jobs: '生产',
  army: '编成',
  lost: '战损',
  economy: '经济',
};
const metrics = [
  ['materials', '材料', 'economy', '当前可用材料'],
  ['precision', '精材', 'economy', '当前可用精材'],
  ['workers', '采集', 'economy', '正在采矿的单位 / 当前采集单位'],
  ['army', '兵力', 'army', '查看 AI 决策与编成。含武装侦察兵，不含失能、空壳与改装中单位'],
  ['lost', '战损', 'lost', '已摧毁的单位和建筑，不含失能、离壳或改装'],
];
const metric = (
  key,
  label,
  panel,
  title,
) => `<button class="metric stat-${key}" data-open="${panel}" aria-label="${label}" title="${label} · ${title}">
  <span>${icon(key)}<span class="stat-label">${label}</span></span><strong class="number-${key}"></strong></button>`;
const contents = new WeakMap();
function put(el, markup) {
  if (contents.get(el) === markup) return;
  contents.set(el, markup);
  el.innerHTML = markup;
}
function scoreboard(el, s, names, classic) {
  el.classList.add('side-' + s.team);
  el.innerHTML = `<button class="club" data-base title="轮巡基地和工厂">
    ${icon(s.faction)}<span><strong></strong><em></em><small></small></span><i class="integrity"><i></i></i></button>
    <div class="counters">${metrics.map((m) => metric(...m)).join('')}</div>
    <div class="veiled" hidden>${icon('lock')}<span>战争迷雾</span><b></b></div>`;
  const raw = names[s.team];
  const hasStyle = Object.hasOwn(openingNames, raw);
  const name = hasStyle ? openingNames[raw] : raw;
  el.querySelector('.club strong').textContent = classic ? name : faction(s);
  el.querySelector('.club em').textContent = classic ? (s.team ? '蓝方' : '橙方') : name;
  el.querySelector('.club').title = (classic ? '' : faction(s) + ' · ') + name + '　轮巡基地和工厂';
  const values = metrics.map(([key]) => el.querySelector('.number-' + key));
  const club = el.querySelector('.club'),
    hq = el.querySelector('.club small');
  const line = el.querySelector('.integrity'),
    hp = line.firstElementChild,
    hidden = el.querySelector('.veiled');
  const counters = el.querySelector('.counters');
  return (side) => {
    hidden.hidden = !side.hidden;
    if (hasStyle) {
      const label = side.hidden ? '' : name;
      updateText(el.querySelector('.club em'), label);
      club.title = side.hidden ? faction(s) : faction(s) + ' · ' + label + '　轮巡基地和工厂';
    }
    line.hidden = counters.hidden = !!side.hidden;
    club.disabled = side.hidden || !side.facilities.some((u) => u.kind === 'hq' || u.kind === 'factory');
    el.classList.toggle('eliminated', !side.hidden && side.active === false);
    el.classList.toggle('rescue', !side.hidden && !!side.rescue && side.active !== false);
    if (side.hidden) {
      el.classList.remove('critical');
      values.forEach((v) => updateText(v, ''));
      updateText(hq, '');
      hp.style.width = '0%';
      updateText(hidden.querySelector('b'), '目视 ' + side.units.length);
      return;
    }
    updateText(hidden.querySelector('b'), '');
    const homes = side.facilities.filter((u) => u.kind === 'hq');
    const industry = homes.length ? homes : side.facilities.filter((u) => u.kind === 'factory');
    const ratio = industry.reduce((n, u) => n + u.hp / u.max, 0) / Math.max(1, industry.length);
    const health = percent(ratio);
    line.hidden = ratio >= 1 || !ratio;
    hp.style.width = health;
    el.classList.toggle('critical', ratio < 0.3);
    updateText(
      hq,
      side.active === false
        ? '出局'
        : side.rescue
          ? '重建 ' + Math.ceil(side.rescue / 10) + 's'
          : homes.length > 1
            ? '基地 ×' + homes.length
            : homes.length
              ? health
              : '工厂',
    );
    metrics.forEach(([key], i) =>
      updateText(values[i], key === 'workers' ? side.miners + '/' + side.workers : side[key]),
    );
  };
}
function groups(units) {
  const all = new Map();
  for (const u of units) {
    if (!all.has(u.kind)) all.set(u.kind, []);
    all.get(u.kind).push(u);
  }
  return [...all.values()].sort(
    (a, b) => Number(mobile(b[0].kind)) - Number(mobile(a[0].kind)) || b.length - a.length,
  );
}
function heading(key, label, number) {
  return `<div class="rail-title">${icon(key)}<strong>${label}</strong><b>${number}</b></div>`;
}
function pair(a, b) {
  return `<div class="pair">${[a, b].map(([label, value]) => `<div><small>${label}</small><strong>${value}</strong></div>`).join('')}</div>`;
}
const empty = (text) => `<div class="empty">${text}</div>`;
function jobRow(j) {
  const { type, u, kind, waiting, helpers, reduced } = j;
  const label =
    type === 'research' ? projectName(u.project, u.faction) : unitName({ kind, faction: u.faction });
  const source = type === 'train' ? unitName(u) : jobLabels[type];
  const title = `${source} #${u.id} · ${jobLabels[type]}${label}　点击定位`;
  const boost = u.expedited
    ? helpers
      ? '赶工 · 接入 ×' + helpers
      : '精材赶工'
    : helpers
      ? '接入 ×' + helpers
      : u.brood
        ? u.brood.right
          ? '右腔'
          : '左腔'
        : reduced
          ? '接续'
          : '';
  return `<button class="job" data-unit="${u.id}" title="${title}">
    ${portrait(u, kind)}
    <span class="job-main">
      <span class="row"><strong>${label}</strong><b class="eta"></b></span>
      ${fill(0)}
      <small class="row"><span>${source} #${u.id}</span><em>${boost}</em></small>
    </span>
    ${waiting.length ? `<span class="waiting">${u.brood ? '<em class="incubating"></em>' : '待产'}${waiting.map((k) => `<span title="${unitName({ kind: k, faction: u.faction })}">${portrait(u, k)}</span>`).join('')}</span>` : ''}
  </button>`;
}

function jobs(s) {
  const asleep = s.facilities.filter((u) => !u.build && !u.project && !u.queue.length);
  const lineup = groups(s.units.filter(combatReady)).map((group) => {
    const u = group[0];
    return `<button data-cycle="${u.kind}" title="${unitName(u)} × ${group.length}　点击轮巡">${portrait(u)}<b>${group.length}</b></button>`;
  });
  const waiting = s.jobs.reduce((n, j) => n + j.waiting.length, 0);
  return (
    heading('jobs', '生产队列', s.jobs.length + (waiting ? ' + ' + waiting : '')) +
    s.jobs.map(jobRow).join('') +
    (s.tech.length
      ? '<div class="unlocked"><small>已研究</small>' +
        s.tech.map((k) => '<span>' + projectName(k, s.faction) + '</span>').join('') +
        '</div>'
      : '') +
    (asleep.length
      ? `<div class="idle">空闲 ${asleep.map((u) => `<button data-unit="${u.id}" title="定位 ${unitName(u)} #${u.id}">${unitName(u)}</button>`).join('')}</div>`
      : s.jobs.length
        ? ''
        : empty('无可用产线')) +
    (lineup.length ? `<div class="lineup">${lineup.join('')}</div>` : '')
  );
}

function stack(group) {
  const u = group[0],
    n = group.length;
  const ready = group.filter(combatReady).length;
  const hurt = group.filter((v) => v.hp < v.max && !v.build).length;
  const sub =
    fighter(u.kind) && ready < n ? ready + ' 可战' : n === 1 ? statusOf(u) : hurt ? hurt + ' 受损' : '';
  return `<button class="stack" data-cycle="${u.kind}" title="点击轮巡 ${unitName(u)}">
    ${portrait(u)}<strong>${unitName(u)}</strong><small>${sub}</small><b>${n}</b></button>`;
}
function formation(s) {
  if (s.hidden) return heading('sight', '已目视', s.units.length) + groups(s.units).map(stack).join('');
  const buildings = s.units.filter((u) => !mobile(u.kind));
  return (
    assessment(s) +
    heading('army', '机动单位', s.population) +
    pair(['可战 / 辅助', s.army + ' / ' + s.support], ['可战造价', s.value]) +
    `<div class="supply" title="现存机动单位加已排队单位和离壳预留名额"><span>编制占用</span><b>${s.population}${s.queued ? ' + ' + s.queued : ''} / ${s.capacity}</b>${fill((s.population + s.queued) / s.capacity)}</div>` +
    groups(s.units.filter((u) => mobile(u.kind)))
      .map(stack)
      .join('') +
    heading('hq', '建筑', buildings.length) +
    groups(buildings).map(stack).join('')
  );
}
function loss(s, rule) {
  const kinds = Object.entries(s.byKind).sort(([, a], [, b]) => b.count - a.count);
  return (
    heading('lost', '累计战损', s.lost) +
    pair(
      ['单位 / 建筑', s.mobileLost + ' / ' + s.buildingLost],
      ['材料 / 精材', s.lossCost + ' / ' + s.lossFine],
    ) +
    (kinds
      .map(([kind, { count, last }]) => {
        const value = material(rule, kind) * count;
        return `<button class="stack" ${last ? 'data-loss="' + kind + '"' : 'disabled'} title="损失 ${value} 材料${last ? '　回看最近一次 ' + clock(last.tick) : ''}">
       ${portrait(s, kind)}<strong>${unitName({ kind, faction: s.faction })}</strong><small>${icon('materials')}${value}</small><b>${count}</b></button>`;
      })
      .join('') || empty('尚无战损')) +
    `<div class="account">${s.kills === null ? '' : `<span>摧毁敌方 <b>${s.kills}</b></span>`}<span>受损中 <b>${s.damaged}</b></span></div>` +
    (s.disabled
      ? `<div class="account"><span>累计失能 <b>${s.disabled}</b></span><span>修复 <b>${s.restored}</b></span></div>`
      : '') +
    '<div class="caption">按标准造价计 · 含初始部队</div>'
  );
}

function economy(s) {
  return (
    heading('economy', '采集入库', '+' + s.ore) +
    pair(['近 30 秒', '+' + s.recent], ['运送中', s.cargo]) +
    pair(
      ['完工基地', s.facilities.filter((u) => u.kind === 'hq' && !u.build).length],
      ['完成研究', s.tech.length],
    ) +
    (s.refined || s.rushCost
      ? pair(['富矿精材', '+' + s.refined], ['赶工精材', s.rushCost ? '−' + s.rushCost : '0'])
      : '') +
    (s.localLoads ? '<div class="caption">近距富矿 ' + s.localLoads + ' 车 · 额外精材已计入</div>' : '') +
    (s.tech.length
      ? '<div class="unlocked">' +
        s.tech.map((k) => '<span>' + projectName(k, s.faction) + '</span>').join('') +
        '</div>'
      : '') +
    s.units
      .filter((u) => u.kind === 'truck')
      .map(
        (u) => `<button class="stack" data-unit="${u.id}">
      ${portrait(u)}<strong>#${u.id}</strong><small>${statusOf(u)}</small><b>${mining(u) ? u.cargo : '–'}</b>
      ${mining(u) ? fill(0) : ''}</button>`,
      )
      .join('') +
    `<div class="account"><span>交付 <b>${s.deliveries}</b></span><span>出厂 <b>${s.trained}</b></span><span>建成 <b>${s.built}</b></span></div>` +
    '<div class="caption">计入矿石与回收入库 · 不含基地被动产出</div>'
  );
}
function renderRail(el, side, tab, rule) {
  if (!tab) return put(el, '');
  if (side.hidden) {
    put(el, side.units.length ? formation(side) : '');
    return;
  }
  if (tab === 'jobs') {
    // Only replace rows when an order, helper, or lineup changes. Live
    // progress should not interrupt a click, keyboard focus, or touch.
    put(el, jobs(side));
    el.querySelectorAll('.job').forEach((row, i) => {
      const job = side.jobs[i];
      row.querySelector('.meter i').style.width = percent(job.progress);
      updateText(row.querySelector('.eta'), etaText(job));
      const egg = row.querySelector('.incubating');
      if (egg) updateText(egg, '预育 ' + percent(job.u.brood.progress));
    });
  } else if (tab === 'economy') {
    put(el, economy(side));
    for (const u of side.units)
      if (mining(u))
        el.querySelector('[data-unit="' + u.id + '"] .meter i').style.width = percent(u.fill);
  } else put(el, tab === 'army' ? formation(side) : loss(side, rule));
}

export function board({ game, names, tape, locate, revisit, selection, inspectArea, reviewEvidence }) {
  const tabsEl = byId('boards');
  const rails = game.teams.map((t) => byId('rail' + t)),
    headers = game.teams.map((t) => byId(['left', 'right', 'third'][t]));
  const container = byId('rails'),
    feed = byId('feed');
  const buttons = Object.entries(tabs).map(
    ([key, label], i) =>
      `<button data-panel="${key}" title="${label}（${i + 1}）">${icon(key)}${label}</button>`,
  );
  tabsEl.innerHTML =
    buttons.join('') + `<button data-panel="" aria-controls="rails">${icon('collapsed')}</button>`;
  const initial = tape.stats();
  const header = headers.map((el, t) => scoreboard(el, initial.teams[t], names, !game.setup));
  const phone = matchMedia('(max-width: 700px)');
  const switcher = byId('rail-switch');
  switcher.innerHTML = initial.teams
    .map(
      (s) =>
        `<button class="side-${s.team}" data-side="${s.team}">${['橙', '蓝', '紫'][s.team]}方 · ${faction(s)}</button>`,
    )
    .join('');
  let tab = '',
    side = 0,
    visible,
    recent = [];
  function draw(s) {
    visible = s;
    for (const [team, value] of s.teams.entries()) {
      header[team](value);
      renderRail(rails[team], value, tab, game.catalog[value.faction]);
    }
    const hide = !tab || s.pov !== -1;
    feed.hidden = hide;
    recent = hide
      ? []
      : tape
          .history()
          .events.filter((e) => e.type !== 'delivery' && s.tick - e.tick <= 250)
          .slice(-3)
          .reverse();
    put(feed, recent.map(eventRow).join(''));
    mark();
  }
  function mark() {
    const id = selection();
    for (const el of container.querySelectorAll('[data-unit]')) {
      const active = Number(el.dataset.unit) === id;
      if (active !== el.classList.contains('selected')) el.classList.toggle('selected', active);
    }
  }
  function open(panel, team = side) {
    side = team;
    tab = panel;
    container.hidden = !tab;
    container.dataset.side = side;
    for (const b of tabsEl.children) {
      if (b.dataset.panel) b.setAttribute('aria-pressed', String(b.dataset.panel === tab));
      else {
        const label = tab ? '收起场边信息' : '展开生产队列';
        b.setAttribute('aria-expanded', String(!!tab));
        b.setAttribute('aria-label', label);
        b.title = label;
      }
    }
    for (const b of switcher.children)
      b.setAttribute('aria-pressed', String(Number(b.dataset.side) === side));
    if (visible) draw(visible);
  }
  for (const b of switcher.children) b.onclick = () => open(tab, +b.dataset.side);
  for (const b of tabsEl.children)
    b.onclick = () =>
      open(b.dataset.panel ? (tab === b.dataset.panel ? '' : b.dataset.panel) : tab ? '' : 'jobs');
  for (const [team, el] of headers.entries()) {
    el.querySelector('[data-base]').onclick = () => {
      const sites =
        visible.teams[team].facilities?.filter((u) => u.kind === 'hq' || u.kind === 'factory') || [];
      sites.sort((a, b) => Number(b.kind === 'hq') - Number(a.kind === 'hq'));
      if (sites.length) locate(sites[(sites.findIndex((u) => u.id === selection()) + 1) % sites.length]);
    };
    for (const b of el.querySelectorAll('[data-open]')) b.onclick = () => open(b.dataset.open, team);
    rails[team].onclick = (event) => {
      const b = event.target.closest('button');
      if (!b) return;
      const s = visible.teams[team];
      if (b.dataset.reference) {
        const ref = b.dataset.reference;
        if (ref === 'evidence' && s.reaction) {
          reviewEvidence(s.reaction.evidence, team);
          return;
        }
        const point = ref === 'receipt' ? s.reaction : s.outlook?.[Number(ref)];
        if (point) inspectArea(point);
        if (phone.matches) open('');
        return;
      }
      if (b.dataset.plan) {
        const p = s.plan;
        if (!p) return;
        const point = b.dataset.plan === 'scout' ? p.scout : (p.goal ?? p);
        if (point) inspectArea(point, point === p ? team : undefined);
        if (phone.matches) open('');
        return;
      }
      if (b.dataset.loss) {
        const e = s.byKind?.[b.dataset.loss]?.last;
        if (e) revisit(e);
        return;
      }
      const matches = s.units.filter((u) =>
        b.dataset.cycle ? u.kind === b.dataset.cycle : u.id === +b.dataset.unit,
      );
      if (matches.length) {
        const chosen = matches[(matches.findIndex((u) => u.id === selection()) + 1) % matches.length];
        locate(chosen);
        if (phone.matches) open('');
      }
    };
  }
  feed.onclick = (e) => {
    const item = recent[e.target.closest('button')?.dataset.incident];
    if (item) revisit(item);
  };
  phone.addEventListener('change', () => open(''));
  open(tab);
  return { draw, mark, open, side: (t) => open(tab, t), toggle: (i) => tabsEl.children[i].click() };
}
