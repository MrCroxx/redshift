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
  airfield,
} from '../roster.js';
import { portrait, portraits } from './cast/sheet.js';
import { icon } from './cast/common.js';
import { materials } from './geometry.js';
import { models, releaseActor } from './actors.js';
import { hasDetail } from './pbr.js';
import { special } from './expedition/rig.js';
import { turntable, displayUnit, stats } from './expedition/guide.js';
import { linePhase } from './expedition/line-study.js';
import { specimen, buildSeconds, siteProgress, sitePhase } from './expedition/demo.js';
import {
  sourceLabel,
  options,
  shelves,
  layers,
  related,
  projectGate,
  previewKind,
  productionLine,
  searchTerms,
} from './expedition/handbook.js';
import { catalogText, projectName, projectEffect, unitName } from '../lexicon.js';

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
  array: '折叠构架　 /　采集机联网　 /　交叉观测',
};
const codes = { human: 'HUMAN', shell: 'SYMBIOTE', array: 'ARRAY' };
const production = {
  human: '工程车运送预付的建材，贴近地基组装。车辆离场会停工，另一台空车可以免费接手。',
  shell: '工螺铺设基床，完成 35% 后就能离开。其余部分会自行生长。',
  array: '采集机运来折叠构架，停靠基座，竖起支架后扣合顶梁。中途离场会停工，其他采集机可接替。',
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
let category = 'all',
  techList = false;
const selectedLayer = (u) => core.catalog[u.faction][u.kind].layer;
const filters = $('categories');
filters.innerHTML = Object.entries(shelves)
  .map(([id, name]) => '<button data-category="' + id + '">' + name + '</button>')
  .join('');
function list() {
  const q = $('find').value.toLowerCase().trim();
  for (const b of filters.children) pressed(b, !q && b.dataset.category === category);
  const words = q.split(/\s+/);
  const lookupText = (row) =>
    !q || words.every((word) => row.some((s) => s.toLowerCase().includes(word)));
  let html = '';
  function section(label, rows) {
    if (!rows.length) return;
    html +=
      '<div class="partition"><span>' +
      label +
      '</span><span>' +
      number(rows.length) +
      '</span></div>' +
      rows.join('');
  }
  for (const f of factions) {
    if (!q && f !== entry.faction) continue;
    const lead = q ? names[f] + ' · ' : '';
    for (const [layer, label] of Object.entries(layers)) {
      if (!q && category !== 'all' && category !== layer) continue;
      section(
        lead + label,
        entries
          .filter(
            (u) =>
              f === u.faction &&
              selectedLayer(u) === layer &&
              lookupText([names[f], ...searchTerms(u, core.catalog[f][u.kind])]),
          )
          .map(
            (u) =>
              '<button class="item" data-entry="' +
              entries.indexOf(u) +
              '" aria-pressed="' +
              (u === entry) +
              '" title="' +
              core.catalog[f][u.kind].role +
              '">' +
              portrait(u) +
              unitName(u) +
              '<span class="serial">' +
              number(entries.indexOf(u) + 1) +
              '</span></button>',
          ),
      );
    }
    if (!q && category !== 'research') continue;
    for (const [k, s] of Object.entries(core.catalog[f])) {
      if (!s.projects) continue;
      const host = lookup(f, k);
      section(
        lead + s.name,
        s.projects
          .filter((t) => {
            const target = entries.find(
              (u) => u.faction === f && core.catalog[f][u.kind].requiresTech === t,
            );
            return lookupText([
              names[f],
              t,
              projectName(t, f),
              s.name,
              ...(target ? searchTerms(target, core.catalog[f][target.kind]) : []),
            ]);
          })
          .map(
            (t) =>
              '<button class="item study" data-project="' +
              t +
              '" data-side="' +
              f +
              '" aria-pressed="' +
              (chosen === t && f === entry.faction) +
              '" title="' +
              projectEffect(t, f) +
              '">' +
              portrait(host) +
              projectName(t, f) +
              '<span class="serial">' +
              core.projects[t].time / HZ +
              's</span></button>',
          ),
      );
    }
  }
  $('shelf').innerHTML = html || '<span class="empty">没有匹配的条目</span>';
  if (!q) revealEntry();
}
// Only move the shelf. Resizing between the vertical and horizontal
// layouts must not pull a reader away from the research notes below.
function revealEntry() {
  const shelf = $('shelf');
  const current = shelf.querySelector('[aria-pressed=true]');
  if (!current) return;
  const r = current.getBoundingClientRect(),
    box = shelf.getBoundingClientRect();
  if (shelf.scrollWidth > shelf.clientWidth) {
    const pad = parseFloat(getComputedStyle(shelf).scrollPaddingLeft) || 0;
    if (r.left < box.left + pad || r.right > box.right)
      shelf.scrollLeft += (r.left + r.right - box.left - box.right - pad) / 2;
  } else if (r.top < box.top) shelf.scrollTop += r.top - box.top;
  else if (r.bottom > box.bottom) shelf.scrollTop += r.bottom - box.bottom;
}
new ResizeObserver(revealEntry).observe($('shelf'));
function attributes(f, k, s) {
  const out = stats(f, k, s);
  if (k === 'bulwark') out.push(['正面装甲', s.armour + (s.shield ?? 4)]);
  if (f === 'shell' && k === 'tank') out.push(['黏液附着', (s.resin ?? 25) / HZ + ' s']);
  if (s.fix) out.push(['交叉射程', +(s.range + s.fix).toFixed(2)]);
  return out;
}
function research(key, save = true) {
  chosen = key;
  const { faction: f, kind: k } = entry,
    roster = core.catalog[f],
    base = access();
  const relevant = related(roster, f, k);
  const keys = techList ? technology : relevant;
  $('all-projects').textContent = techList ? '只看相关' : '全部 ' + technology.length;
  pressed($('all-projects'), techList);
  $('projects').innerHTML = keys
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
  const initial = new Map(attributes(f, k, base)),
    next = attributes(f, k, upgraded(base, k, f, key ? [key] : []));
  $('facts').innerHTML = next
    .map(([label, val]) => {
      const prev = initial.get(label),
        changed = String(prev) !== String(val);
      return (
        '<div><dt>' +
        label +
        '</dt><dd' +
        (changed ? ' class="up"' : '') +
        '>' +
        (changed && prev !== undefined ? prev + ' → ' : '') +
        val +
        '</dd></div>'
      );
    })
    .join('');
  $('basis').textContent = key ? projectName(key, f) + ' · 单项预览' : '基础数值';
  const host = key ? core.projects[key].byFaction[f] : null;
  $('lab').innerHTML = host ? (k === host ? '本建筑研发' : link(lookup(f, host), roster[host].name)) : '';
  if (!key) {
    $('experiment').textContent = '每方同时研究一项。选择研究可预览对当前单位的影响。';
  } else {
    const p = core.projects[key],
      gate = projectGate(p, f);
    const example = previewKind(roster, f, key, k);
    const depends =
      p.requiresAny?.length === 1
        ? '<button data-project="' + p.requiresAny[0] + '" data-side="' + f + '">' + gate + ' ↗</button>'
        : gate
          ? link(lookup(f, 'lab'), gate)
          : '';
    $('experiment').innerHTML =
      '<strong>' +
      p.price +
      ' 材料　' +
      p.rare +
      ' 精材　' +
      p.time / HZ +
      ' 秒</strong><p>' +
      projectEffect(key, f) +
      '</p>' +
      '<div class="requires">' +
      depends +
      (example && example !== k
        ? '<button data-preview="' + example + '">查看' + roster[example].name + ' ↗</button>'
        : '') +
      '</div>';
  }
  // The same URL can be copied whether opened from the unit or research shelf.
  if (save) history.replaceState(null, '', '#' + f + '/' + k + (key ? '/' + key : ''));
  for (const t of $('shelf').querySelectorAll('[data-project]'))
    pressed(t, t.dataset.side === f && t.dataset.project === key);
}
function showTech(f, t, pick) {
  const preferred = pick ?? previewKind(core.catalog[f], f, t, entry.kind);
  show(lookup(f, preferred), true, t);
}
$('all-projects').onclick = () => {
  techList = !techList;
  research(
    techList || related(core.catalog[entry.faction], entry.faction, entry.kind).includes(chosen)
      ? chosen
      : null,
  );
};
function lineMode() {
  return productionLine(entry.kind) && mode === 'action';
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
function show(u, push = true, tech = null) {
  if (!u) return;
  const { faction: f, kind: k, team } = u;
  const [name, desc] = catalogText[f][k];
  entry = u;
  const spec = access();
  techList = false;
  $('detail').scrollTop = 0;
  document.body.dataset.faction = f;
  document.title = name + ' · ' + names[f] + '　/　REDSHIFT' + exportTime;
  for (const el of $('factions').children) pressed(el, el.dataset.faction === f);
  const category = mobile(k) ? (flying(k) ? '空中单位' : '地面单位') : '建筑';
  $('count').textContent = 'INDEX　' + number(entries.indexOf(u) + 1) + '　/　' + entries.length;
  $('origin').textContent = codes[f] + '　/　' + spec.role;
  $('class').textContent = names[f] + '　 /　' + category;
  $('code').textContent = spec.damage
    ? spec.air
      ? '对地　对空'
      : '仅对地'
    : spec.layer === 'building'
      ? '设施'
      : '非战斗';
  $('trait').textContent = mission[f];
  $('name').textContent = name;
  $('profile').textContent = desc;
  $('source').innerHTML =
    link(lookup(f, spec.production.by), sourceLabel(core.catalog[f], k)) +
    (spec.requires ? '需 ' + link(lookup(f, spec.requires), core.catalog[f][spec.requires].name) : '') +
    (spec.requiresTech
      ? '<button data-tech-link="' +
        spec.requiresTech +
        '">研究 · ' +
        projectName(spec.requiresTech, f) +
        ' ↗</button>'
      : '') +
    '<div class="cost">' +
    format(spec) +
    '</div>';
  const { product, unlocks } = options(core.catalog[f], k);
  const ties = $('ties');
  ties.innerHTML = [
    ['出产', product],
    ['解锁', unlocks],
  ]
    .filter(([, v]) => v.length)
    .map(
      ([label, keys]) =>
        '<div>' +
        label +
        '　' +
        keys.map((kind) => link(lookup(f, kind), core.catalog[f][kind].name)).join('') +
        '</div>',
    )
    .join('');
  ties.hidden = !ties.innerHTML;
  $('note').textContent = mobile(k)
    ? {
        warden: '改装需空载，沿用原工螺的耐久。',
        pilot: '也可从己方作战壳脱离。',
        truck: '每支队伍开局配有三个采集单位。',
      }[k] || ''
    : (large(u) ? '占地 3 × 3。' : '占地 1 × 1。') +
      production[f] +
      (f === 'shell' && k === 'hq' ? '也可消耗工螺与 105 材料原地扎根。' : '');
  $('note').hidden = !$('note').textContent;
  const action = document.querySelector('[data-mode=action]');
  action.textContent = airfield(k)
    ? '起飞'
    : k === 'factory'
      ? '出兵'
      : spec.projects?.length
        ? '研发'
        : k === 'truck'
          ? '采掘'
          : spec.damage
            ? '攻击'
            : '运作';
  document.querySelector('[data-mode=build]').hidden = mobile(k);
  research(tech, push);
  list();
  active?.release();
  const model = { ...displayUnit(team, f, k, spec.hp), duration: spec.time };
  const a = modelsHere.create(model, hasDetail(k) || special(model), true);
  active = specimen(a, model, releaseActor, modelsHere);
  table.show(active, k);
  switchMode(mode === 'build' && mobile(k) ? 'action' : mode);
}
function change(delta) {
  const items = Array.from($('shelf').querySelectorAll('.item'));
  const i = items.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  if (items.length) items[(Math.max(0, i) + delta + items.length) % items.length].click();
}
$('find').oninput = list;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { faction, entry: id, mode: m, tech, category: tab, project, side, preview } = b.dataset;
  if (b.dataset.techLink) {
    research(b.dataset.techLink);
    $('experiment').scrollIntoView({ block: 'nearest' });
  } else if (tab) {
    $('find').value = '';
    category = tab;
    if (tab === 'research') showTech(entry.faction, chosen || 'weapons');
    else if (tab !== 'all' && selectedLayer(entry) !== tab)
      show(entries.find((x) => x.faction === entry.faction && selectedLayer(x) === tab));
    else list();
  } else if (faction) {
    $('find').value = '';
    if (category === 'research') showTech(faction, chosen || 'weapons');
    else {
      const kin = lookup(faction, entry.kind);
      show(
        kin ||
          entries.find((x) => x.faction === faction && selectedLayer(x) === category) ||
          lookup(faction, 'tank'),
      );
    }
  } else if (id !== undefined) {
    $('find').value = '';
    const target = entries[+id];
    if (category !== 'all' && category !== selectedLayer(target)) category = selectedLayer(target);
    const preserve = b.closest('#lab') && chosen;
    show(target, true, preserve || null);
  } else if (project) {
    $('find').value = '';
    category = 'research';
    showTech(side, project);
  } else if (preview) {
    category = core.catalog[entry.faction][preview].layer;
    showTech(entry.faction, chosen, preview);
  } else if (m) switchMode(m);
  else if (tech) {
    if (category === 'research') {
      if (chosen !== tech) showTech(entry.faction, tech);
    } else research(tech === chosen ? null : tech);
  }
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
      const q = $('find').value.trim();
      const results = Array.from($('shelf').querySelectorAll('.item'));
      const exact = results.find((b) =>
        b.dataset.project
          ? projectName(b.dataset.project, b.dataset.side) === q
          : unitName(entries[+b.dataset.entry]) === q,
      );
      (exact ?? results[0])?.click();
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
      const phase = (line ? linePhase : sitePhase)(entry.faction, v, entry.kind);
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
const route = () => {
  const [f, k, tech] = location.hash.slice(1).split('/');
  const u = lookup(f, k) ?? lookup('human', 'factory');
  const project = related(core.catalog[u.faction], u.faction, u.kind).includes(tech) ? tech : null;
  category = 'all';
  $('find').value = '';
  show(u, false, project);
};
window.addEventListener('hashchange', route);
route();
render(performance.now());
