import { flying } from '../roster.js';
import * as T from 'three';
import { clamp, ease, mix } from './kinematics.js';
import { toss } from './fragment.js';
import { weathering } from './damage.js';

// Keep the real mesh and the pose at the last tick. A disabled tank is still
// a live, repairable actor and must never enter this sequence.
function detach(root, part, centre, yaw = 0) {
  const carrier = new T.Group();
  carrier.position.copy(root.worldToLocal(part.localToWorld(centre)));
  carrier.rotation.y = yaw;
  root.add(carrier);
  carrier.attach(part);
  return carrier;
}
// The supports fail at their grounded feet. The two galleries peel away at
// different times, while the workshop's central assembly line drops between them.
function foundations({ root, body, rig }, parts, kind) {
  if (!rig) return;
  if (kind === 'hq') {
    for (const [i, a] of [-1.16, 1.16, Math.PI].entries()) {
      const foot = new T.Vector3(2.76 * Math.sin(a), 0.08, 2.76 * Math.cos(a));
      const leg = detach(root, body.getObjectByName('strut' + i), foot, a + body.rotation.y);
      parts.push((age) => {
        const fold = ease((age - 0.09 - i * 0.17) / 0.72);
        leg.rotation.x = -0.55 * fold;
        leg.rotation.z = (i === 1 ? -1 : 1) * 0.27 * fold;
      });
    }
    const phase = rig.fan.rotation.y;
    parts.push((age) => {
      rig.fan.rotation.y = phase + 0.61 * (1 - Math.exp(-age * 3));
    });
  } else if (kind === 'factory') {
    for (const s of [-1, 1]) {
      const foot = new T.Vector3(1.51 * s, 0.06, 0);
      const panel = detach(root, body.getObjectByName('gallery' + s), foot, body.rotation.y);
      parts.push((age) => {
        const fold = ease((age - (s < 0 ? 0.08 : 0.39)) / 0.82);
        panel.rotation.z = -s * 1.15 * fold;
        panel.rotation.x = 0.31 * fold;
        panel.position.y = -0.36 * fold;
      });
    }
  }
}

function fall(soldier, rig, side, delay) {
  const rest = soldier.rotation.clone();
  const spine = rig.spine.rotation.clone();
  const knees = [-1, 1].map((s) => [rig['thigh' + s], rig['shin' + s]].map((b) => [b, b.rotation.x]));
  return (age) => {
    const t = Math.max(0, age - delay);
    const buckle = ease(t / 0.31);
    const drop = ease((t - 0.12) / 0.39);
    const settle = 0.13 * Math.sin(clamp((t - 0.51) / 0.17) * Math.PI);
    soldier.rotation.set(
      rest.x - 1.51 * drop + settle,
      rest.y + side * (0.38 + delay * 3) * drop,
      rest.z + side * 0.39 * drop,
      'YXZ',
    );
    soldier.position.y = -0.087 * buckle + 0.134 * drop;
    rig.spine.rotation.x = spine.x + 0.54 * buckle - 0.42 * drop;
    rig.spine.rotation.z = spine.z + side * 0.34 * drop;
    rig.helmet.rotation.z = 0.38 * side * drop;
    rig.rifle.rotation.z = 0.81 * side * drop;
    for (const [i, [[hip, h], [knee, k]]] of knees.entries()) {
      hip.rotation.x = mix(h, -1.04 + (i ? 0.63 : 0.87) * drop, buckle);
      knee.rotation.x = mix(k, 1.53 - (i ? 0.89 : 1.32) * drop, buckle);
      hip.rotation.z = side * (i ? 0.13 : -0.26) * drop;
    }
  };
}

