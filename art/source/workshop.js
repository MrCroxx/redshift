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
  warm,
  cold,
  steel,
  chrome,
  glass,
} from './tooling.js';

// A pair of inclined service galleries flanks the open assembly line.
// The arm carriages ride on rails inside, leaving the exit clear.
function gallery(p, s) {
  p.box(1.181 * s, 0.394, -0.051, 0.608, 0.774, 2.784, shadow, 0.086, 0.953);
  for (let j = 0; j < 5; j++) {
    const z = -1.095 + j * 0.516;
    p.at(1.484 * s, 0, z, (s * Math.PI) / 2, () => {
      p.box(0, 0.318, 0, 0.471, 0.563, 0.342, frame, 0.043, 0.9);
      p.box(0, 0.215, 0.127, 0.398, 0.331, 0.148, skin, 0.024, 0.9);
      p.box(0, 0.468, 0.149, 0.389, 0.183, 0.062, black, 0.012);
      for (let i = -4; i <= 4; i++) p.box(i * 0.038, 0.467, 0.194, 0.013, 0.14, 0.034, steel);
      p.box(0, 0.603, 0.045, 0.423, 0.081, 0.253, j === 3 ? paint : plate, 0.018);
      p.box(0, 0.303, 0.204, 0.138, 0.018, 0.021, j % 2 ? warm : frame);
      for (const d of sides) p.rod([0.2 * d, 0.061, 0.174], [0.2 * d, 0.597, 0.118], 0.023, steel);
    });
  }
  // Exposed jack, double bearing and protected light bars at the threshold.
  p.at(1.208 * s, 0, 1.303, 0, () => {
    p.box(0, 0.411, 0, 0.524, 0.736, 0.218, frame, 0.044, 0.93);
    p.box(0, 0.254, 0.136, 0.431, 0.394, 0.186, skin, 0.041, 0.92);
    p.box(0, 0.492, 0.111, 0.443, 0.109, 0.083, black, 0.018);
    for (let j = -3; j <= 3; j++) p.box(0.049 * j, 0.497, 0.158, 0.039, 0.021, 0.012, warm);
    p.ring(0, 0.697, 0.036, 0.068, 0.155, 0.254, plate, 40);
    p.ring(0, 0.697, 0.162, 0.049, 0.095, 0.046, steel, 32);
    p.rod([0, 0.697, 0.104], [0, 0.697, 0.198], 0.049, shadow, 16);
    p.studs(0, 0.697, 0.166, 0.126, 12, 0.012, frame);
    for (let d of sides) {
      p.box(d * 0.141, 0.283, 0.225, 0.069, 0.263, 0.046, shadow, 0.009);
      p.box(d * 0.141, 0.238, 0.252, 0.016, 0.12, 0.013, plate);
    }
    p.box(0, 0.274, 0.231, 0.136, 0.094, 0.031, paint, 0.012);
    p.box(0, 0.274, 0.248, 0.059, 0.027, 0.012, frame);
    p.studs(0, 0.697, 0.201, 0.031, 6, 0.006, steel);
    for (let d of sides)
      for (let h of [0.141, 0.39]) p.rod([d * 0.145, h, 0.243], [d * 0.145, h, 0.269], 0.012, steel, 6);
    p.rod([-0.051, 0.689, 0.01], [-s * 0.343, 1.09, -0.114], 0.074, steel);
    p.rod([-s * 0.22, 0.96, -0.064], [-s * 0.512, 1.286, -0.132], 0.096, frame);
  });
  // Triangular brackets carry the cantilevered roof. Insulated cable
  // looms run along the inside of the gallery above the carriage rail.
  for (let j = 0; j < 5; j++) {
    const z = (j - 2) * 0.489;
    p.box(0.88 * s, 0.514, z, 0.089, 0.443, 0.458, frame, 0.014);
    p.box(0.828 * s, 0.539, z, 0.026, 0.291, 0.354, shadow, 0.005);
    for (let k = 0; k < 5; k++) p.box(0.807 * s, 0.461 + k * 0.046, z, 0.028, 0.016, 0.261, plate);
    p.box(0.855 * s, 0.719, z, 0.184, 0.049, 0.46, skin, 0.012);
    p.box(0.851 * s, 0.75, z, 0.051, 0.019, 0.288, j % 2 ? steel : warm);
    p.rod([0.966 * s, 0.732, z], [0.869 * s, 1.253, z], 0.048, frame);
    p.rod([1.326 * s, 0.686, z], [0.866 * s, 1.204, z], 0.032, steel);
    p.rod([1.068 * s, 0.717, z], [1.274 * s, 0.941, z], 0.038, frame);
  }
  for (const h of [0.796, 0.859])
    p.hose(
      [
        [0.98 * s, h, -1.09],
        [0.924 * s, h, -0.509],
        [0.952 * s, h, 0.193],
        [0.953 * s, h, 0.759],
        [1.057 * s, h, 1.122],
      ],
      0.021,
      black,
      18,
    );
  // Panels follow a common hinge line. The recessed intakes, service strips
  // and shutters all use the same local frame so they stay flush.
  p.module('canopy' + s, () => canopy(p, s));
  feed(p, s);
}

