import { flying, large } from '../roster.js';
import { W, H } from '../engine.js';
import { evidence } from '../evidence.js';
import { unitName } from '../lexicon.js';
const bands = {
  heavy: '重型信号',
  light: '轻型信号',
  foot: '步兵',
  vehicle: '车辆',
  air: '飞行器',
  mixed: '混合回波',
  assembly: '地面生产',
  flight: '航空作业',
  mining: '采掘',
  foundation: '施工',
  base: '基地轮廓',
  research: '研发设施',
  structure: '建筑轮廓',
  ground: '地面目标',
};
export const media = {
  ground: '移动回波',
  scan: '主动扫描',
  sound: '空气声',
  tremor: '地振',
  emission: '辐射',
  spectrum: '频谱截收',
  work: '地层作业',
  echo: '视差回波',
  wake: '飞行尾流',
};
const hues = {
  sound: '#6eead4',
  tremor: '#ffb378',
  emission: '#ff9485',
  scan: '#80e5ff',
  spectrum: '#b8ceda',
  work: '#e6ad83',
  echo: '#8fc3bb',
  wake: '#d3bfdd',
};
const tint = (c) => hues[c.channel] ?? '#ffce80';
export function label(c, expedition = false) {
  if (['spectrum', 'echo'].includes(c.channel) && c.quality === 'presence') return '受扰未分类';
  if (c.channel === 'emission') return expedition ? '辐射源' : '扫描源';
  if (expedition && c.channel === 'scan' && c.quality === 'presence') return '扫描受扰';
  if (expedition && c.band === 'foot') return '步行单位';
  if (expedition && c.band === 'vehicle') return '载具';
  return bands[c.band] || '未知动静';
}
// No truth labels or fixed confidence scores. All follow-up text can be
// reconstructed from the current, once-per-second decision snapshot.
export function sectorLine(view, mark) {
  if (!mark || view.team !== mark.team || view.tick < mark.tick) return '';
  const { seen, classes, channels, possibleFeint } = evidence(view, mark);
  if (seen.length) return '同区目视　' + [...new Set(seen.map(unitName))].join(' / ');
  if (classes.length)
    return (
      '同区扫描　' +
      classes.map((band) => label({ band }, true)).join(' / ') +
      (possibleFeint ? ' · 疑似诱饵' : '')
    );
  if (channels.has('scan')) return '同区扫描受扰 · 类别未知';
  if (possibleFeint) return '空气声与回波可能来自同一诱饵';
  if (channels.size) return '同区' + [...channels].map((k) => media[k]).join(' + ') + ' · 尚未目视';
  return '原报告区 · 暂无新线索';
}

export function reportLine(contacts, expedition) {
  if (!contacts.length) return '暂无额外信号';
  const groups = new Map();
  for (const c of contacts) {
    if (c.at !== contacts[0].at) continue;
    if (!groups.has(c.channel)) groups.set(c.channel, new Set());
    groups.get(c.channel).add(label(c, expedition));
  }
  return [...groups]
    .map(([channel, labels]) => media[channel] + ' · ' + [...labels].join(' / '))
    .join('　');
}

