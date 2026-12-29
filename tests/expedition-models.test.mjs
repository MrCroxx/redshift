import { fieldScale } from '../web/footprint.js';
import { munition } from '../web/weapon.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { barragePath, contact } from '../web/damage.js';
import { catalogText } from '../lexicon.js';
import { special, buildBody, joints } from '../web/expedition/rig.js';
import { advanceMotion } from '../web/kinematics.js';
import { poseActor, muzzle } from '../web/pose.js';
import { wreck } from '../web/wreck.js';
import { fighter, mobile } from '../roster.js';

const height = (x, y) => 0.09 * Math.sin(1.4 * x) + 0.06 * Math.cos(1.7 * y);
function unit(faction, kind) {
  return {
    kind,
    faction,
    team: 0,
    id: 1,
    face: Math.PI * 0.5,
    aim: Math.PI * 0.5,
    x: 7,
    y: 12,
    hp: 100,
    max: 100,
    order: 'idle',
    queue: [],
    build: 0,
    down: 0,
    station: false,
    deploy: 0,
    cargo: 0,
    fill: 0,
    work: 0,
    refit: 0,
    pulse: 0,
  };
}
function specimen(u, high) {
  const root = new T.Group(),
    body = buildBody(u, high);
  root.add(body);
  const custom = joints(body);
  return {
    root,
    body,
    custom,
    pivot: custom.parts.Turret || body,
    lights: [],
    marks: [],
    motion: advanceMotion(null, u, 0),
  };
}
function finite(actor) {
  actor.root.updateMatrixWorld(true);
  actor.root.traverse((part) => {
    assert(part.matrixWorld.elements.every(Number.isFinite), actor.motion.u.kind + ' ' + part.name);
  });
}
test('both levels of every expedition rig have indexed PBR geometry, finite poses and coherent wrecks', () => {
  let n = 0;
  for (const [faction, entries] of Object.entries(catalogText))
    for (const kind of Object.keys(entries)) {
      const u = unit(faction, kind);
      if (!special(u)) continue;
      let low = 0;
      for (const high of [false, true]) {
        const actor = specimen(u, high);
        let triangles = 0;
        actor.body.traverse((part) => {
          if (!part.isMesh) return;
          const { geometry, material } = part;
          assert(material.isMeshStandardMaterial && material.bumpMap);
          const { attributes, index } = geometry;
          assert(index && index.count % 3 === 0);
          for (const key of ['position', 'normal', 'uv', 'color', 'finish']) {
            assert.equal(attributes[key].count, attributes.position.count);
            const data = attributes[key].array;
            for (let i = 0; i < data.length; i++)
              if (!Number.isFinite(data[i])) assert.fail(faction + ' ' + kind + ' ' + key);
          }
          triangles += index.count / 3;
        });
        assert(triangles > 200, kind);
        if (high) assert(triangles >= low, kind);
        else low = triangles;
        poseActor(actor, 0, height);
        finite(actor);
        const before = muzzle(actor);
        if (fighter(kind) || ['turret', 'lens', 'bastion', 'snare'].includes(kind))
          assert.ok(before?.toArray().every(Number.isFinite), faction + ' ' + kind + ' barrel');
        for (let tick = 1; tick <= 18; tick++) {
          const v = {
            ...u,
            y: u.y + (mobile(kind) ? tick * 0.19 : 0),
            aim: 0.18,
            order: kind === 'truck' ? 'mine' : 'move',
            work: kind === 'truck' ? tick : 0,
            fill: kind === 'truck' ? tick / 30 : 0,
            pulse: kind === 'drone' && tick < 10 ? 10 - tick : 0,
            hp: tick > 15 ? 55 : 100,
          };
          actor.motion = advanceMotion(actor.motion, v, tick);
          poseActor(actor, 0.63, height);
          finite(actor);
        }
        if (before)
          assert(muzzle(actor).distanceTo(before) > 0.1, faction + ' ' + kind + ' fixed muzzle');
        assert.ok(actor.wear);
        const fallen = wreck(actor, 2, height, () => {});
        for (const time of [2, 2.1, 2.3, 2.8, 3.3]) {
          assert(fallen.update(time));
          finite(actor);
        }
        assert(!fallen.update(7));
        finite(actor);
        actor.wear.dispose();
        n++;
      }
    }
  assert.equal(n, 172);
});

