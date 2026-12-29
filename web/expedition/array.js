import { interferometry } from './interferometry.js';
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

const graphite = [0x282a2d, 0.79, 0.36],
  silver = [0xb2aaa1, 0.86, 0.34],
  alloy = [0x595a5d, 0.7, 0.39];
const hardpoint = [0x181820, 0.48, 0.68];
import { instrument } from './instrument.js';
import { refraction } from './refraction.js';
export function array(kind, team, high) {
  const c = craft(team, high);
  const { body, paint, light, group, keel, box, ball, rod, disc, ring, beam, tube, sheet } = c;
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
      [-0.134, iron, 0.063, 1],
      [-0.019, graphite, 0.18, 0.946],
      [0.103, hardpoint, 0.094, 0.887],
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
  function sentry(g) {
    // Both wing tips are working apertures, locked together for travel.
    keel(g, black, [
      [0, 0, -0.022, 0.245, 0.163],
      [0, 0.161, -0.107, 0.286, 0.172],
      [0, 0.312, -0.142, 0.117, 0.102],
    ]);
    lens(g, [0, 0.225, 0.013], 0.097);
    for (const s of sides) {
      const base = [s * 0.106, 0.154, -0.063];
      const fin = group(g, 'shutter' + s, base);
      pin(fin, [0, 0, 0], 0.058);
      keel(fin, graphite, [
        [0, -0.018, 0, 0.082, 0.108],
        [s * 0.063, 0.107, -0.077, 0.134, 0.202],
        [s * 0.072, 0.236, -0.076, 0.091, 0.146],
        [s * 0.035, 0.419, 0.017, 0.043, 0.065],
        [s * 0.014, 0.477, 0.05, 0.026, 0.033],
      ]);
      line(fin, [0, 0.042, 0.05], [s * 0.06, 0.196, 0.014], 0.013, alloy);
      line(fin, [s * 0.06, 0.196, 0.014], [s * 0.019, 0.452, 0.077], 0.012, edge);
      box(fin, paint, [s * 0.066, 0.187, -0.078], [0.121, 0.064, 0.169], [0.079, 0, 0], 0.01);
      box(fin, garnet, [s * 0.02, 0.461, 0.066], [0.037, 0.043, 0.039]);
      if (high)
        for (let j = 0; j < 4; j++) slit(fin, [s * 0.064, 0.087 + 0.015 * j, 0.029], 0.054, 0.008, iron);
    }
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
      keel(spine, black, [
        [s * 0.193, 0.137, -0.327, 0.083, 0.187],
        [...root, 0.19, 0.182],
        [...tip, 0.052, 0.073],
      ]);
      const sail = group(g, 'shieldFin' + s, [s * 0.234, 0.035, -0.165]);
      keel(sail, graphite, [
        [0, 0, 0, 0.121, 0.168],
        [s * 0.223, 0.306, -0.121, 0.073, 0.253],
        [s * 0.279, 0.583, -0.377, 0.045, 0.062],
      ]);
      for (let j = 0; j < 5; j++) {
        const v = j / 5;
        const toe = [s * 0.085, 0.032, -0.019 - v * 0.072];
        const tip = [s * (0.238 - 0.115 * v), 0.572 - 0.095 * v, -0.358 - 0.237 * v];
        keel(sail, j % 2 ? black : alloy, [
          [...toe, 0.053, 0.063],
          [...tip, 0.021, 0.026],
        ]);
        line(sail, tip, add(tip, [0, -0.055, 0.058]), 0.017, j === 4 ? garnet : edge);
      }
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
    for (const d of sides) {
      const rail = [0.275 * d, 0.303, -0.133];
      keel(
        g,
        black,
        [
          [d * 0.097, 0.066, 0.039, 0.138, 0.198],
          [...rail, 0.098, 0.151],
          [d * 0.173, 0.236, -0.591, 0.077, 0.129],
          [d * 0.043, 0.061, -0.823, 0.016, 0.044],
        ],
        [0, 1, 0],
      );
      line(g, [d * 0.19, 0.131, -0.598], rail, 0.014, edge);
      for (let j = 0; j < 6; j++) {
        const y = 0.228 - 0.017 * j,
          z = -0.244 - 0.055 * j;
        line(
          g,
          [0.163 * d, y, z],
          [(0.297 - 0.011 * j) * d, y + 0.132, z - 0.026],
          0.029,
          j % 2 ? graphite : alloy,
        );
      }
    }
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
    const r = small ? 0.446 : truck ? 0.544 : sensor ? 0.62 : 0.705,
      h = small ? 0.482 : truck ? 0.389 : sensor ? 0.814 : lance ? 0.573 : 0.656;
    legs(r, h, truck ? 4 : 3, small ? 0.674 : 1);
    const g = group(body, 'Turret', [0, h + 0.062, 0]);
    if (small) {
      sentry(g);
      pin(g, [0, 0.012, 0], 0.068);
      const rail = group(g, 'recoil', [0, 0.093, 0]);
      rod(g, graphite, [0, 0.019, 0], [0, 0.103, 0], 0.078, 0.049, 6);
      for (const s of sides)
        keel(rail, iron, [
          [s * 0.097, -0.04, 0.028, 0.058, 0.064],
          [s * 0.061, 0.021, 0.155, 0.038, 0.058],
          [s * 0.028, 0.003, 0.438, 0.012, 0.021],
        ]);
      group(rail, 'muzzle', [0, 0, 0.439]);
    } else if (sensor) fan(g);
    else if (truck) {
      const boom = group(g, 'cutters', [0, 0, 0.17]);
      for (const s of sides) {
        const bar = group(g, 'blade' + s, [0.142 * s, 0.026, 0]);
        for (let j = 0; j < 5; j++) {
          const toe = [0, 0.029, -0.091 - 0.042 * j];
          const tip = [s * (0.103 + 0.034 * j), 0.23 + 0.091 * j, -0.11 - 0.051 * j];
          keel(bar, j === 0 ? alloy : black, [
            [...toe, 0.036, 0.086],
            [...tip, 0.026, 0.022],
          ]);
          if (j === 4) ball(bar, garnet, tip, 0.014);
        }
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
      for (let q = 0; q < 8; q++) {
        const a = lerp(start, tip, 0.18 + 0.094 * q);
        const b = add(a, [side * 0.15, 0.077 + 0.078 * (1 - q / 8), -0.349 + 0.015 * q]);
        keel(body, q % 3 ? black : graphite, [
          [...a, 0.12, 0.04],
          [...b, 0.039, 0.018],
        ]);
        line(body, add(b, [0, -0.017, 0.095]), b, 0.012, alloy);
      }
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
  // The Array grows along optical baselines. Bearing points carry load
  // down into separate stakes, leaving a clear line through the centre.
  function foundation(r) {
    const hub = kind === 'hq',
      tower = kind === 'lens',
      h = hub ? 0.848 : tower ? 0.202 : 0.354;
    const n = kind === 'beacon' ? 2 : tower ? 4 : kind === 'turret' ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n + (n === 2 ? PI * 0.5 : n === 4 ? PI * 0.25 : PI);
      const foot = group(body, 'buttress' + i, [0, 0, 0], [0, a, 0]);
      if (kind === 'turret') {
        keel(foot, black, [
          [0, 0.312, 0.056, 0.152, 0.112],
          [0, 0.201, 0.216, 0.137, 0.164],
          [0, 0.033, 0.595, 0.057, 0.073],
        ]);
        keel(foot, alloy, [
          [0, 0.312, 0.131, 0.101, 0.024],
          [0, 0.258, 0.227, 0.094, 0.036],
          [0, 0.072, 0.538, 0.024, 0.021],
        ]);
        if (high)
          for (let j = 0; j < 5; j++)
            line(
              foot,
              [-0.041, 0.103 + j * 0.029, 0.448 - j * 0.048],
              [0.041, 0.103 + j * 0.029, 0.448 - j * 0.048],
              0.012,
              paint,
            );
        continue;
      }
      const s = hub ? 1.3 : 0.64;
      keel(foot, black, [
        [0, 0.014, r * 0.974, 0.158 * s, 0.192 * s],
        [0, 0.056 * s, 0.87 * r, 0.218 * s, 0.241 * s],
        [0, h * 0.77, 0.445 * r, 0.122 * s, 0.188 * s],
        [0, h, 0.074 * r, 0.204 * s, 0.119 * s],
      ]);
      for (const d of sides) {
        const b = [d * 0.188 * s, 0.031, r * 0.843],
          joint = [d * 0.151 * s, h * 0.75, r * 0.642],
          top = [d * 0.06 * s, h * 1.05, r * 0.136];
        keel(foot, d < 0 ? alloy : graphite, [
          [...b, 0.043 * s, 0.1 * s],
          [...joint, 0.051 * s, 0.096 * s],
          [...top, 0.023 * s, 0.036 * s],
        ]);
        line(foot, b, add(joint, [0.02 * d * s, 0.015, 0.006]), 0.016 * s, edge);
        line(foot, joint, [0, 0.078 * s, 0.858 * r], 0.022 * s);
        const j = point(0.901 * r, -tau / n, 0.035);
        if (d > 0) line(foot, [0, 0.024, 0.901 * r], j, 0.014 * s, alloy);
      }
      // A laser reference is embedded in each mechanical foot.
      box(foot, paint, [0, 0.103 * s, 0.91 * r], [0.144 * s, 0.047 * s, 0.161 * s], [-0.38, 0, 0], 0.008);
      box(foot, garnet, [0, 0.121 * s, 0.971 * r], [0.041 * s, 0.023 * s, 0.025 * s]);
      if (high)
        for (let j = 0; j < 6; j++)
          box(
            foot,
            alloy,
            [0, 0.081 * s + h * (0.18 + 0.044 * j), r * (0.819 - 0.034 * j)],
            [0.134 * s, 0.018 * s, 0.013 * s],
            [0.38, 0, 0],
          );
      if (hub) {
        for (const sign of sides) {
          const x = sign * 0.157;
          keel(foot, graphite, [
            [x, 0.05, 1.38, 0.107, 0.17],
            [x, 0.49, 1.133, 0.075, 0.21],
            [x, 0.584, 0.743, 0.072, 0.081],
          ]);
          for (let j = 0; j < 3; j++) {
            const start = [x, 0.125, 1.373 - j * 0.053];
            const end = [x, 0.322 + j * 0.054, 1.097 - j * 0.114];
            rod(foot, j === 0 ? edge : black, start, end, 0.023, 0.014, 5);
          }
        }
      }
    }
    disc(body, black, [0, h - 0.059, 0], 0.309 * r, 0.145, 0.273 * r, 6);
    disc(body, alloy, [0, h - 0.051, 0], 0.319 * r, 0.021, 0.312 * r, 6);
    if (kind === 'lens') ring(body, graphite, [0, 0.169, 0], 0.372, 0.036);
  }

  function observatory() {
    foundation(1.602);
    // Segmented off-axis collector. The separated mirrors turn as a
    // single aperture over a three-point bearing. Shorter inner teeth
    // leave the sight line through the suspended phase centre clear.
    bearing(body, 0.874, 0.502);
    const mount = group(body, 'turntable', [0, 1.012, 0]);
    disc(mount, iron, [0, 0.012, 0], 0.347, 0.241, 0.27, 6);
    for (const s of sides) {
      keel(
        mount,
        black,
        [
          [s * 0.228, 0, 0, 0.16, 0.193],
          [s * 0.511, 0.281, -0.02, 0.116, 0.214],
          [s * 0.541, 0.497, 0.028, 0.098, 0.169],
        ],
        [0, 0, 1],
      );
      pin(mount, [s * 0.543, 0.49, 0.032], 0.114);
      line(mount, [s * 0.412, 0.265, -0.021], [s * 0.471, 0.49, 0.053], 0.027, edge);
    }
    const dial = group(mount, 'crest', [0, 0.486, 0.032]);
    const n = 10;
    for (const s of sides) {
      const hub = [s * 0.012, 0.018, 0.029];
      const bend = [s * 0.688, 0.12, -0.113],
        tip = [s * 1.388, 0.399, -0.36];
      keel(
        dial,
        black,
        [
          [...hub, 0.147, 0.177],
          [...bend, 0.141, 0.194],
          [...tip, 0.072, 0.057],
        ],
        [0, 1, 0],
      );
      lattice(dial, hub, tip, [0, 0.073, -0.197], [0, -0.019, -0.081], 9, 0.026, iron);
      for (let j = 0; j < n; j++) {
        const f = (j + 0.42) / n,
          x = s * (0.046 + 1.34 * f);
        const start = [x, 0.01 + 0.396 * f ** 1.34, 0.031 - 0.369 * f];
        const elbow = [x + s * 0.052, start[1] + 0.135 + 0.192 * f, start[2] - 0.033];
        const end = [
          x - s * (0.022 + 0.239 * f ** 5),
          start[1] + 0.129 + 1.497 * f ** 2.76,
          start[2] - 0.144 - 0.108 * f,
        ];
        keel(dial, j % 3 ? black : graphite, [
          [...start, 0.113, 0.153],
          [...elbow, 0.108, 0.142],
          [...end, 0.047, 0.041],
        ]);
        line(
          dial,
          add(elbow, [-s * 0.028, 0.014, 0.047]),
          add(end, [-s * 0.012, -0.017, 0.011]),
          0.013,
          alloy,
        );
        if (j % 4 === 2) box(dial, garnet, end, [0.032, 0.05, 0.044]);
        if (high) {
          line(dial, add(elbow, [0, 0.032, 0.051]), add(elbow, [0, 0.141, 0.035]), 0.031, paint);
          for (let k = 0; k < 3; k++)
            line(
              dial,
              add(elbow, [-0.039, 0.046 * k, 0.071]),
              add(elbow, [0.038, 0.046 * k, 0.071]),
              0.008,
              edge,
            );
        }
      }
      line(dial, hub, [0, 0.67, 0.169], 0.034, alloy);
      line(dial, bend, [0, 0.67, 0.169], 0.013, black);
    }
    // Segments on the inside of the gimbal measure the same aperture
    // from two baselines. The central pupil has a fixed physical support.
    for (const s of sides) {
      const tip = [0.396 * s, 0.721, 0.034];
      keel(
        dial,
        graphite,
        [
          [s * 0.645, 0.117, -0.099, 0.119, 0.183],
          [s * 0.568, 0.456, -0.045, 0.116, 0.117],
          [...tip, 0.073, 0.099],
        ],
        [0, 0, 1],
      );
      line(dial, tip, [0, 0.714, 0.046], 0.072, black);
    }
    const eye = group(dial, 'pupil', [0, 0.724, 0.066]);
    ring(eye, black, [0, 0, 0.014], 0.423, 0.043, [0, 0, 0]);
    ring(eye, iron, [0, 0, 0.039], 0.376, 0.018, [0, 0, 0]);
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24;
      const pos = (r, t, z) => [r * Math.sin(t), r * Math.cos(t), z];
      const b = pos(0.431, a, 0.033),
        c = pos(0.278, a + 0.34, 0.106);
      keel(
        eye,
        i % 6 ? graphite : paint,
        [
          [...b, 0.129, 0.055],
          [...c, 0.066, 0.083],
        ],
        [0, 0, 1],
      );
      if (i % 3 === 0) line(eye, c, pos(0.201, a + 0.31, 0.131), 0.017, garnet);
    }
    lens(eye, [0, 0, 0.102], 0.259);
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3 + PI;
      const mount = point(1.066, a, 0.781);
      line(body, [0, 0.76, 0], mount, 0.111, black);
      line(body, point(1.349, a, 0.207), mount, 0.076, alloy);
      line(body, point(0.765, a, 0.489), mount, 0.041, graphite);
    }
    const optic = group(body, 'Turret', [0, 0.781, 0]);
    ring(optic, graphite, [0, 0, 0], 1.086, 0.049);
    for (const side of sides) {
      beam(optic, iron, [side * 0.239, 0, 1.049], [side * 0.091, 0.145, 1.257], 0.096, 0.067);
      keel(optic, black, [
        [side * 0.503, -0.027, 0.951, 0.046, 0.075],
        [side * 0.213, 0.024, 1.149, 0.166, 0.174],
        [side * 0.134, 0.153, 1.399, 0.084, 0.067],
      ]);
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
      // A folded counterweight, inboard of each spindle, braces the
      // travelling head. Two guide knives key into the upper frame.
      const foot = [0, 0.182, 0],
        crown = [0, 1.449, -0.32];
      keel(leg, black, [
        [0, 0.121, -0.589, 0.139, 0.117],
        [0, 0.162, -0.226, 0.532, 0.315],
        [0, 0.177, 0.162, 0.45, 0.316],
        [0, 0.145, 0.272, 0.185, 0.261],
      ]);
      for (const s of sides) {
        keel(leg, graphite, [
          [s * 0.22, 0.048, 0.172, 0.081, 0.09],
          [s * 0.249, 0.307, 0.086, 0.107, 0.256],
          [s * 0.159, 0.74, -0.082, 0.06, 0.129],
          [s * 0.123, 1.708, -0.262, 0.027, 0.061],
        ]);
        line(leg, [s * 0.245, 0.215, 0.112], [s * 0.179, 0.565, 0.046], 0.041, paint);
        line(leg, [s * 0.173, 0.755, -0.017], [s * 0.124, 1.711, -0.227], 0.012, edge);
      }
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
      disc(mast, graphite, [0, 0.02, 0], 0.12, 0.06, 0.03, 5);
      for (const s of sides) {
        const foot = [s * 0.423, -0.31, 0],
          knee = [s * 0.288, 0.313, -0.03],
          tip = [s * 0.099, 1.387, -0.134];
        keel(
          mast,
          black,
          [
            [...foot, 0.124, 0.08],
            [...knee, 0.176, 0.121],
            [...tip, 0.024, 0.028],
          ],
          [0, 0, 1],
        );
        lattice(mast, foot, knee, [0, 0, 0.111], [0, 0, 0.136], 6, 0.021);
        line(mast, knee, [0, 0.619, 0.011], 0.037, alloy);
        line(mast, knee, tip, 0.021, edge);
        line(mast, [s * 0.276, 0.423, 0.038], [s * 0.216, 0.749, 0.005], 0.048, paint);
        box(mast, garnet, tip, [0.021, 0.046, 0.025]);
      }
      const transit = group(mast, 'turntable', [0, 0.617, 0]);
      keel(transit, graphite, [
        [0, -0.376, 0, 0.019, 0.021],
        [0, 0.002, 0, 0.164, 0.123],
        [0, 0.448, 0, 0.024, 0.017],
      ]);
      lens(transit, [0, 0.011, 0.044], 0.113);
      for (const s of sides) rod(mast, alloy, [s * 0.261, 0.681, -0.064], [0, 1.062, 0], 0.009, 0.006, 5);
    } else if (kind === 'prism') {
      const rotor = group(mast, 'turntable', [0, 0.332, 0]);
      ring(rotor, graphite, [0, 0.093, 0], 0.289, 0.019);
      for (let i = 0; i < 3; i++) {
        const a = ((i + 0.5) * tau) / 3;
        const p = point(0.288, a, 0.093),
          q = point(0.505, a + 0.77, 0.528);
        keel(
          rotor,
          graphite,
          [
            [...p, 0.132, 0.061],
            [...q, 0.026, 0.022],
          ],
          [0, 1, 0],
        );
        line(rotor, [0, 0.043, 0], p, 0.014, edge);
      }
      rod(mast, black, [0, 0, 0], [0, 0.346, 0], 0.092, 0.028, 5);
      for (let i = 0; i < 3; i++) {
        const a = (i * tau) / 3;
        const mirror = group(rotor, 'mirror' + i, [0, 0, 0], [0, a, 0.265, 'YXZ']);
        keel(mirror, black, [
          [0, -0.061, 0.064, 0.051, 0.079],
          [0, 0.192, 0.388, 0.346, 0.114],
          [0, 0.532, 0.523, 0.116, 0.033],
        ]);
        for (const s of sides) {
          const x = 0.158 * s;
          line(mirror, [0, 0, 0.065], [x, 0.217, 0.378], 0.028, graphite);
          line(mirror, [x, 0.217, 0.378], [x * 0.27, 0.529, 0.532], 0.018, edge);
          line(mirror, [x, 0.217, 0.378], [x * 0.644, 0.378, 0.452], 0.03, paint);
        }
        for (let j = 0; j < 7; j++) {
          const f = j / 6;
          const end = [
            (f - 0.5) * 0.237,
            0.549 + 0.181 * Math.sin(f * PI),
            0.487 + 0.061 * Math.sin(f * PI),
          ];
          beam(mirror, j % 2 ? alloy : graphite, [(f - 0.5) * 0.278, 0.189, 0.332], end, 0.031, 0.056);
          if (j === 3) ball(mirror, garnet, end, 0.023);
        }
        line(mirror, [0, 0, 0.09], [0, 0.192, 0.388], 0.052, iron);
      }
      lens(rotor, [0, 0.054, 0.062], 0.116);
    } else {
      const turret = group(mast, 'recoil', [0, 0.27, 0]);
      pin(mast, [0, 0.27, 0], 0.155);
      for (const s of sides) {
        const x = s * 0.26;
        keel(
          mast,
          black,
          [
            [s * 0.091, -0.096, 0.046, 0.116, 0.132],
            [x, 0.113, 0.053, 0.069, 0.218],
            [s * 0.132, 0.273, 0, 0.087, 0.151],
          ],
          [0, 0, 1],
        );
        const root = [s * 0.127, 0.032, -0.301],
          knee = [x, 0.097, 0.071],
          tip = [s * 0.116, 0.043, 0.614];
        keel(turret, graphite, [
          [...root, 0.048, 0.048],
          [...knee, 0.15, 0.178],
          [...tip, 0.039, 0.043],
        ]);
        line(turret, add(knee, [0, 0.08, 0]), tip, 0.024, edge);
        line(turret, knee, root, 0.051, paint);
        for (let j = 0; j < 6; j++) {
          const v = lerp(knee, tip, 0.113 * j);
          const end = add(v, [s * (0.128 - 0.021 * j), 0.23 - 0.033 * j, -0.198]);
          keel(turret, j % 2 ? black : graphite, [
            [...v, 0.072, 0.05],
            [...end, 0.029, 0.018],
          ]);
        }
        box(turret, garnet, tip, [0.028, 0.019, 0.043]);
      }
      lens(turret, [0, 0.088, 0.163], 0.106);
      group(turret, 'muzzle', [0, 0.088, 0.615]);
    }
  }
  if (['tripod', 'halo', 'veil', 'matrix'].includes(kind)) instrument(kind, c, { lens, lattice, pin });
  else if (['dart', 'fuse', 'weaver', 'obelisk'].includes(kind))
    refraction(kind, c, { legs, pin, lens, lattice, bearing });
  else if (['driver', 'kite', 'ring'].includes(kind))
    interferometry(kind, c, { legs, pin, lens, lattice, bearing, foundation });
  else if (['needle', 'arc', 'lens'].includes(kind))
    optics(kind, c, { legs, lens, pin, lattice, foundation });
  else if (kind === 'drone') relay();
  else if (kind === 'hq') observatory();
  else if (kind === 'factory') gantry();
  else if (['turret', 'prism', 'beacon'].includes(kind)) post();
  else walker();
  return c.finish();
}