function canopy(p, s) {
  p.at(
    1.118 * s,
    1.105,
    -0.078,
    0,
    () => {
      p.box(0, 0, 0, 1.309, 0.203, 2.696, frame, 0.068);
      for (let j = 0; j < 7; j++) {
        const z = (j - 3) * 0.369;
        p.box(
          0,
          0.105,
          z,
          1.207,
          0.098,
          0.361,
          [shadow, skin, skin, plate, skin, skin, plate][j],
          0.028,
          0.982,
        );
        for (let d of sides) {
          p.box(0.49 * d, 0.153, z, 0.067, 0.018, 0.311, frame, 0.005);
          p.box(0.49 * d, 0.17, z, 0.043, 0.029, 0.073, steel, 0.006);
          for (let k of sides) p.cyl(0.433 * d, 0.157, z + k * 0.123, 0.01, 0.009, shadow, 6);
        }
        if (j < 2) {
          p.box(0, 0.155, z, 0.746, 0.043, 0.299, black, 0.019);
          for (let k = 0; k < 13; k++)
            p.box((k - 6) * 0.053, 0.185, z, 0.025, 0.028, 0.257, plate, 0.008);
        } else {
          p.box(-s * 0.267, 0.158, z, 0.146, 0.021, 0.031, frame, 0.005);
          p.box(s * 0.112, 0.157, z, 0.005, 0.007, 0.347, shadow);
        }
      }
      for (const d of sides) {
        const roof = (h, w, a, b) => [
          [-w, h, a],
          [w, h, a + 0.128 * s],
          [w, h, b + 0.128 * s],
          [-w, h, b],
        ];
        p.at(0.228 * d, 0, 0.264, 0, () => {
          p.layers(
            [
              roof(0.158, 0.213, -0.87, 0.79),
              roof(0.204, 0.191, -0.733, 0.682),
              roof(0.214, 0.162, -0.718, 0.652),
            ],
            skin,
            true,
          );
          p.layers([roof(0.212, 0.169, 0.267, 0.437), roof(0.219, 0.166, 0.267, 0.437)], paint);
          p.layers([roof(0.212, 0.169, 0.468, 0.494), roof(0.219, 0.166, 0.468, 0.494)], white);
          for (let k = 0; k < 7; k++) p.box(0, 0.216, -0.443 + 0.043 * k, 0.193, 0.012, 0.021, frame);
        });
      }
      for (const d of sides) {
        p.box(0.618 * d, 0.112, 0, 0.051, 0.089, 2.535, steel, 0.011);
        for (let i = 0; i < 5; i++)
          p.box(0.62 * d, 0.161, (i - 2) * 0.559, 0.079, 0.052, 0.112, shadow, 0.013);
      }
      p.box(0, 0, 1.341, 1.135, 0.127, 0.09, skin, 0.018);
      p.box(0, 0.006, 1.392, 0.825, 0.068, 0.017, black);
      for (let j = -3; j <= 3; j++) p.box(j * 0.107, 0.008, 1.404, 0.093, 0.024, 0.01, cold);
      for (let j = -2; j <= 2; j++) p.box(-0.632 * s, -0.046, j * 0.492, 0.058, 0.029, 0.353, cold);
    },
    0,
    -0.704 * s,
  );
}

