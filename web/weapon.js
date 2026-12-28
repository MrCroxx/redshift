// Visual residue only. Hits, loss and debuffs are already resolved in the
// source tick. None of these short-lived meshes can acquire or hit a target.
export function munition(shot) {
  if (shot.faction === 'array') return 'pulse';
  if (shot.k === 25) return 'shear';
  if (shot.faction === 'shell')
    return shot.k === 11 ? 'snap' : shot.k === 5 || shot.k === 14 ? 'spine' : 'resin';
  return shot.k === 9 ? 'flak' : [6, 8, 24, 29].includes(shot.k) ? 'sabot' : 'tracer';
}

// The simulator resolves a guaranteed hit. During omniscient playback only,
// put the round in the air before that tick so shell, impact, damage and
// destruction agree, even on a moving target. Light beams and shell strikes are instant.
export const heavyShot = (k) => [6, 8, 13, 24, 26, 28, 29].includes(k);
export const longestFlight = 4;
export function flightTicks(shot) {
  const type = munition(shot);
  if (type === 'snap' || type === 'shear' || type === 'pulse') return 0;
  if (shot.k === 8) return longestFlight;
  if (type === 'resin') return 3;
  if (type === 'spine' || type === 'sabot') return 2;
  return 1;
}
