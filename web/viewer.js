import { ease } from './kinematics.js';
import { chapters } from './cast/chapters.js';
import { siteChapters, lineChapters, strategyChapters } from '../skirmish.js';
import { guide } from './expedition/guide.js';
import { framing, volleyDirector } from './director.js';
import { fighter, mapNames, teamNames, openingNames, names as factionNames } from '../roster.js';
import { board } from './cast/board.js';
import { report } from './cast/report.js';
import { inspectionCard, pulseTrack } from './cast/inspection.js';
import { clock, stamp, icon, eventText, faction, updateText } from './cast/common.js';
import { navigation } from './cast/navigation.js';
import { chooseMatch } from './expedition/matches.js';
import { unitName } from '../lexicon.js';
import { tacticalLayers, legend } from './expedition/layers.js';
import { sampleNames } from './expedition/probe.js';
import { minimap } from './cast/minimap.js';
import { overlay, focusReport, perspective, reportLine, media, sectorLine, label } from './intel.js';
import { engine, HZ, W, H } from '../engine.js';
import { playback } from './playback.js';
import { renderer } from './render.js';
import { orderOverlay } from './order-overlay.js';
const $ = (q) => document.querySelector(q),
  page = $('main');
const {
  log,
  setup,
  scene: requested,
  labelMatches,
} = chooseMatch(JSON.parse($('#record').textContent), $('#matches'), page.dataset.cue);
const game = engine(
  Uint8Array.from(atob($('#core').textContent), (c) => c.charCodeAt(0)),
  setup,
  { compactFog: true },
);
const tape = playback(game, log);
const names = log?.names || teamNames.slice(0, game.teams.length);
const triple = game.teams.length === 3;
const teamLabel = (t) => ['橙方', '蓝方', '紫方'][t];
const base = game.homes[0];
const chooseAction = volleyDirector();
if (triple) {
  page.classList.add('triple');
  for (const [parent, tag, id, classes] of [
    ['header', 'div', 'third', 'score'],
    ['#rails', 'div', 'rail2', 'rail side-2'],
  ]) {
    const item = document.createElement(tag);
    item.id = id;
    item.className = classes;
    $(parent).append(item);
  }
  const eye = document.createElement('button');
  eye.dataset.team = '2';
  eye.textContent = '紫方';
  eye.className = 'side-2';
  eye.title = '紫方情报（G）';
  $('#eyes').append(eye);
}
if (setup) {
  $('#place').textContent = mapNames[setup.map];
  if (new Set(setup.factions).size === setup.factions.length)
    for (const [team, f] of setup.factions.entries()) {
      const b = $('#eyes [data-team="' + team + '"]');
      b.textContent = factionNames[f];
    }
}
document.title = document.title.replace(
  '自动对战',
  (setup ? mapNames[setup.map] : '第六泵站') +
    (triple ? ' · 三族混战' : log ? ' · 对战回放' : ' · 自动对战'),
);
const scene = renderer($('#field'), game.land, setup, game.homes);
scene.prepare(game.catalog);
const quality = $('#quality');
try {
  scene.quality.choose(localStorage.getItem('redshift.quality'));
} catch {
  /* Some offline viewers disable local storage. */
}
quality.value = scene.quality.mode;
quality.onchange = () => {
  scene.quality.choose(quality.value);
  try {
    localStorage.setItem('redshift.quality', quality.value);
  } catch {
    /* session only */
  }
  quality.blur();
  menu(false);
  dirty = true;
};
const paintMap = minimap($('#map'), game.land, scene);
let finished = false;
let paused = false,
  wide = false,
  close = false,
  speed = 1,
  acc = 0,
  tail = 0,
  staged = false;
let inspection = null,
  dragging = false;
const progress = $('#progress');
// The recording keeps its score and map at rest. Bring secondary
// controls back on pointer, keyboard or touch, including paused replays.
let retreatTimer = 0;
function revealTools() {
  if (page.classList.contains('quiet')) page.classList.remove('quiet');
  if (retreatTimer) clearTimeout(retreatTimer);
  retreatTimer = setTimeout(() => {
    retreatTimer = 0;
    if (!paused && !modalOpen && !dragging && !nav.active && !inspection) page.classList.add('quiet');
  }, 4100);
}
for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'focusin'])
  window.addEventListener(type, revealTools, { passive: true });
let { frame: now, views } = tape.reset();
const miner = now.units.find((u) => u.team === 0 && u.kind === 'truck');
const firstHaul = log
  ? log.mining
  : { id: miner.id, team: miner.team, tick: 0, end: Infinity, amount: views[0].mining.payload };
const opening = () => ({ x: base[0] + 2.5, y: base[1] - 2.15, detail: 0, orbit: 0 });
let focus = opening(),
  width = 26.5,
  action = null,
  last = 0;
const layers = tacticalLayers($('#analysis'), game, scene);
const sample = document.createElement('select');
sample.id = 'signal-sample';
sample.setAttribute('aria-label', '假设信号源');
for (const [value, label] of Object.entries(sampleNames)) sample.add(new Option(label, value));
sample.onchange = () => {
  dirty = true;
};
let layer = 'plain',
  probeTile = null;
