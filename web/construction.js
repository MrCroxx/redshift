// Construction is cut from the actual indexed field model. The footing
// stays at full size. Each site owns only a temporary index, group cursors
// and a small articulated rig. Cast shadows and colour use the same faces.
import * as T from 'three';
import { large } from '../roster.js';
import { clamp, ease, mix } from './kinematics.js';
import {
  craft,
  black,
  iron,
  edge,
  copper,
  bone,
  lip,
  muscle,
  scar,
  frost,
  gold,
  garnet,
  point,
  path,
  tau,
  sides,
} from './expedition/craft.js';

const STEPS = 96;
const V = T.Vector3;
const rigCache = new Map();

function crane(c) {
  const { body, group, disc, box, rod, beam, light, paint } = c;
  for (const s of sides) {
    const base = group(body, 'shoe' + s, [s * 0.85, 0, s * 0.72], [0, s < 0 ? Math.PI : 0, 0]);
    box(base, black, [0, 0.054, 0], [0.196, 0.101, 0.345]);
    box(base, paint, [0, 0.112, 0], [0.169, 0.059, 0.29]);
    for (const z of sides) {
      rod(base, copper, [0, 0.112, z * 0.128], [0, 0.22, z * 0.128], 0.034);
      box(base, light, [0, 0.201, z * 0.128], [0.086, 0.021, 0.065]);
    }
    const rail = group(base, 'rail' + s, [0, 0.113, 0]);
    for (const z of sides) beam(rail, edge, [0, 0, z * 0.075], [0, 1, z * 0.075], 0.029);
    for (let i = 0; i < 6; i++) {
      const z = i % 2 ? -0.075 : 0.075;
      beam(rail, iron, [0, i / 6, z], [0, (i + 1) / 6, -z], 0.017);
    }
    const boom = group(base, 'boom' + s);
    box(boom, black, [0, 0, 0], [0.142, 0.12, 0.254]);
    disc(boom, copper, [0, 0.081, 0], 0.071, 0.054);
    const jib = group(boom, 'jib' + s, [0, 0.11, 0]);
    beam(jib, iron, [0.062, 0.05, 0], [0.025, 0.05, -0.73], 0.057);
    beam(jib, edge, [0.047, 0.18, 0], [0.026, 0.063, -0.698], 0.023);
    box(jib, paint, [0.05, 0.102, 0.107], [0.145, 0.173, 0.243]);
    rod(jib, black, [0, 0, -0.644], [0, -0.142, -0.644], 0.009);
    box(jib, copper, [0, -0.16, -0.644], [0.088, 0.069, 0.08]);
    const panel = group(jib, 'panel' + s, [0, -0.208, -0.644]);
    box(panel, iron, [0, 0, 0], [0.091, 0.059, 0.366]);
    box(panel, paint, [0, -0.062, 0], [0.041, 0.071, 0.28]);
    for (const z of sides) box(panel, gold, [0, -0.099, z * 0.111], [0.05, 0.018, 0.047]);
  }
}
function nursery(c) {
  const { body, group, ball, tube, sheet, light } = c;
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7;
    const skin = group(body, 'bud' + i, [0, 0, 0], [0, a, 0]);
    tube(
      skin,
      muscle,
      [
        [0, 0.08, 0.31],
        [0.03, 0.15, 0.61],
        [0.09, 0.139, 0.76],
        [0.14, 0.061, 0.93],
      ],
      0.138,
      0.026,
    );
    ball(skin, scar, [0.087, 0.122, 0.78], [0.123, 0.093, 0.149]);
    const gill = group(skin, 'gill' + i, [0, 0.061, 0]);
    const rib = (v, da = 0) =>
      point(0.859 + 0.066 * Math.sin(Math.PI * v) - 0.425 * v * v, da + 0.77 * v, 0.042 + v * 0.91);
    sheet(gill, lip, 6, 12, (u, v) => rib(v, (u - 0.5) * 0.42 * (1 - v)));
    for (const s of sides)
      tube(
        gill,
        s === 1 ? bone : scar,
        path(9, (t) => rib(t, s * 0.202 * (1 - t))),
        0.042,
        0.007,
      );
    tube(
      gill,
      light,
      path(7, (t) => rib(t * 0.87)),
      0.018,
      0.003,
    );
    ball(gill, gold, rib(0.89), 0.032);
  }
}
function projector(c) {
  const { body, group, disc, ring, rod, beam, light, paint } = c;
  const rack = group(body, 'rack');
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    disc(body, black, point(0.91, a, 0.056), 0.093, 0.108, 0.051, 6);
    rod(body, i % 2 ? garnet : light, point(0.91, a, 0.071), point(0.91, a, 0.214), 0.027, 0.006);
    const tine = group(rack, 'tine' + i, [0, 0, 0], [0, a, 0]);
    beam(tine, black, [0, 0, 0.91], [0, 0.18, 0.79], 0.066, 0.125);
    beam(tine, edge, [0, 0.171, 0.79], [0, 0.191, 0.498], 0.017, 0.068);
    beam(tine, light, [0, 0.145, 0.801], [0, 0.174, 0.462], 0.013, 0.029);
    ring(tine, paint, [0, 0, 0], 0.919, 0.018, [Math.PI / 2, 0, 0], 0.84, 9);
    ring(tine, light, [0, 0, 0], 0.907, 0.008, [Math.PI / 2, 0, 0], 0.44, 6);
    const slug = group(tine, 'slug' + i);
    rod(slug, iron, point(0.659, 0, 0.18), point(0.52, 0, 0.44), 0.065, 0.012, 4);
    rod(slug, frost, point(0.69, 0, 0.218), point(0.526, 0, 0.432), 0.008, 0.003, 4);
  }
}
function rig(u) {
  const key = u.faction + u.team;
  if (!rigCache.has(key)) {
    const c = craft(u.team, false);
    ({ human: crane, shell: nursery, array: projector })[u.faction](c);
    rigCache.set(key, c.finish());
  }
  const root = rigCache.get(key).clone(),
    parts = {};
  root.traverse((g) => {
    if (g.name && g.isGroup) parts[g.name] = g;
  });
  return { root, parts };
}

