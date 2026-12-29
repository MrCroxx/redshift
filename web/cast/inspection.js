import { large } from '../../roster.js';
import { clamp } from '../kinematics.js';
import { unitName, unitRole } from '../../lexicon.js';
import { byId, fill, icon, stamp, faction, updateText } from './common.js';
import { portrait } from './sheet.js';
import { sightTiles, fireTiles } from './sight.js';
import { unitInfo, visionRange } from './unit-info.js';
import { drawBars } from './vitals.js';

export function inspectionCard({ scene, nav, game, toast }) {
  const card = byId('choice'),
    marks = byId('marks'),
    btn = byId('bars');
  const barsLayer = drawBars(marks, scene, game);
  const modes = ['受损血条', '全部血条', '隐藏血条'];
  let bars = 0,
    current = '',
    solo = null,
    reach = 0,
    airReach = 0,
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
  function toggleSight(mode = 'sight') {
    if (
      !observer ||
      !nav.active ||
      observer.id !== nav.chosen ||
      (mode === 'fire' && !reach) ||
      (mode === 'air' && !airReach)
    ) {
      toast('先选中可检查的单位或建筑');
      return;
    }
    solo = solo === mode ? null : mode;
    lastUnit = null;
    if (solo) {
      if (solo === 'sight') {
        nav.survey(observer, visionRange(game, observer));
        toast('青色 · ' + unitName(observer) + '的独立目视范围');
      } else {
        const air = solo === 'air';
        nav.survey(observer, air ? airReach : reach);
        toast(
          (air ? '蓝色 · 对空 ' + airReach : '琥珀色 · 对地 ' + +reach.toFixed(2)) +
            ' 格，开火仍需己方视野',
        );
      }
    }
  }
  function depositCard(d) {
    const key = 'ore' + d.x + '/' + d.y;
    if (key !== current) {
      current = key;
      card.className = 'mineral';
      card.innerHTML = `${icon('materials')}<div class="traits">
        <div class="row"><b>${d.capacity > 240 ? '富矿脉' : d.capacity < 240 && game.setup ? '浅层矿脉' : '天然矿脉'}</b><small>格位 ${d.x} , ${d.y}</small></div>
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
          : '已采出 ' +
            (d.capacity - d.remaining) +
            ' · 每车 ' +
            (d.capacity > 240
              ? game.setup
                ? '30 材料 · 1 精材，' + game.mining.localRadius + ' 格内交付再得 1'
                : 30
              : 20),
    );
    card.querySelector('.meter i').style.width = (known ? d.remaining / d.capacity : 0) * 100 + '%';
  }
  function update(s) {
    const side = s.teams.find((t) => t.units.some((u) => u.id === nav.chosen));
    if (!side) {
      solo = null;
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
    const info = unitInfo(game, side, u);
    observer = side.hidden || u.vacant || u.down ? null : u;
    reach = info.reach;
    airReach = info.airReach;
    const key = [s.pov, u.id, u.kind].join('/');
    if (!observer || current !== key || (solo === 'fire' && !reach) || (solo === 'air' && !airReach))
      solo = null;
    if (solo && lastUnit !== observer)
      tiles =
        solo === 'sight'
          ? sightTiles(game, u)
          : fireTiles(game, u, solo === 'air' ? airReach : reach, solo);
    if (!solo) tiles = null;
    lastUnit = solo ? observer : null;
    if (current !== key) {
      current = key;
      card.className = 'unit-info side-' + u.team;
      const art = game.setup
        ? `<button id="inspect-art" title="查看图鉴" aria-label="在图鉴中查看${unitName(u)}">${portrait(u)}</button>`
        : portrait(u);
      card.innerHTML = `${art}
      <div class="traits">
        <div class="row"><b title="${unitRole(u)}">${unitName(u)}</b><small>${faction(u)} · #${u.id}</small><span id="unit-state"></span><span class="numbers"></span></div>
        ${fill(0)}
        <div class="parameters"></div>
        <div class="talents">${info.title}</div>
        <p id="unit-live"></p>
        <span class="activity" hidden><i></i></span>
      </div>
      <div class="choice-actions">
        <button id="follow" title="跟随当前目标（F）"></button>
        <button id="solo" title="单个单位的目视范围（R）">目视</button>
        <button id="fire-zone" title="该单位对地射程">对地</button>
        <button id="air-zone" title="该单位对空射程">对空</button>
        <button id="deselect" title="取消选择（Esc）">取消</button>
      </div>
      <div class="more-info"><button id="skill-info" aria-expanded="false" aria-controls="unit-skills">能力详情</button><small></small></div>
      <div id="unit-skills" hidden>${info.description}</div>`;
      if (game.setup) byId('inspect-art').onclick = () => byId('guide-open').click();
      byId('follow').onclick = nav.follow;
      byId('solo').onclick = () => toggleSight();
      byId('fire-zone').onclick = () => toggleSight('fire');
      byId('air-zone').onclick = () => toggleSight('air');
      byId('deselect').onclick = nav.clear;
      byId('skill-info').onclick = () => {
        const panel = byId('unit-skills');
        panel.hidden = !panel.hidden;
        byId('skill-info').setAttribute('aria-expanded', String(!panel.hidden));
      };
    }
    card.hidden = false;
    for (const [id, mode, allowed] of [
      ['solo', 'sight', observer],
      ['fire-zone', 'fire', reach],
      ['air-zone', 'air', airReach],
    ]) {
      const button = byId(id);
      button.hidden = !allowed;
      button.classList.toggle('on', solo === mode);
      button.setAttribute('aria-pressed', String(solo === mode));
    }
    updateText(byId('unit-state'), info.status);
    updateText(card.querySelector('.numbers'), u.hp + ' / ' + u.max);
    card.classList.toggle('critical', !!u.down || (u.hp / u.max <= 0.25 && !u.build));
    card.querySelector('.meter i').style.width = 100 * clamp(u.hp / u.max) + '%';
    const stats = card.querySelector('.parameters');
    const row = info.stats.map(([title, n]) => `<span>${title} <strong>${n}</strong></span>`).join('');
    if (stats.dataset.row !== row) {
      stats.innerHTML = row;
      stats.dataset.row = row;
    }
    updateText(byId('unit-live'), info.live);
    byId('unit-live').classList.toggle('warning', !!info.alarm);
    updateText(card.querySelector('.more-info small'), info.detail);
    const progress = card.querySelector('.activity');
    progress.hidden = info.progress == null;
    if (!progress.hidden) progress.firstChild.style.width = clamp(info.progress) * 100 + '%';
    const follow = byId('follow');
    follow.classList.toggle('on', nav.tracking);
    updateText(follow, nav.tracking ? '解除跟随' : '跟随');
  }
  function paint(units, width, quiet, time, pov) {
    barsLayer(units, width, quiet, time, pov, bars, nav.chosen, nav.deposit);
  }
  return {
    update,
    paint,
    toggleSight,
    get lens() {
      return solo;
    },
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
      g.fillStyle = ['#bd8b71b8', '#86afc2b8', '#b79bc2b8'][e.team];
      if (e.team === 2) g.fillRect(x - 0.6, h / 2 - len * 0.36, 2.8, len * 0.72);
      else g.fillRect(x, h / 2 + (e.team ? 3 : -3), 1.6, e.team ? len : -len);
    }
  };
}
