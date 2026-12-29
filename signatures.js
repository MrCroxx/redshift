import { airfield, flying, mobile } from './roster.js';
import { acoustics } from './acoustics.js';

// Strategic sensors have the same sampling clock and 4x4 uncertainty
// cells as coarse tactical contacts. The receiver gets no IDs or owner,
// even in a three-way match. A stronger classification is still not sight.
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const active = (u) => !u.silent && !u.deploy && !u.resin;
function observer(u, tracking) {
  if (!active(u)) return false;
  if (u.station || ['iris', 'tripod', 'needle', 'prism', 'beacon', 'lens'].includes(u.kind)) return true;
  return ['guard', 'weaver', 'kite'].includes(u.kind) && (tracking || u.still >= 10);
}
function silhouette(k) {
  if (airfield(k)) return 'flight';
  if (k === 'factory') return 'assembly';
  if (k === 'hq') return 'base';
  if (['lab', 'armory', 'spire', 'ring', 'matrix', 'works', 'vent'].includes(k)) return 'research';
  return 'structure';
}
export function receivers(own, tech, terrain, report) {
  const gain = tech.includes('survey') ? 3 : 0;
  const spectrum = own.filter((v) => !v.silent && acoustics.spectrum[v.kind]);
  const earth = own.filter((v) => !v.silent && acoustics.work[v.kind]);
  const wake = own.filter((v) => v.kind === 'manta');
  const transmit = own.filter((v) => v.pulse && active(v) && acoustics.cartography[v.kind]);
  const array = transmit.length ? own.filter((v) => observer(v, tech.includes('adaptation'))) : [];
  const clear = (v, p) => flying(v.kind) || terrain.clear(v, p);
  const span = (a, b, p) => {
    if (a.id === b.id || d(a, b) < 3 || d(b, p) > 17 + gain || !clear(b, p)) return false;
    // At least 18 degrees away from a collinear baseline. A second
    // receiver directly behind the first gives no useful parallax.
    const area = Math.abs((a.x - p.x) * (b.y - p.y) - (a.y - p.y) * (b.x - p.x));
    return area >= 0.31 * d(a, p) * d(b, p);
  };
  return function detect(u, before, masked, damped) {
    if (flying(u.kind)) {
      if (before && d(u, before) > 0.4 && wake.some((v) => d(v, u) <= acoustics.wake + gain))
        report(u, 'wake', 'signature', 'air');
      return;
    }
    // An idle roof emits nothing. Powered machinery is audible as a
    // band of operation. Its queue, payload, count and progress stay private.
    if (
      !u.build &&
      (u.kind === 'factory' || airfield(u.kind)) &&
      u.left > 0 &&
      !u.blocked &&
      spectrum.some((v) => d(v, u) <= acoustics.spectrum[v.kind] + gain && clear(v, u))
    ) {
      report(u, 'spectrum', masked ? 'presence' : 'signature', masked ? null : silhouette(u.kind));
    }
    if (earth.length) {
      const cut = u.kind === 'truck' && u.order === 'mine' && u.work > 0 && !u.cargo;
      const excavating = u.build > 0 && (!before || before.build > u.build);
      if (
        (cut || excavating) &&
        earth.some(
          (v) =>
            terrain.loss('seismic', v, u) <=
            100 * (acoustics.work[v.kind] + gain) * (damped ? 0.38 : 1) * (v.still < 10 ? 0.67 : 1),
        )
      ) {
        report(u, 'work', 'signature', cut ? 'mining' : 'foundation');
      }
    }
    if (
      !mobile(u.kind) &&
      transmit.some(
        (a) =>
          d(a, u) <= acoustics.cartography[a.kind] + gain &&
          clear(a, u) &&
          array.some((b) => span(a, b, u)),
      )
    ) {
      report(u, 'echo', masked ? 'presence' : 'signature', masked ? null : silhouette(u.kind));
    }
  };
}
