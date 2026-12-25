// Visual residue only. Hits, loss and debuffs are already resolved in the
// source tick. None of these short-lived meshes can acquire or hit a target.
export function munition(shot) {
  if (shot.faction === 'array') return 'pulse';
  if (shot.faction === 'shell')
    return shot.k === 11 ? 'snap' : shot.k === 5 || shot.k === 14 ? 'spine' : 'resin';
  return shot.k === 9 ? 'flak' : shot.k === 6 || shot.k === 8 ? 'sabot' : 'tracer';
}

// The simulator resolves a guaranteed hit. During omniscient playback only,
// put the round in the air before that tick so shell, impact, damage and
// destruction agree, even on a moving target. Light beams and shell strikes are instant.
export const longestFlight = 4;
export function flightTicks(shot) {
  const type = munition(shot);
  if (type === 'snap' || type === 'pulse') return 0;
  if (shot.k === 8) return longestFlight;
  if (type === 'resin') return 3;
  if (type === 'spine' || type === 'sabot') return 2;
  return 1;
}