function feed(p, s) {
  p.hose(
    [
      [1.483 * s, 0.584, 1.11],
      [1.511 * s, 0.757, 1.28],
      [1.148 * s, 0.888, 1.319],
      [0.893 * s, 1.034, 1.166],
    ],
    0.028,
    black,
  );
  for (let i = 0; i < 2; i++) {
    const x = s * (0.901 + i * 0.173);
    p.cyl(x, 1.416, -1.278, 0.044, 0.438, frame);
    p.cyl(x, 1.746, -1.278, 0.009, 0.39 + i * 0.267, steel);
    p.cyl(x, 1.952 + i * 0.133, -1.278, 0.014, 0.031, i === 0 ? warm : plate);
  }
}
function manipulator(p, s, z) {
  p.at(0, 0, z, 0, () => {
    p.box(0.797 * s, 0.32, 0, 0.238, 0.213, 0.477, frame, 0.037);
    p.cyl(0.794 * s, 0.452, 0, 0.129, 0.126, steel, 20, 0.74);
    const joints = [
      [0.796 * s, 0.538, 0],
      [0.707 * s, 1.076, -0.06],
      [0.34 * s, 0.838, -0.03],
      [0.241 * s, 0.674, 0.018],
    ];
    for (const d of sides) {
      p.rod([0.835 * s, 0.52, 0.057 * d], [0.745 * s, 0.972, 0.054 * d - 0.05], 0.034, frame);
      p.rod([0.772 * s, 0.597, 0.057 * d], [0.736 * s, 0.892, 0.054 * d - 0.05], 0.018, chrome);
    }
    p.hose(
      [
        [0.878 * s, 0.381, -0.164],
        [0.851 * s, 0.877, -0.167],
        [0.708 * s, 1.178, -0.112],
        [0.317 * s, 0.923, -0.067],
        [0.24 * s, 0.711, -0.019],
      ],
      0.024,
      black,
      18,
    );
    for (let i = 0; i < joints.length; i++) {
      const [x, y, v] = joints[i],
        r = [0.11, 0.102, 0.073, 0.048][i];
      if (i) p.rod(joints[i - 1], joints[i], r * 0.941, i === 2 ? white : plate, 8);
      p.rod([x, y, v - r], [x, y, v + r], r, frame, 20);
      p.ring(x, y, v + r, 0.46 * r, 0.92 * r, 0.027, i === 1 ? paint : steel, 24);
      p.rod([x, y, v + r], [x, y, v + r + 0.02], 0.38 * r, shadow, 12);
      p.studs(x, y, v + r + 0.014, r * 0.708, 6, r * 0.091, frame);
    }
    p.rod(joints.at(-1), [0.148 * s, 0.572, 0.048], 0.029, chrome, 12);
    p.rod([0.148 * s, 0.572, 0.048], [0.117 * s, 0.539, 0.061], 0.014, warm);
  });
}

