import {
  bone,
  ash,
  ivory,
  lip,
  scar,
  flesh,
  muscle,
  voids,
  frost,
  PI,
  tau,
  sides,
  point,
  path,
  lerp,
  add,
} from './craft.js';
const peat = [0x633e3b, 0.13, 0.66],
  membrane = [0x845752, 0.12, 0.63],
  opal = [0x358285, 0.217, 0.29],
  lagoon = [0x154147, 0.21, 0.4],
  brine = [0xc7e397, 0.27, 0.28, 1.25];
const turn = [0, 0, 0];
// Growth lines are embedded in the surface instead of painted circles.
// The moving valve, its rim, nerves and deposits share one local frame.
export function nacre(c) {
  const { high, rod, tube, sheet } = c;
  function shell(g, m, fn, ribs = 8, rim = 0.015, tones = ivory) {
    const n = high ? 4 : 2;
    sheet(
      g,
      m,
      ribs * n,
      high ? 21 : 8,
      (u, v) => {
        const [x, y, z] = fn(u, v);
        const r = 1 - Math.sin(u * PI * ribs) ** 2;
        return [x, y + 0.013 * r, z, 0.815 + 0.185 * r];
      },
      [1.4, 1.85],
    );
    for (let i = 0; i <= ribs; i += high ? 1 : 2) {
      const v = i / ribs;
      const line = path(high ? 11 : 5, (t) => fn(v, t * 0.974 + 0.014));
      tube(
        g,
        i === 0 || i === ribs ? tones : i % 3 === 1 ? ash : m,
        line,
        rim * (i % 2 ? 1.2 : 0.86),
        rim * 0.435,
        high ? 6 : 4,
        high ? 15 : 6,
      );
    }
    if (high) {
      for (let j = 0; j < 3; j++)
        tube(
          g,
          j === 2 ? tones : ash,
          path(18, (t) => fn(t, 0.302 + 0.21 * j + 0.02 * Math.sin(t * PI * 6))),
          rim * 0.25,
          rim * 0.27,
          4,
          18,
        );
    }
    tube(
      g,
      tones,
      path(high ? 16 : 8, (t) => fn(t, 0.991)),
      rim * 1.16,
      rim * 0.72,
      high ? 8 : 4,
      high ? 20 : 9,
    );
  }
  function tooth(g, a, b, r, m = bone, bend = [0, 0.028, 0.016]) {
    const end = add(lerp(a, b, 0.6), bend);
    tube(g, m, [a, end, b], r, 0.003, high ? 9 : 5, high ? 9 : 4);
    if (high) rod(g, lip, a, lerp(a, end, 0.22), r * 1.071, r * 0.882, 9);
  }
  function opening(g, o, r, m = lip) {
    const { ring, rod } = c;
    const at = (z) => add(o, [0, 0, r * z]);
    rod(g, m, at(-1.1), at(-0.079), r * 0.711, r, 12);
    ring(g, bone, o, r, r * 0.139, turn);
    rod(g, voids, at(-0.114), at(-0.051), r * 0.972, r * 0.917, 12);
    ring(g, opal, at(-0.042), r * 0.71, r * 0.108, turn);
    rod(g, lagoon, at(-0.141), at(0), r * 0.607, r * 0.355);
    rod(g, frost, at(-0.036), at(0.04), r * 0.353, r * 0.253);
  }
  return { shell, tooth, opening };
}

