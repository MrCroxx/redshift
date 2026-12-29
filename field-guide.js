// The first JSONL observation and the offline catalogue share names with
// the viewer and numerical profiles with the Rust simulation. No scene or
// private entity reference is needed to use this module.
import { mobile, large, fighter, upgraded, flying, airfield } from './roster.js';
import { catalogText } from './lexicon.js';
import { acoustics } from './acoustics.js';
import { passive } from './sensors.js';

const roles = {
  picket: ['scout', 'spectrum'],
  falcon: ['interceptor', 'anti-air'],
  condor: ['bomber', 'area', 'anti-building'],
  manta: ['scout', 'wake'],
  wasp: ['interceptor', 'anti-air', 'resin'],
  medusa: ['bomber', 'area', 'resin'],
  iris: ['scout', 'spotter', 'relay'],
  razor: ['interceptor', 'anti-air'],
  eclipse: ['bomber', 'precision', 'anti-building'],
  marksman: ['skirmisher', 'anti-support'],
  ram: ['assault', 'anti-group'],
  tender: ['repair', 'escort'],
  howler: ['siege', 'indirect', 'anti-building'],
  leech: ['melee', 'drain'],
  slug: ['slow', 'fire-support'],
  aegis: ['screen', 'protection'],
  geyser: ['siege', 'indirect', 'area'],
  dart: ['skirmisher', 'anti-armour'],
  fuse: ['anti-group', 'assault'],
  weaver: ['relay', 'spotter', 'escort'],
  obelisk: ['siege', 'precision', 'area'],
  hangar: ['production', 'airfield'],
  roost: ['production', 'airfield'],
  gantry: ['production', 'airfield'],
  spectrum: ['spectrum', 'research'],
  hollow: ['seismic', 'research'],
  tripod: ['spotter', 'scan', 'research'],
  flakpost: ['defence', 'anti-air'],
  anemone: ['defence', 'anti-air'],
  halo: ['defence', 'anti-air'],
  depot: ['depot', 'research'],
  mantle: ['counter-intel', 'research'],
  veil: ['counter-intel', 'research'],
  works: ['research', 'arsenal'],
  vent: ['research', 'arsenal'],
  matrix: ['research', 'arsenal'],
  mortar: ['indirect', 'area'],
  gunship: ['assault', 'anti-building'],
  urchin: ['anti-air', 'escort'],
  borer: ['melee', 'anti-building'],
  kite: ['anti-air', 'spotter'],
  driver: ['anti-building', 'precision'],
  armory: ['research', 'workshop'],
  spire: ['research', 'workshop'],
  ring: ['research', 'workshop'],
  hq: ['production', 'depot', 'defence'],
  factory: ['production'],
  turret: ['defence', 'anti-air'],
  lab: ['research', 'unlock'],
  truck: ['worker', 'builder'],
  guard: ['screen', 'anti-air'],
  tank: ['armour', 'fire-support'],
  drone: ['scout', 'decoy'],
  listener: ['scout', 'acoustic'],
  flak: ['anti-air', 'escort'],
  augur: ['scout', 'seismic'],
  bulwark: ['screen', 'assault'],
  fan: ['scout', 'spotter'],
  lance: ['fire-support', 'anti-armour'],
  warden: ['escort', 'convertible'],
  pilot: ['crew', 'seismic'],
  microphone: ['acoustic'],
  jammer: ['electronic-warfare'],
  well: ['seismic'],
  reef: ['repair'],
  beacon: ['spotter', 'depot'],
  prism: ['scan'],
  outrider: ['scout', 'skirmisher'],
  breaker: ['siege', 'anti-armour'],
  skitter: ['scout', 'raider'],
  spitter: ['area-denial', 'anti-group'],
  needle: ['scout', 'spotter'],
  arc: ['assault', 'anti-group'],
  bastion: ['defence', 'anti-armour'],
  snare: ['defence', 'seismic', 'slow'],
  lens: ['defence', 'spotter'],
};
export const supportKinds = ['truck', 'listener', 'augur', 'fan'];
const groundSupport = new Set(supportKinds);
const silent = new Set(['guard', 'tank', 'listener', 'augur', 'lance', 'skitter']);
const crewed = new Set([
  'guard',
  'tank',
  'warden',
  'bulwark',
  'skitter',
  'spitter',
  'urchin',
  'borer',
  'leech',
  'slug',
  'aegis',
  'geyser',
]);
const bearings = new Set([
  'guard',
  'needle',
  'lens',
  'beacon',
  'fan',
  'truck',
  'kite',
  'iris',
  'weaver',
  'tripod',
]);
const crossfire = new Set(['tank', 'lance', 'lens', 'driver', 'eclipse', 'obelisk']);
const two = (n) => +n.toFixed(2);

