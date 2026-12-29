import { gothic } from '../art/source/gothic.js';
import { guard } from '../art/source/guard.js';
import { drone } from '../art/source/drone.js';
import { truck } from '../art/source/truck.js';
import { workshop } from '../art/source/workshop.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { lander } from '../art/source/lander.js';
import { rover } from '../art/source/rover.js';
import { geometry } from '../art/source/mesh.js';
import { finishes } from '../art/source/tooling.js';

// Compare the independently loadable GLBs to the same parts used in the arena.
for (const [id, build] of [
  ['gothic', gothic],
  ['lander', lander],
  ['workshop', workshop],
  ['rover', rover],
  ['guard', guard],
  ['drone', drone],
  ['truck', truck],
]) {
  test(id + ' has matching geometry, baked shadows and PBR channels', async () => {
    const path = 'art/models/' + id;
    const parts = build(),
      ao = readFileSync(path + '.ao');
    const root = (await new NodeIO().read(path + '.glb')).getRoot();
    const nodes = root.listNodes().filter((n) => n.getMesh());
    if (id === 'guard') {
      assert.deepEqual(
        root.listAnimations().map((c) => c.getName()),
        ['Idle', 'Run', 'Fire'],
      );
      assert.deepEqual(
        nodes[0]
          .getSkin()
          .listJoints()
          .map((j) => j.getName()),
        parts[0].bones.map((b) => b.name),
      );
    }
    assert.deepEqual(
      nodes.map((n) => n.getName()),
      parts.map((p) => p.name),
    );
    for (const texture of root.listTextures()) {
      assert.deepEqual(
        Buffer.from(texture.getImage()),
        readFileSync('art/materials/alloy-' + texture.getName() + '.jpg'),
      );
    }
    let offset = 0;
    for (const [i, p] of parts.entries()) {
      const end = offset + p.vertices.length / 3;
      const g = geometry(p, 0, ao.subarray(offset, end)),
        node = nodes[i];
      assert.deepEqual(node.getTranslation(), p.pivot ?? [0, 0, 0]);
      const prim = node.getMesh().listPrimitives();
      assert.equal(prim.length, g.groups.length);
      for (const [j, { start, count, materialIndex }] of g.groups.entries()) {
        const m = prim[j].getMaterial();
        assert.equal(m.getName(), finishes[materialIndex][0]);
        assert.deepEqual(prim[j].getIndices().getArray(), g.index.array.slice(start, start + count));
        if (!finishes[materialIndex][3]) {
          assert.ok(m.getBaseColorTexture() && m.getNormalTexture() && m.getMetallicRoughnessTexture());
          assert.equal(m.getOcclusionTexture(), m.getMetallicRoughnessTexture());
        }
      }
      for (const [name, semantic] of [
        ['position', 'POSITION'],
        ['normal', 'NORMAL'],
        ['color', 'COLOR_0'],
        ['uv', 'TEXCOORD_0'],
        ...(p.bones
          ? [
              ['skinIndex', 'JOINTS_0'],
              ['skinWeight', 'WEIGHTS_0'],
            ]
          : []),
      ]) {
        assert.deepEqual(prim[0].getAttribute(semantic).getArray(), g.attributes[name].array);
      }
      offset = end;
    }
    assert.equal(offset, ao.length);
  });
}