test('deployed array receivers physically open and return to travel pose', () => {
  for (const kind of ['fan', 'truck']) {
    const u = unit('array', kind),
      actor = specimen(u, true);
    const blade = actor.custom.blades[0];
    assert(blade);
    poseActor(actor, 0, height);
    const closed = blade.quaternion.clone();
    function travel(t0, t1, station, transition) {
      for (let tick = t0 + 1; tick <= t1; tick++) {
        actor.motion = advanceMotion(
          actor.motion,
          { ...u, station, deploy: Math.max(0, transition - tick) },
          tick,
        );
        poseActor(actor, 1, height);
      }
    }
    travel(0, 39, false, 40);
    travel(39, 50, true, 0);
    assert(closed.angleTo(blade.quaternion) > 0.5);
    travel(50, 59, true, 60);
    travel(59, 76, false, 0);
    assert(closed.angleTo(blade.quaternion) < 0.06);
  }
});

test('a heavy shell aims its offset emitter along the launch tangent, then folds it back', () => {
  for (const high of [false, true]) {
    const u = { ...unit('shell', 'tank'), siege: 1 };
    const a = specimen(u, high);
    const shot = { x: u.x, y: u.y, bx: 11, by: 19, kind: 'tank', k: 8, tick: 10, source: u.id };
    const end = contact(shot, height);
    for (let i = 1; i <= 10; i++) {
      a.motion = advanceMotion(a.motion, u, i, shot);
      poseActor(a, 0, height);
    }
    const gun = a.custom.parts.recoil;
    const axis = gun.getWorldDirection(new T.Vector3());
    const path = barragePath(shot, muzzle(a), end);
    assert(path.getTangent(0).dot(axis) > 0.99999);
    assert(path.getTangent(1).y < 0);
    assert(path.getPoint(0.5).y > Math.max(muzzle(a).y, end.y) + 1.5);
    assert.equal(path.getPoint(1).distanceTo(end), 0);
    for (let tick = 11; tick <= 25; tick++) {
      a.motion = advanceMotion(
        a.motion,
        { ...u, deploy: Math.max(0, 23 - tick), siege: tick < 23 ? 1 : 0 },
        tick,
      );
      poseActor(a, 0, height);
    }
    assert(Math.abs(gun.rotation.x) < 0.01);
    finite(a);
  }
});

test('the flak carriage fires from each physical bore in order on a slope, including elevated air targets', () => {
  for (const high of [false, true]) {
    const u = unit('human', 'flak'),
      a = specimen(u, high);
    a.body.scale.setScalar(fieldScale(u, high));
    const ports = new Set();
    for (let salvo = 0; salvo < 16; salvo++) {
      const tick = 10 * (salvo + 1);
      const angle = salvo * 2.31;
      const shot = {
        x: u.x,
        y: u.y,
        bx: u.x + 4.1 * Math.cos(angle),
        by: u.y + 4.1 * Math.sin(angle),
        kind: salvo % 3 === 1 ? 'drone' : 'tank',
        k: 9,
        tick,
        source: u.id,
        salvo,
        faction: u.faction,
      };
      for (let i = tick - 9; i <= tick; i++) {
        a.motion = advanceMotion(a.motion, u, i, shot);
        poseActor(a, 0, height);
      }
      const portsByName = a.custom.parts,
        tube = portsByName['port' + (salvo % 8)];
      ports.add(tube);
      const start = muzzle(a),
        end = contact(shot, height);
      assert.equal(tube.parent, portsByName['cassette' + (salvo % 2 ? 1 : -1)]);
      assert.equal(start.distanceTo(tube.getWorldPosition(new T.Vector3())), 0);
      const aim = tube.getWorldDirection(new T.Vector3()).dot(end.sub(start).normalize());
      assert(aim > 0.99999, 'misaligned launch at ' + salvo + ' (' + aim + ')');
      poseActor(a, 0.6, height);
      assert(tube.parent.position.z < 0);
      assert.equal(portsByName['cassette' + (salvo % 2 ? -1 : 1)].position.z, 0);
    }
    assert.equal(ports.size, 8);
  }
});

test('identical wire kinds use the weapon of the firing faction', () => {
  for (const [faction, k, style] of [
    ['human', 5, 'tracer'],
    ['human', 6, 'sabot'],
    ['human', 9, 'flak'],
    ['shell', 5, 'spine'],
    ['shell', 14, 'spine'],
    ['shell', 6, 'resin'],
    ['shell', 11, 'snap'],
    ['array', 5, 'pulse'],
    ['array', 6, 'pulse'],
    ['array', 13, 'pulse'],
    ['human', 23, 'tracer'],
    ['human', 24, 'sabot'],
    ['human', 29, 'sabot'],
    ['shell', 25, 'shear'],
    ['shell', 26, 'resin'],
    ['shell', 30, 'resin'],
    ['array', 27, 'pulse'],
    ['array', 28, 'pulse'],
    ['array', 31, 'pulse'],
  ])
    assert.equal(munition({ faction, k }), style);
});