// Choose a build front in site space. Humans assemble stories and outer
// panels, shells accrete along a spiral, array anchors fill opposing sectors.
function layer(faction, x, y, z) {
  const a = Math.atan2(z, x),
    r = Math.min(1, Math.hypot(x, z));
  if (faction === 'shell') return y * 0.79 + 0.09 * (1 + Math.sin(a * 3 - 4.3 * y)) + r * 0.03;
  if (faction === 'array') return y * 0.69 + 0.19 * (1 - r) + 0.06 * (1 + Math.cos(6 * a + y * 4));
  const step = Math.floor(y * 7);
  return step * 0.119 + r * 0.071 + 0.024 * (1 + Math.sin(4 * a)) + 0.108 * y;
}
function sliced(root, body, faction, r) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert(),
    entries = [],
    v = new V();
  let top = 0.1;
  body.traverse((m) => {
    if (!m.isMesh || !m.geometry.attributes.position) return;
    const geometry = m.geometry,
      transform = new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld);
    geometry.boundingBox || geometry.computeBoundingBox();
    top = Math.max(top, geometry.boundingBox.clone().applyMatrix4(transform).max.y);
    entries.push({ m, geometry, transform });
  });
  for (const item of entries) {
    const { m, geometry: g, transform: mat } = item;
    const positions = g.attributes.position,
      index = g.index?.array;
    const n = index?.length ?? positions.count;
    const order = positions.count > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    const split = new T.BufferGeometry();
    // The template retains ownership of all vertex data. Geometry groups
    // can differ per material on the baked near models.
    for (const [name, attr] of Object.entries(g.attributes)) split.setAttribute(name, attr);
    split.boundingBox = g.boundingBox;
    split.boundingSphere = g.boundingSphere;
    const groups =
      Array.isArray(m.material) && g.groups.length
        ? g.groups
        : [{ start: 0, count: n, materialIndex: 0 }];
    const cuts = [];
    for (const group of groups) {
      const { start, count, materialIndex } = group;
      const limit = start + count;
      const rank = new Uint8Array(count / 3),
        offset = new Uint32Array(STEPS + 1);
      for (let j = start, k = 0; j < limit; j += 3, k++) {
        const a = index ? index[j] : j,
          b = index ? index[j + 1] : j + 1,
          c = index ? index[j + 2] : j + 2;
        v.set(
          positions.getX(a) + positions.getX(b) + positions.getX(c),
          positions.getY(a) + positions.getY(b) + positions.getY(c),
          positions.getZ(a) + positions.getZ(b) + positions.getZ(c),
        )
          .multiplyScalar(1 / 3)
          .applyMatrix4(mat);
        const phase = layer(faction, v.x / r, clamp(v.y / top), v.z / r);
        const bin = Math.floor(clamp(phase) * (STEPS - 1));
        rank[k] = bin;
        offset[bin + 1] += 3;
      }
      for (let i = 1; i <= STEPS; i++) offset[i] += offset[i - 1];
      const cursor = offset.slice();
      for (let j = start, k = 0; j < limit; j += 3, k++) {
        const at = start + cursor[rank[k]];
        cursor[rank[k]] += 3;
        order[at] = index ? index[j] : j;
        order[at + 1] = index ? index[j + 1] : j + 1;
        order[at + 2] = index ? index[j + 2] : j + 2;
      }
      split.addGroup(start, count, materialIndex);
      cuts.push(offset);
    }
    split.setIndex(new T.BufferAttribute(order, 1));
    item.cuts = cuts;
    m.geometry = split;
  }
  function reveal(p) {
    const index = Math.min(STEPS, Math.floor(STEPS * clamp((p - 0.053) / 0.909)));
    for (const { m, cuts } of entries) {
      const g = m.geometry;
      if (Array.isArray(m.material))
        for (let j = 0; j < cuts.length; j++) g.groups[j].count = cuts[j][index];
      else g.setDrawRange(0, cuts[0][index]);
    }
  }
  function release() {
    for (const { m, geometry } of entries) {
      const split = m.geometry;
      m.geometry = geometry;
      split.attributes = {};
      split.dispose();
    }
  }
  return { reveal, release, top };
}

