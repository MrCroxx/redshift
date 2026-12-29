import { PI, tau, point, sides, black, voids, iron, copper, edge, gold, add } from './craft.js';

const gunmetal = [0x333439, 0.74, 0.38],
  facing = [0x625e55, 0.57, 0.56],
  refractory = [0xaf9982, 0.43, 0.61],
  lens = [0x1e3234, 0.68, 0.19],
  fabric = [0x252024, 0.081, 0.907],
  leather = [0x472b24, 0.19, 0.75];
const zAxis = [0, 0, 1],
  front = [0, 0, 0];
export function convoy(k, c, parts) {
  const { wheel, tracks, vent, hub, optic } = parts;
  const { body: g, high, group, box, disc, ring, beam, rod, keel, ball, tube, paint, light } = c;
  const ram = k === 'ram',
    shop = k === 'tender';
  if (k === 'marksman') {
    marksman(c, optic);
    return;
  }
  // Underbody, sloped cheeks, a narrow service well and raised sponsons.
  const x0 = shop ? 0.368 : ram ? 0.488 : 0.42;
  const w = shop ? 0.827 : 1.025;
  const h = ram ? 0.355 : 0.304;
  keel(g, black, [
    [0, 0.19, -0.692, w * 0.881, 0.212],
    [0, 0.219, -0.327, w, 0.296],
    [0, 0.211, 0.546, w * 0.919, 0.243],
    [0, 0.252, 0.691, w * 0.669, 0.099],
  ]);
  keel(g, gunmetal, [
    [0, h, -0.673, w * 0.821, 0.158],
    [0, h + 0.016, -0.379, w, 0.256],
    [0, h, 0.279, w * 0.859, 0.291],
    [0, h - 0.049, 0.643, w * 0.866, 0.162],
    [0, h - 0.112, 0.806, w * 0.633, 0.061],
  ]);
  for (const s of sides) {
    const x = x0 * s;
    if (ram) {
      tracks(x, s);
      for (let i = 0; i < 6; i++) {
        const z = (i - 2.5) * 0.207;
        const part = high ? group(g, 'bogie' + s + '_' + i, [x, 0.172, z]) : g;
        wheel(part, ...(high ? [0, 0, 0] : [x, 0.172, z]), 0.117, 0.232, s);
      }
      keel(g, black, [
        [x, 0.284, -0.669, 0.324, 0.216],
        [x, 0.376, -0.097, 0.378, 0.219],
        [x, 0.358, 0.549, 0.388, 0.264],
        [x, 0.295, 0.799, 0.313, 0.094],
      ]);
      for (let i = 0; i < 4; i++) {
        const z = -0.64 + 0.361 * i,
          y = i === 3 ? 0.549 : 0.515;
        keel(g, i === 2 ? paint : i === 1 ? iron : facing, [
          [x, y - 0.013, z, 0.364, 0.115],
          [x, y + 0.031, z + 0.096, 0.39, 0.105],
          [x, y, z + 0.304, 0.379, 0.096],
          [x, y - (i === 3 ? 0.173 : 0.037), z + 0.364, 0.316, 0.062],
        ]);
        if (high)
          for (const d of sides) {
            box(g, black, [x + d * 0.097, y + 0.082, z + 0.1], [0.069, 0.024, 0.024]);
            disc(g, edge, [x + d * 0.097, y + 0.092, z + 0.1], 0.011, 0.013, 0.011, 6);
          }
      }
      // Raked, replaceable ramming teeth. Slots leave light through the bow.
      for (let j = 0; j < 3; j++) {
        const x = s * (0.107 + 0.21 * j);
        keel(g, j === 0 ? paint : iron, [
          [x, 0.419, 0.542, 0.2, 0.181],
          [x, 0.348, 0.745, 0.209, 0.135],
          [x, 0.141, 0.856 - j * 0.043, 0.191, 0.094],
          [x, 0.063, 0.901 - j * 0.034, 0.183, 0.048],
        ]);
        beam(
          g,
          edge,
          [x - 0.082, 0.076, 0.898 - j * 0.034],
          [x + 0.082, 0.076, 0.898 - j * 0.034],
          0.023,
          0.071,
        );
        beam(g, black, [x, 0.333, 0.779], [x, 0.156, 0.892 - j * 0.04], 0.063, 0.048);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const z = (i - 1) * (shop ? 0.444 : 0.476);
        const axle = high ? group(g, 'axle' + s + '_' + i, [x, 0.184, z]) : g;
        wheel(axle, ...(high ? [0, 0, 0] : [x, 0.184, z]), 0.173, shop ? 0.16 : 0.231, s);
        box(g, black, [x, 0.288, z], [0.261, 0.142, 0.222], [0.17, 0, 0], 0.019);
      }
      keel(g, shop ? iron : gunmetal, [
        [x, 0.363, -0.675, 0.268, 0.188],
        [x, 0.393, -0.262, 0.319, 0.212],
        [x, 0.381, 0.519, 0.302, 0.176],
        [x, 0.294, 0.74, 0.227, 0.088],
      ]);
      for (let i = 0; i < 3; i++) {
        const z = -0.614 + i * 0.414;
        keel(g, i === 2 ? paint : i === 1 ? facing : iron, [
          [x, 0.481, z, 0.276, 0.072],
          [x, 0.518, z + 0.097, 0.323, 0.065],
          [x, 0.434, z + 0.401, 0.291, 0.042],
        ]);
        if (i !== 2 && high) vent(g, x, 0.54, z + 0.106, 0.172, 3);
      }
    }
    optic(g, [s * (shop ? 0.322 : 0.371), ram ? 0.406 : 0.357, 0.687], 0.047);
    vent(g, x * 0.283, h + 0.134, -0.488, 0.167, 4);
    box(g, voids, [s * 0.167, h - 0.013, 0.715], [0.215, 0.052, 0.039], [-0.525, 0, 0]);
    box(g, light, [s * 0.178, h - 0.01, 0.735], [0.166, 0.018, 0.011]);
    if (high) {
      tube(
        g,
        copper,
        [
          [x, 0.316, -0.588],
          [x, 0.211, -0.713],
          [x * 0.51, 0.167, -0.696],
          [x * 0.505, 0.291, -0.619],
        ],
        0.016,
      );
      for (let j = 0; j < 4; j++) {
        box(
          g,
          j === 1 ? refractory : iron,
          [x * 0.251, 0.13 + j * 0.041, 0.748 - j * 0.008],
          [0.192, 0.018, 0.067],
        );
      }
    }
  }
  if (shop) {
    // The folded boom reaches a local repair point. There is no remote
    // repair beam or second turret hidden in the truck.
    keel(g, paint, [
      [0, 0.472, 0.091, 0.555, 0.221],
      [0, 0.547, 0.293, 0.592, 0.294],
      [0, 0.505, 0.527, 0.572, 0.209],
      [0, 0.36, 0.71, 0.377, 0.112],
    ]);
    keel(g, lens, [
      [0, 0.628, 0.381, 0.501, 0.081],
      [0, 0.52, 0.542, 0.48, 0.066],
      [0, 0.482, 0.563, 0.394, 0.039],
    ]);
    beam(g, iron, [0, 0.678, 0.377], [0, 0.494, 0.57], 0.027);
    for (const s of sides) {
      beam(g, facing, [s * 0.244, 0.654, 0.344], [s * 0.246, 0.484, 0.568], 0.045);
      rod(g, black, [s * 0.244, 0.551, 0.216], [s * 0.216, 0.755, 0.214], 0.086, 0.062);
      box(g, gold, [s * 0.216, 0.775, 0.213], [0.093, 0.046, 0.061]);
      const x = s * 0.24;
      for (let j = 0; j < 2; j++) {
        rod(g, black, [x, 0.513 + j * 0.115, -0.622], [x, 0.51 + j * 0.115, -0.064], 0.093);
        rod(
          g,
          j === 0 ? copper : refractory,
          [x, 0.506 + j * 0.115, -0.538],
          [x, 0.509 + j * 0.115, -0.233],
          0.092,
          0.094,
          12,
        );
      }
    }
    hub(g, 0.498, 0.232);
    const bed = group(g, 'davit', [0, 0.621, -0.238]);
    disc(bed, iron, [0, 0.019, 0], 0.169, 0.128, 0.144);
    for (const s of sides) rod(bed, paint, [s * 0.07, 0.044, 0], [s * 0.1, 0.152, -0.064], 0.069, 0.051);
    const first = group(bed, 'boom', [0, 0.141, -0.067]);
    keel(first, paint, [
      [0, 0, 0.036, 0.156, 0.134],
      [0, 0.074, -0.218, 0.229, 0.164],
      [0, 0.284, -0.436, 0.193, 0.169],
    ]);
    const joint = group(first, 'reach', [0, 0.268, -0.435]);
    rod(joint, black, [-0.139, 0, 0], [0.139, 0, 0], 0.078);
    keel(joint, facing, [
      [0, 0, 0, 0.128, 0.121],
      [0, 0.065, 0.233, 0.163, 0.102],
      [0, -0.036, 0.79, 0.112, 0.09],
    ]);
    for (const s of sides) {
      rod(first, copper, [s * 0.09, 0.091, 0.011], [s * 0.106, 0.303, -0.428], 0.026, 0.017);
      tube(
        joint,
        black,
        [
          [s * 0.046, 0.038, -0.026],
          [s * 0.066, 0.139, 0.083],
          [s * 0.082, 0.106, 0.19],
          [s * 0.063, 0.054, 0.591],
        ],
        0.014,
      );
      const finger = group(joint, 'pinch' + s, [s * 0.034, -0.025, 0.739]);
      keel(finger, iron, [
        [0, 0, 0, 0.081, 0.092],
        [s * 0.056, -0.084, 0.052, 0.062, 0.079],
        [s * 0.03, -0.186, 0.071, 0.025, 0.023],
      ]);
      box(finger, gold, [s * 0.036, -0.133, 0.059], [0.022, 0.043, 0.043]);
    }
    return;
  }
  hub(g, h + 0.127, ram ? 0.392 : 0.323);
  const t = group(g, 'Turret', [0, h + (ram ? 0.419 : 0.346), 0]);
  t.userData.lift = ram ? { slope: 0.032, stroke: 0.39 } : { slope: 0.129, stroke: 0.159 };
  const r = group(t, 'recoil', [0, 0, 0], ram ? front : [-0.428, 0, 0]);
  disc(t, black, [0, -0.137, 0], 0.276, 0.171, 0.298);
  for (const s of sides) {
    rod(t, iron, [s * 0.179, 0, 0], [s * 0.406, 0, 0], 0.156, 0.101);
    rod(t, paint, [s * 0.36, 0, 0], [s * 0.413, 0, 0], 0.105, 0.094);
    rod(t, copper, [s * 0.409, 0, 0], [s * 0.427, 0, 0], 0.059, 0.047);
  }
  if (ram) {
    // A broad rectangular breech leads to a three-sided, slotted mouth.
    // The short gun leaves enough room for the sacrificial glacis to lead.
    keel(r, black, [
      [0, 0, -0.519, 0.39, 0.183],
      [0, 0.018, -0.286, 0.609, 0.323],
      [0, 0, 0.042, 0.628, 0.312],
      [0, 0, 0.362, 0.387, 0.276],
    ]);
    for (const s of sides) {
      keel(r, paint, [
        [s * 0.187, 0.041, -0.473, 0.215, 0.137],
        [s * 0.259, 0.093, -0.23, 0.246, 0.226],
        [s * 0.246, 0.083, 0.163, 0.255, 0.208],
        [s * 0.18, 0.04, 0.336, 0.127, 0.141],
      ]);
      keel(r, iron, [
        [s * 0.154, 0, 0.135, 0.211, 0.223],
        [s * 0.182, 0, 0.319, 0.145, 0.238],
        [s * 0.273, 0, 0.621, 0.084, 0.151],
        [s * 0.259, 0, 0.712, 0.056, 0.109],
      ]);
      beam(r, edge, [s * 0.172, 0.124, 0.226], [s * 0.255, 0.077, 0.677], 0.021, 0.022);
      beam(r, light, [s * 0.181, -0.013, 0.35], [s * 0.237, -0.011, 0.641], 0.022, 0.033);
      if (high)
        for (let j = 0; j < 5; j++)
          box(
            r,
            j ? voids : copper,
            [s * 0.236, 0.214, -0.299 + 0.059 * j],
            [0.142, 0.022, 0.026],
            [0.131, 0, s * 0.059],
          );
    }
    keel(r, facing, [
      [0, 0.098, -0.316, 0.26, 0.183],
      [0, 0.111, 0.123, 0.303, 0.16],
      [0, 0.083, 0.346, 0.174, 0.108],
    ]);
    for (let j = -2; j <= 2; j++)
      box(r, j === 0 ? gold : copper, [j * 0.059, 0, 0.393], [0.04, 0.125, 0.097], null, 0.008);
    group(r, 'muzzle', [0, 0, 0.731]);
  } else {
    // An elevating cassette with eight live rails. Salvo number selects
    // the identical port for the animation and the visual trajectory.
    keel(r, iron, [
      [0, 0, -0.547, 0.418, 0.251],
      [0, 0, -0.443, 0.635, 0.341],
      [0, 0, 0.439, 0.654, 0.329],
      [0, 0, 0.516, 0.572, 0.269],
    ]);
    for (const s of sides) {
      keel(r, paint, [
        [s * 0.268, 0, -0.568, 0.092, 0.286],
        [s * 0.347, 0, -0.288, 0.105, 0.43],
        [s * 0.349, 0, 0.393, 0.101, 0.431],
        [s * 0.261, 0, 0.549, 0.082, 0.271],
      ]);
      for (const z of [-0.29, 0.22]) {
        box(r, black, [0, s * 0.189, z], [0.684, 0.077, 0.129], null, 0.015);
        beam(r, facing, [-0.28, s * 0.236, z], [0.28, s * 0.236, z], 0.029, 0.062);
      }
    }
    for (let j = 0; j < 8; j++) {
      const x = ((j % 4) - 1.5) * 0.14,
        y = (j < 4 ? -1 : 1) * 0.072;
      rod(r, voids, [x, y, 0.496], [x, y, 0.558], 0.066, 0.069, 8);
      ring(r, j % 3 ? edge : copper, [x, y, 0.559], 0.062, 0.008, front, tau, 9);
      rod(r, j % 2 ? gold : refractory, [x, y, 0.52], [x, y, 0.594], 0.05, 0.022);
      group(r, 'port' + j, [x, y, 0.621]);
    }
    box(r, black, [0, 0.224, -0.016], [0.196, 0.128, 0.217], null, 0.017);
    optic(r, [0, 0.26, 0.079], 0.061);
    for (const s of sides) box(r, light, [s * 0.147, 0.181, 0.417], [0.152, 0.021, 0.02]);
  }
}

