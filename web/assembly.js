// Construction keeps the authored parts intact, including bevels, vents and
// fasteners. A kit is compiled once from the same model used at completion.
// Only the index lists change. All instances share the original PBR buffers.
import * as T from 'three';
import { ease } from './kinematics.js';
import { large } from '../roster.js';

const plans = new WeakMap(),
  bounds = new WeakMap();
const axis = new T.Vector3(),
  pin = new T.Vector3();
const lift = (p, start, end) => ease((p - start) / (end - start));

// Work in the artist's unscaled coordinates. A part always belongs to
// exactly one assembly. No ordering of triangles by altitude or distance.
function section(u, name, box) {
  const { min, max } = box;
  const x = (min.x + max.x) / 2,
    y = (min.y + max.y) / 2,
    z = (min.z + max.z) / 2;
  const side = x < 0 ? '-1' : '1';
  const { faction, kind } = u;
  if (faction === 'human') {
    if (kind === 'hangar') {
      if (name.startsWith('tower')) return name;
      if (name.startsWith('leaf')) return name;
      if (name.startsWith('sill')) return name;
      return name === 'elevator' ? 'press' : y < 0.225 ? 'pad' : z < -0.7 ? 'bulkhead' : 'cover' + side;
    }
    if (kind === 'factory') {
      if (name.startsWith('bow')) return name;
      if (name.startsWith('gantry') || name === 'saddle') return 'bridge';
      if (name === 'port' || name === 'starboard') return 'tool' + side;
      if (name.startsWith('gallery') || (Math.abs(x) > 0.9 && y > 0.21)) {
        return (min.y > 0.73 ? 'cover' : 'sill') + side;
      }
      if (y < 0.23) return 'pad';
      if (z < -0.78) return 'bulkhead';
      return 'press';
    }
    if (kind === 'hq') {
      if (name.startsWith('arch')) return 'gate';
      if (name.startsWith('stay') || name.startsWith('abutment')) return 'skirt';
      if (name.startsWith('strut') || Math.abs(x) > 1.82 || z < -1.79) {
        return 'jack' + (z < -1.7 ? '0' : side);
      }
      if (y < 0.32) return 'pad';
      if (min.y >= 2.46) return 'crown';
      if (z > 1.48 && y < 1.92) return 'gate';
      if (min.y < 0.48 && max.y > 2.2) return 'column';
      return y < 1.66 ? 'skirt' : 'collar';
    }
    if (name.startsWith('strut') || name.startsWith('abutment')) return 'shoe';
    if (y < 0.27 && max.y < 0.5) return 'pad';
    if (name === 'body' || !name) return min.y > 0.65 ? 'housing' : 'column';
    return name.startsWith('vise') ? 'cover' + side : 'mount';
  }
  if (faction === 'shell') {
    if (name.startsWith('sepal')) return 'vault' + name.at(-1);
    if (name.startsWith('vault') || name.startsWith('hatch')) return name;
    if (kind === 'factory') return 'spine';
    if (name.startsWith('valve') || name.startsWith('frond')) return name;
    if (name === 'crest' || name === 'sample' || name === 'cradle') return 'whorl';
    if (name === 'body' || !name) {
      if (max.y < (large(u) ? 0.45 : 0.24)) return 'bed';
      return 'mantle';
    }
    return 'organ';
  }
  if (kind === 'factory') {
    if (name === 'bed') return 'pad';
    if (name.startsWith('pier')) return max.y < 0.44 ? 'pad' : name;
    if (name === 'cradle') return 'grip';
    return 'truss';
  }
  if (kind === 'gantry') {
    if (name.startsWith('pier')) return name;
    if (name.startsWith('stator')) return 'pier' + name.at(-1);
    return name === 'elevator' ? 'grip' : 'pad';
  }
  if (name.startsWith('buttress')) return 'shoe';
  if (name.startsWith('anvil')) return name;
  if (name === 'body' || !name) return max.y < (large(u) ? 0.38 : 0.24) ? 'pad' : 'column';
  if (name === 'crest' || name === 'dial' || name.startsWith('blade')) return 'fan';
  return 'optic';
}

