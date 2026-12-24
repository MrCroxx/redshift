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

// The two inductor crowns share their optical axes with the cutting effects.
// Local +Z is forward. All pivots are in the same space as the service arm.
export const crown = [0.265, 0.302, 0.798];
export const ramStroke = 0.116;
const enamel = 0xa6a596,
  tungsten = 0x1666b71,
  oxide = 0x1415358;

// Sweep a chamfered transverse section along the vehicle. Raising the outer
// corners gives the top plates a ridge instead of a rectangular silhouette.
function casting(p, sections, finish) {
  const loops = sections.map(([z, x, y, w, h]) => [
    [x - w * 0.64, y - h, z],
    [x - w, y - h * 0.44, z],
    [x - w * 0.9, y + h * 0.4, z],
    [x - w * 0.51, y + h * 0.85, z],
    [x, y + h, z],
    [x + w * 0.51, y + h * 0.85, z],
    [x + w * 0.9, y + h * 0.4, z],
    [x + w, y - h * 0.44, z],
    [x + w * 0.64, y - h, z],
  ]);
  p.layers(loops, finish, true);
}

function runningGear(p, s) {
  for (const [i, z] of axles.entries()) {
    const x = s * 0.374;
    p.rod([0, 0.201, z], [x, 0.185, z], 0.057, tungsten);
    p.moving('wheel' + s + '_' + i, () => {
      p.at(x, 0.185, z, (s * Math.PI) / 2, () => {
        // Hollow wheel motors with split chevrons and a bronze retaining lip.
        p.ring(0, 0, 0, 0.101, 0.169, 0.19, black, 24);
        p.ring(0, 0, 0.075, 0.073, 0.142, 0.049, frame, 20);
        p.ring(0, 0, 0.103, 0.09, 0.12, 0.019, tungsten, 20);
        p.ring(0, 0, 0.112, 0.073, 0.084, 0.01, i === 1 ? paint : enamel, 18);
        p.rod([0, 0, -0.095], [0, 0, 0.08], 0.073, shadow, 14);
        p.rod([0, 0, 0.08], [0, 0, 0.092], 0.04, steel, 8);
        p.studs(0, 0, 0.114, 0.104, 8, 0.009);
        for (let j = 0; j < 20; j++) {
          const a = (j * TAU) / 20;
          p.at(
            0.171 * Math.cos(a),
            0.171 * Math.sin(a),
            0,
            0,
            () => {
              p.box(0, 0, 0, 0.028, 0.04, 0.201, black);
              p.box(0.011, 0.004, j % 2 ? -0.038 : 0.038, 0.012, 0.027, 0.129, frame);
            },
            0,
            a,
          );
        }
      });
    });
  }
  casting(
    p,
    [
      [-0.817, s * 0.366, 0.445, 0.044, 0.027],
      [-0.668, s * 0.373, 0.453, 0.143, 0.081],
      [0.401, s * 0.38, 0.439, 0.139, 0.067],
      [0.632, s * 0.381, 0.373, 0.107, 0.059],
    ],
    frame,
  );
  for (const [i, z] of axles.entries()) {
    p.at(
      0.399 * s,
      0.434,
      z,
      0,
      () => {
        p.box(0, 0.022, 0, 0.246, 0.088, 0.374, i === 2 ? enamel : skin, 0.044, 0.81, -0.035);
        p.box(0.113 * s, 0.026, 0, 0.026, 0.055, 0.224, i === 0 ? paint : plate, 0.009);
        for (const d of [-1, 1])
          p.rod([0.122 * s, 0.028, d * 0.117], [0.136 * s, 0.028, d * 0.117], 0.012, steel, 6);
        if (i === 2) {
          p.box(0.055 * s, 0.064, -0.075, 0.099, 0.009, 0.058, paint, 0.009);
          p.box(0.056 * s, 0.064, -0.014, 0.098, 0.009, 0.015, shadow);
        }
      },
      0,
      -s * 0.17,
    );
  }
}

