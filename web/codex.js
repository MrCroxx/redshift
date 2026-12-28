import { engine, HZ } from '../engine.js';
import {
  flying,
  caldera,
  factions,
  names,
  mobile,
  technology,
  upgraded,
  large,
  industry,
} from '../roster.js';
import { portrait, portraits } from './cast/sheet.js';
import { icon } from './cast/common.js';
import { materials } from './geometry.js';
import { models, releaseActor } from './actors.js';
import { hasDetail } from './pbr.js';
import { special } from './expedition/rig.js';
import { turntable, displayUnit, stats, madeBy, sourceLabel } from './expedition/guide.js';
import { linePhase } from './expedition/line-study.js';
import { specimen, buildSeconds, siteProgress, sitePhase } from './expedition/demo.js';
import { catalogText, projectName, projectKey, projectEffects, unitName } from '../lexicon.js';

const $ = (id) => document.getElementById(id);
const exportTime = document.title.match(/ · \d{4}-.* UTC\+8$/)?.[0] ?? '';
const core = engine(
  Uint8Array.from(atob($('core').textContent), (c) => c.charCodeAt(0)),
  caldera,
);
const table = turntable($('model')),
  modelsHere = models(materials());
const entries = portraits.filter((u) => factions[u.team] === u.faction);
const number = (n) => String(n).padStart(2, '0');
const mission = {
  human: '驻场装配　 /　前线抢修　 /　残骸回收',
  shell: '基床自生长　 /　离壳与接管　 /　扎根扩张',
  array: '折叠构架　 /　采集节点联网　 /　交叉观测',
};
const codes = { human: 'HUMAN INDUSTRY', shell: 'SHELL COLONIES', array: 'THE ARRAY' };
const production = {
  human: '采矿车运送预付的建材，贴近地基组装。车辆离场会停工，另一台空车可以免费接手。',
  shell: '采集壳铺设基床，完成 35% 后就能离开。其余部分会自行生长。',
  array: '采集节点运来折叠构架，停靠基座，竖起支架后扣合顶梁。节点离场会停工，其他节点可接替。',
};
const lookup = (f, k) => entries.find((e) => e.faction === f && e.kind === k);
const link = (entry, label) =>
  '<button data-entry="' + entries.indexOf(entry) + '">' + label + ' ↗</button>';
const pressed = (el, on) => {
  if (el.getAttribute('aria-pressed') !== String(on)) el.setAttribute('aria-pressed', String(on));
};
let active,
  entry,
  elapsed = 0,
  mode = 'action',
  paused = false,
  chosen,
  last,
  dirty = true;
const access = () => core.catalog[entry.faction][entry.kind];
const format = (price) =>
  '<span><b>' +
  price.price +
  '</b> 材料</span>' +
  (price.rare ? '<span><b>' + price.rare + '</b> 精材</span>' : '') +
  '<span><b>' +
  price.time / HZ +
  '</b> 秒</span>';
$('factions').innerHTML = factions
  .map((f) => '<button data-faction="' + f + '">' + icon(f) + names[f] + '</button>')
  .join('');
