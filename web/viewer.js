import { overlay, mapIntel, perspective, label } from './intel.js';
import { engine, W, H, HZ } from '../engine.js';
import { playback } from './playback.js';
import { renderer } from './render.js';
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
let { frame: now, views } = tape.reset();
const opening = () => ({ x: 8.15, y: 16.1, detail: 0 });
let focus = opening(),
  width = 16,
  action = null,
  last = 0;
const paint = overlay($('#intel'));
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
  scene.present(perspective(now, intel), tape.cues(pov), width, events);
  staged = true;
}
for (const el of document.querySelectorAll('#eyes button')) {
  el.onclick = () => {
    pov = Number(el.dataset.team);
    for (const b of document.querySelectorAll('#eyes button')) b.classList.toggle('on', b === el);
    intel = views[pov] || null;
    scene.reset();
    staged = false;
    action = null;
    // Changing perspective while paused keeps the identical framing.
    if (!paused && !wide) direct(4);
  };
}
function step() {
  ({ frame: now, views } = tape.advance());
  intel = views[pov] || null;
  if (now.shots.length && !intel) {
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
  if (now.result >= 0 && !intel) {
    const lastHit = now.shots.find((s) => s.kind === 'hq');
    if (lastHit) action = { x: lastHit.bx, y: lastHit.by, tick: now.tick };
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
  if (wide) {
    dest = { x: 23.5, y: 14.5 };
    size = Math.max(51, 31 * aspect);
  } else if (close) {
    const framing = hot && !intel ? Math.max(8.9, (action.span ?? 6.5) + 3.5) : size * 0.63;
    size = Math.min(28, Math.max(framing, (framing * aspect) / 1.78));
  } else size = Math.min(38, Math.max(10.8, (size * aspect) / 1.78));
  const rate = wide ? 8.7 : hot ? 4.43 : 2.74;
  focus.x = follow('x', focus.x, dest.x, rate, dt);
  focus.y = follow('y', focus.y, dest.y, rate, dt);
  focus.detail = follow('detail', focus.detail, +close, 6, dt);
  width = follow('width', width, size, rate, dt);
}
function hud() {
  const sec = Math.floor(now.tick / HZ);
  $('time').textContent = [Math.floor(sec / 60), sec % 60].map((v) => String(v).padStart(2, '0')).join(':');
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
                    truck: '工程车',
                    mine: '矿站',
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
  mapIntel(c, intel);
  for (const u of visible.units) {
    c.fillStyle = u.team ? '#55bff9' : '#ff7743';
    const r = u.kind === 'hq' ? 6 : u.kind === 'factory' ? 4 : 2.3;
    c.fillRect((u.x + 0.5) * 5 - r, (u.y + 0.5) * 5 - r, r * 2, r * 2);
  }
  const w = width * 5,
    h = ((w * page.clientHeight) / page.clientWidth) * 1.43;
  c.strokeStyle = '#d6e0f785';
  c.lineWidth = 2;
  c.strokeRect((focus.x + 0.5) * 5 - w / 2, (focus.y + 0.5) * 5 - h / 2, w, h);
}
function restart() {
  ({ frame: now, views } = tape.reset());
  intel = views[pov] || null;
  scene.reset();
  staged = false;
  tail = acc = 0;
  paused = false;
  action = null;
  focus = opening();
  velocity.x = velocity.y = velocity.detail = velocity.width = 0;
  width = 16;
  $('#pause').textContent = 'Ⅱ';
  $('#review').hidden = true;
  for (const b of document.querySelectorAll('#review button')) b.classList.remove('on');
  $('#result').hidden = true;
  hud();
}
$('#again').onclick = $('#restart').onclick = restart;
$('#pause').onclick = () => {
  if (!$('#result').hidden) return restart();
  paused = !paused;
  if (!paused) $('#review').hidden = true;
  $('#pause').textContent = paused ? '▶' : 'Ⅱ';
};
$('#speed').onclick = () => {
  speed = speed === 4 ? 0.5 : speed * 2;
  $('#speed').textContent = speed + '×';
};
function view(v, zoom = false) {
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
  $('#moments').hidden = !log.combat;
  $('#moments').textContent = '看交火';
  $('#again').textContent = '从头看';
  $('#clock small').textContent = 'AGENT REPLAY';
}
function combat() {
  restart();
  view(false, close);
  $('#eyes [data-team="-1"]').click();
  const cue = log.combat;
  while (now.tick < cue.tick - 10 && now.result < 0) {
    step();
    // Warm up the steering without replaying past impacts on a jump cut.
    if (now.tick >= cue.tick - 35) stage();
  }
  action = { x: cue.x, y: cue.y, tick: now.tick };
  direct(10);
  hud();
}
$('#moments').onclick = () => {
  if (log?.combat) return combat();
  $('#review').hidden = !$('#review').hidden;
};
function seek(t) {
  restart();
  view(false);
  while (now.tick < t && now.result < 0) step();
  paused = true;
  acc = 0;
  $('#pause').textContent = '▶';
  $('#review').hidden = false;
  for (const button of document.querySelectorAll('#review button'))
    button.classList.toggle('on', Number(button.dataset.tick) === t);
  $('#eyes [data-team="0"]').click();
  direct(10);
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
    while (acc >= 1 && now.result < 0) {
      acc -= 1;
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
  if (!paused) direct(real);
  hud();
  scene.draw(now.tick, acc, Math.max(0, tail - 1 / HZ), focus, width);
  paint(intel, scene.project, (now.tick + acc) / HZ);
  requestAnimationFrame(frame);
}
hud();
const cue = Number(location.hash.slice(1) || page.dataset.cue);
if (!log && [80, 90, 110].includes(cue)) seek(cue);
if (log?.combat && (location.hash === '#combat' || page.dataset.cue === 'combat')) combat();
if (!staged) stage();
scene.draw(now.tick, 0, 0, focus, width);
$('#loading').hidden = true;
paint(intel, scene.project, now.tick / 10);
requestAnimationFrame(frame);