function siteOf(a, u) {
  const r = (large(u) ? 1.5 : 0.5) * (a.exhibit ? Math.max(1, a.scale / 0.73) : 1);
  const cut = sliced(a.root, a.body, u.faction, r);
  const { root, parts: b } = rig(u);
  a.root.add(root);
  root.scale.setScalar(r);
  const top = cut.top / r;
  const colour = { human: 0xffbc69, shell: 0xee7951, array: 0xb291ff }[u.faction];
  const shaft = new T.BufferGeometry().setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(3 * 2 * 20), 3),
  );
  const rays = new T.LineSegments(
    shaft,
    new T.LineBasicMaterial({
      color: colour,
      transparent: true,
      opacity: 0.81,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  rays.frustumCulled = false;
  root.add(rays);
  const particles = new T.BufferGeometry().setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(3 * 40), 3),
  );
  const motes = new T.Points(
    particles,
    new T.PointsMaterial({
      color: colour,
      transparent: true,
      opacity: 0.86,
      size: 0.049 * r,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  motes.frustumCulled = false;
  root.add(motes);
  function update(t, p, worker, working) {
    cut.reveal(p);
    for (const light of a.lights ?? []) light.visible = false;
    const deploy = ease(clamp(p * 11)) * ease(clamp((1 - p) * 12));
    const lift = 0.13 + top * clamp((p - 0.072) * 1.137);
    const phase = t * tau * 0.42 + u.id;
    let n = 0;
    const ray = (start, end) => {
      shaft.attributes.position.setXYZ(n++, ...start);
      shaft.attributes.position.setXYZ(n++, ...end);
    };
    const tip = point(0.652, phase, lift);
    if (u.faction === 'human') {
      for (const s of sides) {
        const h = 0.03 + lift * deploy + 0.19;
        b['rail' + s].scale.y = h;
        b['boom' + s].position.y = h + 0.087;
        const angle = 0.71 + 0.657 * Math.sin(phase * 0.48 + s * 1.78);
        b['jib' + s].rotation.y = angle;
        b['panel' + s].position.y = -0.208 - 0.139 * Math.cos(phase * 0.96);
        b['panel' + s].visible = working;
        if (working) {
          const x = s * (0.85 - 0.644 * Math.sin(angle)),
            z = s * (0.72 - 0.644 * Math.cos(angle));
          ray([x, h + 0.026, z], [x, lift - 0.079, z]);
          if (s === 1) {
            tip[0] = x;
            tip[2] = z;
          }
        }
      }
    } else if (u.faction === 'shell') {
      for (let i = 0; i < 7; i++) {
        const g = b['gill' + i];
        g.scale.y = (0.15 + lift * 0.963) * deploy;
        g.rotation.x = 0.093 * Math.sin(phase * 0.71 + i * 1.13) - 0.07;
        g.rotation.y = 0.49 * p;
        b['bud' + i].rotation.y = (tau * i) / 7 + 0.25 * p;
      }
    } else {
      b.rack.position.y = lift + 0.092;
      b.rack.rotation.y = phase * 0.34;
      for (let i = 0; i < 6; i++) {
        const fall = (t * 0.54 + i * 0.17) % 1;
        const slug = b['slug' + i];
        slug.position.y = 0.42 * (1 - ease(fall)) - 0.25;
        slug.rotation.y = 0.51 * (1 - ease(fall));
        if (working)
          ray(
            point(0.91, (tau * i) / 6, 0.17),
            point(0.905, (tau * i) / 6 - b.rack.rotation.y, lift + 0.086),
          );
      }
    }
    if (worker && working) {
      const dx = (worker.x - u.x) / r,
        dz = (worker.y - u.y) / r;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      const head = [
        dx * (1 - 0.41 / r / d),
        ((worker.ground ?? a.root.position.y) - a.root.position.y + 0.36) / r,
        dz * (1 - 0.41 / r / d),
      ];
      const end = [(dx * 0.78) / d, Math.min(lift, top * 0.86), (dz * 0.78) / d];
      if (u.faction === 'human') {
        const elbow = [head[0] * 0.81, Math.max(head[1], end[1]) + 0.16, head[2] * 0.81];
        ray(head, elbow);
        ray(elbow, end);
      } else {
        ray(head, end);
        if (u.faction === 'array')
          for (const s of sides) ray(head, [end[0] + 0.087 * s, end[1] + 0.138, end[2] - 0.087 * s]);
      }
    }
    for (let i = 0; i < 40; i++) {
      const f = (t * (u.faction === 'human' ? 2.13 : 0.786) + i * 0.317) % 1;
      const a = i * 32.825;
      const pos =
        u.faction === 'human'
          ? [
              tip[0] + f * Math.cos(a) * 0.279,
              Math.max(0, lift + 0.263 * f - 0.503 * f * f),
              tip[2] + f * Math.sin(a) * 0.279,
            ]
          : point(
              0.787 + 0.083 * Math.sin(a),
              a + phase * 0.64,
              lift * (1 - f) + 0.21 * Math.sin(f * Math.PI),
            );
      particles.attributes.position.setXYZ(i, ...pos);
    }
    shaft.setDrawRange(0, n);
    shaft.attributes.position.needsUpdate = particles.attributes.position.needsUpdate = true;
    rays.visible = working;
    motes.visible = working;
    root.visible = p < 0.994;
    root.position.y = -0.52 * (1 - deploy) * (1 + top);
  }
  function dispose() {
    cut.release();
    root.removeFromParent();
    shaft.dispose();
    particles.dispose();
    rays.material.dispose();
    motes.material.dispose();
    for (const light of a.lights ?? []) light.visible = true;
  }
  return { update, dispose };
}
export function construct(a, ratio, sample) {
  const { u, prior } = a.motion;
  const remaining = mix(prior.build || 0, u.build || 0, ratio);
  if (remaining > 0) {
    const total = u.duration || prior.duration || 150;
    const progress = clamp(1 - remaining / total);
    const working = !!(u.builder || u.growing || a.exhibit);
    a.site ??= siteOf(a, u);
    a.site.update(working ? sample.time : 0, progress, a.builder, working);
  } else if (a.site) {
    a.site.dispose();
    a.site = null;
  }
}
