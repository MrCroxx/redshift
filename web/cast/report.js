import { byId, clock, stamp, icon, eventRow, faction, updateText } from './common.js';
import { HZ } from '../../engine.js';
const metrics = {
  army: ['兵力', '当前能作战的机动单位数'],
  value: ['军力价值', '可作战机动单位的标准材料造价'],
  lost: ['战损', '累计摧毁的单位和建筑，含初始部队'],
  lossCost: ['损失价值', '累计损失的标准材料造价，不含精材与排队订单'],
  ore: ['采集总量', '矿石与残骸实际交付量，不含基地被动产出'],
  recent: ['采集速度', '过去 30 秒内交付的矿石，开局不足 30 秒时取实际数量'],
  materials: ['材料', '可用材料库存，已预付的订单不计入'],
  precision: ['精材', '当前可用精材'],
};
const filters = {
  关键: (e) => e.type !== 'delivery',
  战损: (e) => ['lost', 'disabled', 'repaired'].includes(e.type),
  生产: (e) => ['trained', 'built', 'converted', 'boarded', 'exited', 'researched'].includes(e.type),
  采集: (e) => e.type === 'delivery' || e.type === 'salvaged',
};
const colors = ['#c69071', '#86a7b7', '#b29dbf'];
const fallback = (pair) => pair.find(Boolean);
function totals(teams) {
  const columns = [
    ['兵力', 'army'],
    ['采集', 'ore'],
    ['出厂', 'trained'],
    ['建成', 'built'],
    ['战损', 'lost'],
    ['损失材料', 'lossCost'],
  ];
  return `<table aria-label="战况统计"><thead><tr><th scope="col">阵营</th>${columns.map(([label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
   <tbody>${teams
     .map(
       (side) => `<tr class="summary side-${side.team}">
    <th scope="row">${icon(side.faction)}${faction(side)}</th>
    ${columns.map(([, key]) => `<td>${side[key]}</td>`).join('')}</tr>`,
     )
     .join('')}</tbody></table>`;
}

function ceiling(n) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, n / 4)));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((x) => x * magnitude)
    .find((x) => Number.isInteger(x) && x * 4 >= n);
  return (step || Math.ceil(n / 4)) * 4;
}

