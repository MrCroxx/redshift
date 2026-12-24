import { large, radius, mobile } from '../../roster.js';
import { clamp } from '../kinematics.js';
import { unitName } from '../expedition/lexicon.js';
import {
  byId,
  fill,
  icon,
  statusOf,
  stamp,
  seconds,
  etaText,
  jobLabels,
  faction,
  updateText,
} from './common.js';
import { portrait } from './sheet.js';
import { W } from '../../engine.js';
import { sightTiles } from './sight.js';

function visionRange(game, u) {
  if (u.down || u.vacant) return 0;
  if (u.build) return 3;
  const high = game.land[Math.round(u.x) + W * Math.round(u.y)] === 2 && u.kind !== 'drone';
  return u.sight + (high ? 2.5 : 0);
}

function details(u, s, rule, game) {
  if (s.hidden) return '仅目视 · 指令与生产信息未知';
  const job = s.jobs.find((j) => j.u.id === u.id);
  if (job) {
    const label =
      job.type === 'train' || job.type === 'refit' ? unitName({ kind: job.kind, faction: u.faction }) : '';
    return (
      jobLabels[job.type] +
      label +
      ' · ' +
      etaText(job) +
      (job.waiting.length ? ' · 待产 ' + job.waiting.length : '')
    );
  }
  const lines = [];
  if (u.kind === 'truck') lines.push(u.kit ? '携带抢修套件' : '载矿 ' + u.cargo);
  if (u.queue && !u.queue.length && large(u)) lines.push('产线空闲');
  if (u.kind === 'warden' || u.crewHP > 0) lines.push('乘员 ' + u.crewHP);
  if (u.silent) lines.push('保持静默');
  if (u.down) lines.push('需要抢修');
  else if (!u.vacant && rule.damage > 0) lines.push(u.cd > 0 ? '冷却 ' + seconds(u.cd) : '武器就绪');
  if (u.sight) lines.push('目视 ' + visionRange(game, u));
  if (u.siege) lines.push('曲射');
  return lines.join(' · ') || '装甲 ' + rule.armour;
}

