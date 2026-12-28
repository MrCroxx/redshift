import * as T from 'three';
import { black, iron, edge, voids, copper, gold, sides, tau } from './craft.js';

const armour = [0x383339, 0.71, 0.48],
  carbon = [0x1c1b20, 0.49, 0.64],
  bronze = [0x83613f, 0.73, 0.39];
const crossSection = [
  [-0.63, -1],
  [0.63, -1],
  [1, -0.44],
  [1, 0.31],
  [0.56, 1],
  [-0.56, 1],
  [-1, 0.31],
  [-1, -0.44],
];
// Cast plates have a shallow bevel, an offset spine and a swept cut at
// each end. The two cap fans and side faces use separate flat normals.
function strake(c, g, m, sections) {
  const out = [];
  const cut = ([x, y, z, w, h, rake = 0]) =>
    crossSection.map(([u, v]) => [x + u * w, y + v * h, z + v * rake]);
  let a = cut(sections[0]);
  for (let j = 1; j < 7; j++) out.push(...a[0], ...a[j + 1], ...a[j]);
  for (const section of sections.slice(1)) {
    const b = cut(section);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      out.push(...a[i], ...a[j], ...b[i], ...b[i], ...a[j], ...b[j]);
    }
    a = b;
  }
  for (let j = 1; j < 7; j++) out.push(...a[0], ...a[j], ...a[j + 1]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(out, 3));
  geometry.computeVertexNormals();
  c.mesh(g, geometry, m);
}