// Curves end at the presentation cursor. The graph steps at samples rather
// than suggesting an interpolated kill, order or fractional unit count.
export function report({ snapshot, history, jump, revisit, modal }) {
  const dialog = byId('report'),
    canvas = byId('curve');
  const g = canvas.getContext('2d');
  const graph = byId('graph-tabs'),
    filtersEl = byId('event-tabs');
  const list = byId('chronicle'),
    legend = byId('readout'),
    range = byId('graph-range');
  let samples = [],
    events = [],
    shown = [],
    teams = [],
    key = 'army',
    filter = '关键',
    at = 0,
    end = 0;
  const pad = 36;
  function paint() {
    if (!dialog.open || !samples.length) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpi = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpi) || canvas.height !== Math.round(h * dpi)) {
      canvas.width = Math.round(w * dpi);
      canvas.height = Math.round(h * dpi);
    }
    g.setTransform(dpi, 0, 0, dpi, 0, 0);
    g.clearRect(0, 0, w, h);
    const max = ceiling(
      Math.max(1, ...samples.map((pair) => Math.max(...teams.map((t) => pair[t.team][key])))),
    );
    const bottom = h - 27,
      top = 13;
    const y = (n) => bottom - ((bottom - top) * n) / max;
    const x = (t) => pad + ((w - 2 * pad) * t) / (end || 1);
    g.font = '11px ui-monospace, monospace';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillStyle = '#9cabb9';
    g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const value = (max * i) / 4,
        height = Math.round(y(value)) + 0.5;
      g.fillText(value, pad - 8, height);
      g.strokeStyle = '#8ba8c42e';
      g.beginPath();
      g.moveTo(pad, height);
      g.lineTo(w - pad, height);
      g.stroke();
    }
    g.textAlign = 'center';
    const steps = Math.min(Math.max(1, Math.floor(w / 100)), Math.floor(end / HZ));
    for (let i = 0; i <= steps; i++) {
      const tick = steps ? (i * end) / steps : 0;
      g.fillText(clock(tick), x(tick), h - 10);
    }
    for (const { team: t } of teams) {
      const line = new Path2D();
      line.moveTo(pad, y(samples[0][t][key]));
      let last = samples[0][t][key];
      for (const pair of samples) {
        const s = pair[t];
        line.lineTo(x(s.tick), y(last));
        line.lineTo(x(s.tick), y(s[key]));
        last = s[key];
      }
      const grad = g.createLinearGradient(0, top, 0, bottom);
      grad.addColorStop(0, colors[t] + '34');
      grad.addColorStop(1, colors[t] + '02');
      g.strokeStyle = colors[t];
      g.lineWidth = 2;
      if (teams.length > 1) g.setLineDash([[], [6, 2], [2, 2]][t]);
      g.stroke(line);
      g.setLineDash([]);
      line.lineTo(x(end), bottom);
      line.lineTo(pad, bottom);
      line.closePath();
      g.fillStyle = grad;
      g.fill(line);
    }
    const u = x(fallback(samples[at]).tick);
    g.strokeStyle = '#efe6d283';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(u, top);
    g.lineTo(u, bottom);
    g.stroke();
    for (const { team: t } of teams) {
      g.fillStyle = colors[t];
      g.strokeStyle = '#10151a';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(u, y(samples[at][t][key]), t === 0 ? 5.2 : 3.8, 0, 2 * Math.PI);
      g.fill();
      g.stroke();
    }
  }
  function cursor(i) {
    at = Math.max(0, Math.min(samples.length - 1, i));
    const pair = samples[at],
      tick = fallback(pair).tick;
    legend.innerHTML = teams
      .map((t) => `<span class="side-${t.team}">${faction(t)}　<b>${pair[t.team][key]}</b></span>`)
      .join('');
    range.value = at;
    range.style.setProperty('--position', (at / Math.max(1, samples.length - 1)) * 100 + '%');
    range.setAttribute('aria-valuetext', stamp(tick));
    updateText(byId('graph-seek'), '定位至 ' + stamp(tick));
    paint();
  }
  function choose(k) {
    key = k;
    for (const b of graph.children) b.setAttribute('aria-pressed', String(b.dataset.metric === key));
    updateText(byId('graph-note'), metrics[key][1]);
    cursor(at);
  }
  function showEvents(name) {
    filter = name;
    for (const b of filtersEl.children) b.setAttribute('aria-pressed', String(b.textContent === name));
    shown = events.filter(filters[filter]).reverse();
    list.innerHTML = shown.map(eventRow).join('') || '<div class="empty">还没有这类事件</div>';
    list.scrollTop = 0;
  }
  graph.innerHTML = Object.entries(metrics)
    .map(([id, [name]]) => `<button data-metric="${id}">${name}</button>`)
    .join('');
  for (const b of graph.children) b.onclick = () => choose(b.dataset.metric);
  filtersEl.innerHTML = Object.keys(filters)
    .map((k) => `<button>${k}</button>`)
    .join('');
  for (const b of filtersEl.children) b.onclick = () => showEvents(b.textContent);
  function close() {
    if (!dialog.open) return;
    dialog.close();
    for (const el of [list, legend, byId('summary')]) el.replaceChildren();
    g.clearRect(0, 0, canvas.width, canvas.height);
    samples = events = shown = teams = [];
    modal(false);
  }
  function open() {
    if (dialog.open) return;
    modal(true);
    const s = snapshot(),
      h = history();
    teams = s.teams.filter((t) => !t.hidden);
    samples = h.samples;
    events = h.events;
    at = samples.length - 1;
    end = s.tick;
    byId('summary').innerHTML = totals(teams);
    byId('report-state').textContent =
      (s.pov === -1 ? '全知' : faction(teams[0]) + '情报 · 仅本方') + '　/　' + stamp(end);
    byId('incidents').hidden = s.pov !== -1;
    dialog.classList.toggle('restricted', s.pov !== -1);
    range.max = at;
    dialog.showModal();
    if (s.pov === -1) showEvents(filter);
    choose(key);
  }
  byId('report-open').onclick = byId('result-report').onclick = open;
  byId('report-close').onclick = close;
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dialog.onclick = (e) => {
    if (e.target === dialog) close();
  };
  list.onclick = (e) => {
    const item = shown[e.target.closest('button')?.dataset.incident];
    if (item) {
      close();
      revisit(item);
    }
  };
  byId('graph-seek').onclick = () => {
    const tick = fallback(samples[at]).tick;
    close();
    jump(tick);
  };
  range.oninput = () => cursor(range.valueAsNumber);
  function point(e) {
    const box = canvas.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (e.clientX - box.left - pad) / (box.width - 2 * pad))) * end;
    let i = Math.min(samples.length - 1, Math.round(t / HZ));
    if (t >= (end + fallback(samples[Math.max(0, samples.length - 2)]).tick) * 0.5)
      i = samples.length - 1;
    if (i !== at) cursor(i);
  }
  canvas.onpointermove = canvas.onpointerdown = point;
  canvas.onclick = (e) => {
    point(e);
    byId('graph-seek').click();
  };
  new ResizeObserver(paint).observe(canvas);
  return { open, close };
}
