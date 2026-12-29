import {
  PI,
  tau,
  sides,
  point,
  add,
  path,
  ash,
  ivory,
  bone,
  muscle,
  flesh,
  scar,
  lip,
  voids,
  gold,
} from './craft.js';

const glaze = [0x677d79, 0.13, 0.34, 0, 0.54],
  sap = [0x778c59, 0.09, 0.31, 0.052],
  amber = [0x93543a, 0.13, 0.31, 0.025],
  vein = [0x5b302e, 0.07, 0.43];

// The mobile broods have the same soft, independently moving underside
// as the older shells. Their plates grow along different stress lines.
export function brood(kind, c, { feet, eyes, emitter }) {
  const { body, high, light, paint, ball, group, ring, sheet, tube } = c;
  function lamina(parent, surface, layer = bone, under = lip) {
    sheet(parent, layer, high ? 23 : 10, high ? 14 : 6, (u, v) => surface(u, v, 0), [1.36, 1.2]);
    sheet(
      parent,
      under,
      high ? 19 : 9,
      high ? 12 : 5,
      (u, v) => surface(u, v, -0.022),
      [1.3, 1.04],
      true,
    );
    const rim = (fn, m, r) =>
      tube(parent, m, path(high ? 17 : 9, fn), r, r * 0.56, high ? 5 : 4, high ? 19 : 9);
    rim((t) => surface(t, 1, -0.008), ivory, 0.016);
    rim((t) => surface(t, 0, -0.006), ash, 0.016);
    rim((t) => surface(0, t, -0.008), layer, 0.014);
    rim((t) => surface(1, t, -0.008), layer, 0.013);
  }
  if (kind === 'skitter') {
    feet(group(body, 'occupant'), 0.334, 6);
    const back = group(body, 'mantle', [0, 0.197, 0]);
    const head = group(back, 'Turret', [0, 0.009, 0]);
    ball(head, flesh, [0, 0.043, -0.06], [0.247, 0.172, 0.364]);
    // Two sweeping half-valves meet at a ridged keel over the proboscis.
    // The cutting edge moves a few degrees. It never stretches to the target.
    for (const s of sides) {
      const wing = group(head, 'scute' + s, [s * 0.058, 0.037, 0]);
      const shell = (u, v, depth) => {
        const a = (0.04 + 0.94 * v) * PI;
        const l = Math.sin(a) ** 0.81;
        const ridges = Math.cos(PI * 14 * (u - 0.112 * Math.sin(a)) + 0.64 * Math.sin(6 * a));
        return [
          s * (-0.044 + 0.339 * u * l + 0.075 * (1 - v) + 0.129 * u * (1 - v)),
          0.066 +
            0.191 * l * (1.15 - u ** 1.42) -
            0.087 * u +
            0.151 * (1 - v) ** 2.4 +
            0.01 * ridges +
            depth,
          -0.369 + 0.756 * v - 0.145 * u ** 1.7 + 0.054 * l * (1 - u),
          0.85 + 0.105 * ridges - 0.136 * u,
        ];
      };
      lamina(wing, shell, s === 1 ? bone : ivory, lip);
      for (let i = 0; i < 6; i++) {
        const u = (i + 0.61) / 6;
        tube(
          wing,
          i === 4 ? glaze : ash,
          path(12, (v) => shell(u + 0.024 * Math.sin(v * PI * 2), 0.05 + 0.88 * v, 0.005)),
          0.011,
          0.0025,
          5,
          high ? 16 : 9,
        );
      }
      const keel = path(15, (v) => shell(0.928, v, 0.018 + Math.sin(PI * v) * 0.008));
      tube(wing, glaze, keel, 0.016, 0.024, 6);
      tube(
        wing,
        light,
        path(7, (t) => shell(0.924, 0.43 + 0.18 * t, 0.032)),
        0.006,
      );
      // A recurved outer lip rides over the digging limbs. The ribs
      // double back on themselves like the teeth along a scallop edge.
      const blade = (u, v, d) => {
        const [x, y, z] = shell(0.91, 0.18 + 0.61 * v, 0);
        const hook = (0.051 + 0.949 * Math.sin(PI * v)) ** 0.77;
        return [
          x + s * u * hook * (0.117 + 0.043 * Math.cos(v * 18)),
          y + u * hook * (0.262 - 0.411 * v) + d * 0.57 - 0.019,
          z - 0.136 * u * hook + 0.065 * u * Math.sin(3 * PI * v),
          0.72 + 0.25 * Math.cos(PI * (v * 12 + u * 0.34)),
        ];
      };
      lamina(wing, blade, glaze, vein);
      tube(
        wing,
        ivory,
        path(20, (t) => blade(0.99, t, 0.026)),
        0.025,
        0.009,
        6,
        21,
      );
      const tail = path(12, (t) =>
        add(keel[0], [s * (0.089 * t - 0.143 * t * t), 0.268 * t ** 1.48, -0.102 * t + 0.048 * t ** 2]),
      );
      tube(wing, bone, tail, 0.058, 0.007, 7, 13);
      tube(
        wing,
        amber,
        tail.map((p, i) => add(p, [s * (0.048 - 0.0036 * i), 0.006, 0])),
        0.021,
        0.004,
        6,
        13,
      );
      for (let j = 0; j < 3; j++) {
        const p = blade(0.419, 0.32 + j * 0.137, 0.061);
        ball(wing, j === 1 ? light : sap, p, [0.018, 0.036, 0.021]);
      }
      tube(
        head,
        lip,
        [
          [0.081 * s, 0.031, 0.069],
          [s * 0.205, 0.047, 0.29],
          [0.106 * s, 0.087, 0.389],
        ],
        0.053,
        0.008,
      );
    }
    eyes(head, [0, 0.096, 0.299], 0.149);
    const beak = group(head, 'recoil', [0, 0.03, 0.274]);
    for (const s of sides) {
      const spur = group(beak, 'beak' + s, [s * 0.049, 0, 0]);
      tube(
        spur,
        ash,
        [
          [0, 0.014, 0],
          [s * 0.037, 0.01, 0.072],
          [s * 0.021, 0.006, 0.142],
          [-s * 0.035, 0.011, 0.206],
        ],
        0.044,
        0.003,
      );
      tube(
        spur,
        ivory,
        [
          [0, 0.042, 0],
          [s * 0.038, 0.029, 0.061],
          [-s * 0.018, 0.022, 0.185],
        ],
        0.016,
        0.005,
      );
    }
    ball(beak, voids, [0, 0, 0.065], [0.047, 0.044, 0.077]);
    ball(beak, gold, [0, 0, 0.121], 0.02);
    group(beak, 'muzzle', [0, 0, 0.173]);
  } else if (kind === 'spitter') {
    feet(group(body, 'occupant'), 0.505, 10);
    const mantle = group(body, 'mantle', [0, 0.313, 0]),
      head = group(mantle, 'Turret');
    ball(head, muscle, [0, 0.137, -0.027], [0.373, 0.264, 0.41]);
    const organ = group(head, 'cysts', [0, 0.209, -0.06]);
    // Distinct pressure chambers bulge through the fenestrated dorsal ribcage.
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      const r = 0.128 + 0.016 * Math.cos(3 * a);
      const centre = point(0.267, a, 0.082 + 0.102 * (1 - Math.cos(a)));
      ball(organ, i % 3 ? amber : sap, centre, [r * 0.97, r * 1.44, r * 0.97], [-0.38, a, 0, 'YXZ']);
      if (high)
        for (let j = 0; j < 6; j++) {
          const b = (tau * j) / 6 + 0.35;
          tube(
            organ,
            vein,
            path(9, (t) =>
              add(
                centre,
                point(r * Math.sin(0.15 + t * 2.7), b + 0.2 * t, r * 1.38 * Math.cos(0.15 + t * 2.7)),
              ),
            ),
            0.007,
            0.016,
            5,
          );
        }
    }
    ball(organ, sap, [0, 0.329, -0.055], [0.179, 0.207, 0.204]);
    // The chambers sit inside the vaulted ribs. Only the membranes
    // between the arches take the pressure load.
    for (let j = 0; j < 8; j++) {
      const a = (tau * (j + 0.5)) / 8,
        span = 0.14 + 0.055 * Math.sin(3 * a);
      const keel = (u, v, d) => {
        const phi = a + (u - 0.5) * (0.64 - 0.31 * v) + 0.23 * v;
        const rad = 0.427 * Math.cos(v * 1.18) + 0.015 * Math.sin(13 * u + 5 * v) + d;
        return [
          ...point(
            rad,
            phi,
            0.437 + 0.425 * Math.sin(v * 1.38) + span * v ** 5 * Math.sin(PI * u) - 0.072 * Math.cos(a),
          ),
          0.67 + 0.23 * Math.sin(9 * u + 4 * v) + 0.12 * v,
        ];
      };
      sheet(head, j % 3 ? bone : ash, high ? 15 : 6, high ? 10 : 4, (u, v) => keel(u, v, 0), [1, 1]);
      tube(
        head,
        ivory,
        path(11, (t) => keel(0.5, t, 0.012)),
        0.022,
        0.004,
      );
      tube(
        head,
        lip,
        path(11, (t) => keel(0, t, 0)),
        0.012,
        0.01,
      );
      if (high)
        for (const u of [0.23, 0.74])
          tube(
            head,
            ash,
            path(9, (t) => keel(u, t, 0.004)),
            0.008,
            0.004,
          );
    }
    for (const s of sides) {
      for (let i = 0; i < 4; i++) {
        const a = (0.19 + i * 0.228) * PI;
        const lamella = (u, v, d) => {
          const phi = s * (a + (u - 0.5) * (0.773 - 0.256 * v) + 0.31 * v ** 1.5);
          const w =
            0.33 +
            0.143 * Math.sin(PI * (v * 0.798 + 0.08)) -
            0.25 * v * v +
            0.013 * Math.sin(15 * u + v) +
            d;
          return [
            ...point(
              w,
              phi,
              -0.051 +
                (0.439 + i * 0.102) * v +
                0.115 * Math.sin(PI * u) * v * v +
                0.016 * Math.cos(19 * u),
            ),
            0.76 + 0.18 * Math.cos(19 * u + v) + 0.12 * v,
          ];
        };
        lamina(head, lamella, i % 2 ? ash : bone, vein);
        tube(
          head,
          i === 1 ? glaze : ivory,
          path(11, (t) => lamella(0.48, t, 0.018)),
          0.031,
          0.005,
        );
        if (high)
          tube(
            head,
            i === 2 ? paint : lip,
            path(14, (u) => lamella(u, 0.15 + 0.084 * Math.sin(u * PI), 0.016)),
            0.011,
          );
      }
      tube(
        head,
        flesh,
        [
          [s * 0.318, 0.122, 0],
          [s * 0.278, 0.224, 0.288],
          [s * 0.122, 0.172, 0.441],
        ],
        0.119,
        0.062,
      );
      tube(
        head,
        sap,
        [
          [s * 0.342, 0.168, 0.169],
          [s * 0.27, 0.277, 0.269],
          [s * 0.128, 0.249, 0.424],
        ],
        0.016,
        0.011,
      );
      ball(head, light, [s * 0.306, 0.213, 0.262], 0.026);
    }
    eyes(head, [0, 0.082, 0.374], 0.188);
    emitter(head, [0, 0.211, 0.277], 0.149);
  } else {
    // A floor-coupled rosette. The six partly buried ribs are static
    // transducers and the inner throat alone turns to deliver the resin.
    ball(body, muscle, [0, 0.139, 0], [0.534, 0.187, 0.533]);
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6;
      const strut = path(12, (t) =>
        point(0.258 + 0.466 * t, a + 0.159 * t, 0.043 + 0.445 * (1 - t) ** 1.5),
      );
      tube(body, vein, strut, 0.148, 0.02);
      tube(
        body,
        ash,
        strut.map((p, j) => add(p, [0, 0.081 * (1 - j / 14), 0])),
        0.081,
        0.013,
      );
      ball(body, scar, point(0.542, a + 0.13, 0.118), [0.082, 0.074, 0.139], [0, a, 0]);
      const leaf = (u, v, d) => {
        const phi = a + (0.955 - 0.56 * v) * (u - 0.5) + 0.66 * v;
        const radial =
          0.366 +
          0.124 * Math.sin(v * PI) -
          0.144 * v +
          0.16 * v ** 4 +
          0.016 * Math.cos(15 * u + 7 * v) +
          d;
        return [
          ...point(
            radial,
            phi,
            0.081 + 0.424 * v + 0.163 * Math.sin(u * PI) ** 2 * v * v + 0.082 * (i % 2) * v,
          ),
          0.72 + 0.15 * Math.cos(15 * u + 7 * v) + 0.18 * v,
        ];
      };
      lamina(body, leaf, i % 2 ? ivory : ash, lip);
      tube(
        body,
        glaze,
        path(15, (t) => leaf(0.66, t, 0.018)),
        0.028,
        0.004,
      );
      tube(
        body,
        light,
        path(8, (t) => leaf(0.27, 0.45 + 0.29 * t, 0.017)),
        0.008,
        0.004,
        4,
      );
      if (high)
        for (let j = 0; j < 4; j++)
          tube(
            body,
            bone,
            path(7, (t) => leaf(0.05 + j * 0.15, 0.24 + 0.68 * t, 0.003)),
            0.011,
            0.004,
          );
    }
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10;
      const r = 0.12 + 0.037 * Math.cos(a * 7);
      ball(body, i % 3 ? lip : ash, point(0.417, a, 0.174), [r, 0.139, r * 0.91]);
      if (high) {
        for (let j = 0; j < 4; j++) {
          const theta = a + j * 0.047;
          tube(
            body,
            scar,
            [
              point(0.592, theta, 0.071),
              point(0.481, theta - 0.07, 0.171),
              point(0.365, theta - 0.194, 0.291),
            ],
            0.004,
            0.017,
          );
        }
      }
    }
    // The throat must clear the near lip even on a downward shot.
    const neck = group(body, 'throatStem', [0, 0.443, 0]);
    ball(neck, flesh, [0, 0.186, 0], [0.238, 0.321, 0.226]);
    for (let j = 0; j < 5; j++)
      ring(neck, j % 2 ? scar : ivory, [0, 0.125 + j * 0.071, 0], 0.213 - 0.009 * j, 0.028);
    const head = group(neck, 'Turret', [0, 0.431, 0]);
    ball(head, bone, [0, 0.008, -0.04], [0.199, 0.153, 0.198]);
    for (const s of sides) {
      tube(
        head,
        glaze,
        [
          [s * 0.082, 0.085, 0.092],
          [s * 0.168, 0.227, -0.011],
          [s * 0.113, 0.26, -0.109],
        ],
        0.031,
        0.003,
      );
      ball(head, sap, [s * 0.121, 0.065, 0.113], [0.065, 0.087, 0.085]);
    }
    emitter(head, [0, 0.022, 0.071], 0.116);
  }
}

export function broodPose(parts, p, beat) {
  if (parts.cysts) {
    const pressure = 0.064 * Math.sin(beat * 1.2) + 0.212 * p.charge - 0.274 * p.kick;
    parts.cysts.scale.set(1 + 0.43 * pressure, 1 + pressure, 1 + 0.38 * pressure);
  }
  if (parts.throatStem) {
    parts.throatStem.position.y =
      parts.throatStem.userData.rest.p.y + 0.021 * Math.sin(beat) + 0.091 * p.charge - 0.074 * p.kick;
  }
  if (parts.scute1)
    for (const s of sides) {
      const valve = parts['scute' + s];
      valve.rotation.z =
        s * (0.12 * p.charge - 0.16 * p.kick - 0.08 * p.run + 0.025 * Math.sin(beat + 0.63 * s));
      parts['beak' + s].rotation.y = s * (0.073 + p.charge * 0.211 - 0.085 * p.kick);
    }
}