export function workshop() {
  const p = new Tooling('Assembly line');
  p.box(0, 0.064, 0, 3.077, 0.149, 2.903, frame, 0.126);
  p.box(0, 0.727, -1.216, 2.575, 1.238, 0.46, shadow, 0.062, 0.923);
  p.box(0, 1.362, -1.178, 1.892, 0.203, 0.49, skin, 0.044);
  for (let j = -4; j <= 4; j++) {
    p.box(0.163 * j, 0.729, -0.963, 0.151, 1.091, 0.066, j % 2 ? skin : frame, 0.014);
    p.box(0.163 * j, 1.319, -0.917, 0.144, 0.024, 0.034, j % 3 ? warm : frame);
    p.box(0.163 * j, 1.469, -1.166, 0.144, 0.031, 0.298, frame, 0.008);
    p.box(0.163 * j, 0.753, -1.455, 0.141, 0.91, 0.09, plate, 0.016);
    for (let k = 0; k < 6; k++) p.box(0.163 * j, 0.469 + 0.097 * k, -1.507, 0.121, 0.043, 0.039, frame);
  }
  p.box(0, 0.894, -0.895, 0.929, 0.471, 0.088, black, 0.039);
  for (let j = -3; j <= 3; j++) p.box(0.12 * j, 0.917, -0.838, 0.101, 0.289, 0.044, glass, 0.013);
  for (const s of sides) {
    p.moving('gallery' + s, () => gallery(p, s));
    for (const d of sides)
      p.rod(
        [s * (0.801 + d * 0.046), 0.209, -1.021],
        [s * (0.801 + d * 0.046), 0.209, 1.275],
        0.029,
        steel,
        10,
      );
    for (let j = -2; j <= 2; j++) {
      p.box(s * 0.873, 0.28, j * 0.45, 0.053, 0.181, 0.196, skin, 0.014);
      p.box(s * 0.858, 0.373, j * 0.45, 0.026, 0.013, 0.124, warm);
    }
    for (let j = 0; j < 17; j++) {
      const z = -0.884 + 0.126 * j;
      p.rod([s * 0.192, 0.171, z], [s * 0.627, 0.171, z], 0.051, steel, 12);
      p.box(0.662 * s, 0.18, z, 0.053, 0.112, 0.111, j % 2 ? shadow : plate, 0.012);
    }
    p.at(
      0.371 * s,
      0.083,
      1.451,
      0,
      () => {
        p.box(0, 0, 0, 0.669, 0.103, 0.794, shadow, 0.017);
        for (let j = 0; j < 7; j++) {
          const z = (j - 3) * 0.109;
          p.box(0, 0.056, z, 0.561, 0.045, 0.102, plate, 0.008);
          for (const d of sides) {
            p.box(0.312 * d, 0.066, z, 0.034, 0.055, 0.102, frame);
            if (j % 3 === 0) p.box(0.312 * d, 0.094, z, 0.021, 0.012, 0.039, warm);
          }
        }
      },
      0.266,
    );
    p.moving(s < 0 ? 'port' : 'starboard', () => manipulator(p, s, s > 0 ? 0.297 : 0.013));
  }
  for (let i = 0; i < 12; i++) {
    const z = -0.805 + i * 0.172;
    p.box(0, 0.152, z, 0.321, 0.048, 0.164, shadow, 0.012);
    p.box(0, 0.173, z, 0.146, 0.026, 0.125, black, 0.009);
    for (let j = 0; j < 4; j++) p.box(0, 0.193, z - 0.046 + j * 0.031, 0.121, 0.017, 0.011, skin);
  }
  for (const s of sides) {
    p.box(0.172 * s, 0.188, 0.012, 0.019, 0.017, 2.062, chrome);
    for (let j = 0; j < 3; j++) {
      const z = 0.715 + j * 0.141;
      p.box(0.184 * s, 0.194, z, 0.031, 0.026, 0.041, warm);
    }
  }
  // An unfinished armoured keel between the welding heads.
  p.box(0, 0.283, -0.046, 0.843, 0.144, 1.192, black, 0.099);
  p.box(0, 0.401, -0.034, 0.856, 0.171, 1.239, frame, 0.12, 0.796);
  for (const s of sides)
    for (let i = 0; i < 6; i++) {
      p.box(
        s * 0.321,
        0.466,
        -0.492 + i * 0.177,
        0.155,
        0.092,
        0.168,
        i === 5 ? white : plate,
        0.019,
        0.87,
      );
      p.box(s * 0.354, 0.517, -0.492 + i * 0.177, 0.037, 0.016, 0.101, shadow);
    }
  for (let i = -3; i <= 3; i++) p.box(0, 0.488, i * 0.137, 0.406, 0.059, 0.088, steel, 0.011);
  p.box(0, 0.382, 0.56, 0.476, 0.116, 0.087, skin, 0.014, 0.85, -0.015);
  p.box(0, 0.389, 0.597, 0.334, 0.057, 0.033, shadow, 0.009);
  for (let j = -2; j <= 2; j++) p.box(0.061 * j, 0.391, 0.619, 0.038, 0.023, 0.012, steel);
  p.cyl(0, 0.523, -0.206, 0.228, 0.082, shadow, 32);
  p.cyl(0, 0.567, -0.206, 0.179, 0.024, steel, 32);
  p.cyl(0, 0.581, -0.206, 0.151, 0.011, black, 32);
  for (const s of sides) {
    p.at(s * 0.71, 1.284, -1.167, 0, () => {
      p.box(0, 0.19, 0, 0.449, 0.759, 0.627, frame, 0.053, 0.763, -0.096);
      p.box(0, 0.525, -0.061, 0.399, 0.225, 0.57, skin, 0.032, 0.871, -0.046);
      p.box(0, 0.632, -0.085, 0.278, 0.049, 0.391, black, 0.016);
      for (let i = 0; i < 8; i++) p.box(0, 0.662, -0.24 + 0.043 * i, 0.236, 0.027, 0.018, steel);
      p.box(0, 0.451, 0.189, 0.243, 0.028, 0.032, warm);
      p.rod([0.164 * s, 0.393, 0.147], [0.164 * s, 1.014, 0.108], 0.011, steel);
      p.cyl(0.164 * s, 1.012, 0.108, 0.017, 0.034, warm, 8);
    });
  }
  return [p];
}
