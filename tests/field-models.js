import * as T from 'three';
import { wreck } from '../web/wreck.js';
import { engine } from '../engine.js';
import { kinds, large, radius } from '../roster.js';
import { models } from '../web/actors.js';
import { groundHeight } from '../web/terrain.js';
import { nearestHit } from '../web/picking.js';
import { playback } from '../web/playback.js';
import { aimPoint, impact } from '../web/damage.js';
import { displayUnit } from '../web/expedition/guide.js';
import { materials } from '../web/geometry.js';
import { advanceMotion, sampleMotion } from '../web/kinematics.js';
import { muzzle, poseActor } from '../web/pose.js';

// Check the mesh drawn on the field, not the looser turntable scale.
// Parts of an articulated mesh can share a buffer with the entire body.
// Transform just the vertices actually referenced by each moving part.
function extent(actor, mobile, root = actor.body) {
  const v = new T.Vector3();
  let r = 0;
  actor.root.updateMatrixWorld(true);
  root.traverseVisible((m) => {
    if (!m.isMesh || m.material?.transparent) return;
    const {
      index,
      attributes: { position },
    } = m.geometry;
    if (m.isSkinnedMesh) m.skeleton.update();
    for (let i = 0; i < (index ?? position).count; i++) {
      const j = index ? index.getX(i) : i;
      if (m.isSkinnedMesh || m.morphTargetInfluences) m.getVertexPosition(j, v);
      else v.fromBufferAttribute(position, j);
      v.applyMatrix4(m.matrixWorld).sub(actor.root.position);
      r = Math.max(r, mobile ? Math.hypot(v.x, v.z) : Math.max(Math.abs(v.x), Math.abs(v.z)));
    }
  });
  return r;
}
const flat = () => 0;
const slope = (x, y) => 0.16 * Math.cos(x) - 0.13 * Math.sin(y);
const assert = (ok, msg) => {
  if (!ok) throw new Error(msg);
};
function bounds(a, u, label) {
  const allowed = radius[u.kind] ?? (large(u) ? 1.5 : 0.5);
  for (let i = 0; i < 16; i++) {
    const p = sampleMotion(a.motion, 0);
    Object.assign(p, {
      time: 0.39 * i,
      scan: (i >> 1) % 2,
      aperture: (i >> 2) % 2,
      aim: (Math.PI * i) / 4,
      hull: radius[u.kind] ? 0.65 * i : 0,
      run: i % 2,
      deploy: i >= 2 ? 1 : 0,
      distance: i * 0.37,
      stride: i * 0.4,
      work: (i % 4) / 3,
      fill: (i % 3) / 2,
      kick: (i % 3) / 2,
      charge: i % 2,
      fired: 0.01 * (i + 1),
      yawSpeed: ((i % 4) - 2) * 0.4,
    });
    if (u.kind === 'bulwark') p.strikePreview = (i - 9) * 0.05;
    poseActor(a, 0, flat, p);
    // Folded and extended survey gear stay inside the collision disk
    // even as the suspension and independently turning optics disagree.
    if (
      ['outrider', 'skitter', 'needle'].includes(u.kind) ||
      (u.kind === 'guard' && u.faction === 'array')
    ) {
      p.roll = Math.sin(i * 2.13);
      p.heave = Math.cos(i * 0.79);
      poseActor(a, 0, (x, z) => 0.296 * Math.sin((x * Math.sin(i) + z * Math.cos(i)) * 2.48), p);
    }
    const r = extent(a, !!radius[u.kind]);
    assert(
      r > 0 && r <= allowed + 0.0001,
      label + ' pose ' + i + ' extends ' + r + ' outside ' + allowed,
    );
  }
}
function fire(a, u, stats, label) {
  // Include the four exact roof diagonals. A long shot clears the
  // lander's lights even when the same barrel clips them in a melee.
  const rounds = radius[u.kind] ? 16 : 80;
  const downhill = (x, y) => -0.44 * Math.min(1, Math.hypot(x, y) / 1.25);
  for (let salvo = 0; salvo < rounds; salvo++) {
    const close = salvo >= 16,
      height = close ? downhill : slope;
    const angle = close ? ((salvo - 16) * Math.PI) / 32 : salvo * 0.887;
    const kind = close
      ? salvo % 3
        ? 'pilot'
        : 'bulwark'
      : stats.air && salvo % 3 === 0
        ? 'drone'
        : 'tank';
    const d = close
      ? (large(u) ? 1.5 : 0.5) / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) +
        radius[kind] +
        0.01
      : stats.range * 0.85;
    const event = {
      tick: (salvo + 1) * 9,
      x: 0,
      y: 0,
      k: kinds.indexOf(u.kind),
      source: 1,
      salvo,
      bx: d * Math.cos(angle),
      by: d * Math.sin(angle),
      kind,
      faction: u.faction,
    };
    for (let j = 8; j >= 0; j--) a.motion = advanceMotion(a.motion, u, event.tick - j, event);
    const p = sampleMotion(a.motion, 0);
    p.hull = angle * 0.41;
    p.run = salvo % 2;
    p.load = 0.18;
    poseActor(a, 0, height, p);
    alignment(a, event, height, label + ' volley ' + salvo);
  }
}
export function verify(bytes) {
  const game = engine(bytes, { map: 'basin', factions: ['human', 'array'] });
  const actors = models(materials());
  let count = 0,
    ranged = 0;
  for (const [f, list] of Object.entries(game.catalog)) {
    for (const [k, stats] of Object.entries(list)) {
      for (const high of [false, true]) {
        const u = displayUnit(0, f, k);
        const a = actors.create(u, high),
          label = f + '/' + k + (high ? ' near' : ' far');
        a.motion = advanceMotion(null, u, 0);
        bounds(a, u, label);
        count++;
        if (stats.damage && k !== 'bulwark') {
          fire(a, u, stats, label);
          ranged++;
        }
      }
    }
  }
  return { count, ranged };
}

