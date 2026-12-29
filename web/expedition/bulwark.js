import { add, ash, bone, copper, ivory, lip, muscle, path, PI, sides, tau } from './craft.js';

// Two arched valves and a stack of nacre diaphragms. The fluted lips
// meet over a recessed throat. Nothing is extruded towards the victim.
export function shieldShell(c, t) {
  const { group, high, paint, light, ball, sheet, ring, tube } = c;
  const dark = [0x18212b, 0.42, 0.35],
    pearl = [0xe9d8bc, 0.24, 0.36, 0, 0.45],
    lining = [0x5a362e, 0.31, 0.39],
    opal = [0xf3b575, 0.26, 0.28, 0.66],
    seam = [0xb17a4c, 0.44, 0.48, 0.06];
  ball(t, muscle, [0, -0.023, -0.078], [0.501, 0.243, 0.517]);
  ball(t, dark, [0, 0.109, 0.057], [0.416, 0.249, 0.512]);
  // A tapered calcite hinge joins the heavy shields to the soft foot.
  // Curved bands overlap from back to front like a chiton girdle.
  const girdle = (u, v, lift = 0) => {
    const angle = (u - 0.5) * 4.04;
    const keel = 0.077 * Math.exp(-angle * angle * 7);
    const width = (0.444 + 0.046 * Math.cos(v * 6)) * (1 - v ** 2.86) ** 0.68;
    const r = width * (1 + 0.053 * Math.cos(9 * angle + v * 2)) + lift;
    return [
      r * Math.sin(angle),
      0.05 + 0.046 * v + (r * 0.95 + keel * (1 - v)) * Math.cos(angle),
      -0.084 - 0.787 * v + 0.061 * (1 - Math.cos(2 * angle)) * (1 - v),
      0.76 + 0.192 * Math.cos(9 * angle),
    ];
  };
  sheet(t, dark, high ? 40 : 20, 18, girdle, [1.7, 1.3], true);
  for (let i = 0; i < 5; i++) {
    const f = (u, v) => {
      const edge = 0.064 * Math.cos((u - 0.5) * 5.3);
      return girdle(u, 0.067 + 0.154 * i + edge + 0.186 * v, 0.017 + 0.037 * Math.sin(PI * v * 0.71));
    };
    sheet(t, i % 2 ? lining : lip, high ? 36 : 18, 6, f, [1.8, 0.39], true);
    tube(
      t,
      i === 3 ? paint : copper,
      path(24, (u) => f(u, 0.965)),
      0.026,
      0.026,
      5,
      high ? 32 : 19,
    );
    tube(
      t,
      i === 3 ? light : ivory,
      path(24, (u) => f(u, 0.88)),
      0.011,
      0.011,
      4,
      high ? 32 : 19,
    );
    const x = 0.065 - 0.006 * i;
    const p = f(0.5, 0.36);
    ball(t, pearl, add(p, [0, 0.013, -0.018]), [x, 0.039, 0.068], [-0.11 * i, 0, 0]);
  }
  for (const side of sides) {
    // The mantle folds back into a pair of nacre-lined runners.
    const rail = [
      [side * 0.074, 0.147, -0.834],
      [side * 0.254, 0.302, -0.636],
      [side * 0.381, 0.32, -0.409],
      [side * 0.45, 0.15, -0.122],
      [side * 0.462, 0.012, 0.081],
      [side * 0.258, -0.002, 0.493],
      [side * 0.035, 0.026, 0.655],
    ];
    tube(t, ash, rail, 0.054, 0.044, high ? 8 : 5, high ? 31 : 13);
    tube(
      t,
      seam,
      rail.map((p) => add(p, [side * 0.046, 0.02, 0])),
      0.013,
      0.016,
      5,
      high ? 31 : 13,
    );
  }

  for (const side of sides) {
    const wing = group(t, 'valve' + side, [side * 0.032, 0.018, -0.517]);
    // Each flute sweeps back to a copper hinge. The two central keels
    // form the edge of the shield when the valves close.
    const shape = (u, v, layer = 0) => {
      const a = u * 1.79;
      const scallop = Math.cos(u * 12 * PI);
      const len = 1.351 - 0.402 * u ** 1.33 + 0.058 * scallop;
      const rib = (0.5 + 0.5 * Math.cos(u * 12 * PI + 0.27 * Math.sin(v * 6))) ** 2;
      const width = 0.674 * (0.16 + 0.84 * Math.sin(PI * (0.058 + 0.84 * v)));
      const swell = width * (1 + 0.123 * rib) + layer;
      const flute = (0.5 + 0.5 * Math.cos((v * 18 - 0.17 * scallop) * PI)) ** 6;
      return [
        side * (Math.sin(a) * swell + 0.013),
        Math.cos(a) * swell * 0.98 + 0.119 * v + 0.074,
        v * len - 0.084 * u,
        (0.48 + 0.37 * rib + 0.083 * flute + 0.1 * Math.sin(v * PI)) * (0.68 + 0.32 * v),
      ];
    };
    const line = (m, u, start, end, offset, r, r2) =>
      tube(
        wing,
        m,
        path(14, (v) => shape(u, start + v * (end - start), offset)),
        r,
        r2,
        high ? 6 : 4,
        high ? 18 : 9,
      );
    const arc = (m, v, lift, r) =>
      tube(
        wing,
        m,
        path(38, (u) => shape(u, v, lift)),
        r,
        0.69 * r,
        high ? 6 : 4,
        high ? 60 : 28,
      );
    sheet(wing, bone, high ? 60 : 30, high ? 30 : 13, shape, [2, 2], side > 0);
    sheet(wing, lining, high ? 36 : 18, 12, (u, v) => shape(u, v, -0.061), [2, 2], side < 0);
    sheet(wing, dark, high ? 60 : 24, 3, (u, v) => shape(u, 1, -0.065 * v), [1, 1], side > 0);
    // The narrow inlaid edge repeats round the mouth and the pressure
    // wave. The blue/orange broad stripe still identifies the team.
    sheet(
      wing,
      paint,
      high ? 60 : 30,
      4,
      (u, v) => shape(u, 0.79 + 0.088 * v, 0.009),
      [2, 0.25],
      side > 0,
    );
    arc(pearl, 1, -0.012, 0.038);
    arc(seam, 0.948, 0.009, 0.011);
    arc(dark, 0.88, 0.006, 0.019);
    arc(light, 0.865, 0.014, 0.013);
    arc(copper, 0.78, 0.013, 0.015);
    arc(ash, 0.17, 0, 0.029);
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      line(i ? ivory : copper, u, 0.017, 0.78, 0.002, i ? 0.036 : 0.041, 0.014);
      line(pearl, u, 0.883, 1, 0.009, 0.019, 0.011);
      if (high && i) {
        line(lip, u - 0.029, 0.17, 0.76, 0.006, 0.008, 0.004);
        line(pearl, u - 0.05, 0.275, 0.74, 0.004, 0.007, 0.003);
      }
      if (high) {
        ball(wing, seam, shape(u, 0.814, 0.011), [0.018, 0.016, 0.032]);
        line(opal, u, 0.53, 0.97, -0.076, 0.013, 0.008);
      }
    }
    // A folded pearlescent lip protects the exposed spine. Its inner
    // facets become visible for a fraction of a second during compression.
    for (const [w, m] of [
      [0.091, dark],
      [0.076, lining],
      [0.046, pearl],
    ]) {
      sheet(
        wing,
        m,
        4,
        high ? 22 : 12,
        (u, v) => {
          const [x, y, z] = shape(0, v * 0.87 + 0.065);
          const taper = Math.sin(PI * (0.02 + v * 0.95)) ** 0.66;
          return [
            x + side * (w * u * taper - 0.019),
            y + taper * (0.108 - w + Math.sin(PI * u) * 0.04) - u * 0.036,
            z - (1 - u) * 0.051 * taper,
            0.63 + 0.31 * u,
          ];
        },
        [0.14, 1],
        side > 0,
      );
    }
    line(opal, 0, 0.39, 0.94, -0.046, 0.02, 0.013);
    // Folded secondary leaves travel half as far as the outer doors.
    const gill = group(t, 'lamella' + side, [side * 0.029, 0.052, -0.446]);
    for (let i = 0; i < 3; i++) {
      const blade = (u, v) => {
        const arc = Math.sin(PI * v);
        return [
          side * (0.082 + 0.074 * i + arc * (0.082 * u + 0.086) + 0.027 * v),
          0.047 + arc * (0.514 - i * 0.074 + 0.066 * u) + 0.173 * v,
          v * (1.192 - i * 0.066) - (1 - u) * 0.114 * arc,
          0.4 + 0.59 * u,
        ];
      };
      sheet(gill, i === 0 ? lining : dark, 3, high ? 19 : 9, blade, [0.25, 1], side > 0);
      tube(
        gill,
        i === 0 ? opal : seam,
        path(12, (v) => blade(1, v)),
        0.013,
        0.007,
        4,
        high ? 18 : 9,
      );
    }
  }
  // An oblique vent, like the cut end of a pearl. It rocks back
  // between the valves and drives forward as they clamp shut.
  const throat = group(t, 'throat', [0, 0.111, 0.274]);
  // Interlocking canopies around the pearl catch alternating highlights.
  // Their trailing points curl in one direction, like the lip of a conch.
  const iris = group(throat, 'iris', [0, 0.234, 0.127], [-0.69, 0, 0]);
  ball(iris, lining, [0, 0, -0.114], [0.325, 0.357, 0.168]);
  for (let i = 0; i < 9; i++) {
    const lobe = (u, v) => {
      const a = tau * ((i + u * (0.2 + 0.8 * Math.sin(PI * v * 0.69)) - 0.49 * v) / 9);
      const r = 0.109 + 0.246 * (1 - v ** 1.55) + 0.029 * Math.sin(PI * u);
      const z = -0.108 + v * 0.276 + Math.sin(PI * u) * 0.04 - 0.027 * u;
      return [r * Math.cos(a), r * Math.sin(a) * 1.062, z, 0.41 + 0.59 * (1 - u) ** 0.41];
    };
    sheet(iris, i % 3 === 2 ? copper : lining, high ? 7 : 3, high ? 10 : 6, lobe);
    tube(
      iris,
      pearl,
      path(9, (v) => lobe(0.21, v)),
      0.018,
      0.006,
      4,
      high ? 14 : 6,
    );
    if (high)
      tube(
        iris,
        opal,
        path(7, (v) => lobe(0.85, 0.21 + 0.73 * v)),
        0.006,
        0.003,
        4,
        9,
      );
  }
  ring(iris, seam, [0, 0, 0.124], 0.138, 0.021, [0, 0, 0]);
  const core = group(iris, 'pearl', [0, 0, 0.127]);
  ball(core, opal, [0, 0, 0], [0.134, 0.134, 0.112]);
  ball(core, [0xd6fff1, 0.24, 0.27, 2.65], [0, 0, 0.059], [0.088, 0.088, 0.079]);
  // The seam has a single physical outlet for the compression front.
  group(t, 'muzzle', [0, 0.269, 0.922]);
}
