import {
  Tooling,
  sides,
  skin,
  shadow,
  plate,
  white,
  frame,
  steel,
  chrome,
  black,
  paint,
  warm,
  cold,
} from './tooling.js';
import { TAU } from '../../web/geometry.js';

// Sloped, segmented hull. Leave an open bay in the forward face.
function hull(p) {
  p.box(0, 1.33, -0.39, 2.81, 2.58, 1.95, shadow, 0.36, 0.69);
  p.cyl(0, 2.55, 0, 1.045, 0.26, frame, 8, 0.95, TAU / 16);
  p.cyl(0, 2.71, 0, 0.852, 0.09, shadow, 20);
  p.cyl(0, 2.773, 0, 0.659, 0.07, steel, 32);
  p.cyl(0, 2.809, 0, 0.603, 0.035, frame, 32);
  // Roof heat exchanger with a guarded axial fan and radial service covers.
  p.cyl(0, 2.833, 0, 0.544, 0.019, black, 48);
  p.cyl(0, 2.876, 0, 0.174, 0.094, steel, 24, 0.88);
  p.cyl(0, 2.936, 0, 0.128, 0.039, shadow, 24);
  p.moving('fan', () => {
    p.radial(18, (i) => {
      p.at(
        0,
        2.851,
        0.328,
        0.209,
        () => p.box(0, 0, 0, 0.089, 0.018, 0.342, i % 2 ? plate : skin, 0.011),
        0,
        -0.34,
      );
    });
  });
  for (const r of [0.245, 0.368, 0.482, 0.544])
    p.at(0, 2.894, 0, 0, () => p.ring(0, 0, 0, r - 0.009, r, 0.019, frame, 48), -Math.PI / 2);
  p.radial(6, () => {
    p.box(0, 2.902, 0.357, 0.031, 0.023, 0.397, steel, 0.005);
    p.cyl(0, 2.925, 0.551, 0.019, 0.023, frame, 6);
  });
  p.radial(12, (i) => {
    p.box(0, 2.801, 0.672, 0.206, 0.095, 0.124, i % 3 ? skin : plate, 0.017);
    p.box(0, 2.84, 0.68, 0.08, 0.024, 0.086, shadow);
    p.box(0, 2.82, 0.785, 0.184, 0.077, 0.097, i % 3 ? skin : paint, 0.013);
    for (let j = 0; j < 3; j++) p.box((j - 1) * 0.048, 2.862, 0.784, 0.022, 0.014, 0.056, frame);
    if (i % 3 === 0) p.box(0, 2.864, 0.836, 0.144, 0.018, 0.023, warm);
  });
  p.radial(8, (i) => {
    for (const s of sides) {
      const section = (y, off) => 1.736 - y * 0.286 + off;
      const panel = (y, Y, offset, c) => {
        const ring = (h, r) => {
          const x = r * 0.414;
          const a = s * x * 0.049,
            b = s * (x - 0.009);
          return [
            [Math.min(a, b), h, r - 0.093],
            [Math.max(a, b), h, r - 0.093],
            [Math.max(a, b), h, r],
            [Math.min(a, b), h, r],
          ];
        };
        p.layers(
          [
            ring(y, section(y, offset)),
            ring(Y - 0.012, section(Y, offset)),
            ring(Y, section(Y, offset - 0.008)),
          ],
          c,
          true,
        );
      };
      if (i) {
        panel(0.092, 0.53, -0.035, frame);
        panel(0.55, 1.054, 0.008, shadow);
        panel(1.064, 1.86, 0.003, skin);
        panel(1.872, 2.244, 0.003, skin);
        panel(2.25, 2.32, 0.003, i % 2 ? paint : plate);
      }
      panel(2.33, 2.712, 0.005, skin);
      for (let j = 0; j < 4; j++) {
        const y = 2.41 + j * 0.069;
        p.box(s * 0.293, y, section(y, 0.002), 0.124, 0.022, 0.023, frame);
      }
      if (i) {
        p.rod([s * 0.057, 0.17, 1.704], [s * 0.057, 2.56, 1.018], 0.041, frame);
        p.rod([s * 0.055, 0.35, 1.65], [s * 0.055, 2.13, 1.15], 0.016, steel);
        for (let j = 0; j < 6; j++)
          p.box(s * 0.077, 0.16 + j * 0.053, 1.74 - j * 0.014, 0.138, 0.02, 0.09, plate);
      }
    }
    p.box(0, 2.542, 0.976, 0.112, 0.35, 0.112, frame, 0.023, 1, -0.076);
    p.box(0, 2.586, 1.02, 0.091, 0.015, 0.027, warm);
    if (i % 2 === 1) {
      // Recess the four identification lights into the rim. A whip above
      // this shoulder cuts through the cupola's downhill field of fire.
      p.cyl(0, 2.739, 0.857, 0.063, 0.073, steel);
      p.cyl(0, 2.782, 0.857, 0.052, 0.022, frame);
      p.cyl(0, 2.805, 0.857, 0.034, 0.028, warm);
    }
  });
  // Corners wrapping the two shoulders of the working aperture.
  for (const s of sides) {
    p.at(s * 0.99, 1.24, 0.964, s * 0.445, () => {
      p.box(0, 0, 0, 0.747, 2.383, 0.761, shadow, 0.082, 0.66, -0.24);
      p.box(0, 0.022, 0.331, 0.32, 2.183, 0.282, skin, 0.052, 0.94, -0.34);
      p.box(0, 1.054, 0.05, 0.321, 0.135, 0.296, skin, 0.019, 0.86, -0.027);
      p.box(0, 1.044, 0.197, 0.312, 0.07, 0.038, paint, 0.012);
      p.box(0, 0, 0.308, 0.254, 1.994, 0.256, frame, 0.026, 0.85, -0.288);
      p.at(
        0,
        0.04,
        0.416,
        0,
        () => {
          p.box(0, 0, -0.041, 0.229, 2.052, 0.166, shadow, 0.009);
          p.box(0, 0, 0.04, 0.148, 1.988, 0.033, frame);
          for (let l of sides) {
            p.rod([0.059 * l, -0.921, 0.066], [0.059 * l, 0.947, 0.066], 0.014, steel, 10);
            p.rod([0.056 * l, 0.561, 0.068], [0.056 * l, 0.966, 0.068], 0.026, plate, 10);
          }
          for (let j = 0; j < 14; j++) {
            p.box(0, -0.894 + j * 0.128, 0.073, 0.166, 0.032, 0.039, skin, 0.007);
            if (j % 4 === 0) p.box(0, -0.891 + j * 0.128, 0.097, 0.068, 0.014, 0.013, warm);
          }
        },
        -0.174,
      );
      p.at(0, 0.45, 0.176, 0, () => {
        p.box(0, 0, 0, 0.312, 1.209, 0.291, skin, 0.031, 0.987, -0.186);
        for (let j = 0; j < 3; j++)
          p.box(0.077 * s, 0.317 + j * 0.042, 0.017, 0.087, 0.017, 0.042, j === 0 ? warm : frame);
      });
    });
  }
  p.box(0, 2.482, 0.869, 1.795, 0.46, 0.587, skin, 0.121, 0.875, -0.135);
  for (let j = -3; j <= 3; j++) {
    for (let d of sides) {
      p.cyl(j * 0.229 + d * 0.077, 2.69, 1.032, 0.013, 0.042, steel, 6);
      p.box(j * 0.229 + d * 0.088, 2.362, 1.175, 0.011, 0.051, 0.016, frame);
    }
    p.box(j * 0.229, 2.482, 1.128, 0.221, 0.367, 0.099, j % 2 ? skin : plate, 0.009, 1, -0.106);
    p.box(j * 0.229, 2.283, 1.164, 0.216, 0.045, 0.062, Math.abs(j) > 1 ? paint : shadow);
  }
}

