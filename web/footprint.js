import { large, radius } from '../roster.js';

// Horizontal reach at unit scale in the authored models. Includes rotating
// tools, the spread of the tracks, feet in mid-stride and landing struts.
// Structures are bounded by their square footprint. Mobile units turn freely
// inside a disk. Measurements use the indices of each moving mesh only.
const reach = {
  human: {
    lab: 0.765,
    armory: 0.812,
    gunship: 1.21,
    mortar: 1.01,
    hq: 3.82,
    factory: 2.17,
    turret: 0.76,
    truck: 1.19,
    guard: 0.48,
    tank: 1.38,
    drone: 1.1,
    listener: 0.84,
    flak: 0.872,
    outrider: 0.751,
    breaker: 1.09,
    bastion: 0.779,
    microphone: 0.59,
    jammer: 0.59,
  },
  shell: {
    lab: 0.755,
    spire: 0.91,
    borer: 1.2,
    urchin: 1.004,
    hq: 2.11,
    factory: 2.081,
    turret: 0.76,
    truck: 1.01,
    guard: 0.544,
    tank: 1.2,
    drone: 1.12,
    augur: 0.6,
    skitter: 0.777,
    spitter: 0.801,
    snare: 0.762,
    bulwark: 1.26,
    warden: 0.78,
    well: 0.88,
    reef: 0.71,
    pilot: 0.5,
  },
  array: {
    lab: 0.699,
    ring: 0.81,
    driver: 1.027,
    kite: 1.225,
    hq: 1.76,
    factory: 1.79,
    turret: 0.69,
    truck: 0.91,
    guard: 0.692,
    tank: 1.01,
    drone: 1.23,
    fan: 1.03,
    lance: 1.05,
    needle: 0.755,
    arc: 0.963,
    lens: 0.613,
    beacon: 0.64,
    prism: 0.64,
  },
};
export function fieldScale(u, high = true) {
  let extent = reach[u.faction ?? 'human'][u.kind];
  if (!extent) return 1;
  if (!high && (!u.faction || u.faction === 'human')) {
    extent = { guard: 0.255, drone: 0.74, truck: 1.08 }[u.kind] ?? extent;
  }
  return (radius[u.kind] ?? (large(u) ? 1.5 : 0.5)) / extent;
}

// Even a banked rotor must clear the highest antenna on a raised platform.
export const flightLevel = 3.13;
export const flightHeight = (time) => flightLevel + 0.097 * Math.sin(time * 3.7);