// Low, split-track AA carriage. Stationary cheeks support the shoulder
// trunnions. The two suspended magazines run on independent recoil slides.
export function flak(c, high) {
  const { body, paint, light, group, rod, box, disc, ring, beam, tube, ball } = c;
  const plate = (g, m, ...sections) => strake(c, g, m, sections);
  const axle = (g, m, s, x, y, z, d, r, r2 = r) =>
    rod(g, m, [s * x, y, z], [s * (x + d), y, z], r, r2, high ? 16 : 8);
  plate(
    body,
    black,
    [0, 0.196, -0.543, 0.297, 0.105, 0.06],
    [0, 0.205, -0.28, 0.45, 0.16],
    [0, 0.212, 0.337, 0.444, 0.161],
    [0, 0.194, 0.604, 0.172, 0.086, -0.044],
  );
  plate(
    body,
    armour,
    [0, 0.323, -0.517, 0.278, 0.096, 0.067],
    [0, 0.329, -0.286, 0.373, 0.12],
    [0, 0.33, 0.149, 0.347, 0.116],
    [0, 0.255, 0.622, 0.096, 0.058, -0.036],
  );
  plate(body, carbon, [0, 0.341, 0.255, 0.147, 0.077], [0, 0.305, 0.57, 0.08, 0.051, -0.016]);
  plate(body, bronze, [0, 0.412, 0.263, 0.031, 0.022], [0, 0.34, 0.608, 0.008, 0.014]);
  for (const s of sides) {
    const x = 0.395 * s;
    // Exposed return rollers, scalloped track skirts and intake slots.
    plate(
      body,
      carbon,
      [x, 0.145, -0.546, 0.079, 0.078, 0.033],
      [x, 0.146, -0.36, 0.114, 0.134],
      [x, 0.146, 0.37, 0.114, 0.134],
      [x, 0.146, 0.556, 0.077, 0.072, -0.035],
    );
    for (let i = -2; i <= 2; i++) {
      const z = 0.209 * i;
      axle(body, voids, s, 0.313, 0.145, z, 0.18, 0.133);
      axle(body, iron, s, 0.489, 0.145, z, 0.023, 0.101, 0.086);
      axle(body, i % 2 ? armour : bronze, s, 0.511, 0.145, z, 0.014, 0.052, 0.038);
      if (high) axle(body, black, s, 0.523, 0.145, z, 0.009, 0.027);
    }
    if (high) {
      for (let i = -9; i <= 9; i++) box(body, black, [x, 0.026, 0.05 * i], [0.217, 0.036, 0.036]);
      for (const d of sides)
        for (let i = -2; i <= 2; i++) {
          const t = i * 0.48;
          box(
            body,
            iron,
            [x, 0.143 + 0.126 * Math.sin(t), d * (0.423 + 0.126 * Math.cos(t))],
            [0.216, 0.041, 0.035],
            [-t * d, 0, 0],
          );
        }
    }
    for (const j of sides) {
      const tail = j < 0;
      const z = tail ? -0.535 : 0.015;
      plate(
        body,
        tail ? armour : iron,
        [s * (tail ? 0.351 : 0.411), 0.261, z, tail ? 0.098 : 0.132, 0.084, 0.032],
        [s * 0.42, 0.3, z + 0.14, 0.152, 0.112],
        [s * 0.425, 0.277, z + 0.35, 0.143, 0.083],
        [s * (tail ? 0.42 : 0.355), 0.212, z + 0.506, tail ? 0.127 : 0.093, 0.064, -0.063],
      );
      plate(
        body,
        tail ? black : paint,
        [s * 0.462, 0.376, z + 0.088, 0.063, 0.034],
        [s * 0.452, 0.402, z + 0.153, 0.088, 0.046],
        [s * 0.394, 0.291, z + 0.46, 0.024, 0.018, -0.019],
      );
      if (high) {
        for (let i = 0; i < 5; i++) {
          const v = z + 0.105 + i * 0.058;
          // A row of staggered return vents breaks up the track armour.
          const y = 0.443 - 0.009 * i;
          const x = s * (0.456 - 0.012 * i);
          box(body, carbon, [x, y, v], [0.102, 0.018, 0.036], [0.197, 0.11 * s, 0]);
          box(
            body,
            i === 1 && !tail ? bronze : iron,
            [x, y + 0.012, v - 0.009],
            [0.081, 0.014, 0.01],
            [0.197, 0.11 * s, 0],
          );
          box(
            body,
            i === 3 && !tail ? bronze : carbon,
            [s * 0.561, 0.25 - i * 0.008, v],
            [0.02, 0.105, 0.027],
            [0.48, 0, 0.23 * s],
          );
        }
        beam(body, edge, [s * 0.53, 0.31, z + 0.076], [s * 0.507, 0.256, z + 0.39], 0.011, 0.018);
      }
    }
    plate(
      body,
      carbon,
      [s * 0.18, 0.37, 0.236, 0.06, 0.047],
      [s * 0.196, 0.305, 0.521, 0.065, 0.041, -0.032],
    );
    beam(body, light, [s * 0.14, 0.318, 0.519], [s * 0.245, 0.305, 0.502], 0.024, 0.027);
    if (high) {
      for (let i = 0; i < 6; i++)
        box(
          body,
          i === 4 ? copper : black,
          [s * 0.177, 0.404 - i * 0.013, 0.294 + 0.031 * i],
          [0.091, 0.023, 0.015],
          [0.35, 0.17 * s, 0],
        );
      rod(body, edge, [s * 0.178, 0.192, 0.596], [s * 0.292, 0.21, 0.481], 0.014);
      tube(
        body,
        black,
        [
          [s * 0.365, 0.265, -0.425],
          [s * 0.302, 0.21, -0.578],
          [s * 0.119, 0.203, -0.508],
        ],
        0.026,
      );
    }
  }
  disc(body, carbon, [0, 0.414, -0.044], 0.328, 0.078, 0.304, 18);
  disc(body, bronze, [0, 0.447, -0.044], 0.28, 0.032, 0.297, 18);
  const turret = group(body, 'Turret', [0, 0.465, -0.044]);
  disc(turret, black, [0, 0.018, 0], 0.303, 0.059, 0.262, 16);
  plate(
    turret,
    iron,
    [0, 0.135, -0.395, 0.123, 0.081, 0.033],
    [0, 0.152, -0.219, 0.217, 0.121],
    [0, 0.119, 0.204, 0.154, 0.068],
    [0, 0.086, 0.317, 0.091, 0.041],
  );
  const mount = group(turret, 'recoil', [0, 0.195, 0], [-0.13, 0, 0]);
  for (const s of sides) {
    const x = s * 0.274;
    // Armour follows the elevation joint, leaving both rotary clusters
    // exposed. The ridges return into the breech behind each magazine.
    c.keel(mount, armour, [
      [s * 0.426, 0.022, 0.183, 0.056, 0.065],
      [s * 0.441, 0.123, -0.031, 0.079, 0.127],
      [s * 0.376, 0.198, -0.211, 0.071, 0.111],
      [s * 0.237, 0.214, -0.467, 0.051, 0.052],
    ]);
    beam(mount, paint, [s * 0.449, 0.173, -0.06], [s * 0.321, 0.253, -0.306], 0.041, 0.023);
    beam(mount, edge, [s * 0.312, 0.249, -0.302], [s * 0.251, 0.235, -0.463], 0.028);
    axle(turret, black, s, 0.086, 0.195, 0, 0.271, 0.116);
    axle(mount, iron, s, 0.342, 0, 0, 0.108, 0.168, 0.121);
    axle(mount, bronze, s, 0.448, 0, 0, 0.026, 0.092, 0.072);
    axle(mount, black, s, 0.471, 0, 0, 0.012, 0.064, 0.064);
    axle(mount, edge, s, 0.482, 0, 0, 0.011, 0.029, 0.022);
    const arm = group(mount, 'cassette' + s, [x, 0.023, 0], [0, 0, -s * 0.19, 'YXZ']);
    // A canted armoured hood and external fluted spine protect each drum.
    plate(
      arm,
      carbon,
      [0, 0.021, -0.391, 0.117, 0.092, 0.044],
      [0, 0.032, -0.197, 0.166, 0.171],
      [0, 0.002, 0.186, 0.13, 0.12, -0.03],
    );
    plate(
      arm,
      armour,
      [0.014 * s, 0.057, -0.396, 0.128, 0.125, 0.048],
      [0.017 * s, 0.075, -0.183, 0.169, 0.17],
      [-0.006 * s, 0.056, 0.059, 0.147, 0.127],
      [-0.019 * s, 0.043, 0.283, 0.088, 0.083, -0.056],
    );
    plate(
      arm,
      paint,
      [s * 0.111, 0.105, -0.391, 0.039, 0.035],
      [s * 0.115, 0.153, -0.246, 0.058, 0.071],
      [s * 0.104, 0.098, 0.111, 0.045, 0.043],
      [s * 0.059, 0.056, 0.346, 0.018, 0.021],
    );
    plate(
      arm,
      iron,
      [-s * 0.041, 0.182, -0.487, 0.025, 0.021],
      [0, 0.223, -0.183, 0.05, 0.034],
      [0, 0.161, 0.057, 0.041, 0.021],
      [0, 0.124, 0.247, 0.019, 0.013],
    );
    beam(arm, edge, [-0.04 * s, 0.204, -0.47], [0, 0.258, -0.19], 0.012, 0.012);
    beam(arm, bronze, [s * 0.092, 0.201, -0.186], [s * 0.044, 0.127, 0.259], 0.015, 0.019);
    if (high) {
      for (const t of sides) {
        beam(arm, bronze, [0.026 * t, 0.266, -0.19], [0.019 * t, 0.14, 0.246], 0.012, 0.013);
        beam(arm, black, [0.033 * t, 0.251, -0.16], [0.027 * t, 0.163, 0.155], 0.013, 0.017);
      }
      for (let i = 0; i < 4; i++) {
        const z = 0.02 + i * 0.041;
        box(
          arm,
          i === 1 ? light : edge,
          [0.073 * s, 0.196 - 0.01 * i, z],
          [0.032, 0.011, 0.013],
          [0.22, 0, -s * 0.18],
        );
      }
    }
    // A cutaway in the cowl reveals the heat exchanger and charged cells.
    if (high) {
      for (let i = 0; i < 8; i++) {
        const z = -0.329 + 0.045 * i;
        box(
          arm,
          black,
          [-0.061 * s, 0.254 - 0.012 * Math.abs(i - 3), z],
          [0.107, 0.034, 0.029],
          [0.29, 0.11 * s, 0],
        );
        box(
          arm,
          i === 4 || i === 5 ? light : bronze,
          [-0.062 * s, 0.27 - 0.012 * Math.abs(i - 3), z],
          [0.066, 0.011, 0.009],
          [0.29, 0.11 * s, 0],
        );
        if (i < 6)
          rod(
            arm,
            iron,
            [s * 0.153, 0.155 - 0.009 * i, z],
            [s * 0.172, 0.158 - 0.009 * i, z],
            0.014,
            0.008,
            6,
          );
      }
      for (const k of sides)
        tube(
          arm,
          k === s ? copper : carbon,
          [
            [k * 0.103, 0.032, -0.278],
            [k * 0.144, 0.095, -0.395],
            [k * 0.108, 0.13, -0.44],
            [k * 0.049, 0.173, -0.343],
          ],
          0.014,
          0.011,
        );
    }
    rod(arm, voids, [0, 0.01, 0.02], [0, 0.01, 0.258], 0.158, 0.135, 10);
    // Four hollow, recessed bores per side. Each forward face ends at
    // the corresponding socket, including the staggered outer barrels.
    for (const u of sides)
      for (const v of sides) {
        const rank = +(u > 0) + 2 * +(v > 0),
          id = +(s > 0) + rank * 2;
        // The lower ports clear the far corner of either track skirt, even
        // when the suspension is pitched forward on a ridge.
        const z = (s === u ? 0.698 : 0.736) + (v > 0 ? 0.012 : 0);
        const pt = (d) => [u * 0.059, 0.01 + v * 0.059, d];
        rod(arm, iron, pt(0.201), pt(0.393), 0.062, 0.044, 8);
        rod(arm, carbon, pt(0.36), pt(z - 0.02), 0.046, 0.041, 8);
        rod(arm, armour, pt(z - 0.122), pt(z - 0.026), 0.059, 0.054, 8);
        rod(arm, voids, pt(z - 0.036), pt(z - 0.018), 0.049, 0.045, 8);
        ring(arm, edge, pt(z - 0.009), 0.042, 0.009, [0, 0, 0], tau, 8);
        if (high) {
          for (let i = 0; i < 4; i++)
            ring(arm, i === 1 ? bronze : black, pt(0.272 + 0.024 * i), 0.057, 0.007, [0, 0, 0], tau, 8);
          ring(arm, bronze, pt(z - 0.102), 0.055, 0.006, [0, 0, 0], tau, 8);
          ring(arm, black, pt(z - 0.048), 0.053, 0.005, [0, 0, 0], tau, 8);
        }
        group(arm, 'port' + id, pt(z));
      }
    for (const z of [0.241, 0.463]) {
      ring(arm, z < 0.3 ? iron : black, [0, 0.01, z], 0.139, 0.018, [0, 0, 0], tau, 12);
      if (high) ring(arm, bronze, [0, 0.01, z + 0.013], 0.138, 0.006, [0, 0, 0], tau, 12);
    }
    for (const u of sides)
      beam(arm, iron, [u * 0.094, 0.117, 0.167], [u * 0.074, 0.114, 0.47], 0.016, 0.021);
    tube(
      turret,
      black,
      [
        [s * 0.107, 0.108, -0.041],
        [s * 0.211, 0.091, -0.375],
        [s * 0.391, 0.163, -0.395],
        [s * 0.372, 0.19, -0.133],
      ],
      0.026,
      0.02,
    );
  }
  // Stabilized optical director in the gap between the two banks.
  const tracker = group(turret, 'turntable', [0, 0.31, -0.16]);
  disc(tracker, carbon, [0, 0, 0], 0.111, 0.107, 0.076, 10);
  plate(
    tracker,
    iron,
    [0, 0.097, -0.173, 0.035, 0.047],
    [0, 0.109, -0.044, 0.098, 0.081],
    [0, 0.083, 0.123, 0.085, 0.052],
  );
  box(tracker, black, [0, 0.078, 0.122], [0.142, 0.063, 0.019]);
  box(tracker, light, [0, 0.078, 0.133], [0.116, 0.015, 0.012]);
  ball(tracker, gold, [0, 0.099, 0.137], [0.029, 0.026, 0.016]);
  for (const s of sides) {
    rod(turret, black, [s * 0.09, 0.157, -0.288], [s * 0.107, 0.495, -0.383], 0.015, 0.005, 6);
    if (high) rod(turret, copper, [s * 0.09, 0.157, -0.288], [s * 0.101, 0.29, -0.328], 0.022, 0.014);
  }
}