function list() {
  const q = $('find').value.toLowerCase().trim();
  const matches = entries.filter((u) =>
    q
      ? [names[u.faction], u.kind, ...catalogText[u.faction][u.kind]].some((s) =>
          s.toLowerCase().includes(q),
        )
      : u.faction === entry.faction,
  );
  let html = '';
  for (const f of factions)
    for (const m of [true, false]) {
      const row = matches.filter((u) => u.faction === f && mobile(u.kind) === m);
      if (!row.length) continue;
      html +=
        '<div class="partition"><span>' +
        (q ? names[f] + ' · ' : '') +
        (m ? '机动单位' : '建筑') +
        '</span><span>' +
        number(row.length) +
        '</span></div>';
      for (const u of row)
        html +=
          '<button data-entry="' +
          entries.indexOf(u) +
          '" class="item" aria-pressed="' +
          (u === entry) +
          '">' +
          portrait(u) +
          unitName(u) +
          '<span class="serial">' +
          number(entries.indexOf(u) + 1) +
          '</span></button>';
    }
  $('shelf').innerHTML = html || '<span class="empty">没有匹配的条目</span>';
  if (!q)
    $('shelf')
      .querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function attributes(f, k, s) {
  const out = stats(f, k, s);
  if (k === 'bulwark') out.push(['正面装甲', s.armour + (s.shield ?? 4)]);
  if (f === 'shell' && k === 'tank') out.push(['黏液附着', (s.resin ?? 25) / HZ + ' s']);
  if (s.fix) out.push(['交叉射程', +(s.range + s.fix).toFixed(2)]);
  return out;
}
function research(key) {
  chosen = key;
  const { faction: f, kind: k } = entry,
    base = access();
  $('projects').innerHTML = technology
    .map(
      (t) =>
        '<button data-tech="' +
        t +
        '" aria-pressed="' +
        (key === t) +
        '">' +
        projectName(t, f) +
        '</button>',
    )
    .join('');
  const initial = attributes(f, k, base),
    next = attributes(f, k, upgraded(base, k, f, key ? [key] : []));
  $('facts').innerHTML = next
    .map(([label, val], i) => {
      const prev = initial[i][1];
      const changed = val !== prev;
      return (
        '<div><dt>' +
        label +
        '</dt><dd' +
        (changed ? ' class="up"' : '') +
        '>' +
        (changed ? prev + ' → ' : '') +
        val +
        '</dd></div>'
      );
    })
    .join('');
  $('basis').textContent = key ? '单项预览' : '基础数值';
  const host = key === 'mastery' ? industry[f].site : 'lab';
  $('lab').innerHTML = k === host ? '本建筑研发' : link(lookup(f, host), unitName(lookup(f, host)));
  if (!key) {
    $('experiment').textContent = '每方同时研究一项。完成任一基础研究，才能在专属建筑研发进阶兵种。';
  } else {
    const p = core.projects[key];
    $('experiment').innerHTML =
      '<strong>' +
      p.price +
      ' 材料　' +
      p.rare +
      ' 精材　' +
      p.time / HZ +
      ' 秒</strong><p>' +
      projectEffects[projectKey(key, f)] +
      (key === 'mastery' ? ' 需要已完成至少一项基础研究。' : '') +
      '</p>';
  }
}
function lineMode() {
  return entry.kind === 'factory' && mode === 'action';
}
function pause(value) {
  if (!value && lineMode() && elapsed >= buildSeconds) elapsed = 0;
  paused = value;
  $('pause').textContent = value ? '▷' : 'Ⅱ';
  dirty = true;
}
function switchMode(m) {
  mode = m;
  for (const el of document.querySelectorAll('[data-mode]')) pressed(el, el.dataset.mode === m);
  $('scrub').hidden = m !== 'build' && !lineMode();
  $('time').setAttribute('aria-label', lineMode() ? '出兵演示进度' : '施工进度');
  elapsed = 0;
  pause(false);
}
function show(u, push = true) {
  if (!u) return;
  const { faction: f, kind: k, team } = u;
  const [name, desc] = catalogText[f][k];
  entry = u;
  const spec = access();
  if (push) history.replaceState(null, '', '#' + f + '/' + k);
  document.body.dataset.faction = f;
  document.title = name + ' · ' + names[f] + '　/　REDSHIFT' + exportTime;
  for (const el of $('factions').children) pressed(el, el.dataset.faction === f);
  const category = mobile(k) ? (flying(k) ? '空中单位' : '地面单位') : '建筑';
  $('count').textContent = 'INDEX　' + number(entries.indexOf(u) + 1) + '　/　' + entries.length;
  $('origin').textContent = codes[f] + '　·　' + number(entries.indexOf(u) + 1);
  $('class').textContent = names[f] + '　 /　' + category;
  $('code').textContent = k.toUpperCase();
  $('trait').textContent = mission[f];
  $('name').textContent = name;
  $('profile').textContent = desc;
  $('source').innerHTML =
    link(lookup(f, madeBy(k)), sourceLabel(f, k)) +
    (spec.requires ? '　需' + link(lookup(f, spec.requires), catalogText[f][spec.requires][0]) : '') +
    (spec.requiresTech ? ' · ' + projectName(spec.requiresTech, f) : '') +
    format(spec);
  $('note').textContent = mobile(k)
    ? {
        warden: '改装需空载，沿用原采集壳的耐久。',
        pilot: '也可从己方作战壳脱离。',
        truck: '每支队伍开局配有三个采集单位。',
      }[k] || ''
    : (large(u) ? '占地 3 × 3。' : '占地 1 × 1。') +
      production[f] +
      (f === 'shell' && k === 'hq' ? '也可消耗采集壳与 105 材料原地扎根。' : '');
  $('note').hidden = !$('note').textContent;
  const action = document.querySelector('[data-mode=action]');
  action.textContent =
    k === 'factory'
      ? '出兵'
      : k === 'lab' || k === industry[f].site
        ? '研发'
        : k === 'truck'
          ? '采掘'
          : spec.damage
            ? '攻击'
            : '运作';
  document.querySelector('[data-mode=build]').hidden = mobile(k);
  list();
  research(null);
  active?.release();
  const model = { ...displayUnit(team, f, k, spec.hp), duration: spec.time };
  const a = modelsHere.create(model, hasDetail(k) || special(model), true);
  active = specimen(a, model, releaseActor, modelsHere);
  table.show(active, k);
  switchMode(mode === 'build' && mobile(k) ? 'action' : mode);
}
function change(delta) {
  const matches = Array.from($('shelf').querySelectorAll('.item'), (el) => entries[+el.dataset.entry]);
  if (matches.length)
    show(matches[(Math.max(0, matches.indexOf(entry)) + delta + matches.length) % matches.length]);
}
$('find').oninput = list;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { faction, entry: id, mode: m, tech } = b.dataset;
  if (faction) {
    $('find').value = '';
    show(lookup(faction, entry.kind) || lookup(faction, 'tank'));
  } else if (id !== undefined) {
    $('find').value = '';
    show(entries[+id]);
  } else if (m) switchMode(m);
  else if (tech) research(tech === chosen ? null : tech);
});
$('pause').onclick = () => pause(!paused);
$('rotate').onclick = () => {
  table.rotating = !table.rotating;
  dirty = true;
};
$('reset').onclick = () => {
  table.reset();
  dirty = true;
};
$('minus').onclick = () => {
  table.zoomBy(0.9);
  dirty = true;
};
$('plus').onclick = () => {
  table.zoomBy(1.1);
  dirty = true;
};
$('time').oninput = () => {
  pause(true);
  elapsed = (+$('time').value / 1000) * buildSeconds;
};
for (const event of ['wheel', 'pointermove', 'pointerdown'])
  $('model').addEventListener(event, () => {
    dirty = true;
  });
