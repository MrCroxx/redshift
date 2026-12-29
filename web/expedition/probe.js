// This is a hypothetical tile chosen by the spectator. Never snap the pin
// to an unseen actor. For a side view only that team's observation is used.
import { W, tileSight } from '../../engine.js';
import { unitName } from '../../lexicon.js';
import { channel, reception, signature, acoustics } from '../../acoustics.js';
import { radarRadius, scanRadius, baseline } from '../../sensors.js';

const index = (p) => Math.round(p.x) + W * Math.round(p.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const name = (p) => unitName(p) + ' #' + p.id;
export const sampleNames = {
  heavy: '重车移动',
  quiet: '重车静默',
  foot: '轻步行军',
  cutting: '驻停切矿',
  siege: '架设炮击',
  mimic: '空中诱饵',
};

// The tactical map shows dedicated receivers, plus drones during a pulse.
// Unit-local ground returns still appear in the reports and the mini-map.
export function instrument(u, sample) {
  if (u.build || u.down || u.refit || u.vacant) return null;
  const mode = channel(u.kind);
  if (mode) {
    if (!reception(u)) return null;
    const budget = reception(u) * signature[sample][mode];
    return { mode, budget, sound: true };
  }
  if (u.kind === 'jammer') return { mode: 'noise', budget: acoustics.jamming };
  if (u.pulse) return { mode: 'radar', budget: scanRadius(u), pulse: true };
  if (
    !u.silent &&
    (u.station || ['fan', 'beacon', 'prism', 'needle', 'lens', 'outrider'].includes(u.kind))
  )
    return { mode: 'radar', budget: radarRadius(u) * signature[sample].ground };
  return null;
}
export function inspectTile(game, units, p, optical = false, sample = 'heavy') {
  const ground = game.land[index(p)];
  const title = ['平地', '岩壁', '高地', '矿脉'][ground] + '　' + p.x + ' , ' + p.y;
  const rays = [],
    labels = [];
  for (const side of game.teams ?? [0, 1]) {
    const own = units.filter((u) => u.team === side && !u.down && !u.vacant);
    if (!own.length) continue;
    const colour = ['#ff996b', '#70d1ff', '#d59fff'][side];
    if (optical) {
      let best;
      for (const u of own) {
        const check = tileSight(game, u, p);
        const rank = (check.seen ? 100 : 0) - check.d;
        if (!best || rank > best.rank) best = { rank, u, ...check };
      }
      const { u, reach, d, seen, clear, bonus } = best;
      let note = seen ? '可见' : clear ? '超出视野' : '岩壁遮挡';
      if (bonus) note += ' · ' + (bonus > 0 ? '+' : '') + bonus + ' 格';
      labels.push(name(u) + '　' + note + '　' + d.toFixed(1) + ' / ' + reach);
      rays.push({ colour, valid: seen, points: [p, u] });
      continue;
    }
    const detectors = own
      .map((u) => ({ u, spec: instrument(u, sample) }))
      .filter(({ spec }) => spec && spec.mode !== 'noise');
    for (const mode of ['air', 'seismic', 'radar']) {
      const receivers = detectors.filter((v) => v.spec.mode === mode);
      if (!receivers.length) continue;
      const colour = mode === 'air' ? '#76f4dc' : mode === 'seismic' ? '#ffbd79' : '#85bdff';
      const eligible = receivers.filter((v) => v.spec.budget > 0);
      if (!eligible.length) {
        labels.push(mode === 'air' ? '没有可听声' : mode === 'seismic' ? '没有地面振动' : '没有移动回波');
        rays.push({ valid: false, colour, points: [] });
        continue;
      }
      const paths = eligible
        .map(({ u, spec }) => {
          const loss = spec.sound ? game.terrain.loss(mode, u, p) : distance(u, p);
          const clear = spec.sound || spec.pulse || game.terrain.clear(u, p);
          const valid = clear && loss <= spec.budget;
          const margin = spec.budget - loss;
          return {
            u,
            loss,
            clear,
            valid,
            spec,
            rank: (valid ? 100000 : 0) + (spec.pulse ? 1000 : 0) + margin,
          };
        })
        .sort((a, b) => b.rank - a.rank);
      const pair = !paths[0].spec.pulse && baseline(paths.filter((v) => v.valid).map((v) => v.u));
      const { u, loss, clear, valid, spec } = pair ? paths.find((path) => path.u === pair[0]) : paths[0];
      const text = !clear
        ? '岩壁阻隔'
        : !valid
          ? spec.sound
            ? '过弱'
            : '超出范围'
          : spec.pulse
            ? '扫描可达'
            : pair
              ? '双站可辨轻重'
              : '单站有动静';
      const div = spec.sound ? 100 : 1;
      const cost =
        loss === 65535
          ? '超出传播范围'
          : text + '　' + (loss / div).toFixed(1) + ' / ' + (spec.budget / div).toFixed(1);
      const stations = pair || [u];
      labels.push((pair ? stations.map((v) => '#' + v.id).join(' + ') : name(u)) + '　' + cost);
      const trace = (v) => (spec.sound ? game.terrain.trace(mode, v, p) : [p, v]);
      rays.push({ valid, colour, points: trace(stations[0]), second: pair && trace(stations[1]) });
    }
  }
  return { title, labels, rays };
}