const highlights = ['sound', 'tremor', 'cross', 'transfer', 'ridge'];
const shotMark = (kind) => kind === 'cross' || kind === 'ridge';
const fullView = (kind) => shotMark(kind) || kind === 'transfer';
function showLayer(key) {
  layer = key;
  if (key === 'plain') $('#analysis').hidden = true;
  probeTile = null;
  page.classList.toggle('inspectable', key === 'relief' || key === 'reception');
  for (const b of document.querySelectorAll('#layers button'))
    b.classList.toggle('on', b.id === layer || b.id === inspection?.kind);
  $('#layers-toggle').classList.toggle('on', layer !== 'plain');
  const note = legend(key, intel?.faction, inspection?.kind, inspection?.cue);
  const el = $('#layer-note');
  el.hidden = !note;
  if (note) {
    const b = document.createElement('b');
    b.textContent = note[0];
    el.replaceChildren(b);
    if (key === 'reception') el.append(sample);
    el.append(note[1]);
    if (page.classList.contains('inspectable')) {
      const pin = document.createElement('small');
      pin.textContent = key === 'relief' ? '点击地面核对距离与视野' : '点地面试算传播路径和损耗 / 上限';
      el.append(pin);
    }
  }
  dirty = true;
}
function menu(visible) {
  $('#layers').hidden = !visible;
  $('#layers-toggle').setAttribute('aria-expanded', String(visible));
}
$('#layers-toggle').onclick = () => menu($('#layers').hidden);
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#tools,#layers')) menu(false);
});
for (const button of document.querySelectorAll('#layers button'))
  button.onclick = () => {
    menu(false);
    if (highlights.includes(button.id)) return inspect(button.id);
    endInspection();
    showLayer(button.id);
  };
function probe(event) {
  if (!page.classList.contains('inspectable')) return false;
  const p = scene.pick(event.clientX, event.clientY);
  probeTile = p && probeTile?.x === p.x && probeTile.y === p.y ? null : p;
  dirty = true;
  return true;
}
const paint = overlay($('#intel'), !!setup);
const markOrders = orderOverlay($('#orders'), scene);
let pov = -1,
  intel = null;
let dirty = true;
for (const event of ['resize', 'click', 'load', 'fullscreenchange'])
  window.addEventListener(
    event,
    () => {
      dirty = true;
    },
    true,
  );
new ResizeObserver(() => {
  dirty = true;
}).observe(page);
let modalOpen = false,
  messageTimer;
let observed,
  farthest = log?.tick || 0,
  bookmark = null;
function toast(text) {
  clearTimeout(messageTimer);
  const label = $('#toast');
  label.hidden = false;
  label.textContent = text;
  messageTimer = setTimeout(() => {
    label.hidden = true;
    label.textContent = '';
  }, 2250);
}
function modal(open) {
  modalOpen = open;
  menu(false);
  $('#help').hidden = true;
  nav.stop();
  last = 0;
  dirty = true;
}
const nav = navigation({
  scene,
  pose: () => ({ x: focus.x, y: focus.y, width }),
  units: () => perspective(now, intel).units,
  deposits: () => intel?.deposits ?? now.deposits,
  probe,
  toast,
  pov: () => pov,
  begin() {
    endInspection();
    $('#review').hidden = true;
    $('#result').hidden = true;
    wide = close = false;
    for (const b of ['auto', 'wide', 'close']) $('#' + b).classList.remove('on');
    for (const k of Object.keys(velocity)) velocity[k] = 0;
  },
  change() {
    dirty = true;
  },
});
let evidencePoint;
function inspectArea(p, team, instant = false) {
  evidencePoint = focusReport(observed?.teams[pov], p);
  nav.clear();
  // An engagement can be decided well before the reserves come into
  // weapon range. Frame the approach too, using only this commander's
  // current observation. A patrol waypoint is just a map coordinate.
  const friendly = views[team]?.own.filter(
    (u) => fighter(u.kind) && !u.down && !u.vacant && Math.hypot(u.x - p.x, u.y - p.y) < 19,
  );
  nav.survey(p, 7.1, friendly, instant);
  if (instant) direct(0);
}
const boards = board({
  game,
  names,
  tape,
  locate: nav.locate,
  inspectArea,
  reviewEvidence(point, team) {
    if ((pov !== -1 && pov !== team) || point.tick > now.tick) return;
    if (pov !== team) $('#eyes [data-team="' + team + '"]').click();
    markReturn(point.tick);
    jump(point.tick, true);
    boards.open('army', team);
    inspectArea(point, team, true);
  },
  revisit,
  selection: () => nav.chosen,
});
const card = inspectionCard({ scene, nav, game, toast });
if (setup)
  guide(
    game,
    scene,
    () => modal(true),
    () => modal(false),
    () => observed?.teams.flatMap((s) => s.units).find((u) => u.id === nav.chosen),
  );
