import { flak } from './flak.js';
// The listening vehicle carries a low, folded pair of acoustic horns.
// Its stationary counterpart can elevate a longer, vertical baseline.
import {
  craft,
  PI,
  tau,
  point,
  add,
  sides,
  iron,
  black,
  edge,
  voids,
  copper,
  gold,
  frost,
} from './craft.js';
const inset = [0x1d191d, 0.27, 0.77],
  hull = [0x494144, 0.55, 0.61],
  tile = [0x695e56, 0.61, 0.52],
  trim = [0xaf8761, 0.72, 0.43];

export function human(kind, team, high) {
  const c = craft(team, high);
  const { body, paint, light, group, box, ball, rod, beam, disc, ring, tube, sheet, keel } = c;
  function block(g, m, p, size, rot = null) {
    box(g, m, p, size, rot, 0.019);
  }
  function band(g, y, r) {
    for (const [h, m, d, w] of [
      [-0.154, black, 0.118, 1],
      [-0.066, tile, 0.063, 0.957],
      [-0.006, inset, 0.067, 0.926],
      [0.052, paint, 0.064, 0.957],
      [0.143, iron, 0.128, 0.927],
    ])
      disc(g, m, [0, y + h * r, 0], w * r, r * d, w * r, high ? 20 : 12);
    if (high)
      for (let j = 0; j < 14; j++) {
        const a = (tau * j) / 14;
        box(
          g,
          j % 4 === 1 ? copper : iron,
          point(0.897 * r, a, y + 0.184 * r),
          [0.114 * r, 0.115 * r, 0.085 * r],
          [0, a, 0],
        );
      }
  }
  function ribs(g, p, s, w, h, n) {
    box(g, voids, p, [w, 0.018, h]);
    for (let j = 0; j < n; j++)
      box(
        g,
        s,
        add(p, [0, 0.009, h * ((j + 0.5) / n - 0.5)]),
        [w * 0.89, 0.024, (h * 0.44) / n],
        [0.24, 0, 0],
      );
  }
  function horn(g, s, moving) {
    const r = moving ? 0.161 : 0.187,
      h = moving ? 0.254 : 0.392;
    const cup = group(
      g,
      'horn' + s,
      [s * (moving ? 0.209 : 0.227), moving ? 0.268 : 0.493, moving ? 0.023 : -0.064],
      [moving ? 0.012 : -0.289, 0.307 * s, -s * (moving ? 1.107 : 0.202), 'YXZ'],
    );
    // The inside and outside share the same throat and an oblique,
    // flared rim. A ceramic tongue sits deep behind the grille.
    function shape(u, v, b = 1) {
      const a = tau * u,
        k = (0.234 + 0.766 * v ** 1.58) * b;
      return [r * Math.cos(a) * k, h * Math.sin(a) * k, -0.191 + v * (0.364 + 0.108 * Math.sin(a))];
    }
    const n = high ? 24 : 16;
    sheet(cup, hull, n, 9, (u, v) => shape(u, v, 1.057), [0.66, 1.33]);
    sheet(cup, inset, n, 9, (u, v) => [...shape(u, v), 0.32 + 0.51 * v], [0.56, 1], true);
    for (const t of [1, 0.87, 0.48]) {
      const pts = Array.from({ length: n + 1 }, (_, i) => shape(i / n, t, t === 1 ? 1.017 : 1));
      tube(cup, t === 1 ? trim : iron, pts, t === 1 ? 0.014 : 0.008, t === 1 ? 0.012 : 0.008, 5, n);
    }
    for (const q of sides) {
      const p = shape(0.5 + 0.25 * q, 1);
      const mid = shape(0.5 + 0.25 * q, 0.51);
      keel(cup, q === 1 ? iron : paint, [
        [0, 0, -0.27, 0.11, 0.081],
        [...mid, 0.094, 0.057],
        [...p, 0.041, 0.024],
      ]);
      if (high)
        for (let i = -1; i <= 1; i++) {
          const a = 0.25 + 0.25 * q + 0.047 * i;
          tube(
            cup,
            i ? black : edge,
            [shape(a, 0), shape(a, 0.41), shape(a, 0.79), shape(a, 1)],
            0.009,
            0.005,
            4,
            8,
          );
        }
    }
    rod(cup, black, [0, 0, -0.233], [0, 0, -0.044], 0.076, 0.062, 8);
    box(cup, gold, [0, 0, -0.036], [0.017, h * 0.381, 0.019]);
    for (let i = -2; i <= 2; i++) {
      const y = i * h * 0.223;
      const v = 0.097 + i * 0.017;
      beam(cup, iron, [-r * 0.827, y, v], [r * 0.827, y, v], 0.012, 0.019);
    }
    beam(g, iron, [0, 0.073, 0], [s * 0.214, moving ? 0.297 : 0.48, -0.178], 0.154, 0.128, 0.013);
    tube(
      g,
      black,
      [
        [0, 0.127, -0.059],
        [s * 0.128, moving ? 0.179 : 0.319, -0.287],
        [s * 0.222, moving ? 0.208 : 0.434, -0.249],
        [s * 0.213, moving ? 0.253 : 0.496, -0.125],
      ],
      0.027,
      0.031,
    );
  }
  function chassis() {
    block(body, inset, [0, 0.186, 0], [0.773, 0.219, 1.034]);
    block(body, hull, [0, 0.309, -0.073], [0.718, 0.204, 0.93]);
    band(body, 0.42, 0.307);
    const nose = group(body, 'nose', [0, 0.293, 0.402], [0.346, 0, 0]);
    block(nose, hull, [0, 0, 0], [0.584, 0.243, 0.341]);
    block(nose, black, [0, 0.081, 0.122], [0.453, 0.089, 0.133]);
    for (let i = -2; i <= 2; i++)
      box(nose, i === 0 ? frost : copper, [0.077 * i, 0.097, 0.19], [0.048, 0.038, 0.009]);
    for (const s of sides) {
      const x = 0.396 * s;
      for (let j = 0; j < 2; j++) {
        const z = j ? 0.288 : -0.288;
        const tread = group(body, 'bogie' + s + j, [x, 0.157, z]);
        block(tread, black, [0, 0, 0], [0.218, 0.267, 0.534]);
        for (let k = -1; k <= 1; k++) {
          const a = 0.156 * k;
          for (const [m, spacing, r] of [
            [inset, 0.116, 0.113],
            [iron, 0.131, 0.081],
            [copper, 0.14, 0.032],
          ])
            rod(tread, m, [0, 0, a], [s * spacing, 0, a], r, r, high ? 12 : 8);
        }
        block(tread, iron, [0.108 * s, 0.054, 0], [0.094, 0.136, 0.48], [0, 0, 0.37 * s]);
        block(tread, paint, [0.138 * s, 0.095, -0.039], [0.067, 0.111, 0.189], [0, 0, 0.37 * s]);
        if (high)
          for (let i = -4; i <= 4; i++)
            for (const face of sides)
              box(tread, tile, [0, face * 0.127, 0.061 * i], [0.246, 0.038, 0.037]);
        for (const d of sides) {
          const a = [0, 0, 0.213 * d];
          rod(tread, edge, add(a, [-0.121, 0, 0]), add(a, [0.121, 0, 0]), 0.058, 0.058);
          if (high)
            for (let i = -2; i <= 2; i++) {
              const angle = i * 0.52;
              box(
                tread,
                iron,
                [0, 0.115 * Math.sin(angle), d * (0.177 + 0.107 * Math.cos(angle))],
                [0.247, 0.036, 0.032],
                [-angle * d, 0, 0],
              );
            }
        }
        block(tread, hull, [0, 0.153, 0], [0.278, 0.116, 0.483]);
        block(tread, j ? paint : iron, [0, 0.169, 0.186], [0.289, 0.106, 0.107], [-0.15, 0, 0]);
        box(tread, black, [s * 0.14, 0.161, -0.039], [0.008, 0.052, 0.305]);
        if (high)
          for (let i = 0; i < 8; i++)
            box(
              tread,
              i === 2 || i === 3 ? trim : iron,
              [s * 0.147, 0.166, -0.162 + 0.035 * i],
              [0.016, 0.081, 0.019],
              [0.38, 0, 0],
            );
        ribs(tread, [0, 0.217, -0.036], j ? iron : tile, 0.158, 0.25, 6);
        for (const side of sides) box(tread, trim, [0.117 * side, 0.212, 0], [0.014, 0.017, 0.408]);
      }
      box(nose, light, [s * 0.256, 0, 0.191], [0.063, 0.047, 0.019]);
      tube(
        body,
        inset,
        [
          [s * 0.287, 0.42, -0.391],
          [s * 0.307, 0.278, -0.612],
          [s * 0.228, 0.163, -0.577],
        ],
        0.022,
        0.024,
      );
      rod(body, black, [s * 0.226, 0.302, -0.457], [s * 0.257, 0.694, -0.561], 0.015, 0.006);
      ball(body, gold, [s * 0.257, 0.694, -0.561], 0.012);
    }
    ribs(body, [0, 0.416, -0.437], tile, 0.453, 0.165, 5);
  }

  function ears(moving) {
    if (moving) chassis();
    else foundation();
    const base = moving ? 0.423 : 0.396;
    const mount = group(body, 'turntable', [0, base, 0]);
    const H = moving ? 0.387 : 1.017;
    keel(mount, iron, [
      [0, 0, 0, 0.374, 0.358],
      [0, H * 0.474, -0.134, 0.282, 0.282],
      [0, H * 0.884, -0.158, 0.109, 0.197],
      [0, H, -0.069, 0.055, 0.074],
    ]);
    for (const s of sides) {
      horn(mount, s, moving);
      beam(mount, paint, [s * 0.11, 0.081, 0.071], [s * 0.021, H * 0.893, -0.056], 0.061, 0.052);
      if (!moving) {
        keel(mount, black, [
          [s * 0.146, 0.081, -0.019, 0.063, 0.125],
          [s * 0.116, 0.573, -0.229, 0.068, 0.145],
          [s * 0.034, 0.946, -0.171, 0.041, 0.059],
        ]);
        rod(mount, trim, [s * 0.11, 0.615, -0.218], [s * 0.036, 0.927, -0.182], 0.011);
      }
    }
    band(mount, 0.041, 0.241);
    box(mount, gold, [0, H * 0.694, -0.012], [0.024, 0.136, 0.037]);
  }
  function foundation() {
    const gun = kind === 'turret',
      tall = kind === 'jammer';
    // A ventilated centre carries the bearing. Raking supports take
    // lateral loads and brace the mast on the approach side.
    disc(body, black, [0, 0.119, 0], 0.383, 0.224, 0.275, 8);
    band(body, 0.255, 0.345);
    for (const s of sides)
      for (const d of sides) {
        const g = group(body, 'strut' + s + '_' + d);
        const foot = [s * (gun ? 0.412 : 0.327), 0.051, d * (gun ? 0.423 : 0.357)];
        const bend = [s * (gun ? 0.322 : 0.28), 0.187, d * (gun ? 0.329 : 0.288)];
        const top = [s * 0.154, gun ? 0.398 : tall ? 0.569 : 0.394, d * 0.145];
        const across = [d, 0, -s];
        keel(
          g,
          black,
          [
            [...foot, 0.251, 0.138],
            [...bend, 0.254, 0.259],
            [...top, 0.211, 0.171],
          ],
          across,
        );
        keel(
          g,
          iron,
          [
            [...foot, 0.233, 0.098],
            [s * (gun ? 0.391 : 0.32), 0.264, d * (gun ? 0.358 : 0.309), 0.201, 0.144],
            [s * 0.217, top[1], d * 0.187, 0.13, 0.087],
          ],
          across,
        );
        const e = add(foot, [s * 0.015, 0.137, d * 0.013]);
        beam(g, paint, e, add(top, [s * 0.034, 0.012, d * 0.059]), 0.091, 0.054, 0.008);
        box(g, hull, foot, [0.208, 0.102, 0.229], [0, -s * d * 0.197, 0], 0.014);
        if (high) {
          rod(
            g,
            copper,
            add(bend, [s * 0.084, 0, -d * 0.039]),
            add(top, [s * 0.112, 0, -d * 0.064]),
            0.019,
            0.011,
          );
          disc(g, trim, add(foot, [0.044 * s, 0.053, d * 0.073]), 0.02, 0.031);
          box(g, gold, e, [0.041, 0.024, 0.046]);
        }
      }
  }
  // A low split-arm accelerator, on a four-point recoil cradle. The ring
  // and elevation trunnions stay stationary when the rails travel back.
  function sentry() {
    foundation();
    const t = group(body, 'Turret', [0, 0.407, 0]);
    band(t, 0, 0.36);
    disc(t, iron, [0, 0.071, 0], 0.334, 0.114, 0.247, 10);
    for (const s of sides) {
      keel(t, iron, [
        [s * 0.201, 0.044, 0.226, 0.135, 0.087],
        [s * 0.282, 0.226, 0.121, 0.143, 0.176],
        [s * 0.268, 0.399, -0.128, 0.092, 0.13],
        [s * 0.186, 0.461, -0.26, 0.034, 0.059],
      ]);
      beam(t, edge, [s * 0.341, 0.261, 0.094], [s * 0.303, 0.447, -0.172], 0.026);
    }
    const g = group(t, 'recoil', [0, 0.273, 0.014]);
    block(g, black, [0, 0, -0.094], [0.381, 0.272, 0.528]);
    block(g, hull, [0, 0.129, -0.157], [0.347, 0.115, 0.428], [-0.168, 0, 0]);
    ribs(g, [0, 0.196, -0.128], edge, 0.245, 0.229, 9);
    rod(g, voids, [0, 0, 0.048], [0, 0, 0.234], 0.161, 0.12);
    ring(g, trim, [0, 0, 0.236], 0.112, 0.019, [0, 0, 0]);
    ball(g, frost, [0, 0, 0.235], [0.057, 0.057, 0.018]);
    for (const s of sides) {
      const trunnion = [s * 0.297, 0.267, -0.061];
      beam(t, iron, [s * 0.217, 0.062, 0.083], trunnion, 0.124, 0.222, 0.014);
      rod(t, black, [0, 0.267, -0.061], trunnion, 0.128, 0.134, 12);
      rod(t, paint, trunnion, add(trunnion, [s * 0.052, 0, 0]), 0.164, 0.138, 8);
      rod(t, copper, trunnion, add(trunnion, [s * 0.064, 0, 0]), 0.093, 0.092, 8);
      rod(t, inset, trunnion, add(trunnion, [s * 0.068, 0, 0]), 0.076, 0.075, 8);
      box(t, light, add(trunnion, [s * 0.07, 0, 0]), [0.013, 0.029, 0.096]);
      tube(
        t,
        black,
        [trunnion, [s * 0.34, 0.25, -0.292], [s * 0.163, 0.112, -0.35], [s * 0.148, 0.106, -0.165]],
        0.025,
        0.027,
      );
      const rail = group(g, 'rail' + s, [s * 0.195, 0, 0.107], [0, -s * 0.153, 0]);
      block(rail, iron, [0, 0, 0.263], [0.129, 0.164, 0.563]);
      block(rail, paint, [0, 0.079, 0.134], [0.139, 0.104, 0.265]);
      beam(rail, tile, [0, 0.072, 0.205], [0, 0.038, 0.617], 0.12, 0.095, 0.009);
      beam(rail, trim, [0, -0.039, 0.295], [0, -0.039, 0.602], 0.118, 0.049);
      block(rail, black, [0, 0.005, 0.552], [0.144, 0.171, 0.096]);
      box(rail, light, [-s * 0.056, 0.005, 0.342], [0.02, 0.032, 0.512]);
      if (high)
        for (let i = 0; i < 7; i++)
          box(
            rail,
            i % 3 === 2 ? trim : edge,
            [s * 0.071, 0, 0.032 + i * 0.061],
            [0.033, 0.162, 0.024],
            [0.244, 0, 0],
          );
    }
    group(g, 'muzzle', [0, 0, 0.718]);
    const head = group(t, 'turntable', [0, 0.49, -0.179]);
    disc(head, iron, [0, 0, 0], 0.128, 0.115, 0.103, 10);
    block(head, black, [0, 0.089, 0], [0.231, 0.124, 0.168]);
    box(head, gold, [0, 0.086, 0.087], [0.127, 0.028, 0.009]);
    block(head, paint, [0, 0.158, -0.026], [0.246, 0.045, 0.219]);
    if (high) {
      ribs(head, [0, 0.182, -0.03], iron, 0.152, 0.113, 4);
      for (const s of sides) {
        box(head, edge, [s * 0.096, 0.085, 0.087], [0.009, 0.065, 0.018]);
        rod(head, iron, [s * 0.084, 0.12, -0.101], [s * 0.098, 0.293, -0.129], 0.012, 0.005, 6);
      }
      for (let n = 0; n < 5; n++)
        box(head, voids, [-0.052 + n * 0.026, 0.086, 0.093], [0.006, 0.031, 0.008]);
    }
  }
  function jammer() {
    foundation();
    const tower = group(body, 'crest', [0, 0.295, 0]);
    disc(tower, black, [0, 0.411, 0], 0.153, 0.783, 0.062, 8);
    for (let j = 0; j < 4; j++) {
      const a = (tau * j) / 4;
      const g = group(tower, 'vane' + j, point(0.2, a, 0.062), [0, a, 0]);
      keel(g, iron, [
        [0, 0, 0.032, 0.241, 0.167],
        [0, 0.48, 0, 0.29, 0.157],
        [0, 0.767, -0.078, 0.222, 0.138],
        [0, 1.196, -0.021, 0.028, 0.057],
      ]);
      for (const s of sides) {
        keel(g, black, [
          [s * 0.112, 0.067, 0.161, 0.065, 0.058],
          [s * 0.141, 0.522, 0.12, 0.038, 0.043],
          [s * 0.095, 0.772, 0.008, 0.049, 0.04],
          [s * 0.014, 1.179, -0.008, 0.024, 0.023],
        ]);
        beam(g, paint, [s * 0.094, 0.778, 0.033], [s * 0.011, 1.179, 0.029], 0.034, 0.02);
      }
      for (let i = 0; i < 10; i++)
        box(
          g,
          i === 2 ? paint : tile,
          [0, 0.101 + 0.056 * i, 0.163 - i * 0.008],
          [0.239, 0.037, 0.122],
          [-0.362, 0, 0],
        );
      for (const s of sides) {
        tube(
          g,
          black,
          [
            [s * 0.111, 0, 0.186],
            [s * 0.153, 0.311, 0.138],
            [s * 0.143, 0.621, 0.017],
            [s * 0.105, 0.736, -0.079],
          ],
          0.024,
          0.016,
        );
      }
      box(g, light, [0, 0.627, 0.084], [0.17, 0.032, 0.022]);
    }
    for (let i = 0; i < 4; i++)
      disc(tower, i === 2 ? copper : iron, [0, 0.803 + 0.067 * i, 0], 0.221 - i * 0.032, 0.042);
    rod(tower, edge, [0, 0.72, 0], [0, 1.35, 0], 0.029, 0.011);
    ball(tower, light, [0, 1.35, 0], 0.026);
  }
  if (kind === 'listener') ears(true);
  else if (kind === 'microphone') ears(false);
  else if (kind === 'jammer') jammer();
  else if (kind === 'turret') sentry();
  else flak(c, high);
  return c.finish();
}