function cuttingHead(p, s) {
  const [offset, y, z] = crown;
  const x = s * offset;
  // A load-bearing arch, linear slide and two flexible coolant lines. The
  // barrel of the slide stays inboard as the open rotor feeds into the face.
  casting(
    p,
    [
      [0.004, s * 0.237, 0.402, 0.124, 0.164],
      [0.396, s * 0.303, 0.385, 0.159, 0.159],
      [0.632, x, 0.336, 0.159, 0.122],
      [0.678, x, 0.326, 0.133, 0.091],
    ],
    shadow,
  );
  p.rod([x, y, 0.421], [x, y, 0.763], 0.132, tungsten, 18);
  p.ring(x, y, 0.646, 0.116, 0.206, 0.147, frame, 24);
  p.ring(x, y, 0.712, 0.136, 0.174, 0.017, steel, 24);
  p.ring(x, y, 0.736, 0.124, 0.148, 0.027, cold, 24);
  p.rod([x, y, 0.58], [x, y, 0.789], 0.102, black, 18);
  p.ring(x, y, 0.787, 0.058, 0.092, 0.028, chrome, 16);
  p.rod([x, y, 0.787], [x, y, 0.811], 0.055, glass, 18);
  p.rod([x, y, 0.811], [x, y, 0.816], 0.023, cold, 14);
  // Only the moving teeth travel forward. Bright radial windows leave an
  // open dark throat visible even down the axis of a tool.
  p.moving(s < 0 ? 'cutterL' : 'cutterR', () => {
    p.ring(x, y, z - 0.063, 0.103, 0.135, 0.174, steel, 20);
    p.ring(x, y, z, 0.098, 0.187, 0.109, shadow, 28);
    p.ring(x, y, z + 0.051, 0.093, 0.158, 0.024, tungsten, 28);
    p.ring(x, y, z + 0.065, 0.102, 0.112, 0.01, cold, 24);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      p.ring(x, y, z + 0.026, 0.145, 0.209, 0.138, i % 2 ? frame : plate, 4, 0.666, a);
      p.ring(x, y, z + 0.099, 0.144, 0.197, 0.019, i % 2 ? steel : enamel, 4, 0.49, a + 0.098);
      p.at(
        x + 0.17 * Math.cos(a + 0.36),
        y + 0.17 * Math.sin(a + 0.36),
        z + 0.106,
        0,
        () => {
          p.box(0, 0, 0, 0.039, 0.074, 0.072, chrome, 0.009, 0.65, 0.008);
        },
        0,
        a + 0.64,
      );
    }
  });
  p.at(x, y, 0, 0, () => {
    p.ring(0, 0, 0.633, 0.205, 0.236, 0.241, enamel, 18, 2.24, 0.46);
    p.ring(0, 0, 0.687, 0.236, 0.241, 0.046, paint, 18, 2.24, 0.46);
    p.ring(0, 0, 0.751, 0.21, 0.244, 0.027, frame, 18, 2.24, 0.46);
    p.ring(0, 0, 0.761, 0.228, 0.239, 0.013, steel, 16, 2.24, 0.46);
  });
  p.hose(
    [
      [s * 0.44, 0.463, 0.13],
      [s * 0.489, 0.523, 0.337],
      [s * 0.431, 0.528, 0.51],
      [s * 0.413, 0.45, 0.605],
    ],
    0.018,
    black,
  );
  p.rod([s * 0.458, 0.355, 0.37], [s * 0.476, 0.334, 0.637], 0.018, chrome);
  p.rod([s * 0.458, 0.355, 0.37], [s * 0.466, 0.346, 0.503], 0.029, frame);
}

