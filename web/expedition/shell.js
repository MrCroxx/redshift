import { organ } from './organ.js';
import { adapted } from './adapted.js';
import { calcites } from './calcites.js';
import { brood } from './brood.js';
import { shieldShell } from './bulwark.js';
import {
  claywork,
  PI,
  tau,
  point,
  add,
  path,
  sides,
  black,
  voids,
  copper,
  bone,
  ash,
  ivory,
  lip,
  flesh,
  muscle,
  scar,
  gold,
} from './craft.js';

// Cross-sections of the whorl grow logarithmically. The aperture is thicker
// than the buried centre and sweeps forward into the open mantle.
export function shell(kind, team, high) {
  const c = claywork(team, high);
  const { body, paint, light, group, box, ball, rod, disc, ring, sheet, tube } = c;
  function whorl(g, centre, r, turns = 2, detailed = true) {
    const frame = (u, v, offset = 0) => {
      const phi = 2.72 + (1 - u) * tau * turns;
      const a = tau * v,
        radius = r * Math.exp((u - 1) * turns * 1.44);
      const rib = tau * (u * turns * 23 + 0.19 * Math.cos(a) + 0.07 * Math.sin(a * 3));
      const fold = (0.5 + 0.5 * Math.cos(rib)) ** 3;
      const w = radius * (0.414 + 0.072 * fold) + offset;
      const dist = 0.66 * radius + Math.cos(a) * w;
      return [
        ...add(centre, [Math.sin(a) * w * 1.42, Math.cos(phi) * dist, Math.sin(phi) * dist]),
        (0.53 + 0.47 * fold) * (0.44 + 0.56 * u),
      ];
    };
    sheet(g, bone, high && detailed ? 224 : 74, high && detailed ? 32 : 14, (u, v) => frame(u, v), [
      6 * r,
      4 * r,
    ]);
    if (detailed)
      for (let j = 1; j <= (high ? 23 : 11); j++) {
        const u = 1 - (j - 0.48) / (turns * 23);
        tube(
          g,
          j % 4 ? ash : lip,
          path(high ? 16 : 8, (v) => frame(u + 0.003 * Math.sin(tau * v), -0.28 + v * 0.56, r * 0.006)),
          r * 0.008,
          r * 0.006,
          4,
          high ? 18 : 9,
        );
      }
    for (const s of sides) {
      ball(g, lip, add(centre, [s * r * 0.049, 0, 0]), [r * 0.041, r * 0.104, r * 0.104]);
      if (detailed) {
        const rim = path(71, (t) => {
          const u = 0.11 + t * 0.845;
          return frame(u, s > 0 ? 0.228 : 0.772, 0.002);
        });
        tube(g, lip, rim, 0.003, 0.009, 4, 80);
        tube(
          g,
          ash,
          rim.map((p) => add(p, [s * 0.006, 0.009, 0])),
          0.004,
          0.007,
          4,
          80,
        );
      }
      if (detailed && high)
        for (let j = 0; j < 3; j++) {
          const t = 0.892 - j * 0.048,
            a = s > 0 ? 0.224 : 0.776;
          tube(
            g,
            copper,
            [
              frame(t - 0.007, a),
              frame(t - 0.004, a, r * 0.031),
              frame(t + 0.008, a, r * 0.031),
              frame(t + 0.011, a),
            ],
            0.009,
            0.008,
            5,
            6,
          );
        }
    }
  }

  // The lower rim is rolled back over a darker inner lining. Folds follow
  // the direction of growth and continue into the structural buttresses.
  function mantle(g, p, w, h, length, fan = 0) {
    const shape = (u, v, layer = 0) => {
      const angle = (u - 0.5) * 3.64;
      const taper = 0.07 + 0.93 * Math.sqrt(Math.max(0, 1 - (1.47 * v - 0.998) ** 2));
      const ribs = (0.5 + 0.5 * Math.cos(angle * (fan ? 16 : 9) + 2 * v)) ** 1.8;
      const rows = (0.5 + 0.5 * Math.cos(8 * PI * v + 1.85 * Math.cos(angle * 3))) ** 5;
      const fold = 1 + (fan ? 0.14 : 0.037) * ribs + 0.025 * rows;
      return [
        ...add(p, [
          (w * taper * fold + layer) * Math.sin(angle),
          (h * (0.36 + 0.78 * Math.sin(PI * (v * 0.85 + 0.031))) * fold + layer) * Math.cos(angle) +
            -h * 0.116 +
            h * 0.017 * Math.cos(PI * v) +
            w * 0.036 * Math.cos(5 * angle),
          (v - 0.5) * length + (v > 0.7 ? (v - 0.7) * w * 0.41 * Math.cos(4 * angle) : 0),
        ]),
        0.685 + 0.225 * ribs + 0.105 * rows,
      ];
    };
    const seg = high ? 76 : 30;
    // The back closes around the viscera. Dark occlusion stays within
    // the mouth even when the camera is looking straight into the arch.
    ball(g, muscle, add(p, [0, 0.155 * h, 0.027 * length]), [w * 0.835, h * 0.508, length * 0.383]);
    if (high)
      for (let i = 0; i < 3; i++) {
        const start = 0.62 + i * 0.104;
        tube(
          g,
          i === 1 ? ash : lip,
          path(36, (u) => shape(u, start + 0.05 * Math.cos((u - 0.5) * 13.28), 0.003)),
          0.0047,
          0.0047,
          4,
          39,
        );
      }
    sheet(g, bone, seg, high ? 36 : 13, shape, [w * 7, length * 1.66]);
    sheet(g, lip, seg, 4, (u, v) => shape(u, 0.84 + 0.16 * v, -0.036), [2, 0.4], true);
    for (const [v, m, r] of [
      [1, ivory, 0.029],
      [0.935, ash, 0.011],
      [0.9, lip, 0.006],
      [0.36, ash, 0.013],
    ]) {
      tube(
        g,
        m,
        path(32, (u) => shape(u, v)),
        r * w * 1.68,
        r * w * 1.68,
        high ? 6 : 4,
        high ? 51 : 23,
      );
    }
    if (high) {
      // Faint growth lines and the darker ridges of repaired fractures.
      for (let i = 0; i < 7; i++) {
        const edge = 0.358 + i * 0.075;
        const line = (v) =>
          shape(
            0.078 + 0.844 * v,
            edge + 0.021 * Math.sin(31 * v + 0.78 * i) + 0.027 * Math.sin(7 * v),
            0.002,
          );
        tube(g, i % 3 ? ash : ivory, path(26, line), w * 0.006, w * 0.004, 4, 34);
      }
    }
    for (const side of sides) {
      const u = side < 0 ? 0.024 : 0.976;
      tube(
        g,
        ash,
        path(10, (v) => shape(u, v)),
        w * 0.044,
        w * 0.055,
      );
      if (high)
        for (let j = 0; j < 4; j++) {
          const t = 0.33 + j * 0.149,
            b = 0.5 + side * 0.234;
          tube(
            g,
            copper,
            [
              shape(b - 0.02, t),
              shape(b - 0.014, t, 0.022),
              shape(b + 0.02, t, 0.022),
              shape(b + 0.027, t),
            ],
            w * 0.012,
            w * 0.012,
            4,
            5,
          );
        }
    }
    if (high)
      for (let j = -3; j <= 3; j++) {
        const u = 0.5 + j * 0.123;
        tube(
          g,
          j === 0 ? ivory : ash,
          path(8, (v) => shape(u + 0.007 * Math.sin(PI * v), 0.5 + 0.4 * v, 0.004)),
          w * 0.011,
          w * 0.008,
          4,
          9,
        );
      }
    for (const s of sides) {
      tube(
        g,
        paint,
        path(8, (u) => shape(0.5 + s * (0.18 + 0.12 * u), 0.808, 0.009)),
        0.021,
        0.018,
        5,
        11,
      );
      tube(
        g,
        ash,
        path(8, (u) => shape(0.5 + s * (0.182 + 0.116 * u), 0.836, 0.012)),
        0.009,
        0.009,
        5,
        11,
      );
    }
  }

  function feet(g, r, n = 10) {
    ball(g, muscle, [0, 0.32 * r, 0], [0.8 * r, 0.351 * r, 0.826 * r]);
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n + 0.12,
        s = j % 2 ? 1 : -1;
      const root = point(r * 0.43, a, r * 0.46);
      const limb = group(g, 'tendril' + j, root, [0, a, 0]);
      const pts = [
        [0, 0, 0],
        [s * 0.074 * r, -r * 0.081, r * 0.239],
        [s * 0.13 * r, -r * 0.263, r * 0.344],
        [s * 0.088 * r, -r * 0.378, r * 0.533],
        [-s * 0.064 * r, -r * 0.425, r * 0.721],
        [-s * 0.193 * r, -r * 0.436, r * (0.825 + 0.08 * Math.cos(j * 4))],
      ];
      tube(
        limb,
        j % 3 === 1 ? muscle : flesh,
        pts,
        (v) => r * (0.225 * (1 - v ** 1.6) + 0.014) * (1 + 0.045 * Math.sin(v * 22 * PI)),
        null,
        high ? 10 : 6,
        high ? 26 : 10,
      );
      if (high) {
        tube(
          limb,
          scar,
          pts.slice(1, 5).map((p, i) => add(p, [0, r * (0.128 - 0.024 * i), r * 0.048])),
          r * 0.033,
          r * 0.009,
          5,
          12,
        );
        for (let i = 0; i < 3; i++)
          ball(
            limb,
            lip,
            [s * (0.18 - 0.022 * i) * r, (-0.234 - i * 0.065) * r, (0.39 + 0.077 * i) * r],
            [0.023 * r, 0.045 * r, 0.05 * r],
            null,
            6,
          );
      }
    }
  }
  function eyes(g, p, r) {
    ball(g, voids, p, [r, 0.455 * r, 0.5 * r]);
    for (let i = -2; i <= 2; i++) {
      ball(
        g,
        Math.abs(i) === 2 ? light : gold,
        add(p, [i * r * 0.278, Math.cos(i) * 0.027 * r, r * (0.45 - 0.055 * i * i)]),
        [0.082 * r, 0.082 * r, 0.095 * r],
        null,
        8,
      );
    }
    tube(
      g,
      copper,
      path(11, (t) => add(p, [Math.cos(t * PI) * r, 0.41 * r * Math.sin(t * PI), 0.26 * r])),
      0.05 * r,
      0.05 * r,
      5,
      13,
    );
  }
  // A muscular pressure sac terminates in a four-lipped siphon. Its
  // attachment and the flexing aperture share one local firing axis.
  const sap = [0xc3d978, 0.1, 0.21, 0.48];
  function emitter(t, p, r) {
    const gland = group(t, 'recoil', p);
    const valve = group(gland, 'siphon');
    const profile = (u, v) => {
      const a = u * tau;
      const flutes = 0.08 * Math.cos(a * 4) * v;
      const w = r * (0.73 + 0.36 * Math.sin(v * PI * 1.35) + flutes);
      return [
        Math.cos(a) * w,
        Math.sin(a) * w * 0.85,
        v * r * 2.35,
        0.69 + 0.27 * Math.sin(v * PI) - 0.17 * Math.cos(a * 4),
      ];
    };
    sheet(valve, scar, high ? 32 : 16, high ? 13 : 6, profile);
    ball(gland, muscle, [0, 0, 0], [r * 0.91, r * 0.89, r * 0.77]);
    for (let i = 0; i < 6; i++) {
      const a = i / 6;
      const points = path(9, (v) => profile(a + 0.041 * Math.sin(PI * v), v));
      tube(valve, i % 3 ? lip : ivory, points, r * 0.148, r * 0.045, high ? 6 : 4, 10);
      if (i % 2 === 0)
        tube(
          valve,
          sap,
          path(6, (v) => profile(a + 0.073, 0.15 + 0.79 * v)),
          0.026 * r,
          0.044 * r,
          4,
          7,
        );
    }
    // The apical slit opens between mineralised lobes, never a machined
    // gun barrel or a glowing bead on the end of a stalk.
    for (let j = 0; j < 3; j++) {
      const seam = (u, v) => {
        const a = ((j + u * 0.966) * tau) / 3;
        const rad =
          r * (0.766 - 0.408 * v + 0.223 * Math.sin(PI * v)) * (0.941 + 0.071 * Math.sin(u * PI));
        return [
          Math.cos(a) * rad,
          Math.sin(a) * rad * 0.91,
          r * (1.237 + v * (1.03 + 0.226 * Math.sin(PI * u))),
          0.66 + 0.28 * Math.sin(u * PI),
        ];
      };
      sheet(valve, j !== 2 ? ash : bone, high ? 12 : 6, 10, seam);
      tube(
        valve,
        lip,
        path(11, (v) => seam(0.037, v)),
        r * 0.123,
        r * 0.049,
        5,
        13,
      );
      tube(
        valve,
        ivory,
        path(10, (u) => seam(u, 1)),
        r * 0.051,
        r * 0.059,
        5,
        10,
      );
    }
    ball(valve, muscle, [0, 0, 2.307 * r], [0.453 * r, 0.376 * r, 0.119 * r]);
    ball(valve, sap, [0, 0, 2.391 * r], [0.162 * r, 0.092 * r, 0.056 * r]);
    group(valve, 'muzzle', [0, 0, 2.545 * r]);
  }
  function spire(g, p, r, h, m, twist = 3) {
    const f = (u, v, dr = 0) => {
      const a = tau * u,
        ring = (0.5 + 0.5 * Math.cos(tau * (v * twist - u))) ** 3;
      const rr = (0.98 + 0.16 * ring) * r * (1 - v) ** 0.87 + dr;
      return [
        ...add(p, [
          Math.sin(a) * rr + 0.16 * v * v * r,
          h * v + 0.067 * r * Math.cos(5 * a) * (1 - v),
          Math.cos(a) * rr - 0.52 * v * r,
        ]),
        0.72 + 0.27 * ring,
      ];
    };
    sheet(g, m, high ? 28 : 16, high ? 42 : 17, f, [r * 10, h * 2.8]);
    tube(
      g,
      ash,
      path(25, (u) => f(u, 0.015)),
      r * 0.071,
      r * 0.066,
      6,
      32,
    );
    tube(
      g,
      lip,
      path(55, (v) => f((v * twist - 0.443) % 1, v * 0.98, 0.007)),
      r * 0.041,
      r * 0.012,
      5,
      high ? 89 : 32,
    );
    if (high)
      for (let i = 0; i < 8; i++) {
        const a = (i * 0.382) % 1,
          b = 0.12 + i * 0.067;
        const start = f(a, b);
        rod(g, ivory, start, add(start, point(0.238 * r, a * tau, 0.136 * h)), r * 0.086, 0.002, 7);
      }
  }

  // A bare mantle, sensory cirri and a small painted breathing collar are
  // visible once the occupant has slipped out of the ceramic carapace.
  function pilot() {
    feet(body, 0.265, 8);
    const top = group(body, 'mantle', [0, 0.156, 0]);
    // Tapered mantle with a line of soft gills inside each flank fold.
    // Ribs follow the skin parametrically to keep their tips attached.
    const skin = (a, v, offset = 0) => {
      const r = Math.sin(PI * (0.145 + v * 0.854)) ** 0.68 * (1 - 0.29 * v);
      const ridge = (0.5 + 0.5 * Math.cos(13 * a + 2.5 * v)) ** 5;
      const fold = 1 + 0.069 * ridge + 0.04 * Math.sin(8 * PI * v - 2 * a);
      return [
        Math.sin(a) * (r * 0.17 * fold + offset),
        0.021 + 0.166 * v + Math.cos(a) * (r * 0.143 * fold + offset),
        0.136 - 0.495 * v,
        0.63 + ridge * 0.23 + 0.16 * Math.cos(a),
      ];
    };
    sheet(top, flesh, high ? 68 : 30, high ? 31 : 14, (u, v) => skin(tau * u, v), [0.78, 1.45]);
    for (const s of sides) {
      for (let n = 0; n < (high ? 10 : 6); n++) {
        const t = n / (high ? 10 : 6);
        const rib = path(8, (q) =>
          skin(s * (0.81 + 0.98 * q), 0.25 + 0.58 * t - 0.09 * q, 0.005 + 0.019 * Math.sin(PI * q)),
        );
        tube(top, n % 4 === 3 ? lip : scar, rib, 0.014 - 0.004 * t, 0.002, 6, 10);
      }
      for (let i = 0; i < (high ? 3 : 1); i++) {
        tube(
          top,
          i ? muscle : lip,
          path(14, (t) => skin(s * (0.18 + 0.22 * i + 0.15 * Math.sin(4 * t)), t * 0.75 + 0.12, 0.004)),
          0.007,
          0.002,
          5,
          16,
        );
      }
      const arm = group(top, 'cirrus' + s, [s * 0.103, 0.048, 0.103]);
      const feeler = [
        [0, 0, 0],
        [s * 0.068, 0.024, 0.083],
        [s * 0.105, 0.034, 0.175],
        [s * 0.124, -0.01, 0.261],
      ];
      tube(arm, flesh, feeler, 0.026, 0.008, 7, 12);
      tube(
        arm,
        scar,
        feeler.map((p) => add(p, [0, 0.011, 0])),
        0.008,
        0.002,
        5,
        9,
      );
      ball(arm, black, feeler.at(-1), [0.021, 0.016, 0.04], [-0.3, 0, 0], 9);
      ball(arm, light, add(feeler.at(-1), [0, 0.014, 0.002]), [0.009, 0.005, 0.018], null, 7);
      for (const d of sides)
        tube(
          top,
          muscle,
          [
            [s * 0.04, 0.01, 0.154],
            [s * (0.066 + d * 0.027), -0.037, 0.22],
            [s * (0.051 + d * 0.05), -0.083, 0.281],
            [s * (0.063 + d * 0.062), -0.116, 0.289 + d * 0.02],
          ],
          0.018,
          0.004,
          6,
          10,
        );
      for (let n = 0; n < 3; n++) {
        const p = skin(s * 1.64, 0.192 + n * 0.066, 0.005);
        ball(
          top,
          n === 0 ? copper : paint,
          p.slice(0, 3),
          [0.025, 0.046, 0.016],
          [-0.43, 0.337 * s, -0.12 * s],
          9,
        );
      }
    }
    ring(top, black, [0, -0.003, 0.008], 0.163, 0.019);
    ring(top, copper, [0, 0.019, 0.008], 0.163, 0.005);
    ball(top, muscle, [0, 0.037, 0.128], [0.136, 0.093, 0.092]);
    eyes(top, [0, 0.057, 0.187], 0.101);
  }
  // The shell grows at a rolled free edge. Grooves follow the order in
  // which the lips set. A shadowed inner skin frames the aperture.
  function hood(g, origin, w, h, l, sweep = 0, pigment = bone) {
    const surface = (u, v, bias = 0) => {
      const angle = (u - 0.5) * 3.231;
      const width = (0.42 + 0.58 * Math.sin(v * 1.97)) * (1 + 0.047 * Math.cos(13 * angle));
      const mark = (0.5 + 0.5 * Math.sin(31 * angle + Math.sin(7 * v))) ** 3;
      const depth = h * (0.46 + 0.67 * Math.sin(2.1 * v)) + 0.028 * h * mark + bias;
      return [
        ...add(origin, [
          (w * width + bias) * Math.sin(angle),
          depth * Math.cos(angle) + h * (v - 0.4) * sweep,
          l * (v - 0.5 + 0.006 * Math.cos(angle * 19) - 0.124 * (1 - Math.cos(angle)) * v * v),
        ]),
        0.67 + 0.19 * mark + 0.1 * v,
      ];
    };
    sheet(g, pigment, high ? 46 : 21, high ? 20 : 10, surface, [w * 6, l * 3]);
    sheet(g, lip, 22, 5, (u, v) => surface(u, 0.61 + 0.39 * v, -0.046 * w), [2, 1], true);
    for (const v of [0.78, 0.86, 1]) {
      tube(
        g,
        v === 1 ? ivory : v === 0.78 ? lip : ash,
        path(27, (u) => surface(u, v, 0.005)),
        w * (v === 1 ? 0.057 : 0.018),
        w * (v === 1 ? 0.048 : 0.014),
        6,
        high ? 37 : 22,
      );
    }
    for (let i = -3; i <= 3; i++) {
      const peak = 0.5 + 0.126 * i;
      tube(
        g,
        i % 2 ? ash : ivory,
        path(12, (v) => surface(peak + 0.012 * Math.sin(4 * v + i), v, 0.003)),
        w * 0.036,
        w * 0.012,
        5,
        high ? 17 : 8,
      );
    }
  }
  // Hollow flared tubes double as acoustic horns and as mineral vents.
  function chimney(g, p, r, h, bend, lipSize = 1) {
    const lipPos = (u, v, bias = 0) => {
      const a = tau * u,
        mark = (0.5 + 0.5 * Math.sin(a * 11 - 0.44 * v)) ** 3;
      const sweep =
        (0.82 + 0.17 * Math.cos(v * 5) + 0.193 * Math.cos(6 * v) + 0.09 * mark) *
        (0.89 + (lipSize - 0.85) * v ** 3);
      return [
        ...add(p, [
          bend[0] * v * v + (r * sweep + bias) * Math.sin(a),
          h * (v + 0.066 * Math.sin(a * 3 + 0.3) * v ** 4),
          bend[1] * v * v + (r * sweep + bias) * Math.cos(a),
        ]),
        0.691 + 0.21 * mark + 0.087 * v,
      ];
    };
    sheet(g, ash, high ? 32 : 16, high ? 18 : 9, lipPos);
    sheet(g, muscle, 22, 8, (u, v) => lipPos(u, 0.42 + 0.58 * v, -r * 0.17), [1, 1], true);
    for (const v of [0.79, 0.937, 1]) {
      tube(
        g,
        v === 1 ? ivory : lip,
        path(24, (u) => lipPos(u, v)),
        r * (v === 1 ? 0.11 : 0.044),
        r * (v === 1 ? 0.11 : 0.044),
        6,
        28,
      );
    }
    for (let i = 0; i < 5; i++)
      tube(
        g,
        i === 0 ? bone : ash,
        path(12, (v) => lipPos(0.2 * i + 0.07 * v, v, 0.003)),
        r * 0.081,
        r * 0.036,
        4,
        11,
      );
    ball(g, voids, add(p, [0.41 * bend[0], h * 0.56, 0.41 * bend[1]]), [r * 0.586, r * 0.311, r * 0.586]);
  }

  function crawler() {
    const tank = kind === 'tank',
      shield = kind === 'bulwark',
      soldier = kind === 'guard',
      armed = kind === 'warden',
      augur = kind === 'augur';
    const r = tank ? 0.652 : shield ? 0.69 : soldier ? 0.342 : augur ? 0.399 : 0.478;
    feet(group(body, 'occupant'), r, soldier ? 7 : tank || shield ? 12 : 9);
    const top = group(body, 'mantle', [0, r * 0.59, 0]);
    const turret = group(top, 'Turret');
    if (soldier) {
      // A swept, fluted auger silhouette with bristled keels.
      const cone = group(turret, 'spire', [0, 0, -0.006], [-0.375, -0.116, 0.093]);
      spire(cone, [0, 0.01, 0], 0.254, 0.784, bone, 3.85);
      for (const s of sides) {
        tube(
          cone,
          ash,
          [
            [s * 0.19, 0.036, 0.06],
            [s * 0.16, 0.223, 0.036],
            [s * 0.105, 0.436, 0.024],
            [s * 0.024, 0.75, 0.008],
          ],
          0.029,
          0.005,
        );
        for (let j = 0; j < 3; j++) {
          const h = 0.119 + j * 0.106;
          rod(
            cone,
            ivory,
            [s * (0.154 - j * 0.023), h, -0.057],
            [s * (0.346 - j * 0.053), h + 0.095, -0.144],
            0.039,
            0.004,
            7,
          );
        }
      }
      eyes(turret, [0, -0.009, 0.226], 0.089);
      emitter(turret, [0.1, 0.051, 0.197], 0.081);
      hood(turret, [0, 0.012, 0.104], 0.292, 0.181, 0.38, 0.09);
      for (const s of sides) {
        tube(
          turret,
          lip,
          [
            [s * 0.169, -0.071, 0.156],
            [s * 0.225, -0.027, 0.302],
            [s * 0.169, -0.087, 0.366],
          ],
          0.032,
          0.005,
        );
      }
    } else if (augur) {
      mantle(top, [0, 0.042, -0.056], 0.341, 0.257, 0.59, 1);
      for (const side of sides) {
        const cheek = group(top, 'ear' + side, [0.25 * side, 0.089, 0.04], [0, side * 0.72, side * 0.39]);
        for (let i = 0; i < 3; i++)
          ring(
            cheek,
            i === 1 ? copper : ivory,
            [0, 0.09, 0.031 * i],
            0.204 - i * 0.044,
            0.027,
            [0, 0, 0],
          );
        ball(cheek, flesh, [0, 0.09, 0], [0.192, 0.191, 0.041]);
        ball(cheek, light, [0, 0.09, 0.068], 0.046);
        tube(
          cheek,
          lip,
          [
            [0, -0.06, 0],
            [0, -0.196, 0.046],
            [0, -0.35, 0.093],
          ],
          0.029,
          0.012,
        );
      }
      eyes(top, [0, 0.004, 0.286], 0.118);
    } else if (shield) {
      shieldShell(c, group(turret, 'shield'));
    } else {
      mantle(
        turret,
        [0, r * 0.114, tank ? 0.151 : 0],
        r * 0.917,
        r * (tank ? 1.083 : 0.877),
        r * 1.91,
        !tank,
      );
      eyes(turret, [0, 0.066, r * 0.857], r * 0.31);
      if (tank) {
        // A heavy off-axis ammonite carries two throbbing resin bladders.
        hood(turret, [0, 0.052, 0.292], 0.586, 0.589, 1.027, 0.11);
        const spiral = group(turret, 'coil', [0.009, 0.813, -0.141], [0.094, -0.702, -0.096]);
        whorl(spiral, [0, 0, 0], 1.138, 2.32);
        emitter(turret, [0.446, 0.253, 0.534], 0.181);
        for (const s of sides) {
          const sac = group(turret, 'bladder' + s, [0.443 * s, 0.266, 0.174]);
          ball(sac, muscle, [0.102 * s, 0.043, 0], [0.146, 0.202, 0.263]);
          hood(sac, [s * 0.087, 0.045, -0.042], 0.187, 0.215, 0.627, -0.229, ash);
          for (let i = 0; i < 4; i++) {
            const z = 0.139 * i - 0.198;
            const r = 1 - 0.85 * z * z;
            tube(
              sac,
              i === 1 ? sap : lip,
              [
                [s * 0.117, -0.133, z],
                [s * 0.238 * r, -0.007, z - 0.012],
                [s * 0.231 * r, 0.144, z + 0.013],
                [s * 0.151, 0.23, z],
              ],
              0.025,
              0.014,
            );
          }
          for (let i = 0; i < 4; i++) {
            const a = 1.22 + i * 0.381;
            const pt = [s * 0.285, 0.685 + 0.62 * Math.sin(a), -0.146 + 0.643 * Math.cos(a)];
            rod(
              turret,
              ivory,
              pt,
              add(pt, [s * 0.095, 0.143 * Math.sin(a), 0.163 * Math.cos(a)]),
              0.061,
              0.004,
              7,
            );
          }
        }
        for (const s of sides) {
          tube(
            turret,
            ash,
            [
              [0.284 * s, 0.49, -0.116],
              [0.465 * s, 0.349, 0.073],
              [0.509 * s, 0.2, 0.44],
            ],
            0.063,
            0.035,
          );
          ball(turret, copper, [s * 0.455, 0.183, 0.425], [0.064, 0.076, 0.06]);
        }
      } else if (armed) {
        // The worker's mantle survives a refit. A lamellar gorget folds
        // across its shoulders, with a wide brow shielding the siphon.
        hood(turret, [0, 0.12, 0.134], 0.492, 0.386, 0.627, 0.29);
        for (const s of sides) {
          for (let j = 0; j < 4; j++) {
            const p = [s * (0.358 - 0.046 * j), 0.196 + 0.048 * j, 0.198 - 0.113 * j];
            const pathOut = (t) =>
              add(p, [
                s * (0.215 - 0.019 * j) * t,
                0.17 * Math.sin(t * PI * 0.62) + 0.035 * j * t,
                -(0.211 + 0.036 * j) * t * t,
              ]);
            tube(turret, j === 1 ? ash : ivory, path(9, pathOut), 0.088 - 0.011 * j, 0.003, 8);
            tube(
              turret,
              lip,
              path(7, (t) => add(pathOut(t * 0.7), [0, 0.069 * (1 - t), 0])),
              0.016,
              0.007,
              5,
              9,
            );
          }
        }
        emitter(turret, [0.266, 0.134, 0.314], 0.094);
      } else {
        // A pair of folded basket lips protects the mineral load.
        for (const s of sides) {
          const tray = group(top, 'basket' + s, [s * 0.279, 0.119, -0.177], [0, 0, -s * 0.371]);
          hood(tray, [0, 0.047, 0.019], 0.203, 0.196, 0.631, -0.352, s < 0 ? ash : bone);
          for (let i = 0; i < 3; i++)
            tube(
              tray,
              ash,
              [
                [0, 0.028, 0.088 - 0.089 * i],
                [s * 0.122, 0.156, 0.003 - 0.112 * i],
                [s * 0.145, 0.219, -0.079 - 0.136 * i],
              ],
              0.042,
              0.004,
            );
        }
        // The broad labrum shaves mineral flakes. Its overlapping teeth
        // share the bite, with the two outer valves bracing the fragment.
        const cutters = group(top, 'cutters', [0, -0.051, 0.379]);
        for (const s of sides) {
          const stem = [s * 0.207, 0.072, 0.027];
          tube(
            cutters,
            lip,
            [stem, [s * 0.312, 0.086, 0.198], [s * 0.282, -0.067, 0.304], [s * 0.187, -0.121, 0.342]],
            0.079,
            0.009,
          );
          const lamina = (u, v) => {
            const a = (0.16 + 1.64 * u) * s;
            return [
              Math.sin(a) * (0.092 + 0.24 * Math.sin(PI * v * 0.77)),
              0.081 + 0.083 * Math.cos(a) * Math.sin(v * PI) - 0.226 * v * v,
              0.023 + v * (0.25 + 0.131 * Math.cos(a)),
              0.58 + 0.42 * Math.sin(u * PI),
            ];
          };
          sheet(cutters, ash, 12, 14, lamina);
          for (let j = 0; j < 5; j++) {
            const u = 0.025 + j * 0.23;
            tube(
              cutters,
              j === 0 ? ivory : bone,
              path(9, (v) => lamina(u, v)),
              0.017,
              0.008,
              5,
              10,
            );
            tube(
              cutters,
              lip,
              [lamina(u, 0.89), lamina(u, 1), add(lamina(u, 1), [-s * 0.021, -0.022, 0.052])],
              0.021,
              0.003,
              5,
              5,
            );
          }
          tube(
            cutters,
            ivory,
            path(8, (u) => lamina(u * 0.988, 0.979)),
            0.025,
            0.017,
            5,
            9,
          );
        }
        const load = group(top, 'payload', [0, 0.17, -0.236]);
        for (let i = -1; i <= 1; i++)
          ball(load, lip, [i * 0.133, 0.1, 0], [0.156, 0.161, 0.168], null, 7);
      }
    }
  }
  function sail() {
    ball(body, muscle, [0, -0.017, 0.045], [0.234, 0.116, 0.482]);
    mantle(body, [0, 0.031, 0.061], 0.243, 0.214, 0.942);
    eyes(body, [0, 0.014, 0.498], 0.132);
    for (const side of sides) {
      const wing = group(body, 'wing' + side, [0.106 * side, 0.016, 0]);
      const f = (u, v) => [
        side * (0.014 + u * 0.935),
        0.032 +
          0.217 * Math.sin(u * PI) -
          0.044 * u +
          0.063 * Math.sin(v * PI) * (1 - u) +
          0.014 * Math.cos(21 * u + 6 * v),
        0.382 - 0.584 * u ** 1.48 - v * (0.826 - 0.81 * u) + 0.124 * (1 - u) * Math.sin(PI * u),
        0.81 + 0.19 * Math.cos(21 * u + 6 * v),
      ];
      sheet(wing, bone, high ? 42 : 19, high ? 18 : 8, f, [2.8, 1.42]);
      for (const v of [0, 0.93, 1])
        tube(
          wing,
          v === 0.93 ? paint : ash,
          path(15, (u) => f(u, v)),
          v === 0.93 ? 0.036 : 0.021,
          0.006,
        );
      for (let i = 1; i <= 4; i++)
        tube(
          wing,
          lip,
          path(8, (v) => f(i / 5 - 0.146 * v, v)),
          0.011,
          0.003,
          5,
          9,
        );
      const mount = [side * 0.361, -0.021, 0.04];
      ball(body, lip, mount, [0.145, 0.096, 0.24]);
      ring(body, copper, add(mount, [0, 0, 0.187]), 0.066, 0.018, [0, 0, 0]);
      ball(body, light, add(mount, [0, 0, 0.212]), 0.046);
    }
  }

  function nursery() {
    // A live ring of overlapping vaults, not a solid sphere. Paths enter
    // between the roots and converge on an amber incubation chamber.
    disc(body, muscle, [0, 0.095, 0], 1.49, 0.19, 1.385, 42);
    ring(body, lip, [0, 0.21, 0], 1.34, 0.112);
    disc(body, lip, [0, 0.19, 0], 0.91, 0.11);
    ring(body, gold, [0, 0.27, 0], 0.802, 0.037);
    for (let j = 0; j < 9; j++) {
      const a = (tau * j) / 9;
      const arch = group(body, 'vault' + j, point(1.119, a, 0.239), [0, a + 0.151, -0.095]);
      const h = 0.668 + 0.48 * (0.5 - 0.5 * Math.cos(a)) + 0.086 * Math.sin(a * 4);
      mantle(arch, [0, 0.036, 0], 0.538, h, 1.278, 0);
      hood(arch, [0, 0.067, 0.146], 0.551, h * 0.934, 0.859, 0.041, j % 3 ? bone : ivory);
      tube(
        arch,
        ash,
        [
          [-0.42, 0.046, 0.48],
          [-0.214, 0.19, 0.372],
          [0, 0.219, 0.293],
          [0.211, 0.188, 0.392],
          [0.48, 0.059, 0.471],
        ],
        0.034,
        0.013,
      );
      for (const s of sides)
        tube(
          arch,
          lip,
          [
            [0.29 * s, 0.293, -0.49],
            [0.385 * s, 0.121, 0.032],
            [0.448 * s, -0.026, 0.484],
            [0.484 * s, -0.241, 0.702],
          ],
          0.072,
          0.04,
        );
      // Soft muscular pads pin the shell to the ground on either
      // side of each opening. Leave the front passage clear.
      for (const s of sides) {
        ball(arch, scar, [s * 0.354, -0.079, 0.399], [0.159, 0.212, 0.367], [0, s * 0.25, -0.14 * s]);
        tube(
          arch,
          muscle,
          [
            [s * 0.281, -0.055, 0.183],
            [s * 0.279, -0.122, 0.466],
            [s * 0.304, -0.179, 0.682],
            [s * 0.236, -0.218, 0.804],
          ],
          0.091,
          0.018,
        );
        tube(
          arch,
          ash,
          [
            [s * 0.26, 0.094, 0.036],
            [s * 0.432, 0.081, 0.429],
            [s * 0.471, -0.134, 0.616],
            [s * 0.409, -0.239, 0.672],
          ],
          0.097,
          0.043,
        );
      }
      if (j) eyes(arch, [0, 0.064, 0.516], 0.226);
    }
    const crown = group(body, 'crest', [-0.134, 1.236, -0.743], [0.223, -PI * 0.37, 0.276]);
    whorl(crown, [0, 0, 0], 1.514, 2.15);
    for (const s of sides) {
      spire(body, [s * 0.975, 0.551, -0.64], 0.313, 0.88, ivory);
      tube(
        body,
        ash,
        [
          [s * 0.663, 0.442, -0.936],
          [s * 0.992, 0.981, -0.735],
          [s * 1.183, 0.991, -0.121],
          [s * 1.329, 0.598, 0.479],
        ],
        0.102,
        0.059,
      );
    }
    const pool = group(body, 'cradle', [0, 0.29, 0.053]);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.39;
      const p = point(0.145 * Math.sqrt(i + 1), a, 0.075 + 0.068 * (i % 3));
      ball(pool, bone, p, [0.143, 0.17, 0.182], null, 11);
      tube(
        pool,
        lip,
        [add(p, [-0.158, -0.021, 0.018]), add(p, [0, 0.132, -0.068]), add(p, [0.139, 0, 0.049])],
        0.023,
        0.012,
      );
    }
    // The rotating inner ring holds the aperture beyond the vaults.
    const gun = group(body, 'Turret', [0, 0.61, 0]);
    ring(gun, lip, [0, 0, 0], 1.501, 0.031);
    ball(gun, muscle, [0, 0.022, 1.552], [0.134, 0.149, 0.192]);
    emitter(gun, [0, 0.03, 1.668], 0.139);
  }

  function hatchery() {
    // Two living chambers share a mineral spine. The rear spiral feeds
    // both mouths, and each pod swings forwards on its own membrane.
    ball(body, muscle, [0, 0.142, -0.226], [1.344, 0.269, 1.252]);
    const crest = group(body, 'vault1', [0, 0.721, -0.483], [0.226, -0.735, 0.097]);
    whorl(crest, [0, 0.563, 0], 1.416, 2.21);
    for (const s of sides) {
      const i = s < 0 ? 0 : 2;
      const bay = group(
        body,
        'vault' + i,
        [s * 0.687, 0.17, 0.134],
        [0.038, s * 0.297, -s * 0.111, 'YXZ'],
      );
      mantle(bay, [0, 0.223, -0.041], 0.65, 1.08, 2.341);
      hood(bay, [0, 0.179, 0.443], 0.655, 0.938, 1.739, 0.006);
      // Separate sloping mineral ribs meet at a fork on the central
      // feeding whorl. Each has its own dark, recessed underside.
      for (let j = 0; j < 3; j++) {
        const p = [s * (0.064 + 0.093 * j), 1.182, 0.921 - 0.243 * j];
        const q = [-s * (0.254 + 0.079 * j), 1.334 + 0.104 * j, -0.198 - 0.24 * j];
        const tip = [-s * 0.411, 1.369 + 0.118 * j, -0.537 - 0.281 * j];
        tube(bay, lip, [p, q, tip], 0.073, 0.054);
        tube(
          bay,
          j === 0 ? bone : ash,
          [add(p, [0, 0.044, 0.04]), add(q, [0, 0.097, 0]), add(tip, [0, 0.073, 0.067])],
          0.044,
          0.114,
        );
      }
      for (let j = 0; j < 3; j++) {
        const z = 0.194 - 0.316 * j;
        const q = [s * (0.408 + 0.087 * j), 0.102, z];
        const crestline = (u, v) => {
          const x = u - 0.5;
          return add(q, [
            s * (0.247 * v - 0.219 * x * v),
            v * (0.946 + 0.351 * j + 0.063 * Math.cos(11 * PI * u)) + 0.107,
            x * (1 - v * 0.72) * 0.741 - v * v * 0.612,
          ]);
        };
        sheet(bay, ash, 22, 14, crestline);
        for (let k = 0; k <= 4; k++)
          tube(
            bay,
            k % 2 ? lip : bone,
            path(12, (v) => crestline(k / 4, v)),
            0.049,
            0.008,
            6,
            12,
          );
        tube(
          bay,
          ivory,
          path(22, (u) => crestline(u, 1)),
          0.014,
          0.007,
        );
        tube(
          bay,
          j === 2 ? lip : ash,
          [
            q,
            add(q, [s * 0.257, 0.149, 0.096]),
            add(q, [s * 0.361, 0.064, 0.38]),
            add(q, [s * 0.395, -0.088, 0.749]),
          ],
          0.096,
          0.024,
        );
      }
      for (const side of sides) {
        tube(
          bay,
          ivory,
          [
            [0.311 * side, 0.726, -0.298],
            [0.569 * side, 0.419, 0.628],
            [0.541 * side, 0.167, 0.903],
            [0.61 * side, -0.116, 1.387],
          ],
          0.091,
          0.05,
        );
        for (let j = 0; j < 3; j++) {
          const z = 0.626 + 0.139 * j;
          tube(
            bay,
            j % 2 ? lip : muscle,
            [
              [0.46 * side, 0.247, z],
              [0.394 * side, 0.089, z + 0.219],
              [0.268 * side, 0.007, z + 0.391],
            ],
            0.074,
            0.021,
          );
        }
      }
      const cradle = group(bay, 'hatch' + (s < 0 ? 0 : 1), [0, 0.026, 0.516]);
      ball(cradle, muscle, [0, 0.104, 0.277], [0.513, 0.233, 0.494]);
      whorl(cradle, [0, 0.262, 0.388], 0.386, 1.56, false);
      for (let j = -3; j <= 3; j++) {
        const z = 0.267 + 0.099 * j;
        tube(
          cradle,
          j % 2 ? ash : lip,
          [
            [-0.376, 0.061, z],
            [-0.263, 0.259, z + 0.029],
            [0, 0.319 - 0.013 * j * j, z + 0.053],
            [0.26, 0.248, z + 0.031],
            [0.387, 0.052, z],
          ],
          0.034,
          0.013,
          6,
        );
      }
      for (const side of sides) {
        const start = [side * 0.478, 0.188, 0.493];
        tube(
          cradle,
          lip,
          [start, [side * 0.465, 0.369, 0.616], [side * 0.251, 0.491, 0.689], [0, 0.556, 0.682]],
          0.092,
          0.062,
        );
        tube(
          cradle,
          ivory,
          [
            [side * 0.409, 0.217, 0.679],
            [side * 0.287, 0.386, 0.771],
            [side * 0.087, 0.441, 0.792],
          ],
          0.064,
          0.024,
        );
        ball(cradle, ash, [side * 0.224, 0.236, 0.715], [0.139, 0.169, 0.093], [0, 0, -side * 0.48]);
      }
      eyes(cradle, [0, 0.19, 0.793], 0.192);
    }
    for (const s of sides)
      for (let j = 0; j < 4; j++) {
        const p = [s * (0.184 + 0.119 * j), 0.607, -0.797];
        tube(
          body,
          j % 2 ? lip : scar,
          [
            p,
            [s * (0.638 + 0.124 * j), 0.149, -0.947],
            [s * (0.924 + 0.175 * j), 0.094, -0.422],
            [s * (1.09 + 0.153 * j), 0.02, -0.107],
          ],
          0.167 - 0.031 * j,
          0.027,
        );
      }
  }

  function outpost() {
    const well = kind === 'well',
      turret = kind === 'turret';
    ball(body, muscle, [0, 0.063, 0], [0.484, 0.153, 0.426]);
    // Mineral veins key into the ground. Pliant fringes rest against it
    // to sample vibration, independently of the raised acoustic sails.
    for (let j = 0; j < 11; j++) {
      const a = (tau * j) / 11;
      const l = 0.563 + 0.074 * Math.sin(j * 3.59);
      tube(
        body,
        j % 2 ? lip : muscle,
        [
          point(0.141, a - 0.627, 0.211),
          point(0.287, a - 0.461, 0.138),
          point(l * 0.786, a, 0.054),
          point(l, a + 0.163, 0.017),
        ],
        0.087,
        0.009,
      );
      if (j % 2 === 0)
        tube(
          body,
          j % 4 ? ash : bone,
          [point(0.177, a - 0.503, 0.312), point(0.345, a - 0.251, 0.194), point(0.47, a, 0.069)],
          0.057,
          0.013,
        );
    }
    if (turret) {
      const t = group(body, 'Turret', [0, 0.222, 0]);
      mantle(t, [0, 0.109, 0], 0.451, 0.431, 0.899);
      hood(t, [0, 0.111, 0.188], 0.482, 0.431, 0.652, 0.298);
      for (const s of sides) {
        for (let i = 0; i < 3; i++) {
          const y = i * 0.077;
          tube(
            t,
            i % 2 ? ash : ivory,
            [
              [s * 0.227, 0.213, -0.116],
              [s * 0.409, 0.462 + y, -0.064],
              [s * (0.519 - 0.094 * i), 0.548 + y * 1.64, -0.276 - 0.092 * i],
            ],
            0.098,
            0.005,
          );
        }
        tube(
          t,
          lip,
          [
            [s * 0.215, 0.103, 0.31],
            [s * 0.241, 0.216, 0.39],
            [s * 0.135, 0.247, 0.457],
          ],
          0.048,
          0.016,
        );
      }
      emitter(t, [0, 0.217, 0.349], 0.131);
    } else if (well) {
      const ear = group(body, 'crest', [0, 0.119, 0], [0.105, 0, 0]);
      for (let j = 0; j < 3; j++) {
        const a = (tau * j) / 3 + 0.37;
        const node = group(ear, 'sail' + j, [0, 0, 0], [0, a, 0]);
        const horn = (u, v, bias = 0) => {
          const x = (u - 0.5) * 2.11;
          const ripple = 0.5 + 0.5 * Math.cos(u * 21 * PI + v * 1.752);
          const r = v * (0.573 + 0.034 * ripple) + bias;
          return [
            Math.sin(x) * r,
            0.041 +
              v * (0.841 + 0.261 * Math.cos(x)) -
              0.197 * v * v * (1 - ripple) * 0.18 -
              0.185 * j * v,
            0.137 + 0.15 * v + 0.239 * v ** 3 + Math.cos(x) * (r * 0.368 - 0.211 * v),
            0.61 + 0.32 * ripple,
          ];
        };
        sheet(node, ivory, high ? 63 : 27, 20, horn, [3, 2]);
        sheet(node, lip, 28, 17, (u, v) => horn(u, v, -0.021), [2, 2], true);
        for (let i = 0; i <= 10; i++)
          tube(
            node,
            i % 3 ? ash : bone,
            path(11, (v) => horn(i / 10, v, 0.006)),
            0.024,
            0.008,
            6,
            12,
          );
        tube(
          node,
          bone,
          path(31, (u) => horn(u, 1)),
          0.029,
          0.024,
          6,
          36,
        );
        tube(
          node,
          lip,
          [
            [0, 0, 0.096],
            [0, 0.299, 0.112],
            [0, 0.37, 0.158],
          ],
          0.078,
          0.061,
        );
        tube(
          node,
          scar,
          path(10, (v) => horn(0.5, v, 0.019)),
          0.016,
          0.011,
          6,
          10,
        );
      }
      whorl(body, [0, 0.294, 0], 0.412, 1.77, false);
    } else {
      const core = group(body, 'cradle', [0, 0.407, 0]);
      whorl(core, [0, 0.132, -0.09], 0.501, 1.93, false);
      for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7;
        const node = group(body, 'frond' + i, point(0.283, a, 0.059), [0, a, 0]);
        chimney(node, [0, 0, 0], 0.118, 0.618 + 0.286 * Math.sin(i * 2.7), [0.057, 0.111], 0.862);
        for (let j = 0; j < 2; j++)
          tube(
            node,
            j % 2 ? bone : ash,
            [
              [0, 0.133, 0.139],
              [0.09, 0.273, 0.164],
              [0.04, 0.394 + 0.072 * j, 0.096],
              [0.034, 0.448 + 0.151 * j, 0.033],
            ],
            0.042,
            0.009,
          );
        tube(
          node,
          scar,
          [
            [0, 0.062, 0],
            [0.039, 0.197, 0.223],
            [0.087, 0.064, 0.32],
          ],
          0.064,
          0.028,
        );
      }
    }
  }

  if (['hollow', 'mantle', 'anemone', 'vent'].includes(kind)) organ(kind, c, { chimney });
  else if (['leech', 'slug', 'aegis', 'geyser'].includes(kind))
    adapted(kind, c, { feet, eyes, spire, chimney });
  else if (['urchin', 'borer', 'spire'].includes(kind)) calcites(kind, c, { feet, eyes, chimney });
  else if (['skitter', 'spitter', 'snare'].includes(kind)) brood(kind, c, { feet, eyes, emitter });
  else if (kind === 'drone') sail();
  else if (kind === 'pilot') pilot();
  else if (kind === 'hq') nursery();
  else if (kind === 'factory') hatchery();
  else if (['well', 'reef', 'turret'].includes(kind)) outpost();
  else crawler();
  return c.finish();
}
