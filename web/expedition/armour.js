import {
  craft,
  PI,
  tau,
  point,
  lerp,
  add,
  sides,
  black,
  iron,
  edge,
  voids,
  copper,
  gold,
} from './craft.js';

const ceramic = [0x6d625b, 0.44, 0.62],
  coat = [0x473f3e, 0.57, 0.55],
  tread = [0x231e1d, 0.12, 0.86],
  brass = [0xad865c, 0.68, 0.52],
  glass = [0x19232a, 0.56, 0.21];

// A chamfered cross-section swept from the blunt rear to a narrower nose.
// The broad roof and bevels read separately even at the director's distance.
export function armour(kind, team, high) {
  const c = craft(team, high);
  const { body, paint, light, box, beam, group, sheet, disc, ring, rod, ball, tube } = c;
  const plate = (g, m, p, sz, rot = null) => box(g, m, p, sz, rot, 0.013);
  function casing(g, m, base, rear, front) {
    const end = ([z, y, r, h]) =>
      [
        [-0.68, 1],
        [0.68, 1],
        [1, 0.44],
        [1, -0.46],
        [0.76, -1],
        [-0.76, -1],
        [-1, -0.46],
        [-1, 0.44],
      ].map(([a, b]) => add(base, [a * r, y + b * h, z]));
    const a = end(rear),
      b = end(front);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      sheet(
        g,
        i === 4 ? black : m,
        1,
        1,
        (u, v) => lerp(lerp(a[i], a[j], u), lerp(b[i], b[j], u), v),
        [1, 0.5],
        true,
      );
      for (const [q, rev] of [
        [a, false],
        [b, true],
      ])
        sheet(g, m, 1, 1, (u, v) => lerp(lerp(q[i], q[j], u), lerp(q[1], q[5], 0.5), v), [0.4, 0.4], rev);
    }
  }
  function vent(g, x, y, z, width, n = 5) {
    box(g, voids, [x, y, z], [width, 0.036, 0.042 * n]);
    for (let i = 0; i < n; i++)
      box(
        g,
        i ? iron : brass,
        [x, y + 0.021, z + 0.042 * (i - (n - 1) / 2)],
        [width * 0.94, 0.022, 0.022],
        [0.39, 0, 0],
      );
  }
  function hub(g, y, r) {
    disc(g, black, [0, y - 0.02, 0], r, 0.12, r * 0.91);
    ring(g, copper, [0, y + 0.024, 0], r * 0.89, 0.016);
    disc(g, iron, [0, y + 0.05, 0], r * 0.86, 0.052, r * 0.85);
    if (high)
      for (let i = 0; i < 20; i++) {
        const a = (i * tau) / 20;
        box(
          g,
          i % 5 === 1 ? paint : coat,
          point(r * 0.926, a, y - 0.026),
          [0.056, 0.079, 0.038],
          [0, a, 0],
        );
      }
  }
  function optic(g, p, r) {
    const a = add(p, [0, 0, r * 0.36]);
    rod(g, black, add(p, [0, 0, -r * 0.61]), a, r, r * 0.87);
    ring(g, edge, a, r * 0.79, 0.098 * r, [0, 0, 0]);
    ball(g, glass, add(p, [0, 0, r * 0.37]), [r * 0.7, r * 0.7, r * 0.27]);
    ball(g, gold, add(p, [0, 0, r * 0.58]), [r * 0.43, r * 0.43, r * 0.125]);
  }
  function wheel(g, x, y, z, r, w, s) {
    const centre = [x, y, z];
    const axle = (m, offset, width, radius, n = high ? 21 : 10) => {
      const side = (d) => add(centre, [s * d, 0, 0]);
      rod(g, m, side(offset - width * 0.5), side(offset + width * 0.5), radius, radius, n);
    };
    axle(tread, 0, w, r);
    axle(iron, w * 0.48, 0.036, r * 0.83);
    axle(black, w * 0.61, 0.026, r * 0.62);
    axle(paint, w * 0.665, 0.014, r * 0.44, 8);
    axle(brass, w * 0.75, 0.025, r * 0.206, 6);
    if (!high) return;
    for (let i = 0; i < 18; i++) {
      const a = (tau * i) / 18;
      box(
        g,
        i % 3 ? black : coat,
        add(centre, [0, r * Math.cos(a), r * Math.sin(a)]),
        [w + 0.007, 0.024, 0.03],
        [a, 0, 0.03 * s],
      );
      if (i % 3 === 1)
        rod(
          g,
          edge,
          add(centre, [s * w * 0.6, r * 0.719 * Math.cos(a), r * 0.719 * Math.sin(a)]),
          add(centre, [s * w * 0.65, r * 0.719 * Math.cos(a), r * 0.719 * Math.sin(a)]),
          0.01,
          0.01,
          5,
        );
    }
  }
  function scout() {
    casing(body, black, [0, 0.21, 0], [-0.46, 0, 0.228, 0.133], [0.58, -0.02, 0.147, 0.083]);
    casing(body, coat, [0, 0.293, 0], [-0.48, 0, 0.256, 0.105], [0.557, -0.049, 0.19, 0.066]);
    plate(body, paint, [0, 0.316, 0.442], [0.146, 0.026, 0.237], [0.12, 0, 0]);
    for (const s of sides) {
      for (const [j, z] of [-0.35, 0.005, 0.372].entries()) {
        const bogie = group(body, 'axle' + s + '_' + j, [0.343 * s, 0.157, z]);
        wheel(bogie, 0, 0, 0, 0.15, 0.145, s);
        beam(body, black, [0.136 * s, 0.19, z - 0.068], [0.348 * s, 0.173, z], 0.079, 0.08);
        rod(body, brass, [0.21 * s, 0.343, z - 0.033], [0.308 * s, 0.167, z + 0.034], 0.024, 0.018);
      }
      casing(
        body,
        ceramic,
        [s * 0.316, 0.336, 0],
        [-0.519, 0.04, 0.118, 0.04],
        [0.5, -0.009, 0.099, 0.024],
      );
      if (high) {
        tube(
          body,
          black,
          [
            [s * 0.251, 0.376, -0.312],
            [s * 0.223, 0.462, -0.219],
            [s * 0.26, 0.458, 0.147],
            [s * 0.26, 0.347, 0.265],
          ],
          0.018,
        );
        for (let i = 0; i < 8; i++)
          box(
            body,
            i === 2 ? brass : coat,
            [s * 0.435, 0.36, 0.111 * i - 0.411],
            [0.032, 0.043, 0.063],
            [0, 0, -s * 0.46],
          );
        rod(body, iron, [s * 0.222, 0.146, 0.408], [0.079 * s, 0.352, 0.468], 0.019, 0.015);
      }
      beam(body, paint, [s * 0.382, 0.414, -0.43], [s * 0.38, 0.367, 0.35], 0.04, 0.022, 0.007);
      vent(body, s * 0.275, 0.399, -0.285, 0.121, 4);
      // The paired trailing vanes leave a V between the sensor and engine.
      beam(body, coat, [0.234 * s, 0.39, -0.33], [0.359 * s, 0.475, -0.547], 0.071, 0.139, 0.014);
      rod(body, edge, [0.262 * s, 0.438, -0.34], [0.368 * s, 0.514, -0.539], 0.014);
      box(body, light, [s * 0.324, 0.336, 0.508], [0.087, 0.025, 0.03]);
      rod(body, black, [s * 0.162, 0.32, -0.388], [s * 0.242, 0.464, -0.552], 0.014, 0.004);
      if (high)
        tube(
          body,
          iron,
          [
            [s * 0.16, 0.33, 0.41],
            [s * 0.244, 0.37, 0.528],
            [s * 0.14, 0.177, 0.586],
          ],
          0.013,
        );
    }
    // A raised slew ring and swept-back antenna keep the entire firing
    // cone above the aft fairings when reversing the turret.
    disc(body, iron, [0, 0.45, 0], 0.218, 0.147, 0.196);
    hub(body, 0.52, 0.211);
    const head = group(body, 'Turret', [0, 0.598, 0.026]);
    casing(head, ceramic, [0, 0, 0], [-0.215, 0.017, 0.203, 0.106], [0.149, -0.007, 0.163, 0.08]);
    const sweep = group(head, 'turntable', [0, 0.141, -0.056]);
    disc(sweep, iron, [0, -0.023, 0], 0.111, 0.053);
    for (const s of sides) {
      beam(sweep, black, [0, 0.029, 0], [0.226 * s, 0.101, -0.079], 0.049, 0.073, 0.009);
      box(sweep, paint, [0.175 * s, 0.125, -0.06], [0.086, 0.047, 0.083], [0, 0.37 * s, 0.22 * s]);
      box(sweep, light, [0.163 * s, 0.094, -0.014], [0.069, 0.016, 0.016], [0, 0.34 * s, 0.22 * s]);
    }
    optic(head, [-0.128, 0.033, 0.15], 0.05);
    const gun = group(head, 'recoil', [0.023, 0.015, 0.165]);
    casing(gun, black, [0, 0, 0], [-0.072, 0, 0.083, 0.068], [0.374, 0, 0.052, 0.044]);
    for (const s of sides)
      plate(gun, s < 0 ? paint : iron, [0.047 * s, 0.006, 0.253], [0.03, 0.086, 0.302]);
    plate(gun, brass, [0, 0.049, 0.175], [0.064, 0.021, 0.119]);
    box(gun, light, [0, 0.013, 0.376], [0.036, 0.019, 0.012]);
    group(gun, 'muzzle', [0, 0.013, 0.394]);
  }
  // Two continuous dark tracks with return shoes around the end drums.
  // The upper run is protected by the armoured skirt.
  function tracks(x, s) {
    const z0 = -0.551,
      z1 = 0.562,
      r = 0.159,
      y = 0.177;
    const face = x + s * 0.194;
    const point = (z, a = PI) => [face, y + r * Math.cos(a), z + r * Math.sin(a)];
    const shoe = (z, a) => {
      const p = point(z, a);
      box(body, tread, p, [0.124, 0.033, 0.046], [a, 0, 0]);
      if (high)
        box(
          body,
          iron,
          add(p, [s * 0.053, 0.013 * Math.cos(a), 0.013 * Math.sin(a)]),
          [0.013, 0.018, 0.033],
          [a, 0, 0],
        );
    };
    for (const sign of [-1, 1]) {
      const z = sign < 0 ? z0 : z1;
      rod(body, tread, [x - s * 0.06, y, z], [face + 0.024 * s, y, z], r, r, high ? 22 : 12);
      const steps = high ? 11 : 6;
      for (let j = 0; j < steps; j++) shoe(z, (sign * PI * (j + 0.5)) / steps);
    }
    box(body, tread, [x + 0.07 * s, 0.025, 0], [0.347, 0.044, z1 - z0]);
    box(body, tread, [x + 0.113 * s, 0.243, 0], [0.168, 0.133, z1 - z0]);
    for (let i = 0; i < (high ? 23 : 12); i++) shoe(z0 + ((z1 - z0) * (i + 0.5)) / (high ? 23 : 12), PI);
    // Slanted overlapping guards mask the idlers against small-arms fire.
    for (let i = 0; i < 6; i++) {
      const z = z0 + 0.08 + i * 0.19;
      plate(
        body,
        i === 5 ? paint : i % 2 ? iron : coat,
        [s * 0.706, 0.268, z],
        [0.067, 0.157, 0.188],
        [0.17, 0, 0.25 * s],
      );
      beam(body, brass, [s * 0.743, 0.319, z - 0.061], [s * 0.748, 0.323, z + 0.035], 0.013);
      if (high)
        rod(body, black, [s * 0.742, 0.224, z + 0.053], [s * 0.763, 0.224, z + 0.053], 0.016, 0.012, 6);
    }
  }
  function siege() {
    casing(body, black, [0, 0.228, 0], [-0.659, 0.019, 0.523, 0.158], [0.655, 0.007, 0.42, 0.129]);
    casing(body, coat, [0, 0.428, 0], [-0.617, 0.013, 0.41, 0.171], [0.671, -0.096, 0.401, 0.12]);
    for (const s of sides) {
      const x = 0.488 * s;
      tracks(x, s);
      // Two independent armoured track housings break up the long side.
      for (const z of [-0.329, 0.346]) {
        casing(body, black, [x, 0.192, z], [-0.323, 0, 0.157, 0.156], [0.304, 0, 0.158, 0.141]);
        casing(
          body,
          z < 0 ? iron : ceramic,
          [x, 0.394, z],
          [-0.337, 0.016, 0.178, 0.101],
          [0.305, -0.016, 0.158, 0.086],
        );
        for (let i = 0; i < 3; i++) {
          // At the far LOD the wheels are one rigid draw with the lower hull.
          const centre = [x, 0.172, z + 0.211 * (i - 1)];
          const w = high ? group(body, 'bogie' + s + '_' + (z < 0 ? i : i + 3), centre) : body;
          wheel(w, ...(high ? [0, 0, 0] : centre), 0.113, 0.241, s);
        }
        plate(body, paint, [x, 0.507, z - 0.125], [0.294, 0.027, 0.152], [0.052, 0, 0]);
        if (z < 0) vent(body, x, 0.495, z + 0.09, 0.207);
        if (high)
          for (let i = 0; i < 4; i++) {
            plate(
              body,
              i === 0 ? paint : coat,
              [0.68 * s, 0.36, z + (i - 1.5) * 0.154],
              [0.035, 0.177, 0.133],
              [0, 0, 0.13 * s],
            );
            ball(body, edge, [s * 0.697, 0.38, z + 0.043 + (i - 1.5) * 0.154], 0.014, null, 6);
          }
      }
      // Split glacis and sacrificial ceramic wear teeth, pitched down.
      const prow = group(body, 'plough' + s, [0.284 * s, 0.291, 0.613], [0.32, -0.32 * s, 0, 'YXZ']);
      plate(prow, black, [0, 0, 0], [0.564, 0.315, 0.114]);
      for (let i = 0; i < 4; i++) {
        const w = (i - 1.5) * 0.134;
        plate(prow, i === 2 ? paint : ceramic, [w, 0, 0.059], [0.126, 0.312, 0.086]);
        box(prow, iron, [w, -0.155, 0.078], [0.13, 0.071, 0.124]);
        if (high) ball(prow, brass, [w, 0.084, 0.103], 0.013, null, 6);
      }
      vent(body, s * 0.218, 0.577, -0.435, 0.181);
      beam(body, iron, [s * 0.161, 0.465, 0.528], [s * 0.149, 0.566, 0.183], 0.067, 0.058);
      rod(body, brass, [s * 0.161, 0.486, 0.546], [s * 0.149, 0.581, 0.231], 0.015);
      beam(body, coat, [s * 0.367, 0.518, -0.504], [s * 0.388, 0.509, 0.511], 0.052, 0.047);
      if (high)
        for (let j = 0; j < 6; j++) {
          box(
            body,
            j % 2 ? iron : black,
            [s * 0.401, 0.536, 0.289 + j * 0.038],
            [0.068, 0.028, 0.017],
            [0, 0, 0.32 * s],
          );
        }
      box(body, gold, [s * 0.527, 0.41, 0.654], [0.135, 0.04, 0.025]);
    }
    casing(body, iron, [0, 0.51, 0], [0.314, 0.008, 0.076, 0.038], [0.628, -0.037, 0.124, 0.048]);
    plate(body, black, [0, 0.544, 0.528], [0.138, 0.038, 0.07], [0.14, 0, 0]);
    box(body, light, [0, 0.54, 0.565], [0.084, 0.016, 0.013]);
    hub(body, 0.566, 0.345);
    const tower = group(body, 'Turret', [0, 0.678, -0.053]);
    // A sliding collar raises the whole trunnion when firing down a slope.
    tower.userData.lift = { slope: 0.18, stroke: 0.335 };
    disc(tower, black, [0, -0.251, 0], 0.23, 0.392, 0.242, 12);
    disc(tower, iron, [0, -0.178, 0], 0.252, 0.064, 0.252, 12);
    casing(tower, iron, [0, 0, 0], [-0.449, 0.033, 0.367, 0.143], [0.23, 0, 0.273, 0.119]);
    for (const s of sides) {
      casing(
        tower,
        paint,
        [s * 0.276, 0.071, 0],
        [-0.466, 0, 0.118, 0.129],
        [0.158, -0.017, 0.088, 0.079],
      );
      vent(tower, s * 0.278, 0.192, -0.238, 0.155, 6);
      tube(
        tower,
        copper,
        [
          [s * 0.209, 0.101, -0.424],
          [s * 0.154, 0.206, -0.447],
          [s * 0.156, 0.239, -0.074],
          [s * 0.147, 0.184, 0.136],
        ],
        0.019,
      );
      optic(tower, [s * 0.243, 0.047, 0.191], 0.062);
    }
    // A short magnetic ram recessed between three tapering sector jaws.
    // The complete aperture elevates on trunnions under the hood.
    const ram = group(tower, 'recoil', [0, 0.089, 0.071]);
    rod(ram, black, [0, 0, -0.177], [0, 0, 0.343], 0.16, 0.184, 12);
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3;
      const jaw = group(ram, 'impactJaw' + i, [0, 0, 0], [0, 0, a]);
      casing(jaw, ceramic, [0, 0, 0], [0.094, 0.195, 0.118, 0.061], [0.591, 0.113, 0.069, 0.038]);
      beam(jaw, iron, [0, 0.252, 0.139], [0, 0.151, 0.606], 0.09, 0.042, 0.012);
      beam(jaw, copper, [0, 0.132, 0.214], [0, 0.078, 0.57], 0.067, 0.027);
      box(jaw, light, [0, 0.111, 0.596], [0.075, 0.021, 0.014]);
      if (high)
        for (let j = 0; j < 6; j++)
          box(
            jaw,
            j === 4 ? paint : black,
            [0, 0.256 - 0.014 * j, 0.221 + j * 0.056],
            [0.183 - 0.013 * j, 0.028, 0.027],
            [0.18, 0, 0],
          );
    }
    for (const [z, r, m] of [
      [0.078, 0.22, black],
      [0.113, 0.216, copper],
      [0.284, 0.174, brass],
      [0.36, 0.125, iron],
    ])
      ring(ram, m, [0, 0, z], r, 0.028, [0, 0, 0]);
    rod(ram, voids, [0, 0, 0.322], [0, 0, 0.389], 0.121, 0.102, 10);
    ring(ram, gold, [0, 0, 0.391], 0.083, 0.013, [0, 0, 0]);
    group(ram, 'muzzle', [0, 0, 0.607]);
  }
  function battery() {
    disc(body, black, [0, 0.105, 0], 0.704, 0.224, 0.663, 8);
    disc(body, ceramic, [0, 0.312, 0], 0.636, 0.223, 0.434, 8);
    hub(body, 0.47, 0.435);
    for (let i = 0; i < 4; i++) {
      const g = group(body, 'abutment' + i, [0, 0, 0], [0, PI * 0.5 * i + PI * 0.25, 0]);
      casing(g, coat, [0, 0, 0], [0.25, 0.31, 0.184, 0.187], [0.745, 0.174, 0.106, 0.133]);
      beam(g, edge, [0, 0.49, 0.308], [0, 0.206, 0.713], 0.107, 0.066, 0.012);
      plate(g, paint, [0, 0.156, 0.676], [0.277, 0.231, 0.14]);
      rod(g, black, [0, 0.11, 0.698], [0, 0.443, 0.698], 0.059, 0.054);
      disc(g, brass, [0, 0.437, 0.698], 0.066, 0.041);
      if (high)
        for (const s of sides)
          rod(g, copper, [s * 0.103, 0.389, 0.394], [s * 0.097, 0.252, 0.648], 0.016);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      const w = i % 2 ? 0.175 : 0.207;
      const s = point(0.659, a, 0.115),
        e = point(0.469, a, 0.408);
      if (i % 2 === 0) {
        beam(body, iron, s, e, w, 0.079, 0.011);
        for (let j = 0; j < 4; j++) {
          const p = lerp(s, e, 0.19 + j * 0.157);
          box(
            body,
            j === 1 ? brass : black,
            add(p, point(0.037, a, 0.049)),
            [0.158, 0.026, 0.034],
            [0, a, 0],
          );
        }
      }
      if (high) {
        const pts = [
          point(0.643, a - 0.23, 0.129),
          point(0.697, a, 0.097),
          point(0.643, a + 0.23, 0.129),
        ];
        tube(body, iron, pts, 0.031);
        if (i % 2 === 0)
          tube(
            body,
            copper,
            pts.map((p) => add(p, [0, 0.057, 0])),
            0.009,
          );
      }
    }
    const turret = group(body, 'Turret', [0, 0.594, 0]);
    casing(turret, coat, [0, 0, 0], [-0.393, 0.046, 0.327, 0.142], [0.266, 0.015, 0.252, 0.145]);
    for (const s of sides) {
      const fin = group(turret, 'vane' + s, [s * 0.243, 0, -0.185], [0, 0, -0.169 * s]);
      for (let j = 0; j < 4; j++) {
        const z = -0.132 + 0.09 * j,
          h = 0.56 - 0.071 * j;
        beam(fin, j === 1 ? paint : iron, [0, 0.07, z], [0, h, z - 0.12], 0.091, 0.062, 0.008);
        beam(fin, j ? brass : light, [0, 0.16, z + 0.026], [0, h - 0.03, z - 0.086], 0.011);
      }
      rod(turret, black, [s * 0.12, 0.137, 0], [s * 0.12, 0.342, -0.108], 0.041, 0.032);
      optic(turret, [s * 0.183, 0.078, 0.265], 0.063);
    }
    const gun = group(turret, 'recoil', [0, 0.212, 0.062]);
    casing(gun, black, [0, 0, 0], [-0.398, 0, 0.127, 0.106], [0.45, 0, 0.068, 0.061]);
    for (const s of sides) {
      casing(
        gun,
        ceramic,
        [0, 0, 0],
        [-0.151, 0.112 * s, 0.094, 0.034],
        [0.609, 0.063 * s, 0.059, 0.031],
      );
      plate(gun, paint, [0, 0.116 * s, 0.066], [0.181, 0.057, 0.216]);
      box(gun, light, [0, 0.06 * s, 0.614], [0.066, 0.019, 0.012]);
      rod(gun, copper, [s * 0.099, 0, -0.148], [s * 0.063, 0, 0.43], 0.019, 0.012);
    }
    group(gun, 'muzzle', [0, 0, 0.624]);
  }
  if (kind === 'outrider') scout();
  else if (kind === 'breaker') siege();
  else battery();
  return c.finish();
}

export function driveArmour(parts, p, scale) {
  const travel = p.stride / scale;
  if (parts.Turret?.userData.lift) parts.Turret.position.y = parts.Turret.userData.rest.p.y;
  for (const s of sides) {
    const steer = Math.max(-0.39, Math.min(0.39, p.yawSpeed * 0.7));
    for (let i = 0; i < 3; i++) {
      const wheel = parts['axle' + s + '_' + i];
      if (!wheel) break;
      wheel.rotation.set(travel / 0.153, steer * (i - 1) * 0.88, 0, 'YXZ');
    }
    for (let i = 0; i < 6; i++) {
      const wheel = parts['bogie' + s + '_' + i];
      if (!wheel) break;
      wheel.rotation.x = (travel + s * 0.508 * p.hull) / 0.13;
    }
    const fin = parts['vane' + s];
    if (fin) fin.rotation.z = -s * (0.169 + p.charge * 0.182 + p.kick * 0.054);
  }
  for (let i = 0; i < 3; i++) {
    const jaw = parts['impactJaw' + i];
    if (jaw) jaw.rotation.z = jaw.userData.rest.r.z + 0.064 * p.charge - 0.139 * p.kick;
  }
}
