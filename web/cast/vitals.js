import { large, radius } from '../../roster.js';
import { clamp, ease, mix } from '../kinematics.js';

// Screen-space cap heights at the two model detail levels. The camera
// projects the actual interpolated centre, including terrain elevation.
const height = {
  human: {
    hq: 2.11,
    factory: 1.65,
    guard: 0.47,
    truck: 0.48,
    tank: 0.37,
    turret: 0.82,
    drone: 0.25,
    mortar: 0.66,
    gunship: 0.31,
    armory: 1.09,
    flak: 0.68,
    outrider: 0.48,
    breaker: 0.57,
    bastion: 0.86,
    listener: 0.54,
    jammer: 1.45,
    microphone: 1.11,
  },
  shell: {
    hq: 1.37,
    factory: 1.28,
    guard: 0.68,
    truck: 0.47,
    warden: 0.58,
    tank: 0.91,
    bulwark: 0.69,
    drone: 0.27,
    urchin: 0.56,
    borer: 0.58,
    spire: 1.01,
    reef: 0.77,
    well: 0.74,
    pilot: 0.24,
    augur: 0.46,
    skitter: 0.32,
    spitter: 0.89,
    snare: 0.76,
    turret: 0.9,
  },
  array: {
    hq: 2.37,
    factory: 1.62,
    guard: 0.58,
    truck: 0.59,
    tank: 0.59,
    turret: 0.77,
    drone: 0.31,
    kite: 0.26,
    driver: 0.743,
    ring: 1.19,
    fan: 1.01,
    lance: 0.54,
    needle: 0.76,
    arc: 0.61,
    lens: 1.39,
    beacon: 1.34,
    prism: 1.17,
  },
};
const colors = [
  ['#cc8966', '#dcb397'],
  ['#78adc1', '#acc5cc'],
  ['#a78cb9', '#c9bcd2'],
];

