import { pressureFronts } from './pressure.js';
import { resinStreams } from './resin.js';
import * as T from 'three';
import { clamp, ease } from './kinematics.js';

import { kinds } from '../roster.js';
import { HZ } from '../engine.js';
import { munition, heavyShot, barrage } from './weapon.js';

const V = T.Vector3,
  up = new V(0, 1, 0);
function bank(scene, geometry, material, capacity) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Upload the instanced colours and material variant during the
  // renderer's initial warm-up. Every normal draw starts with reset().
  mesh.count = 1;
  mesh.setColorAt(0, new T.Color());
  scene.add(mesh);
  const pen = new T.Object3D(),
    d = new V(),
    color = new T.Color();
  return {
    reset() {
      mesh.count = 0;
      mesh.visible = false;
    },
    segment(a, b, r, tint, gain = 1) {
      if (r < 0.0001 || mesh.count >= capacity) return;
      const len = d.subVectors(b, a).length();
      if (len < 0.00001) return;
      pen.position.lerpVectors(a, b, 0.5);
      pen.quaternion.setFromUnitVectors(up, d.divideScalar(len));
      pen.scale.set(r, len, r);
      pen.updateMatrix();
      mesh.setMatrixAt(mesh.count, pen.matrix);
      mesh.setColorAt(mesh.count++, color.setHex(tint).multiplyScalar(gain));
    },
    upload() {
      if (!mesh.count) return;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
  };
}

