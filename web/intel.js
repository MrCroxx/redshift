import { W, H } from '../engine.js';
const bands = {
  heavy: '重型信号',
  light: '轻型信号',
  foot: '步兵',
  vehicle: '车辆',
  air: '飞行器',
  mixed: '混合回波',
};
const tint = (c) => (c.channel === 'emission' ? '#ff9485' : c.channel === 'scan' ? '#80e5ff' : '#ffce80');
export const label = (c) => bands[c.band] || (c.channel === 'emission' ? '扫描源' : '未知动静');

// Only decision snapshots can supply enemy information. Keep friendly motion
// smooth, but do not interpolate an enemy toward a position never observed.
export function perspective(frame, view) {
  if (!view) return frame;
  const { team, enemies } = view;
  return {
    ...frame,
    deposits: view.deposits,
    units: [
      ...frame.units.filter((u) => u.team === team),
      ...enemies.map((u) => ({ ...u, team: 1 - team, face: team ? 0 : Math.PI, aim: team ? 0 : Math.PI })),
    ],
    shots: [],
    restricted: true,
    observer: team,
  };
}
export function overlay(canvas) {
  const g = canvas.getContext('2d');
  const fog = document.createElement('canvas');
  fog.width = W + 20;
  fog.height = H + 20;
  const f = fog.getContext('2d');
  let cache;
  return (view, project, clock) => {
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
    for (const enemy of view.enemies) {
      const [x, y] = project(enemy.x, enemy.y, enemy.kind === 'drone' ? 2.17 : 1);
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
      if (labels.some(([i, j]) => Math.abs(x - i) < 93 && Math.abs(y - j) < 26)) continue;
      labels.push([x, y]);
      const text = stale ? label(c) + ' · ' + age + ' 秒前' : label(c);
      g.font = '600 12px system-ui';
      g.textAlign = 'center';
      const l = g.measureText(text).width + 18;
      g.fillStyle = '#08101beb';
      g.fillRect(x - l / 2, y - 12, l, 24);
      g.fillStyle = color;
      g.fillText(text, x, y + 4);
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
