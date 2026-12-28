import { writeFileSync } from 'node:fs';
import { Matrix3, Vector3 } from 'three';
import { foundry } from '../../web/expedition/foundry.js';
import { ambientLight } from './occlusion.js';
import { catalogText } from '../../lexicon.js';
import { buildBody, joints, special, animate } from '../../web/expedition/rig.js';
import { displayUnit } from '../../web/expedition/specimen.js';
import { advanceMotion, sampleMotion } from '../../web/kinematics.js';

function bake(u, high) {
  const body = special(u) ? buildBody(u, high) : foundry(u, high);
  const motion = advanceMotion(null, u, 0);
  const actor = { body, motion, custom: joints(body), root: body, lights: [], scale: 1 };
  if (special(u)) animate(actor, sampleMotion(motion, 0), () => 0);
  body.updateMatrixWorld(true);
  const pos = [],
    normal = [],
    index = [],
    skins = [];
  const point = new Vector3(),
    basis = new Matrix3();
  body.traverse((m) => {
    if (!m.isMesh) return;
    const { position: p, normal: n } = m.geometry.attributes;
    const first = pos.length / 3;
    basis.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      skins.push(m.geometry.attributes.finish.getW(i) > 0);
      point.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(pos, pos.length);
      point.fromBufferAttribute(n, i).applyNormalMatrix(basis).toArray(normal, normal.length);
    }
    for (const i of m.geometry.index.array) index.push(i + first);
  });
  const { light, total, reverse } = ambientLight(
    new Float32Array(pos),
    new Float32Array(normal),
    index,
    high ? 384 : 216,
    high ? 48 : 24,
  );
  // Four bits of visibility are enough after interpolation. Each model
  // owns an integral number of bytes so only the active roster is decoded.
  const packed = Buffer.alloc(Math.ceil(light.length / 2));
  for (let i = 0; i < light.length; i++) {
    const exposure = Math.min(1, Math.max(light[i], skins[i] ? reverse[i] : 0) / (total[i] || 1));
    packed[i >> 1] |= Math.round(15 * Math.sqrt(exposure)) << ((i % 2) * 4);
  }
  return { packed, count: light.length };
}

const chunks = [],
  ranges = {};
let size = 0;
for (const [faction, kinds] of Object.entries(catalogText))
  for (const kind of Object.keys(kinds)) {
    const u = displayUnit(0, faction, kind);
    for (const high of [false, true]) {
      const { packed, count } = bake(u, high);
      ranges[faction + '/' + kind + '/' + Number(high)] = [size, count];
      chunks.push(packed);
      size += packed.length;
    }
  }
writeFileSync(
  'art/models/expedition.ao',
  Buffer.concat([Buffer.from(JSON.stringify(ranges) + '\n'), ...chunks]),
);
console.log(Object.keys(ranges).length + ' poses, ' + size + ' bytes of ambient visibility');