function entry(faction, kind, rule, projects) {
  const research = Object.keys(projects).filter((k) => projects[k].byFaction[faction] === kind);
  const [name, description, role] = catalogText[faction][kind];
  const human = faction === 'human',
    shell = faction === 'shell',
    array = faction === 'array';
  const isMobile = mobile(kind),
    siege = kind === 'tank' && !array;
  const source = rule.trainedBy ?? 'truck';
  const produce = !isMobile ? 'build' : kind === 'warden' ? 'refit' : 'train';
  const verbs = isMobile ? ['move', 'push', 'stop'] : [];
  if (isMobile && rule.damage) verbs.push('focus');
  if (silent.has(kind)) verbs.push('silent', 'normal');
  if (kind === 'truck') {
    verbs.push('mine', 'build', 'resume');
    if (human) verbs.push('salvage', 'repair');
    if (shell) verbs.push('root', 'refit');
    if (array) verbs.push('link', 'deploy');
  }
  if (siege || kind === 'fan') verbs.push('deploy');
  if (kind === 'warden') verbs.push('refit');
  if (kind === 'pilot') verbs.push('board');
  if (shell && crewed.has(kind)) verbs.push('leave');
  if (research.length) verbs.push('research');
  if (kind === 'hq' || kind === 'factory' || airfield(kind)) verbs.push('train', 'cancel');
  if (airfield(kind)) verbs.push('rally');
  if (kind === 'factory') verbs.push('rally', 'expedite');
  if (rule.scanCooldown) verbs.push('scan');
  if (kind === 'drone') verbs.push('mimic');

  const sensors = {};
  if (passive[kind]) sensors.motion = passive[kind];
  if (acoustics.air[kind]) sensors.sound = acoustics.air[kind];
  if (acoustics.seismic[kind]) sensors.tremor = acoustics.seismic[kind];
  if (acoustics.scan[kind]) sensors.scan = acoustics.scan[kind];
  if (kind === 'jammer' || kind === 'veil') sensors.jamming = acoustics.jamming;
  if (['listener', 'outrider', 'picket', 'spectrum', 'microphone'].includes(kind))
    sensors.spectrum = acoustics.spectrum[kind];
  if (['augur', 'well', 'hollow', 'skitter'].includes(kind)) sensors.work = acoustics.work[kind];
  if (kind === 'manta') sensors.wake = acoustics.wake;
  if (kind === 'mantle') sensors.damping = acoustics.damping;
  if (['iris', 'tripod', 'prism', 'fan'].includes(kind))
    sensors.cartography = acoustics.cartography[kind];
  if (array && bearings.has(kind))
    sensors.bearing =
      kind === 'guard' || kind === 'kite' || kind === 'weaver'
        ? 'stationary-10'
        : ['fan', 'truck'].includes(kind)
          ? 'deployed'
          : 'always';
  const tags = [...roles[kind]];
  if (kind === 'drone' && array) tags.push('relay');
  if (kind === 'truck') tags.push(human ? 'salvage' : shell ? 'colony' : 'relay');
  if (siege) tags.push('indirect');
  if (kind === 'guard' && array) tags.push('spotter');
  return {
    ...rule,
    name,
    role,
    description,
    roles: tags,
    commands: verbs,
    sensors,
    layer: flying(kind) ? 'air' : isMobile ? 'ground' : 'building',
    footprint: isMobile ? null : large({ kind }) ? 3 : 1,
    production: {
      op: produce,
      by: source,
      ...(rule.requires && { requires: rule.requires }),
      ...(rule.requiresTech && { requiresTech: rule.requiresTech }),
    },
    ...(array &&
      (kind === 'fan' || kind === 'truck') && {
        deployed: {
          sight: kind === 'fan' ? 10 : 8,
          motion: kind === 'fan' ? 16 : 13,
          setup: 40,
          pack: 10,
        },
      }),
    ...(human &&
      ['tank', 'flak', 'breaker', 'ram', 'howler'].includes(kind) && {
        recovery: {
          worker: 'truck',
          cost: 24,
          time: 80,
          clearance: 0.23,
          disabledFraction: 0.2,
          restoredFraction: 0.6,
          limit: 1,
        },
      }),
    ...(airfield(kind) && { exit: { direction: 'vertical', clearance: 0.04, offsets: [0] } }),
    ...(large({ kind }) &&
      !airfield(kind) && {
        exit: {
          direction: 'face',
          clearance: 0.04,
          offsets: shell && kind === 'factory' ? [-0.7, 0.7] : [0],
        },
      }),
    ...(kind === 'factory' && shell && { incubation: { position: 2, rate: 0.5, cap: 0.5 } }),
    ...(kind === 'factory' &&
      array && { couplers: { worker: 'truck', max: 2, period: 3, clearance: 0.14, docking: 3 } }),
    ...(research.length && { projects: research }),
    ...(kind === 'tender' && {
      maintenance: {
        range: 3,
        period: 10,
        materials: 1,
        heal: 8,
        targets: ['truck', 'flak', 'tank', 'outrider', 'breaker', 'mortar', 'ram', 'howler'],
      },
    }),
    ...(kind === 'aegis' && {
      cover: { range: 3.2, reduction: 3, nonStacking: true, exclude: ['aegis', 'air', 'building'] },
    }),
    ...(kind === 'leech' && { drain: 5 }),
    ...(siege && {
      siegeWeapon: {
        range: 9.5,
        minRange: 2.5,
        damage: 56,
        pen: 2,
        cycle: 26,
        setup: 35,
        pack: 12,
        splash: 1.8,
        secondaryDamage: 25,
        friendlyFire: true,
      },
    }),
    ...(shell && kind === 'tank' && { resin: 25 }),
    ...(shell &&
      ['tank', 'snare', 'slug', 'wasp', 'medusa'].includes(kind) && {
        coating: {
          directOnly: true,
          groundUnits: kind !== 'wasp',
          ...(kind === 'wasp' && { airUnits: true }),
          interruptsBearing: true,
          speedFactor: 0.65,
          ticks: kind === 'tank' ? 25 : rule.resin,
        },
      }),
    ...(kind === 'bulwark' && { shield: 4, arcDegrees: 120 }),
    ...(array && crossfire.has(kind) && { fix: 3, cycleReduction: 4 }),
    ...(rule.vsSupport && { bonusTargets: supportKinds }),
    ...(rule.damage && { targets: rule.air ? ['ground', 'building', 'air'] : ['ground', 'building'] }),
  };
}
export function describeRoster(catalog, projects) {
  return Object.fromEntries(
    Object.entries(catalog).map(([faction, rules]) => [
      faction,
      Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, entry(faction, k, r, projects)])),
    ]),
  );
}

