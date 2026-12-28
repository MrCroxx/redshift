import { optics } from './optics.js';
import {
  craft,
  PI,
  tau,
  point,
  add,
  lerp,
  path,
  sides,
  black,
  iron,
  voids,
  copper,
  edge,
  garnet,
} from './craft.js';

const graphite = [0x31323a, 0.72, 0.48],
  silver = [0xb2aaa1, 0.86, 0.34],
  alloy = [0x595a5d, 0.7, 0.39];
const hardpoint = [0x181820, 0.48, 0.68];
export function array(kind, team, high) {
  const c = craft(team, high);
  const { body, paint, light, group, box, ball, rod, disc, ring, beam, tube, sheet } = c;
  const slit = (g, p, w, d = 0.037, m = light) => box(g, m, p, [w, 0.017, d]);
  const line = (g, p, q, width = 0.02, m = black) => beam(g, m, p, q, width, width * 0.8);
  function pin(g, p, r, rot = 0) {
    const x = Math.cos(rot) * r,
      z = Math.sin(rot) * r;
    for (const [m, w, d] of [
      [black, 1, 1.2],
      [alloy, 0.79, 1.32],
      [voids, 0.55, 1.41],
      [copper, 0.29, 1.43],
    ]) {
      rod(g, m, add(p, [-x * d, 0, -z * d]), add(p, [x * d, 0, z * d]), r * w, r * w, high ? 14 : 7);
    }
  }
  function lattice(g, a, b, offset1, offset2, steps, w, m = iron) {
    const c = add(a, offset1),
      d = add(b, offset2);
    line(g, a, b, w, m);
    line(g, c, d, w * 0.92, graphite);
    for (let i = 0; i < steps; i++) {
      const p = lerp(a, b, i / steps),
        q = lerp(c, d, i / steps);
      line(
        g,
        i % 2 ? p : q,
        i % 2 ? lerp(c, d, (i + 1) / steps) : lerp(a, b, (i + 1) / steps),
        w * 0.58,
        alloy,
      );
      if (high && i % 2 === 0) line(g, p, q, w * 0.51, black);
    }
    line(g, b, d, w * 0.77, m);
  }
  function lens(g, p, r, axis = 1) {
    for (const [m, t, w] of [
      [black, 0, 1],
      [edge, 0.14, 0.948],
      [voids, 0.28, 0.698],
      [garnet, 0.42, 0.48],
    ]) {
      const z = axis * r * t;
      rod(
        g,
        m,
        add(p, [0, 0, z - r * 0.148]),
        add(p, [0, 0, z + r * 0.148]),
        w * r,
        w * r,
        high ? 16 : 8,
      );
    }
    ball(g, garnet, add(p, [0, 0, 0.562 * r * axis]), [0.42 * r, 0.417 * r, 0.14 * r]);
    if (high) ball(g, light, add(p, [0.138 * r, 0.103 * r, 0.701 * r * axis]), 0.13 * r);
  }
  function bearing(g, y, r) {
    for (const [h, m, d, w] of [
      [-0.255, black, 0.17, 0.93],
      [-0.134, edge, 0.087, 1],
      [-0.019, graphite, 0.18, 0.946],
      [0.103, paint, 0.094, 0.964],
      [0.191, hardpoint, 0.088, 0.817],
      [0.282, iron, 0.11, 0.709],
    ])
      disc(g, m, [0, y + h * r, 0], w * r, r * d);
    for (let j = 0; j < (high ? 12 : 6); j++) {
      const a = (j * tau) / (high ? 12 : 6);
      box(
        g,
        j % 3 === 1 ? paint : alloy,
        point(0.892 * r, a, y),
        [r * 0.207, r * 0.342, r * 0.242],
        [0, a, 0],
      );
      if (j % 3 === 1)
        box(g, light, point(1.023 * r, a, y + 0.065 * r), [r * 0.171, 0.011, r * 0.031], [0, a, 0]);
    }
  }

  // Every strut has two rotary joints and a level shoe. Authored here in
  // local +Z. The gait solver can move each foot in all three axes.
  function legs(r, h, n = 3, w = 1) {
    const root = r * 0.233;
    const knee = r * 0.641,
      yk = h * 0.726;
    const foot = r * 1.033,
      yf = 0.045 * w;
    const upper = Math.hypot(knee - root, h - yk),
      lower = Math.hypot(foot - knee, yk - yf);
    for (let i = 0; i < n; i++) {
      const a = tau * (i / n + 0.5);
      const anchor = point(root, a, h);
      const hip = group(body, 'hip' + i, anchor, [0, a, 0]);
      hip.userData.leg = { root, foot, h, yf, upper, lower, a, i, n };
      const femur = group(hip, 'femur' + i, [0, 0, 0], [Math.atan2(h - yk, knee - root), 0, 0]);
      const tibia = group(
        hip,
        'tibia' + i,
        [0, yk - h, knee - root],
        [Math.atan2(yk - yf, foot - knee), 0, 0],
      );
      const shoe = group(hip, 'shoe' + i, [0, yf - h, foot - root]);
      pin(femur, [0, 0, 0], 0.063 * w);
      for (const s of sides) {
        const x = s * 0.039 * w;
        beam(femur, graphite, [x, 0, 0.018 * w], [x, -0.005 * w, upper], 0.041 * w, 0.082 * w, 0.007 * w);
        beam(
          femur,
          i === 1 ? paint : iron,
          [x, 0.03 * w, 0.025 * w],
          [x, 0.035 * w, upper * 0.702],
          0.036 * w,
          0.038 * w,
        );
        line(femur, [x, -0.012 * w, upper * 0.25], [x, -0.071 * w, upper * 0.92], 0.014 * w, edge);
        line(tibia, [x, 0, 0], [x * 0.46, 0, lower], 0.021 * w, iron);
      }
      pin(tibia, [0, 0, 0], 0.053 * w);
      box(tibia, graphite, [0, 0, lower * 0.292], [0.063 * w, 0.072 * w, lower * 0.543], null, 0.009 * w);
      box(tibia, alloy, [0, 0.033 * w, lower * 0.242], [0.041 * w, 0.023 * w, lower * 0.292]);
      rod(tibia, edge, [0, 0, 0.51 * lower], [0, 0, lower * 0.917], 0.019 * w, 0.012 * w);
      box(tibia, black, [0, 0, lower * 0.881], [0.049 * w, 0.044 * w, lower * 0.202]);
      if (high) {
        tube(
          tibia,
          black,
          [
            [0, -0.041 * w, 0],
            [0, -0.068 * w, lower * 0.403],
            [0, -0.023 * w, lower * 0.88],
          ],
          0.008 * w,
          0.006 * w,
          5,
          7,
        );
        for (let j = 0; j < 3; j++)
          box(
            tibia,
            copper,
            [0, 0.041 * w, (0.37 + 0.051 * j) * lower],
            [0.053 * w, 0.011 * w, 0.006 * w],
          );
      }
      slit(tibia, [0, 0.046 * w, lower * 0.141], 0.059 * w, 0.023 * w, garnet);
      disc(shoe, graphite, [0, -0.01 * w, 0], 0.098 * w, 0.038 * w, 0.051 * w, 6);
      ring(shoe, alloy, [0, -0.031 * w, 0], 0.077 * w, 0.011 * w);
      for (const s of sides)
        rod(
          shoe,
          black,
          [s * 0.021 * w, 0.045 * w, 0],
          [s * 0.076 * w, -0.039 * w, 0.044 * w],
          0.021 * w,
          0.012 * w,
        );
    }
    bearing(body, h, 0.219 * w);
  }
  function fork(g, p, w, h, count = 2) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1) - 0.5,
        x = t * w;
      const top = add(p, [x * 1.11, h * (1 - 0.09 * Math.abs(t)), 0.064]);
      const base = add(p, [x, 0.09, 0.015]);
      beam(g, black, add(p, [x * 0.39, 0, 0]), base, 0.042, 0.059);
      beam(g, graphite, base, top, 0.043, 0.064);
      line(g, add(base, [0.017, 0, 0.031]), add(top, [0.017, 0, 0.031]), 0.008, edge);
      box(g, i % 2 ? paint : alloy, add(top, [0, -0.094, 0]), [0.046, 0.052, 0.066]);
      box(g, garnet, top, [0.036, 0.026, 0.045]);
    }
    lens(g, add(p, [0, 0.038, 0.09]), 0.078);
  }
  function projector(g) {
    const spine = group(g, 'recoil', [0, 0.084, -0.07]);
    box(spine, graphite, [0, 0, -0.102], [0.315, 0.21, 0.477], null, 0.036);
    for (const s of sides) {
      const joint = [s * 0.44, 0.051, 0.153],
        tip = [s * 0.271, 0.103, 0.737];
      lattice(spine, [s * 0.107, 0.015, -0.27], joint, [0, -0.088, 0.106], [0, -0.051, 0.117], 6, 0.044);
      pin(spine, joint, 0.071);
      const root = add(joint, [0, 0, 0.019]);
      beam(spine, graphite, root, tip, 0.133, 0.095, 0.017);
      beam(
        spine,
        paint,
        add(root, [0, 0.053, 0]),
        add(lerp(root, tip, 0.62), [0, 0.064, 0]),
        0.098,
        0.046,
        0.007,
      );
      beam(
        spine,
        edge,
        add(root, [-s * 0.058, -0.032, 0.014]),
        add(tip, [-s * 0.057, -0.022, 0]),
        0.021,
        0.054,
      );
      line(spine, add(root, [-s * 0.062, 0.013, 0]), add(tip, [-s * 0.065, 0.017, 0.012]), 0.02, light);
      for (let i = 0; i < 5; i++) {
        const b = lerp(root, tip, 0.11 + i * 0.146);
        beam(spine, black, add(b, [s * 0.066, 0.036, 0]), add(b, [-s * 0.087, -0.078, 0]), 0.016, 0.029);
      }
      tube(
        spine,
        iron,
        [[s * 0.113, -0.03, -0.126], [s * 0.215, -0.117, -0.129], [s * 0.414, -0.05, 0.029], joint],
        0.019,
        0.019,
      );
      box(spine, voids, [s * 0.084, 0.098, -0.114], [0.083, 0.145, 0.264], [0.26, 0, 0], 0.012);
      slit(spine, [s * 0.087, 0.202, -0.165], 0.077, 0.025);
    }
    rod(spine, iron, [0, 0, 0.033], [0, 0.047, 0.305], 0.119, 0.085, 10);
    lens(spine, [0, 0.048, 0.31], 0.099);
    group(spine, 'muzzle', [0, 0.102, 0.71]);
  }
  function rail(g) {
    const length = 0.99;
    const s = 0.112;
    const spine = group(g, 'recoil', [0, 0.129, -0.033]);
    box(spine, graphite, [0, 0, -0.214], [s * 2.82, 0.149, 0.651], null, 0.023);
    for (const side of sides) {
      const x = s * side;
      const a = [x, -0.026, -0.437],
        b = [x * 0.73, 0.044, length];
      beam(spine, black, a, b, 0.081, 0.093, 0.009);
      beam(spine, iron, add(a, [0, 0.054, 0]), add(b, [0, 0.036, -0.016]), 0.067, 0.026, 0.006);
      beam(spine, edge, add(a, [0, 0.065, 0.546]), add(b, [0, 0.049, -0.013]), 0.029, 0.01);
      beam(
        spine,
        light,
        add(a, [-0.041 * side, 0.016, 0.375]),
        add(b, [-0.04 * side, 0.014, -0.087]),
        0.011,
        0.016,
      );
      lattice(
        spine,
        [x, -0.107, 0.01],
        [x, 0.001, length * 0.754],
        [0, -0.096, 0],
        [0, -0.031, 0],
        7,
        0.017,
      );
      beam(
        spine,
        paint,
        [s * 1.42 * side, 0.034, -0.371],
        [s * 1.422 * side, 0.036, -0.028],
        0.043,
        0.126,
        0.01,
      );
      for (let j = 0; j < (high ? 10 : 5); j++) {
        box(
          spine,
          j % 3 ? alloy : edge,
          [s * 1.614 * side, 0.066, -0.421 + j * 0.039],
          [0.019, 0.13, 0.018],
          [0.24, 0, 0],
        );
      }
      const taper = lerp(a, b, 0.868);
      beam(spine, graphite, taper, b, 0.103, 0.137, 0.009);
      line(
        spine,
        add(taper, [0.047 * side, 0.03, 0.022]),
        add(b, [0.047 * side, 0.024, -0.064]),
        0.019,
        paint,
      );
      rod(spine, voids, b, add(b, [0, 0, 0.017]), 0.038, 0.045, 6);

      if (high)
        tube(
          spine,
          black,
          [
            [x * 1.37, -0.032, -0.371],
            [x * 1.731, -0.111, -0.445],
            [x, -0.126, -0.275],
            [x, -0.08, -0.034],
          ],
          0.012,
          0.011,
        );
    }
    pin(spine, [0, 0.009, 0.084], 0.065);
    lens(spine, [0, 0, 0.107], 0.081);
    group(spine, 'muzzle', [0, 0.034, length - 0.027]);
  }
  function fan(g) {
    // A deployable folded aperture. The outer vanes rotate about the
    // central hinge instead of the entire sensor changing scale.
    const hub = group(g, 'aperture', [0, 0.092, 0]);
    pin(hub, [0, 0, 0], 0.071);
    for (const s of sides) {
      const wing = group(hub, 'blade' + s, [s * 0.047, 0, 0]);
      wing.scale.set(0.71, 0.89, 1);
      lattice(wing, [0, 0.074, 0], [s * 1.129, 0.128, 0], [0, -0.136, 0], [0, -0.043, 0], 10, 0.026);
      for (let i = 0; i < 8; i++) {
        const x = s * (i * 0.144 + 0.056),
          h = 0.31 + 0.026 * i + 0.0076 * i * i;
        const a = [x, 0.044 + i * 0.008, 0],
          b = [x + s * 0.043, 0.149 + i * 0.018, -0.123],
          d = [x + s * 0.099, h, -0.152];
        beam(wing, graphite, a, b, 0.058, 0.072, 0.007);
        beam(wing, black, b, d, 0.041, 0.075, 0.006);
        line(wing, add(b, [-0.019 * s, 0.004, 0.033]), add(d, [-0.019 * s, -0.01, 0.028]), 0.009, alloy);
        line(wing, add(d, [0, -0.07, 0]), d, 0.044, i === 7 ? paint : iron);
        if (i === 7 || i === 0) ball(wing, garnet, d, 0.022);
      }
      if (high)
        tube(
          wing,
          black,
          [
            [0, 0, 0],
            [s * 0.273, -0.097, 0.023],
            [s * 0.864, 0.025, 0.032],
          ],
          0.012,
          0.009,
          5,
          10,
        );
    }
    lens(hub, [0, -0.006, 0.1], 0.093);
  }
  function walker() {
    const small = kind === 'guard',
      truck = kind === 'truck',
      sensor = kind === 'fan',
      lance = kind === 'lance';
    const r = small ? 0.39 : truck ? 0.544 : sensor ? 0.62 : 0.705,
      h = small ? 0.379 : truck ? 0.434 : sensor ? 0.758 : 0.592;
    legs(r, h, truck ? 4 : 3, small ? 0.674 : 1);
    const g = group(body, 'Turret', [0, h + 0.062, 0]);
    if (small) {
      fork(g, [0, -0.028, 0], 0.229, 0.501);
      pin(g, [0, 0.012, 0], 0.068);
      const rail = group(g, 'recoil', [0, 0.058, 0]);
      for (const s of sides)
        beam(rail, iron, [s * 0.06, 0.018, 0.067], [s * 0.071, 0.007, 0.313], 0.044, 0.047);
      group(rail, 'muzzle', [0, 0, 0.314]);
    } else if (sensor) fan(g);
    else if (truck) {
      const boom = group(g, 'cutters', [0, 0, 0.17]);
      for (const s of sides) {
        const bar = group(g, 'blade' + s, [0.142 * s, 0.026, 0]);
        beam(bar, iron, [0, 0, -0.142], [s * 0.049, 0.172, -0.331], 0.07, 0.077);
        box(bar, black, [0.038 * s, 0.241, -0.256], [0.124, 0.349, 0.086], [0.321, 0, 0], 0.014);
        box(bar, paint, [0.038 * s, 0.341, -0.219], [0.131, 0.06, 0.094], [0.321, 0, 0]);
        box(bar, garnet, [0.038 * s, 0.397, -0.191], [0.042, 0.029, 0.024]);
        beam(boom, graphite, [s * 0.091, -0.003, 0], [s * 0.207, -0.116, 0.344], 0.072, 0.084, 0.009);
        rod(boom, silver, [s * 0.205, -0.137, 0.282], [s * 0.148, -0.213, 0.511], 0.045, 0.022);
        pin(boom, [s * 0.187, -0.128, 0.317], 0.072);
        beam(boom, light, [s * 0.142, -0.21, 0.514], [s * 0.106, -0.284, 0.618], 0.026, 0.023);
      }
      const load = group(body, 'payload', [0, 0.388, -0.185]);
      for (let i = -1; i <= 1; i++)
        box(load, copper, [i * 0.104, 0.062, 0], [0.093, 0.271, 0.272], null, 0.011);
      lens(g, [0, 0.021, 0.113], 0.08);
    } else if (lance) rail(g);
    else projector(g);
  }
  function relay() {
    const nose = [0, 0.09, 0.472];
    for (const side of sides) {
      const tip = [side * 1.089, 0.12, -0.298],
        tail = [side * 0.21, -0.025, -0.335];
      const start = [side * 0.011, 0.091, 0.467];
      lattice(body, start, tip, [side * 0.117, -0.081, -0.253], [-side * 0.14, -0.033, -0.009], 7, 0.022);
      lattice(body, tail, tip, [side * 0.044, 0.053, 0.166], [-side * 0.098, 0.018, 0.034], 5, 0.019);
      line(body, tail, start, 0.035);
      beam(body, paint, lerp(tip, start, 0.104), lerp(tip, start, 0.302), 0.056, 0.043);
      const pod = group(body, 'wing' + side, tip);
      rod(pod, black, [0, 0, 0], [0, 0.266, 0.041], 0.021, 0.009);
      ball(pod, garnet, [0, 0.272, 0.042], 0.024);
      rod(pod, iron, [0, 0, -0.049], [0, 0, 0.108], 0.049, 0.026);
      sheet(pod, hardpoint, 4, 4, (u, v) => [
        -side * u * 0.751,
        -0.016 + 0.014 * Math.sin(u * PI),
        u * (0.489 - 0.463 * v),
      ]);
      slit(pod, [-side * 0.304, 0.018, 0.031], 0.227, 0.017);
    }
    beam(body, graphite, [0, -0.062, -0.363], nose, 0.131, 0.114, 0.023);
    lens(body, [0, 0.069, 0.473], 0.069);
    ball(body, garnet, [0, 0.037, -0.309], 0.041);
  }
  function antenna(g, r) {
    // Parabolic cage with open cells and an offset receiver.
    for (let j = 0; j < (high ? 26 : 16); j++) {
      const n = high ? 26 : 16;
      const a = (tau * j) / n;
      const curve = (v) => point(r * v, a, r * 0.508 * v * v);
      tube(g, j % 3 === 0 ? alloy : graphite, path(6, curve), 0.018 * r, 0.009 * r, 5, 9);
      if (j % 3 === 0) {
        beam(g, j % 6 === 0 ? paint : iron, curve(0.078), curve(0.69), r * 0.031, r * 0.069);
        const angle = tau / n;
        sheet(
          g,
          iron,
          3,
          7,
          (u, v) => point((0.219 + 0.45 * v) * r, a + angle * u, r * 0.51 * (0.219 + 0.45 * v) ** 2),
          [0.18, 0.7],
        );
      }
      if (high) line(g, curve(0.59), point(r * 0.812, a + tau / n, r * 0.336), 0.005, edge);
    }
    for (const f of [0.105, 0.273, 0.594, 0.801, 0.979, 1])
      ring(g, f === 1 ? alloy : black, [0, r * 0.508 * f * f, 0], r * f, r * (f === 1 ? 0.023 : 0.012));
    for (let j = 0; j < 3; j++)
      line(g, point(0.906 * r, (j * tau) / 3, 0.419 * r), [0, 0.827 * r, 0], 0.016 * r, graphite);
    disc(g, black, [0, r * 0.859, 0], r * 0.083, r * 0.23, 0.041 * r);
    ball(g, garnet, [0, 0.949 * r, 0], r * 0.045);
  }
  function foundation(r) {
    for (const [m, y, rad, h] of [
      [black, 0.083, 1, 0.161],
      [iron, 0.179, 0.934, 0.05],
      [graphite, 0.257, 0.854, 0.142],
      [alloy, 0.352, 0.836, 0.033],
      [black, 0.427, 0.763, 0.116],
    ]) {
      disc(body, m, [0, y * r, 0], r * rad, h * r, r * (rad - 0.019), high ? 36 : 18);
    }
    for (let i = 0; i < (high ? 32 : 16); i++) {
      const a = (tau * i) / (high ? 32 : 16),
        s = point(0.978 * r, a, r * 0.013),
        e = point(0.666 * r, a, r * 0.414);
      beam(body, i % 4 ? graphite : iron, s, e, 0.065 * r, 0.067 * r);
      if (high) {
        // Fixed cladding shares the base draw instead of 32 moving joints.
        box(
          body,
          graphite,
          point(r * 0.773, a, r * 0.393),
          [0.107 * r, 0.184 * r, 0.092 * r],
          [0.28, a, 0, 'YXZ'],
        );
        for (let j = 0; j < 3; j++)
          box(
            body,
            j === 0 && i % 3 === 0 ? garnet : alloy,
            point(r * 0.833, a, r * (0.46 - j * 0.042)),
            [0.081 * r, 0.009 * r, 0.023 * r],
            [0, a, 0],
          );
      }
      if (i % 4 === 0) {
        const g = group(body, 'buttress' + i, point(r * 0.78, a, 0), [0, a, 0]);
        box(g, black, [0, 0.167 * r, 0.093 * r], [0.168 * r, 0.336 * r, 0.344 * r], null, 0.012);
        box(g, paint, [0, 0.177 * r, 0.268 * r], [0.108 * r, 0.204 * r, 0.024 * r]);
        slit(g, [0, 0.229 * r, 0.281 * r], 0.077 * r, 0.033 * r, garnet);
        if (high)
          for (const side of sides)
            beam(
              g,
              alloy,
              [side * 0.101 * r, 0, r * 0.264],
              [side * 0.101 * r, 0.412 * r, -0.083 * r],
              0.024 * r,
              0.041 * r,
            );
      }
    }
  }
  function observatory() {
    foundation(1.586);
    bearing(body, 0.901, 0.682);
    for (const s of sides) {
      // Inside the defence bearing, so its emitter has a clear arc even
      // when depressed against a target on the other side of a ridge.
      const mast = group(body, 'mast' + s, [s * 0.816, 0, -0.411]);
      disc(mast, iron, [0, 0.428, 0], 0.194, 0.832, 0.066, 8);
      rod(mast, black, [0, 0.746, 0], [0, 1.954, 0], 0.056, 0.026);
      for (let j = 0; j < 6; j++)
        disc(mast, j === 5 ? garnet : alloy, [0, 1.235 + j * 0.131, 0], 0.061, 0.033, 0.061, 8);
      for (const sign of sides) line(mast, [0.232 * sign, 0.21, 0.131], [0, 1.361, 0], 0.013);
    }
    const mount = group(body, 'turntable', [0, 1.122, 0]);
    pin(mount, [0, 0.056, 0], 0.236);
    for (const s of sides) {
      lattice(
        mount,
        [s * 0.407, -0.391, -0.334],
        [s * 0.131, 0.061, 0.012],
        [0, 0, 0.545],
        [0, 0, 0.076],
        5,
        0.062,
      );
      rod(mount, edge, [s * 0.284, -0.251, 0.354], [s * 0.176, 0.054, 0.191], 0.026);
    }
    const dish = group(mount, 'crest', [0, 0.108, 0], [0.769, 0, 0]);
    antenna(dish, 1.193);
    // Bearing and defensive optic can slew independently of the radio dish.
    const optic = group(body, 'Turret', [0, 0.781, 0]);
    ring(optic, graphite, [0, 0, 0], 1.086, 0.049);
    for (const side of sides) {
      beam(optic, iron, [side * 0.239, 0, 1.049], [side * 0.091, 0.145, 1.257], 0.096, 0.067);
    }
    const gimbal = group(optic, 'recoil', [0, 0.141, 1.264]);
    lens(gimbal, [0, 0, 0], 0.132);
    group(gimbal, 'muzzle', [0, 0, 0.094]);
  }
  function gantry() {
    const pad = group(body, 'bed');
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3 + PI;
      const leg = group(body, 'pier' + i, point(1.431, a), [0, a, 0]);
      const foot = [0, 0.182, 0],
        crown = [0, 1.449, -0.32];
      box(leg, graphite, foot, [0.564, 0.326, 0.57], null, 0.043);
      disc(leg, iron, [0, 0.357, 0], 0.309, 0.104, 0.223, 6);
      for (const s of sides) {
        const offset = [s * 0.141, 0, 0];
        lattice(leg, add(foot, offset), add(crown, offset), [0, 0, 0.224], [0, 0, 0.136], 5, 0.049);
        beam(leg, black, [s * 0.329, 0.018, -0.176], [s * 0.129, 1.291, -0.242], 0.064, 0.062, 0.01);
        box(leg, paint, [0.143 * s, 0.782, -0.055], [0.132, 0.252, 0.111], [-0.232, 0, 0], 0.008);
      }
      lens(leg, [0, 1.45, -0.134], 0.092);
      const p = point(1.112, a, 1.431),
        q = point(1.112, a + tau / 3, 1.431);
      lattice(body, p, q, [0, 0.184, 0], [0, 0.184, 0], 10, 0.063);
      line(body, point(1.268, a, 1.588), point(1.268, a + tau / 3, 1.588), 0.068);
      line(pad, point(1.384, a, 0.039), point(1.384, a + tau / 3, 0.039), 0.133);
      tube(
        body,
        black,
        [
          p,
          lerp(p, q, 0.25).map((v, i) => (i === 1 ? v - 0.127 : v)),
          lerp(p, q, 0.6).map((v, i) => (i === 1 ? v - 0.166 : v)),
          q,
        ],
        0.014,
        0.014,
        5,
        12,
      );
      line(body, p, [0, 1.589, 0], 0.047, alloy);
      box(body, garnet, point(1.17, a, 1.672), [0.049, 0.058, 0.059]);
    }
    disc(pad, graphite, [0, 0.079, 0], 0.781, 0.157, 0.736, 12);
    ring(pad, alloy, [0, 0.148, 0], 0.72, 0.026);
    ring(pad, light, [0, 0.164, 0], 0.568, 0.011);
    const hoist = group(body, 'hoist', [0, 1.55, 0]);
    bearing(hoist, 0.042, 0.264);
    const tool = group(hoist, 'cradle', [0, -0.532, 0]);
    bearing(tool, 0, 0.162);
    for (let j = 0; j < 3; j++) {
      const a = (tau * j) / 3;
      line(tool, point(0.091, a, 0.041), point(0.099, a, 0.764), 0.012, edge);
      lattice(
        tool,
        point(0.128, a, 0),
        point(0.467, a, -0.568),
        point(0.082, a),
        point(0.061, a),
        5,
        0.03,
      );
      ball(tool, garnet, point(0.467, a, -0.574), 0.033);
    }
  }
  function post() {
    foundation(0.57);
    bearing(body, 0.381, 0.283);
    const mast = group(body, 'Turret', [0, 0.457, 0]);
    if (kind === 'beacon') {
      fork(mast, [0, 0, 0], 0.421, 1.212);
      for (const s of sides)
        lattice(
          mast,
          [s * 0.34, -0.352, 0],
          [s * 0.186, 0.818, 0],
          [0, 0, 0.146],
          [0, 0, 0.061],
          6,
          0.024,
        );
      lens(mast, [0, 0.321, 0.145], 0.097);
    } else if (kind === 'prism') {
      const dish = group(mast, 'turntable', [0, 0.453, 0]);
      for (const s of sides) {
        lattice(mast, [0, 0, 0], [s * 0.283, 0.438, 0], [0, 0, 0.09], [0, 0, 0.137], 4, 0.038);
        const mirror = group(dish, 'blade' + s, [s * 0.125, 0, 0], [0, 0, -s * 0.89]);
        antenna(mirror, 0.454);
      }
      lens(mast, [0, 0.173, 0.094], 0.077);
    } else {
      const turret = group(mast, 'recoil', [0, 0.27, 0]);
      for (const s of sides) {
        lattice(
          mast,
          [s * 0.093, -0.08, -0.124],
          [s * 0.159, 0.252, 0],
          [0, 0, 0.15],
          [0, 0, 0.087],
          4,
          0.041,
        );
        box(turret, graphite, [0.181 * s, 0.062, -0.029], [0.146, 0.239, 0.494], null, 0.016);
        for (const h of [-0.016, 0.101]) {
          beam(turret, black, [0.179 * s, h, 0.073], [0.172 * s, h, 0.637], 0.095, 0.079, 0.009);
          box(turret, edge, [0.172 * s, h, 0.576], [0.102, 0.082, 0.04]);
          box(turret, garnet, [0.172 * s, h, 0.645], [0.04, 0.019, 0.009]);
        }
        box(turret, paint, [s * 0.181, 0.184, -0.08], [0.128, 0.024, 0.273]);
      }
      pin(turret, [0, 0, 0], 0.101);
      lens(turret, [0, 0.109, 0.058], 0.077);
      group(turret, 'muzzle', [0, 0.088, 0.639]);
    }
  }
  if (['needle', 'arc', 'lens'].includes(kind)) optics(kind, c, { legs, lens, pin, lattice, foundation });
  else if (kind === 'drone') relay();
  else if (kind === 'hq') observatory();
  else if (kind === 'factory') gantry();
  else if (['turret', 'prism', 'beacon'].includes(kind)) post();
  else walker();
  return c.finish();
}