function strut(p) {
  p.box(0, 0.075, 2.762, 0.77, 0.145, 0.935, frame, 0.11, 0.91);
  p.box(0, 0.177, 2.76, 0.618, 0.133, 0.68, shadow, 0.067);
  for (const s of sides) {
    p.rod([s * 0.205, 0.195, 2.815], [s * 0.205, 1.144, 1.423], 0.072, steel);
    p.rod([s * 0.205, 0.193, 2.815], [s * 0.205, 0.765, 1.978], 0.109, frame);
    p.rod([s * 0.217, 1.132, 1.605], [s * 0.217, 2.124, 1.113], 0.078, frame);
    p.rod([s * 0.217, 1.15, 1.602], [s * 0.217, 1.65, 1.356], 0.048, chrome);
    p.hose(
      [
        [s * 0.24, 1.68, 1.25],
        [s * 0.39, 1.139, 1.55],
        [s * 0.29, 0.533, 2.101],
        [s * 0.223, 0.231, 2.544],
      ],
      0.029,
      black,
    );
    for (let i = 0; i < 6; i++)
      p.box(s * 0.355, 0.138, 2.437 + 0.132 * i, 0.071, 0.083, 0.089, plate, 0.01);
  }
  p.at(
    0,
    0.674,
    2.429,
    0,
    () => {
      p.box(0, 0, 0, 0.709, 0.351, 2.057, frame, 0.097, 0.904);
      for (const [z, d] of [
        [-0.811, 0.425],
        [-0.134, 0.907],
        [0.511, 0.366],
        [0.86, 0.312],
      ]) {
        p.box(0, 0.193, z, 0.709, 0.119, d, skin, 0.017, 0.968);
        for (const s of sides) {
          p.box(s * 0.354, 0.044, z, 0.042, 0.327, d, skin, 0.009);
          p.box(s * 0.321, 0.253, z, 0.009, 0.004, d * 0.94, steel);
          p.box(s * 0.372, 0.068, z, 0.011, 0.024, d * 0.974, shadow);
          for (const end of sides)
            p.cyl(s * 0.291, 0.252, z + end * (d * 0.5 - 0.036), 0.009, 0.008, frame, 6);
        }
        p.box(0.102, 0.253, z, 0.006, 0.006, d * 0.96, frame);
      }
      for (const s of sides) {
        p.box(s * 0.38, 0.028, 0.614, 0.012, 0.114, 0.727, paint);
        p.box(s * 0.38, 0.019, 0.171, 0.012, 0.103, 0.068, paint);
        p.box(s * 0.382, 0.079, 0.831, 0.012, 0.016, 0.207, white);
      }
    },
    0.578,
  );
  for (const s of sides) {
    p.rod([s * 0.264, 0.248, 2.523], [s * 0.264, 0.669, 2.016], 0.039, chrome, 12);
    p.rod([s * 0.264, 0.159, 2.604], [s * 0.264, 0.436, 2.301], 0.063, frame, 12);
    for (let k = 0; k < 4; k++) {
      const z = 2.394 + 0.184 * k;
      p.box(0.34 * s, 0.186, z, 0.083, 0.075, 0.155, frame, 0.012);
      p.box(0.385 * s, 0.193, z, 0.017, 0.028, 0.067, k === 0 ? warm : steel);
    }
  }
  p.rod([-0.421, 1.21, 1.566], [0.421, 1.21, 1.566], 0.196, frame, 36);
  for (const s of sides)
    p.at(s * 0.42, 1.21, 1.566, (s * Math.PI) / 2, () => {
      p.ring(0, 0, 0, 0.105, 0.184, 0.054, steel, 36);
      p.rod([0, 0, 0], [0, 0, 0.051], 0.102, plate, 24);
      p.studs(0, 0, 0.029, 0.143, 10, 0.017, shadow);
    });
}