// Only decision snapshots can supply enemy information. Keep friendly motion
// smooth, but do not interpolate an enemy toward a position never observed.
export function perspective(frame, view) {
  if (!view) return frame;
  const { team, enemies } = view;
  return {
    tick: frame.tick,
    result: frame.result,
    deposits: view.deposits,
    units: [
      ...frame.units.filter((u) => u.team === team),
      ...enemies.map((u) => ({
        ...u,
        team: u.team ?? 1 - team,
        face: u.face ?? (team ? 0 : Math.PI),
        aim: team ? 0 : Math.PI,
      })),
    ],
    shots: [],
    restricted: true,
    observer: team,
  };
}
// The marker is derived from the current player's report. Never snap
// the position to a hidden actor, even if a stale observation has a kind.
export function focusReport(side, p) {
  if (!side || side.hidden || !side.outlook) return;
  const at = (q) => q && q.x === p.x && q.y === p.y;
  const order = side.reaction;
  const base = { team: side.team, tick: side.tick, x: p.x, y: p.y };
  if (at(order) && (!p.type || p.op)) {
    const text = order.kind
      ? unitName({ faction: side.faction, kind: order.kind }) + ' · ' + order.status
      : order.report.type === 'research'
        ? '压制研发区'
        : '袭扰分矿';
    return { ...base, text, extent: large(order) ? 1.5 : 0.65 };
  }
  const report = side.outlook.find((w) => at(w) && (!p.source || p.source === w.source));
  if (!report) return;
  if (report.side === null) return { ...base, channel: report.source };
  const name =
    report.count && report.kind !== 'factory'
      ? '地面部队'
      : unitName({ faction: side.factions[report.side], kind: report.kind });
  return {
    ...base,
    text: name + (report.at === side.tick ? ' · 目视' : ' · 上次目视'),
    extent: large(report) ? 1.5 : 0.83,
    air: flying(report.kind),
  };
}
export function overlay(canvas, expedition = false) {
  const g = canvas.getContext('2d');
  const fog = document.createElement('canvas');
  fog.width = W + 20;
  fog.height = H + 20;
  const f = fog.getContext('2d');
  let cache;
  return (view, project, clock, mark) => {
    if (!view) {
      canvas.hidden = true;
      return;
    }
    canvas.hidden = false;
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      s = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * s) || canvas.height !== Math.round(h * s)) {
      canvas.width = Math.round(w * s);
      canvas.height = Math.round(h * s);
    }
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, w, h);
    if (cache !== view) {
      cache = view;
      f.clearRect(0, 0, fog.width, fog.height);
      f.fillStyle = '#081020cb';
      f.fillRect(0, 0, fog.width, fog.height);
      for (let i = 0; i < W * H; i++) {
        if (!view.fog[i]) continue;
        const x = 10 + (i % W),
          y = 10 + Math.floor(i / W);
        f.clearRect(x, y, 1, 1);
        if (view.fog[i] === 1) {
          f.fillStyle = '#19273b86';
          f.fillRect(x, y, 1, 1);
        }
      }
    }
    const [x, y] = project(0, 0),
      [u, v] = project(1, 0),
      [a, b] = project(0, 1);
    g.save();
    g.transform(u - x, v - y, a - x, b - y, x, y);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(fog, -10.5, -10.5);
    g.restore();
    // Mark the entire original report cell. Keep it fixed during a
    // follow-up, even if an actual unit in that area moves out of sight.
    if (mark && mark.team === view.team && view.tick >= mark.tick) {
      const lo = (n) => Math.floor((n + 0.5) / 4) * 4 - 0.5;
      const x0 = mark.extent ? mark.x - mark.extent : lo(mark.x),
        y0 = mark.extent ? mark.y - mark.extent : lo(mark.y);
      const span = mark.extent ? 2 * mark.extent : 4;
      const x1 = Math.min(W - 0.5, x0 + span),
        y1 = Math.min(H - 0.5, y0 + span);
      const edge = Math.min(0.68, span * 0.24);
      const corner = (x, y) => project(x, y, mark.air ? 1.6 : 0);
      g.save();
      g.strokeStyle = mark.text ? '#ecd4aa' : tint(mark);
      g.globalAlpha = view.tick - mark.tick < 40 ? 0.93 : 0.46;
      g.lineWidth = 2.2;
      g.beginPath();
      for (const i of [x0, x1])
        for (const j of [y0, y1]) {
          g.moveTo(...corner(i + (i === x0 ? edge : -edge), j));
          g.lineTo(...corner(i, j));
          g.lineTo(...corner(i, j + (j === y0 ? edge : -edge)));
        }
      g.stroke();
      g.restore();
    }
    for (const enemy of view.enemies) {
      const [x, y] = project(enemy.x, enemy.y, flying(enemy.kind) ? 2.17 : 1);
      g.fillStyle = view.team ? '#ff7244' : '#74d6ff';
      g.beginPath();
      g.moveTo(x - 4, y - 6);
      g.lineTo(x + 4, y - 6);
      g.lineTo(x, y - 1);
      g.fill();
    }
    const scale = Math.hypot(u - x, v - y),
      vertical = Math.hypot(a - x, b - y);
    const labels = [];
    for (const c of view.contacts) {
      const [x, y] = project(c.x, c.y),
        age = (view.tick - c.at) / 10,
        stale = age >= (c.channel === 'ground' ? 2 : 1);
      const r = c.radius * scale;
      const rr = c.radius * vertical;
      if (x + r < 0 || x - r > w || y + rr < 0 || y - rr > h) continue;
      const color = stale ? '#b5c3d2' : tint(c);
      g.save();
      g.globalAlpha = stale ? 0.38 : 0.93;
      g.strokeStyle = color;
      g.lineWidth = 1.35;
      g.setLineDash(stale ? [2, 7] : c.quality === 'class' ? [] : [9, 6]);
      g.lineDashOffset = -clock * 5;
      g.beginPath();
      g.ellipse(x, y, r, rr, 0, 0, 2 * Math.PI);
      g.stroke();
      const glow = g.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, color + '37');
      glow.addColorStop(1, color + '03');
      g.fillStyle = glow;
      g.fill();
      g.restore();
      if (labels.some(([i, j]) => Math.abs(x - i) < 143 && Math.abs(y - j) < 26)) continue;
      labels.push([x, y]);
      const same = expedition
        ? view.contacts.filter((p) => p.x === c.x && p.y === c.y && p.at === c.at)
        : [c];
      const message =
        same.length > 1
          ? same.map((p) => media[p.channel]).join(' + ') +
            (same.some((p) => p.band === 'heavy') ? ' · 重型' : '')
          : view.faction && ['sound', 'tremor'].includes(c.channel)
            ? media[c.channel] + ' · ' + (bands[c.band] || '有动静')
            : label(c, expedition);
      const text = stale ? message + ' · ' + age + ' 秒前' : message;
      g.font = '600 12px system-ui';
      g.textAlign = 'center';
      const l = g.measureText(text).width + 18;
      g.fillStyle = '#08101beb';
      g.fillRect(x - l / 2, y - 12, l, 24);
      g.fillStyle = color;
      g.fillText(text, x, y + 4);
    }
    if (mark?.text && view.team === mark.team && view.tick >= mark.tick) {
      // Keep the name below the footprint and out of the firing line.
      const [px, py] = project(mark.x, mark.y, mark.air ? 1.6 : 0);
      const bottom = py + Math.hypot(v - y, b - y) * mark.extent * 1.34 + 20;
      g.save();
      g.font = '12px system-ui,sans-serif';
      g.textAlign = 'center';
      const l = Math.ceil(g.measureText(mark.text).width) + 18;
      g.fillStyle = '#0c1014ea';
      g.fillRect(px - l / 2, bottom - 12, l, 24);
      g.fillStyle = '#ead8b8';
      g.fillText(mark.text, px, bottom + 4);
      g.restore();
    }
  };
}
export function mapIntel(c, view) {
  if (!view) return;
  for (let i = 0; i < W * H; i++)
    if (view.fog[i] !== 2) {
      c.fillStyle = view.fog[i] ? '#17203477' : '#030b17bb';
      c.fillRect((i % W) * 5, Math.floor(i / W) * 5, 5, 5);
    }
  for (const p of view.contacts) {
    c.setLineDash([3, 3]);
    c.strokeStyle = tint(p);
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc((p.x + 0.5) * 5, (p.y + 0.5) * 5, p.radius * 5, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
}