// An unfinished site can lose only what is already installed. Stagger
// the failure across the actual bays, from the first anchor
// through the deck. No finished roof, defensive gun or unseen crew is instantiated.
function ruin(actor, now, burst) {
  const { site, root, motion, contactShadow } = actor;
  site.release();
  const { progress, model } = site;
  const incoming = motion.hit?.angle ?? 0;
  const side = Math.cos(incoming) < 0 ? -1 : 1;
  const span = ['hq', 'factory'].includes(motion.u.kind) ? 1 : 0.45;
  const energy = span * (0.31 + 0.69 * progress);
  const shadowSize = contactShadow?.scale.x;
  const duration = 1.12 + energy * 0.82;
  site.wear ??= weathering(site.root);
  const failures = model.children
    .filter((rack) => rack.visible)
    .map((rack, i) => {
      const delay = (0.035 + 0.043 * (i % 5)) * span;
      const lean = (i % 2 ? -1 : 1) * (0.087 + 0.075 * (i % 3));
      return (age) => {
        const f = clamp((age - delay) / 0.61);
        rack.rotation.z = lean * f ** 2;
        rack.rotation.x = side * 0.145 * f ** 2;
        rack.position.y = -(0.134 + 0.54 * progress) * f ** 2;
      };
    });
  let ignited = false;
  return {
    actor,
    vent: null,
    update(time) {
      const age = Math.max(0, time - now);
      const fade = ease((age / duration - 0.46) / 0.54);
      if (!ignited) {
        burst(root.position.clone().add(new T.Vector3(0, 0.095 + 0.43 * energy, 0)), 0.37 + energy, now);
        ignited = true;
      }
      for (const fall of failures) fall(age);
      const buckle = clamp((age - 0.14) / (duration * 0.76)) ** 2;
      site.root.rotation.z = -side * 0.21 * buckle;
      site.root.position.y = -(0.45 + energy) * buckle;
      if (contactShadow) contactShadow.scale.setScalar(shadowSize * (1 - fade));
      site.wear.update(actor.marks, time, 1, 1, fade);
      return age < duration;
    },
  };
}

