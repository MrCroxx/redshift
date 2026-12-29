// The launch throat remains clear for the full radius of a bomber.
// Move each door, valve or induction shoe from its own hinge. No vehicle
// is part of the building mesh or scaled to fit the installation.
import {
  craft,
  claywork,
  black,
  voids,
  iron,
  edge,
  copper,
  muscle,
  flesh,
  ivory,
  scar,
  gold,
  bone,
  ash,
  garnet,
  lip,
  PI,
  tau,
  sides,
  point,
  add,
  path,
  lerp,
} from './craft.js';
import { nacre } from './pelagic.js';
import { ease } from '../kinematics.js';

const nickel = [0x796e61, 0.71, 0.41],
  frame = [0x27262d, 0.65, 0.48],
  cinder = [0x423f40, 0.58, 0.42],
  amber = [0xc38f46, 0.53, 0.51],
  basalt = [0x202127, 0.34, 0.65],
  fibre = [0x684c45, 0.18, 0.66];

export function flightDeck(u, high) {
  const c = (u.kind === 'roost' ? claywork : craft)(u.team, high);
  const { body: g, group, paint, light, disc, ring, rod, box, beam, keel, tube, ball } = c;
  if (u.kind === 'hangar') {
    box(g, black, [0, 0.043, 0], [3.219, 0.119, 3.281], null, 0.069);
    disc(g, voids, [0, 0.107, 0], 1.197, 0.051);
    ring(g, iron, [0, 0.159, 0], 1.226, 0.082);
    ring(g, amber, [0, 0.174, 0], 1.107, 0.022);
    const lift = group(g, 'elevator', [0, 0.156, 0]);
    disc(lift, cinder, [0, 0, 0], 1.098, 0.081);
    for (let j = 0; j < 18; j++) {
      const a = (j * tau) / 18;
      box(lift, j % 3 === 0 ? light : nickel, point(0.974, a, 0.048), [0.114, 0.016, 0.05], [0, a, 0]);
    }
    box(lift, black, [0, 0.04, 0], [0.064, 0.017, 1.57]);
    for (const s of sides) {
      // Two telescoping steel leaves nest under the side armatures.
      const leaf = group(g, 'leaf' + s, [s * 0.608, 0.296, 0]);
      box(leaf, iron, [0, 0, 0], [1.182, 0.113, 2.346], null, 0.032);
      box(leaf, cinder, [s * 0.023, 0.058, 0], [0.96, 0.031, 2.238], null, 0.021);
      box(leaf, paint, [-s * 0.49, 0.068, 0], [0.107, 0.03, 2.294]);
      for (let i = -3; i <= 3; i++) {
        const z = 0.313 * i;
        box(leaf, i === 0 ? nickel : black, [0, 0.082, z], [0.946, 0.031, 0.015]);
        box(
          leaf,
          i % 2 ? amber : nickel,
          [-s * 0.398, 0.082, z + 0.132],
          [0.094, 0.024, 0.067],
          [0, s * 0.209, 0],
        );
        if (high)
          for (const t of sides)
            box(leaf, iron, [s * 0.131, 0.078, z + 0.071 + t * 0.038], [0.493, 0.023, 0.022]);
      }
      ring(leaf, amber, [-s * 0.605, 0.09, 0], 0.675, 0.021, [PI / 2, 0, (-s * PI) / 2], PI);
      box(leaf, amber, [s * 0.085, 0.093, 0], [0.308, 0.016, 0.033]);
      const spine = group(g, 'sill' + s, [s * 1.448, 0.326, 0]);
      keel(spine, frame, [
        [0, 0.023, -1.697, 0.508, 0.526],
        [0, 0.126, -1.076, 0.548, 0.722],
        [0, 0.126, 1.017, 0.59, 0.716],
        [0, -0.062, 1.647, 0.434, 0.349],
      ]);
      for (let j = 0; j < 5; j++) {
        const z = -0.891 + j * 0.515;
        box(spine, j === 0 ? iron : paint, [0, 0.464, z], [0.484, 0.187, 0.469], null, 0.059);
        for (let i = -2; i <= 2; i++)
          box(spine, i === 0 && j === 4 ? light : black, [0, 0.561, z + 0.071 * i], [0.31, 0.026, 0.037]);
        beam(spine, nickel, [s * 0.127, 0.368, z], [s * 0.315, -0.253, z + 0.196], 0.093, 0.119);
        box(spine, black, [s * 0.304, -0.233, z + 0.19], [0.242, 0.143, 0.237]);
        if (high) {
          for (const t of sides)
            box(spine, iron, [s * 0.282, 0.15, z + t * 0.151], [0.059, 0.331, 0.051]);
          tube(
            spine,
            copper,
            [
              [s * 0.081, 0.446, z - 0.122],
              [s * 0.31, 0.39, z - 0.122],
              [s * 0.311, 0.28, z - 0.108],
            ],
            0.028,
          );
        }
      }
      const z = -1.502;
      const tower = group(g, 'tower' + s, [s * 1.401, 0, z]);
      const h = s > 0 ? 1.369 : 1.826;
      keel(tower, iron, [
        [0, 0.04, 0, 0.838, 0.657],
        [0, 0.376, 0, 0.744, 0.669],
        [0, 0.801, -0.014, 0.546, 0.478],
        [-s * 0.093, h, -0.056, 0.47, 0.41],
      ]);
      for (const t of sides) {
        keel(tower, paint, [
          [t * 0.311, 0.47, 0, 0.172, 0.498],
          [t * 0.22, 0.92, 0, 0.173, 0.486],
          [t * 0.191 - 0.098 * s, h - 0.038, -0.046, 0.106, 0.389],
        ]);
        beam(tower, nickel, [t * 0.304, 0.513, 0.269], [t * 0.167 - s * 0.095, h, 0.156], 0.049, 0.061);
      }
      box(tower, black, [-s * 0.092, h, 0.002], [0.59, 0.19, 0.624], null, 0.043);
      box(tower, paint, [-s * 0.092, h + 0.134, 0.002], [0.651, 0.106, 0.636], null, 0.029);
      for (let j = -2; j <= 2; j++)
        box(tower, j === 1 ? gold : light, [j * 0.102 - s * 0.092, h, 0.314], [0.081, 0.048, 0.026]);
      for (let j = 0; j < 3; j++) {
        const p = [s * 0.106 - 0.086 * j, h + 0.159, 0],
          q = add(p, [0, 0.22 + 0.094 * j, 0]);
        rod(tower, black, p, q, 0.026, 0.014);
        ball(tower, j === 2 ? light : copper, q, 0.021, null, 6);
      }
      box(g, iron, [s * 0.587, 0.21, 1.473], [1.049, 0.235, 0.465], null, 0.079);
      box(g, paint, [s * 0.833, 0.268, 1.498], [0.468, 0.306, 0.407], null, 0.048);
      box(g, light, [s * 0.509, 0.274, 1.716], [0.142, 0.034, 0.022]);
    }
    keel(g, frame, [
      [0, 0.149, -1.756, 2.445, 0.217],
      [0, 0.408, -1.524, 2.453, 0.729],
      [0, 0.408, -1.286, 2.384, 0.646],
    ]);
    for (let i = -3; i <= 3; i++) {
      box(g, i % 2 ? paint : nickel, [i * 0.294, 0.701, -1.461], [0.258, 0.218, 0.311], null, 0.051);
      box(g, i % 2 ? voids : light, [i * 0.294, 0.586, -1.271], [0.207, 0.045, 0.118]);
    }
  } else if (u.kind === 'roost') {
    const { shell, tooth } = nacre(c);
    disc(g, muscle, [0, 0.117, 0], 1.623, 0.198, 1.52, 18);
    ring(g, scar, [0, 0.198, 0], 1.297, 0.286);
    ring(g, lip, [0, 0.21, 0], 0.94, 0.094);
    const nest = group(g, 'elevator', [0, 0.211, 0]);
    ball(nest, flesh, [0, 0, 0], [1.07, 0.103, 1.07]);
    for (let j = 0; j < 8; j++) {
      const a = PI * j * 0.25;
      const pod = group(g, 'sepal' + j, point(1.403, a, 0.156), [0.056, a, 0]);
      pod.rotation.order = 'YXZ';
      const h = j === 4 ? 1.886 : j % 2 ? 1.163 : 1.52;
      const fn = (u, v) => {
        const x = 2 * u - 1;
        return [
          (0.515 + 0.09 * Math.sin(v * PI)) * (1 - 0.602 * v * v) * x + 0.153 * Math.sin(v * PI),
          h * (v - 0.161 * x * x * v ** 3),
          0.443 * Math.sin(PI * v) - 0.896 * v ** 2 - 0.253 * x * x * (1 - 0.731 * v),
        ];
      };
      shell(pod, j % 3 === 1 ? ash : bone, fn, high ? 9 : 6, 0.031);
      const vein = (u, v) => add(fn(u, v), [0, -0.016, -0.096]);
      shell(pod, j % 3 === 0 ? paint : fibre, vein, 4, 0.024, lip);
      for (const b of [0.128, 0.865]) {
        tube(
          pod,
          ivory,
          path(12, (v) => fn(b, v)),
          0.055,
          0.019,
        );
        tube(
          pod,
          scar,
          path(12, (v) => vein(b, v * 0.94)),
          0.091,
          0.034,
        );
        if (high)
          for (let i = 0; i < 6; i++)
            ball(pod, i === 2 ? light : lip, fn(b, 0.127 + 0.118 * i), 0.031, null, 8);
      }
      tooth(
        pod,
        fn(0.512, 0.712),
        add(fn(0.512, 1), [0.06, 0.153, -0.161]),
        0.072,
        ivory,
        [0.037, 0.116, 0.02],
      );
      const p = point(1.437, a, 0.138);
      ball(g, j % 2 ? flesh : scar, p, [0.615, 0.308, 0.311], [0, a, 0]);
      for (const t of sides) {
        tube(
          g,
          j % 2 ? fibre : lip,
          [
            p,
            point(1.618, a + t * 0.164, 0.119),
            point(1.777, a + t * 0.361, 0.057),
            point(1.909, a + t * 0.599, 0.031),
          ],
          0.133,
          0.034,
        );
        tooth(g, point(1.594, a + t * 0.277, 0.098), point(1.762, a + t * 0.371, 0.494), 0.101, bone);
      }
    }
  } else {
    // An elevated split stator with a continuous axial gap. The ribs
    // bend away from the launch cylinder as the central bearing lifts.
    disc(g, black, [0, 0.076, 0], 1.506, 0.133, 1.314, 12);
    for (let j = 0; j < 3; j++)
      ring(g, j === 1 ? paint : iron, [0, 0.186, 0], 1.232 + j * 0.094, 0.047, [PI / 2, 0, 0], tau, 12);
    const rotor = group(g, 'elevator', [0, 0.224, 0]);
    disc(rotor, frame, [0, 0, 0], 1.161, 0.109, 1.106, 12);
    for (let j = 0; j < 3; j++) {
      ring(rotor, j === 1 ? light : iron, [0, 0.071, 0], 0.204 + 0.146 * j, 0.026);
      const a = (tau * j) / 3 + PI;
      const bridge = group(g, 'pier' + j, point(1.403, a, 0.097), [0, a, 0]);
      const h = j ? 1.772 : 2.54;
      keel(bridge, black, [
        [0, 0, 0.038, 0.607, 0.809],
        [0.043, 0.406, 0.155, 0.516, 0.551],
        [0.123, h * 0.573, 0.339, 0.333, 0.265],
        [0.113, h, -0.063, 0.154, 0.098],
      ]);
      for (const s of sides) {
        keel(bridge, paint, [
          [s * 0.313, 0, 0.069, 0.182, 0.439],
          [s * 0.298, 0.589, 0.321, 0.186, 0.421],
          [s * 0.211 + 0.124, h * 0.856, 0.174, 0.113, 0.135],
          [0.136 + s * 0.159, h * 1.053, -0.126, 0.076, 0.093],
        ]);
        beam(bridge, edge, [s * 0.366, 0.276, 0.124], [s * 0.156 + 0.127, h, -0.159], 0.044, 0.057);
        beam(bridge, iron, [s * 0.356, 0.447, 0.189], [s * 0.566, 0.008, 0.054], 0.139, 0.143);
        if (high)
          for (let i = 0; i < 7; i++) {
            const f = i / 7;
            beam(
              bridge,
              i % 2 ? copper : edge,
              [s * 0.244 + 0.097 * f, 0.647 + f * h * 0.482, 0.165],
              [s * 0.147 + 0.097 * f, 0.657 + f * h * 0.482, 0.341],
              0.044,
              0.033,
            );
          }
      }
      const vane = group(bridge, 'stator' + j, [0, 0.673, 0.059]);
      for (let i = -2; i <= 2; i++) {
        keel(vane, i === 0 ? paint : iron, [
          [i * 0.141, 0, 0, 0.113, 0.172],
          [i * 0.132, 0.252, -0.463, 0.107, 0.151],
          [i * 0.078, 0.531 - 0.078 * Math.abs(i), -0.6, 0.089, 0.071],
        ]);
        box(
          vane,
          i === 0 ? garnet : light,
          [i * 0.078, 0.531 - 0.078 * Math.abs(i), -0.601],
          [0.061, 0.08, 0.065],
        );
      }
      ball(bridge, garnet, [0.116, h, -0.065], 0.044, null, 7);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      box(rotor, i % 4 === 0 ? garnet : paint, point(0.822, a, 0.087), [0.179, 0.081, 0.447], [0, a, 0]);
    }
  }
  return c.finish();
}
export function deckPose(b, u, p) {
  const open = p.line?.door ?? 0;
  const rise = ease(((u.progress ?? 0) - 0.405) / 0.326);
  const lift = b.elevator;
  lift.position.y = lift.userData.rest.p.y + rise * 0.207 * open;
  if (u.kind === 'hangar') {
    for (const s of sides) {
      const door = b['leaf' + s];
      door.position.x = s * (0.608 + 0.764 * open);
      door.position.y = 0.296 - 0.087 * open;
      door.scale.x = 1 - 0.559 * open;
    }
  } else if (u.kind === 'roost') {
    for (let i = 0; i < 8; i++) {
      const leaf = b['sepal' + i];
      leaf.rotation.x = 0.056 + 0.451 * open + 0.019 * Math.sin(p.time * 1.8 + i * 0.81);
    }
  } else {
    lift.rotation.y = (p.line?.fraction ?? 0) * tau;
    for (let i = 0; i < 3; i++) b['stator' + i].rotation.x = 0.959 * open;
  }
}
