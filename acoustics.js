// Gameplay transmission loss, in centi-tiles. Two undirected graphs share the
// same public material grid. Sound in air bends around rock, never through a
// pinched diagonal. A vibration goes through rock but dies quickly in loose soil.
// Integer Dijkstra keeps opposite directions and rotated maps equivalent.
const LIMIT = 2600,
  INF = 65535;
const groundLoss = [153, 55, 82, 64],
  airLoss = [100, 0, 100, 158];
// The spectator's hypothetical targets and the live contact resolver use
// the same source levels. Zero means that channel is physically absent.
export const signature = {
  heavy: { air: 0.8, seismic: 1, ground: 1 },
  light: { air: 0.8 * 0.83, seismic: 0.83, ground: 0.83 },
  foot: { air: 0.8 * 0.62, seismic: 0.62, ground: 0.62 },
  quiet: { air: 0, seismic: 0.43, ground: 0 },
  cutting: { air: 0.85, seismic: 0.92, ground: 0 },
  mimic: { air: 0.8, seismic: 0, ground: 1 },
  siege: { air: 1.15, seismic: 0.9, ground: 0 },
  aircraft: { air: 1, seismic: 0, ground: 0 },
  cannon: { air: 1, seismic: 0.56, ground: 0 },
  gun: { air: 0.72, seismic: 0, ground: 0 },
};
export const acoustics = {
  signature,
  air: { listener: 18, microphone: 22 },
  seismic: { augur: 19, well: 24, pilot: 13, snare: 16, hollow: 25 },
  scan: { drone: 14, fan: 16, prism: 18, outrider: 11, picket: 14, iris: 16, tripod: 18 },
  spectrum: { listener: 16, outrider: 12, microphone: 18, picket: 19, spectrum: 24 },
  work: { augur: 18, well: 20, hollow: 23, skitter: 13 },
  cartography: { iris: 18, tripod: 22, prism: 19, fan: 17 },
  wake: 18,
  damping: 8,
  jamming: 8,
  exposure: 20,
};
export const channel = (kind) =>
  acoustics.air[kind] ? 'air' : acoustics.seismic[kind] ? 'seismic' : null;
export function reception(u) {
  const mode = channel(u.kind);
  if (!mode || u.down || u.build || u.deploy || u.refit || u.vacant) return 0;
  if (u.kind === 'pilot' && u.still < 10) return 0;
  const noise = u.still < 10 ? (u.kind === 'augur' ? 0.52 : u.kind === 'listener' ? 0.62 : 1) : 1;
  return Math.round(acoustics[mode][u.kind] * 100 * noise);
}

function network(land, width, seismic) {
  const material = seismic ? groundLoss : airLoss;
  const links = Array.from(land, () => []);
  for (let i = 0; i < land.length; i++) {
    const a = land[i];
    if (!material[a]) continue;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ]) {
      const x = (i % width) + dx,
        j = i + dx + dy * width;
      if (x < 0 || x >= width || j >= land.length || !material[land[j]]) continue;
      if (dx && dy && (!material[land[i + dx]] || !material[land[i + width]])) continue;
      const b = land[j],
        rim = !seismic && (a === 2) !== (b === 2) ? 185 : 0;
      const cost = Math.round((material[a] + material[b]) * (dx && dy ? 0.7071 : 0.5)) + rim;
      links[i].push(j, cost);
      links[j].push(i, cost);
    }
  }
  return links;
}

function distances(start, links) {
  const loss = new Uint16Array(links.length).fill(INF);
  loss[start] = 0;
  // Store loss and vertex together so ties have a stable secondary key.
  const n = links.length,
    heap = [start];
  while (heap.length) {
    const key = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (let j = 1; j < heap.length; j = i * 2 + 1) {
        if (j + 1 < heap.length && heap[j + 1] < heap[j]) j++;
        if (heap[j] >= last) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = last;
    }
    const v = key % n,
      d = (key - v) / n;
    if (loss[v] !== d) continue;
    const edges = links[v];
    for (let j = 0; j < edges.length; j += 2) {
      const to = edges[j],
        next = d + edges[j + 1];
      if (next > LIMIT || next >= loss[to]) continue;
      loss[to] = next;
      const cost = next * n + to;
      let i = heap.length;
      while (i) {
        const parent = (i - 1) >> 1;
        if (heap[parent] <= cost) break;
        heap[i] = heap[parent];
        i = parent;
      }
      heap[i] = cost;
    }
  }
  return loss;
}

export function propagation(land, width) {
  const graphs = { air: network(land, width, false), seismic: network(land, width, true) };
  const cache = new Map();
  const index = (p) => Math.round(p.x) + Math.round(p.y) * width;
  function field(mode, p) {
    const start = index(p);
    const key = mode + start;
    let d = cache.get(key);
    if (!d) {
      d = distances(start, graphs[mode]);
      if (cache.size >= 192) cache.delete(cache.keys().next().value);
      cache.set(key, d);
    }
    return d;
  }
  // Reconstruct the least-loss path on request from the exact same edge
  // weights as the sensor. No hidden sound emitter is involved.
  function trace(mode, receiver, sample) {
    const start = index(receiver),
      end = index(sample),
      d = field(mode, receiver);
    if (d[end] === INF || d[end] === undefined) return [];
    const points = [];
    let i = end;
    while (true) {
      points.push({ x: i % width, y: Math.floor(i / width), loss: d[i] });
      if (i === start) return points;
      const edges = graphs[mode][i];
      const previous = i;
      for (let j = 0; j < edges.length; j += 2)
        if (d[edges[j]] + edges[j + 1] === d[i]) {
          i = edges[j];
          break;
        }
      if (i === previous) throw Error('Invalid acoustic path');
    }
  }
  return { field, index, trace, loss: (mode, a, b) => field(mode, a)[index(b)] };
}
