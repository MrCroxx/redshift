// The observer sees accepted destinations for a brief slow-motion review.
// A dashed vector is an order, not a prediction of the pathfinder's route.
export function orderOverlay(canvas, scene) {
  const g = canvas.getContext('2d');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function arrow(p, color, age) {
    const [x, y] = scene.groundPoint(p.x, p.y);
    const [ex, ey] = scene.groundPoint(p.gx, p.gy);
    const length = Math.hypot(ex - x, ey - y);
    g.save();
    g.globalAlpha = clamp((20 - age) / 6, 0, 0.9);
    g.translate(x, y);
    g.rotate(Math.atan2(ey - y, ex - x));
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 2;
    g.shadowColor = '#09151b';
    g.shadowBlur = 4;
    g.beginPath();
    g.setLineDash([7, 6]);
    g.lineDashOffset = -age * 2;
    g.moveTo(0, 0);
    g.lineTo(length - 7, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(length, 0);
    g.lineTo(length - 13, -6);
    g.lineTo(length - 10, 0);
    g.lineTo(length - 13, 6);
    g.fill();
    g.restore();
  }
  return (cue, frame, ratio, width) => {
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
    const age = frame.tick + ratio - cue.tick;
    const amber = '#ffbe77',
      mint = '#93efdf';
    const scale = clamp(w / 1180, 0.8, 1.15);
    function marker(p, color, side, label) {
      const u = frame.units.find((v) => v.id === p.id);
      const point = scene.actorPoint(p.id);
      if (!point || !u) return;
      const [x, y] = point;
      const r = ((u.kind === 'tank' ? 0.94 : 0.49) * w) / width;
      const text = u.id + '  ' + label;
      const font = 13 * scale;
      g.font = '600 ' + font + 'px system-ui';
      const bw = g.measureText(text).width + 51 * scale,
        bh = 27 * scale;
      const left = clamp(x + side * (r + 33 * scale) - (side < 0 ? bw : 0), 8, w - bw - 8);
      const top = clamp(y - side * (r * 0.67 + 18 * scale) - bh / 2, 110, h - bh - 99);
      g.save();
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.shadowColor = '#09151b';
      g.shadowBlur = 4;
      g.globalAlpha = 0.84;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        const a = (i * Math.PI) / 2;
        g.ellipse(x, y, r, r * 0.72, 0, a + 0.19, a + 1.38);
        g.stroke();
      }
      g.beginPath();
      const yy = top + bh / 2;
      g.moveTo(x + 0.74 * side * r, y - side * 0.51 * r);
      g.lineTo(x + side * (r + 16 * scale), yy);
      g.lineTo(side > 0 ? left : left + bw, yy);
      g.stroke();
      g.globalAlpha = 1;
      g.beginPath();
      g.roundRect(left, top, bw, bh, 3);
      g.fillStyle = '#071016ed';
      g.fill();
      g.shadowBlur = 0;
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(text, left + 9 * scale, yy);
      g.font = '600 ' + font + 'px monospace';
      g.textAlign = 'right';
      g.fillStyle = '#f6f9f9';
      g.fillText(u.hp, left + bw - 9 * scale, yy);
      g.fillStyle = '#465159';
      g.fillRect(left + 1, top + bh - 2, bw - 2, 2);
      g.fillStyle = color;
      g.fillRect(left + 1, top + bh - 2, ((bw - 2) * u.hp) / u.max, 2);
      g.restore();
    }
    const firstMove = cue.first && frame.tick >= cue.first.tick;
    if (age >= 0) {
      arrow(cue.helper, mint, age);
      arrow(cue.retreat, amber, age);
      marker(cue.helper, mint, -1, '让位');
    } else if (firstMove) arrow(cue.first, amber, frame.tick + ratio - cue.first.tick);
    marker(cue.retreat, amber, 1, age >= 0 || firstMove ? '后撤' : '耐久');
  };
}
