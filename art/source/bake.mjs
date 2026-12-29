import { gothic } from './gothic.js';
import { guard } from './guard.js';
import { truck } from './truck.js';
import { drone } from './drone.js';
import { pose, skeleton } from './pose.js';
import { workshop } from './workshop.js';
import { Document, NodeIO } from '@gltf-transform/core';
import validator from 'gltf-validator';
import { readFileSync, writeFileSync } from 'node:fs';
import { ambientLight } from './occlusion.js';
import { finishes } from './tooling.js';
import { geometry } from './mesh.js';
import { lander } from './lander.js';
import { rover } from './rover.js';

// Sample the visible hemisphere of every corner against software depth maps.
// One shared bake across rigid parts captures the shadow under the turret.
function occlusion(parts) {
  const mesh = parts.map((p) => {
    const g = geometry(p);
    if (p.pivot) g.translate(...p.pivot);
    return g;
  });
  const join = (name) => Float32Array.from(mesh.flatMap((g) => Array.from(g.attributes[name].array)));
  const pos = join('position'),
    normal = join('normal'),
    count = pos.length / 3;
  const { light, total, scale } = ambientLight(pos, normal);
  const values = new Uint8Array(count);
  let offset = 0;
  for (const p of parts)
    for (const slot of p.slots)
      for (let j = 0; j < 3; j++) {
        const i = offset++,
          ground = p.name === 'Surveyor' ? 1 : Math.min(1, 0.62 + pos[3 * i + 1] * scale * 0.025);
        values[i] = finishes[slot][3]
          ? 255
          : Math.round(255 * ground * (0.19 + 0.81 * Math.sqrt(light[i] / (total[i] || 1))));
      }
  return values;
}

async function exportModel(id, parts) {
  const ao = occlusion(parts),
    base = 'art/models/' + id;
  writeFileSync(base + '.ao', ao);
  const doc = new Document(),
    buffer = doc.createBuffer(),
    scene = doc.createScene(id);
  doc.getRoot().setDefaultScene(scene);
  const texture = (channel) =>
    doc
      .createTexture(channel)
      .setImage(readFileSync('art/materials/alloy-' + channel + '.jpg'))
      .setMimeType('image/jpeg');
  const albedo = texture('albedo'),
    normal = texture('normal'),
    orm = texture('orm');
  const materials = finishes.map(([name, metal, rough, emission]) => {
    const m = doc.createMaterial(name).setMetallicFactor(metal).setRoughnessFactor(rough);
    if (emission) return m.setEmissiveFactor(emission);
    return m
      .setBaseColorTexture(albedo)
      .setNormalTexture(normal)
      .setOcclusionTexture(orm)
      .setMetallicRoughnessTexture(orm);
  });
  const acc = (array, type) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  let offset = 0,
    parent;
  for (const p of parts) {
    const end = offset + p.vertices.length / 3,
      g = geometry(p, 0, ao.subarray(offset, end));
    offset = end;
    g.computeTangents();
    const mesh = doc.createMesh(p.name),
      node = doc.createNode(p.name).setMesh(mesh);
    if (p.pivot) node.setTranslation(p.pivot);
    (parent || scene).addChild(node);
    parent ??= node;
    const attrs = {};
    for (const [key, semantic] of Object.entries({
      position: 'POSITION',
      normal: 'NORMAL',
      color: 'COLOR_0',
      uv: 'TEXCOORD_0',
      tangent: 'TANGENT',
    })) {
      const a = g.attributes[key];
      attrs[semantic] = acc(a.array, 'VEC' + a.itemSize);
    }
    if (p.bones) {
      const rig = skeleton(p, g, []).skeleton;
      const nodes = new Map();
      const skin = doc.createSkin('Exosuit');
      const ibm = Float32Array.from(rig.boneInverses.flatMap((m) => m.toArray()));
      skin.setInverseBindMatrices(acc(ibm, 'MAT4'));
      for (const b of rig.bones) {
        const n = doc.createNode(b.name).setTranslation(b.position.toArray());
        nodes.set(b, n);
        (nodes.get(b.parent) || scene).addChild(n);
        skin.addJoint(n);
      }
      skin.setSkeleton(nodes.get(rig.bones[0]));
      node.setSkin(skin);
      attrs.JOINTS_0 = acc(g.attributes.skinIndex.array, 'VEC4');
      attrs.WEIGHTS_0 = acc(g.attributes.skinWeight.array, 'VEC4');
      const joints = Object.fromEntries(rig.bones.map((b) => [b.name, b]));
      for (const clip of ['Idle', 'Run', 'Fire']) {
        const anim = doc.createAnimation(clip),
          seconds = { Idle: 4, Run: 0.48, Fire: 0.6 }[clip];
        const times = Float32Array.from({ length: 49 }, (_, i) => (seconds * i) / 48);
        const input = acc(times, 'SCALAR');
        const samples = Array.from(times, (time, i) => {
          pose(joints, {
            phase: i / 48,
            run: clip === 'Run' ? 1 : 0,
            time: clip === 'Idle' ? Math.sin((i * Math.PI) / 24) : 0,
            kick: clip === 'Fire' ? Math.max(0, 1 - Math.abs(i - 6) / 6) : 0,
          });
          return rig.bones.map((b) => [b.position.toArray(), b.quaternion.toArray()]);
        });
        for (const [k, b] of rig.bones.entries())
          for (const [j, path] of ['translation', 'rotation'].entries()) {
            const values = samples.map((sample) => sample[k][j]);
            if (values.every((v) => v.every((x, i) => Math.abs(x - values[0][i]) < 1e-7))) continue;
            const output = acc(Float32Array.from(values.flat()), j ? 'VEC4' : 'VEC3');
            const sampler = doc.createAnimationSampler().setInput(input).setOutput(output);
            anim
              .addSampler(sampler)
              .addChannel(
                doc
                  .createAnimationChannel()
                  .setTargetNode(nodes.get(b))
                  .setTargetPath(path)
                  .setSampler(sampler),
              );
          }
      }
    }
    for (const { start, count, materialIndex: i } of g.groups) {
      const prim = doc
        .createPrimitive()
        .setMaterial(materials[i])
        .setIndices(acc(g.index.array.slice(start, start + count), 'SCALAR'));
      for (const [name, a] of Object.entries(attrs)) prim.setAttribute(name, a);
      mesh.addPrimitive(prim);
    }
  }
  await new NodeIO().write(base + '.glb', doc);
  const { issues } = await validator.validateBytes(new Uint8Array(readFileSync(base + '.glb')));
  console.log(id, offset / 3, 'triangles,', issues.numErrors, 'errors,', issues.numWarnings, 'warnings');
  if (issues.numErrors || issues.numWarnings)
    throw Error(JSON.stringify(issues.messages.filter((m) => m.severity < 2).slice(0, 3)));
}
await exportModel('rover', rover());
await exportModel('lander', lander());
await exportModel('workshop', workshop());
await exportModel('guard', guard());
await exportModel('drone', drone());
await exportModel('truck', truck());

await exportModel('gothic', gothic());
