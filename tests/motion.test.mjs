import { gothic } from '../art/source/gothic.js';
import { aperture, hinge, jaw } from '../art/source/fork.js';
import { sprintStride } from '../art/source/pose.js';
import { emitter, releasePoint, demonstrate } from '../web/pulse.js';
import { model } from '../web/models.js';
import { guard } from '../art/source/guard.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { lander } from '../art/source/lander.js';
import { workshop } from '../art/source/workshop.js';
import { rover } from '../art/source/rover.js';
import { geometry } from '../art/source/mesh.js';
import { assemble, mechanism, machinery, drive, pitch, march } from '../web/motion.js';
import { plumes } from '../web/plumes.js';

function rig(part) {
  const g = geometry(part),
    faces = g.index.count,
    model = assemble(part, g, []);
  const seen = new Uint8Array(faces);
  model.traverse((mesh) => {
    for (const i of mesh.geometry.index.array) seen[i]++;
    assert.equal(
      mesh.geometry.index.count,
      mesh.geometry.groups.reduce((n, g) => n + g.count, 0),
    );
  });
  assert.ok(
    seen.every((n) => n === 1),
    'every baked triangle must be drawn exactly once',
  );
  return model;
}

test('track shoes loop inside each bogie and steering is instance-local', () => {
  const [chassis, turret] = rover(),
    body = rig(chassis);
  body.add(rig(turret));
  const copy = body.clone();
  drive(copy, pitch * 0.25, 0);
  assert.deepEqual(copy.morphTargetInfluences, [0.25, 0.25]);
  drive(copy, 0, (pitch * 0.125) / 0.509);
  assert.deepEqual(copy.morphTargetInfluences, [0.375, 0.125]);
  assert.deepEqual(body.morphTargetInfluences, [0, 0]);
  const { attributes, morphAttributes } = body.geometry;
  for (const { name, start, end } of chassis.ranges) {
    const p = attributes.position.array,
      d = morphAttributes.position[name === 'left' ? 0 : 1].array;
    const stride = ((end - start) * 3) / 32;
    for (let i = start * 3; i < end * 3; i++) {
      const next = start * 3 + ((i - start * 3 + stride) % ((end - start) * 3));
      assert.ok(Math.abs(p[i] + d[i] - p[next]) < 1e-6);
    }
  }
  mechanism(copy).barrel.position.z = -0.13;
  assert.equal(mechanism(body).barrel.position.z, 0);
});
test('machinery pose is a pure function of the replay clock', () => {
  const hq = mechanism(rig(lander()[0])),
    factory = mechanism(rig(workshop()[0]));
  for (const part of [hq, factory]) machinery(part, 1);
  const sample = () => [
    hq.fan.rotation.y,
    hq.spindle.position.y,
    factory.port.position.z,
    factory.starboard.position.z,
  ];
  const first = sample();
  for (const part of [hq, factory]) machinery(part, 1.73);
  assert.notDeepEqual(sample(), first);
  for (const part of [hq, factory]) machinery(part, 1);
  assert.deepEqual(sample(), first);
});
test('dust, shell marks and smoke have bounded lifetimes and clear on perspective reset', () => {
  const scene = new T.Scene(),
    fx = plumes(scene, null, () => 0, null);
  let marks;
  const fake = {
    setRenderTarget() {},
    render(s) {
      marks = s.children[0].geometry.instanceCount;
    },
  };
  const counts = () => [marks, scene.children[0].geometry.instanceCount];
  fx.drive(8, 12, 0.1, true, 0.8);
  fx.hit(7, 13);
  fx.draw(fake, 0.1, 0);
  assert.equal(marks, 7);
  assert.ok(counts()[1] > 2);
  fx.clear();
  fx.draw(fake, 0, 0);
  assert.deepEqual(counts(), [0, 0]);
  fx.hit(2, 5, true);
  for (let i = 0; i < 180; i++) fx.draw(fake, 0.1, 0);
  assert.deepEqual(counts(), [0, 0]);
});