// Public damage model for a *single* release. Unknown enemy tech, stale
// contacts, incidental splash and a possible future spotter add no damage.
export function hit(u, e) {
  const s = u.stats;
  if (!s?.damage || (flying(e.kind) && !s.air)) return 0;
  const siege = u.siege && s.siegeWeapon;
  const air = flying(e.kind) && s.antiAir;
  const gun = siege || air || s;
  const bonus = (!mobile(e.kind) ? s.vsBuilding : groundSupport.has(e.kind) ? s.vsSupport : 0) || 0;
  const shield =
    e.stats?.shield && Number.isFinite(e.aim) && Math.cos(Math.atan2(u.y - e.y, u.x - e.x) - e.aim) > 0.5
      ? e.stats.shield
      : 0;
  const lock = !flying(e.kind) && u.sources?.[1] ? s.lockDamage || 0 : 0;
  return Math.max(1, gun.damage + bonus + lock - Math.max(0, (e.stats?.armour ?? 0) + shield - gun.pen));
}

export const ready = (u) =>
  u.hp > 0 &&
  !u.down &&
  !u.vacant &&
  !u.build &&
  !u.constructing &&
  !u.deploy &&
  !u.refit &&
  !u.silent &&
  !u.service &&
  u.order !== 'leave';
export function inspectUnit(roster, u, tech = []) {
  const stats = upgraded(roster[u.faction][u.kind], u.kind, u.faction, tech);
  return { ...u, stats: u.cargo && stats.loadedSpeed ? { ...stats, speed: stats.loadedSpeed } : stats };
}
export const reference = Object.freeze({
  groundArmour: 2,
  airArmour: 0,
  buildingArmour: 3,
  scope: 'ready single-target fire, mutually exclusive targets',
});
const standard = { kind: 'tank', stats: { armour: reference.groundArmour } },
  aircraft = { kind: 'drone', stats: { armour: reference.airArmour } },
  structure = { kind: 'hq', stats: { armour: reference.buildingArmour } };
export function perSecond(u, target = standard) {
  if (!ready(u) || !u.stats?.damage) return 0;
  const air = flying(target.kind),
    s = u.stats;
  const cycle = u.siege
    ? s.siegeWeapon.cycle
    : air && s.antiAir
      ? s.antiAir.cycle
      : s.fix && u.sources?.[1] && !air
        ? s.cycle - s.cycleReduction
        : s.cycle;
  return (hit(u, target) * 10) / cycle;
}

// A fixed, comparable reference. Never roll a headquarters into a mobile
// army or turn an unidentified contact into a soldier.
function total(list) {
  let units = 0,
    hp = 0,
    ground = 0,
    building = 0,
    air = 0;
  for (const u of list) {
    if (!ready(u) || !u.stats.damage) continue;
    units++;
    hp += u.hp;
    ground += perSecond(u);
    air += perSecond(u, aircraft);
    building += perSecond(u, structure);
  }
  return { units, hp, groundDps: two(ground), airDps: two(air), buildingDps: two(building) };
}
export function forceReport(roster, team, tech, own, enemies) {
  const summarise = (units, upgrades) => {
    const group = units.map((u) => inspectUnit(roster, u, upgrades));
    return {
      army: total(group.filter((u) => fighter(u.kind))),
      defence: total(group.filter((u) => !mobile(u.kind))),
    };
  };
  const seen = new Map();
  for (const u of enemies) {
    const side = u.team ?? 1 - team;
    if (!seen.has(side)) seen.set(side, []);
    seen.get(side).push(u);
  }
  return {
    own: summarise(own, tech),
    visible: [...seen].map(([team, list]) => ({ team, ...summarise(list, []) })),
  };
}
