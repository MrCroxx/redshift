export function displayUnit(team, faction, k, hp = 100) {
  return {
    team,
    faction,
    kind: k,
    x: 0,
    y: 0,
    aim: Math.PI / 2,
    face: Math.PI / 2,
    order: 'idle',
    id: 1,
    hp,
    max: hp,
    cargo: 0,
    fill: k === 'truck' ? 0.69 : 0,
    work: 0,
    silent: false,
    still: 10,
    pulse: 0,
    station: k === 'fan',
    deploy: 0,
    queue: [],
  };
}
