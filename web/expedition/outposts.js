// Compact industrial outposts fit within a single tile even with the
// azimuth ring turning. Only the trunnions follow the lock.
import { black, iron, edge, copper, gold, voids, sides, point, add, lerp, PI, tau } from './craft.js';
const lead = [0x282931, 0.58, 0.51],
  seal = [0x272320, 0.21, 0.81],
  titanium = [0x7b7771, 0.65, 0.38],
  glass = [0x20313c, 0.33, 0.22],
  hazard = [0xb3904e, 0.66, 0.54];
export function outpost(kind, c) {
  const { body: g, high, paint, light, box, keel, group, rod, disc, ring, beam, tube, ball, sheet } = c;
  const spectrum = kind === 'spectrum',
    battery = kind === 'flakpost',
    unload = kind === 'depot';
  const h = battery ? 0.671 : spectrum ? 0.686 : 0.417;
  box(g, lead, [0, 0.057, 0], [battery ? 0.943 : 1.177, 0.103, battery ? 0.943 : 1.208], null, 0.047);
  disc(g, iron, [0, 0.143, 0], 0.652, 0.104, 0.587, 8);
  for (let i = 0; i < 4; i++) {
    const a = PI * 0.25 + i * PI * 0.5,
      b = group(g, 'strut' + i, [0, 0, 0], [0, a, 0]);
    if (battery) b.scale.set(0.785, 0.738, 0.785);
    keel(b, lead, [
      [0, 0.061, 0.831, 0.262, 0.134],
      [0, 0.194, 0.51, 0.309, 0.381],
      [0, h * 0.691, 0.298, 0.21, 0.203],
    ]);
    keel(b, paint, [
      [0, 0.151, 0.797, 0.18, 0.119],
      [0, 0.304, 0.554, 0.253, 0.27],
      [0, h * 0.873, 0.233, 0.186, 0.082],
    ]);
    box(b, seal, [0, 0.041, 0.765], [0.252, 0.073, 0.189], null, 0.021);
    box(b, light, [0, 0.181, 0.77], [0.078, 0.027, 0.044]);
    for (const s of sides)
      beam(
        b,
        s === 1 ? copper : iron,
        [s * 0.099, 0.119, 0.762],
        [s * 0.093, h * 0.884, 0.32],
        0.049,
        0.043,
      );
    if (high)
      for (let j = 0; j < 5; j++)
        box(b, black, [0, 0.454 - 0.043 * j, 0.451 + 0.042 * j], [0.133, 0.047, 0.019], [0.483, 0, 0]);
  }
  if (battery || spectrum) {
    disc(g, lead, [0, 0.266, 0], battery ? 0.332 : 0.468, 0.273, battery ? 0.316 : 0.436, 8);
    disc(g, paint, [0, h * 0.691, 0], battery ? 0.332 : 0.472, h * 0.237, battery ? 0.313 : 0.381, 8);
    disc(g, black, [0, h, 0], battery ? 0.252 : 0.337, h * 0.416, battery ? 0.255 : 0.362);
    ring(g, edge, [0, h * 0.938, 0], battery ? 0.277 : 0.369, 0.027);
    for (let j = 0; j < 14; j++) {
      const a = (j * tau) / 14;
      box(
        g,
        j % 2 ? iron : titanium,
        point(battery ? 0.274 : 0.368, a, h * 0.991),
        [0.094, 0.074, 0.044],
        [0, a, 0],
      );
    }
  }
  if (spectrum) {
    // Offset parabolic receiver with a perforated segmented backing.
    const az = group(g, 'receiver', [0, h + 0.081, 0]);
    for (const s of sides) {
      keel(az, iron, [
        [s * 0.201, -0.031, 0, 0.152, 0.159],
        [s * 0.161, 0.18, -0.062, 0.101, 0.139],
        [s * 0.089, 0.411, -0.139, 0.112, 0.144],
      ]);
      rod(az, copper, [s * 0.198, 0.336, -0.079], [s * 0.063, 0.336, -0.079], 0.059, 0.034);
    }
    const bowl = group(az, 'reflector', [0, 0.347, -0.065], [-0.648, 0, 0]);
    for (let j = 0; j < 12; j++) {
      const a = (j * PI) / 6;
      const dish = (u, v) => {
        const r = 0.127 + v * 0.464,
          t = a + 0.501 * u;
        return [r * Math.sin(t), r * Math.cos(t), 0.612 * r * r, 0.7 + 0.3 * v];
      };
      sheet(bowl, j % 4 ? iron : paint, high ? 8 : 4, high ? 7 : 3, dish);
      beam(bowl, j % 2 ? lead : edge, dish(0.001, 0.002), dish(0.001, 1), 0.024, 0.023);
      if (j % 3 === 0) rod(bowl, titanium, dish(0.5, 0.89), [0, 0, 0.559], 0.014, 0.009);
      if (high) for (const v of [0.78, 0.878]) beam(bowl, lead, dish(0, v), dish(1, v), 0.013, 0.011);
    }
    ring(bowl, edge, [0, 0, 0.214], 0.592, 0.019, [0, 0, 0]);
    rod(bowl, black, [0, 0, -0.139], [0, 0, 0.045], 0.157, 0.186);
    rod(bowl, hazard, [0, 0, 0.504], [0, 0, 0.63], 0.073, 0.106);
    ball(bowl, light, [0, 0, 0.641], 0.049);
  } else if (battery) {
    const yaw = group(g, 'Turret', [0, h + 0.21, 0]);
    yaw.userData.lift = { slope: 0.332, stroke: 0.428 };
    rod(yaw, black, [0, -0.634, 0], [0, -0.147, 0], 0.189, 0.189, 10);
    const gun = group(yaw, 'recoil', [0, 0, 0], [-0.414, 0, 0]);
    disc(yaw, paint, [0, -0.155, 0], 0.388, 0.087, 0.364, 12);
    rod(yaw, black, [-0.374, 0, 0], [0.374, 0, 0], 0.179);
    keel(gun, iron, [
      [0, 0.046, -0.483, 0.264, 0.162],
      [0, 0.063, -0.228, 0.441, 0.297],
      [0, 0.011, 0.146, 0.351, 0.284],
      [0, 0.011, 0.251, 0.116, 0.112],
    ]);
    for (const s of sides) {
      keel(gun, paint, [
        [s * 0.232, 0, -0.393, 0.198, 0.231],
        [s * 0.231, 0, -0.26, 0.252, 0.339],
        [s * 0.231, 0.012, 0.243, 0.226, 0.329],
      ]);
      for (const j of [-1, 1]) {
        const at = (z) => [s * 0.232, j * 0.063, z];
        rod(gun, lead, at(0.114), at(0.414), 0.062, 0.061, 8);
        rod(gun, titanium, at(0.416), at(0.534), 0.054, 0.048, 7);
        rod(gun, black, at(0.528), at(0.557), 0.052, 0.054, 8);
        rod(gun, gold, at(0.551), at(0.561), 0.028, 0.027);
        const i = (s < 0 ? 0 : 1) + (j === 1 ? 2 : 0);
        for (const n of [i, i + 4]) group(gun, 'port' + n, at(0.579));
      }
      if (high)
        for (let j = 0; j < 6; j++)
          box(
            gun,
            j % 4 === 0 ? hazard : black,
            [s * 0.244, 0.18, -0.192 + j * 0.067],
            [0.137, 0.02, 0.03],
          );
    }

    const dish = group(yaw, 'turntable', [0, 0.27, -0.211]);
    disc(dish, black, [0, -0.083, 0], 0.072, 0.179);
    box(dish, iron, [0, 0, 0], [0.348, 0.108, 0.122], null, 0.027);
    box(dish, light, [0, 0, 0.068], [0.207, 0.034, 0.016]);
  } else if (unload) {
    // Recessed crusher and two independently stroking buffer bins.
    box(g, iron, [0, 0.253, 0], [0.734, 0.326, 1.336], null, 0.064);
    for (let j = 0; j < 10; j++) {
      const y = 0.221 + 0.046 * j,
        z = 0.607 - 0.098 * j;
      rod(g, j % 3 ? lead : titanium, [-0.227, y, z], [0.227, y, z], 0.048);
      if (j % 2) box(g, hazard, [0, y + 0.037, z], [0.239, 0.024, 0.027]);
    }
    for (const s of sides) {
      const rail = group(g, 'hopper' + s, [s * 0.392, 0, -0.171]);
      disc(rail, black, [0, 0.331, 0], 0.216, 0.489, 0.193, 9);
      disc(rail, paint, [0, 0.586, 0], 0.196, 0.352, 0.301, 9);
      disc(rail, titanium, [0, 0.757, 0], 0.304, 0.061, 0.301, 9);
      disc(rail, voids, [0, 0.799, 0], 0.229, 0.029, 0.236, 9);
      for (let j = 0; j < 6; j++) {
        const a = (j * tau) / 6;
        beam(rail, iron, point(0.215, a, 0.362), point(0.298, a, 0.76), 0.051, 0.042);
        box(rail, j % 2 ? hazard : light, point(0.255, a, 0.816), [0.098, 0.024, 0.044], [0, a, 0]);
      }
      beam(g, paint, [s * 0.261, 0.222, 0.661], [s * 0.261, 0.764, -0.323], 0.103, 0.133);
      tube(
        g,
        copper,
        [
          [s * 0.492, 0.213, 0.527],
          [s * 0.405, 0.384, 0.351],
          [s * 0.422, 0.507, 0.041],
        ],
        0.046,
      );
    }
    box(g, lead, [0, 0.439, -0.468], [1.108, 0.407, 0.352], null, 0.049);
    for (let i = -3; i <= 3; i++)
      box(g, i % 2 ? black : light, [0.109 * i, 0.67, -0.46], [0.063, 0.043, 0.096]);
  } else {
    // A proof fixture: the armoured box stays planted while the ram
    // drives a ceramic insert between opposed jaws.
    box(g, lead, [0, 0.211, 0], [0.866, 0.243, 1.288], null, 0.047);
    for (const s of sides) {
      keel(g, iron, [
        [s * 0.397, 0.231, 0.574, 0.241, 0.256],
        [s * 0.436, 0.618, 0.304, 0.352, 0.407],
        [s * 0.417, 1.017, -0.327, 0.372, 0.314],
      ]);
      keel(g, paint, [
        [s * 0.511, 0.214, 0.344, 0.199, 0.239],
        [s * 0.51, 0.396, 0.342, 0.201, 0.367],
        [s * 0.478, 0.863, -0.462, 0.169, 0.394],
      ]);
      beam(g, edge, [s * 0.276, 0.319, 0.482], [s * 0.29, 1.071, -0.388], 0.061, 0.071);
      for (let j = 0; j < 6; j++) {
        box(
          g,
          j % 2 ? titanium : hazard,
          [s * 0.477, 0.541 + j * 0.064, 0.368 - 0.12 * j],
          [0.213, 0.117, 0.056],
          [0.698, 0, 0],
        );
        if (high) box(g, lead, [s * 0.477, 0.617 + j * 0.064, 0.368 - 0.12 * j], [0.13, 0.026, 0.031]);
      }
      rod(g, copper, [s * 0.277, 0.171, -0.44], [s * 0.277, 1.157, -0.44], 0.059);
    }
    const press = group(g, 'punch', [0, 0.814, -0.131]);
    box(press, iron, [0, 0, 0], [0.676, 0.171, 0.481], null, 0.042);
    disc(press, black, [0, -0.129, 0], 0.201, 0.178, 0.159, 8);
    disc(press, light, [0, -0.23, 0], 0.131, 0.032, 0.136, 8);
    box(g, paint, [0, 1.029, -0.391], [0.921, 0.183, 0.478], null, 0.052);
    for (const s of sides) box(g, light, [s * 0.261, 1.048, -0.136], [0.116, 0.039, 0.047]);
    ring(g, hazard, [0, 0.326, 0.028], 0.149, 0.026);
  }
}
export function industrialPose(b, p, u) {
  if (b.receiver) {
    b.receiver.rotation.y = p.time * 0.315;
    b.reflector.rotation.x = -0.566 + 0.093 * Math.sin(p.time * 0.836);
  }
  if (b.punch)
    b.punch.position.y = 0.814 - (0.061 + (u.project ? 0.157 : 0)) * (0.5 + 0.5 * Math.sin(p.time * 4));
  for (const s of sides)
    if (b['hopper' + s]) b['hopper' + s].position.y = 0.043 * Math.sin(p.time * 1.8 + s);
}
