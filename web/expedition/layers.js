import { inspectTile, instrument } from './probe.js';
import { unitName } from '../../lexicon.js';
import { W, H } from '../../engine.js';
import { flying, names } from '../../roster.js';

const air = '#6eead4',
  rock = '#efb77b',
  radio = '#85bdff',
  terrain = '#efd69e',
  red = '#ff9885';
const channels = { air, seismic: rock, radar: radio, noise: red };
const idx = (p) => Math.round(p.x) + W * Math.round(p.y);

// Receiver contours are potentials for a reference source, computed from
// public terrain and the selected side only. They never use hidden emitters.
export function coverage(game, units, sample = 'heavy') {
  const layers = new Map();
  if (!game.terrain) return layers;
  for (const u of units) {
    const spec = instrument(u, sample);
    if (!spec?.budget) continue;
    const { mode, sound, budget } = spec;
    const loss = sound ? game.terrain.field(mode, u) : null;
    let entry = layers.get(mode);
    if (!entry) {
      entry = { colour: channels[mode], field: new Float32Array(W * H), receivers: [] };
      layers.set(mode, entry);
    }
    entry.receivers.push(u);
    for (let i = 0; i < W * H; i++) {
      const x = i % W,
        y = Math.floor(i / W);
      const dist = loss ? loss[i] : Math.hypot(x - u.x, y - u.y);
      if (dist > budget || (mode === 'radar' && !spec.pulse && !game.terrain.clear(u, { x, y })))
        continue;
      entry.field[i] = Math.max(entry.field[i], 0.2 + 0.8 * (1 - dist / budget));
    }
  }
  return layers;
}

// Marching squares through cell centres. Avoid bridges at diagonal rock
// contacts. Tracing once per decision keeps the graphics independent of FPS.
function contour(field, threshold) {
  const segments = [];
  const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? field[x + y * W] : 0);
  for (let y = -1; y < H; y++)
    for (let x = -1; x < W; x++) {
      const points = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ];
      const values = points.map((p) => get(...p));
      if (Math.max(...values) < threshold || Math.min(...values) >= threshold) continue;
      const cuts = [];
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4,
          a = values[j],
          b = values[k];
        if (a < threshold === b < threshold) continue;
        const f = Math.min(0.8, Math.max(0.2, (threshold - a) / (b - a)));
        cuts.push([
          points[j][0] + f * (points[k][0] - points[j][0]),
          points[j][1] + f * (points[k][1] - points[j][1]),
        ]);
      }
      if (cuts.length === 4 && values[0] >= threshold) cuts.unshift(cuts.pop());
      segments.push(...cuts);
    }
  return segments;
}

