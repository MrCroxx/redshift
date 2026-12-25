import { catalogText } from '../expedition/lexicon.js';

// Kept in field guide order. All three colourways are baked from match geometry.
export const portraits = [0, 1, 2].flatMap((team) =>
  Object.entries(catalogText).flatMap(([faction, units]) =>
    Object.keys(units).map((kind) => ({ team, faction, kind })),
  ),
);
export const cols = 10,
  rows = Math.ceil(portraits.length / cols);
const positions = new Map(
  portraits.map(({ team, faction, kind }, i) => [
    team + faction + kind,
    ((i % cols) / (cols - 1)) * 100 + '% ' + (Math.floor(i / cols) / (rows - 1)) * 100 + '%',
  ]),
);
export function portrait(u, kind = u.kind) {
  const position = positions.get(u.team + (u.faction || 'human') + kind);
  return (
    '<i class="portrait" aria-hidden="true" style="background-size:' +
    cols +
    '00% ' +
    rows +
    '00%;background-position:' +
    position +
    '"></i>'
  );
}