function gantry(p) {
  const y = 1.254;
  p.box(0, 1.231, 0.573, 1.953, 2.042, 0.108, black, 0.017);
  for (let j = -7; j <= 7; j++) {
    p.box(0.112 * j, 1.24, 0.661, 0.092, 1.822, 0.055, j % 2 ? shadow : frame, 0.009);
    for (let k = 0; k < 6; k++)
      p.box(0.112 * j, 0.65 + k * 0.212, 0.702, 0.102, 0.028, 0.051, (j + k) % 7 === 0 ? warm : steel);
  }
  for (let i = 0; i < 6; i++) {
    const z = 0.792 + 0.139 * i;
    p.ring(0, y, z, 0.779, 0.982, 0.14, black, 72);
    p.ring(0, y, z, 0.747, 0.782, 0.036, i % 3 ? steel : frame, 72);
    if (i % 2 === 0)
      for (let j = 0; j < 9; j++)
        p.ring(0, y, z, 0.739, 0.752, 0.028, j % 3 ? cold : warm, 6, 0.165, (j * TAU) / 9);
  }
  p.ring(0, y, 1.534, 0.751, 1.074, 0.224, frame, 96);
  p.ring(0, y, 1.654, 0.96, 1.056, 0.096, skin, 96);
  p.ring(0, y, 1.68, 0.743, 0.803, 0.106, steel, 96);
  p.studs(0, y, 1.705, 1.004, 50, 0.016);
  for (let j = 0; j < 32; j++) {
    const a = (TAU * j) / 32,
      bright = j > 8 && j < 21;
    p.ring(0, y, 1.707, 0.788, 0.947, 0.152, bright ? white : shadow, 5, 0.181, a + 0.008);
    p.ring(
      0,
      y,
      1.788,
      0.826,
      0.842,
      0.021,
      bright ? plate : j < 8 && j % 2 ? cold : frame,
      4,
      0.144,
      a + 0.03,
    );
    p.at(
      0.906 * Math.cos(a + 0.1),
      y + 0.906 * Math.sin(a + 0.1),
      1.797,
      0,
      () => {
        p.box(0, 0, 0, 0.058, 0.041, 0.035, j % 4 ? frame : steel, 0.006);
        if (j % 4 === 0) p.box(0.01, 0, 0.021, 0.013, 0.031, 0.007, warm);
      },
      0,
      a + 0.1,
    );
  }
  // Spindle slide, telescoping ram and ceramic nozzle.
  p.box(0, 1.841, 1.586, 0.233, 0.884, 0.403, frame, 0.036);
  for (let s of sides) {
    p.box(0.098 * s, 1.739, 1.814, 0.041, 0.938, 0.068, steel, 0.006);
    p.hose(
      [
        [0.089 * s, 2.112, 1.623],
        [0.182 * s, 1.902, 1.697],
        [0.179 * s, 1.488, 1.779],
        [0.102 * s, 1.258, 1.804],
      ],
      0.022,
      black,
    );
  }
  p.moving('spindle', () => {
    p.box(0, 1.51, 1.783, 0.164, 0.383, 0.254, plate, 0.021);
    p.box(0, 1.327, 1.805, 0.224, 0.203, 0.214, white, 0.023);
    for (const [h, r, len, c] of [
      [1.194, 0.101, 0.083, frame],
      [1.12, 0.073, 0.083, steel],
      [1.044, 0.043, 0.113, shadow],
      [0.985, 0.019, 0.039, warm],
    ])
      p.cyl(0, h, 1.809, r, len, c, 20);
  });
  for (const s of sides) {
    const joints = [
      [0.619 * s, 0.648, 1.514],
      [0.471 * s, 0.965, 1.52],
      [0.72 * s, 1.26, 1.55],
      [0.455 * s, 1.41, 1.651],
      [0.293 * s, 1.15, 1.774],
    ];
    p.hose(joints, 0.029, black, 21);
    joints.forEach(([x, h, z], i) => {
      const r = i === 4 ? 0.04 : 0.08;
      if (i) p.rod(joints[i - 1], [x, h, z], r * 0.83, i % 2 ? plate : steel, 6);
      p.rod([x, h, z - 0.08], [x, h, z + 0.096], r, frame, 18);
      p.ring(x, h, z + 0.106, r * 0.44, r * 0.92, 0.025, i === 3 ? white : plate, 20);
      p.rod([x, h, z + 0.094], [x, h, z + 0.121], r * 0.39, steel);
    });
    p.rod(joints.at(-1), [s * 0.226, 0.964, 1.816], 0.018, chrome);
  }
  for (let s of sides) {
    for (let j = 0; j < 3; j++) {
      const x = (0.92 + j * 0.104) * s;
      p.box(x, 0.278, 2.137, 0.071, 0.538, 0.086, shadow, 0.008);
      p.cyl(x, 0.287, 2.19, 0.023, 0.36, steel, 10);
      p.cyl(x, 0.315, 2.19, 0.025, 0.135, j === 1 ? warm : plate, 10);
      p.box(x, 0.091, 2.186, 0.092, 0.157, 0.145, skin, 0.014);
      p.box(x, 0.458, 2.188, 0.093, 0.057, 0.092, frame, 0.009);
    }
    p.hose(
      [
        [1.16 * s, 0.201, 1.917],
        [1.317 * s, 0.36, 1.638],
        [1.294 * s, 0.55, 1.249],
        [1.155 * s, 1.196, 1.38],
      ],
      0.045,
      black,
    );
    for (let j = 0; j < 6; j++) {
      const x = (0.848 + j * 0.066) * s;
      p.box(x, 0.547, 2.153, 0.061, 0.07, 0.066, frame, 0.006);
      p.box(x, 0.565, 2.19, 0.033, 0.011, 0.021, j % 2 ? warm : steel);
    }
  }
  p.box(0, 0.32, 1.461, 2.379, 0.451, 1.306, frame, 0.116);
  p.box(0, 0.56, 1.548, 2.461, 0.09, 1.193, plate, 0.059);
  p.box(0, 0.628, 1.701, 1.439, 0.065, 0.734, black, 0.036);
  p.box(0, 0.745, 1.688, 0.974, 0.173, 0.523, shadow, 0.106, 0.789);
  p.box(0, 0.863, 1.712, 0.768, 0.093, 0.442, plate, 0.059, 0.733);
  for (let j = -4; j <= 4; j++) {
    p.box(0.097 * j, 0.686, 1.984, 0.063, 0.044, 0.034, steel);
    p.box(0.097 * j, 0.665, 2.01, 0.019, 0.114, 0.018, frame);
  }
  for (let s of sides) {
    p.box(0.307 * s, 0.721, 1.948, 0.127, 0.03, 0.05, black);
    p.box(0.307 * s, 0.722, 1.974, 0.079, 0.012, 0.009, cold);
    p.box(s * 0.079, 1.414, 1.894, 0.047, 0.278, 0.061, frame, 0.009);
    p.box(s * 0.079, 1.428, 1.927, 0.026, 0.062, 0.015, warm);
    for (let i = 0; i < 4; i++)
      p.box(s * 0.133, 1.455 + i * 0.085, 1.814, 0.042, 0.047, 0.051, shadow, 0.006);
  }
  for (let i = -2; i <= 2; i++)
    p.box(0.147 * i, 0.798, 1.93, 0.14, 0.074, 0.056, i === 2 ? paint : skin, 0.007);
  p.cyl(0, 0.918, 1.81, 0.045, 0.015, warm);
  for (const s of sides) {
    for (let i = 0; i < 8; i++) p.box(s * (0.075 + i * 0.14), 0.341, 2.11, 0.062, 0.411, 0.072, frame);
    p.at(
      s * 0.549,
      0.21,
      2.859,
      0,
      () => {
        p.box(0, 0, 0, 0.737, 0.125, 1.854, frame, 0.036);
        for (let i = 0; i < 10; i++) {
          const z = -0.825 + 0.183 * i;
          p.box(0, 0.08, z, 0.629, 0.043, 0.179, skin, 0.008);
          p.box(0.116, 0.103, z, 0.005, 0.004, 0.172, shadow);
          for (const d of sides) {
            p.box(d * 0.249, 0.104, z, 0.024, 0.004, 0.032, frame);
            p.box(d * 0.368, -0.024, z, 0.055, 0.065, 0.106, frame, 0.009);
          }
          for (let d of sides) {
            p.box(d * 0.343, 0.063, z, 0.058, 0.087, 0.179, skin, 0.009);
            p.box(d * 0.285, 0.104, z, 0.015, 0.011, 0.145, shadow);
            if (i % 3 === 0) p.box(d * 0.343, 0.112, z, 0.023, 0.012, 0.059, warm);
          }
        }
      },
      0.335,
    );
    p.box(s * 1.086, 0.64, 1.812, 0.198, 0.08, 0.642, frame, 0.025);
    for (let j = 0; j < 4; j++) p.cyl(s * 1.117, 0.762, 1.514 + 0.191 * j, 0.011, 0.216, steel);
    p.rod([s * 1.117, 0.87, 1.511], [s * 1.117, 0.87, 2.102], 0.013, steel);
    p.box(s * 1.117, 0.885, 2.104, 0.036, 0.05, 0.035, warm);
  }
}
export function lander() {
  const p = new Tooling('Landing works');
  hull(p);
  // One continuous inclined skirt on each flank, broken only by the
  // actuator channels and the narrow band of insulated service doors.
  for (const a of [-0.785, 0.785, -1.571, 1.571, -2.356, 2.356, Math.PI]) {
    p.at(0, 0, 0, a, () => {
      const face = (y, s0, s1, d) => {
        const r = 1.748 - y * 0.286 + d;
        const x0 = s0 * r,
          x1 = s1 * r;
        return [
          [x0, y, r - 0.129],
          [x1, y, r - 0.129],
          [x1, y, r],
          [x0, y, r],
        ];
      };
      for (const [start, end] of [
        [-0.407, -0.144],
        [0.019, 0.406],
      ]) {
        for (const [lo, hi, c] of [
          [0.296, 1.683, skin],
          [1.698, 2.162, skin],
          [2.172, 2.227, a === 1.571 || a === -0.785 ? paint : plate],
          [2.232, 2.767, skin],
        ]) {
          p.layers(
            [
              face(lo, start, end, 0.089),
              face(hi - 0.021, start, end, 0.089),
              face(hi, start, end, 0.075),
            ],
            c,
            true,
          );
        }
      }
      for (let j = 0; j < 12; j++) {
        const y = 0.448 + 0.185 * j,
          z = 1.777 - 0.286 * y;
        p.box(-0.082, y, z, 0.124, 0.129, 0.072, frame, 0.011);
        p.box(-0.082, y, z + 0.04, 0.081, 0.016, 0.012, j % 5 ? black : warm);
      }
      for (const x of [-0.177, 0.018]) p.rod([x, 0.36, 1.747], [x, 2.68, 1.06], 0.022, steel);
      for (let i = 0; i < 5; i++) {
        p.box(0.229, 2.44 + i * 0.039, 1.153 - i * 0.011, 0.202, 0.013, 0.035, frame);
      }
    });
  }
  for (const s of sides) {
    // Rails, lift housings and the inspection balcony above the ring.
    p.at(s * 0.764, 2.475, 1.015, 0, () => {
      p.box(0, 0.016, 0, 0.362, 0.448, 0.375, skin, 0.032, 0.76, -0.071);
      for (let i = 0; i < 4; i++) p.box(0, -0.114 + i * 0.045, 0.178, 0.23, 0.018, 0.045, frame);
      p.box(0, -0.19, 0.192, 0.332, 0.038, 0.037, paint);
    });
    p.box(s * 0.541, 2.737, 0.787, 0.386, 0.056, 0.257, frame, 0.009);
    p.rod([s * 0.51, 2.818, 0.912], [s * 0.864, 2.818, 0.912], 0.006, steel);
    for (let j = 0; j < 5; j++) p.cyl(s * (0.51 + j * 0.088), 2.773, 0.912, 0.007, 0.094, steel, 7);
    p.rod([s * 0.856, 1.616, 1.202], [s * 0.856, 2.234, 1.202], 0.034, frame);
  }
  // Lift the top deck while keeping the machining spindle and tools on axis.
  for (let i = 0; i < p.vertices.length; i += 3) {
    const y = p.vertices[i + 1];
    const lift = Math.min(1, Math.max(0, (y - 2.24) / 0.49));
    p.vertices[i + 1] += 0.291 * lift;
    p.vertices[i] *= 1 - 0.058 * lift;
    p.vertices[i + 2] *= 1 - 0.058 * lift;
  }
  for (const [i, a] of [-1.16, 1.16, Math.PI].entries())
    p.moving('strut' + i, () => p.at(0, 0, 0, a, () => strut(p)));
  gantry(p);
  return [p];
}
