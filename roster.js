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
];
export const factions = ['human', 'shell', 'array'];
export const names = { human: '人类', shell: '寄居种', array: '阵列' };
export const landscapes = { basin: '玄武岩盆地', rift: '双脊裂谷' };
export const specialty = {
  human: { observer: 'listener', fighter: 'flak', post: 'microphone', support: 'jammer' },
  shell: { observer: 'augur', fighter: 'bulwark', post: 'well', support: 'reef' },
  array: { observer: 'fan', fighter: 'lance', post: 'beacon', support: 'prism' },
};
export const radius = {
  truck: 0.56,
  guard: 0.405,
  tank: 0.68,
  drone: 0.68,
  listener: 0.46,
  flak: 0.61,
  augur: 0.46,
  bulwark: 0.73,
  fan: 0.61,
  lance: 0.61,
  warden: 0.56,
  pilot: 0.275,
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
  const { factions: pair, map = 'basin' } = setup;
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !factions.includes(pair[0]) ||
    !factions.includes(pair[1]) ||
    !Object.hasOwn(landscapes, map)
  )
    throw new Error('Expected two of human, shell, array and a basin or rift map');
  return { factions: [...pair], map };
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