export function wreck(actor, now, height, burst, land) {
  if (actor.site) return ruin(actor, now, burst);
  const { body, root, pivot, motion, rig } = actor;
  const { kind } = motion.u;
  const tank = kind === 'tank',
    airborne = flying(kind),
    infantry = kind === 'guard';
  const building = ['hq', 'factory'].includes(kind);
  const incoming = motion.hit?.angle ?? body.rotation.y;
  const side = Math.sin(incoming - body.rotation.y) > 0 ? -1 : 1;
  const base = root.position.clone(),
    rest = body.rotation.clone(),
    start = body.position.clone();
  const duration = building ? 2.44 : infantry ? 1.81 : tank ? 4.3 : 2.86;
  actor.wear ??= weathering(body);
  actor.pulse?.dispose();
  actor.pulse = null;
  for (const light of actor.lights) light.visible = false;
  if (actor.spill) actor.spill.intensity = 0;
  // The contact shadow material is shared with live actors.
  const shadow = actor.contactShadow ?? root.children[1];
  const shadowScale = shadow?.scale.x;
  const parts = [];
  if (actor.custom && !airborne) {
    // Throw only real subassemblies. Shells open at the mantle, articulated
    // legs separate at a joint, and large structures shed a radial bay.
    const b = actor.custom.parts;
    const loose = building
      ? [b.vault1, b.crest, b.pier1, b.hoist, b.vault2]
      : [
          b.valve1 ||
            b.coil ||
            b.spire ||
            b.recoil ||
            b.aperture ||
            b.cutters ||
            b.turntable ||
            b.crest ||
            b.ear1,
          b['valve-1'] || b.hip1 || b.tendril2 || b['bogie11'],
        ];
    let index = 0;
    for (const piece of loose.filter(Boolean)) {
      const center = new T.Box3().setFromObject(piece).getCenter(new T.Vector3());
      const carrier = detach(root, piece, piece.worldToLocal(center));
      const angle = incoming + (index % 2 ? 1 : -1) * (0.55 + 0.22 * index);
      parts.push(
        toss(
          carrier,
          height,
          angle,
          1.37 + index * 0.39,
          2.24 + index * 0.24,
          (index % 2 ? 1 : -1) * (4.74 + index),
          (p, t) => land?.(p, angle, now + t, building),
        ),
      );
      index++;
    }
  } else if (tank) {
    const axis = pivot.getWorldDirection(new T.Vector3());
    const yaw = Math.atan2(axis.x, axis.z);
    const loose = motion.failure?.jaw ?? (Math.sin(incoming - yaw) > 0 ? -1 : 1);
    const suffix = loose < 0 ? 'L' : 'R';
    const jaw = pivot.getObjectByName('jaw' + suffix);
    const cover = pivot.getObjectByName('cover' + suffix);
    function separate(mesh, centre, angle, speed, lift, spin) {
      const part = detach(root, mesh, centre);
      parts.push(
        toss(part, height, angle, speed, lift, spin, (position, t) =>
          land?.(position, angle, now + t, mesh === pivot),
        ),
      );
    }
    // The loose fork peels outward, the light cover tumbles higher,
    // and the heavy ring carries the momentum of the final volley.
    separate(jaw, new T.Vector3(0.25 * loose, 0.12, 0.79), yaw + loose * 1.17, 2.21, 3.12, 8.89 * loose);
    if (cover)
      separate(
        cover,
        new T.Vector3(0.18 * loose, 0.061, -0.22),
        yaw - loose * 1.19,
        2.31,
        3.77,
        -11.5 * loose,
      );
    separate(pivot, new T.Vector3(0, 0.064, 0.025), incoming - 0.31 * loose, 1.86, 2.64, 4.73 * loose);
  } else if (infantry && rig) {
    parts.push(fall(body, rig.soldiers[0], side, 0));
  }
  const bursts = [];
  if (building) {
    foundations(actor, parts, kind);
    const roof = kind === 'hq' ? 2.74 : kind === 'factory' ? 1.54 : 1.08;
    bursts.push(
      [0, 0.81, roof * 0.53, 1.06, 0.99],
      [0.19, -0.33, roof, 0.13, 1.26],
      [0.45, -1.23, 0.74, 0.29, 1.17],
      [0.73, 1.12, 0.73, -0.37, 0.84],
      [1.16, 0.17, roof * 0.38, 0.44, 1.6],
    );
  } else if (!airborne) {
    bursts.push([0, 0, infantry ? 0.24 : 0.41, 0, infantry ? 0.23 : tank ? 1.02 : 0.72]);
    if (tank) bursts.push([0.31, Math.sin(incoming) * 0.35, 0.32, Math.cos(incoming) * 0.35, 0.52]);
  }
  let grounded = false,
    noShadow = false;
  return {
    actor,
    vent: tank || kind === 'truck' ? base.clone().add(new T.Vector3(0, 0.33, 0)) : null,
    nextSmoke: now + 0.29,
    update(time) {
      const age = Math.max(0, time - now);
      const fade = ease((age / duration - 0.64) / 0.36);
      const settle = ease(age / 0.65);
      if (building) {
        // Fail at the foundation, list, then collapse under gravity.
        const collapse = clamp((age - 0.16) / 1.58);
        body.position.y = start.y - 3.68 * collapse ** 2;
        body.rotation.z = rest.z + side * (0.17 * collapse ** 1.4 + 0.017 * Math.sin(16 * age) * settle);
        body.rotation.x = rest.x + 0.21 * collapse ** 2;
      } else if (airborne) {
        const t = Math.min(age, 0.69);
        root.position.x = base.x + 0.84 * t * Math.sin(rest.y);
        root.position.z = base.z + 0.84 * t * Math.cos(rest.y);
        const floor = height(root.position.x, root.position.z) + 0.103;
        root.position.y = Math.max(floor, base.y - 4.91 * t * t);
        body.rotation.z = rest.z + side * 5.22 * t;
        body.rotation.x = rest.x + 1.74 * t;
        if (!grounded && root.position.y <= floor) {
          grounded = true;
          burst(root.position.clone(), 0.76, time);
        }
      } else if (!infantry || !rig) {
        const shock = Math.sin(age * 15) * Math.exp(-age * 5.53);
        body.position.y =
          start.y - (infantry ? 0.17 : tank ? 0.027 : 0.086) * settle + (tank ? 0.095 * shock : 0);
        body.rotation.x =
          rest.x + (infantry ? 1.43 : tank ? 0.066 * Math.cos(incoming - rest.y) : -0.115) * settle;
        body.rotation.z = rest.z + side * ((tank ? 0.081 : 0.35) * settle + 0.13 * shock);
      }
      for (const animate of parts) animate(age);
      while (bursts.length && bursts[0][0] <= age) {
        const [delay, x, y, z, power] = bursts.shift();
        burst(new T.Vector3(base.x + x, base.y + y, base.z + z), power, now + delay);
      }
      if (shadow) shadow.scale.setScalar(shadowScale * (1 - fade));
      if (age > duration * 0.55) this.vent = null;
      if (!noShadow && fade > 0.38) {
        root.traverse((part) => {
          part.castShadow = false;
        });
        noShadow = true;
      }
      actor.wear.update(actor.marks, time, infantry ? 0.67 : 1.15, infantry ? 0.51 : 1, fade);
      return age < duration;
    },
  };
}
