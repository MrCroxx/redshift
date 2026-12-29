// Listening organs couple into bedrock. The silencing mat spreads
// over loose soil instead. At field zoom the two read as a horn and a disk.
import {
  bone,
  ivory,
  lip,
  ash,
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
  add,
} from './craft.js';
import { nacre } from './pelagic.js';
const reed = [0x87845b, 0.196, 0.48],
  mucosa = [0x874a39, 0.084, 0.53],
  amber = [0xc99d46, 0.245, 0.353],
  vein = [0x2f7473, 0.299, 0.418];
export function organ(kind, c, { chimney }) {
  const { body: g, group, ball, high, paint, light, rod, tube, ring, sheet } = c;
  const { shell, opening, tooth } = nacre(c);
  const ear = kind === 'hollow',
    trap = kind === 'anemone',
    mat = kind === 'mantle';
  const n = mat ? 9 : trap ? 6 : 7;
  ball(g, muscle, [0, 0.089, 0], [0.59, 0.149, 0.59]);
  for (let j = 0; j < n; j++) {
    const a = (j * tau) / n;
    const r = 0.677 + 0.039 * Math.sin(17 * j);
    const pts = [
      point(0.197, a, 0.263),
      point(0.322, a - 0.14, 0.151),
      point(0.543, a + 0.024, 0.072),
      point(r, a + 0.24, 0.034),
    ];
    tube(g, j % 3 ? lip : scar, pts, 0.131, 0.031, high ? 9 : 5, high ? 13 : 7);
    if (high)
      tube(
        g,
        ash,
        pts.map((q) => add(q, [0, 0.067, 0])),
        0.046,
        0.014,
      );
    if (!mat)
      tooth(
        g,
        point(0.513, a + 0.021, 0.074),
        point(r - 0.022, a + 0.19, 0.289),
        0.084,
        j % 3 ? bone : paint,
      );
  }
  if (ear) {
    const lipCurve = (u, v) => {
      const a = PI * 2 * u + 0.457 * v,
        d = 0.119 + 0.372 * v * v + 0.081 * (Math.sin(PI * v * 2 + 0.8) + 1) * 0.5;
      return [
        d * Math.sin(a) + 0.136 * v,
        0.226 + 0.908 * v + 0.261 * Math.sin(a) * v ** 3,
        d * Math.cos(a) - 0.026 * v,
      ];
    };
    const funnel = group(g, 'drum', [0, 0, 0]);
    shell(funnel, ivory, lipCurve, high ? 18 : 10, 0.017);
    sheet(
      funnel,
      paint,
      high ? 44 : 22,
      high ? 14 : 8,
      (u, v) => {
        const [x, y, z] = lipCurve(u, v);
        const a = u * PI * 2 + 0.457 * v;
        return [x - 0.043 * Math.sin(a), y - 0.019, z - 0.043 * Math.cos(a), 0.41 + 0.503 * v];
      },
      [1, 1],
      true,
    );
    for (let j = 0; j < 4; j++) {
      const v = 0.76 + 0.072 * j;
      tube(
        funnel,
        j === 2 ? lip : ash,
        path(28, (t) => lipCurve(t, v)),
        0.022,
        0.021,
        6,
        28,
      );
    }
    const wire = group(funnel, 'ossicle', [0.023, 0.487, 0]);
    rod(wire, lip, [0, -0.104, 0], [0.076, 0.476, 0], 0.086, 0.023);
    ball(wire, amber, [0.076, 0.49, 0], [0.066, 0.117, 0.064]);
    for (const s of sides) {
      const p = [s * 0.332, 0.157, 0.191];
      tube(g, paint, [p, [s * 0.408, 0.456, 0.297], [s * 0.277, 0.776, 0.309]], 0.129, 0.066);
      tooth(g, [s * 0.293, 0.672, 0.279], [s * 0.214, 0.987, 0.437], 0.068);
    }
  } else if (trap) {
    const cap = group(g, 'Turret', [0, 0.89, 0]);
    ball(g, flesh, [0, 0.361, 0], [0.313, 0.337, 0.314]);
    tube(
      cap,
      scar,
      [
        [0, -0.79, 0],
        [0, -0.222, 0],
        [0, 0.208, 0.031],
      ],
      0.166,
      0.16,
    );
    for (let j = 0; j < 9; j++) {
      const a = (j * tau) / 9;
      shell(
        g,
        j % 3 ? bone : paint,
        (u, v) => {
          const t = a + (u - 0.5) * 0.827 * (1 - v * 0.76);
          const r = 0.344 + 0.081 * Math.sin(PI * (u + v * 0.54)) + 0.024 * v * v;
          return point(
            r,
            t,
            0.126 + v * (0.479 + 0.127 * Math.sin(a * 3 + 0.26)) + 0.093 * Math.sin(u * PI) * v,
          );
        },
        4,
        0.012,
      );
      tube(
        g,
        vein,
        [point(0.389, a, 0.165), point(0.366, a, 0.358), point(0.274, a, 0.486)],
        0.029,
        0.019,
      );
    }
    // The crown opens below the firing line. All barbs move in the
    // same frame as the inner sac, even for a steep overhead lock.
    const gun = group(cap, 'recoil', [0, 0.219, 0.029], [-0.946, 0, 0]);
    ball(gun, mucosa, [0, 0, 0.004], [0.234, 0.241, 0.295]);
    opening(gun, [0, 0, 0.317], 0.137);
    for (let j = 0; j < 8; j++) {
      const a = (j * PI) / 4;
      const part = group(gun, 'barb' + j, [0.11 * Math.sin(a), 0.11 * Math.cos(a), -0.081], [0, 0, -a]);
      tube(
        part,
        j % 3 === 0 ? paint : ash,
        [
          [0, 0, 0],
          [0, 0.163, 0.152],
          [0.018, 0.16, 0.283],
          [0.016, 0.086, 0.5],
        ],
        0.104,
        0.014,
        high ? 9 : 5,
        high ? 11 : 6,
      );
      tooth(part, [0.02, 0.126, 0.378], [0.031, 0.028, 0.671], 0.038, ivory);
      ball(part, j % 2 ? frost : light, [0.027, 0.211, 0.214], 0.018, null, 6);
    }
    group(gun, 'muzzle', [0, 0, 0.618]);
    cap.userData.lift = { slope: 0.042, stroke: 0.421 };
  } else if (mat) {
    const pad = group(g, 'tissue', [0, 0.124, 0]);
    for (let j = 0; j < 9; j++) {
      const a = (j * tau) / 9;
      const plate = (u, v) => {
        const t = a + (u - 0.5) * 0.736 + 0.293 * v;
        return point(
          0.113 + 0.539 * v + 0.056 * v * Math.sin(PI * u),
          t,
          0.047 + 0.189 * (1 - v * v) + 0.071 * Math.sin(PI * u) * Math.sin(PI * v),
        );
      };
      shell(pad, j % 3 === 0 ? paint : ash, plate, 4, 0.012);
      for (let i = 1; i <= 3; i++) {
        const p = plate(0.479, 0.277 + i * 0.165);
        ball(pad, i === 3 ? reed : lip, p, [0.041, 0.029, 0.069], [0, a + 0.384, 0], 8);
        ball(pad, voids, add(p, [0, 0.013, 0]), [0.021, 0.025, 0.035], [0, a + 0.384, 0], 7);
      }
    }
    for (let j = 0; j < 4; j++) {
      const r = 0.076 + 0.034 * j;
      ring(pad, j % 2 ? mucosa : ivory, [0, 0.348 - 0.024 * j, 0], r, 0.023);
    }
    ball(pad, vein, [0, 0.337, 0], 0.064);
  } else {
    // Pressure organs pack the smaller chambers around one tall vent.
    ball(g, lip, [0, 0.246, 0], [0.473, 0.177, 0.47]);
    const heart = group(g, 'reservoir', [0, 0.289, 0]);
    ball(heart, amber, [0, 0.302, 0], [0.352, 0.401, 0.337]);
    for (let j = 0; j < 6; j++) {
      const a = (PI * j) / 3;
      const tall = j === 3;
      const q = point(0.36, a, 0.188),
        h = tall ? 1.267 : 0.537 + 0.336 * (1 - Math.cos(a));
      const bend = point(0.124, a, 0);
      if (high || tall) chimney(g, q, tall ? 0.212 : 0.124, h, [bend[0], bend[2]], 1.124);
      else {
        const p = point(0.484, a, h + 0.189);
        tube(g, j % 3 ? ash : paint, [q, point(0.421, a, h * 0.628), p], 0.142, 0.091, 9, 10);
        ring(g, bone, p, 0.094, 0.018);
      }
      tube(
        g,
        j % 2 ? paint : scar,
        [point(0.268, a, 0.22), point(0.28, a, 0.453), point(0.157, a, 0.843)],
        0.079,
        0.026,
      );
      ball(g, light, point(0.365, a, 0.409), 0.026);
    }
  }
}
export function organPose(b, p, beat) {
  if (b.ossicle) {
    b.ossicle.rotation.z = 0.208 * Math.sin(beat * 2.47);
    b.drum.rotation.z = -0.046 + 0.033 * Math.sin(beat);
  }
  if (b.reservoir) b.reservoir.scale.y = 1 + 0.102 * Math.sin(beat * 0.817);
  if (b.tissue) b.tissue.scale.y = 1 + 0.105 * Math.sin(beat * 0.72);
  if (b.barb0)
    for (let j = 0; j < 8; j++) {
      const part = b['barb' + j];
      part.rotation.order = 'ZXY';
      part.rotation.x = -0.122 * p.charge + 0.109 * p.kick + 0.04 * Math.sin(beat + j * 0.6);
    }
}