// The lander has its own rotating, roof-mounted defence gun. A hull
// centre fallback would send its tracers straight through the shutters.
export function defenceCupola(team, high) {
  const { body, group, disc, box, rod, light, paint, finish } = craft(team, high);
  // A raised trunnion clears the octagonal roof and its antennas even
  // when the short-range gun is depressed against a melee target.
  disc(body, iron, [0, -0.245, 0], 0.435, high ? 0.452 : 0.748, 0.328, 12);
  disc(body, black, [0, -0.089, 0], 0.377, 0.129, 0.354, 12);
  const az = group(body, 'Azimuth');
  az.userData.lift = { slope: 0.525, stroke: 0.485 };
  disc(az, iron, [0, -0.297, 0], 0.258, 0.574, 0.261, 12);
  disc(az, black, [0, 0, 0], 0.39, 0.14, 0.312, 16);
  disc(az, paint, [0, 0.063, 0], 0.304, 0.053, 0.301, 16);
  const gun = group(az, 'Breech', [0, 0.189, 0]);
  box(gun, hull, [0, 0, 0], [0.414, 0.23, 0.536], null, 0.04);
  for (const s of [-1, 1]) box(gun, paint, [0.218 * s, 0.029, -0.01], [0.078, 0.15, 0.35], null, 0.019);
  rod(gun, iron, [0, 0, 0.19], [0, 0, 0.664], 0.105, 0.076);
  rod(gun, trim, [0, 0, 0.508], [0, 0, 0.621], 0.117);
  rod(gun, black, [0, 0, 0.65], [0, 0, 0.74], 0.074);
  box(gun, light, [0, 0.121, 0.052], [0.081, 0.027, 0.12]);
  group(gun, 'Port', [0, 0, 0.741]);
  finish();
  body.position.y = high ? 3.61 : 3.475;
  return body;
}
