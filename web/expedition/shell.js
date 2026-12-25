import {
  craft,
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
  const c = craft(team, high);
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
        0.52 + 0.31 * ribs + 0.16 * rows,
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
            [shape(b - 0.02, t), shape(b - 0.014, t, 0.022), shape(b + 0.02, t, 0.022), shape(b + 0.027, t)],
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
          j === 0 ? light : ash,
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
        light,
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
    ring(valve, bone, [0, 0, r * 2.23], 0.368 * r, r * 0.091, [0, 0, 0]);
    ball(valve, muscle, [0, 0, 2.317 * r], [0.345 * r, 0.3 * r, 0.113 * r]);
    ball(valve, sap, [0, 0, r * 2.4], [0.193 * r, 0.193 * r, 0.146 * r]);
    group(valve, 'muzzle', [0, 0, 2.545 * r]);
  }
  // Two independent, ribbed valves hinge from a common ligament. Their
  // cutting lips meet in front of the animal rather than emitting a shot.
  function shieldShell(t) {
    ball(t, muscle, [0, 0.121, -0.04], [0.579, 0.366, 0.756]);
    for (const side of sides) {
      const wing = group(t, 'valve' + side, [side * 0.046, 0.022, -0.54]);
      const shape = (u, v, layer = 0) => {
        const a = u * 1.67;
        const l = 1.245 - 0.206 * u + 0.056 * Math.cos(u * 7 * PI);
        const furrow = (0.5 + 0.5 * Math.cos(u * 14 * PI + 0.23 * Math.sin(v * 8))) ** 2;
        const width = 0.64 * (0.21 + 0.79 * Math.sin(PI * (0.046 + 0.85 * v)));
        const swell = width * (1 + 0.145 * furrow) + layer;
        return [
          side * (Math.sin(a) * swell + 0.009),
          Math.cos(a) * swell * 0.96 + 0.165 * v + 0.066,
          v * l - 0.071 * u,
          0.6 + 0.28 * furrow + 0.11 * Math.sin(v * 12),
        ];
      };
      sheet(wing, bone, high ? 63 : 29, high ? 28 : 14, shape, [2, 2], side > 0);
      sheet(wing, lip, high ? 32 : 18, 16, (u, v) => shape(u, v, -0.059), [2, 2], side < 0);
      for (let i = 0; i <= 7; i++) {
        const u = i / 7;
        const base = shape(u, 0.92, 0.009),
          end = shape(u, 1, 0.02);
        tube(
          wing,
          i % 3 ? ivory : ash,
          path(9, (v) => shape(u, 0.04 + v * 0.94, 0.009)),
          0.026,
          0.013,
          5,
          10,
        );
        rod(wing, i % 2 ? lip : ivory, base, add(end, [side * 0.038, 0.062, 0.156]), 0.073, 0.004, 8);
      }
      for (const [v, m, r] of [
        [1, ivory, 0.035],
        [0.825, paint, 0.045],
        [0.79, light, 0.011],
        [0.14, copper, 0.019],
      ])
        tube(
          wing,
          m,
          path(32, (u) => shape(u, v, 0.014)),
          r,
          r * 0.7,
          6,
          high ? 40 : 22,
        );
      // Collapsed barbed feeding appendage. Only the muscular section
      // telescopes. The ivory hook and its teeth stay rigid during a bite.
      const joint = group(t, 'socket' + side, [side * 0.281, -0.034, 0.361]);
      const neck = group(joint, 'tendon' + side);
      rod(neck, muscle, [0, 0, 0], [0, 0, 1], 0.107, 0.075);
      for (let i = 0; i < 6; i++)
        ring(
          neck,
          i % 2 ? scar : lip,
          [0, 0, (i + 0.4) / 6],
          0.104 - 0.005 * i,
          0.012,
          [0, 0, 0],
          tau,
          high ? 12 : 6,
        );
      neck.scale.z = 0.045;
      const claw = group(joint, 'mandible' + side, [0, 0, 0.045]);
      group(claw, 'hook' + side, [-side * 0.15, 0.051, 0.546]);
      tube(
        claw,
        scar,
        [
          [0, 0, 0],
          [side * 0.109, 0.052, 0.179],
          [side * 0.072, 0.062, 0.31],
          [-side * 0.031, 0.019, 0.391],
        ],
        0.117,
        0.063,
      );
      tube(
        claw,
        ivory,
        [
          [side * 0.106, 0.053, 0.231],
          [side * 0.11, 0.009, 0.357],
          [0, 0.027, 0.481],
          [-side * 0.15, 0.051, 0.546],
        ],
        0.09,
        0.009,
      );
      for (let i = 0; i < 4; i++)
        rod(
          claw,
          ash,
          [0, 0.051, 0.196 + i * 0.06],
          [-side * (0.086 + i * 0.019), 0.084, 0.225 + i * 0.063],
          0.033,
          0.003,
        );
    }
    eyes(t, [0, 0.041, 0.557], 0.149);
    group(t, 'muzzle', [0, 0.053, 0.925]);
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
      const cone = group(turret, 'spire', [0, 0, -0.006], [-0.29, 0, 0.065]);
      spire(cone, [0, 0.01, 0], 0.254, 0.858, bone, 4.25);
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
      ring(turret, paint, [0, 0.087, -0.052], 0.262, 0.022);
      ring(turret, light, [0, 0.111, -0.056], 0.255, 0.009);
    } else if (augur) {
      mantle(top, [0, 0.042, -0.056], 0.341, 0.257, 0.59, 1);
      for (const side of sides) {
        const cheek = group(top, 'ear' + side, [0.25 * side, 0.089, 0.04], [0, side * 0.72, side * 0.39]);
        for (let i = 0; i < 3; i++)
          ring(cheek, i === 1 ? copper : ivory, [0, 0.09, 0.031 * i], 0.204 - i * 0.044, 0.027, [0, 0, 0]);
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
      shieldShell(turret);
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
        const spiral = group(turret, 'coil', [-0.087, 0.777, -0.157], [0.026, 0.236, -0.11]);
        whorl(spiral, [0, 0, 0], 1.034, 2.18);
        emitter(turret, [0.395, 0.253, 0.502], 0.181);
        for (const s of sides) {
          const sac = group(turret, 'bladder' + s, [0.443 * s, 0.266, 0.174]);
          ball(sac, scar, [0.102 * s, 0.043, 0], [0.158, 0.226, 0.299]);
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
        // Conversion retains the worker's flat back and unfolds a line
        // of overlapping scutes. It cannot be mistaken for a tall scout.
        for (let i = 0; i < 5; i++) {
          const z = 0.233 - i * 0.144;
          const r = 0.401 - i * 0.024;
          ball(
            turret,
            i === 1 ? paint : bone,
            [0, 0.188 + i * 0.012, z],
            [r, 0.291 - i * 0.018, 0.195],
            [0.32, 0, 0],
            high ? 19 : 10,
          );
          for (const s of sides)
            rod(turret, ivory, [s * r * 0.67, 0.245, z], [s * r * 1.26, 0.349, z - 0.129], 0.059, 0.008);
        }
        emitter(turret, [0.266, 0.134, 0.314], 0.094);
      } else {
        const cutters = group(top, 'cutters', [0, -0.077, 0.385]);
        for (const s of sides)
          for (let i = 0; i < 3; i++) {
            const x = s * (0.07 + i * 0.097);
            tube(
              cutters,
              i === 2 ? ash : scar,
              [
                [x, 0.083, 0.004],
                [x * 1.27, 0.025, 0.224],
                [x * 1.29, -0.069, 0.297],
                [x * 0.87, -0.092, 0.391],
              ],
              0.039,
              0.017,
            );
            rod(cutters, copper, [x * 0.87, -0.092, 0.391], [x * 0.81, -0.112, 0.454], 0.024, 0.003);
          }
        const load = group(top, 'payload', [0, 0.17, -0.236]);
        for (let i = -1; i <= 1; i++) ball(load, lip, [i * 0.133, 0.1, 0], [0.156, 0.161, 0.168], null, 7);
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
      const arch = group(body, 'vault' + j, point(1.28, a, 0.298), [0, a, 0]);
      mantle(arch, [0, 0.08, 0], 0.536, 0.71, 1.128, 0);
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
      eyes(arch, [0, 0.026, 0.36], 0.181);
    }
    const crown = group(body, 'crest', [0, 1.121, -0.793], [0.159, PI * 0.5, -0.18]);
    whorl(crown, [0, 0, 0], 1.328, 2.15);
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
      ring(pool, gold, p, 0.142, 0.015, [0.78, a, 0]);
    }
    // The rotating inner ring holds the aperture beyond the vaults.
    const gun = group(body, 'Turret', [0, 0.61, 0]);
    ring(gun, copper, [0, 0, 0], 1.475, 0.031);
    emitter(gun, [0, 0.03, 1.599], 0.139);
  }

  function hatchery() {
    for (let i = -1; i <= 1; i++) {
      const bay = group(body, 'vault' + (i + 1), [i * 1.042, 0.18, -0.153], [0, i * 0.085, 0]);
      mantle(bay, [0, 0.299, 0], 0.589, 1.041, 2.24);
      for (const s of sides) {
        tube(
          bay,
          ivory,
          [
            [s * 0.37, 0.804, -0.74],
            [s * 0.531, 0.402, 0.438],
            [s * 0.497, 0.121, 0.801],
            [s * 0.527, -0.149, 1.28],
          ],
          0.122,
          0.055,
        );
        tube(
          bay,
          muscle,
          [
            [s * 0.28, 0.741, 0.18],
            [s * 0.211, 0.5, 0.553],
            [s * 0.189, 0.234, 0.774],
          ],
          0.05,
          0.038,
        );
      }
      const cradle = group(bay, 'hatch' + (i + 1), [0, 0.021, 0.669]);
      ball(cradle, ash, [0, 0.02, 0.23], [0.426, 0.204, 0.5]);
      ring(cradle, copper, [0, 0.126, 0.23], 0.369, 0.02);
      ring(cradle, gold, [0, 0.154, 0.23], 0.353, 0.013);
      whorl(cradle, [0, 0.354, 0.428], 0.334, 1.6, false);
      for (const s of sides) ball(bay, light, [s * 0.263, 0.332, 0.909], 0.041);
    }
    tube(
      body,
      lip,
      [
        [-1.5, 0.498, -1.122],
        [-0.265, 0.88, -1.281],
        [1.353, 0.413, -1.2],
      ],
      0.152,
      0.185,
    );
  }
  function outpost() {
    const well = kind === 'well',
      turret = kind === 'turret';
    disc(body, muscle, [0, 0.067, 0], 0.55, 0.14, 0.454);
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8;
      tube(
        body,
        j % 2 ? bone : ash,
        [
          point(0.181, a, 0.387),
          point(0.38, a, 0.192),
          point(0.539, a, 0.067),
          point(0.682, a + 0.168, 0.016),
        ],
        0.074,
        0.025,
      );
    }
    if (turret) {
      const t = group(body, 'Turret', [0, 0.252, 0]);
      mantle(t, [0, 0.147, 0], 0.501, 0.48, 0.919);
      spire(t, [0, 0.544, -0.093], 0.287, 0.548, bone, 2.6);
      emitter(t, [0, 0.231, 0.383], 0.13);
    } else if (well) {
      const ear = group(body, 'crest', [0, 0.218, 0], [0.43, 0, 0]);
      for (let i = 0; i < 6; i++) {
        const a = (tau * i) / 6,
          p = point(0.35, a, 0.075);
        tube(ear, lip, [p, point(0.432, a, 0.31), point(0.554, a, 0.738)], 0.053, 0.039);
      }
      sheet(
        ear,
        ivory,
        high ? 42 : 19,
        24,
        (u, v) => [
          ...point(
            0.123 + 0.394 * v * v + 0.02 * Math.cos(11 * tau * u),
            tau * u,
            0.763 * v + 0.115 * v * Math.sin(tau * 3 * u),
          ),
          0.33 + 0.62 * v,
        ],
        [3.33, 1.32],
      );
      for (let j = 0; j < 4; j++)
        ring(ear, j === 1 ? light : copper, [0, 0.157 * j, 0], 0.139 + 0.026 * j * j, 0.018);
    } else {
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5;
        const g = group(body, 'frond' + i, point(0.287, a, 0.143), [0.311, a, 0, 'YXZ']);
        spire(g, [0, 0, 0], 0.182, 0.69 + 0.126 * Math.sin(i * 4), bone, 2.5);
      }
      const core = group(body, 'cradle', [0, 0.541, 0]);
      ball(core, scar, [0, 0, 0], [0.23, 0.468, 0.23]);
      for (let j = 0; j < 4; j++)
        ring(core, j % 2 ? light : gold, [0, 0.124 * j - 0.156, 0], 0.246 - 0.007 * j, 0.021);
    }
  }

  if (kind === 'drone') sail();
  else if (kind === 'pilot') pilot();
  else if (kind === 'hq') nursery();
  else if (kind === 'factory') hatchery();
  else if (['well', 'reef', 'turret'].includes(kind)) outpost();
  else crawler();
  return c.finish();
}
