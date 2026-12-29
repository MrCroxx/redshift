import * as T from 'three';
import { airfield } from '../roster.js';
import castAO from '../art/models/expedition.ao';
import { fieldScale } from './footprint.js';
import { foundry } from './expedition/foundry.js';
import { defenceCupola } from './expedition/human.js';
import { special, buildBody, joints } from './expedition/rig.js';
import { emitter } from './pulse.js';
import { mechanism } from './motion.js';
import { detailed, infantry } from './pbr.js';
import { model } from './models.js';

// Read the per-vertex visibility for each production mesh once, before
// instancing. Team paint, emissive pixels and the vertex order survive.
const end = castAO.indexOf(10);
const exposure = JSON.parse(new TextDecoder().decode(castAO.subarray(0, end)));
function shade(body, u, high) {
  const [start, n] = exposure[(u.faction ?? 'human') + '/' + u.kind + '/' + Number(high)];
  let i = 0;
  body.traverse((m) => {
    if (!m.isMesh) return;
    const { color, finish } = m.geometry.attributes;
    for (let j = 0; j < color.count; j++, i++) {
      if (finish.getZ(j) > 0) continue;
      const v = ((castAO[end + 1 + start + (i >> 1)] >> ((i % 2) * 4)) & 15) / 15;
      const shade = 0.135 + 0.865 * v ** 1.33;
      color.setXYZ(j, color.getX(j) * shade, color.getY(j) * shade, color.getZ(j) * shade);
    }
  });
  if (i !== n) throw Error('Refresh expedition.ao for ' + u.faction + '/' + u.kind);
}

// One immutable geometry template per faction, team, unit and detail
// level. Articulated objects, skeletons and weapon effects stay per actor.
export function models(mat) {
  const cache = new Map();
  function prepare(u, high) {
    const k = u.kind,
      key = u.faction + '/' + k + '/' + u.team + '/' + high;
    if (!cache.has(key)) {
      const custom = special(u);
      const template = custom ? buildBody(u, high) : high ? detailed(k, u.team) : model(k, u.team, mat);
      if (custom) shade(template, u, high);
      else {
        const extra = foundry(u, high);
        shade(extra, u, high);
        if (k === 'guard' && high) {
          for (const [name, bone] of [
            ['visor', 'helmet'],
            ['collar', 'spine'],
          ]) {
            const plate = extra.getObjectByName(name);
            template.getObjectByName(bone).add(plate);
            plate.position.set(0, 0, 0);
          }
        } else template.add(extra);
      }
      if (!custom && k === 'hq') template.add(defenceCupola(u.team, high));
      cache.set(key, template);
    }
    return cache.get(key);
  }
  function create(u, high, exhibit = false) {
    const k = u.kind,
      custom = special(u),
      source = prepare(u, high);
    const body = !custom && high && k === 'guard' ? infantry(source) : source.clone(),
      pivot = custom
        ? body.getObjectByName('Turret') || body
        : high
          ? body.getObjectByName('Turret')
          : body.children[0],
      root = new T.Group();
    // Arena scale aligns the load-bearing hull with the simulation disk.
    const scale =
      !exhibit || k === 'factory' || airfield(k)
        ? fieldScale(u, high)
        : custom
          ? u.faction === 'shell'
            ? { tank: 0.918, bulwark: 0.914, guard: 0.936, hq: 0.945, drone: 0.888 }[k] || 1
            : u.faction === 'human' && k === 'listener'
              ? 0.834
              : 1
          : ({ tank: 0.718, truck: 0.77, drone: 0.91, hq: 0.84 }[k] ?? 1);
    body.scale.setScalar(scale);
    root.add(body);
    if (!exhibit && !custom && k === 'tank') {
      // Centre the trunnion over the tracks. With a rear-mounted pivot
      // the outer jaw otherwise sweeps outside the cell when aimed aft.
      pivot.position.z = -0.028;
      pivot.scale.z = 0.91;
    }
    // Facing comes from the physical exit chosen at groundbreaking.
    const dir = Math.PI / 2 - (u.face ?? Math.PI / 2);
    body.rotation.y = dir;
    return {
      source,
      body,
      exhibit,
      carriage: !custom && k === 'factory' ? body.getObjectByName('saddle') : null,
      scale,
      defence:
        !custom && k === 'hq'
          ? {
              turn: body.getObjectByName('Azimuth'),
              gun: body.getObjectByName('Breech'),
              port: body.getObjectByName('Port'),
            }
          : null,
      stature: !exhibit && u.faction === 'human' && k === 'hq' ? 1.32 : 1,
      root,
      pivot,
      lights: [],
      high,
      custom: custom ? joints(body) : null,
      rig: !custom && high ? mechanism(body) : null,
      pulse: !custom && k === 'tank' ? emitter(pivot, u.team) : null,
    };
  }

  return { create, prepare };
}

export function releaseActor(a) {
  a.root.removeFromParent();
  a.site?.dispose();
  a.pulse?.dispose();
  a.wear?.dispose();
  for (const light of a.lights) light.material.dispose();
  a.body.traverse((m) => {
    if (m.isSkinnedMesh) m.skeleton.dispose();
  });
}