function alignment(a, event, height, label) {
  const start = muzzle(a);
  assert(start && Math.hypot(start.x, start.z) > 0.08, label + ' missing socket');
  const axis = a.defence?.gun ?? a.rig?.soldiers?.[0].rifle ?? a.custom?.parts?.recoil ?? a.pivot;
  const dir = new T.Vector3(0, 0, 1).transformDirection(axis.matrixWorld);
  const expected = aimPoint(event, height).sub(start).normalize();
  const dot = dir.dot(expected);
  assert(dot > 0.99999, label + ' off axis ' + event.salvo + ' ' + dot);
  a.root.updateMatrixWorld(true);
  const wall = nearestHit(
    a.body,
    new T.Raycaster(start, dir, 0.004, 1.7),
    (m) => !m.material?.transparent,
  );
  assert(!wall, label + ' shoots through ' + wall?.object.name);
}

// Use the real tape so a moving shooter, the actual firing sequence,
// simultaneous hits and a terrain seam are exercised together. The
// close and distant rigs use different pivots and must both clear.
export function verifyBattles(bytes, matches) {
  const actors = models(materials());
  const fired = new Set();
  let ranged = 0,
    snaps = 0,
    flak = 0;
  for (const match of matches) {
    const g = engine(bytes, match.setup),
      tape = playback(g, match);
    const height = groundHeight(g.land, g.homes),
      moving = new Map();
    let { frame } = tape.reset();
    for (;;) {
      const { tick, units, shots } = frame,
        cues = tape.cues(-1),
        paths = tape.paths(-1);
      const alive = new Set(units.map((u) => u.id));
      const pose = (u, lost = false) => {
        const prev = moving.get(u.id),
          shot = cues.get(u.id);
        const hit = impact(prev?.u, lost ? null : u, shots, tick);
        const m = advanceMotion(prev, u, tick, shot, hit, -1, paths.get(u.id));
        if (!lost) moving.set(u.id, m);
        const onContact = shot?.tick === tick;
        const bracing = u.kind === 'bulwark' && (shot?.tick - tick <= 5 || tick - m.shot?.tick <= 3);
        if (!onContact && !bracing) return;
        for (const high of [false, true]) {
          const a = actors.create(u, high);
          a.motion = m;
          a.marks = [];
          poseActor(a, 0, height);
          const label =
            u.faction + '/' + u.kind + ' #' + u.id + ' at ' + tick + ' ' + (high ? 'near' : 'far');
          if (onContact) alignment(a, shot, height, label);
          if (u.kind === 'bulwark') {
            const parts = a.custom.parts;
            if (onContact)
              for (const side of [-1, 1])
                assert(Math.abs(parts['valve' + side].rotation.y) < 1e-6, label + ' open on contact');
            // On steep slopes the widest pose can be just before closure.
            for (const ratio of [0, 1 / 3, 2 / 3]) {
              if (ratio) poseActor(a, ratio, height);
              assert(
                extent(a, true) <= radius.bulwark + 0.0001,
                label + ' exceeded the shield footprint',
              );
            }
          }
          a.wear?.dispose();
          a.pulse?.dispose();
        }
        if (!onContact) return;
        fired.add(u.kind);
        if (u.kind === 'bulwark') snaps++;
        else ranged++;
        if (u.kind === 'flak') flak++;
      };
      for (const u of units) pose(u);
      for (const [id, m] of moving)
        if (!alive.has(id)) {
          pose(m.u, true);
          moving.delete(id);
        }
      if (frame.result >= 0) break;
      ({ frame } = tape.advance());
    }
  }
  return { ranged, snaps, flak, fired: [...fired] };
}