// The animated pieces of a chassis share their vertex buffer. Compute
// each local primitive bound once, including those used by several poses.
function parts(g) {
  const pos = g.attributes.position;
  if (bounds.has(pos)) return bounds.get(pos);
  const v = new T.Vector3(),
    result = [];
  let start = 0;
  for (const end of g.userData.partEnds || [pos.count]) {
    const box = new T.Box3();
    for (let i = start; i < end; i++) box.expandByPoint(v.fromBufferAttribute(pos, i));
    result.push({ start, end, box, fixed: g.userData.modules?.[start] });
    start = end;
  }
  bounds.set(pos, result);
  return result;
}

function divide(g, frame, name, u) {
  const pos = g.attributes.position,
    ids = g.index?.array,
    n = ids?.length ?? pos.count;
  const owner = new Uint8Array(pos.count),
    keys = [],
    local = new T.Box3();
  for (const { start, end, box, fixed } of parts(g)) {
    const label = fixed || section(u, name, local.copy(box).applyMatrix4(frame));
    let key = keys.indexOf(label);
    if (key < 0) key = keys.push(label) - 1;
    owner.fill(key, start, end);
  }
  if (keys.length === 1) return [[keys[0], g]];
  const bins = keys.map(() => ({ data: [], groups: [] }));
  const batches = g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
  for (const batch of batches) {
    const starts = bins.map((b) => b.data.length);
    for (let i = batch.start; i < batch.start + batch.count; i++) {
      const index = ids ? ids[i] : i;
      bins[owner[index]].data.push(index);
    }
    bins.forEach((b, j) => {
      const count = b.data.length - starts[j];
      if (count) b.groups.push({ start: starts[j], count, materialIndex: batch.materialIndex });
    });
  }
  const result = [];
  for (const [i, bin] of bins.entries()) {
    if (!bin.data.length) continue;
    if (bin.data.length === n) return [[keys[i], g]];
    const part = new T.BufferGeometry();
    for (const [key, attr] of Object.entries(g.attributes)) part.setAttribute(key, attr);
    part.setIndex(bin.data);
    if (g.groups.length) part.groups = bin.groups;
    result.push([keys[i], part]);
  }
  return result;
}

function blueprint(source, u) {
  const result = [];
  function visit(m, parent, path) {
    m.updateMatrix();
    const frame = parent.clone().multiply(m.matrix);
    if (m.isMesh) {
      const name = m.name.replace(/^plate\./, '');
      for (const [label, geometry] of divide(m.geometry, frame, name, u))
        result.push({ label, geometry, frame, path });
    }
    m.children.forEach((c, i) => visit(c, frame, [...path, i]));
  }
  visit(source, new T.Matrix4(), []);
  plans.set(source, result);
  return result;
}

// Keep the hinge fixed while the section rotates or telescopes.
function pivot(g, x, y, z, dx = 0, dy = 0, dz = 0) {
  pin.set(x, y, z).multiply(g.scale).applyQuaternion(g.quaternion);
  g.position.set(x + dx - pin.x, y + dy - pin.y, z + dz - pin.z);
}