test('running keeps the supporting foot grounded and recoil is local to one skeleton', () => {
  const [part] = guard(),
    soldier = assemble(part, geometry(part), []);
  const other = cloneRig(soldier);
  const rest = mechanism(soldier),
    moving = mechanism(other);
  march(rest, 0, 0, 0, 0, 0);
  const base = rest.soldiers[0].rifle.position.z;
  for (let i = 0; i < 48; i++) {
    march(moving, i / 48, 1, i / 48, 0.32, 1);
    other.updateMatrixWorld(true);
    const footY = (s) => moving.soldiers[0]['boot' + s].getWorldPosition(new T.Vector3()).y;
    assert(Math.abs(footY(i < 24 ? -1 : 1) - 0.049) < 0.00001);
    assert(footY(i < 24 ? 1 : -1) >= 0.04899);
    assert(moving.soldiers[0].rifle.position.z < base);
    assert.equal(rest.soldiers[0].rifle.position.z, base);
  }
});

test('fork emitter stays centred through deployment, discharge and turret yaw at both LODs', () => {
  const [chassis, turret] = gothic(),
    high = rig(chassis);
  high.add(rig(turret));
  for (const source of [high, model('tank', 0, new T.MeshBasicMaterial())]) {
    const body = source.clone(),
      head = body.getObjectByName('Turret');
    const device = emitter(head);
    const jaws = ['jawL', 'jawR'].map((k) => head.getObjectByName(k));
    const mounts = jaws.map((_, i) =>
      new T.Vector3((i ? 1 : -1) * hinge[0], hinge[1], hinge[2]).sub(head.position),
    );
    const tips = jaws.map((_, i) =>
      new T.Vector3((i ? 1 : -1) * jaw(1).x, aperture[1], aperture[2]).sub(head.position),
    );
    const gap = () => jaws[1].localToWorld(tips[1].clone()).distanceTo(jaws[0].localToWorld(tips[0].clone()));
    const rest = gap();
    device.pose(1, 0, 0);
    const wide = gap();
    assert(wide > rest);
    device.pose(1, 1, 0);
    assert(gap() > wide);
    head.rotation.y = 1.41;
    body.rotation.z = 0.15;
    body.scale.setScalar(0.718);
    for (const [i, m] of jaws.entries()) {
      assert(m.localToWorld(mounts[i].clone()).distanceTo(head.localToWorld(mounts[i].clone())) < 1e-6);
    }
    const centre = head.worldToLocal(releasePoint(head)).add(head.position);
    assert(centre.distanceTo(new T.Vector3(...aperture)) < 1e-6);
    device.pose(0, 0, 1);
    assert(gap() > 0 && gap() < rest * 0.718);
    assert.equal(source.getObjectByName('jawL').rotation.y, 0);
    device.dispose();
  }
});

test('a sprinting guard plants each boot at ground speed and clears both feet in flight', () => {
  const [part] = guard();
  const soldier = assemble(part, geometry(part), []);
  const rig = mechanism(soldier);
  const foot = (s) => rig.soldiers[0]['boot' + s].getWorldPosition(new T.Vector3());
  const planted = {};
  let flying = 0;
  for (let i = 0; i < 100; i++) {
    const phase = i / 100;
    soldier.position.z = phase * sprintStride;
    march(rig, phase, 1, 0, 0, 0, true);
    soldier.updateMatrixWorld(true);
    for (const s of [-1, 1]) {
      const boot = foot(s);
      assert(boot.y >= 0.04899);
      if ((phase + (s > 0 ? 0.5 : 0)) % 1 < 0.22) {
        planted[s] ??= boot.z;
        assert(Math.abs(boot.z - planted[s]) < 1e-6);
        assert(Math.abs(boot.y - 0.049) < 1e-6);
      }
    }
    if (foot(-1).y > 0.051 && foot(1).y > 0.051) flying++;
  }
  assert(flying > 10);
});

test('inspection turret stops to discharge and returns exactly to its neutral pose', () => {
  const body = model('tank', 0, new T.MeshStandardMaterial());
  const turret = body.getObjectByName('Turret');
  const device = emitter(turret, 1, true);
  demonstrate(device, 0);
  const start = releasePoint(turret);
  demonstrate(device, 1.25);
  const ready = releasePoint(turret);
  const jaw = turret.getObjectByName('jawL');
  const open = jaw.rotation.y;
  demonstrate(device, 1.26);
  assert(ready.distanceTo(start) > 0.3);
  assert(ready.distanceTo(releasePoint(turret)) < 1e-6);
  assert(Math.abs(jaw.rotation.y - open) < 0.0001);
  demonstrate(device, 1.34);
  assert(turret.rotation.x < -0.012);
  demonstrate(device, 2.5);
  assert(releasePoint(turret).distanceTo(start) < 1e-6);
  device.dispose();
});