function marksman(c, optic) {
  const { body: g, high, paint, light, group, ball, keel, rod, tube, box, sheet, beam } = c;
  const waist = group(g, 'waist', [0, 0.588, 0]);
  ball(waist, black, [0, -0.021, 0], [0.17, 0.124, 0.129]);
  for (const s of sides) {
    const hip = group(waist, 'stride' + s, [s * 0.082, -0.044, 0.019 * s]);
    keel(
      hip,
      fabric,
      [
        [0, 0.028, 0, 0.138, 0.169],
        [s * 0.047, -0.101, 0.033, 0.156, 0.194],
        [s * 0.058, -0.245, 0.055, 0.1, 0.131],
      ],
      zAxis,
    );
    const knee = group(hip, 'knee' + s, [s * 0.058, -0.225, 0.046]);
    ball(knee, leather, [0, -0.005, 0], [0.066, 0.074, 0.09]);
    keel(
      knee,
      gunmetal,
      [
        [0, -0.003, 0.067, 0.113, 0.103],
        [0, -0.102, 0.028, 0.157, 0.142],
        [s * 0.025, -0.249, -0.031, 0.094, 0.106],
      ],
      zAxis,
    );
    rod(knee, iron, [s * 0.063, -0.042, 0.016], [s * 0.07, -0.241, -0.083], 0.023, 0.015);
    box(knee, black, [s * 0.025, -0.258, 0.001], [0.147, 0.115, 0.239], null, 0.021);
    box(knee, paint, [0, -0.038, 0.091], [0.107, 0.126, 0.061], [-0.15, 0, 0], 0.019);
  }
  const t = group(waist, 'Turret', [0, 0.039, 0.011]);
  keel(
    t,
    gunmetal,
    [
      [0, -0.093, -0.005, 0.188, 0.254],
      [0, 0.127, -0.007, 0.29, 0.381],
      [0, 0.295, 0.062, 0.14, 0.315],
    ],
    zAxis,
  );
  for (const s of sides) {
    ball(t, paint, [s * 0.159, 0.209, 0.033], [0.115, 0.092, 0.161], null, 11);
    rod(t, black, [s * 0.195, 0.166, 0], [s * 0.189, 0.057, 0.116], 0.069, 0.052);
    rod(t, facing, [s * 0.189, 0.057, 0.116], [0.115, 0.163, s < 0 ? 0.27 : 0.16], 0.057, 0.046);
  }
  const hood = group(t, 'hood', [0, 0.304, 0.069]);
  ball(hood, black, [0, 0.037, -0.01], [0.149, 0.154, 0.167]);
  ball(hood, lens, [0.011, 0.047, 0.066], [0.122, 0.094, 0.117]);
  for (const s of sides) {
    keel(hood, paint, [
      [s * 0.094, 0.003, -0.153, 0.106, 0.199],
      [s * 0.128, 0.079, -0.019, 0.102, 0.184],
      [s * 0.106, 0.072, 0.093, 0.086, 0.121],
      [s * 0.051, 0.087, 0.18, 0.042, 0.063],
    ]);
    beam(hood, light, [s * 0.096, 0.035, 0.105], [s * 0.027, 0.023, 0.19], 0.024);
    rod(hood, copper, [s * 0.106, 0.035, -0.024], [s * 0.159, 0.034, -0.023], 0.041);
  }
  keel(hood, facing, [
    [0, 0.098, -0.132, 0.124, 0.098],
    [0, 0.162, 0.007, 0.106, 0.09],
    [0, 0.121, 0.173, 0.032, 0.023],
  ]);
  const cape = group(t, 'coat', [0, 0.187, -0.121]);
  sheet(cape, fabric, high ? 37 : 12, high ? 20 : 7, (u, v) => {
    const a = (u - 0.5) * PI * 0.961;
    return [
      (0.22 + 0.105 * v) * Math.sin(a),
      -0.526 * v + 0.026 * Math.cos(9 * PI * u) * v,
      0.109 - (0.184 + 0.162 * v) * Math.cos(a) + 0.019 * Math.sin(u * 12 * PI) - 0.058 * v,
      0.85 + 0.145 * Math.sin(u * 12 * PI),
    ];
  });
  if (high)
    for (const s of sides)
      tube(
        t,
        leather,
        [
          [s * 0.186, 0.249, 0.019],
          [s * 0.116, 0.282, -0.199],
          [s * 0.152, 0.041, -0.198],
        ],
        0.023,
        0.014,
      );
  const r = group(t, 'recoil', [0.156, 0.178, 0.108]);
  keel(r, black, [
    [0, 0, -0.258, 0.099, 0.121],
    [0, 0, 0.091, 0.133, 0.165],
    [0, 0, 0.291, 0.125, 0.127],
    [0, 0, 0.569, 0.062, 0.076],
  ]);
  for (const s of sides) {
    keel(r, s < 0 ? edge : paint, [
      [s * 0.047, 0.013, 0.062, 0.049, 0.109],
      [s * 0.047, 0.019, 0.261, 0.057, 0.098],
      [s * 0.042, 0.007, 0.592, 0.027, 0.049],
    ]);
    box(r, light, [s * 0.034, 0, 0.56], [0.019, 0.021, 0.128]);
  }
  optic(r, [0.027, 0.081, 0.171], 0.048);
  group(r, 'muzzle', [0, 0, 0.641]);
}

