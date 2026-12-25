// Stable wire ids. 2 remains reserved for the retired mine.
export const kinds = [
  'hq',
  'factory',
  null,
  'turret',
  'truck',
  'guard',
  'tank',
  'drone',
  'listener',
  'flak',
  'augur',
  'bulwark',
  'fan',
  'lance',
  'warden',
  'microphone',
  'jammer',
  'well',
  'reef',
  'beacon',
  'prism',
  'pilot',
  'lab',
];
export const technology = ['weapons', 'armour', 'mobility', 'specialty'];
export const factions = ['human', 'shell', 'array'];
export const names = { human: '人类', shell: '寄居种', array: '阵列' };
export const landscapes = { basin: '玄武岩盆地', rift: '双脊裂谷' };
export const caldera = { factions: ['human', 'shell', 'array'], map: 'caldera' };
export const mapNames = { ...landscapes, caldera: '三峰环谷' };
export const controllers = ['foundry', 'vanguard', 'parallax'];
export const teamNames = ['Foundry', 'Vanguard', 'Parallax'];
export const specialty = {
  human: { observer: 'listener', fighter: 'flak', post: 'microphone', support: 'jammer' },
  shell: { observer: 'augur', fighter: 'bulwark', post: 'well', support: 'reef' },
  array: { observer: 'fan', fighter: 'lance', post: 'beacon', support: 'prism' },
};
export const radius = {
  truck: 0.51,
  guard: 0.33,
  tank: 0.55,
  drone: 0.55,
  listener: 0.38,
  flak: 0.505,
  augur: 0.38,
  bulwark: 0.6,
  fan: 0.505,
  lance: 0.505,
  warden: 0.51,
  pilot: 0.23,
};
export const mobile = (k) => Object.hasOwn(radius, k);
export const fighter = (k) => ['guard', 'tank', 'flak', 'bulwark', 'lance', 'warden'].includes(k);
export const observer = (k) => ['listener', 'augur', 'fan'].includes(k);
export const supportsAir = (k) => ['hq', 'turret', 'guard', 'flak'].includes(k);
export const large = (u) => u.kind === 'hq' || u.kind === 'factory';
// Distance to the nearest occupied tile centre, matching src/lib.rs::distance.
export function firingDistance(p, e) {
  const inset = large(e) ? 1 : 0;
  return Math.hypot(Math.max(0, Math.abs(p.x - e.x) - inset), Math.max(0, Math.abs(p.y - e.y) - inset));
}
const fixtures = [
  { factions: ['human', 'shell'], map: 'basin' },
  { factions: ['array', 'shell'], map: 'rift' },
  { factions: ['array', 'human'], map: 'basin' },
];
// Both controllers play both ends of every pairing on the same terrain.
export const formations = [
  ...fixtures,
  ...fixtures.map(({ factions: [a, b], map }) => ({ factions: [b, a], map })),
];
export function config(setup) {
  if (setup == null) return null;
  const { factions: sides, map = sides?.length === 3 ? caldera.map : 'basin' } = setup;
  if (!Array.isArray(sides) || ![...sides].every((f) => factions.includes(f)))
    throw new Error('Expected an array of human, shell or array factions');
  if (map === caldera.map) {
    if (sides.length !== 3 || new Set(sides).size !== 3)
      throw new Error('Caldera requires one of each faction');
  } else if (sides.length !== 2 || !Object.hasOwn(landscapes, map)) {
    throw new Error('Expected two factions on basin or rift, or all three on caldera');
  }
  return { factions: [...sides], map };
}
export function readCatalog(w) {
  return Object.fromEntries(
    factions.map((faction, index) => {
      const start = w.catalog(index);
      const a = new Float32Array(w.memory.buffer, start, 14 * kinds.length);
      const roster = {};
      kinds.forEach((k, i) => {
        const [
          available,
          hp,
          armour,
          speed,
          sight,
          range,
          damage,
          pen,
          cycle,
          air,
          radius,
          price,
          rare,
          time,
        ] = a.subarray(14 * i, 14 * i + 14);
        if (available)
          roster[k] = {
            hp,
            armour,
            speed: +speed.toFixed(3),
            sight,
            range: +range.toFixed(2),
            damage,
            pen,
            cycle,
            air: !!air,
            radius: +radius.toFixed(3),
            price,
            rare,
            time,
          };
      });
      return [faction, roster];
    }),
  );
}

// Estimates for planning and inspection. Enemy estimates deliberately get
// no private technology. The simulation is authoritative for actual hits.
export function upgraded(stats, kind, faction, tech = []) {
  if (!mobile(kind) || !tech?.length) return stats;
  const special = tech.includes('specialty');
  return {
    ...stats,
    damage: stats.damage + Number(tech.includes('weapons') && fighter(kind)),
    armour: stats.armour + Number(tech.includes('armour')),
    speed: +(
      stats.speed * (tech.includes('mobility') && !['truck', 'drone', 'pilot'].includes(kind) ? 1.08 : 1)
    ).toFixed(3),
    pen: stats.pen + Number(special && faction === 'human' && ['flak', 'guard'].includes(kind)),
    ...(kind === 'bulwark' && { shield: special ? 6 : 4 }),
    ...(faction === 'shell' && kind === 'tank' && { resin: special ? 30 : 25 }),
    ...(faction === 'array' && ['tank', 'lance'].includes(kind) && { fix: special ? 3.6 : 3 }),
  };
}