window.addEventListener('resize', () => {
  dirty = true;
});
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    $('find').value = '';
    $('find').blur();
    list();
    return;
  }
  if (document.activeElement === $('find')) {
    if (e.key === 'Enter') {
      $('shelf').querySelector('.item')?.click();
      $('find').blur();
    }
    return;
  }
  if (e.key === '/') {
    $('find').focus();
    e.preventDefault();
  } else if (e.code === 'Space') {
    e.preventDefault();
    pause(!paused);
  } else if (e.target !== $('time') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    change(e.key === 'ArrowLeft' ? -1 : 1);
  }
});
function render(ts) {
  if (!paused && last) elapsed += Math.min(0.08, (ts - last) / 1000);
  last = ts;
  if (!paused || dirty) {
    const line = lineMode();
    if (line && elapsed >= buildSeconds) {
      elapsed = buildSeconds;
      pause(true);
    }
    const v = line ? elapsed / buildSeconds : mode === 'build' ? siteProgress(elapsed) : 1;
    if (mode === 'build' || line) {
      $('time').value = Math.round(v * 1000);
      $('percent').textContent = Math.floor($('time').valueAsNumber / 10) + '%';
      const phase = (line ? linePhase : sitePhase)(entry.faction, v);
      $('phase').textContent = phase;
      $('time').setAttribute('aria-valuetext', phase + ' ' + $('percent').textContent);
    }
    active.pose(elapsed, line ? 'line' : mode, v);
    table.draw(elapsed * 1000, mode === 'build', line ? v : null);
    pressed($('rotate'), table.rotating);
    dirty = false;
  }
  requestAnimationFrame(render);
}
const route = () =>
  show(lookup(...location.hash.slice(1).split('/')) || lookup('human', 'factory'), false);
window.addEventListener('hashchange', route);
route();
render(performance.now());