// The recent-loss segment follows simulation time. An id from another
// perspective, or the other side of a seek, must never leave a ghost.
export function trails() {
  const life = new Map();
  let at = -1,
    side;
  return (units, time, pov) => {
    if (pov !== side || time < at || time - at > 1.99) life.clear();
    side = pov;
    at = time;
    const seen = new Set();
    for (const u of units) {
      seen.add(u.id);
      const hp = clamp(u.hp / u.max);
      let m = life.get(u.id);
      if (!m || m.kind !== u.kind || m.hp < hp) {
        m = { hp, from: hp, chip: hp, time, kind: u.kind };
        life.set(u.id, m);
      }
      if (m.hp > hp) {
        m.time = time;
        m.from = m.chip;
        m.hp = hp;
      }
      m.chip = mix(m.from, hp, ease((time - m.time - 1.1) / 3.25));
    }
    for (const id of life.keys()) if (!seen.has(id)) life.delete(id);
    return life;
  };
}
function bevel(g, x, y, w, h, c) {
  g.beginPath();
  g.moveTo(x + c, y);
  g.lineTo(x + w, y);
  g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h);
  g.lineTo(x, y + h);
  g.lineTo(x, y + c);
  g.closePath();
}
export function drawBars(canvas, scene, game) {
  const g = canvas.getContext('2d'),
    damage = trails();
  let rects = [];
  return (units, width, quiet, time, pov, mode, active, d) => {
    if (!canvas.clientWidth && !canvas.hidden && !canvas.clientHeight) return;
    const list =
      mode === 2
        ? []
        : units.filter(
            (u) =>
              u.id === active ||
              (!quiet && (mode === 1 || u.build || u.down || u.vacant || u.hp < u.max)),
          );
    // Remember full health even in automatic mode, so a first hit can
    // leave a trail on the exact frame that makes the bar visible.
    const health = damage(units, time, pov);
    canvas.hidden = !d && !list.length;
    if (canvas.hidden) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpi = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(w * dpi) || canvas.height !== Math.round(h * dpi)) {
      canvas.width = Math.round(w * dpi);
      canvas.height = Math.round(h * dpi);
      rects = [];
    }
    g.setTransform(dpi, 0, 0, dpi, 0, 0);
    // Most frames touch a handful of tiny regions. Clearing the whole
    // high-DPI canvas on every refresh makes the GPU upload it in full.
    for (const rect of rects) g.clearRect(...rect);
    rects = [];
    const { pitch } = scene.orientation(),
      tile = w / width,
      sin = Math.sin(pitch),
      cos = Math.cos(pitch);
    if (d) {
      const [x, y] = scene.groundPoint(d.x, d.y);
      const a = Math.max(11, tile * 0.86),
        b = Math.max(9, tile * 0.86 * sin);
      g.lineWidth = 1.8;
      g.strokeStyle = '#92efd4';
      g.beginPath();
      g.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
      g.stroke();
      rects.push([x - a - 3, y - b - 3, 2 * a + 6, 2 * b + 6]);
    }
    const occupied = [];
    list.sort(
      (a, b) =>
        Number(b.id === active) - Number(a.id === active) || a.hp / a.max - b.hp / b.max || a.id - b.id,
    );
    for (const u of list) {
      const picked = u.id === active;
      const pos = scene.actorPoint(u.id);
      if (!pos) continue;
      const [cx, cy] = pos,
        big = large(u);
      const r = tile * (big ? 1.44 : (radius[u.kind] ?? 0.52));
      if (cx < -r || cx > w + r || cy < -r || cy > h + 3 * r) continue;
      const cap = height[u.faction || 'human'][u.kind] ?? 0.75;
      const construction = u.build ? 1 - u.build / game.catalog[u.faction][u.kind].time : null;
      const rise = cap * tile * cos * (u.build ? 0.25 + 0.75 * construction : 1);
      const y0 = Math.round(cy - Math.max(10, r * 0.75 * sin + rise) - (picked ? 14 : 10));
      const len = Math.round(
        clamp(r * 1.47, big ? 39 : picked ? 36 : 20, big ? (picked ? 105 : 77) : picked ? 72 : 47),
      );
      const x = Math.round(cx - len / 2);
      const thickness = picked ? 5 : big || len > 33 ? 4 : 3;
      const barHeight = thickness + (construction != null ? 6 : 3) + (picked ? 5 : 0);
      let y = y0;
      // Promote the selected or most damaged hull, moving its neighbours
      // a single row if possible. Never draw a pile of overlapping bars.
      const free = (top) =>
        !occupied.some(
          (q) =>
            Math.abs(cx - q.x) < (len + q.w) * 0.5 + 5 &&
            top < q.y + q.h + 2 &&
            top + barHeight + 2 > q.y,
        );
      if (!free(y)) {
        y -= barHeight + 4;
        if (!free(y)) continue;
      }
      occupied.push({ x: cx, y, w: len, h: barHeight });
      rects.push([x - 10, y - 4, len + 20, barHeight + 9]);
      const { hp, chip } = health.get(u.id),
        [team, edge] = colors[u.team];
      const warning = !u.build && (u.down || hp <= 0.25);
      const tint = warning ? '#bd6754' : u.vacant ? '#aeafbb' : team;
      const shell = barHeight - (picked ? 5 : 0);
      bevel(g, x - 2, y - 1.5, len + 4, shell, 2);
      g.fillStyle = '#0a0d0ee0';
      g.fill();
      g.lineWidth = picked ? 1 : 0.65;
      g.strokeStyle = picked ? edge : '#a9b1b12e';
      g.stroke();
      g.fillStyle = '#22292b';
      g.fillRect(x, y, len, thickness);
      if (chip > hp) {
        g.fillStyle = '#d5c5aa';
        g.fillRect(x, y, chip * len, thickness);
      }
      const filled = Math.max(1, hp * len);
      g.fillStyle = tint;
      g.fillRect(x, y, filled, thickness);
      g.fillStyle = '#ffffff27';
      g.fillRect(x, y, filled, 0.75);
      if (len >= 27) {
        const steps = big ? Math.min(10, Math.floor(len / 8)) : len >= 39 ? 5 : 3;
        g.fillStyle = '#12171a88';
        for (let j = 1; j < steps; j++) g.fillRect(x + Math.round((len * j) / steps), y, 1, thickness);
      }
      if (construction != null) {
        g.fillStyle = '#4f422e';
        g.fillRect(x, y + thickness + 1, len, 2);
        g.fillStyle = '#c1a984';
        g.fillRect(x, y + thickness + 1, len * construction, 2);
      }
      if (picked) {
        g.fillStyle = edge;
        g.beginPath();
        g.moveTo(cx - 3, y + shell);
        g.lineTo(cx + 3, y + shell);
        g.lineTo(cx, y + shell + 3);
        g.fill();
      }
      if (u.down || u.vacant || warning) {
        g.fillStyle = u.vacant ? '#d1d7e2' : '#ffac8c';
        g.fillRect(x - 7, y - 1, 2, 3);
        g.fillRect(x - 7, y + 3, 2, 1.4);
      } else if (u.resin || u.coated) {
        g.fillStyle = '#aeba80';
        g.beginPath();
        g.arc(x - 6, y + 1, 2, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
}