// Bounded batches for the whole battlefield, including the individual
// drops, chips and casings. No geometry, textures or materials per round.
export function ordnance(scene) {
  const bright = new T.MeshBasicMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const ray = bank(scene, new T.CylinderGeometry(0.78, 1, 1, 6), bright, 512);
  const solid = bank(
    scene,
    new T.SphereGeometry(1, 8, 6).scale(1, 0.5, 1),
    new T.MeshPhongMaterial({ specular: 0xffefd6, shininess: 48 }),
    960,
  );
  const shard = bank(scene, new T.ConeGeometry(1, 1, 5), new T.MeshBasicMaterial(), 384);
  const liquid = resinStreams(scene);
  const fronts = pressureFronts(scene);
  const pools = [ray, solid, shard, liquid, fronts],
    shots = [];
  const p = new V(),
    q = new V(),
    r = new V(),
    s = new V(),
    d = new V();
  function emit(shot, a, b, path, time, jump) {
    const type = munition(shot);
    const flight = (shot.hitTick - shot.tick) / HZ;
    const duration =
      flight +
      ({
        pulse: 0.163,
        snap: 0.314,
        grind: 0.288,
        shear: 0.196,
        resin: shot.burst || shot.k === 26 ? 0.367 : 0.19,
        bomb: 0.267,
        missile: 0.191,
        canister: 0.099,
        spine: 0.095,
      }[type] ?? (barrage(shot.k) ? 0.16 : 0.054));
    const delta = b.clone().sub(a);
    const side = new V(-delta.z, 0, delta.x).normalize();
    shots.push({
      a,
      b,
      side,
      type,
      path,
      time,
      duration,
      jump,
      blast: shot.burst,
      burst: !!shot.burst || shot.k === 26,
      sticky: shot.k === 30 || ['slug', 'medusa', 'wasp'].includes(kinds[shot.k]),
      acid: kinds[shot.k] === 'geyser' || kinds[shot.k] === 'medusa',
      mount: type === 'pulse' ? shot : null,
      trail: Math.min(
        0.25,
        (heavyShot(shot.k) ? 0.93 : type === 'flak' ? 0.54 : 0.42) / Math.max(0.01, delta.length()),
      ),
      arrival: flight / duration,
      span: Math.min(0.55, (type === 'spine' ? 0.35 : 1.37) / Math.max(0.01, delta.length())),
      sideSign: shot.salvo % 2 ? -1 : 1,
      seed: shot.source * 21.39 + shot.tick,
      heavy: heavyShot(shot.k),
      mortar: barrage(shot.k),
      team: shot.team,
    });
  }
  function pathPoint(e, t, v) {
    if (e.path) return e.path.getPoint(clamp(t), v);
    return v.lerpVectors(e.a, e.b, clamp(t));
  }
  function animate(e, t) {
    const { a, b, type, side, heavy, seed } = e;
    const fade = 1 - ease((t - 0.48) / 0.52);
    if (type === 'pulse') {
      // A precise, full-length baseline and two collapsing parallel rails.
      const hue = [0xff6450, 0xb7eaff, 0xc2a8e9][e.team];
      const size = (heavy ? 0.026 : 0.012) * fade;
      ray.segment(a, b, size, 0xf6faff, 1.34 * fade);
      for (const sign of [-1, 1]) {
        const x = 0.052 * sign * (1 - t);
        p.copy(a).addScaledVector(side, x);
        q.copy(b).addScaledVector(side, x * 0.34);
        ray.segment(p, q, 0.46 * size, hue, 1.75 * fade);
        p.lerpVectors(a, b, t);
        q.copy(p).addScaledVector(side, sign * 0.132 * fade);
        ray.segment(p, q, 0.63 * size, hue);
      }
      if (e.blast) {
        // A focused shock wave exists only if both observers were locked.
        const radius = (0.06 + 0.78 * ease(t)) * e.blast.range;
        for (let j = 0; j < 12; j++) {
          const phi = (j * Math.PI) / 6 + seed;
          p.set(b.x + Math.sin(phi) * radius, b.y + 0.062 * t, b.z + Math.cos(phi) * radius);
          q.set(
            b.x + Math.sin(phi + 0.41) * radius,
            b.y + 0.062 * t,
            b.z + Math.cos(phi + 0.41) * radius,
          );
          ray.segment(p, q, 0.018 * fade, hue, 1.17 * fade);
        }
      }
      if (e.jump) {
        // The second contact is resolved by the simulation at the same
        // instant. Keep the two endpoints on the struck surfaces.
        p.copy(b);
        for (let i = 1; i <= 8; i++) {
          const f = i / 8;
          q.lerpVectors(b, e.jump, f);
          if (i !== 8) {
            const envelope = 0.103 * fade * Math.sin(f * Math.PI);
            q.addScaledVector(side, envelope * Math.sin(seed + i * 2.653 + 6 * t));
            q.y += envelope * (0.62 + Math.cos(seed + i * 3.6 + t * 7));
          }
          ray.segment(p, q, 0.017 * fade, 0xe1eaff, 1.55 * fade);
          ray.segment(p, q, 0.038 * fade, hue, 0.49 * fade);
          p.copy(q);
        }
      }
      return;
    }
    if (type === 'grind') {
      // A brief rotating fan of chips presses into the struck face.
      // No tether between the moving target and the rasp.
      d.subVectors(b, a).normalize();
      for (let i = 0; i < 17; i++) {
        const angle = seed + i * 2.39996 + 3.6 * t;
        const r = 0.064 + t * (0.207 + 0.094 * (i % 4));
        p.copy(b)
          .addScaledVector(side, Math.cos(angle) * r)
          .addScaledVector(d, -t * (0.13 + 0.073 * (i % 3)));
        p.y += Math.sin(angle) * r + 0.19 * t - 0.27 * t * t;
        q.copy(p).addScaledVector(side, -Math.sin(angle) * 0.109 * fade);
        q.y += Math.cos(angle) * 0.109 * fade;
        shard.segment(p, q, (i % 3 ? 0.013 : 0.025) * fade, i % 4 ? 0xffda8a : 0xa5f5e7);
      }
      return;
    }
    if (type === 'shear') {
      // Tangential calcite spray at contact. The mandibles remain on
      // the animal, even at the edge of a large building's footprint.
      d.subVectors(b, a).normalize();
      for (let i = -5; i <= 5; i++) {
        const sideStep = i * 0.056 * (0.25 + t);
        p.copy(b)
          .addScaledVector(side, sideStep)
          .addScaledVector(d, t * (0.253 - 0.014 * i * i));
        p.y += t * (0.18 + 0.119 * Math.cos(seed + 4 * i)) - 0.23 * t * t;
        q.copy(p).addScaledVector(side, 0.084 * fade);
        q.y += 0.053 * fade;
        shard.segment(p, q, 0.019 * fade, i % 3 ? 0xb6cfc4 : 0xffcc8e);
      }
      return;
    }
    if (type === 'snap') {
      fronts.snap(e, t);
      // A tangential spray breaks away from the collapsing front. Small
      // mineral flecks are lit, with no continuous line back to the shell.
      const spread = 1 - (1 - t) ** 2;
      for (let i = 0; i < 11; i++) {
        const sign = i % 2 ? 1 : -1;
        const phi = i * 2.399 + seed;
        d.subVectors(b, a)
          .normalize()
          .multiplyScalar(0.19 + 0.245 * Math.cos(phi));
        d.addScaledVector(side, sign * (0.08 + 0.48 * Math.abs(Math.sin(phi))));
        d.y += 0.085 + 0.283 * Math.sin(1.29 * phi);
        p.copy(b).addScaledVector(d, spread);
        p.y -= 0.183 * t * t;
        q.copy(p).addScaledVector(d, 0.195 * (1 - t));
        shard.segment(p, q, (i % 3 ? 0.012 : 0.019) * (1 - t), i % 3 ? 0xeaffef : 0xffcd87);
      }
      return;
    }
    if (type === 'resin' || type === 'spine') {
      const needle = type === 'spine';
      const size = needle ? 0.037 : e.burst ? 0.117 : heavy ? 0.089 : 0.063;
      const flight = e.arrival;
      const h = flight ? t / flight : 2;
      if (needle) {
        // One calcified spine with a dark barb and a short, wet wake.
        pathPoint(e, h - e.span, p);
        pathPoint(e, h, q);
        shard.segment(p, q, size, 0xffe9b1, 1.4);
        pathPoint(e, h - e.span * 0.63, q);
        solid.segment(p, q, size * 0.82, 0x864927);
      } else if (e.acid) {
        // Free droplets separate from the pressure sac. The largest
        // bead arrives at the exact impact time used for the HP bar.
        for (let j = 0; j < 5; j++) {
          const u = h - 0.039 * j;
          if (u <= 0 || u >= 1) continue;
          pathPoint(e, u, p);
          pathPoint(e, u - 0.043, q);
          const drift = 0.033 * Math.sin(seed + j * 2.399) * j;
          p.addScaledVector(side, drift);
          q.addScaledVector(side, drift);
          solid.segment(q, p, (1 - 0.164 * j) * 0.131, j ? 0x8aa64b : 0xc4de76);
        }
      } else liquid.strand(e, h, size);
      // Detached beads peel away from the string; they neither lead
      // the projectile nor remain attached to the moving attacker.
      for (let j = 0; j < (needle ? 3 : 9); j++) {
        const lag = 0.34 + 0.104 * j + 0.057 * Math.sin(seed + j * 7.9);
        const v = h - e.span * lag;
        if (v <= 0 || v >= 1) continue;
        const phi = seed + j * 2.399;
        const w = size * (0.13 + 0.057 * (j % 4));
        pathPoint(e, v, p);
        p.addScaledVector(side, size * Math.cos(phi) * lag * 1.79);
        p.y += size * lag * (1.36 * Math.sin(phi) - lag);
        q.copy(p).addScaledVector(d.subVectors(b, a).normalize(), w * (2.32 + lag));
        solid.segment(p, q, w, needle ? 0xe6be7f : 0x92ae40, 1.23);
      }
      const landing = (t - flight) / (1 - flight);
      if (landing < 0) return;
      for (let j = 0; j < (needle ? 5 : e.burst ? 26 : 12); j++) {
        const theta = seed + 2.4 * j;
        const speed = e.burst ? 0.67 + 0.29 * (j % 5) : (0.19 + (j % 5) * 0.098) * (heavy ? 1.3 : 0.76);
        d.set(Math.cos(theta) * speed, 0.42 + 0.058 * (j % 4), Math.sin(theta) * speed);
        p.copy(b).addScaledVector(d, landing);
        p.y -= 0.61 * landing * landing;
        q.copy(p).addScaledVector(d, 0.097);
        q.y -= landing * 0.083;
        solid.segment(
          p,
          q,
          size * (1 - landing) * 0.53,
          j % 4 ? (e.sticky ? 0x75b6ab : 0xcbde64) : 0x88452a,
          1.3,
        );
      }
      return;
    }
    if (type === 'bomb' || type === 'missile') {
      const f = e.arrival ? t / e.arrival : 1;
      if (f >= 1) return;
      const guided = type === 'missile',
        radius = guided ? 0.047 : 0.079;
      pathPoint(e, f, p);
      pathPoint(e, f - 0.022, q);
      d.subVectors(p, q).normalize();
      const length = Math.min(guided ? 0.394 : 0.336, p.distanceTo(a));
      r.copy(p).addScaledVector(d, -length);
      q.copy(p).addScaledVector(d, -0.29 * length);
      solid.segment(r, q, radius, 0xb2a597);
      shard.segment(q, p, radius, 0xe0c8a8);
      for (const sign of [-1, 1]) {
        q.copy(r).addScaledVector(d, length * (guided ? 0.216 : 0.456));
        s.copy(r).addScaledVector(side, sign * radius * (guided ? 1.5 : 2.13));
        shard.segment(s, q, radius * 0.605, 0x756355);
      }
      if (guided) {
        q.copy(r).addScaledVector(d, -0.091);
        ray.segment(q, r, 0.042, 0xffac71, 1.46);
        for (let j = 0; j < 6; j++) {
          const t = f - e.trail * (0.418 + j * 0.192);
          if (t < 0) break;
          pathPoint(e, t, q);
          pathPoint(e, t - 0.033, r);
          ray.segment(r, q, 0.022 - j * 0.002, 0xff9445, (0.74 - 0.091 * j) * fade);
        }
      }
      return;
    }
    if (type === 'canister') {
      const f = e.arrival ? t / e.arrival : 1;
      for (let j = -3; j <= 3; j++) {
        const h = f * (1 - 0.031 * Math.abs(j));
        if (h > 1.06) continue;
        pathPoint(e, h, p);
        pathPoint(e, h - 0.083, q);
        const spread = 0.059 * j * ease(h);
        p.addScaledVector(side, spread);
        q.addScaledVector(side, 0.92 * spread);
        const off = Math.sin(j * 2.37) * 0.091 * h;
        p.y += off;
        q.y += 0.86 * off;
        shard.segment(q, p, 0.021, 0xfcc37d);
        ray.segment(q, p, 0.013, 0xff952a, 1.25 * fade);
      }
      return;
    }
    // Short, incandescent tracer only behind the moving projectile.
    const f = e.arrival ? t / e.arrival : 1 + t,
      flak = type === 'flak',
      w = heavy ? 0.043 : flak ? 0.021 : 0.015;
    const color = heavy ? 0xff6723 : flak ? 0xff9229 : 0xffab49;
    // World-length trail with a copper dart at the front. Successive
    // sections thin and cool, so even the longest shot is a short streak.
    const tail = e.trail;
    pathPoint(e, f - 0.28 * tail, p);
    pathPoint(e, f, q);
    shard.segment(p, q, w * 1.22, 0xffdf9a, 1.17);
    pathPoint(e, f - 0.63 * tail, r);
    pathPoint(e, f - tail, s);
    ray.segment(s, r, w * 0.19 * fade, color, 0.44 * fade);
    ray.segment(r, p, w * 0.42 * fade, color, 0.92 * fade);
    ray.segment(p, q, w * 0.61 * fade, 0xffac53, 1.42 * fade);
    if (e.mortar) {
      for (let j = 0; j < 10; j++) {
        pathPoint(e, f - 0.065 * j, s);
        pathPoint(e, f - 0.065 * j - 0.029, q);
        ray.segment(q, s, 0.017 * fade, 0xffab58, (1 - j * 0.08) * fade);
      }
    }
    // Eject a case outside the active breech as it recoils.
    if (flak) {
      p.copy(a)
        .lerp(b, -0.19 / Math.max(1, a.distanceTo(b)))
        .addScaledVector(side, (0.09 + 0.27 * t) * e.sideSign);
      p.y += 0.74 * t - 1.03 * t * t;
      q.copy(p).addScaledVector(side, 0.067 * e.sideSign);
      q.y += 0.077 * Math.sin(t * 13);
      solid.segment(p, q, 0.012, 0xb47832);
    }
  }
  return {
    emit,
    reset() {
      shots.length = 0;
      for (const p of pools) p.reset();
    },
    draw(time, socket) {
      for (const p of pools) p.reset();
      for (let i = shots.length - 1; i >= 0; i--) {
        const e = shots[i],
          t = (time - e.time) / e.duration;
        if (t >= 1) {
          shots.splice(i, 1);
          continue;
        }
        if (t >= 0) {
          if (e.mount && socket) {
            const point = socket(e.mount);
            if (point) e.a.copy(point);
          }
          animate(e, t);
        }
      }
      for (const p of pools) p.upload();
    },
  };
}