else for (const id of ['plain', 'reception', 'links', 'relief']) $('#' + id).hidden = true;
const ticks = pulseTrack(tape);
const summary = report({
  snapshot: () => tape.stats(pov),
  history: () => tape.history(pov),
  jump: (t) => {
    markReturn(t);
    jump(t, true);
  },
  revisit,
  modal,
});
function markReturn(t) {
  if (now.tick <= t || (bookmark && now.tick < bookmark.tick)) return;
  bookmark = { tick: now.tick, wide, close, evidencePoint, camera: nav.active ? { ...nav.pose } : null };
  $('#backmark').hidden = false;
  $('#backmark').textContent = '返回 ' + stamp(bookmark.tick);
}
function clearReturn() {
  bookmark = null;
  $('#backmark').hidden = true;
}
$('#backmark').onclick = () => {
  if (!bookmark) return;
  const saved = bookmark;
  clearReturn();
  view(saved.wide, saved.close);
  if (saved.camera) nav.recall(saved.camera);
  $('#toast').hidden = true;
  jump(saved.tick, true);
  evidencePoint = saved.evidencePoint;
  if (now.result >= 0) finish();
};
function revisit(e) {
  if (pov !== -1) return;
  const start = Math.max(0, e.tick - (e.type === 'lost' || e.type === 'disabled' ? 15 : 9));
  markReturn(start);
  view(false);
  jump(start, false);
  nav.incident(e);
  toast(clock(e.tick) + '　' + faction(e) + ' · ' + unitName(e) + ' ' + eventText[e.type]);
}
function cinema() {
  const clean = page.classList.toggle('clean');
  $('#show-ui').hidden = !clean;
  dirty = true;
}
$('#cinema').innerHTML = icon('film');
$('#cinema').onclick = $('#show-ui').onclick = cinema;
$('#dismiss-result').onclick = () => {
  $('#result').hidden = true;
};
if (log) $('#moments').textContent = '初次交火';
$('#report-open').insertAdjacentHTML('afterbegin', icon('sheet'));
function stage(events = false) {
  scene.present(
    perspective(now, intel),
    {
      cues: tape.cues(pov),
      paths: tape.paths(pov),
      departures: tape.departures(pov),
      repairs: tape.repairs(pov),
    },
    width,
    events,
  );
  staged = true;
}
for (const el of document.querySelectorAll('#eyes button')) {
  el.setAttribute('aria-pressed', String(pov === Number(el.dataset.team)));
  el.onclick = () => {
    if (pov === Number(el.dataset.team)) return;
    endInspection();
    nav.clear();
    clearReturn();
    $('#toast').hidden = true;
    $('#toast').textContent = '';
    $('#end-stats tbody').replaceChildren();
    evidencePoint = null;
    pov = Number(el.dataset.team);
    labelMatches(pov);
    nav.switchPins();
    if (pov !== -1) boards.side(pov);
    showBookmarks();
    for (const b of document.querySelectorAll('#eyes button')) {
      b.classList.toggle('on', b === el);
      b.setAttribute('aria-pressed', String(b === el));
    }
    restore(now.tick);
    hud();
    if (!$('#result').hidden) finish();
    showLayer(layer);
    // Changing perspective while paused keeps the identical framing.
    if (!paused && !wide) direct(4);
  };
}
// Live bookmarks belong to a decision snapshot. Only expose them after
// the observer's playhead actually reaches the report, never on prefetch.
const marks = game.teams.map(() => ({}));
function markReports() {
  if (log || now.tick !== views[0].tick) return;
  for (const v of views) {
    const m = marks[v.team];
    const note = (key, p) => {
      if (p && (!m[key] || m[key].tick > v.tick)) m[key] = { x: p.x, y: p.y, tick: v.tick };
    };
    note(
      'trace',
      v.contacts.find((c) => c.at === v.tick && c.channel !== 'scan'),
    );
    note(
      'scan',
      v.contacts.find((c) => c.at === v.tick && c.channel === 'scan'),
    );
    note('sight', v.enemies[0]);
  }
  if (!$('#review').hidden) updateMarks();
}
function step() {
  const before = now;
  ({ frame: now, views } = tape.advance());
  markReports();
  if (inspection?.kind === 'mining' && !log) {
    const { id } = inspection.cue;
    const truck = now.units.find((u) => u.id === id);
    if (!truck || truck.order !== 'mine') endInspection();
    else if (!truck.cargo && before.units.find((u) => u.id === id)?.cargo > 0)
      inspection.cue.end = now.tick;
  }
  intel = views[pov] || null;
  const collapse = tape.collapse(pov);
  // The last factory often falls in the pre-roll for a recovery. An
  // explicitly selected shot takes priority over an automatic camera cut.
  if (collapse && !activeChapter()) action = { ...collapse, holdUntil: collapse.tick + 2 * HZ };
  if (!intel) action = chooseAction(now.tick, now.shots, action);
}
function finish() {
  page.classList.remove('quiet');
  finished = true;
  setPaused(true);
  $('#result').hidden = false;
  $('#elapsed').textContent = stamp(now.tick);
  $('#end-stats tbody').innerHTML = tape
    .stats(pov)
    .teams.filter((s) => !s.hidden)
    .map(
      (s) =>
        `<tr class="side-${s.team}"><th scope="row">${icon(s.faction)}${faction(s)}</th><td>${s.army}</td><td>${s.lost}</td><td>${s.ore}</td></tr>`,
    )
    .join('');
  // Two teams can be running the same policy. A winner label should
  // identify the team even when both names on the scoreboards match.
  const winner = now.result;
  let label = '平局';
  if (winner < game.teams.length) {
    const name = names[winner];
    const identify = Object.hasOwn(openingNames, name) || names.filter((n) => n === name).length > 1;
    label =
      (identify
        ? teamLabel(winner) + (setup ? ' · ' + factionNames[setup.factions[winner]] : '')
        : name) + ' 获胜';
  }
  $('#result span').textContent = label;
}
// A critically damped camera keeps its velocity when the next shot changes
// the subject. Explicit jumps (bookmarks and paused camera changes) settle
// immediately. All framing targets come from the current perspective.
const velocity = {};
function follow(key, value, target, rate, dt) {
  if (dt >= 1) {
    velocity[key] = 0;
    return target;
  }
  const v = velocity[key] || 0,
    error = value - target;
  const movement = (v + rate * error) * dt;
  const f = Math.exp(-rate * dt);
  velocity[key] = (v - movement * rate) * f;
  return target + (error + movement) * f;
}
function activeChapter() {
  return pov === -1 && action?.holdUntil > now.tick ? action.chapter : null;
}
function direct(dt) {
  if (nav.active) {
    const p = nav.pose;
    focus = { x: p.x, y: p.y, detail: 0, orbit: 0, free: p };
    width = p.width;
    return;
  }
  delete focus.free;
  if (focus.returnFrom && (focus.returnFrom.elapsed += dt) >= 0.55) delete focus.returnFrom;
  const t = now.tick / 10,
    hot = action && now.tick - action.tick < 55;
  const aspect = page.clientWidth / page.clientHeight;
  const site = action?.arrival != null && activeChapter() && !wide && !inspection;
  const automatic = framing(now, intel, focus, action, aspect, game.homes);
  let dest = automatic,
    size = automatic.width;
  if (close && !inspection) size = hot ? Math.max(11.9, (action.span ?? 6) + 4.5) : 17.3;
  if (shotMark(inspection?.kind)) {
    const c = inspection.cue;
    const relays = c.observers.flatMap((eye) => eye.relay || []);
    const cluster = [c, ...c.observers, ...relays, { x: c.bx, y: c.by }];
    const x = cluster.map((v) => v.x),
      y = cluster.map((v) => v.y);
    dest = { x: (Math.max(...x) + Math.min(...x)) / 2, y: (Math.max(...y) + Math.min(...y)) / 2 - 0.45 };
    size = Math.max(
      14,
      Math.max(...x) - Math.min(...x) + 6,
      aspect * (Math.max(...y) - Math.min(...y) + 5) * 1.04,
    );
  } else if (['sound', 'tremor'].includes(inspection?.kind)) {
    const c = inspection.cue;
    const receivers = intel.own.filter(
      (u) => !u.build && ['microphone', 'well', 'augur', 'listener', 'pilot'].includes(u.kind),
    );
    const ear =
      receivers.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0] ||
      c;
    dest = { x: (ear.x + c.x) * 0.5, y: (ear.y + c.y) * 0.5 };
    size = Math.max(22, Math.abs(ear.x - c.x) + 11, (Math.abs(ear.y - c.y) + 10) * aspect * 0.86);
  } else if (inspection?.kind === 'tactics') {
    const { retreat, helper, tick } = inspection.cue;
    const a = now.units.find((u) => u.id === retreat.id) || retreat;
    const b = now.units.find((u) => u.id === helper.id) || helper;
    const split = Math.max(0, Math.min(0.25, (now.tick + acc - tick + 12) / 48));
    dest = {
      x: a.x + split * (b.x + retreat.x + helper.x - 3 * a.x),
      y: a.y + split * (b.y + retreat.y + helper.y - 3 * a.y),
    };
    size = Math.max(8.2, 5.45 * aspect);
  } else if (inspection?.kind === 'transfer') {
    const c = inspection.cue;
    const pilot = now.units.find((u) => u.id === c.pilot);
    const b = pilot && Math.hypot(pilot.x - c.x, pilot.y - c.y) < 3 ? pilot : c;
    dest = { x: c.x + (b.x - c.x) * 0.38, y: c.y + (b.y - c.y) * 0.38 };
    size = Math.max(4.75, aspect * 3.15);
  } else if (inspection?.kind === 'mining') {
    const truck = now.units.find((u) => u.id === inspection.cue.id);
    if (truck) {
      const cutting = truck.work > 0 && !truck.cargo && !truck.kit;
      const lead = cutting ? 0.47 : 0.07;
      dest = { x: truck.x + lead * Math.cos(truck.face), y: truck.y + lead * Math.sin(truck.face) };
      size = Math.max(cutting ? 3.67 : 4.65, (cutting ? 2.65 : 3.14) * aspect);
    }
  } else if (inspection) {
    const { x, y, id } = inspection.cue;
    dest = inspection.kind === 'repair' ? { x, y } : now.units.find((u) => u.id === id) || { x, y };
    size = Math.max(4.8, 2.95 * aspect);
  } else if (wide) {
    dest = { x: (W - 1) / 2, y: (H - 1) / 2 };
    size = Math.max(W + 4, (H + 3) * aspect);
  } else if (site && action.gate) {
    const travel = ease((now.tick + acc - action.arrival + 6) / 21);
    const offset = action.chapter === 'brood' ? 0.74 : 0.47 + travel * 0.65;
    dest = { x: action.x + action.dx * offset, y: action.y + action.dy * offset };
    size = Math.max(7.1, 4.71 * aspect) + (action.chapter === 'brood' ? 0.55 : travel * 0.83);
  } else if (site) {
    // An oblique view keeps the truck beside the moving machinery.
    // Open up for the approach, hold on the same socket after departure.
    const lead = Math.max(0, action.arrival - now.tick) / HZ;
    const pan = 0.156 + Math.min(0.33, lead * 0.19);
    dest = { x: action.x + action.dx * pan, y: action.y + action.dy * pan };
    size = Math.max(6.4, 4.34 * aspect) + 1.04 * lead;
  } else if (['incursion', 'advanced'].includes(activeChapter())) {
    dest = { x: action.x, y: action.y - 0.36 };
    const width = Math.max(13, action.span + 7);
    size = Math.max(width, aspect * width * 0.74);
  } else if (['expansion', 'rebuild', 'mobilize', 'research'].includes(activeChapter())) {
    // Keep the chosen site and its working perimeter together. The
    // general battle camera can still be restored at any time.
    dest = { x: action.x, y: action.y - 0.5 };
    size = close ? Math.max(7, 5.6 * aspect) : Math.max(14, 10 * aspect);
  } else if (close) {
    const framing = hot && !intel ? Math.max(7.5, (action.span ?? 6.5) + 2.55) : size * 0.63;
    size = Math.min(28, Math.max(framing, (framing * aspect) / 1.78));
  } else size = Math.min(52, Math.max(25, size));
  const rate =
    inspection?.kind === 'mining'
      ? 10.5
      : wide
        ? 8.7
        : action?.holdUntil > now.tick
          ? 6.5 * Math.max(1, Math.min(speed, 2.5))
          : hot
            ? 4.43
            : 2.74;
  focus.x = follow('x', focus.x, dest.x, rate, dt);
  focus.y = follow('y', focus.y, dest.y, rate, dt);
  const orbit = site
    ? action.angle
    : inspection?.kind === 'mining'
      ? 1.44
      : inspection?.kind === 'tactics'
        ? 0.55
        : 0;
  focus.orbit = follow('orbit', focus.orbit ?? 0, orbit, 3.3, dt);
  const detail = {
    sound: 0,
    tremor: 0,
    cross: 0.12,
    ridge: 0.12,
    transfer: 1.05,
    repair: 0.49,
    tactics: 0.85,
    mining: 1.16,
    damage: 1.16,
  };
  focus.detail = follow(
    'detail',
    focus.detail,
    site ? 1.06 : inspection ? (detail[inspection.kind] ?? 0) : +close,
    6,
    dt,
  );
  width = follow('width', width, size, rate, dt);
}
function position(tick) {
  updateText($('#stamp'), stamp(tick));
  progress.setAttribute('aria-valuetext', stamp(tick));
  progress.style.setProperty('--position', (100 * tick) / Math.max(farthest, 1) + '%');
}
function hud() {
  updateText($('time'), clock(now.tick));
  if (log) {
    const chapter = !nav.active && !wide && activeChapter();
    updateText($('#clock small'), chapter ? $('#' + chapter).textContent : 'REPLAY');
  }
  if (!log && !dragging) {
    farthest = Math.max(farthest, now.tick);
    progress.max = Math.max(1, farthest);
    updateText($('#duration'), stamp(farthest));
  }
  // Reviewing a just-seen loss can catch up almost immediately. Leave
  // a grace period to get back to the same time and camera.
  if (bookmark && now.tick > bookmark.tick + 10 * HZ) clearReturn();
  if (!dragging) {
    progress.value = now.tick;
    position(now.tick);
  }
  if (inspection?.kind === 'ridge') {
    const c = inspection.cue;
    const reason = c.high ? '高地目视 +2.5 格' : '友军提供目视';
    const shot = c.blocked ? '越岭炮击' : c.indirect ? '曲射' : '开火';
    $('#subject').textContent =
      now.tick < c.shot ? '地形助攻 · 开火前' : reason + ' · ' + c.id + ' 号' + unitName(c) + shot;
  } else if (inspection?.kind === 'cross') {
    const c = inspection.cue;
    $('#subject').textContent =
      now.tick < c.shot
        ? '观察点正在校准'
        : '交叉观测 · ' +
          c.id +
          ' 号' +
          unitName(c) +
          (c.extended ? '　' + c.distance + ' 格 / 常规 ' + c.range + ' 格' : '加速射击');
  } else if (inspection?.kind === 'transfer') {
    const c = inspection.cue;
    const hull = now.units.find((u) => u.id === c.id);
    const operator = now.units.find((u) => u.boarding === c.id);
    const state =
      now.tick < c.exit
        ? '乘员离壳'
        : now.tick >= c.end
          ? c.returned + ' 号完成接管'
          : operator
            ? operator.id + ' 号正在接管'
            : c.pilot + ' 号已离壳';
    $('#subject').textContent =
      c.id +
      ' 号' +
      (hull ? unitName(hull) : '壳体') +
      ' · ' +
      state +
      (hull ? '　耐久 ' + hull.hp + ' / ' + hull.max : '');
  } else if (['sound', 'tremor'].includes(inspection?.kind)) {
    const c = inspection.cue;
    $('#subject').textContent =
      teamLabel(c.team) +
      ' · ' +
      media[inspection.kind] +
      ' · ' +
      label(c, true) +
      '　' +
      (now.tick < c.tick
        ? '正在监听'
        : c.response
          ? c.response.id +
            ' 号' +
            { scan: '主动复扫', move: '前出查证', push: '前往拦截' }[c.response.op]
          : '只有区域情报');
  } else if (inspection?.kind === 'tactics') {
    const { team, tick, retreat, helper, before, first } = inspection.cue;
    const u = now.units.find((u) => u.id === retreat.id);
    const phase =
      now.tick >= tick
        ? retreat.id + ' 号后撤　' + helper.id + ' 号让位'
        : first && now.tick >= first.tick
          ? retreat.id + ' 号后撤　耐久 ' + before + ' → ' + u.hp
          : u && u.hp < before
            ? retreat.id + ' 号受击　' + before + ' → ' + u.hp
            : retreat.id + ' 号' + unitName(u) + '　交火';
    $('#subject').textContent = teamLabel(team) + ' · ' + phase;
  } else if (inspection?.kind === 'mining') {
    const { team, id, end, amount } = inspection.cue;
    const truck = now.units.find((u) => u.id === id);
    const phase =
      now.tick >= end
        ? '已交付　+' + amount
        : truck?.cargo
          ? truck.work
            ? '卸货'
            : '满载返程'
          : truck?.work
            ? '切削'
            : '驶向矿脉';
    const load = now.tick >= end ? '' : '　货舱 ' + Math.round(100 * (truck?.fill ?? 0)) + '%';
    $('#subject').textContent =
      teamLabel(team) + ' · ' + (truck ? unitName(truck) : '运输单位') + ' ' + id + '　' + phase + load;
  } else if (inspection) {
    const { team, id, tick, end } = inspection.cue;
    const phase =
      inspection.kind === 'repair'
        ? now.tick < tick
          ? '失能'
          : now.tick < end
            ? '抢修'
            : '复电'
        : now.tick < tick
          ? '交火'
          : now.tick < end
            ? '失能'
            : '击毁';
    $('#subject').textContent =
      teamLabel(team) + ' · ' + unitName({ kind: 'tank', faction: 'human' }) + ' ' + id + '　' + phase;
  }
  $('#brief').hidden = !intel;
  if (!intel) updateText($('#brief'), '');
  if (intel) {
    const c = intel.contacts[0],
      age = c ? (intel.tick - c.at) / 10 : 0;
    $('#brief').textContent =
      (inspection && sectorLine(intel, inspection.cue)) ||
      '目视 ' +
        intel.enemies.length +
        '　' +
        (intel.enemies.length && (!c || age > 0)
          ? '已识别 · ' + [...new Set(intel.enemies.map(unitName))].join(' / ')
          : reportLine(intel.contacts, !!setup) + (age ? ' · ' + age + ' 秒前' : ''));
  }
  if (!observed || observed.pov !== pov || observed.tick !== (intel?.tick ?? now.tick)) {
    observed = tape.stats(pov);
    boards.draw(observed);
  } else boards.mark();
  card.update(observed);
  ticks(now.tick, pov, farthest);
}
function draw() {
  const selected = page.classList.contains('clean') ? null : nav.chosen;
  scene.highlightSight(selected == null ? null : card.tiles, card.lens);
  scene.draw(now.tick, acc, Math.max(0, tail - 1 / HZ), focus, width, selected, last / 1000);
  const visible = perspective(now, intel);
  paintMap(visible, intel, selected, acc);
  card.paint(visible.units, width, !!inspection || layer !== 'plain', now.tick + acc, pov);
  const mark =
    evidencePoint &&
    nav.active &&
    selected == null &&
    now.tick - evidencePoint.tick < 3 * HZ &&
    !page.classList.contains('clean')
      ? evidencePoint
      : null;
  paint(intel, scene.project, (now.tick + acc) / HZ, intel && (inspection?.cue || mark));
  layers(layer, now, intel, shotMark(inspection?.kind) ? inspection.cue : null, probeTile, sample.value);
  if (!intel && inspection?.kind === 'tactics') markOrders(inspection.cue, now, acc, width);
}
function restore(tick) {
  scene.reset();
  staged = false;
  action = null;
  ({ frame: now, views } = tape.seek(Math.max(0, tick - 56)));
  intel = views[pov] || null;
  stage();
  while (now.tick < tick && now.result < 0) {
    step();
    stage(now.tick >= tick - 45);
  }
}
function resetControls() {
  evidencePoint = null;
  probeTile = null;
  tail = acc = 0;
  finished = false;
  last = 0;
  dirty = true;
  setPaused(false);
  $('#review').hidden = true;
  for (const b of document.querySelectorAll('#review button')) b.classList.remove('on');
  $('#result').hidden = true;
}
function restart() {
  clearReturn();
  if (!log) {
    farthest = 0;
    for (const team of game.teams) marks[team] = {};
  }
  view(false);
  resetControls();
  focus = opening();
  velocity.x = velocity.y = velocity.detail = velocity.width = velocity.orbit = 0;
  width = 26.5;
  restore(0);
  hud();
}
$('#again').onclick = $('#restart').onclick = restart;
function setPaused(value) {
  const control = $('#pause');
  paused = value;
  const action = finished ? '重新观看' : paused ? '继续' : '暂停';
  control.textContent = paused ? '▶' : 'Ⅱ';
  control.classList.toggle('paused', paused);
  control.setAttribute('aria-label', action);
  control.title = action + '（空格）';
  if (paused) page.classList.remove('quiet');
}
$('#pause').onclick = () => {
  if (finished) return restart();
  setPaused(!paused);
  if (!paused) $('#review').hidden = true;
};
function setSpeed(value) {
  speed = value;
  $('#speed').textContent = speed + '×';
}
$('#speed').onclick = () => {
  setSpeed(speed === 4 ? 0.25 : speed * 2);
  if (inspection) inspection.restore = speed;
};
function endInspection() {
  if (!inspection) return;
  setSpeed(inspection.restore);
  $('#' + inspection.kind).classList.remove('on');
  const transient = highlights.includes(inspection.kind);
  inspection = null;
  if (transient) showLayer('plain');
  $('#orders').hidden = true;
  $('#subject').hidden = true;
  $('#subject').textContent = '';
  $('#close').classList.toggle('on', close);
}
const discoveries = ['signature', 'discovery', 'response'];
const landmarks = [
  'airbattle',
  'crossfire',
  ...strategyChapters,
  'expansion',
  'rebuild',
  ...Object.values(siteChapters),
  ...Object.values(lineChapters),
];
const syncChapters = chapters(log, highlights);
function showBookmarks() {
  for (const k of highlights) {
    const el = $('#' + k),
      c = log?.[k];
    el.hidden = !c || (pov !== -1 && (fullView(k) || pov !== c.team));
    if (el.hidden) el.querySelector('small')?.remove();
    if (!el.hidden && !el.querySelector('small')) {
      const stamp = document.createElement('small');
      stamp.textContent = clock(c.shot ?? c.tick);
      el.append(stamp);
    }
  }
  $('#decision').hidden = !log?.decision || pov !== -1;
  for (const k of discoveries) $('#' + k).hidden = !log?.[k] || pov !== -1;
  for (const kind of landmarks) $('#' + kind).hidden = !log?.[kind] || pov !== -1;
  if (log) $('#moments').hidden = !log.combat || pov !== -1;
  else updateMarks();
  $('#mining').hidden = !firstHaul || pov !== -1;
  for (const kind of ['damage', 'repair', 'tactics']) $('#' + kind).hidden = !log?.[kind] || pov !== -1;
  syncChapters();
}
function inspectionEnded(tick) {
  return tick >= inspection.cue.end + (inspection.kind === 'tactics' ? 5 : 2 * HZ);
}
function view(v, zoom = false) {
  if (nav.active && !paused) focus.returnFrom = { ...scene.orientation(), elapsed: 0 };
  nav.reset();
  endInspection();
  wide = v;
  close = zoom;
  if (paused) direct(10);
  $('#wide').classList.toggle('on', v);
  $('#auto').classList.toggle('on', !wide && !close);
  $('#close').classList.toggle('on', close);
}
$('#wide').onclick = () => view(true);
$('#auto').onclick = () => {
  if (activeChapter()) action = null;
  view(false);
};
$('#close').onclick = () => view(false, true);
if (log) {
  progress.max = log.tick;
  $('#duration').textContent = stamp(log.tick);
  showBookmarks();
}
// Rebuild poses and active effects from the same commands. No live
// agent, network or pre-rendered movie is needed for a backward seek.
function jump(tick, hold) {
  if (inspection && (tick < inspection.start || inspectionEnded(tick))) endInspection();
  const framingSite =
    hold && action?.arrival != null && tick >= action.tick && tick < action.holdUntil ? action : null;
  const forward = hold && tick > now.tick && tick - now.tick <= HZ && !tail;
  resetControls();
  if (forward) {
    while (now.tick < tick && now.result < 0) {
      step();
      stage(true);
    }
  } else restore(tick);
  if (framingSite) action = framingSite;
  setPaused(hold);
  direct(10);
  hud();
  if (hold && now.result >= 0) finish();
}
for (const kind of ['decision', ...discoveries]) $('#' + kind).onclick = () => decision(kind);
function decision(kind = 'decision') {
  const cue = log?.[kind];
  if (!cue || !game.teams.includes(cue.team)) return;
  view(false);
  $('#eyes [data-team="' + cue.team + '"]').click();
  jump(cue.tick, true);
  boards.open('army', cue.team);
  inspectArea(cue, cue.team, true);
}
for (const kind of landmarks) $('#' + kind).onclick = () => landmark(kind);
function landmark(kind) {
  const cue = log?.[kind];
  if (!cue || pov !== -1) return;
  view(false, false);
  const industry = !['crossfire', 'incursion', 'advanced', 'airbattle'].includes(kind);
  const compare = kind === 'research';
  const lead = compare ? 0 : kind === 'mobilize' ? 2 : industry ? 22 : 12;
  jump(Math.max(0, cue.tick - lead), compare);
  if (compare) boards.open('economy', cue.team);
  if (kind === 'mobilize') boards.open('jobs', cue.team);
  const holdUntil =
    kind === 'mobilize' || compare
      ? cue.tick + 55
      : industry
        ? (cue.end ?? cue.tick + 150) + 9
        : cue.tick + 52;
  action = { ...cue, tick: now.tick, holdUntil, chapter: kind };
  const gate = kind === lineChapters.human || kind === lineChapters.shell;
  if (gate || kind === lineChapters.array || Object.values(siteChapters).includes(kind)) {
    action.gate = gate;
    const edge = Math.atan2(cue.dx, cue.dy);
    const facing = cue.team ? -0.45 : 0.4;
    const view = edge + Math.sign(Math.sin(facing - edge)) * (gate ? 0.61 : 0.95) - Math.atan(0.305);
    action.angle = Math.atan2(Math.sin(view), Math.cos(view));
    action.arrival = cue.tick;
  }
  direct(10);
  hud();
}
function combat() {
  view(false, close);
  $('#eyes [data-team="-1"]').click();
  const cue = log.combat;
  width = close ? 9 : 13.6;
  jump(Math.max(0, cue.tick - HZ), false);
  action = { x: cue.x, y: cue.y, tick: now.tick };
  direct(10);
  hud();
}
function inspect(kind) {
  const cue = kind === 'mining' ? firstHaul : log?.[kind];
  if (!cue) return;
  if (highlights.includes(kind)) {
    const all = fullView(kind);
    if (pov !== -1 && (all || pov !== cue.team)) return;
    sample.value = 'heavy';
    view(false, false);
    if (!all) $('#eyes [data-team="' + cue.team + '"]').click();
    const start = shotMark(kind) ? Math.max(0, cue.shot - 8) : cue.tick;
    jump(start, false);
    inspection = { restore: speed, cue: { ...cue }, kind, start };
    showLayer(kind === 'ridge' ? 'relief' : all ? 'links' : 'reception');
    setSpeed(kind === 'transfer' ? 1 : 0.5);
    $('#subject').hidden = false;
    direct(10);
    hud();
    return;
  }
  if (pov !== -1) return;
  view(false, true);
  width = 5.25;
  const start = Math.max(0, kind === 'tactics' ? (cue.first?.tick ?? cue.tick) - 12 : cue.tick - 22);
  jump(start, false);
  inspection = { restore: speed, cue: { ...cue }, kind, start };
  setSpeed(kind === 'damage' || kind === 'tactics' ? 0.5 : 1);
  $('#subject').hidden = false;
  $('#' + kind).classList.add('on');
  $('#close').classList.remove('on');
  direct(10);
  hud();
}
for (const kind of ['mining', 'damage', 'repair', 'tactics']) $('#' + kind).onclick = () => inspect(kind);
progress.oninput = () => {
  dragging = true;
  if (!paused) setPaused(true);
  position(progress.valueAsNumber);
};
progress.onchange = () => {
  dragging = false;
  jump(progress.valueAsNumber, true);
};
window.addEventListener('keydown', (event) => {
  if (modalOpen || event.target.closest('dialog') || event.altKey || event.ctrlKey || event.metaKey)
    return;
  if (event.key === 'Escape') {
    if (!$('#layers').hidden) menu(false);
    else if (!$('#help').hidden) $('#help').hidden = true;
    else if (page.classList.contains('clean')) cinema();
    else if (nav.chosen !== null || nav.deposit) nav.clear();
    else if (nav.active || inspection || wide || close || activeChapter()) $('#auto').click();
    else if (!$('#result').hidden) $('#result').hidden = true;
    return;
  }
  if (event.target.tagName === 'SELECT') return;
  if (nav.press(event)) return;
  const shortcuts = {
    Space: () => $('#pause').click(),
    KeyB: summary.open,
    KeyH: cinema,
    KeyV: () => $('#bars').click(),
    KeyN: nav.north,
    KeyF: nav.follow,
    KeyR: () => {
      card.toggleSight();
      dirty = true;
    },
    Slash: () => $('#help-open').click(),
    KeyZ: () => $('#eyes [data-team="0"]').click(),
    KeyX: () => $('#eyes [data-team="-1"]').click(),
    KeyG: () => $('#eyes [data-team="2"]')?.click(),
    KeyC: () => $('#eyes [data-team="1"]').click(),
  };
  if (/^Digit[5-7]$/.test(event.code)) {
    if (!event.repeat) nav.pin(Number(event.code.at(-1)), event.shiftKey);
    return;
  }
  if (/^Digit[1-4]$/.test(event.code)) {
    if (!event.repeat) boards.toggle(Number(event.code.at(-1)) - 1);
    return;
  }
  if (shortcuts[event.code]) {
    event.preventDefault();
    if (!event.repeat) shortcuts[event.code]();
    return;
  }
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const delta = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? HZ : 1);
  const target = Math.max(0, Math.min(farthest, now.tick + delta));
  if (target !== now.tick) jump(target, true);
});
function updateMarks() {
  const side = pov < 0 ? 0 : pov;
  for (const button of document.querySelectorAll('#review button')) {
    const mark = marks[side][button.dataset.report];
    button.disabled = !mark || mark.tick > farthest;
    button.textContent = (button.disabled ? '待发现' : clock(mark.tick)) + '　' + button.dataset.label;
    button.classList.toggle('on', !button.disabled && now.tick === mark.tick);
  }
}
$('#moments').onclick = () => {
  if (log?.combat) return combat();
  updateMarks();
  $('#review').hidden = !$('#review').hidden;
};
for (const button of document.querySelectorAll('#review button'))
  button.onclick = () => {
    const team = pov < 0 ? 0 : pov;
    const mark = marks[team][button.dataset.report];
    if (!mark || mark.tick > farthest) return;
    view(false);
    if (pov !== team) $('#eyes [data-team="' + team + '"]').click();
    jump(mark.tick, true);
    focus = { x: mark.x, y: mark.y, detail: 0, orbit: 0 };
    width = button.dataset.report === 'scan' ? 24 : 16;
    $('#review').hidden = false;
    updateMarks();
    hud();
  };
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await page.requestFullscreen();
  } catch {
    toast('当前浏览器不支持全屏，可在新标签页打开回放');
  }
};
function size() {
  if (self === top && location.protocol === 'file:') page.style.height = innerHeight + 'px';
}
size();
window.addEventListener('resize', size);
function frame(ts) {
  const real = last ? Math.min(0.25, (ts - last) / 1000) : 0;
  last = ts;
  if (modalOpen || (paused && !dirty && !nav.moving)) {
    requestAnimationFrame(frame);
    return;
  }
  const changed = dirty;
  const before = now.tick,
    chosen = nav.chosen;
  if (!paused && !changed) scene.quality.sample(real);
  dirty = false;
  const dt = paused ? 0 : real * speed;
  if (!staged) stage();
  if (now.result < 0) {
    acc += dt * HZ;
    while (acc >= 1 - 1e-9 && now.result < 0) {
      acc = Math.max(0, acc - 1);
      step();
      // Preserve every volley and impact even at 4x or after a slow frame.
      stage(true);
    }
    if (now.result >= 0) acc = 0;
  } else if (!paused) {
    // Let the last structure fall without advancing the match or agent clocks.
    tail += Math.min(dt, real * 2);
    acc = Math.min(1, tail * HZ);
    if (intel || tail >= 2.55) finish();
  }
  if (inspection && inspectionEnded(now.tick)) endInspection();
  nav.update(real, acc);
  if (!paused || nav.active) direct(real);
  // Counters change at simulation rate. Never invalidate the DOM on each
  // interpolated frame just because the camera or a turret moved.
  if (changed || dirty || before !== now.tick || chosen !== nav.chosen) hud();
  draw();
  requestAnimationFrame(frame);
}
hud();
showBookmarks();
const incident = requested || page.dataset.cue;
// Classic intelligence links used to encode the ticks of an older map.
// Resolve them to the first actual reports of this match, in sequence.
if (!log && !setup) {
  const report = { 80: 'trace', 90: 'scan', 110: 'sight' }[incident] ?? incident;
  if (['trace', 'scan', 'sight'].includes(report)) {
    while (!marks[0][report] && now.result < 0) step();
    if (marks[0][report]) {
      farthest = now.tick;
      updateMarks();
      $('#review [data-report="' + report + '"]').click();
    } else restart();
  }
}
if (['decision', ...discoveries].includes(incident) && log?.[incident]) decision(incident);
else if (incident === 'mining' && firstHaul) inspect('mining');
else if (['damage', 'repair', 'tactics', ...highlights].includes(incident) && log?.[incident])
  inspect(incident);
else if (log?.[incident] && landmarks.includes(incident)) landmark(incident);
else if (log?.combat && (incident === 'combat' || (!requested && page.dataset.cue))) combat();
if (!staged) stage();
draw();
$('#loading').hidden = true;
revealTools();
requestAnimationFrame(frame);

// Keep the replay index warm in short idle slices. All motion cues, histories
// and observations are restricted to the presentation window in playback.js.
if (log && window.requestIdleCallback) {
  function spool(deadline) {
    const until = performance.now() + Math.min(1.6, deadline.timeRemaining() - 1);
    for (let n = 0; n < 8 && performance.now() < until; n++) if (!tape.prefetch()) return;
    requestIdleCallback(spool);
  }
  requestIdleCallback(spool);
}
document.addEventListener('visibilitychange', () => {
  last = 0;
});