export function convoyPose(b, p, u, scale) {
  if (b.waist) {
    const stride = (p.stride / scale) * 6.27,
      run = p.run;
    b.waist.position.y =
      b.waist.userData.rest.p.y + run * (0.041 * Math.sin(2 * stride) - 0.025) - 0.048 * p.kick;
    b.coat.rotation.x = 0.05 + run * (0.315 + 0.079 * Math.sin(2 * stride)) + 0.062 * p.heave;
    b.hood.rotation.y = 0.062 * Math.sin(p.time * 2.1) * (1 - run);
    for (const s of sides) {
      const a = stride + (s < 0 ? PI : 0);
      b['stride' + s].rotation.x = run * (0.531 * Math.sin(a) + 0.141);
      b['knee' + s].rotation.x = -run * (0.305 + 0.472 * Math.max(0, Math.cos(a)));
    }
  }
  if (b.davit) {
    const tending = !!u.sources?.[0];
    const swing = Math.sin(p.time * (tending ? 3.19 : 0.87));
    b.davit.rotation.y = 0.18 * swing + (tending ? 0.77 : 0.041) * Math.sin(p.time);
    b.boom.rotation.x = 0.032 * swing + (tending ? 0.375 : 0.02);
    b.reach.rotation.x = 0.052 * swing + (tending ? 0.519 : 0);
    for (const s of sides) b['pinch' + s].rotation.z = s * (0.19 + swing * 0.181);
  }
}