export function pelagic(c, k) {
  const { shell, tooth, opening } = nacre(c);
  const { body: g, high, paint, light, group, ball, tube, ring, sheet } = c;
  const scout = k === 'manta',
    bell = k === 'medusa';
  if (bell) {
    // A pressure bell shaped around eight buoyancy chambers. The acid sac
    // hangs beneath the rigid navel, clear of the retracting skirt.
    const b = group(g, 'canopy', [0, 0.01, 0]);
    ball(b, muscle, [0, 0.026, 0], [0.59, 0.288, 0.59]);
    ball(b, opal, [0, 0.249, 0], [0.509, 0.509, 0.509]);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      const cap = (u, v) => {
        const t = a + (u - 0.5) * (0.421 + 0.22 * v) + 0.404 * v;
        const r = 0.099 + 0.56 * Math.sin(PI * 0.582 * v) + 0.098 * v + 0.062 * Math.sin(PI * u) * v;
        const y =
          0.704 -
          0.525 * v * v +
          0.113 * Math.sin(u * PI) * Math.sin(PI * v) -
          0.098 * v ** 6 * Math.sin(PI * u) ** 2;
        return point(r, t, y);
      };
      shell(b, i % 4 === 0 ? paint : bone, cap, high ? 5 : 4, 0.013);
      tube(
        b,
        lagoon,
        path(9, (v) =>
          point(
            0.118 + 0.56 * Math.sin(PI * 0.592 * v) + 0.098 * v,
            a + 0.393 + 0.403 * v,
            0.71 - 0.52 * v * v,
          ),
        ),
        0.079,
        0.036,
      );
      tube(
        b,
        opal,
        path(9, (v) =>
          point(0.232 + 0.514 * Math.sin(PI * 0.51 * v), a + 0.42 + 0.414 * v, 0.696 - 0.515 * v * v),
        ),
        0.032,
        0.019,
      );
      for (let j = 1; j <= 4; j++)
        ball(b, j === 2 ? frost : light, cap(0.052, 0.425 + 0.132 * j), 0.021, null, 7);
      const w = group(g, 'streamer' + i, point(0.587, a, 0.115), [0, a, 0]);
      // The hem corkscrews outwards, above the mouth's traverse plane.
      sheet(w, i % 3 ? membrane : peat, high ? 12 : 6, high ? 18 : 8, (u, v) => {
        const f = (u - 0.5) * 2;
        return [
          0.232 * f * (1 - v * 0.44) + 0.156 * v * v,
          -0.437 * v + 0.064 * Math.cos(f * PI * 3) * v * v,
          0.059 + 0.152 * v + 0.054 * Math.sin(v * 2 * PI) + 0.056 * v * Math.cos(f * PI * 3),
          0.91 + 0.079 * Math.cos(PI * f * 6),
        ];
      });
      tube(
        w,
        scar,
        [
          [0, 0.032, 0.017],
          [0.066, -0.105, 0.19],
          [0.202, -0.235, 0.155],
          [0.334, -0.27, 0.246],
        ],
        0.048,
        0.009,
      );
      tube(
        w,
        i % 2 ? opal : scar,
        [
          [-0.068, 0.068, 0.063],
          [0.041, -0.137, 0.191],
          [0.154, -0.454, 0.205],
          [0.252, -0.606, 0.316],
          [0.31, -0.764 - 0.099 * Math.sin(a), 0.229],
        ],
        0.051,
        0.009,
      );
      tube(
        w,
        i % 3 ? muscle : membrane,
        [
          [0.098, 0.042, -0.031],
          [0.206, -0.095, 0.026],
          [0.178, -0.342, 0.069],
          [0.127, -0.516, 0.128],
        ],
        0.063,
        0.014,
      );
      if (high) tooth(w, [0.032, -0.101, 0.203], [0.174, -0.276, 0.344], 0.033, ivory);
    }
    ring(b, lip, [0, 0.697, 0], 0.138, 0.043);
    ring(b, ivory, [0, 0.72, 0], 0.124, 0.018);
    ball(b, lagoon, [0, 0.694, 0], [0.129, 0.04, 0.122]);
    for (let i = 0; i < 11; i++) {
      const a = (i * tau) / 11;
      tooth(
        b,
        point(0.127, a, 0.693),
        point(0.144, a - 0.235, 0.846 + 0.099 * Math.sin(3 * a)),
        0.038,
        ivory,
      );
    }
    ring(g, lagoon, [0, -0.186, 0], 0.255, 0.091);
    ball(g, scar, [0, -0.204, 0], [0.246, 0.247, 0.253]);
  } else {
    // Wide smooth membranes distinguish the listener from the short,
    // rigid serrations of the aerial hunter.
    const w = scout ? 0.216 : 0.299;
    ball(g, muscle, [0, 0.033, -0.039], [w, 0.165, 0.718]);
    ball(g, opal, [0, 0.062, 0.146], [w * 0.88, 0.167, 0.371]);
    for (const s of sides) {
      const b = group(g, 'wing' + s, [s * w * 0.56, 0.047, -0.026]);
      if (scout) {
        const fan = (u, v) => {
          const width = 1.18 - 0.151 * Math.cos(PI * u);
          const x = s * (width * v + 0.092);
          const y = 0.11 - 0.153 * v + 0.136 * Math.sin(PI * v) + 0.096 * v * v * (1 - u);
          const z =
            0.607 - 0.424 * v - 0.31 * v * v - u * (1.262 - 0.96 * v) + 0.257 * u * u * Math.sin(v * PI);
          return [x, y + 0.025 * Math.cos(u * 7 * PI) * v, z];
        };
        sheet(b, membrane, high ? 42 : 16, high ? 27 : 9, (u, v) => {
          const p = fan(u, v);
          return [...p, 0.734 + 0.25 * Math.sin(u * PI * 8) ** 2];
        });
        for (let i = 0; i < 8; i++) {
          const u = i / 7;
          tube(
            b,
            i === 0 ? ivory : i === 7 ? lip : i % 3 ? ash : peat,
            path(9, (t) => fan(u, t)),
            i === 0 ? 0.059 : 0.022,
            i === 0 ? 0.023 : 0.006,
            high ? 8 : 4,
            high ? 14 : 7,
          );
        }
        shell(
          b,
          bone,
          (u, v) => add(fan(0.013 + 0.271 * u, v * 0.885), [0, 0.029 + 0.012 * Math.sin(PI * u), 0.036]),
          5,
          0.01,
        );
        tube(
          b,
          lagoon,
          path(17, (t) => add(fan(0.255, t), [0, 0.042, 0])),
          0.019,
          0.016,
        );
        for (let i = 0; i < 7; i++)
          ball(
            b,
            i % 3 ? opal : frost,
            add(fan(0.278, 0.291 + i * 0.103), [0, 0.051, 0]),
            0.017,
            null,
            7,
          );
        tube(
          g,
          scar,
          [
            [s * 0.08, 0.02, -0.38],
            [s * 0.112, 0.003, -0.771],
            [s * 0.082, 0.097, -1.005],
            [s * 0.189, 0.168, -1.296],
          ],
          0.046,
          0.009,
        );
        tube(
          g,
          ivory,
          [
            [s * 0.152, 0.072, 0.386],
            [s * 0.321, 0.104, 0.525],
            [s * 0.367, 0.051, 0.758],
            [s * 0.278, 0.103, 0.88],
          ],
          0.077,
          0.014,
        );
      } else {
        const secondary = group(b, 'finRay' + s, [s * 0.13, 0.038, -0.114]);
        for (let i = 0; i < 2; i++) {
          const root = i ? secondary : b;
          shell(
            root,
            i ? paint : ivory,
            (u, v) => {
              const r = 0.142 + v * (i ? 0.439 : 0.688) + 0.055 * Math.sin(PI * u);
              const y =
                (i ? 0.051 : 0.043) + 0.16 * Math.sin(PI * u) * Math.sin(PI * v) + v * (i ? 0.34 : 0.025);
              const z =
                (i ? 0.18 : 0.48) - (i ? 0.84 : 0.781) * v - u * (i ? 0.51 : 0.684) * (1 - v * 0.839);
              return [s * r, y, z];
            },
            high ? 6 : 4,
            0.014,
          );
        }
        for (let i = 0; i < 5; i++) {
          const z = 0.223 - 0.129 * i;
          tooth(
            b,
            [s * 0.193, 0.031, z],
            [s * (0.54 - 0.038 * i), 0.136 + i * 0.029, z - 0.65],
            0.062,
            i % 2 ? lip : bone,
          );
        }
        tube(
          g,
          peat,
          [
            [s * 0.112, 0.061, -0.261],
            [s * 0.214, 0.132, -0.499],
            [s * 0.203, 0.071, -0.879],
          ],
          0.132,
          0.061,
        );
        tooth(g, [s * 0.209, 0.072, -0.824], [s * 0.143, 0.051, -1.09], 0.053);
        tube(
          g,
          bone,
          [
            [s * 0.169, 0.048, 0.201],
            [s * 0.291, 0.104, 0.503],
            [s * 0.18, -0.041, 0.744],
          ],
          0.088,
          0.019,
        );
      }
    }
    for (let i = 0; i < 4; i++) {
      const r = w * (1.18 - i * 0.159);
      shell(
        g,
        i === 3 ? paint : bone,
        (u, v) => {
          const a = (u - 0.5) * PI * 1.089;
          return [
            r * Math.sin(a) * (1 - 0.39 * v),
            0.072 + r * 0.83 * Math.cos(a) * (1 - 0.212 * v) + 0.071 * Math.sin(PI * v),
            0.205 - 0.206 * i - 0.387 * v - 0.064 * Math.cos(a),
          ];
        },
        high ? 8 : 4,
        0.013,
      );
    }
    for (const s of sides) {
      ball(g, lip, [s * w * 0.42, 0.083, 0.544], [0.086, 0.109, 0.134]);
      ball(g, scout ? frost : brine, [s * w * 0.44, 0.075, 0.647], [0.025, 0.029, 0.039]);
      tube(
        g,
        ash,
        [
          [s * 0.034, 0.207, 0.173],
          [s * 0.08, 0.195, 0.438],
          [s * w * 0.61, 0.121, 0.617],
          [s * 0.019, 0.069, 0.753],
        ],
        0.093,
        0.013,
      );
      for (let i = 0; i < 3; i++)
        ball(
          g,
          scout ? frost : brine,
          [s * (w * 0.439 + 0.025 * i), 0.087 + i * 0.009, 0.638 - 0.047 * i],
          0.014,
          null,
          6,
        );
      tube(
        g,
        ivory,
        [
          [s * 0.099, 0.145, 0.318],
          [s * 0.156, 0.156, 0.416],
          [s * 0.14, 0.071, 0.681],
        ],
        0.029,
        0.01,
      );
    }
    if (scout) return;
  }
  const y = bell ? -0.432 : -0.224;
  const t = group(g, 'Turret', [0, y, 0.021]);
  ball(t, lip, [0, 0.066, 0], [0.123, 0.149, 0.134]);
  const r = group(t, 'recoil');
  const length = bell ? 0.492 : 0.39;
  const bulb = group(r, 'acidGland');
  ball(bulb, opal, [0, 0, 0.113], [0.103, 0.097, 0.188]);
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    const at = (d, z) => [d * Math.sin(a), d * Math.cos(a), z];
    tube(
      r,
      i % 2 ? ash : bone,
      [at(0.072, 0.022), at(0.106, 0.162), at(0.055, length - 0.034)],
      0.034,
      0.009,
    );
  }
  opening(r, [0, 0, length - 0.054], bell ? 0.094 : 0.067);
  group(r, 'muzzle', [0, 0, length]);
}