function industry(g, p, u) {
  const k = g.name,
    s = k.endsWith('-1') ? -1 : 1;
  const plant = u.kind === 'factory',
    hub = u.kind === 'hq';
  if (k === 'pad') return;
  if (k.startsWith('tower')) {
    const folded = 1 - lift(p, s === 1 ? 0.329 : 0.417, s === 1 ? 0.715 : 0.836);
    g.rotation.x = 1.31 * folded;
    pivot(g, 1.401 * s, 0.12, -1.502, 0, 0.1 * folded);
  } else if (k.startsWith('leaf')) {
    const folded = 1 - lift(p, 0.652, 0.927);
    g.rotation.z = -s * 0.972 * folded;
    pivot(g, s * 1.21, 0.297, 0, -s * 0.126 * folded);
  } else if (k.startsWith('bow') || k === 'bridge') {
    const rail = k === 'bridge',
      side = k.includes('-1') ? -1 : 1;
    const q = p - (rail ? 0.16 : 0.04 * Number(k.at(-1)));
    const rise = lift(q, 0.417, 0.754);
    g.scale.y = 0.028 + 0.972 * rise;
    g.position.y = rail ? 0.033 * (1 - rise) : 0;
    if (!rail) g.position.x = side * 0.171 * (1 - rise);
  } else if (k === 'bulkhead') {
    // The closed back wall travels flat on the roller bed.
    const folded = 1 - lift(p, 0.275, 0.488);
    g.rotation.x = 1.43 * folded;
    pivot(g, 0, 0.14, -1.18, 0, folded * 0.38);
  } else if (k.startsWith('canopy')) {
    // The two loaded roof cassettes rise on opposite rails. Seat the
    // hinges before tipping the shutter, including its vents and lamps.
    const t = p - (s < 0 ? 0 : 0.058);
    const pack = 1 - lift(t, 0.265, 0.542);
    g.rotation.z = s * 0.704 * (1 - lift(t, 0.48, 0.756));
    pivot(g, 1.118 * s, 1.105, -0.078, -s * 0.34 * pack, -0.672 * pack);
  } else if (k.startsWith('sill') || k.startsWith('cover')) {
    const base = 1 - lift(p, s < 0 ? 0.24 : 0.31, s < 0 ? 0.51 : 0.58);
    const roof = 1 - lift(p, s < 0 ? 0.48 : 0.56, s < 0 ? 0.73 : 0.81);
    const cap = k.startsWith('cover');
    g.position.x = -s * (plant ? base * 0.45 : roof * 0.15);
    if (cap) g.position.y = -(plant ? 0.68 : 0.52) * roof;
    else {
      g.scale.y = 1 - 0.76 * base;
      pivot(g, 0, 0.09, 0, g.position.x);
    }
  } else if (k.startsWith('tool') || k === 'press') {
    const pack = 1 - lift(p, 0.66, 0.9);
    g.position.z = (k === 'press' ? -0.24 : -0.53) * pack;
    g.scale.y = 1 - (k === 'press' ? 0.63 : 0.77) * pack;
    pivot(g, 0, 0.18, 0, 0, 0, g.position.z);
  } else if (k.startsWith('jack')) {
    const pack = 1 - lift(p, 0.04, 0.32);
    g.position.set(k === 'jack0' ? 0 : -s * 1.21 * pack, 0, (k === 'jack0' ? 1.23 : -0.41) * pack);
    g.scale.y = 1 - 0.86 * pack;
  } else if (k === 'shoe') {
    const a = lift(p, 0.02, 0.31);
    g.scale.set(0.63 + a * 0.37, 1, 0.63 + a * 0.37);
  } else if (k === 'skirt' || k === 'gate') {
    const pack = 1 - lift(p, k === 'gate' ? 0.35 : 0.16, k === 'gate' ? 0.72 : 0.49);
    g.scale.y = 1 - 0.86 * pack;
    if (k === 'gate') g.position.z = -1.2 * pack;
  } else if (k === 'column' || k === 'collar' || k === 'housing') {
    const pack = 1 - lift(p, k === 'collar' ? 0.35 : 0.15, hub ? 0.72 : 0.59);
    g.scale.y = 1 - 0.86 * pack;
    pivot(g, 0, 0.16, 0);
  } else {
    const pack = 1 - lift(p, hub ? 0.37 : 0.27, 0.84);
    g.position.y = -pack * (hub ? 2.13 : 0.21);
    if (!hub) {
      g.scale.y = 1 - pack * 0.65;
      pivot(g, 0, 0.35, 0, 0, g.position.y);
    }
  }
}