export function inspectionCard({ scene, nav, game, toast }) {
  const card = byId('choice'),
    marks = byId('marks'),
    btn = byId('bars');
  const g = marks.getContext('2d');
  const modes = ['受损血条', '全部血条', '隐藏血条'];
  let bars = 0,
    current = '',
    solo = false,
    observer = null,
    tiles = null,
    lastUnit = null;
  btn.innerHTML = icon('bars');
  function activate() {
    btn.title = '当前为' + modes[bars] + ' · 点击切换（V）';
    btn.setAttribute('aria-label', modes[bars]);
    btn.classList.toggle('on', bars === 1);
    btn.classList.toggle('off', bars === 2);
  }
  activate();
  btn.onclick = () => {
    bars = (bars + 1) % 3;
    activate();
    toast(modes[bars]);
  };
  function toggleSight() {
    if (!observer || !nav.active || observer.id !== nav.chosen) {
      toast('先选中可检查的单位或建筑');
      return;
    }
    solo = !solo;
    if (solo) {
      nav.survey(observer, visionRange(game, observer));
      toast('青色区域 · ' + unitName(observer) + '当前的独立目视范围');
    }
  }
  function depositCard(d) {
    const key = 'ore' + d.x + '/' + d.y;
    if (key !== current) {
      current = key;
      card.className = 'mineral';
      card.innerHTML = `${icon('materials')}<div class="traits">
        <div class="row"><b>天然矿脉</b><small>格位 ${d.x} , ${d.y}</small></div>
        <div class="row"><small>剩余储量</small><span class="numbers"></span></div>
        ${fill(0)}<p></p>
      </div><div class="choice-actions"><button id="deselect">取消</button></div>`;
      byId('deselect').onclick = nav.clear;
    }
    card.hidden = false;
    const known = d.remaining != null;
    updateText(card.querySelector('.numbers'), (known ? d.remaining : '?') + ' / ' + d.capacity);
    updateText(
      card.querySelector('p'),
      !known
        ? '当前不可见 · 余量未知'
        : d.remaining === 0
          ? '矿脉枯竭'
          : '已采出 ' + (d.capacity - d.remaining),
    );
    card.querySelector('.meter i').style.width = (known ? d.remaining / d.capacity : 0) * 100 + '%';
  }
  function update(s) {
    const side = s.teams.find((t) => t.units.some((u) => u.id === nav.chosen));
    if (!side) {
      solo = false;
      tiles = observer = lastUnit = null;
      if (nav.deposit) return depositCard(nav.deposit);
      if (!card.hidden) {
        card.hidden = true;
        card.replaceChildren();
        current = '';
      }
      return;
    }
    const u = side.units.find((v) => v.id === nav.chosen);
    observer = side.hidden || u.vacant || u.down ? null : u;
    if (!observer) solo = false;
    if (solo && lastUnit !== observer) tiles = sightTiles(game, observer);
    if (!solo) tiles = null;
    lastUnit = solo ? observer : null;
    const key = [s.pov, u.id, u.kind].join('/');
    if (current !== key) {
      current = key;
      card.className = 'side-' + u.team;
      const art = game.setup
        ? `<button id="inspect-art" title="查看图鉴" aria-label="在图鉴中查看${unitName(u)}">${portrait(u)}</button>`
        : portrait(u);
      card.innerHTML = `${art}
        <div class="traits">
          <div class="row"><b>${unitName(u)}　</b><small>${faction(u)} · #${u.id}</small></div>
          <div class="row"><small id="unit-state"></small><span class="numbers"></span></div>
          ${fill(0)}
          <p></p>
        </div><div class="choice-actions">
          <button id="follow" title="跟随当前目标（F）"></button>
          <button id="solo" title="单个单位的目视范围（R）">目视</button>
          <button id="deselect" title="取消选择（Esc）">取消</button>
        </div>`;
      if (game.setup) byId('inspect-art').onclick = () => byId('guide-open').click();
      byId('follow').onclick = nav.follow;
      byId('solo').onclick = toggleSight;
      byId('deselect').onclick = nav.clear;
    }
    card.hidden = false;
    const sight = byId('solo');
    sight.hidden = !observer;
    sight.classList.toggle('on', solo);
    sight.setAttribute('aria-pressed', String(solo));
    updateText(byId('unit-state'), statusOf(u));
    updateText(card.querySelector('.numbers'), u.hp + ' / ' + u.max);
    card.querySelector('.meter i').style.width = 100 * clamp(u.hp / u.max) + '%';
    updateText(card.querySelector('p'), details(u, side, game.catalog[u.faction][u.kind], game));
    const follow = byId('follow');
    follow.classList.toggle('on', nav.tracking);
    updateText(follow, nav.tracking ? '解除跟随' : '跟随');
  }
  function paint(units, width, quiet) {
    const active = nav.chosen;
    const list = units.filter(
      (u) => u.id === active || (!quiet && bars !== 2 && (bars === 1 || u.build || u.down || u.hp < u.max)),
    );
    const d = nav.deposit;
    marks.hidden = !d && (bars === 2 || !list.length);
    if (marks.hidden) return;
    const w = marks.clientWidth,
      h = marks.clientHeight,
      dpi = Math.min(2, devicePixelRatio);
    if (marks.width !== Math.round(w * dpi) || marks.height !== Math.round(h * dpi)) {
      marks.width = Math.round(w * dpi);
      marks.height = Math.round(h * dpi);
    }
    g.setTransform(dpi, 0, 0, dpi, 0, 0);
    g.clearRect(0, 0, w, h);
    const { pitch } = scene.orientation(),
      tile = w / width;
    if (d) {
      const [x, y] = scene.groundPoint(d.x, d.y);
      g.lineWidth = 1.8;
      g.strokeStyle = '#92efd4';
      g.beginPath();
      g.ellipse(
        x,
        y,
        Math.max(11, tile * 0.86),
        Math.max(9, tile * 0.86 * Math.sin(pitch)),
        0,
        0,
        Math.PI * 2,
      );
      g.stroke();
    }
    const occupied = [];
    list.sort((a, b) => Number(b.id === active) - Number(a.id === active) || a.hp / a.max - b.hp / b.max);
    for (const u of list) {
      const picked = u.id === active;
      const pos = scene.actorPoint(u.id);
      if (!pos) continue;
      const [x, y] = pos;
      const r = tile * (large(u) ? 1.79 : (radius[u.kind] ?? 0.69));
      if (x < -r || x > w + r || y < -r || y > h + 2 * r) continue;
      const team = u.team ? '#63cbff' : '#ff8752';
      if (bars === 2) continue;
      const lift = large(u)
        ? u.kind === 'hq'
          ? 2.35
          : 1.58
        : !mobile(u.kind)
          ? 1.65
          : u.kind === 'fan'
            ? 1.88
            : u.kind === 'drone'
              ? 0.42
              : u.kind === 'guard'
                ? 0.69
                : 0.83;
      const above = y - Math.max(8, r * 0.63 * Math.sin(pitch) + lift * tile * Math.cos(pitch)) - 9;
      const len = Math.round(clamp(r * 1.34, large(u) ? 40 : 21, picked ? 90 : 55));
      const bx = Math.round(x - len / 2),
        by = Math.round(above);
      if (!picked && occupied.some((p) => Math.abs(by - p.y) < 7 && Math.abs(p.x - x) < (len + p.w) / 2 + 2))
        continue;
      occupied.push({ x, y: by, w: len });
      const hp = clamp(u.hp / u.max);
      g.fillStyle = '#060910d6';
      g.fillRect(bx - 1, by - 1, len + 2, u.build ? 8 : 5);
      g.fillStyle = '#394450';
      g.fillRect(bx, by, len, 3);
      g.fillStyle = u.down ? '#ef5147' : team;
      g.fillRect(bx, by, Math.max(1, Math.round(len * hp)), 3);
      if (u.build) {
        g.fillStyle = '#f2cd83';
        g.fillRect(bx, by + 4, len * (1 - u.build / game.catalog[u.faction][u.kind].time), 2);
      }
    }
  }
  return {
    update,
    paint,
    toggleSight,
    get tiles() {
      return tiles;
    },
  };
}

