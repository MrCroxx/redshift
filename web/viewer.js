import { engine, W, H, INTERVAL, HZ } from '../engine.js';
import { policy } from '../agents/policy.js';
import { renderer } from './render.js';
const $ = (q) => document.querySelector(q),
  page = $('main');
const game = engine(Uint8Array.from(atob($('#core').textContent), (c) => c.charCodeAt(0)));
const log = JSON.parse($('#record').textContent),
  styles = ['foundry', 'vanguard'];
const names = log?.names || ['Foundry', 'Vanguard'];
const teams = [$('#left'), $('#right')];
teams.forEach((el, t) => (el.querySelector('.club').textContent = names[t]));
const minimap = $('#map').getContext('2d');
const scene = renderer($('#field'), game.land);
let paused = false,
  wide = false,
  speed = 1,
  now = game.state(),
  old = now,
  acc = 0,
  index = 0;
let focus = { x: 7.9, y: 15.14 },
  width = 16,
  action = null,
  last = 0;
function step() {
  if (now.tick % INTERVAL === 0) {
    if (log) {
      if (log.orders[index]?.[0] === now.tick) {
        for (const [team, cmd] of log.orders[index++][1]) game.apply(team, cmd);
      }
    } else
      game.resolve(
        now,
        styles.map((s, t) => policy(game.observe(t, now), s)),
      );
  }
  old = now;
  game.step();
  now = game.state();
  if (now.shots.length) {
    const hit = now.shots[0];
    action = { x: (hit.x + hit.bx) / 2, y: (hit.y + hit.by) / 2, tick: now.tick };
  }
  if (now.result >= 0) {
    paused = true;
    $('#result').hidden = false;
    $('#result span').textContent = now.result === 2 ? '平局' : names[now.result] + ' 获胜';
    $('#pause').textContent = '▶';
    acc = 1;
  }
}
function direct(dt) {
  const t = now.tick / 10,
    hot = action && now.tick - action.tick < 55;
  const aspect = page.clientWidth / page.clientHeight;
  let dest = { x: 7.9, y: 15.14 },
    size = 16;
  if (t > 6 && t < 12) dest = { x: 39.4, y: 13.8 };
  if (t >= 12) {
    const front = now.units
      .filter((u) => u.kind === 'tank' || u.kind === 'guard')
      .sort((a, b) => Math.abs(a.x - 23) - Math.abs(b.x - 23));
    dest = hot ? action : front[0] || focus;
    size = hot ? 15 : 21;
  }
  if (wide) {
    dest = { x: 23.5, y: 14.5 };
    size = Math.max(51, 31 * aspect);
  } else size = Math.min(38, Math.max(12, (size * aspect) / 1.78));
  const f = 1 - Math.exp(-dt * (wide ? 5 : hot ? 2.1 : 1.28));
  focus.x += (dest.x - focus.x) * f;
  focus.y += (dest.y - focus.y) * f;
  width += (size - width) * f;
}
function hud() {
  const sec = Math.floor(now.tick / HZ);
  $('time').textContent = [Math.floor(sec / 60), sec % 60].map((v) => String(v).padStart(2, '0')).join(':');
  for (let t = 0; t < 2; t++) {
    const army = now.units.filter((u) => u.team === t),
      hq = army.find((u) => u.kind === 'hq');
    teams[t].querySelector('i').style.width = (hq ? (100 * hq.hp) / hq.max : 0) + '%';
    teams[t].querySelector('.info').textContent =
      '兵力 ' +
      army.filter((u) => ['tank', 'guard', 'drone'].includes(u.kind) && !u.down).length +
      '　击毁 ' +
      now.kills[t];
  }
  const c = minimap;
  c.clearRect(0, 0, 240, 150);
  c.fillStyle = '#ccc2af3a';
  for (let i = 0; i < W * H; i++) if (game.land[i] === 1) c.fillRect((i % W) * 5, Math.floor(i / W) * 5, 5, 5);
  for (const u of now.units) {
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
  game.reset();
  now = old = game.state();
  scene.reset();
  index = acc = 0;
  paused = false;
  action = null;
  focus = { x: 7.9, y: 15.14 };
  width = 16;
  $('#pause').textContent = 'Ⅱ';
  $('#result').hidden = true;
  hud();
}
$('#again').onclick = $('#restart').onclick = restart;
$('#pause').onclick = () => {
  if (now.result >= 0) return restart();
  paused = !paused;
  $('#pause').textContent = paused ? '▶' : 'Ⅱ';
};
$('#speed').onclick = () => {
  speed = speed === 4 ? 0.5 : speed * 2;
  $('#speed').textContent = speed + '×';
};
function view(v) {
  wide = v;
  $('#wide').classList.toggle('on', v);
  $('#auto').classList.toggle('on', !v);
}
$('#wide').onclick = () => view(true);
$('#auto').onclick = () => view(false);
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
  const dt = paused ? 0 : real * speed;
  acc += dt * HZ;
  const shots = [];
  while (acc >= 1 && !paused) {
    acc -= 1;
    step();
    shots.push(...now.shots);
  }
  direct(real);
  hud();
  scene.draw({ ...now, shots }, old, acc, dt, focus, width);
  requestAnimationFrame(frame);
}
hud();
scene.draw(now, old, 0, 0, focus, width);
requestAnimationFrame(frame);