function colony(g, p, u) {
  const k = g.name,
    i = Number(k.at(-1)) || 0;
  const hatchery = u.kind === 'factory';
  if (k.startsWith('vault') || k.startsWith('hatch')) {
    // The centre chamber takes root first. Each later valve opens on
    // its own buried lip, with no change to the footprint of the bed.
    const valve = k.startsWith('hatch');
    const slot = valve ? 2 * i : i;
    const delay = (hatchery ? [0.108, 0, 0.184][slot] : i * 0.029) + (valve ? 0.17 : 0);
    const a = lift(p, 0.14 + delay, 0.56 + delay);
    const b = lift(p, 0.24 + delay, Math.min(0.94, 0.66 + delay));
    const x = hatchery ? (slot - 1) * 0.687 : 0;
    g.scale.set(0.66 + 0.34 * a, 0.075 + 0.925 * b, 0.73 + 0.27 * a);
    g.rotation.x = hatchery ? (valve ? -0.14 : 0.12) * (1 - b) * a : 0;
    pivot(g, x, 0.02, 0, -0.42 * x * (1 - a));
  } else if (k === 'bed') {
    const spread = lift(p, 0, 0.31);
    g.scale.set(0.7 + 0.3 * spread, 1, 0.7 + 0.3 * spread);
  } else {
    const stem = k === 'mantle' || k === 'spine';
    const delay = (i % 4) * 0.045;
    const t = lift(p, (stem ? 0.09 : 0.32) + delay, (stem ? 0.57 : 0.82) + delay);
    const spread = 0.63 + 0.37 * lift(p, 0.14 + delay, 0.68 + delay);
    g.scale.set(spread, 0.082 + 0.918 * t, spread);
    if (k === 'whorl') g.rotation.y = (1 - t) * 0.56;
    pivot(g, 0, 0.09, 0);
  }
}

function lattice(g, p, u) {
  const k = g.name;
  if (k === 'pad') return;
  if (k.startsWith('pier') || k.startsWith('anvil')) {
    const pier = k.startsWith('pier');
    const i = Number(k.at(-1)),
      start = 0.208 + i * 0.072;
    const angle = (2 * Math.PI * i) / 3 + (pier ? Math.PI : 0);
    const folded = 1 - lift(p, start, start + 0.34);
    const x = Math.sin(angle),
      z = Math.cos(angle);
    g.quaternion.setFromAxisAngle(axis.set(-z, 0, x), (pier ? 1.33 : 0.34) * folded);
    const r = pier ? 1.431 : 0.45;
    if (!pier) g.scale.y = 1 - 0.79 * folded;
    pivot(g, r * x, pier ? 0.18 : 0, r * z, 0, (pier ? 0.085 : 0) * folded);
  } else if (k === 'truss' || k === 'grip') {
    const folded = 1 - lift(p, 0.34, 0.72);
    g.position.y = -0.93 * folded;
    if (k === 'grip') {
      g.scale.y = 0.18 + 0.82 * lift(p, 0.65, 0.89);
      pivot(g, 0, 1.55, 0, 0, g.position.y);
    }
  } else if (k === 'shoe') {
    const a = lift(p, 0.01, 0.24);
    g.scale.set(0.59 + a * 0.41, 1, 0.59 + a * 0.41);
  } else {
    const base = k === 'column',
      wing = k === 'fan';
    const folded = 1 - lift(p, base ? 0.1 : wing ? 0.51 : 0.29, base ? 0.43 : wing ? 0.89 : 0.7);
    g.scale.y = 1 - 0.78 * folded;
    if (wing) g.rotation.y = folded * 0.33;
    pivot(g, 0, 0.12, 0);
  }
}