// Compare the actual indexed meshes in the guide and field. Counting the
// vertices of the shared buffer would hide a missing or duplicated plate.
function triangles(root) {
  let n = 0;
  root.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry,
      length = (g.index ?? g.attributes.position).count;
    assert(length % 3 === 0, 'incomplete triangle');
    for (const { start, count } of g.groups)
      assert(!(start % 3 || count % 3) && start + count <= length, 'torn material boundary');
    n += length / 3;
  });
  return n;
}
function transforms(root) {
  root.updateMatrixWorld(true);
  const pose = [];
  root.traverse((m) => {
    assert(!m.isPoints && !m.isLine, 'construction beam');
    pose.push(+m.visible, ...m.matrixWorld.elements);
  });
  assert(pose.every(Number.isFinite), 'non-finite assembly');
  return pose;
}

export function verifyConstruction(bytes) {
  const game = engine(bytes, { map: 'basin', factions: ['human', 'array'] });
  const actors = models(materials());
  let checked = 0;
  for (const [f, kinds] of Object.entries(game.catalog))
    for (const [k, s] of Object.entries(kinds)) {
      if (radius[k]) continue;
      for (const high of [false, true]) {
        const u = { ...displayUnit(0, f, k), duration: s.time };
        const a = actors.create(u, high),
          label = f + '/' + k + ' ' + (high ? 'near' : 'far');
        const n = triangles(a.body),
          span = large(u) ? 1.5 : 0.5;
        const sample = (p, t = 0) => {
          a.motion = advanceMotion(null, { ...u, build: s.time * (1 - p) }, t);
          poseActor(a, 1, flat);
        };
        for (const p of [0, 0.1, 0.2, 0.29, 0.44, 0.57, 0.7, 0.83, 0.94, 0.99]) {
          sample(p);
          assert(!a.body.visible && a.site, label + ' exposes completed structure');
          assert(n > 0 && triangles(a.site.model) === n, label + ' lost parts');
          const r = extent(a, false, a.site.root);
          assert(r > 0 && r <= span + 0.0001, label + ' ' + p + ' extends ' + r + ' outside ' + span);
          const pose = transforms(a.site.root);
          sample(p + 0.005);
          sample(p, 670);
          const now = transforms(a.site.root);
          assert(
            pose.length === now.length && pose.every((v, i) => Math.abs(now[i] - v) < 1e-6),
            label + ' advanced without progress',
          );
        }
        sample(1);
        assert(!a.site && a.body.visible && n === triangles(a.body), label + ' failed handoff');
        a.builder = { x: span + 0.57, y: 0, ground: 0 };
        a.motion = advanceMotion(null, { ...u, constructing: true }, 80);
        poseActor(a, 1, flat);
        assert(
          a.site.progress === 0.42 && !a.site.root.children.slice(3).some((m) => m.visible),
          label + ' exposed work in fog',
        );
        sample(0.54);
        const w = wreck(a, 1, flat, () => {});
        assert(w.update(1.2) && !a.body.visible && !w.update(4), label + ' failed to collapse in place');
        a.site.dispose();
        checked++;
      }
    }
  return checked;
}
