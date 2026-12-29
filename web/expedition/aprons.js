// Wear is part of the terrain atlas, so dust, blast marks and shadows can
// cross the paving without depth fighting. The perimeter stays traversable.
import { rng, TAU } from '../geometry.js';
export function apron(g, faction, span) {
  const shell = faction === 'shell',
    r = span * 0.655;
  const random = rng(shell ? 104 : 2142);
  const at = (a, len) => [Math.cos(a) * len, Math.sin(a) * len];
  const count = shell ? 13 : 12,
    n = shell ? 234 : 12;
  const boundary = (a, d) =>
    at(
      a,
      r *
        d *
        (shell ? 1 + 0.043 * Math.sin(a * count) + 0.03 * Math.cos(6 * a) + 0.015 * Math.sin(a * 26) : 1),
    );
  function outline(radius) {
    const path = new Path2D();
    for (let i = 0; i <= n; i++) path.lineTo(...boundary((i * TAU) / n, radius));
    path.closePath();
    return path;
  }
  const shape = outline(1);
  g.lineWidth = 0.129;
  g.strokeStyle = '#211c23a3';
  g.stroke(shape);
  g.fillStyle = shell ? '#796457ba' : '#252832bd';
  g.fill(shape);
  g.clip(shape);
  if (shell) {
    for (let i = 0; i < 26; i++) {
      const d = 1 - i / 33;
      const p = outline(d);
      g.lineWidth = i % 3 ? 0.043 : 0.017;
      g.strokeStyle = i % 3 ? '#2c19165c' : '#dfc394a1';
      g.stroke(p);
      g.fillStyle = i % 3 ? '#69575118' : '#b5a18331';
      g.fill(p);
    }
    for (let i = 0; i < count; i++) {
      g.rotate(TAU / count);
      const blade = new Path2D();
      blade.moveTo(r * 0.047, 0.092 * r);
      blade.bezierCurveTo(0.501 * r, 0.04 * r, 0.73 * r, 0.38 * r, 1.062 * r, 0.047 * r);
      blade.quadraticCurveTo(0.863 * r, 0.373 * r, 0.043 * r, 0.145 * r);
      g.lineWidth = 0.059;
      g.strokeStyle = '#2f1e1aac';
      g.stroke(blade);
      g.fillStyle = '#b19e7d9e';
      g.fill(blade);
      g.lineWidth = 0.018;
      g.strokeStyle = '#f2dcb0bb';
      g.stroke(blade);
      for (let j = 0; j < 4; j++) {
        const d = 0.691 + j * 0.066;
        g.fillStyle = j === 2 ? '#dda351b5' : '#3c2117d9';
        g.fillRect(d * r, r * 0.18, 0.029, r * 0.03);
      }
    }
  } else {
    for (const d of [0.983, 0.917, 0.765, 0.712, 0.593, 0.44]) {
      g.strokeStyle = d === 0.917 ? '#b19078bb' : '#abaab285';
      g.lineWidth = 0.029;
      g.stroke(outline(d));
    }
    for (let i = 0; i < count; i++) {
      g.rotate(TAU / count);
      const a = i % 3 === 0;
      g.fillStyle = a ? '#221e22db' : '#373744b2';
      g.fillRect(r * 0.316, -0.072, r * 0.67, 0.144);
      g.fillStyle = '#a1a6abbb';
      g.fillRect(r * 0.373, -0.017, r * 0.585, 0.034);
      for (let j = -4; j <= 4; j++) {
        g.save();
        g.rotate(0.032 * j);
        g.fillStyle = j === 0 ? '#f4614bc9' : '#a2a9b57c';
        g.fillRect(r * (a ? 0.78 : 0.846), -0.018, r * (a ? 0.09 : 0.037), 0.033);
        g.restore();
      }
      if (a) {
        g.fillStyle = '#170c15bb';
        g.fillRect(0.75 * r, -0.085, 0.18 * r, 0.17);
        g.fillStyle = '#ff4a368e';
        g.fillRect(0.78 * r, -0.027, 0.119 * r, 0.054);
      }
    }
  }
  for (let j = 0; j < 4000; j++) {
    const a = random() * TAU;
    const [x, y] = at(a, r * Math.sqrt(random()));
    g.fillStyle = j % 4 ? '#19121a36' : '#eadbc027';
    g.fillRect(x, y, 0.016 + 0.124 * random(), 0.017 + 0.056 * random());
  }
}
