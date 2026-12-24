import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { impact, strike, weathering, weldSite } from '../web/damage.js';
import { toss } from '../web/fragment.js';
import { advanceMotion, sampleMotion } from '../web/kinematics.js';
import { mechanism, assemble, weld } from '../web/motion.js';
import { geometry } from '../art/source/mesh.js';
import { truck, elbow, torch } from '../art/source/truck.js';
import { model } from '../web/models.js';
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, a + ' differs from ' + b);
const vehicle = { id: 1, x: 7, y: 2, hp: 22, max: 210, kind: 'tank', face: 0, aim: 0 };
const base = { target: 1, x: 1, y: 2, bx: 7, by: 2, k: 6 };

test('simultaneous impacts, fatal shots and nearby siege blasts carry their own impulse', () => {
  const down = { ...vehicle, down: 1, hp: 42 };
  const side = { ...base, x: 7, y: -2 };
  const blast = { ...base, target: 7, bx: 7.7, by: 2, k: 8 };
  near(impact(vehicle, down, [base, side], 1).angle, Math.PI / 4);
  near(impact(vehicle, null, [side], 1).angle, 0);
  near(impact(vehicle, null, [blast], 1).angle, -Math.PI / 2);
  near(impact(vehicle, null, [side, { ...blast, bx: 10 }], 1).angle, 0);
  const hit = impact(vehicle, down, [side], 1);
  const m = advanceMotion(advanceMotion(null, vehicle, 0), down, 1, null, hit);
  assert.ok(m.failure.side > 0.99);
  const hit2 = impact(down, { ...down, hp: 9 }, [{ ...side, y: 8 }], 2);
  const after = advanceMotion(m, { ...down, hp: 9 }, 2, null, hit2);
  assert.ok(after.failure.side > 0.99);
  assert.ok(sampleMotion(after, 0.7).outage > 0.77);
});

test('local gouges follow a struck rigid part, stay limited and cool down independently', () => {
  const material = new T.MeshStandardMaterial();
  const body = new T.Group();
  const head = new T.Mesh(new T.BoxGeometry(0.6, 0.2, 0.5), material);
  head.name = 'Turret';
  body.add(head);
  const actor = { body, motion: { u: vehicle } };
  const wear = weathering(body);
  const shader = {
    uniforms: {},
    vertexShader: '#include <project_vertex>',
    fragmentShader: '#include <opaque_fragment>',
  };
  head.material.onBeforeCompile(shader);
  const { wounds, heat } = shader.uniforms;
  for (let i = 1; i <= 4; i++) {
    const pos = strike(actor, { ...base, tick: i }, new T.Vector3(0, 0, 3), new T.Vector3());
    near(pos.z, 0.25);
  }
  assert.deepEqual(
    actor.marks.map((m) => m.tick),
    [4, 3, 2],
  );
  assert.ok(actor.marks.every((m) => m.mount === 'Turret'));
  head.rotation.y = Math.PI / 2;
  body.position.set(6, 1, 4);
  wear.update(actor.marks, 0.4, 0.75, 0);
  near(wounds.value[0].x, 6.25);
  near(wounds.value[0].y, 1);
  near(wounds.value[0].z, 4);
  assert.ok(heat.value.x > heat.value.y && heat.value.y > heat.value.z);
  const debris = new T.Group();
  debris.attach(head);
  debris.position.x += 2;
  wear.update(actor.marks, 6, 1, 1);
  near(wounds.value[0].x, 8.25);
  assert.ok(heat.value.x < 0.00001);
  assert.notEqual(head.material, material);
  wear.dispose();
});

test('detached geometry lands on sloping ground once, independent of presentation rate', () => {
  const terrain = (x, z) => 0.17 * x - 0.12 * z;
  function sample(times) {
    const root = new T.Group(),
      carrier = new T.Group();
    root.position.set(12, terrain(12, 6), 6);
    root.add(carrier);
    carrier.position.set(-0.1, 0.5, 0.1);
    const mesh = new T.Mesh(new T.BoxGeometry(0.19, 0.22, 1.14));
    mesh.rotation.y = 1.2;
    carrier.add(mesh);
    const landings = [];
    const animate = toss(carrier, terrain, 1.1, 2.2, 3.1, 5.92, (p, when) => landings.push([p, when]));
    animate(0);
    near(carrier.position.y, 0.5);
    for (const t of times) animate(t);
    animate(2);
    animate(2);
    assert.equal(landings.length, 1);
    const [location, t] = landings[0];
    near(location.y, terrain(location.x, location.z));
    assert.ok(t > 0.3 && t < 1);
    const p = new T.Vector3();
    let gap = Infinity;
    const coords = mesh.geometry.attributes.position;
    for (let i = 0; i < coords.count; i++) {
      mesh.localToWorld(p.fromBufferAttribute(coords, i));
      gap = Math.min(gap, p.y - terrain(p.x, p.z));
    }
    near(gap, 0);
    return [carrier.position.toArray(), carrier.quaternion.toArray(), landings];
  }
  assert.deepEqual(sample([0.12, 0.85]), sample(Array.from({ length: 120 }, (_, i) => i / 60)));
});

test('service links share a hinge, reach the armour, and fold back exactly after interruption', () => {
  const [part] = truck();
  const body = assemble(part, geometry(part), []);
  const rig = mechanism(body);
  body.scale.setScalar(0.77);
  body.position.set(3, 0, 2);
  body.rotation.set(0.021, Math.PI / 2, 0.035, 'YXZ');
  const target = model('tank', 0, new T.MeshStandardMaterial());
  const root = new T.Group();
  root.position.set(4.4, 0, 2);
  root.add(target);
  target.scale.setScalar(0.718);
  const point = weldSite(target, { x: 3, y: 2 }, { x: 4.4, y: 2 }, 10);
  assert.ok(point.y > 0.1);
  const folded = body.localToWorld(new T.Vector3(...torch));
  for (const amount of [0, 0.12, 0.44, 0.87, 1, 0.41, 0]) {
    const p = weld(rig, body, point, amount);
    const a = rig.boom.localToWorld(new T.Vector3(...elbow));
    const b = rig.wand.localToWorld(new T.Vector3(...elbow));
    near(a.distanceTo(b), 0);
    if (amount === 1) near(p.distanceTo(point), 0);
    if (!amount) near(p.distanceTo(folded), 0);
  }
  const u = { ...vehicle, kind: 'truck', order: 'mine', work: 0 };
  const servicing = { ...u, order: 'repair', work: 1, job: { id: 5, x: 8, y: 2 } };
  let m = advanceMotion(null, u, 0);
  for (let i = 1; i <= 5; i++) m = advanceMotion(m, servicing, i);
  const before = sampleMotion(m, 1).extension;
  assert.ok(before > 0 && before < 1);
  m = advanceMotion(m, u, 6);
  near(sampleMotion(m, 0).extension, before);
  for (let i = 7; i <= 12; i++) m = advanceMotion(m, u, i);
  near(sampleMotion(m, 0).extension, 0);
});
