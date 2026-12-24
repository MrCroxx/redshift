// Field equipment built around a short four-bogie chassis. The acoustic
// pods use open, shallow cups so their purpose reads from the camera above.
import { craft, PI, tau, point, add, sides, iron, black, edge, voids, copper, gold, frost } from './craft.js';
const inset = [0x1d191d, 0.27, 0.77],
  hull = [0x494144, 0.55, 0.61],
  tile = [0x695e56, 0.61, 0.52],
  trim = [0xaf8761, 0.72, 0.43];

export function human(kind, team, high) {
  const c = craft(team, high);
  const { body, paint, light, group, box, ball, rod, beam, disc, ring, tube, sheet } = c;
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
  function pod(g, p, r, a, incline) {
    const mount = group(g, 'cup' + g.children.length, p, [incline, a, 0, 'YXZ']);
    const form = (u, v) => point(r * v, tau * u, r * (0.486 * v * v));
    sheet(mount, tile, high ? 26 : 12, 8, (u, v) => [...form(u, v), 0.51 + 0.47 * v], [1.2, 0.677]);
    sheet(mount, black, high ? 26 : 12, 8, (u, v) => add(form(u, v), [0, -r * 0.1, 0]), [1.3, 1], true);
    for (const [m, d, w] of [
      [iron, 0.95, 0.092],
      [trim, 1, 0.039],
      [inset, 0.622, 0.032],
    ])
      ring(mount, m, [0, 0.478 * r * d * d, 0], r * d, w * r);
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6;
      rod(mount, black, point(0.83 * r, a, r * 0.29), [0, 0.241 * r, 0], r * 0.034, r * 0.014);
      if (high) rod(mount, edge, point(0.995 * r, a, r * 0.36), point(0.47 * r, a, 0.04 * r), 0.005, 0.005);
    }
    disc(mount, inset, [0, r * 0.166, 0], r * 0.27, r * 0.244, r * 0.151);
    ball(mount, gold, [0, 0.301 * r, 0], r * 0.111);
  }
  function chassis(flak) {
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
            for (const face of sides) box(tread, tile, [0, face * 0.127, 0.061 * i], [0.246, 0.038, 0.037]);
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
      rod(body, black, [s * 0.226, 0.302, -0.457], [s * 0.257, flak ? 0.746 : 0.694, -0.561], 0.015, 0.006);
      ball(body, gold, [s * 0.257, flak ? 0.746 : 0.694, -0.561], 0.012);
    }
    ribs(body, [0, 0.416, -0.437], tile, 0.453, 0.165, 5);
  }

  function defence() {
    chassis(true);
    const turret = group(body, 'Turret', [0, 0.497, -0.057]);
    band(turret, 0.006, 0.278);
    block(turret, hull, [0, 0.12, 0], [0.384, 0.216, 0.561]);
    const mount = group(turret, 'recoil', [0, 0.149, 0.068], [-0.163, 0, 0]);
    for (const s of sides) {
      const arm = group(mount, 'cassette' + s, [s * 0.309, 0.047, 0], [0, s * 0.052, s * 0.179, 'YXZ']);
      block(arm, black, [0, 0.032, 0], [0.242, 0.312, 0.659]);
      block(arm, hull, [s * 0.006, 0.086, -0.081], [0.283, 0.284, 0.424]);
      block(arm, iron, [0, 0.054, 0.175], [0.281, 0.316, 0.229]);
      // Splayed feed covers, index lamps and a deep split in the cassette.
      beam(arm, paint, [s * 0.128, 0.169, -0.322], [s * 0.128, 0.169, 0.192], 0.079, 0.138, 0.012);
      beam(arm, iron, [s * 0.164, 0.019, -0.263], [s * 0.164, 0.04, 0.187], 0.053, 0.127, 0.009);
      block(arm, black, [s * 0.163, 0.083, -0.045], [0.023, 0.081, 0.342]);
      box(arm, copper, [s * 0.177, 0.071, -0.062], [0.008, 0.007, 0.252]);
      block(arm, black, [0, 0.038, 0.304], [0.294, 0.303, 0.081]);
      block(arm, paint, [0, 0.191, 0.287], [0.308, 0.068, 0.13], [0.294, 0, 0]);
      box(arm, black, [0, 0.213, 0.131], [0.104, 0.02, 0.146]);
      if (high) {
        for (let n = 0; n < 6; n++) {
          box(arm, n < 2 ? light : tile, [s * 0.179, 0.092, -0.15 + 0.037 * n], [0.011, 0.018, 0.021]);
          box(arm, iron, [0, 0.226, 0.073 + n * 0.022], [0.086, 0.016, 0.011], [0.33, 0, 0]);
        }
        for (const z of [-0.269, -0.167, 0.087, 0.152]) {
          rod(arm, inset, [s * 0.167, 0.18, z], [s * 0.175, 0.18, z], 0.017, 0.017, 8);
          rod(arm, edge, [s * 0.168, 0.18, z], [s * 0.178, 0.18, z], 0.011, 0.01, 6);
        }
      }
      ribs(arm, [0, 0.231, -0.127], iron, 0.17, 0.272, 7);
      for (const side of sides) {
        box(arm, edge, [side * 0.111, 0.207, 0.189], [0.021, 0.021, 0.198]);
        box(arm, trim, [s * 0.151, 0.101, side * 0.129], [0.019, 0.286, 0.023]);
        for (const j of sides) {
          const p = [side * 0.056, 0.042 + 0.069 * j, 0.324];
          rod(arm, tile, p, add(p, [0, 0, 0.132]), 0.062, 0.052, 8);
          if (high) {
            for (const z of [0.061, 0.082, 0.112])
              ring(arm, z > 0.1 ? trim : black, add(p, [0, 0, z]), 0.054, 0.007, [0, 0, 0], tau, 8);
          }
          rod(arm, voids, p, add(p, [0, 0, 0.14]), 0.033, 0.037, 8);
          box(arm, j === side ? light : copper, add(p, [0, 0, 0.143]), [0.043, 0.014, 0.01]);
        }
      }
      tube(
        turret,
        black,
        [
          [0.083 * s, 0.16, -0.226],
          [0.241 * s, 0.119, -0.362],
          [0.371 * s, 0.187, -0.32],
          [0.312 * s, 0.192, -0.145],
        ],
        0.026,
        0.02,
      );
      ball(turret, gold, [s * 0.117, 0.153, 0.29], 0.026);
    }
    const tracking = group(turret, 'turntable', [0, 0.283, -0.118]);
    disc(tracking, black, [0, 0, 0], 0.118, 0.117);
    block(tracking, tile, [0, 0.088, 0], [0.282, 0.107, 0.109]);
    box(tracking, black, [0, 0.083, 0.062], [0.241, 0.058, 0.036]);
    box(tracking, light, [0, 0.082, 0.082], [0.153, 0.014, 0.009]);
    group(mount, 'muzzle', [0, 0.071, 0.511]);
  }
  function ears(moving) {
    if (moving) chassis(false);
    else foundation();
    const base = moving ? 0.423 : 0.396;
    const mount = group(body, 'turntable', [0, base, 0]);
    const height = moving ? 0.324 : 0.546,
      n = moving ? 3 : 5;
    band(mount, 0.037, 0.224);
    disc(mount, hull, [0, height / 2, 0], 0.133, height, 0.097, 8);
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        p = point(0.316, a, height);
      beam(mount, iron, [0, 0.147, 0], p, 0.054, 0.08);
      pod(mount, p, moving ? 0.219 : 0.21, a, 1.041);
      tube(
        mount,
        black,
        [[0, 0.059, 0], point(0.183, a + 0.22, height * 0.31), point(0.263, a, height * 0.784), p],
        0.018,
        0.013,
      );
    }
    pod(mount, [0, height + 0.071, 0], moving ? 0.21 : 0.307, -0.21, 0.311);
    for (let i = 0; i < 4; i++)
      disc(mount, i === 2 ? light : copper, [0, height * (0.2 + i * 0.185), 0], 0.124, 0.027, 0.124, 8);
  }
  function foundation() {
    disc(body, black, [0, 0.116, 0], 0.571, 0.212, 0.494, 8);
    band(body, 0.258, 0.425);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2 + PI / 4,
        g = group(body, 'strut' + i, point(0.359, a, 0), [0, a, 0]);
      block(g, iron, [0, 0.174, 0], [0.252, 0.374, 0.278], [0.208, 0, 0]);
      block(g, hull, [0, 0.065, 0.171], [0.236, 0.127, 0.233]);
      beam(g, paint, [0, 0.053, 0.231], [0, 0.357, 0.099], 0.142, 0.074, 0.01);
      box(g, gold, [0, 0.277, 0.192], [0.081, 0.027, 0.029]);
      for (const s of sides) beam(g, edge, [0.09 * s, 0.048, 0.22], [0.09 * s, 0.38, 0.084], 0.018, 0.026);
    }
  }
  // A low split-arm accelerator, on a four-point recoil cradle. The ring
  // and elevation trunnions stay stationary when the rails travel back.
  function sentry() {
    foundation();
    const t = group(body, 'Turret', [0, 0.407, 0]);
    band(t, 0, 0.36);
    disc(t, iron, [0, 0.071, 0], 0.334, 0.114, 0.247, 10);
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
      for (let n = 0; n < 5; n++) box(head, voids, [-0.052 + n * 0.026, 0.086, 0.093], [0.006, 0.031, 0.008]);
    }
  }
  function jammer() {
    foundation();
    const tower = group(body, 'crest', [0, 0.295, 0]);
    disc(tower, black, [0, 0.411, 0], 0.153, 0.783, 0.062, 8);
    for (let j = 0; j < 4; j++) {
      const a = (tau * j) / 4;
      const g = group(tower, 'vane' + j, point(0.2, a, 0.062), [0, a, 0]);
      block(g, iron, [0, 0.325, 0], [0.266, 0.685, 0.152], [-0.176, 0, 0]);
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
  else defence();
  return c.finish();
}
