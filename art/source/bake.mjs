import { gothic } from './gothic.js';
import { guard } from './guard.js';
import { truck } from './truck.js';
import { drone } from './drone.js';
import { pose, skeleton } from './pose.js';
import { workshop } from './workshop.js';
import { Document, NodeIO } from '@gltf-transform/core';
import validator from 'gltf-validator';
import { readFileSync, writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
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
  const res = 640,
    samples = 64;
  const X = new Float32Array(count),
    Y = X.slice(),
    Z = X.slice(),
    light = X.slice(),
    total = X.slice();
  let radius = 0;
  for (let i = 0; i < pos.length; i += 3)
    radius = Math.max(radius, Math.hypot(pos[i], pos[i + 1], pos[i + 2]));
  const scale = (res / 2 - 3) / radius,
    depth = new Float32Array(res * res);
  for (let j = 0; j < samples; j++) {
    const dir = new Vector3().setFromSphericalCoords(
      1,
      Math.acos(1 - ((j + 0.5) * 2) / samples),
      j * 2.39996323,
    );
    const right = new Vector3(dir.z, 0, -dir.x).normalize(),
      up = new Vector3().crossVectors(dir, right);
    depth.fill(-Infinity);
    const v = new Vector3();
    for (let i = 0; i < count; i++) {
      v.fromArray(pos, 3 * i).multiplyScalar(scale);
      X[i] = v.dot(right) + res / 2;
      Y[i] = v.dot(up) + res / 2;
      Z[i] = v.dot(dir);
    }
    for (let i = 0; i < count; i += 3) {
      const x = X[i],
        y = Y[i],
        z = Z[i],
        ax = X[i + 1] - x,
        ay = Y[i + 1] - y,
        bx = X[i + 2] - x,
        by = Y[i + 2] - y;
      const area = ax * by - ay * bx;
      if (Math.abs(area) < 1e-7) continue;
      const left = Math.ceil(Math.min(x, X[i + 1], X[i + 2])),
        right = Math.max(x, X[i + 1], X[i + 2]);
      const bottom = Math.ceil(Math.min(y, Y[i + 1], Y[i + 2])),
        top = Math.max(y, Y[i + 1], Y[i + 2]);
      for (let b = bottom; b <= top; b++)
        for (let a = left; a <= right; a++) {
          const u = ((a - x) * by - (b - y) * bx) / area,
            w = ((b - y) * ax - (a - x) * ay) / area;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const k = b * res + a;
          depth[k] = Math.max(depth[k], z + u * (Z[i + 1] - z) + w * (Z[i + 2] - z));
        }
    }
    for (let i = 0; i < count; i++) {
      const weight = v.fromArray(normal, i * 3).dot(dir);
      if (weight <= 0) continue;
      total[i] += weight;
      const k = Math.round(Y[i]) * res + Math.round(X[i]);
      if (depth[k] < Z[i] + 0.94 / weight) light[i] += weight;
    }
  }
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
