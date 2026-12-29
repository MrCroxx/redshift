import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ordnance } from '../web/ordnance.js';
import { barragePath } from '../web/damage.js';
import { flightTicks } from '../web/weapon.js';

const a = new T.Vector3(1, 0.4, 2),
  b = new T.Vector3(6, 0.2, 2);
function emit(faction, k, jump) {
  const scene = new T.Scene(),
    fx = ordnance(scene);
  const shot = { faction, k, source: 3, team: 0, tick: 10, salvo: 6, x: a.x, y: a.z, bx: b.x, by: b.z };
  shot.hitTick = shot.tick + flightTicks(shot);
  const path = faction === 'shell' && k !== 11 ? barragePath(shot, a, b) : null;
  fx.emit(shot, a.clone(), b.clone(), path, 1, jump);
  const batch = (type) => scene.children.find((m) => m.geometry.type === type);
  return {
    scene,
    fx,
    shot,
    path,
    cloud: batch('SphereGeometry'),
    rays: batch('CylinderGeometry'),
    tips: batch('ConeGeometry'),
  };
}
function anchor(mesh, n, end) {
  const m = new T.Matrix4();
  mesh.getMatrixAt(n, m);
  return new T.Vector3(0, end ? 0.5 : -0.5, 0).applyMatrix4(m);
}
test('a released round travels independently of the recoiling carriage and a beam stays anchored', () => {
  const { fx, rays, tips, cloud, scene } = emit('human', 9);
  fx.draw(1.05, () => {
    throw new Error('projectile followed its moving launcher');
  });
  assert.equal(tips.count, 1);
  assert.equal(cloud.count, 1);
  assert(anchor(tips, 0, true).distanceTo(a.clone().lerp(b, 0.5)) < 1e-5);
  assert(anchor(rays, 0, false).x > 2.8);
  fx.draw(1.3);
  assert(!scene.children.some((m) => m.visible));
  const beam = emit('array', 13);
  const joint = a.clone().add(new T.Vector3(0.083, 0.044, 0.13));
  beam.fx.draw(1.067, (s) => {
    assert.equal(s, beam.shot);
    return joint;
  });
  assert(anchor(beam.rays, 0, false).distanceTo(joint) < 1e-5);
  assert(anchor(beam.rays, 0, true).distanceTo(b) < 1e-5);
});
test('the wet jet follows the lift and leaves only droplets after impact', () => {
  const { fx, scene, rays, path, cloud } = emit('shell', 6);
  const mesh = scene.children.find((m) => !m.isInstancedMesh);
  fx.draw(1.15);
  assert(mesh.visible);
  assert(!rays.visible);
  assert(mesh.geometry.drawRange.count > 0);
  const last = mesh.geometry.index.getX(mesh.geometry.drawRange.count - 1);
  const head = new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, last);
  assert(head.distanceTo(path.getPoint(0.5)) < 1e-5);
  assert(mesh.geometry.attributes.normal.array.every(Number.isFinite));
  fx.draw(1.44);
  assert(!mesh.visible && cloud.visible);
  fx.reset();
  assert(!scene.children.some((m) => m.visible));
});

test('the pressure front touches the target when the valves close and dissipates without a beam', () => {
  const melee = emit('shell', 11);
  const sheet = melee.scene.getObjectByName('Shell pressure front');
  assert.equal(melee.shot.tick, melee.shot.hitTick);
  melee.fx.draw(0.99);
  assert(!sheet.visible);
  melee.fx.draw(1);
  assert(sheet.visible);
  const geo = sheet.geometry;
  const point = new T.Vector3();
  const reaches = (target) => {
    for (let i = 0; i < geo.drawRange.count; i++) {
      point.fromBufferAttribute(geo.attributes.position, geo.index.getX(i));
      if (point.distanceTo(target) < 1e-5) return true;
    }
    return false;
  };
  assert(reaches(b));
  assert(!melee.rays.visible && !melee.cloud.visible);
  melee.fx.draw(1.114);
  assert(sheet.visible && !melee.rays.visible && !reaches(b));
  assert(geo.attributes.position.array.every(Number.isFinite));
  assert(geo.attributes.color.array.every(Number.isFinite));
  melee.fx.draw(1.36);
  assert(!melee.scene.children.some((m) => m.visible));
});

test('chain fire connects precisely the two resolved victims and cannot jump without a second hit', () => {
  const jump = new T.Vector3(7.1, 0.55, 3.85);
  const direct = emit('array', 28),
    chain = emit('array', 28, jump);
  direct.fx.draw(1.04);
  chain.fx.draw(1.04);
  assert(chain.rays.count > direct.rays.count);
  assert(anchor(chain.rays, direct.rays.count, false).distanceTo(b) < 1e-5);
  assert(anchor(chain.rays, chain.rays.count - 1, true).distanceTo(jump) < 1e-5);
  chain.fx.draw(1.22);
  assert(!chain.rays.visible);
});

test('scythe chips stay at contact and the two resin weapons have different impacts', () => {
  const scythe = emit('shell', 25);
  assert.equal(scythe.shot.tick, scythe.shot.hitTick);
  scythe.fx.draw(1.05);
  assert(!scythe.rays.visible && scythe.tips.visible);
  for (let i = 0; i < scythe.tips.count; i++) assert(anchor(scythe.tips, i, true).distanceTo(b) < 0.5);
  const burst = emit('shell', 26),
    trap = emit('shell', 30);
  for (const e of [burst, trap]) {
    e.fx.draw(1.37);
    assert(e.cloud.visible && !e.rays.visible);
  }
  assert(burst.cloud.count > trap.cloud.count);
});