// The timeline is a history of witnessed losses. Orange ticks above the
// line belong to team zero, blue ticks below to team one.
export function pulseTrack(tape) {
  const canvas = byId('pulse-track'),
    g = canvas.getContext('2d');
  const progress = byId('progress'),
    peek = byId('peek');
  let key = '',
    losses = [],
    team = -1,
    last = -1;
  const hide = () => {
    peek.hidden = true;
    peek.replaceChildren();
  };
  function preview(e) {
    const rect = progress.getBoundingClientRect(),
      width = rect.width - 10;
    const x = clamp(e.clientX - rect.left - 5, 0, width);
    const target = Math.round((x / width) * progress.max);
    const threshold = Math.min(12, (6 * progress.max) / width);
    let nearest = null;
    for (const item of losses) {
      const delta = Math.abs(item.tick - target);
      if (delta <= threshold && (!nearest || delta < Math.abs(nearest.tick - target))) nearest = item;
    }
    peek.hidden = false;
    peek.textContent = stamp(target);
    if (nearest) {
      const label = document.createElement('span');
      label.className = 'side-' + nearest.team;
      label.textContent = stamp(nearest.tick) + ' · ' + faction(nearest) + '损失' + unitName(nearest);
      peek.append(label);
    }
    peek.style.left =
      'clamp(0px, ' +
      (x + 5 - peek.offsetWidth / 2) +
      'px, ' +
      Math.max(0, rect.width - peek.offsetWidth) +
      'px)';
  }
  progress.onpointermove = progress.onpointerdown = preview;
  progress.onpointerleave = progress.onpointercancel = progress.onpointerup = hide;
  return (tick, pov, end) => {
    if (pov !== team || tick < last) hide();
    team = pov;
    last = tick;
    canvas.hidden = pov !== -1;
    if (canvas.hidden) {
      if (key) {
        key = '';
        losses = [];
        g.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpi = Math.min(2, devicePixelRatio);
    const next = [w, h, dpi, tick, end].join('/');
    if (next === key || !w || !h) return;
    key = next;
    if (canvas.width !== Math.round(w * dpi) || canvas.height !== Math.round(h * dpi)) {
      canvas.width = Math.round(w * dpi);
      canvas.height = Math.round(h * dpi);
    }
    g.setTransform(dpi, 0, 0, dpi, 0, 0);
    g.clearRect(0, 0, w, h);
    losses = tape.history().events.filter((e) => e.type === 'lost');
    if (!end) return;
    for (const e of losses) {
      const x = Math.round((e.tick / end) * w),
        len = large(e) ? 9 : 5;
      g.fillStyle = e.team ? '#63cbffc4' : '#ff8752d4';
      g.fillRect(x, h / 2 + (e.team ? 3 : -3), 1.6, e.team ? len : -len);
    }
  };
}
