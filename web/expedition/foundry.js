// The lander's frames, the assembly bay and the vehicles all follow
// the same split ogive. Its two halves bear against actual hardpoints.
import { craft, lerp, sides, black, iron, edge, copper, voids, gold, path } from './craft.js';
const rolled = [0x333337, 0.67, 0.421],
  steel = [0x5f5c59, 0.69, 0.462],
  enamel = [0x272628, 0.48, 0.394],
  ash = [0xae9f86, 0.3, 0.602],
  amber = [0xed873c, 0.25, 0.41, 0.69],
  canvas = [0x322a27, 0.17, 0.813];

export function foundry(u, high) {
  const c = craft(u.team, high);
  const { body, group, keel, disc, box, rod, ring, tube, beam, sheet, paint } = c;
  const add = ([x, y, z], [dx, dy, dz]) => [x + dx, y + dy, z + dz];
  const lateral = [0, 0, 1];
  const trim = (g, A, B, w, mat = steel) => beam(g, mat, A, B, w, w * 0.49);
  function rivets(g, A, B, n, r) {
    if (!high) return;
    for (let i = 0; i < n; i++) disc(g, edge, lerp(A, B, (i + 0.5) / n), r, r * 0.82, r * 0.85, 6);
  }
  function bridge() {
    for (const s of sides) {
      // Tension ribs route the load from the crown into the three
      // landing feet. Keep the nose clear for the armoured roll door.
      const g = group(body, 'abutment' + s);
      for (let j = 0; j < 3; j++) {
        const delta = (j - 1) * 0.348;
        const rib = [
          [2.929 * s, 0.106, 1.219 + delta, 0.262, 0.351],
          [2.279 * s, 0.737, 1.012 + delta, 0.315, 0.548],
          [1.863 * s, 1.388, 0.673 + delta, 0.329, 0.494],
          [1.457 * s, 2.135, 0.428 + delta, 0.241, 0.349],
          [1.032 * s, 2.57, 0.324 + delta, 0.173, 0.189],
        ];
        keel(g, j === 1 ? paint : rolled, rib, lateral);
        for (let i = 0; i < rib.length - 1; i++) {
          const b = add(rib[i], [s * 0.093, 0.103, 0.092]);
          const e = add(rib[i + 1], [s * 0.108, 0.079, 0.092]);
          trim(g, b, e, j === 1 ? 0.048 : 0.071);
          if (high && i > 0) {
            rivets(g, b, e, 4, 0.028);
            for (let k = 0; k < 3; k++) {
              const q = lerp(b, e, (k + 0.25) / 3);
              box(g, black, q, [0.147, 0.045, 0.208], [0, 0, s * 0.411], 0.009);
            }
          }
        }
      }
      // The counter-brace carries exhaust and power over the service
      // walk. Gaps between ribs stay open at the tactical camera angle.
      const frame = group(body, 'stay' + s);
      const p = [1.163 * s, 1.741, -0.813],
        tip = [2.717 * s, 0.153, -1.843];
      keel(
        frame,
        iron,
        [
          [...tip, 0.407, 0.297],
          [s * 2.174, 1.381, -1.524, 0.362, 0.427],
          [...p, 0.287, 0.424],
        ],
        lateral,
      );
      for (const i of sides) {
        const delta = [0.087 * i, 0.034, 0.122 * i];
        tube(
          frame,
          black,
          [
            add(p, delta),
            add([s * 1.78, 1.279, -1.384], delta),
            add([s * 1.913, 0.632, -1.621], delta),
            add(tip, delta),
          ],
          0.079,
          0.094,
          7,
          14,
        );
      }
      box(frame, enamel, [s * 2.573, 0.156, -1.767], [0.683, 0.318, 0.642], [0, s * 0.553, 0], 0.054);
      for (let j = 0; j < 4; j++) {
        const x = s * (1.436 + 0.176 * j),
          a = [x, 1.561 - 0.163 * j, -1.219 - 0.088 * j],
          b = [x + 0.083 * s, 2.049 - 0.167 * j, -1.301 - 0.106 * j];
        keel(
          frame,
          black,
          [
            [...a, 0.167, 0.283],
            [...b, 0.152, 0.243],
          ],
          [1, 0, 0],
        );
        box(frame, j === 0 ? gold : amber, b, [0.114, 0.056, 0.034]);
      }
      // The two halves of the entrance rim are mechanically anchored at
      // the base of the loading ramp.
      const door = group(body, 'arch' + s);
      const foot = [s * 1.175, 0.149, 1.914],
        apex = [s * 0.092, 2.444, 1.256];
      const route = [
        [...foot, 0.378, 0.282],
        [s * 0.973, 1.531, 1.63, 0.338, 0.315],
        [s * 0.681, 1.953, 1.512, 0.363, 0.279],
        [...apex, 0.204, 0.194],
      ];
      keel(door, rolled, route, lateral);
      for (let i = 0; i < 3; i++) {
        const b = add(route[i], [-0.039 * s, 0.038, 0.163]);
        const e = add(route[i + 1], [-0.039 * s, 0.038, i === 2 ? 0.103 : 0.163]);
        trim(door, b, e, 0.055, steel);
        for (let j = 0; j < 5; j++) {
          const a = lerp(b, e, j / 5);
          trim(
            door,
            add(a, [-s * 0.116, 0, -0.019]),
            add(lerp(b, e, (j + 0.63) / 5), [-s * 0.116, 0, -0.019]),
            0.037,
            j % 3 ? amber : gold,
          );
        }
      }
      const z = -0.53;
      for (let i = 0; i < 5; i++) {
        const x = s * (1.051 + i * 0.131);
        const start = [x, 1.421 - 0.237 * i, z - 0.29],
          end = [s * (0.756 + 0.063 * i), 2.746 - 0.124 * i, z];
        keel(door, i % 2 ? black : rolled, [
          [...start, 0.106, 0.213],
          [...end, 0.052, 0.147],
        ]);
        box(door, i % 2 ? copper : steel, end, [0.067, 0.072, 0.179]);
      }
    }
  }
  function forge() {
    // A shoulder at each side of the deck carries the suspended press.
    // The front portal is lower to leave the moving saddle in view.
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        const g = group(body, 'bow' + s + '/' + j);
        const z = 0.833 - 0.742 * j,
          y = 1.976 + 0.293 * j;
        const stations = [
          [1.581 * s, 0.085, z, 0.213, 0.173],
          [1.506 * s, 0.691, z, 0.25, 0.291],
          [1.213 * s, 1.343, z - 0.042, 0.238, 0.228],
          [0.682 * s, y - 0.319, z - 0.109, 0.196, 0.186],
          [0.074 * s, y, z - 0.218, 0.143, 0.107],
        ];
        keel(g, rolled, stations, lateral);
        for (let i = 0; i < 4; i++) {
          const start = stations[i],
            end = stations[i + 1];
          const A = add(start, [0.071 * s, 0.056, 0.088]),
            B = add(end, [0.069 * s, 0.041, 0.076]);
          trim(g, A, B, i === 1 ? 0.071 : 0.04, j === 1 ? paint : steel);
          if (high) {
            rivets(g, A, B, 4, 0.013);
            for (let k = 0; k < 3; k++)
              trim(
                g,
                add(lerp(A, B, k / 3), [-0.095 * s, 0, -0.057]),
                add(lerp(A, B, (k + 0.59) / 3), [-0.095 * s, 0, -0.057]),
                0.026,
                black,
              );
          }
        }
        if (j !== 1) {
          tube(
            g,
            black,
            [
              [1.416 * s, 0.208, z],
              [1.39 * s, 0.88, z],
              [1.02 * s, 1.513, z - 0.042],
              [0.19 * s, y - 0.147, z - 0.244],
            ],
            0.042,
            0.029,
          );
          box(g, iron, [1.506 * s, 0.607, z], [0.291, 0.256, 0.328], [0, 0, 0.243 * s], 0.021);
        }
        box(
          g,
          paint,
          [s * 0.625, y - 0.236, z - 0.159],
          [0.267, 0.185, 0.209],
          [0, 0, -s * 0.533],
          0.016,
        );
        trim(g, [s * 0.154, y - 0.148, z - 0.131], [s * 0.543, y - 0.343, z - 0.04], 0.033, amber);
      }
      const g = group(body, 'gantry' + s);
      const A = [s * 0.087, 1.867, 0.914],
        B = [s * 0.087, 2.547, -1.089];
      keel(g, iron, [
        [...A, 0.091, 0.098],
        [...B, 0.127, 0.161],
      ]);
      trim(g, add(A, [0, 0.071, 0]), add(B, [0, 0.083, 0]), 0.044, steel);
      for (let j = 0; j < 6; j++) {
        const p = lerp(A, B, (j + 0.19) / 6);
        box(g, j % 3 === 0 ? ash : paint, p, [0.148, 0.119, 0.168], [0.312, 0, 0], 0.016);
      }
    }
    const saddle = group(body, 'saddle', [0, 2.381, -0.648]);
    box(saddle, rolled, [0, 0, 0], [0.555, 0.287, 0.533], [0.297, 0, 0], 0.031);
    for (const s of sides) {
      box(saddle, paint, [0.279 * s, 0, 0], [0.101, 0.195, 0.378], [0.291, 0, 0], 0.025);
      rod(saddle, iron, [s * 0.209, -0.041, 0.029], [s * 0.209, -0.533, 0.029], 0.046, 0.067);
      rod(saddle, edge, [s * 0.209, -0.451, 0.029], [s * 0.209, -0.913, 0.029], 0.029, 0.023);
      box(
        saddle,
        black,
        [s * 0.185, -0.877, 0.029],
        [0.114, 0.273, 0.199],
        [-0.029, 0, 0.247 * s],
        0.022,
      );
      box(saddle, gold, [s * 0.154, -1.01, 0.038], [0.073, 0.044, 0.139]);
    }
  }
  function scout() {
    for (const s of sides) {
      const g = body;
      const x = s * 0.454;
      keel(g, rolled, [
        [x, -0.008, 0.444, 0.196, 0.093],
        [s * 0.705, 0.059, 0.117, 0.169, 0.107],
        [s * 0.806, 0.135, -0.279, 0.096, 0.071],
        [s * 0.779, 0.16, -0.614, 0.037, 0.028],
      ]);
      keel(g, black, [
        [s * 0.126, 0.04, 0.385, 0.074, 0.079],
        [s * 0.183, 0.131, 0.079, 0.097, 0.051],
        [s * 0.227, 0.202, -0.157, 0.078, 0.084],
        [s * 0.152, 0.231, -0.544, 0.021, 0.034],
      ]);
      trim(g, [s * 0.707, 0.112, 0.149], [s * 0.801, 0.178, -0.297], 0.036, paint);
      for (let j = 0; j < 4; j++)
        trim(
          g,
          [s * (0.247 + 0.033 * j), 0.056, -0.151],
          [s * (0.312 + 0.083 * j), 0.093, -0.364 + 0.022 * j],
          0.019,
          edge,
        );
    }
    if (!high) body.scale.setScalar(0.663);
  }
  function cowl() {
    const tank = u.kind === 'tank';
    const radius = tank ? 0.548 : 0.482;
    for (const s of sides) {
      const x = radius * s;
      if (tank) {
        // The tread shroud is stepped in three overlapping rolled
        // strips. Leave the turret's full cone of depression open.
        for (let i = 0; i < 3; i++) {
          const z = -0.679 + i * 0.503;
          const q = x + 0.036 * s * i;
          keel(body, i === 1 ? iron : rolled, [
            [q, 0.26, z - 0.316, 0.193, 0.071],
            [q, 0.413, z - 0.063, 0.24, 0.111],
            [q, 0.391, z + 0.146, 0.252, 0.096],
            [q, 0.209, z + 0.384, 0.187, 0.032],
          ]);
          trim(
            body,
            [q + s * 0.089, 0.453, z - 0.048],
            [q + s * 0.102, 0.388, z + 0.166],
            0.033,
            i % 2 ? paint : steel,
          );
        }
        for (let j = 0; j < 3; j++)
          trim(
            body,
            [0.382 * s, 0.418, -0.671 + 0.059 * j],
            [0.622 * s, 0.426, -0.664 + 0.059 * j],
            0.023,
            ash,
          );
      } else {
        // The orange bands identify the hard clamps, outside the
        // working envelope of the ore bin and the stowed repair tool.
        keel(body, rolled, [
          [x, 0.388, -0.716, 0.141, 0.111],
          [x, 0.737, -0.443, 0.142, 0.181],
          [x, 0.795, 0.131, 0.13, 0.146],
          [x, 0.412, 0.615, 0.201, 0.077],
        ]);
        for (let i = 0; i < 3; i++) {
          const z = i * 0.127 - 0.338;
          rod(body, steel, [s * 0.522, 0.487, z - 0.173], [s * 0.526, 0.774, z], 0.039, 0.026, 7);
          box(body, i === 1 ? ash : paint, [x, 0.854, z], [0.148, 0.038, 0.075], [0.052, 0, 0], 0.008);
        }
        tube(
          body,
          black,
          [
            [x, 0.417, 0.633],
            [s * 0.528, 0.596, 0.369],
            [s * 0.561, 0.639, -0.139],
            [x, 0.468, -0.69],
          ],
          0.044,
          0.027,
        );
        trim(body, [x, 0.808, 0.134], [x, 0.449, 0.591], 0.042, steel);
      }
    }
  }
  function trooper() {
    const hood = group(body, 'visor', [0, 0.505, 0.012]);
    keel(hood, steel, [
      [0, 0.021, -0.084, 0.105, 0.088],
      [0, 0.053, -0.021, 0.169, 0.13],
      [0, 0.069, 0.041, 0.14, 0.074],
      [0, 0.046, 0.139, 0.072, 0.017],
    ]);
    keel(hood, black, [
      [0, 0.016, -0.049, 0.161, 0.041],
      [0, 0.036, 0.073, 0.135, 0.042],
      [0, 0.028, 0.108, 0.112, 0.027],
    ]);
    box(hood, gold, [0, 0.035, 0.108], [0.092, 0.008, 0.011]);
    const collar = group(body, 'collar', [0, 0.32, 0]);
    for (const s of sides) {
      keel(collar, rolled, [
        [s * 0.093, 0.106, -0.129, 0.079, 0.052],
        [s * 0.111, 0.19, -0.061, 0.117, 0.06],
        [s * 0.103, 0.169, 0.036, 0.124, 0.073],
        [s * 0.093, 0.104, 0.104, 0.089, 0.027],
      ]);
      box(collar, paint, [0.158 * s, 0.144, -0.022], [0.03, 0.057, 0.081], [0, 0, 0.334 * s]);
      trim(collar, [0.156 * s, 0.177, 0.027], [0.149 * s, 0.108, 0.091], 0.012, ash);
      const cape = (v, t) => {
        const a = v * 1.841 + 0.066 * t;
        const fold = Math.sin(v * 23 + 0.2 * t);
        const r = 0.109 + 0.089 * t + 0.011 * fold;
        return [
          s * Math.sin(a) * r,
          0.139 - 0.378 * t + (0.044 * Math.cos(v * 6) + 0.079 * v) * t ** 2,
          -r * Math.cos(a) - 0.044 * t * t,
          0.664 + 0.239 * fold,
        ];
      };
      sheet(collar, canvas, high ? 24 : 12, 12, cape);
      tube(
        collar,
        black,
        path(11, (t) => cape(1, t)),
        0.008,
        0.004,
        5,
        11,
      );
      tube(
        collar,
        paint,
        path(12, (t) => cape(0.96, t)),
        0.005,
        0.003,
        5,
        12,
      );
    }
    if (!high) body.scale.setScalar(0.546);
  }
  if (u.kind === 'guard') trooper();
  else if (u.kind === 'hq') bridge();
  else if (u.kind === 'factory') forge();
  else if (u.kind === 'drone') scout();
  else cowl();
  return c.finish();
}