// The carrier deposits the stock before the structure can stand. Unpack
// one set of rails at a time, always underneath the installation hinges.
// No transform is applied to the building as a whole.
function unpack(rack, k, p, faction) {
  if (p >= 0.31) {
    rack.scale.setScalar(1);
    rack.visible = true;
    return;
  }
  if (faction === 'shell') {
    const upper = !['bed', 'spine', 'mantle'].includes(k);
    const q = p - (upper ? 0.066 : 0);
    rack.visible = q > 0.064;
    const r = lift(q, 0.062, 0.235);
    rack.scale.set(0.06 + r * 0.94, 0.08 + 0.92 * lift(q, 0.13, 0.24), 0.06 + r * 0.94);
  } else if (faction === 'human') {
    // Unroll the deck lengthways, open the two side magazines, then
    // unfold the rear wall from the bed between them.
    const lag =
      k === 'pad' || k.startsWith('jack')
        ? 0
        : k === 'bulkhead'
          ? 0.095
          : k.startsWith('canopy') || k.startsWith('cover')
            ? 0.067
            : 0.031;
    const q = p - lag;
    rack.visible = q > 0.058;
    rack.scale.set(
      0.113 + 0.887 * lift(q, 0.085, 0.178),
      0.034 + 0.966 * lift(q, 0.116, 0.213),
      0.081 + 0.919 * lift(q, 0.056, 0.133),
    );
  } else {
    const pier = k.startsWith('pier');
    const lag = k === 'pad' || k === 'shoe' ? 0 : pier ? 0.014 * Number(k.at(-1)) : 0.054;
    const q = p - lag;
    rack.visible = q > 0.061;
    const reach = lift(q, 0.06, 0.162);
    rack.scale.set(
      0.09 + reach * 0.91,
      0.104 + 0.896 * lift(q, 0.105, 0.186),
      0.09 + 0.91 * lift(q, 0.088, 0.185),
    );
  }
}

const pose = { human: industry, shell: colony, array: lattice };
const inverse = new T.Matrix4(),
  world = new T.Matrix4();
const location = new T.Vector3(),
  rotation = new T.Quaternion(),
  stretch = new T.Vector3();

export function assemblies(a, u) {
  const model = new T.Group(),
    modules = new Map(),
    joints = [];
  const parts = plans.get(a.source) || blueprint(a.source, u);
  for (const { label, geometry, frame, path } of parts) {
    if (!modules.has(label)) {
      const g = new T.Group();
      g.name = label;
      const rack = new T.Group();
      rack.add(g);
      model.add(rack);
      modules.set(label, g);
    }
    const live = path.reduce((m, i) => m.children[i], a.body);
    const skin = new T.Mesh(geometry, live.material);
    skin.name = label + '/' + live.name;
    skin.castShadow = skin.receiveShadow = true;
    modules.get(label).add(skin);
    joints.push({ skin, frame, live });
  }
  function update(p) {
    // Copy the field transform, including the lander's taller in-game
    // silhouette. Only the individual modules move under this transform.
    model.position.copy(a.body.position);
    model.quaternion.copy(a.body.quaternion);
    model.scale.copy(a.body.scale);
    for (const g of modules.values()) {
      unpack(g.parent, g.name, p, u.faction);
      pose[u.faction](g, p, u);
    }
    const power = lift(p, 0.89, 0.99);
    if (power) {
      a.body.updateWorldMatrix(true, true);
      inverse.copy(a.body.matrixWorld).invert();
    }
    for (const { skin, frame, live } of joints) {
      frame.decompose(skin.position, skin.quaternion, skin.scale);
      if (!power) continue;
      world.multiplyMatrices(inverse, live.matrixWorld).decompose(location, rotation, stretch);
      skin.position.lerp(location, power);
      skin.quaternion.slerp(rotation, power);
      skin.scale.lerp(stretch, power);
    }
  }
  return { model, update };
}
