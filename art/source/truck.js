import {
  Tooling,
  sides,
  skin,
  shadow,
  plate,
  frame,
  black,
  paint,
  white,
  cold,
  warm,
  steel,
  chrome,
  glass,
} from './tooling.js';
import { TAU } from '../../web/geometry.js';
export const axles = [-0.497, -0.08, 0.384];
// Folded above the starboard cassette. The same hard points are used
// for the link lengths, the moving meshes and the arc-welder socket.
export const shoulder = [0.155, 0.77, 0.121],
  elbow = [0.155, 0.874, -0.625],
  torch = [0.155, 0.874, 0.411];

function serviceArm(p) {
  function hinge([x, y, z]) {
    p.rod([x - 0.069, y, z], [x + 0.069, y, z], 0.067, frame, 14);
    for (const s of sides) {
      p.rod([x + s * 0.068, y, z], [x + s * 0.077, y, z], 0.052, steel, 14);
      p.rod([x + s * 0.077, y, z], [x + s * 0.082, y, z], 0.033, paint, 10);
    }
  }
  p.cyl(0.155, 0.704, 0.121, 0.105, 0.096, frame, 12);
  p.moving('boom', () => {
    hinge(shoulder);
    for (const s of sides) {
      const x = shoulder[0] + s * 0.047;
      p.rod([x, shoulder[1], shoulder[2]], [x, elbow[1], elbow[2]], 0.033, plate, 8);
    }
    p.rod(shoulder, [0.155, 0.83, -0.312], 0.051, skin, 8);
    p.rod([0.155, 0.83, -0.312], elbow, 0.026, chrome, 8);
  });
  p.moving('wand', () => {
    hinge(elbow);
    p.box(0.155, 0.874, -0.291, 0.08, 0.078, 0.641, frame, 0.019);
    p.box(0.155, 0.916, -0.329, 0.064, 0.015, 0.399, skin, 0.007);
    for (const z of [-0.149, -0.065]) p.box(0.155, 0.874, z, 0.088, 0.085, 0.031, paint, 0.009);
    p.rod([0.155, 0.874, 0.021], [0.155, 0.874, 0.329], 0.026, chrome, 10);
    p.rod([0.155, 0.874, 0.25], [0.155, 0.874, 0.373], 0.05, frame, 10);
    p.rod([0.155, 0.874, 0.373], torch, 0.023, steel, 10);
  });
}
export function truck() {
  const p = new Tooling('Extractor');
  p.box(0, 0.229, -0.039, 0.74, 0.227, 1.361, frame, 0.091, 0.888);
  for (const s of sides) {
    for (const [i, z] of axles.entries()) {
      const x = s * 0.374;
      p.rod([0, 0.185, z], [x, 0.185, z], 0.061, steel);
      p.moving('wheel' + s + '_' + i, () => {
        p.rod([x - s * 0.118, 0.185, z], [x + s * 0.106, 0.185, z], 0.163, black, 24);
        p.at(x, 0.185, z, (s * Math.PI) / 2, () => {
          p.ring(0, 0, 0.108, 0.079, 0.137, 0.037, frame, 20);
          p.ring(0, 0, 0.127, 0.069, 0.107, 0.024, plate, 16);
          p.rod([0, 0, 0.088], [0, 0, 0.153], 0.059, steel, 10);
          p.studs(0, 0, 0.143, 0.088, 10, 0.009, chrome);
          for (let j = 0; j < 20; j++) {
            const a = (j * TAU) / 20;
            p.at(
              0.17 * Math.cos(a),
              0.17 * Math.sin(a),
              0,
              0,
              () => {
                p.box(0, 0, 0, 0.031, 0.044, 0.234, black);
                p.box(0.014, 0, 0, 0.009, 0.029, 0.166, frame);
              },
              0,
              a,
            );
          }
        });
      });
      p.box(x, 0.391, z, 0.249, 0.067, 0.398, skin, 0.029, 0.86);
      p.at(x, 0.428, z, 0, () => {
        p.box(0, 0, 0, 0.241, 0.039, 0.386, i === 0 ? plate : skin, 0.031, 0.63, -0.036);
        if (i === 0) p.box(0, 0.018, 0, 0.164, 0.014, 0.078, paint, 0.007);
        for (const d of sides) p.cyl(0.076 * d, 0.022, 0.081, 0.008, 0.01, steel, 6);
      });
    }
    p.box(s * 0.305, 0.483, -0.318, 0.106, 0.246, 0.782, frame, 0.029, 0.861);
    for (let j = 0; j < 6; j++) p.box(s * 0.356, 0.534, -0.615 + j * 0.112, 0.034, 0.123, 0.029, steel);
    p.box(s * 0.191, 0.399, 0.572, 0.081, 0.016, 0.031, warm, 0.008);
    p.at(s * 0.324, 0.331, 0.591, -s * 0.24, () => {
      p.box(0, 0, 0, 0.126, 0.171, 0.334, frame, 0.026, 0.92);
      p.box(0, 0.091, 0, 0.093, 0.044, 0.213, skin, 0.014);
      p.box(0, 0.011, 0.17, 0.062, 0.013, 0.016, cold);
    });
    // Saw heads are open between the teeth, with recessed spindle hubs.
    p.rod([s * 0.334, 0.355, 0.584], [s * 0.271, 0.233, 0.809], 0.063, steel, 12);
    p.moving(s < 0 ? 'cutterL' : 'cutterR', () => {
      p.at(s * 0.232, 0.202, 0.815, (s * Math.PI) / 2, () => {
        p.ring(0, 0, 0, 0.077, 0.159, 0.143, shadow, 24);
        p.ring(0, 0, 0.078, 0.071, 0.149, 0.019, steel, 24);
        p.ring(0, 0, 0.089, 0.064, 0.118, 0.019, skin, 20);
        p.rod([0, 0, -0.083], [0, 0, 0.116], 0.065, frame, 14);
        p.studs(0, 0, 0.102, 0.088, 8, 0.009, chrome);
        for (let j = 0; j < 12; j++) {
          const a = (j * TAU) / 12;
          p.at(
            0.169 * Math.cos(a),
            0.169 * Math.sin(a),
            0,
            0,
            () => {
              p.box(0, 0, 0, 0.055, 0.051, 0.162, steel, 0.009);
              p.box(0.026, 0, 0, 0.022, 0.021, 0.15, white, 0.006);
            },
            0,
            a + 0.28,
          );
        }
      });
    });
  }
  // Uncrewed wedge nose. Recess the stereo pair under the upper lip.
  const nose = (y, w, f, rear) => [
    [-w, y, rear],
    [w, y, rear],
    [w, y, f - 0.14],
    [w * 0.62, y, f],
    [-w * 0.62, y, f],
    [-w, y, f - 0.14],
  ];
  p.layers(
    [
      nose(0.286, 0.328, 0.656, -0.051),
      nose(0.369, 0.314, 0.631, -0.052),
      nose(0.504, 0.259, 0.364, -0.03),
      nose(0.535, 0.224, 0.298, 0.004),
    ],
    skin,
    true,
  );
  for (const s of sides) {
    p.at(
      0.142 * s,
      0.453,
      0.473,
      0,
      () => {
        p.box(0, 0, 0, 0.181, 0.027, 0.294, s < 0 ? plate : skin, 0.019, 0.93, -0.018);
        p.box(0, 0.015, -0.073, 0.13, 0.012, 0.088, shadow, 0.008);
        for (let j = 0; j < 4; j++) p.box(0, 0.022, -0.101 + j * 0.018, 0.124, 0.009, 0.007, steel);
        p.box(0, 0.017, 0.086, 0.148, 0.011, 0.029, s < 0 ? paint : white, 0.006);
      },
      0.463,
    );
    p.hose(
      [
        [s * 0.28, 0.38, 0.312],
        [s * 0.285, 0.46, 0.42],
        [s * 0.318, 0.44, 0.585],
        [s * 0.293, 0.331, 0.71],
      ],
      0.014,
      black,
    );
    p.rod([s * 0.259, 0.397, 0.407], [s * 0.232, 0.245, 0.781], 0.024, chrome);
    p.rod([s * 0.259, 0.397, 0.407], [s * 0.249, 0.343, 0.568], 0.038, frame);
  }
  p.box(0, 0.444, 0.511, 0.115, 0.074, 0.075, shadow, 0.012);
  for (const s of sides) {
    p.ring(s * 0.027, 0.455, 0.553, 0.014, 0.023, 0.023, steel, 14);
    p.rod([s * 0.027, 0.455, 0.547], [s * 0.027, 0.455, 0.565], 0.014, glass, 12);
  }
  p.box(0, 0.431, -0.316, 0.549, 0.239, 0.735, black, 0.038);
  // Curved paired ore cassettes, steel bands and a recessed service spine.
  for (const s of sides) {
    const x = s * 0.148;
    p.rod([x, 0.541, -0.715], [x, 0.541, 0.075], 0.141, plate, 16);
    p.rod([x, 0.541, -0.611], [x, 0.541, -0.516], 0.143, paint, 16);
    for (const z of [-0.682, -0.494, -0.15, 0.005]) {
      p.ring(x, 0.541, z, 0.136, 0.151, 0.031, frame, 16);
      p.box(x, 0.691, z, 0.084, 0.018, 0.038, steel, 0.007);
    }
    p.at(x, 0.548, -0.718, Math.PI, () => {
      p.ring(0, 0, 0, 0.048, 0.099, 0.041, frame, 18);
      p.studs(0, 0, 0.022, 0.073, 8, 0.008);
    });
    p.hose(
      [
        [x, 0.666, -0.668],
        [x, 0.705, -0.615],
        [x, 0.686, -0.107],
        [x, 0.603, 0.102],
      ],
      0.012,
      shadow,
    );
    p.at(
      s * 0.284,
      0.555,
      -0.293,
      0,
      () => {
        p.box(0, 0, 0, 0.117, 0.113, 0.745, skin, 0.023, 0.761);
        for (let i = 0; i < 8; i++) p.box(0.036 * s, 0.048, -0.096 + i * 0.039, 0.046, 0.019, 0.017, frame);
      },
      0,
      -s * 0.586,
    );
  }
  p.box(0, 0.624, -0.34, 0.081, 0.062, 0.767, frame, 0.014);
  p.moving('mast', () => {
    p.cyl(0, 0.661, -0.587, 0.033, 0.173, steel, 12);
    p.box(0, 0.747, -0.587, 0.133, 0.069, 0.091, frame, 0.017, 0.92);
    p.box(0, 0.751, -0.539, 0.096, 0.009, 0.014, warm);
    p.rod([0.037, 0.77, -0.581], [0.04, 0.866, -0.599], 0.004, shadow);
  });
  serviceArm(p);
  return [p];
}