export function tacticalLayers(canvas, game, scene) {
  const g = canvas.getContext('2d');
  let previous, cache, active, sample;
  const mask = document.createElement('canvas');
  mask.width = W;
  mask.height = H;
  const m = mask.getContext('2d');
  const at = (p, h = 0.1) => scene.project(p.x, p.y, (game.land[idx(p)] === 2 ? 0.58 : 0) + h);
  const dot = (v, color, r = 3) => {
    g.beginPath();
    g.arc(...v, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = '#091523';
    g.lineWidth = 1;
    g.stroke();
  };
  const line = (x, y, color, alpha, dash = []) => {
    g.save();
    g.strokeStyle = color;
    g.lineWidth = 1.35;
    g.setLineDash(dash);
    g.globalAlpha = alpha;
    g.beginPath();
    g.moveTo(...x);
    g.lineTo(...y);
    g.stroke();
    g.restore();
  };
  function rebuild(key, units) {
    const list =
      key === 'relief'
        ? [
            { field: Float32Array.from(game.land, (x) => +(x === 2)), colour: terrain, receivers: [] },
            { field: Float32Array.from(game.land, (x) => +(x === 1)), colour: '#afb8cf', receivers: [] },
          ]
        : [...coverage(game, units, sample).values()];
    m.clearRect(0, 0, W, H);
    for (const layer of list) {
      const { field, colour } = layer;
      layer.border = contour(field, key === 'relief' ? 0.5 : 0.149);
      layer.inner = key === 'relief' ? [] : contour(field, 0.54);
      m.fillStyle = colour;
      for (let i = 0; i < W * H; i++) {
        if (field[i] <= 0) continue;
        m.globalAlpha =
          key === 'relief' ? (colour === terrain ? 0.268 : 0.112) : 0.047 + field[i] * 0.146;
        m.fillRect(i % W, Math.floor(i / W), 1, 1);
      }
    }
    return list;
  }
  function terrainLayer(key, units, stamp) {
    if (!cache || key !== active || previous !== stamp) {
      cache = rebuild(key, units);
      active = key;
      previous = stamp;
    }
    g.save();
    const [x, y] = scene.project(0, 0),
      [u, v] = scene.project(1, 0),
      [a, b] = scene.project(0, 1);
    g.transform(u - x, v - y, a - x, b - y, x, y);
    g.drawImage(mask, -0.5, -0.5);
    g.restore();
    for (const { colour, border, inner, receivers } of cache) {
      g.strokeStyle = colour;
      for (const part of [border, inner]) {
        if (!part.length) continue;
        g.globalAlpha = part === inner ? 0.51 : 0.88;
        g.lineWidth = part === inner ? 0.91 : 1.26;
        g.setLineDash(part === inner ? [4, 7] : []);
        g.beginPath();
        for (let i = 0; i < part.length; i++) {
          const v = scene.groundPoint(...part[i]);
          if (i % 2 === 0) g.moveTo(...v);
          else g.lineTo(...v);
        }
        g.stroke();
      }
      g.setLineDash([]);
      g.globalAlpha = 1;
      for (const u of receivers) {
        const pin = scene.actorPoint(u.id) ?? at(u);
        dot(pin, colour, 4);
        g.beginPath();
        g.arc(...pin, 7, 0, Math.PI * 2);
        g.strokeStyle = colour;
        g.stroke();
      }
    }
  }

  function pin(point, colour, name) {
    const [x, y] = point;
    dot(point, colour, 4);
    g.save();
    g.font = '600 11px system-ui';
    const w = g.measureText(name).width + 14;
    g.fillStyle = '#071321dc';
    g.fillRect(x - w / 2, y - 29, w, 18);
    g.textAlign = 'center';
    g.fillStyle = colour;
    g.fillText(name, x, y - 16);
    g.restore();
  }
  function ridge(mark) {
    const path = mark.indirect && scene.trajectory(mark.id, mark.shot);
    const shooter = path ? path[0] : at(mark, 0.56);
    const target = path ? path[2] : at({ x: mark.bx, y: mark.by }, 0.32);
    const tile = scene.groundPoint(Math.round(mark.bx), Math.round(mark.by));
    if (mark.blocked) line(shooter, target, red, 0.92, [4, 5]);
    if (path) {
      g.save();
      g.strokeStyle = rock;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(...shooter);
      g.quadraticCurveTo(...path[1], ...target);
      g.stroke();
      g.restore();
    } else if (!mark.indirect) line(shooter, target, rock, 0.96);
    for (const eye of mark.observers) {
      const v = at(eye, flying(eye.kind) ? 1.71 : 0.36);
      line(v, tile, air, 0.92, [5, 3]);
      pin(v, air, unitName(eye) + '　' + eye.d.toFixed(1) + ' / ' + eye.reach + ' 格');
    }
    dot(tile, air, 3);
    dot(target, rock, 4);
    pin(shooter, rock, mark.id + ' 号' + unitName(mark));
  }
  function connections(units, mark, tick) {
    const lookup = new Map(units.map((u) => [u.id, u]));
    const inMemory = mark && tick >= mark.shot && tick <= mark.end + 19;
    const path = (a, b, via) => {
      if (via) {
        line(a, via, radio, 0.89, [4, 4]);
        dot(via, radio, 4);
      }
      line(via ?? a, b, radio, 0.89, [4, 4]);
    };
    if (inMemory && mark.observers) {
      const shooter = at(mark, 0.59),
        target = at({ x: mark.bx, y: mark.by }, 0.34);
      for (const [i, eye] of mark.observers.entries()) {
        const v = at(eye, 0.39);
        const relay = eye.relay && at(eye.relay, 1.71);
        path(shooter, v, relay);
        line(v, target, air, 0.81);
        pin(v, air, '观测 ' + (i ? 'B' : 'A'));
        if (relay) pin(relay, radio, '中继');
      }
      line(shooter, target, rock, 0.95, [3, 3]);
      pin(shooter, rock, unitName(mark));
      dot(target, rock, 4);
    }
    for (const u of units) {
      if (u.vacant || u.order === 'leave' || u.order === 'board') {
        const p = scene.actorPoint(u.id);
        if (p) {
          if (u.order === 'board') {
            const q = lookup.has(u.boarding) && scene.actorPoint(u.boarding);
            if (q) line(p, q, air, 0.84, [3, 3]);
            pin(p, air, '接管 ' + Math.floor(u.work / 10) + ' / 5 s');
          } else pin(p, rock, u.vacant ? '空壳' : '离壳 ' + Math.floor(u.work / 10) + ' / 3 s');
        }
      }
      if (!u.sources?.[0] || (inMemory && u.id === mark.id)) continue;
      const a = scene.actorPoint(u.id);
      if (!a) continue;
      for (const [i, id] of u.sources.entries()) {
        const v = lookup.get(id);
        if (!v) continue;
        const b = scene.actorPoint(v.id);
        if (!b) continue;
        const colour = u.kind === 'reef' ? rock : u.kind === 'truck' ? air : radio;
        const via = u.relays?.[i];
        if (via) {
          const relay = lookup.has(via) && scene.actorPoint(via);
          if (!relay) continue;
          path(a, b, relay);
        } else line(a, b, colour, 0.87, [5, 4]);
        dot(b, colour);
      }
      dot(a, radio);
    }
  }
  function probe(key, units, p) {
    const { title, labels, rays } = inspectTile(game, units, p, key === 'relief', sample);
    for (const ray of rays)
      for (const path of [ray.points, ray.second]) {
        if (!path) continue;
        const coords = path.map((pt) => scene.groundPoint(pt.x, pt.y));
        if (!coords.length) continue;
        g.save();
        g.globalAlpha = ray.valid ? 0.96 : 0.59;
        g.lineWidth = 2;
        if (!ray.valid) g.setLineDash([3, 6]);
        g.strokeStyle = ray.colour;
        g.beginPath();
        for (const point of coords) g.lineTo(...point);
        g.stroke();
        g.restore();
        dot(coords.at(-1), ray.colour, 4);
      }
    const pin = scene.groundPoint(p.x, p.y);
    dot(pin, '#fff3ca', 5);
    const text = [title, ...labels];
    if (!labels.length) text.push('未部署对应的接收器');
    g.font = '500 12px system-ui';
    const w = Math.max(...text.map((t) => g.measureText(t).width)) + 23,
      h = text.length * 20 + 13;
    const x = Math.max(6, Math.min(canvas.clientWidth - w - 6, pin[0] - w / 2));
    const y = pin[1] > h + 110 ? pin[1] - h - 12 : pin[1] + 12;
    g.fillStyle = '#080e18eb';
    g.fillRect(x, y, w, h);
    for (const [i, t] of text.entries()) {
      g.fillStyle = i === 0 ? '#fff2cf' : (rays[i - 1]?.colour ?? '#a9b5c4');
      g.fillText(t, x + 11, y + 20 * i + 20);
    }
  }
  return (key, frame, view, mark, tile, signal = 'heavy') => {
    if (sample !== signal) {
      sample = signal;
      cache = null;
    }
    canvas.hidden = key === 'plain';
    if (canvas.hidden) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      s = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(w * s) || canvas.height !== Math.round(h * s)) {
      canvas.width = Math.round(w * s);
      canvas.height = Math.round(h * s);
    }
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, w, h);
    // Use the latest decision for team-specific overlays. No future pose,
    // enemy orders, wiring or extra hardware can enter a restricted view.
    const units = view ? view.own : frame.units;
    if (key === 'links') connections(units, view ? null : mark, frame.tick);
    else {
      terrainLayer(key, units, key === 'relief' ? 1 : (view ?? frame.tick));
      if (!view && key === 'relief' && mark && frame.tick >= mark.shot && !tile) ridge(mark);
      if (tile) probe(key, units, tile);
    }
  };
}
export function legend(key, faction, insight, mark) {
  if (key === 'relief' && insight === 'ridge') {
    const light = mark.high ? '去掉高地加成，己方将失去该格视野。' : '射手无法目视，友军看到了目标格。';
    return [
      '地形助攻 · 开火瞬间',
      light +
        '青线标出观测距离与视野上限。金线为开火示意。' +
        (mark.blocked ? '红虚线为被岩壁挡住的直射路线。' : ''),
    ];
  }
  if (key === 'links' && insight === 'transfer')
    return [
      '寄居种 · 离壳接管',
      '离壳需要 3 秒，接管需要 5 秒。金线显示实际修补，再生礁每秒可为一副空壳恢复 12 点耐久。',
    ];
  if (key === 'plain') return null;
  if (key === 'relief')
    return ['高地 · 琥珀色', '地面目视 +2.5 格。低处上望缩短 1.75 格。岩壁挡直射，飞行单位可越过。'];
  if (key === 'links')
    return insight === 'cross'
      ? [
          '交叉观测 · 开火瞬间',
          '蓝线是通信，青线是两处目视，金线是直射。画面短暂保留本次开火的几何关系。',
        ]
      : ['协作连线', '蓝色为交叉观测，青色为接入装配厂，金色为补壳。没有有效协作时不连线。'];
  if (!faction)
    return ['专用探测覆盖', '青色为空气声，琥珀色为地振，蓝色为测向或主动扫描，红色为电磁干扰。'];
  return [
    names[faction] + ' · 专用探测覆盖',
    faction === 'shell'
      ? '地振沿基岩传播，在松土里衰减。飞行器不产生地振。'
      : faction === 'human'
        ? '青色声场绕开岩壁，监听设备移动时范围收缩。红色为干扰区。'
        : '蓝色为测向设备和展开的采集机的移动回波。主动扫描能跨越岩壁。',
  ];
}
