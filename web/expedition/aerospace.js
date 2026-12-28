import {
  PI,
  tau,
  sides,
  point,
  add,
  lerp,
  path,
  voids,
  black,
  iron,
  copper,
  edge,
  gold,
} from './craft.js';

const enamel = [0x504846, 0.56, 0.48],
  refractory = [0xaea18d, 0.38, 0.51],
  glass = [0x182329, 0.63, 0.2],
  hot = [0xff6416, 0.22, 0.34, 1.21];
const side = [0, 0, 1],
  vertical = [0, 1, 0];

// Closed combustion chambers feed a ring of vectoring vanes. The same
// annular power unit is visible in the jig, the mortar and the aircraft.
export function aerospace(kind, c, { hub, wheel, vent, optic }) {
  const { body, high, paint, light, keel, rod, ball, box, beam, ring, disc, tube, group, sheet } = c;
  function impeller(g, r) {
    const at = (a, y, k) => point(k * r, a, y * r);
    disc(g, black, [0, 0, 0], r, 0.52 * r, 0.937 * r, 12);
    disc(g, voids, [0, 0.26 * r, 0], r * 0.82, 0.01 * r);
    ring(g, edge, [0, 0.252 * r, 0], 0.863 * r, 0.059 * r);
    ring(g, hot, [0, -0.276 * r, 0], 0.841 * r, 0.051 * r);
    disc(g, copper, [0, 0.297 * r, 0], 0.31 * r, 0.326 * r, 0.162 * r, 8);
    disc(g, light, [0, 0.461 * r, 0], 0.146 * r, 0.014 * r);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      keel(
        g,
        i % 3 ? enamel : paint,
        [
          [...at(a, -0.312, 1.025), 0.38 * r, 0.094 * r],
          [...at(a, 0.187, 1.014), 0.47 * r, 0.152 * r],
          [...at(a, 0.309, 0.87), 0.32 * r, 0.071 * r],
        ],
        [Math.cos(a), 0, -Math.sin(a)],
      );
      // Helical stator blades seen through the upper grille.
      sheet(g, i % 3 ? iron : edge, high ? 4 : 1, high ? 6 : 1, (u, v) =>
        at(a + v * 0.67 + u * 0.21, 0.276 + 0.112 * u, 0.21 + 0.591 * v),
      );
      if (high) rod(g, copper, at(a, -0.184, 0.911), at(a, -0.362, 0.669), r * 0.079, r * 0.116);
    }
  }
  function mortar() {
    // Recess the ammunition bed between two three-axle armoured sponsons.
    keel(body, black, [
      [0, 0.268, -0.737, 0.48, 0.149],
      [0, 0.285, -0.526, 0.924, 0.254],
      [0, 0.283, 0.424, 0.86, 0.234],
      [0, 0.226, 0.767, 0.487, 0.183],
    ]);
    keel(body, enamel, [
      [0, 0.357, -0.691, 0.611, 0.131],
      [0, 0.41, 0.161, 0.845, 0.154],
      [0, 0.304, 0.729, 0.488, 0.206],
    ]);
    hub(body, 0.475, 0.399);
    // Split the glacis into overlapping angled plates. The junctions
    // follow the nose instead of leaving a single flat vehicle deck.
    for (const s of sides) {
      keel(body, enamel, [
        [0.248 * s, 0.435, 0.092, 0.281, 0.147],
        [0.24 * s, 0.423, 0.426, 0.308, 0.148],
        [0.119 * s, 0.344, 0.714, 0.147, 0.072],
      ]);
      keel(body, iron, [
        [s * 0.095, 0.495, 0.145, 0.098, 0.086],
        [s * 0.071, 0.478, 0.469, 0.09, 0.107],
        [s * 0.031, 0.331, 0.746, 0.051, 0.044],
      ]);
      beam(body, copper, [0.344 * s, 0.501, 0.251], [0.135 * s, 0.391, 0.691], 0.015, 0.018);
      for (let j = 0; j < 4; j++) {
        const a = [0.164 * s, 0.512 - j * 0.01, 0.315 + j * 0.048];
        beam(body, j === 3 ? refractory : black, a, add(a, [s * 0.115, -0.012, 0.041]), 0.018, 0.024);
      }
    }
    for (const s of sides) {
      const x = 0.524 * s;
      for (let i = 0; i < 3; i++) {
        const z = (i - 1) * 0.457;
        const axle = group(body, 'axle' + s + '_' + i, [x, 0.18, z]);
        wheel(axle, 0, 0, 0, 0.18, 0.199, s);
        keel(body, i === 2 ? paint : enamel, [
          [x, 0.311, z - 0.221, 0.228, 0.078],
          [x, 0.378, z - 0.103, 0.336, 0.108],
          [x, 0.382, z + 0.082, 0.332, 0.14],
          [x, 0.314, z + 0.224, 0.266, 0.08],
        ]);
        beam(
          body,
          edge,
          [x + s * 0.146, 0.398, z - 0.086],
          [x + s * 0.137, 0.388, z + 0.116],
          0.019,
          0.026,
        );
        if (high)
          for (let j = -1; j <= 1; j++)
            box(
              body,
              black,
              [x + s * 0.031, 0.453, z + j * 0.045],
              [0.109, 0.018, 0.021],
              [0, 0.31 * s, 0],
            );
      }
      box(body, glass, [0.152 * s, 0.366, 0.672], [0.171, 0.063, 0.186], [0.178, 0, 0], 0.018);
      box(body, gold, [0.176 * s, 0.318, 0.755], [0.106, 0.025, 0.016]);
      vent(body, 0.233 * s, 0.426, -0.559, 0.152, 4);
      // Folding spades take the vertical load behind the rear axle.
      const foot = group(body, 'spade' + s, [0.322 * s, 0.331, -0.528]);
      keel(foot, iron, [
        [0, 0, 0, 0.074, 0.107],
        [0, -0.076, -0.17, 0.098, 0.12],
        [0, -0.176, -0.27, 0.173, 0.094],
      ]);
      beam(foot, black, [-0.131, -0.19, -0.26], [0.131, -0.19, -0.26], 0.091, 0.09);
      rod(foot, copper, [0, 0.031, -0.052], [0, -0.103, -0.261], 0.033, 0.017);
    }
    const turret = group(body, 'Turret', [0, 0.676, 0]);
    disc(turret, black, [0, -0.116, 0], 0.341, 0.116, 0.363);
    for (const s of sides) {
      const x = 0.336 * s;
      keel(turret, paint, [
        [x, -0.076, -0.391, 0.134, 0.149],
        [x, -0.013, -0.138, 0.194, 0.35],
        [x, 0.026, 0.072, 0.189, 0.271],
        [x, -0.073, 0.243, 0.106, 0.122],
      ]);
      rod(turret, black, [s * 0.183, 0, 0], [s * 0.44, 0, 0], 0.122);
      rod(turret, edge, [s * 0.44, 0, 0], [s * 0.463, 0, 0], 0.082, 0.067, 8);
      optic(turret, [x, -0.017, 0.222], 0.072);
      if (high)
        tube(
          turret,
          copper,
          [
            [x, 0.111, 0.042],
            [s * 0.455, 0.121, -0.116],
            [s * 0.452, 0, -0.265],
            [s * 0.295, -0.099, -0.378],
          ],
          0.018,
        );
    }
    for (const s of sides) {
      keel(turret, enamel, [
        [s * 0.295, 0.022, 0.233, 0.121, 0.08],
        [s * 0.324, 0.146, -0.069, 0.163, 0.082],
        [s * 0.32, 0.107, -0.293, 0.135, 0.095],
        [s * 0.284, 0.022, -0.469, 0.129, 0.084],
      ]);
      if (high)
        for (let j = 0; j < 6; j++) {
          box(
            turret,
            j === 2 ? copper : black,
            [s * 0.338, 0.172 - j * 0.007, -0.032 - j * 0.041],
            [0.102, 0.044, 0.023],
            [0.452, 0, -0.16 * s],
          );
          rod(
            turret,
            iron,
            [s * 0.277, 0.025, -0.426 - j * 0.019],
            [s * 0.306, 0.121, -0.392 - j * 0.019],
            0.044,
            0.035,
          );
        }
    }
    // A short induction cup with six separated petals. Clear the axis,
    // including the bore of the outer shroud, for steeply pitched shots.
    const cup = group(turret, 'recoil', [0, 0.06, 0], [-0.79, 0, 0]);
    rod(cup, black, [0, 0, -0.216], [0, 0, 0.32], 0.217, 0.149, 12);
    for (let i = 0; i < 6; i++) {
      const g = group(cup, 'capacitor' + i, [0, 0, 0], [0, 0, (i * tau) / 6]);
      keel(g, i % 3 === 0 ? paint : iron, [
        [0, 0.18, -0.149, 0.208, 0.132],
        [0, 0.207, 0.136, 0.217, 0.129],
        [0, 0.189, 0.336, 0.179, 0.106],
        [0, 0.24, 0.554, 0.142, 0.057],
      ]);
      keel(g, refractory, [
        [0, 0.228, 0.314, 0.113, 0.033],
        [0, 0.269, 0.509, 0.121, 0.036],
        [0, 0.23, 0.557, 0.1, 0.024],
      ]);
      box(g, hot, [0, 0.18, 0.452], [0.024, 0.018, 0.192], [-0.25, 0, 0]);
      if (high)
        for (let j = 0; j < 5; j++)
          box(g, j === 2 ? copper : black, [0, 0.266, 0.027 + 0.037 * j], [0.156, 0.033, 0.019]);
    }
    for (const [r, z, w, m] of [
      [0.226, -0.096, 0.027, copper],
      [0.202, 0.292, 0.027, black],
      [0.14, 0.321, 0.016, hot],
    ])
      ring(cup, m, [0, 0, z], r, w, [0, 0, 0]);
    group(cup, 'muzzle', [0, 0, 0.573]);
  }
  function gunship() {
    // Long faceted keel, underslung weapon. The nacelles rotate around
    // the wing spars independently from the stabilised chin.
    keel(body, black, [
      [0, 0.082, -0.964, 0.174, 0.071],
      [0, 0.013, -0.596, 0.366, 0.259],
      [0, 0.018, 0.224, 0.531, 0.341],
      [0, -0.059, 0.817, 0.173, 0.141],
    ]);
    keel(body, iron, [
      [0, 0.186, -0.606, 0.136, 0.118],
      [0, 0.177, -0.142, 0.439, 0.251],
      [0, 0.113, 0.528, 0.4, 0.159],
      [0, 0.027, 0.773, 0.143, 0.082],
    ]);
    keel(body, glass, [
      [0, 0.227, 0.111, 0.199, 0.061],
      [0, 0.197, 0.332, 0.333, 0.147],
      [0, 0.036, 0.795, 0.124, 0.052],
    ]);
    keel(body, refractory, [
      [0, 0.239, -0.714, 0.017, 0.026],
      [0, 0.311, -0.14, 0.057, 0.024],
      [0, 0.259, 0.35, 0.026, 0.022],
      [0, 0.018, 0.794, 0.024, 0.014],
    ]);
    for (const s of sides) {
      const x = s * 0.835;
      keel(
        body,
        paint,
        [
          [0.132 * s, 0.044, 0.156, 0.901, 0.237],
          [0.424 * s, 0.038, 0.153, 0.609, 0.139],
          [0.73 * s, 0.112, 0.29, 0.237, 0.072],
          [0.971 * s, 0.111, 0.258, 0.067, 0.049],
        ],
        side,
      );
      keel(
        body,
        enamel,
        [
          [s * 0.202, 0.041, -0.565, 0.226, 0.115],
          [s * 0.422, 0.098, -0.313, 0.192, 0.113],
          [s * 0.638, 0.08, -0.169, 0.123, 0.074],
        ],
        side,
      );
      // Fore and aft spars leave a large negative space around each rotor.
      const engine = group(body, 'duct' + s, [x, 0.071, -0.033]);
      impeller(engine, 0.319);
      keel(
        body,
        paint,
        [
          [s * 0.111, 0.061, -0.447, 0.13, 0.154],
          [s * 0.261, 0.217, -0.671, 0.084, 0.32],
          [s * 0.39, 0.484, -0.902, 0.031, 0.081],
        ],
        vertical,
      );
      keel(
        body,
        edge,
        [
          [s * 0.218, 0.033, -0.436, 0.13, 0.047],
          [s * 0.452, 0.16, -0.711, 0.142, 0.039],
          [s * 0.643, 0.127, -0.814, 0.033, 0.025],
        ],
        side,
      );
      keel(body, enamel, [
        [s * 0.163, 0.077, -0.267, 0.178, 0.29],
        [s * 0.253, 0.023, 0.257, 0.169, 0.25],
        [s * 0.129, -0.062, 0.788, 0.059, 0.141],
      ]);
      box(body, light, [s * 0.107, -0.046, 0.797], [0.041, 0.041, 0.041]);
      for (let j = 0; j < 3; j++) {
        const z = 0.238 - j * 0.161;
        rod(body, iron, [s * 0.334, -0.078, z - 0.223], [s * 0.354, -0.098, z + 0.108], 0.063, 0.068, 8);
        if (high) ring(body, copper, [s * 0.353, -0.098, z + 0.064], 0.065, 0.009, [0, 0, 0]);
      }
      vent(body, s * 0.117, 0.261, -0.263, 0.106, 6);
      if (high) {
        tube(
          body,
          copper,
          [
            [s * 0.235, 0.151, 0.292],
            [s * 0.384, 0.124, 0.253],
            [s * 0.577, 0.129, 0.319],
            [s * 0.836, 0.114, 0.281],
          ],
          0.014,
        );
        for (let i = 0; i < 5; i++)
          beam(
            body,
            black,
            [s * (0.252 + i * 0.045), 0.127, 0.029 + i * 0.016],
            [s * (0.336 + i * 0.045), 0.119, 0.281 + i * 0.018],
            0.016,
            0.019,
          );
      }
    }
    const turret = group(body, 'Turret', [0, -0.213, 0.093]);
    disc(turret, iron, [0, 0, 0], 0.161, 0.154, 0.192, 12);
    const gun = group(turret, 'recoil', [0, -0.11, 0]);
    ball(gun, black, [0, 0, 0], [0.178, 0.141, 0.211]);
    for (const s of sides) {
      keel(gun, paint, [
        [s * 0.134, 0, -0.146, 0.09, 0.09],
        [s * 0.104, 0, 0.093, 0.129, 0.206],
        [s * 0.081, 0, 0.51, 0.074, 0.084],
      ]);
      beam(gun, gold, [s * 0.051, 0, 0.219], [s * 0.049, 0, 0.484], 0.024, 0.018);
      box(gun, edge, [s * 0.096, 0, 0.411], [0.09, 0.13, 0.063]);
    }
    group(gun, 'muzzle', [0, 0, 0.531]);
  }

  function armory() {
    // A ribbed open vault around a vertical thrust stand. Seen at RTS
    // height the missing central roof exposes the active orange turbine.
    keel(body, black, [
      [0, 0.092, -0.704, 1.175, 0.173],
      [0, 0.104, -0.312, 1.416, 0.218],
      [0, 0.089, 0.677, 1.267, 0.171],
    ]);
    disc(body, enamel, [0, 0.241, 0.083], 0.441, 0.211, 0.481, 12);
    ring(body, copper, [0, 0.353, 0.083], 0.427, 0.027);
    const stand = group(body, 'thrustStand', [0, 0.485, 0.083]);
    impeller(stand, 0.35);
    for (const s of sides) {
      const x = 0.53 * s;
      const foot = group(body, 'strut' + s);
      keel(foot, iron, [
        [x, 0.153, -0.723, 0.286, 0.298],
        [x, 0.213, 0.254, 0.379, 0.361],
        [x, 0.14, 0.718, 0.289, 0.237],
      ]);
      for (let i = 0; i < 3; i++) {
        const z = 0.464 - 0.421 * i;
        const fin = group(body, 'buttress' + s + '_' + i);
        const upper = 0.798 + 0.264 * i;
        keel(
          fin,
          i === 1 ? iron : paint,
          [
            [0.68 * s, 0.139, z + 0.081, 0.18, 0.157],
            [0.553 * s, 0.633, z, 0.24, 0.189],
            [0.453 * s, upper, z - 0.063, 0.236, 0.142],
            [0.314 * s, upper + 0.124, z - 0.115, 0.145, 0.09],
          ],
          side,
        );
        beam(fin, edge, [s * 0.732, 0.281, z + 0.052], [s * 0.521, upper, z - 0.092], 0.034, 0.047);
        const a = [s * 0.602, 0.363, z + 0.137],
          b = [s * 0.459, upper, z - 0.003];
        rod(fin, copper, a, b, 0.033, 0.02);
        if (high)
          for (let j = 0; j < 5; j++)
            box(fin, black, lerp(a, b, (j + 1) / 6), [0.144, 0.029, 0.049], [0, 0, 0.283 * s]);
        box(fin, light, [s * 0.452, upper - 0.021, z + 0.056], [0.096, 0.038, 0.025]);
      }
      const press = group(body, 'vise' + s, [s * 0.422, 0.678, 0]);
      keel(press, enamel, [
        [0, 0, 0.191, 0.152, 0.109],
        [0, 0.086, -0.176, 0.173, 0.241],
        [0, 0.396, -0.472, 0.113, 0.143],
      ]);
      rod(press, black, [0, 0.019, 0.177], [-s * 0.231, 0.019, 0.177], 0.064, 0.077);
      rod(press, hot, [-s * 0.228, 0.019, 0.177], [-s * 0.236, 0.019, 0.177], 0.051);
      tube(
        press,
        copper,
        [
          [0, 0.034, 0.259],
          [s * 0.047, 0.164, 0.112],
          [s * 0.047, 0.247, -0.107],
          [0, 0.3, -0.297],
        ],
        0.025,
      );
      box(body, refractory, [s * 0.491, 0.328, 0.576], [0.194, 0.066, 0.091]);
      vent(body, s * 0.51, 0.332, 0.571, 0.125, 4);
      // A paired heat exchanger behind the test chamber.
      keel(body, black, [
        [s * 0.211, 0.193, -0.493, 0.392, 0.393],
        [s * 0.199, 0.919, -0.516, 0.374, 0.319],
        [s * 0.148, 1.371, -0.586, 0.214, 0.251],
      ]);
      for (let j = 0; j < 8; j++) {
        const p = [s * (0.155 + j * 0.01), 1.329 - j * 0.076, -0.548 + j * 0.007];
        box(body, j % 4 ? enamel : paint, p, [0.291 + j * 0.008, 0.054, 0.318], [0.172, 0, 0], 0.012);
        box(body, j % 3 ? copper : gold, add(p, [0, 0, 0.163]), [0.169, 0.021, 0.019]);
      }
    }
    keel(body, paint, [
      [0, 0.249, -0.395, 0.233, 0.164],
      [0, 1.003, -0.423, 0.19, 0.181],
      [0, 1.527, -0.603, 0.082, 0.126],
    ]);
    optic(body, [0, 1.133, -0.303], 0.112);
    for (const s of sides) {
      for (let i = 0; i < 3; i++) {
        const p = [s * (0.139 + 0.087 * i), 1.278 - i * 0.06, -0.527];
        keel(body, i === 2 ? paint : iron, [
          [...p, 0.105, 0.158],
          [...add(p, [0, 0.269, -0.069]), 0.063, 0.081],
          [...add(p, [0, 0.419, -0.094]), 0.017, 0.06],
        ]);
        if (high) rod(body, copper, add(p, [0, 0, 0.088]), add(p, [0, 0.338, -0.064]), 0.015, 0.011);
      }
      if (high)
        for (let j = 0; j < 3; j++) {
          const a = [s * (0.519 + j * 0.04), 0.588, 0.46],
            b = [s * (0.426 + j * 0.04), 1.06, 0.026],
            d = [s * (0.42 + j * 0.04), 1.253, -0.411];
          tube(body, j === 1 ? copper : black, [a, lerp(a, b, 0.3), b, lerp(b, d, 0.63), d], 0.024, 0.02);
          for (let i = 0; i < 8; i++) {
            const p = lerp(a, b, i / 8);
            beam(body, iron, add(p, [-0.024, 0, 0]), add(p, [0.024, 0, 0]), 0.015, 0.033);
          }
        }
    }
    for (let i = 0; i < 4; i++)
      box(body, iron, [0, 0.057 + 0.034 * i, 0.703 - 0.064 * i], [0.605, 0.052, 0.097]);
  }
  if (kind === 'mortar') mortar();
  else if (kind === 'gunship') gunship();
  else armory();
}

export function thrustPose(parts, u, p) {
  if (parts.thrustStand) {
    const phase = p.time * (u.project ? 3.5 : 1.31);
    parts.thrustStand.rotation.y = phase;
    parts.thrustStand.position.y = 0.465 + 0.027 * Math.cos(phase);
    for (const s of sides)
      parts['vise' + s].position.x = s * (0.422 - (u.project ? 0.101 : 0.032) * Math.sin(phase) ** 2);
  }
  for (const s of sides) {
    const duct = parts['duct' + s],
      spade = parts['spade' + s];
    if (duct)
      duct.rotation.set(
        0.46 * p.run + 0.073 * Math.sin(p.time * 2 + s),
        0,
        0.081 * s + 0.043 * p.yawSpeed,
        'YXZ',
      );
    if (spade) spade.rotation.x = 0.316 * p.run - 0.292 * p.charge - 0.326 * p.kick;
  }
}
