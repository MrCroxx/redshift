import { kinds } from '../roster.js';

export const barrage = (k) => k === 8 || ['mortar', 'howler', 'geyser'].includes(kinds[k]);
export const melee = (k) => k === 11 || k === 25 || ['borer', 'leech'].includes(kinds[k]);
// Visual residue only. Hits, loss and debuffs are already resolved in the
// source tick. None of these short-lived meshes can acquire or hit a target.
export function munition(shot) {
  if (shot.faction === 'array') return 'pulse';
  const k = kinds[shot.k];
  if (['wasp', 'slug', 'anemone'].includes(k)) return 'spine';
  if (['falcon', 'flakpost'].includes(k)) return 'flak';
  if (k === 'howler') return 'missile';
  if (k === 'condor') return 'bomb';
  if (k === 'ram') return 'canister';
  if (k === 'borer' || k === 'leech') return 'grind';
  if (kinds[shot.k] === 'urchin') return 'spine';
  if (shot.k === 25) return 'shear';
  if (shot.faction === 'shell')
    return shot.k === 11 ? 'snap' : shot.k === 5 || shot.k === 14 ? 'spine' : 'resin';
  if (kinds[shot.k] === 'gunship' || kinds[shot.k] === 'mortar') return 'sabot';
  return shot.k === 9 ? 'flak' : [6, 8, 24, 29].includes(shot.k) ? 'sabot' : 'tracer';
}

// The simulator resolves a guaranteed hit. During omniscient playback only,
// put the round in the air before that tick so shell, impact, damage and
// destruction agree, even on a moving target. Light beams and shell strikes are instant.
export const heavyShot = (k) =>
  [6, 8, 13, 24, 26, 28, 29].includes(k) ||
  [
    'borer',
    'mortar',
    'driver',
    'gunship',
    'condor',
    'medusa',
    'eclipse',
    'ram',
    'howler',
    'geyser',
    'obelisk',
  ].includes(kinds[k]);
export const longestFlight = 4;
export function flightTicks(shot) {
  const type = munition(shot);
  if (melee(shot.k) || type === 'pulse') return 0;
  if (barrage(shot.k)) return longestFlight;
  if (type === 'bomb') return longestFlight;
  if (type === 'resin') return 3;
  if (type === 'spine' || type === 'sabot') return 2;
  return 1;
}
