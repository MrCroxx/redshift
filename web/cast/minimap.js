import { W, H } from '../../engine.js';
import { flying, fighter, mobile } from '../../roster.js';
import { mapIntel } from '../intel.js';
import { clamp } from '../kinematics.js';

// Keep all coordinates in the 5 px per tile space used by mapIntel. Bake
// relief once. A high ridge has a lit lip and a shaded lee, a cliff gets a
// different cool stone colour. The map and signal overlay share tile centres.
const step = 5,
  scale = 2,
  size = step * scale,
  px = (x) => (x + 0.5) * step;
function relief(land) {
  const surface = document.createElement('canvas');
  const w = (surface.width = W * size),
    h = (surface.height = H * size);
  const g = surface.getContext('2d');
  const image = g.createImageData(w, h);
  const data = image.data;
  const at = (x, y) => land[clamp(x, 0, W - 1) + W * clamp(y, 0, H - 1)];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i / size - 0.5,
        y = j / size - 0.5,
        a = Math.round(x),
        b = Math.round(y);
      let rock = 0,
        hill = 0;
      for (let u = a - 1; u <= a + 1; u++)
        for (let v = b - 1; v <= b + 1; v++) {
          const tile = at(u, v);
          if (tile !== 1 && tile !== 2) continue;
          const dx = Math.max(0, Math.abs(x - u) - 0.27),
            dy = Math.max(0, Math.abs(y - v) - 0.27);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (tile === 1) rock = Math.max(rock, clamp((0.36 - d) * 4));
          else hill = Math.max(hill, clamp((0.68 - d) * 1.75));
        }
      const n = (i + j * w) * 4;
      const stone = rock > 0.32;
      const shade = (((i * 47 + j * 113 + (i ^ j) * 13) % 13) - 6) * 0.65;
      const line = stone && rock < 0.74 ? 21 : hill > 0.27 && hill < 0.42 ? 16 : 0;
      const lift = stone
        ? (at(a, b - 1) !== 1 ? 1 : 0) * (y - b < -0.23 ? 1 : 0) * 20 -
          (at(a, b + 1) !== 1 && y - b > 0.15 ? 15 : 0)
        : 0;
      const common = shade + line + lift;
      data[n] = 18 + 44 * rock + 49 * hill + common;
      data[n + 1] = 23 + 44 * rock + 38 * hill + common;
      data[n + 2] = 26 + 44 * rock + 24 * hill + common;
      data[n + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  g.fillStyle = '#a1b3b411';
  for (let x = 4; x < W; x += 4) g.fillRect(x * size, 0, 1, h);
  for (let y = 4; y < H; y += 4) g.fillRect(0, y * size, w, 1);
  return surface;
}

export function minimap(canvas, land, scene) {
  const c = canvas.getContext('2d');
  const base = relief(land);
  canvas.width = base.width;
  canvas.height = base.height;
  c.scale(scale, scale);
  const dot = (x, y, r) => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
  };
  function marker(u) {
    const { kind: k } = u;
    const x = px(u.x),
      y = px(u.y);
    c.save();
    c.translate(x, y);
    c.fillStyle = ['#d69b77', '#82b9cd', '#bca3d2'][u.team];
    c.strokeStyle = '#070e16';
    c.lineWidth = 0.85;
    if (u.vacant || u.down) c.globalAlpha = 0.58;
    if (k === 'hq' || flying(k) || k === 'pilot') c.rotate(Math.PI / 4);
    const r = k === 'hq' ? 5.35 : k === 'factory' ? 4.1 : k === 'truck' ? 2.1 : 3;
    c.beginPath();
    if (fighter(k)) dot(0, 0, k === 'tank' || k === 'bulwark' ? 3.4 : 2.8);
    else if (k === 'truck') dot(0, 0, 2.35);
    else if (mobile(k) && !flying(k) && k !== 'pilot') {
      c.moveTo(0, -3.7);
      c.lineTo(3.3, 2.2);
      c.lineTo(-3.3, 2.2);
      c.closePath();
    } else c.rect(-r, -r, 2 * r, 2 * r);
    c.fill();
    c.stroke();
    if (k === 'hq' || k === 'factory' || k === 'truck') {
      c.fillStyle = '#131925';
      if (k === 'truck') {
        dot(0, 0, 1.18);
        c.fill();
      } else c.fillRect(-r * 0.52, -r * 0.52, r * 1.04, r * 1.04);
    }
    c.restore();
  }
  const echoes = new Map();
  let last = -1;
  return (frame, intel, id, acc) => {
    if (intel || frame.tick < last || frame.tick - last > 20) echoes.clear();
    last = frame.tick;
    c.drawImage(base, 0, 0, W * step, H * step);
    for (const p of frame.deposits) {
      if (p.remaining === 0) continue;
      const rich = p.capacity > 240;
      c.fillStyle = rich ? '#cab27b' : '#92b5a5';
      c.save();
      c.translate(px(p.x), px(p.y));
      c.rotate(Math.PI / 4);
      const r = rich ? 3.35 : 2.4;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.restore();
    }
    mapIntel(c, intel);
    const corners = scene.footprint();
    c.beginPath();
    for (const [x, y] of corners) c.lineTo(px(x), px(y));
    c.closePath();
    c.fillStyle = '#c8cec70b';
    c.fill();
    c.strokeStyle = '#cfdbd3ab';
    c.lineWidth = 1.35;
    c.stroke();
    // The wedge is the upper edge of the viewport even when orbiting.
    const [[x0, y0], [x1, y1]] = corners;
    const x = px((x0 + x1) * 0.5),
      y = px((y0 + y1) * 0.5);
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(y1 - y0, x1 - x0));
    c.beginPath();
    c.moveTo(-4, 0);
    c.lineTo(0, -4);
    c.lineTo(4, 0);
    c.fillStyle = '#fff3cc';
    c.fill();
    c.restore();
    for (const u of frame.units) marker(u);
    const target = frame.units.find((u) => u.id === id);
    if (target) {
      c.strokeStyle = '#ffeabd';
      c.lineWidth = 1.45;
      dot(px(target.x), px(target.y), target.kind === 'hq' ? 10 : 6);
      c.stroke();
    }
    // Shot coordinates are absent in a team perspective. Never flash a
    // distant engagement based on the unfiltered replay.
    if (!intel) {
      for (const shot of frame.shots) {
        const key = Math.floor(shot.bx / 4) + ':' + Math.floor(shot.by / 4);
        if (!echoes.has(key) || frame.tick - echoes.get(key).at >= 10)
          echoes.set(key, { x: shot.bx, y: shot.by, at: frame.tick });
      }
      c.save();
      c.lineWidth = 1.5;
      c.strokeStyle = '#c09e73';
      for (const [key, s] of echoes) {
        const age = (frame.tick - s.at + acc) / 18;
        if (age > 1) {
          echoes.delete(key);
          continue;
        }
        c.globalAlpha = 0.88 * (1 - age);
        dot(px(s.x), px(s.y), 5 + age * 13);
        c.stroke();
      }
      c.restore();
    }
  };
}