function oreBins(p, s) {
  const x = s * 0.324;
  // Raked twin bunkers. A low black plenum separates the freestanding
  // armour ribs from the open bins so the flank reads at RTS scale.
  casting(
    p,
    [
      [-0.838, x, 0.579, 0.105, 0.078],
      [-0.735, x, 0.572, 0.182, 0.146],
      [-0.202, x, 0.562, 0.183, 0.111],
      [0.124, s * 0.28, 0.495, 0.145, 0.081],
    ],
    shadow,
  );
  for (const d of sides) {
    const edge = x + d * 0.12;
    p.rod([edge, 0.707, -0.733], [edge, 0.636, 0.025], 0.025, steel);
    p.rod([edge, 0.67, -0.733], [edge, 0.595, 0.025], 0.039, frame);
  }
  p.moving(s < 0 ? 'loadL' : 'loadR', () => {
    p.box(x, 0.507, -0.356, 0.216, 0.164, 0.704, oxide, 0.039, 0.86);
    for (let i = 0; i < 5; i++) {
      const z = -0.625 + i * 0.132;
      p.at(
        x,
        0.578,
        z,
        0,
        () => {
          p.box(0, 0, 0, 0.187, 0.09, 0.122, i % 2 ? 0x148908c : 0x156ae9e, 0.029, 0.76);
          p.box(0, 0.044, 0, 0.105, 0.007, 0.011, cold);
        },
        0.12,
        -s * 0.05,
      );
    }
  });
  p.at(x, 0.626, -0.761, Math.PI, () => {
    p.box(0, 0, 0, 0.3, 0.279, 0.098, frame, 0.032, 0.87);
    for (let i = 0; i < 5; i++)
      p.box(0, 0.086 - 0.043 * i, 0.057, 0.202, 0.024, 0.04, i === 1 ? warm : tungsten, 0.009);
    p.box(0, -0.132, 0.064, 0.206, 0.032, 0.018, paint);
  });
  // The armour follows a broken pointed vault. Taper each fan towards the
  // shoulders, keeping the moving service boom and ore feed clear.
  for (let i = 0; i < 4; i++) {
    const z = -0.615 + i * 0.194,
      h = 0.944 - 0.061 * i;
    const rib = (x0, y0, span, d, off) => [
      [x0 - span, y0, z + off - d],
      [x0 + span, y0, z + off - d],
      [x0 + span, y0, z + off + d],
      [x0 - span, y0, z + off + d],
    ];
    p.layers(
      [
        rib(s * 0.468, 0.448, 0.046, 0.091, 0.015),
        rib(s * 0.502, 0.596, 0.058, 0.078, 0),
        rib(s * 0.456, h - 0.138, 0.04, 0.064, -0.046),
        rib(s * 0.348, h - 0.018, 0.026, 0.046, -0.123),
        rib(s * 0.312, h, 0.009, 0.027, -0.142),
      ],
      i === 0 ? enamel : i === 2 ? paint : skin,
      true,
    );
    p.rod([s * 0.533, 0.576, z - 0.054], [s * 0.484, h - 0.115, z - 0.103], 0.016, tungsten);
    p.rod([s * 0.481, h - 0.115, z - 0.103], [s * 0.352, h - 0.012, z - 0.172], 0.012, steel);
    p.rod([s * 0.544, 0.562, z], [s * 0.565, 0.562, z], 0.024, steel, 8);
    p.rod([s * 0.561, 0.562, z], [s * 0.57, 0.562, z], 0.012, shadow, 6);
  }
  p.hose(
    [
      [s * 0.455, 0.493, 0.166],
      [s * 0.515, 0.591, 0.118],
      [s * 0.491, 0.654, 0.003],
      [s * 0.403, 0.653, -0.085],
    ],
    0.023,
    tungsten,
  );
}
export function truck() {
  const p = new Tooling('Extractor');
  casting(
    p,
    [
      [-0.803, 0, 0.24, 0.168, 0.071],
      [-0.679, 0, 0.253, 0.347, 0.148],
      [0.333, 0, 0.24, 0.376, 0.153],
      [0.767, 0, 0.212, 0.086, 0.107],
    ],
    frame,
  );
  for (const s of sides) {
    runningGear(p, s);
    oreBins(p, s);
    cuttingHead(p, s);
  }
  // A long armoured sensor hood and recessed aperture above the intake.
  casting(
    p,
    [
      [-0.784, 0, 0.471, 0.105, 0.163],
      [-0.605, 0, 0.518, 0.183, 0.196],
      [-0.024, 0, 0.533, 0.228, 0.193],
      [0.237, 0, 0.516, 0.292, 0.207],
      [0.565, 0, 0.472, 0.189, 0.15],
      [0.737, 0, 0.372, 0.078, 0.078],
    ],
    skin,
  );
  casting(
    p,
    [
      [-0.101, 0, 0.639, 0.163, 0.103],
      [0.224, 0, 0.631, 0.306, 0.126],
      [0.505, 0, 0.579, 0.227, 0.094],
      [0.672, 0, 0.48, 0.091, 0.046],
    ],
    enamel,
  );
  casting(
    p,
    [
      [0.218, 0, 0.748, 0.073, 0.018],
      [0.473, 0, 0.675, 0.048, 0.018],
      [0.637, 0, 0.539, 0.018, 0.012],
    ],
    paint,
  );
  for (const s of sides) {
    p.rod([0.223 * s, 0.687, 0.148], [0.123 * s, 0.588, 0.574], 0.012, tungsten);
    p.at(
      0.192 * s,
      0.604,
      0.465,
      0.39 * s,
      () => {
        p.box(0, 0, 0, 0.161, 0.097, 0.086, frame, 0.019, 0.897);
        p.box(0, 0, 0.046, 0.139, 0.065, 0.032, glass, 0.01);
        p.box(0, 0, 0.063, 0.108, 0.017, 0.01, warm);
      },
      0.16,
    );
    for (let i = 0; i < 6; i++)
      p.box(0.083 * s, 0.718, -0.512 + i * 0.066, 0.12, 0.041, 0.032, frame, 0.009, 0.732);
    p.rod([0.079 * s, 0.463, 0.658], [0.072 * s, 0.449, 0.729], 0.033, black, 12);
    p.rod([0.072 * s, 0.449, 0.726], [0.072 * s, 0.449, 0.739], 0.019, cold, 12);
  }
  p.moving('mast', () => {
    p.cyl(-0.091, 0.734, -0.577, 0.052, 0.182, steel, 12);
    p.box(-0.091, 0.829, -0.58, 0.211, 0.092, 0.134, shadow, 0.028, 0.85);
    p.box(-0.091, 0.879, -0.58, 0.202, 0.024, 0.146, plate, 0.024);
    p.box(-0.091, 0.834, -0.511, 0.144, 0.014, 0.012, cold);
    p.rod([-0.148, 0.852, -0.608], [-0.15, 1.063, -0.677], 0.006, tungsten);
  });
  serviceArm(p);
  return [p];
}
