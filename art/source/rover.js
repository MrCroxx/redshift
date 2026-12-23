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
  glass,
} from './tooling.js';

// Articulated track bogie. Each continuous belt follows the outside of
// the idlers and carries individual transverse steel shoes.
export function bogie(p, s, z, fairing = true) {
  const x = s * 0.509;
  p.at(x, 0, z, 0, () => {
    const R = 0.095,
      L = 0.184,
      h = 0.126;
    const run = 2 * L,
      wrap = Math.PI * R,
      length = 2 * (run + wrap);
    const wheel = (a, y) => [0, h + R * Math.cos(a), y + R * Math.sin(a)];
    p.moving(s < 0 ? 'left' : 'right', () => {
      for (let i = 0; i < 32; i++) {
        let t = (i * length) / 32,
          d = 0,
          a = 0;
        if (t < run) d = t - L;
        else if ((t -= run) < wrap) {
          a = t / R;
          d = L;
        } else if ((t -= wrap) < run) {
          d = L - t;
          a = Math.PI;
        } else {
          a = Math.PI + (t - run) / R;
          d = -L;
        }
        const [, y, v] = wheel(a, d);
        p.at(
          0,
          y,
          v,
          0,
          () => {
            p.box(0, 0, 0, 0.196, 0.036, 0.046, black);
            p.box(0, 0.019, 0, 0.204, 0.016, 0.035, frame);
            p.box(0, 0.028, 0, 0.152, 0.008, 0.013, plate);
          },
          a,
        );
      }
    });
    for (const t of [-1, 0, 1]) {
      const q = L * t;
      p.rod([-0.094, h, q], [0.094, h, q], 0.085, black, 20);
      p.rod([s * 0.09, h, q], [s * 0.102, h, q], 0.069, frame, 20);
      p.rod([s * 0.103, h, q], [s * 0.111, h, q], 0.041, steel, 14);
      p.rod([s * 0.111, h, q], [s * 0.12, h, q], 0.024, shadow, 8);
      p.at(0.113 * s, h, q, (s * Math.PI) / 2, () => {
        p.studs(0, 0, 0, 0.032, 6, 0.005, chrome);
      });
    }
    p.rod([0, 0.19, 0], [-s * 0.232, 0.292, 0], 0.053, frame);
    p.rod([0, 0.172, 0.096], [-s * 0.21, 0.31, 0.096], 0.031, chrome);
    if (!fairing) return;
    p.at(0, 0.244, 0, 0, () => {
      p.box(0, 0.046, 0, 0.218, 0.081, 0.412, shadow, 0.027, 0.87);
      for (const d of sides) {
        p.at(
          0,
          0.004,
          d * 0.201,
          0,
          () => {
            p.box(s * 0.08, 0, 0, 0.115, 0.087, 0.286, frame, 0.022);
            p.box(s * 0.117, 0.029, 0, 0.059, 0.065, 0.224, plate, 0.013);
          },
          d * 0.68,
        );
        p.rod([s * 0.103, -0.06, d * 0.172], [s * 0.158, -0.06, d * 0.172], 0.045, frame, 14);
      }
      p.box(0, 0.095, 0, 0.209, 0.027, 0.241, plate, 0.018);
      for (let i = 0; i < 5; i++) p.box(0, 0.113, (i - 2) * 0.037, 0.125, 0.012, 0.016, frame);
    });
  });
}
export function rover() {
  const p = new Tooling('Chassis'),
    q = new Tooling('Turret');
  for (const s of sides) for (const d of sides) bogie(p, s, d * 0.491);
  // Faceted pressure hull, narrow keel and a swept, overhanging glacis.
  const cross = (y, w, front, rear, nose) => [
    [-w * 0.7, y, -rear],
    [w * 0.7, y, -rear],
    [w, y, -rear + 0.12],
    [w, y, front - nose],
    [w * 0.54, y, front],
    [-w * 0.54, y, front],
    [-w, y, front - nose],
    [-w, y, -rear + 0.12],
  ];
  p.layers(
    [
      cross(0.123, 0.282, 0.624, 0.61, 0.14),
      cross(0.29, 0.438, 0.825, 0.76, 0.219),
      cross(0.33, 0.443, 0.837, 0.767, 0.23),
    ],
    frame,
  );
  p.layers(
    [
      cross(0.335, 0.466, 0.854, 0.788, 0.252),
      cross(0.47, 0.327, 0.634, 0.67, 0.24),
      cross(0.482, 0.314, 0.618, 0.647, 0.24),
    ],
    skin,
    true,
  );
  for (const s of sides) {
    for (const [from, to, color] of [
      [-0.65, -0.46, skin],
      [-0.45, -0.349, paint],
      [-0.339, 0.165, skin],
      [0.175, 0.516, white],
    ]) {
      const rim = (y, x, w, k) => [
        [x - w, from - 0.049 + k],
        [x + w, from + 0.035 + k],
        [x + w, to + 0.035 - k],
        [x - w, to - 0.049 - k],
      ];
      const band = (y, x, w, k) => {
        const a = rim(y, x, w, k);
        if (s < 0) a.reverse();
        return a.map(([u, v]) => [u * s, y, v]);
      };
      p.layers(
        [
          band(0.314, 0.444, 0.072, 0),
          band(0.351, 0.44, 0.074, 0),
          band(0.469, 0.34, 0.049, 0.009),
          band(0.478, 0.336, 0.044, 0.014),
        ],
        color,
        true,
      );
      for (const d of [-1, 1]) {
        const z = d > 0 ? to - 0.028 : from + 0.028;
        p.rod([s * 0.472, 0.371, z], [s * 0.504, 0.398, z], 0.009, frame, 6);
      }
    }
    p.at(
      s * 0.31,
      0.413,
      0.617,
      s * 0.71,
      () => {
        p.box(0, 0, 0, 0.27, 0.029, 0.248, s > 0 ? plate : white, 0.013);
        p.box(0, 0.015, -0.076, 0.09, 0.009, 0.023, shadow);
        for (const d of sides) p.cyl(0.097 * d, 0.017, 0.071, 0.009, 0.009, frame, 6);
      },
      0.514,
    );
    p.rod([s * 0.433, 0.192, 0.127], [s * 0.433, 0.192, -0.129], 0.031, frame, 14);
    p.rod([s * 0.433, 0.192, 0.074], [s * 0.433, 0.192, -0.039], 0.034, steel, 16);
    for (let j = 0; j < 6; j++)
      p.rod([s * 0.433, 0.192, -0.091 + j * 0.034], [s * 0.433, 0.192, -0.087 + j * 0.034], 0.037, shadow);
    p.box(s * 0.324, 0.257, 0.039, 0.096, 0.117, 0.703, shadow, 0.024);
    p.hose(
      [
        [s * 0.337, 0.23, 0.28],
        [s * 0.415, 0.19, 0.211],
        [s * 0.42, 0.189, -0.159],
        [s * 0.38, 0.24, -0.37],
      ],
      0.014,
      black,
    );
    // Heat exchangers, sockets and pairs of recessed front lamps.
    p.box(s * 0.159, 0.487, -0.474, 0.239, 0.027, 0.317, frame, 0.026);
    for (let i = 0; i < 10; i++) p.box(s * 0.159, 0.506, -0.606 + i * 0.029, 0.208, 0.017, 0.012, plate);
    p.box(s * 0.151, 0.259, 0.808, 0.148, 0.049, 0.039, black, 0.008);
    for (let i = -1; i <= 1; i++) p.box(s * 0.151 + i * 0.041, 0.257, 0.83, 0.034, 0.012, 0.011, cold);
    p.box(s * 0.159, 0.295, -0.761, 0.095, 0.022, 0.027, warm);
    p.at(
      s * 0.103,
      0.41,
      0.737,
      0,
      () => {
        p.box(0, 0, 0, 0.192, 0.025, 0.241, shadow, 0.011);
        p.box(s * 0.076, 0.014, 0, 0.024, 0.012, 0.209, plate);
      },
      0.591,
    );
  }
  for (const s of sides) {
    p.box(0.249 * s, 0.479, 0.304, 0.084, 0.028, 0.192, shadow, 0.008);
    for (let j = 0; j < 6; j++) p.box(0.249 * s, 0.496, 0.239 + 0.027 * j, 0.068, 0.011, 0.011, plate);
    p.rod([s * 0.175, 0.242, 0.813], [s * 0.175, 0.203, 0.828], 0.009, steel);
    p.at(s * 0.175, 0.197, 0.831, 0, () => p.ring(0, 0, 0, 0.012, 0.023, 0.023, frame, 16));
    for (let j = 0; j < 6; j++) p.cyl(s * 0.279, 0.481, -0.584 + 0.041 * j, 0.006, 0.011, steel, 6);
    p.at(
      s * 0.099,
      0.421,
      0.741,
      0,
      () => {
        for (let i = 0; i < 4; i++) p.box(s * 0.042, 0.016, -0.082 + 0.021 * i, 0.044, 0.011, 0.01, frame);
        p.box(0, 0.016, 0.076, 0.066, 0.011, 0.007, plate);
      },
      0.591,
    );
  }
  p.box(0, 0.48, 0.456, 0.346, 0.025, 0.254, plate, 0.043);
  p.box(0, 0.498, 0.456, 0.044, 0.011, 0.233, shadow);
  for (let i = 0; i < 4; i++) p.box((i - 1.5) * 0.023, 0.505, 0.391, 0.012, 0.005, 0.041, shadow);
  // Recessed slewing bearing; the breech sits behind the hull midpoint.
  const axis = -0.146;
  p.cyl(0, 0.481, axis, 0.318, 0.049, frame, 44);
  p.cyl(0, 0.508, axis, 0.295, 0.022, steel, 44);
  const plan = [
    [-0.245, -0.545],
    [0.245, -0.545],
    [0.374, -0.428],
    [0.391, -0.206],
    [0.319, 0.064],
    [0.143, 0.294],
    [-0.143, 0.294],
    [-0.319, 0.064],
    [-0.391, -0.206],
    [-0.374, -0.428],
  ];
  const section = (y, w, l, shift = 0) => plan.map(([x, z]) => [x * w, y, axis + (z - axis) * l + shift]);
  q.layers([section(0.504, 0.82, 0.89), section(0.542, 0.96, 0.964), section(0.579, 1, 1)], frame);
  q.layers(
    [
      section(0.583, 1, 1),
      section(0.619, 0.984, 0.97),
      section(0.735, 0.664, 0.753, -0.05),
      section(0.744, 0.641, 0.742, -0.05),
    ],
    skin,
    true,
  );
  for (const s of sides) {
    // Ceramic cheeks sweep into the mantlet; one inlaid recognition band.
    const cheek = (y, x, z, w, d) => {
      const outline = [
        [x - w, z - d],
        [x + w, z - d - 0.062],
        [x + w - 0.022, z + 0.025],
        [x - w + 0.016, z + d],
      ];
      if (s < 0) outline.reverse();
      return outline.map(([u, v]) => [s * u, y, v]);
    };
    q.layers(
      [
        cheek(0.595, 0.242, 0.024, 0.097, 0.208),
        cheek(0.625, 0.242, 0.024, 0.096, 0.204),
        cheek(0.742, 0.174, -0.024, 0.066, 0.168),
      ],
      s < 0 ? plate : skin,
      true,
    );
    q.at(
      0.297 * s,
      0.687,
      -0.308,
      0,
      () => {
        q.box(0, 0, 0, 0.173, 0.026, 0.239, frame, 0.012);
        q.box(0, 0.014, -0.041, 0.178, 0.012, 0.115, paint, 0.004);
        q.box(0, 0.015, 0.043, 0.166, 0.008, 0.013, white);
        for (const d of sides) q.cyl(0.054 * d, 0.019, 0.084, 0.009, 0.011, steel, 6);
      },
      0,
      -s * 0.738,
    );
    q.at(0.139 * s, 0.748, -0.351, s * 0.049, () => {
      q.box(0, 0, 0, 0.159, 0.029, 0.186, shadow, 0.019);
      for (let i = 0; i < 8; i++) q.box(0, 0.019, -0.071 + i * 0.02, 0.129, 0.009, 0.008, steel);
    });
    q.at(s * 0.27, 0.595, -0.464, -s * 0.716, () => {
      q.box(0, 0, 0, 0.113, 0.078, 0.145, frame, 0.016);
      q.box(0, 0, -0.078, 0.076, 0.009, 0.014, warm);
    });
    // Sliding roots keep the deployable vanes attached at full travel.
    for (let i = 0; i < 6; i++)
      q.rod(
        [s * (0.316 - 0.008 * i), 0.572, -0.282 + i * 0.044],
        [s * (0.385 - 0.008 * i), 0.572, -0.282 + i * 0.044],
        0.011,
        shadow,
        8,
      );
    q.moving(s < 0 ? 'finL' : 'finR', () => {
      for (let i = 0; i < 6; i++) {
        q.at(
          s * (0.381 - 0.008 * i),
          0.582,
          -0.282 + i * 0.044,
          s * 0.187,
          () => {
            q.box(0, 0, 0, 0.038, 0.078, 0.032, frame, 0.009, 0.54);
            q.box(-0.039 * s, -0.019, 0, 0.083, 0.019, 0.019, steel);
            q.box(0.018 * s, 0.008, 0, 0.007, 0.031, 0.014, steel);
          },
          0,
          -s * 0.298,
        );
      }
    });
    q.rod([0.087 * s, 0.617, 0.095], [0.087 * s, 0.624, 0.302], 0.019, steel, 12);
    q.rod([0.087 * s, 0.617, 0.095], [0.087 * s, 0.621, 0.201], 0.033, frame, 14);
  }
  // Independent day and thermal optics, rain hood and recessed lenses.
  q.at(0.196, 0.675, 0.093, 0.52, () => {
    q.box(0, 0, 0, 0.117, 0.059, 0.123, frame, 0.013, 0.818, -0.014);
    q.box(0, 0.031, 0.007, 0.128, 0.01, 0.124, skin, 0.008);
    for (const [x, r] of [
      [-0.023, 0.016],
      [0.02, 0.011],
    ]) {
      q.ring(x, 0, 0.062, r, r + 0.004, 0.014, steel, 12);
      q.rod([x, 0, 0.056], [x, 0, 0.068], r, glass, 12);
    }
  });
  // Off-axis optics and a low circular service hatch, flush with the deck.
  q.cyl(0.064, 0.752, -0.139, 0.122, 0.022, frame, 32);
  q.cyl(0.064, 0.767, -0.139, 0.108, 0.016, plate, 28);
  q.cyl(0.064, 0.777, -0.139, 0.092, 0.01, skin, 32);
  q.box(0.069, 0.785, -0.18, 0.071, 0.012, 0.014, steel);
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    q.cyl(0.064 + 0.099 * Math.cos(a), 0.777, -0.139 + 0.099 * Math.sin(a), 0.0048, 0.008, frame, 6);
  }
  for (const s of sides) {
    q.box(0.064 + 0.042 * s, 0.79, -0.108, 0.012, 0.024, 0.017, frame, 0.003);
    p.at(0.093 * s, 0.493, 0.462, 0, () => {
      p.box(0, 0, 0, 0.122, 0.013, 0.211, skin, 0.013);
      for (const z of [-0.081, 0.081])
        for (const x of [-0.043, 0.043]) p.cyl(x, 0.008, z, 0.005, 0.004, frame, 6);
      p.box(0.03 * s, 0.007, -0.033, 0.014, 0.008, 0.061, steel, 0.002);
    });
  }
  q.rod([0.022, 0.801, -0.108], [0.106, 0.801, -0.108], 0.006, steel, 8);
  q.box(-0.139, 0.757, -0.089, 0.148, 0.087, 0.201, shadow, 0.029, 0.81, -0.019);
  q.box(-0.144, 0.779, -0.011, 0.112, 0.057, 0.026, glass, 0.007);
  q.box(-0.144, 0.781, 0.004, 0.074, 0.009, 0.006, cold);
  q.box(-0.143, 0.799, -0.117, 0.101, 0.019, 0.114, plate, 0.006);
  for (const x of [-0.214, 0.206]) {
    q.cyl(x, 0.723, -0.41, 0.023, 0.087, frame, 12, 0.63);
    q.rod([x, 0.762, -0.41], [x + 0.012, 0.932, -0.47], 0.003, frame);
  }
  // Short armoured recuperator, long taper and a machined counterbore.
  const y = 0.629;
  q.ring(0, y, 0.214, 0.083, 0.111, 0.206, frame, 16);
  q.ring(0, y, 0.299, 0.078, 0.116, 0.048, skin, 16);
  q.studs(0, y, 0.324, 0.096, 12, 0.006, steel);
  q.moving('barrel', () => {
    // Retracting piston seats inside the fixed collar even at full extension.
    q.ring(0, y, 0.313, 0.039, 0.066, 0.326, steel, 24);
    q.ring(0, y, 0.43, 0.035, 0.073, 0.198, shadow, 16);
    q.ring(0, y, 0.49, 0.035, 0.075, 0.018, skin, 24);
    q.at(0, y, 0.824, 0, () => q.cyl(0, 0, 0, 0.055, 0.636, plate, 32, 0.726), Math.PI / 2);
    for (const [z, r, l, c] of [
      [0.547, 0.061, 0.02, frame],
      [0.581, 0.058, 0.012, steel],
      [0.632, 0.054, 0.021, frame],
      [1.091, 0.043, 0.019, steel],
      [1.154, 0.054, 0.101, frame],
      [1.211, 0.055, 0.015, plate],
    ]) {
      q.ring(0, y, z, 0.031, r, l, c, 28);
    }
    for (const s of sides)
      for (let i = 0; i < 3; i++) q.box(0.053 * s, y, 1.126 + i * 0.027, 0.004, 0.031, 0.013, black);
    q.ring(0, y, 1.216, 0.031, 0.038, 0.012, steel, 28);
  });
  q.pivot = [0, 0.504, axis];
  return [p, q];
}
