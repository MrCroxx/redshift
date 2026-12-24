import { overlay, mapIntel, perspective, label } from './intel.js';
import { engine, W, H, HZ } from '../engine.js';
import { playback } from './playback.js';
import { renderer } from './render.js';
import { orderOverlay } from './order-overlay.js';
const $ = (q) => document.querySelector(q),
  page = $('main');
const game = engine(Uint8Array.from(atob($('#core').textContent), (c) => c.charCodeAt(0)));
const log = JSON.parse($('#record').textContent);
const tape = playback(game, log);
const names = log?.names || ['Foundry', 'Vanguard'];
const teams = [$('#left'), $('#right')];
teams.forEach((el, t) => (el.querySelector('.club').textContent = names[t]));
const minimap = $('#map').getContext('2d');
const scene = renderer($('#field'), game.land);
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
let { frame: now, views } = tape.reset();
const miner = now.units.find((u) => u.team === 0 && u.kind === 'truck');
const firstHaul = log
  ? log.mining
  : { id: miner.id, team: miner.team, tick: 0, end: Infinity, amount: views[0].mining.payload };
const opening = () => ({ x: 8.15, y: 16.1, detail: 0, orbit: 0 });
let focus = opening(),
  width = 16,
  action = null,
  last = 0;
const paint = overlay($('#intel'));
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
function stage(events = false) {
  scene.present(
    perspective(now, intel),
    { cues: tape.cues(pov), paths: tape.paths(pov), repairs: tape.repairs(pov) },
    width,
    events,
  );
  staged = true;
}
for (const el of document.querySelectorAll('#eyes button')) {
  el.onclick = () => {
    if (pov === Number(el.dataset.team)) return;
    endInspection();
    pov = Number(el.dataset.team);
    showBookmarks();
    for (const b of document.querySelectorAll('#eyes button')) b.classList.toggle('on', b === el);
    restore(now.tick);
    // Changing perspective while paused keeps the identical framing.
    if (!paused && !wide) direct(4);
  };
}
function step() {
  const before = now;
  ({ frame: now, views } = tape.advance());
  if (inspection?.kind === 'mining' && !log) {
    const { id } = inspection.cue;
    const truck = now.units.find((u) => u.id === id);
    if (!truck || truck.order !== 'mine') endInspection();
    else if (!truck.cargo && before.units.find((u) => u.id === id)?.cargo > 0) inspection.cue.end = now.tick;
  }
  intel = views[pov] || null;
  const collapse = tape.collapse(pov);
  if (collapse) action = { ...collapse, holdUntil: collapse.tick + 2 * HZ };
  if (now.shots.length && !intel && !(action?.holdUntil > now.tick)) {
    // Hold one front through a volley. Unrelated shots on a second
    // front should not pull the camera across empty terrain every tick.
    const hot = action && now.tick - action.tick < 20;
    const hit = hot
      ? now.shots.find((s) => Math.hypot((s.x + s.bx) / 2 - action.x, (s.y + s.by) / 2 - action.y) < 3.4)
      : (now.shots.find((s) => s.k >= 6) ?? now.shots[0]);
    if (hit)
      action = {
        x: (hit.x + hit.bx) / 2,
        y: (hit.y + hit.by) / 2,
        tick: now.tick,
        span: Math.hypot(hit.x - hit.bx, hit.y - hit.by),
      };
  }
}
function finish() {
  paused = true;
  $('#result').hidden = false;
  $('#result span').textContent = now.result === 2 ? '平局' : names[now.result] + ' 获胜';
  $('#pause').textContent = '▶';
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
function direct(dt) {
  const t = now.tick / 10,
    hot = action && now.tick - action.tick < 55;
  const aspect = page.clientWidth / page.clientHeight;
  let dest = { x: 8.15, y: 16.1 },
    size = 16.9;
  if (t > 6 && t < 12) dest = { x: 39.4, y: 13.8 };
  if (t >= 12 || (log && hot)) {
    const front = now.units
      .filter((u) => u.kind === 'tank' || u.kind === 'guard')
      .sort((a, b) => Math.abs(a.x - 23) - Math.abs(b.x - 23));
    dest = hot ? action : front[0] || focus;
    size = hot ? 13.6 : 21;
  }
  if (intel) {
    const home = intel.own.find((u) => u.kind === 'hq');
    const active = intel.contacts.find((c) => intel.tick - c.at <= 10);
    const lead = intel.enemies.find((u) => u.kind !== 'drone') || intel.enemies[0];
    const destHome = home || intel.own[0] || focus;
    dest = lead || active || destHome;
    size = lead ? 17 : active ? 23 : 19;
  } else if (t >= 6 && t < 13 && !log) {
    dest = { x: 16, y: 21 };
    size = 21;
  }
  if (inspection?.kind === 'tactics') {
    const { retreat, helper, tick } = inspection.cue;
    const a = now.units.find((u) => u.id === retreat.id) || retreat;
    const b = now.units.find((u) => u.id === helper.id) || helper;
    const split = Math.max(0, Math.min(0.25, (now.tick + acc - tick + 12) / 48));
    dest = {
      x: a.x + split * (b.x + retreat.x + helper.x - 3 * a.x),
      y: a.y + split * (b.y + retreat.y + helper.y - 3 * a.y),
    };
    size = Math.max(8.2, 5.45 * aspect);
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
    size = Math.max(5.25, 3.17 * aspect);
  } else if (wide) {
    dest = { x: 23.5, y: 14.5 };
    size = Math.max(51, 31 * aspect);
  } else if (close) {
    const framing = hot && !intel ? Math.max(8.9, (action.span ?? 6.5) + 3.5) : size * 0.63;
    size = Math.min(28, Math.max(framing, (framing * aspect) / 1.78));
  } else size = Math.min(38, Math.max(10.8, (size * aspect) / 1.78));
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
  const orbit = inspection?.kind === 'mining' ? 1.44 : inspection?.kind === 'tactics' ? 0.55 : 0;
  focus.orbit = follow('orbit', focus.orbit ?? 0, orbit, 3.3, dt);
  const detail = { repair: 0.49, tactics: 0.85, mining: 1.16, damage: 1.16 };
  focus.detail = follow('detail', focus.detail, inspection ? detail[inspection.kind] : +close, 6, dt);
  width = follow('width', width, size, rate, dt);
}
function clock(tick) {
  const sec = Math.floor(tick / HZ);
  return [Math.floor(sec / 60), sec % 60].map((v) => String(v).padStart(2, '0')).join(':');
}
function stamp(tick) {
  return clock(tick) + '.' + Math.floor(tick % HZ);
}
function position(tick) {
  $('#stamp').textContent = stamp(tick);
  progress.setAttribute('aria-valuetext', stamp(tick));
  progress.style.setProperty('--position', (100 * tick) / log.tick + '%');
}
function hud() {
  $('time').textContent = clock(now.tick);
  if (log && !dragging) {
    progress.value = now.tick;
    position(now.tick);
  }
  if (inspection?.kind === 'tactics') {
    const { team, tick, retreat, helper, before, first } = inspection.cue;
    const u = now.units.find((u) => u.id === retreat.id);
    const phase =
      now.tick >= tick
        ? retreat.id + ' 号后撤　' + helper.id + ' 号让位'
        : first && now.tick >= first.tick
          ? retreat.id + ' 号后撤　耐久 ' + before + ' → ' + u.hp
          : u && u.hp < before
            ? retreat.id + ' 号受击　' + before + ' → ' + u.hp
            : retreat.id + ' 号' + (u?.kind === 'tank' ? '直射车' : '警戒班') + '　交火';
    $('#subject').textContent = (team ? '蓝方' : '橙方') + ' · ' + phase;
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
    $('#subject').textContent = (team ? '蓝方' : '橙方') + ' · 采矿车 ' + id + '　' + phase + load;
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
    $('#subject').textContent = (team ? '蓝方' : '橙方') + ' · 直射车 ' + id + '　' + phase;
  }
  const visible = perspective(now, intel);
  $('#brief').hidden = !intel;
  if (intel) {
    const c = intel.contacts[0],
      age = c ? (intel.tick - c.at) / 10 : 0;
    $('#brief').textContent =
      '目视 ' +
      intel.enemies.length +
      '　' +
      (intel.enemies.length && age > 0
        ? '已识别 · ' +
          [
            ...new Set(
              intel.enemies.map(
                (e) =>
                  ({
                    tank: '直射车',
                    drone: '侦察机',
                    guard: '警戒班',
                    truck: '采矿车',
                    factory: '车间',
                    turret: '哨戒炮',
                    hq: '基地',
                  })[e.kind],
              ),
            ),
          ].join(' / ')
        : c
          ? (c.channel === 'scan' ? '主动扫描' : c.channel === 'ground' ? '地面监听' : '被动截获') +
            ' · ' +
            [...new Set(intel.contacts.filter((p) => p.at === c.at).map(label))].join(' / ') +
            (age ? ' · ' + age + ' 秒前' : '')
          : '暂无额外信号');
  }
  for (let t = 0; t < 2; t++) {
    const restricted = intel && pov !== t;
    teams[t].querySelector('i').hidden = !!restricted;
    if (restricted) {
      teams[t].querySelector('.info').textContent = '目视 ' + intel.enemies.length;
      continue;
    }
    const army = now.units.filter((u) => u.team === t),
      hq = army.find((u) => u.kind === 'hq');
    teams[t].querySelector('i').style.width = (hq ? (100 * hq.hp) / hq.max : 0) + '%';
    teams[t].querySelector('.info').textContent =
      '兵力 ' +
      army.filter((u) => ['tank', 'guard', 'drone'].includes(u.kind) && !u.down).length +
      (intel ? '　材料 ' + intel.materials : '　击毁 ' + now.kills[t]);
  }
  const c = minimap;
  c.clearRect(0, 0, 240, 150);
  c.fillStyle = '#ccc2af3a';
  for (let i = 0; i < W * H; i++)
    if (game.land[i] === 1) c.fillRect((i % W) * 5, Math.floor(i / W) * 5, 5, 5);
  for (const { x, y, remaining } of visible.deposits) {
    if (remaining === 0) continue;
    c.fillStyle = '#78e5bf';
    c.beginPath();
    c.moveTo(5 * x + 2.5, 5 * y - 1.4);
    c.lineTo(5 * x + 6, 5 * y + 2.5);
    c.lineTo(5 * x + 2.5, 5 * y + 6.4);
    c.lineTo(5 * x - 1, 5 * y + 2.5);
    c.fill();
  }
  mapIntel(c, intel);
  for (const u of visible.units) {
    c.fillStyle = u.team ? '#55bff9' : '#ff7743';
    const r = u.kind === 'hq' ? 6 : u.kind === 'factory' ? 4 : 2.3;
    c.fillRect((u.x + 0.5) * 5 - r, (u.y + 0.5) * 5 - r, r * 2, r * 2);
  }
}
function draw() {
  scene.draw(now.tick, acc, Math.max(0, tail - 1 / HZ), focus, width);
  const c = minimap;
  c.strokeStyle = '#d6e0f785';
  c.lineWidth = 2;
  c.beginPath();
  for (const [x, y] of scene.footprint()) c.lineTo((x + 0.5) * 5, (y + 0.5) * 5);
  c.closePath();
  c.stroke();
  paint(intel, scene.project, (now.tick + acc) / HZ);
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
  tail = acc = 0;
  last = 0;
  dirty = true;
  paused = false;
  $('#pause').textContent = 'Ⅱ';
  $('#review').hidden = true;
  for (const b of document.querySelectorAll('#review button')) b.classList.remove('on');
  $('#result').hidden = true;
}
function restart() {
  endInspection();
  resetControls();
  focus = opening();
  velocity.x = velocity.y = velocity.detail = velocity.width = velocity.orbit = 0;
  width = 16;
  restore(0);
  hud();
}
$('#again').onclick = $('#restart').onclick = restart;
$('#pause').onclick = () => {
  if (!$('#result').hidden) return restart();
  paused = !paused;
  if (!paused) $('#review').hidden = true;
  $('#pause').textContent = paused ? '▶' : 'Ⅱ';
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
  inspection = null;
  $('#orders').hidden = true;
  $('#subject').hidden = true;
  $('#close').classList.toggle('on', close);
}
function showBookmarks() {
  $('#mining').hidden = !firstHaul || pov !== -1;
  for (const kind of ['damage', 'repair', 'tactics']) $('#' + kind).hidden = !log?.[kind] || pov !== -1;
}
function inspectionEnded(tick) {
  return tick >= inspection.cue.end + (inspection.kind === 'tactics' ? 5 : 2 * HZ);
}
function view(v, zoom = false) {
  endInspection();
  wide = v;
  close = zoom;
  if (paused) direct(10);
  $('#wide').classList.toggle('on', v);
  $('#auto').classList.toggle('on', !wide && !close);
  $('#close').classList.toggle('on', close);
}
$('#wide').onclick = () => view(true);
$('#auto').onclick = () => view(false);
$('#close').onclick = () => view(false, true);
if (log) {
  $('#timeline').hidden = false;
  progress.max = log.tick;
  $('#duration').textContent = stamp(log.tick);
  showBookmarks();
  $('#moments').hidden = !log.combat;
  $('#moments').textContent = '看交火';
  $('#again').textContent = '从头看';
  $('#clock small').textContent = 'AGENT REPLAY';
}
// Rebuild poses and active effects from the same commands. No live
// agent, network or pre-rendered movie is needed for a backward seek.
function jump(tick, hold) {
  if (inspection && (tick < inspection.start || inspectionEnded(tick))) endInspection();
  const forward = hold && tick > now.tick && tick - now.tick <= HZ && !tail;
  resetControls();
  if (forward) {
    while (now.tick < tick && now.result < 0) {
      step();
      stage(true);
    }
  } else restore(tick);
  paused = hold;
  $('#pause').textContent = paused ? '▶' : 'Ⅱ';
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
  if (!cue || pov !== -1) return;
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
  paused = true;
  $('#pause').textContent = '▶';
  position(progress.valueAsNumber);
};
progress.onchange = () => {
  dragging = false;
  jump(progress.valueAsNumber, true);
};
window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Space' && event.target.tagName !== 'BUTTON') {
    event.preventDefault();
    if (!event.repeat) $('#pause').click();
  }
  if (!log || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const delta = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? HZ : 1);
  const target = Math.max(0, Math.min(log.tick, now.tick + delta));
  if (target !== now.tick) jump(target, true);
});
$('#moments').onclick = () => {
  if (log?.combat) return combat();
  $('#review').hidden = !$('#review').hidden;
};
function seek(t) {
  view(false);
  $('#eyes [data-team="0"]').click();
  jump(t, true);
  $('#review').hidden = false;
  for (const button of document.querySelectorAll('#review button'))
    button.classList.toggle('on', Number(button.dataset.tick) === t);
  if (t === 90) {
    focus = { x: 20.5, y: 14.5, detail: 0 };
    width = Math.max(32, (38 * page.clientWidth) / page.clientHeight);
  }
  if (t === 80) {
    focus = { x: 16, y: 24.8, detail: 0 };
    width = 18;
  }
  if (t === 110) {
    focus = { x: 20.3, y: 5, detail: 0 };
    width = 15;
  }
  hud();
}
for (const button of document.querySelectorAll('#review button'))
  button.onclick = () => seek(Number(button.dataset.tick));
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await page.requestFullscreen();
  } catch {
    $('#full').textContent = '请打开离线版';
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
  if (paused && !dirty) {
    requestAnimationFrame(frame);
    return;
  }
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
  if (!paused) direct(real);
  hud();
  draw();
  requestAnimationFrame(frame);
}
hud();
const cue = Number(location.hash.slice(1) || page.dataset.cue);
if (!log && [80, 90, 110].includes(cue)) seek(cue);
const incident = location.hash.slice(1) || page.dataset.cue;
if (incident === 'mining' && firstHaul) inspect('mining');
else if (['damage', 'repair', 'tactics'].includes(incident) && log?.[incident]) inspect(incident);
else if (log?.combat && (location.hash === '#combat' || page.dataset.cue === 'combat')) combat();
if (!staged) stage();
draw();
$('#loading').hidden = true;
requestAnimationFrame(frame);
