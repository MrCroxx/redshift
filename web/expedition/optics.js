import { PI, tau, sides, add, path, lerp, black, iron, edge, copper, garnet } from './craft.js';
const silver = [0xbcb4a6, 0.84, 0.38],
  carbon = [0x30323b, 0.73, 0.56],
  visor = [0x291d22, 0.62, 0.23];

// The moving interferometers share the walkers' two-link planted feet.
// Every mirror is supported. The open spaces between them are deliberate.
export function optics(kind, c, { legs, lens, pin, lattice, foundation }) {
  const { body, high, light, paint, ball, beam, keel, group, ring, rod, box, disc, tube, sheet } = c;
  const strip = (g, a, b, m, w = 0.014) => beam(g, m, a, b, w, w * 0.74);
  function knife(g, a, b, width) {
    const q = lerp(a, b, 0.73);
    beam(g, carbon, a, q, width, width * 0.57, 0.009);
    beam(g, iron, q, b, width * 0.69, width * 0.43, 0.006);
    strip(g, add(a, [0, 0, width * 0.31]), add(q, [0, 0, width * 0.31]), edge, width * 0.098);
    strip(g, lerp(q, b, 0.84), b, light, width * 0.347);
    beam(g, paint, lerp(a, q, 0.45), lerp(a, q, 0.76), width * 1.05, width * 0.62);
  }
  function iris(g, r, z, count) {
    for (const [m, f, w] of [
      [black, 1, 0.073],
      [copper, 0.886, 0.025],
      [silver, 0.81, 0.02],
      [visor, 0.52, 0.094],
    ]) {
      ring(g, m, [0, 0, z], r * f, r * w, [0, 0, 0]);
    }
    for (let j = 0; j < count; j++) {
      const a = (j * tau) / count;
      const p = (v, f, h) => [Math.sin(v) * r * f, Math.cos(v) * r * f, z + h];
      beam(
        g,
        j % 3 ? iron : paint,
        p(a, 0.954, 0),
        p(a + 0.162, 0.623, 0.037),
        r * 0.148,
        r * 0.11,
        0.007,
      );
      strip(g, p(a, 0.675, 0.026), p(a + 0.2, 0.469, 0.069), silver, 0.011);
      if (high) strip(g, p(a + 0.11, 0.625, 0.034), p(a + 0.25, 0.443, 0.092), copper, 0.007);
    }
    lens(g, [0, 0, z + 0.059], r * 0.394);
  }
  if (kind === 'needle') {
    // The survey head hangs inside a slotted C frame. It is stabilised
    // above the low, four-legged gait, unlike the stationary fork.
    legs(0.424, 0.35, 4, 0.746);
    const head = group(body, 'Turret', [0, 0.408, 0]);
    const receiver = group(head, 'reed', [0, 0.056, -0.04]);
    const curve = (t) => {
      const a = 4.138 * t - 0.39;
      return [-0.061 - 0.363 * Math.sin(a), 0.436 - 0.391 * Math.cos(a), -0.119 + 0.072 * Math.cos(a)];
    };
    const section = (t, i) => {
      const [x, y, z] = curve(t);
      const weight = 0.46 + 0.68 * (1 - t) + 0.13 * Math.cos(11 * t);
      return [x, y, z + i * 0.046, 0.071 * weight, 0.111 * weight];
    };
    const steps = high ? 20 : 12;
    for (const s of sides)
      keel(
        receiver,
        s > 0 ? carbon : iron,
        path(steps, (t) => section(t, s)),
        [0, 0, 1],
      );
    tube(
      receiver,
      black,
      path(steps, (t) => curve(t)),
      0.026,
      0.012,
      6,
      steps,
    );
    for (let i = 0; i < 7; i++) {
      const t = 0.071 + 0.116 * i;
      const point = (offset, d = 0.09) => {
        const [x, y, z] = curve(t + offset);
        return [x, y, z + d * (1.18 - 0.56 * t)];
      };
      const bit = i === 2 || i === 3 ? paint : i === 6 ? garnet : edge;
      beam(receiver, bit, point(-0.008), point(0.008), 0.021, 0.073, 0.003);
      if (high) strip(receiver, point(0.017), point(0.064), silver, 0.008);
    }
    // Stepped mirror segments tighten towards the outer tip. A second
    // comb leans out of the focal plane, like the shelter over the hub.
    for (let i = 0; i < 9; i++) {
      const t = 0.15 + i * 0.087;
      const [x, y, z] = curve(t);
      const length = 0.051 + 0.211 * Math.sin(Math.PI * t) ** 1.5;
      const edge = [x * 0.813, y + 0.06, z + 0.021];
      const peak = [x + 0.125 * t, y + length, z - 0.226 * (1 - t) - 0.097];
      keel(receiver, i === 6 ? paint : carbon, [
        [...edge, 0.036, 0.043],
        [x, y + 0.009, z - 0.063, 0.083, 0.057],
        [x + 0.045 * t, y + length * 0.83, z - 0.217 * (1 - t) - 0.062, 0.062, 0.048],
        [...peak, 0.016, 0.025],
      ]);
      if (high) strip(receiver, [x + 0.007, y + 0.011, z - 0.091], peak, silver, 0.008);
    }
    const axis = [0.003, 0.128, -0.04];
    rod(receiver, iron, [0, 0, 0], axis, 0.091, 0.074, 8);
    knife(receiver, axis, [0.094, 0.393, -0.081], 0.089);
    const socket = group(receiver, 'reticle', [0.098, 0.443, -0.093]);
    iris(socket, 0.119, 0, 8);
    const top = curve(1);
    knife(receiver, top, add(top, [0.136, 0.039, 0.001]), 0.051);
    // A short counterweight sweeps the other side of the aperture.
    keel(
      receiver,
      carbon,
      [
        [0.061, 0.043, -0.023, 0.071, 0.078],
        [0.305, 0.13, -0.021, 0.103, 0.11],
        [0.381, 0.347, -0.047, 0.039, 0.066],
        [0.41, 0.546, -0.054, 0.013, 0.026],
      ],
      [0, 0, 1],
    );
    box(receiver, paint, [0.354, 0.271, -0.041], [0.076, 0.061, 0.056], [0, 0, -0.364]);
    for (const s of sides) {
      tube(
        head,
        black,
        [
          [0.126 * s, 0.02, 0.1],
          [0.172 * s, 0.056, -0.156],
          [0.092 * s, 0.21, -0.16],
        ],
        0.023,
        0.013,
      );
      beam(head, paint, [s * 0.139, 0.023, -0.14], [s * 0.101, 0.042, 0.119], 0.059, 0.073, 0.008);
    }
    pin(head, [0, 0.045, 0.04], 0.077);
    const emitter = group(head, 'recoil', [0, 0.042, 0.072]);
    rod(emitter, black, [0, 0, -0.096], [0, 0, 0.171], 0.107, 0.081, 7);
    lens(emitter, [0, 0, 0.179], 0.079);
    for (const s of sides) {
      beam(emitter, carbon, [0.09 * s, 0.003, 0.045], [0.05 * s, 0, 0.293], 0.047, 0.033, 0.006);
      box(emitter, light, [0.051 * s, 0, 0.289], [0.029, 0.024, 0.024]);
    }
    group(emitter, 'muzzle', [0, 0, 0.284]);
  } else if (kind === 'arc') {
    legs(0.647, 0.498, 4, 0.87);
    const head = group(body, 'Turret', [0, 0.578, 0]);
    disc(head, carbon, [0, 0.029, -0.032], 0.202, 0.186, 0.122, 8);
    for (const s of sides) {
      // Swept arcs concentrate at a single forward focus. Each half opens
      // around its own journal, keeping the unlit return bus behind it.
      const bow = group(head, 'inductor' + s, [s * 0.107, 0.157, -0.047]);
      const pathAt = (t, r = 0.485, h = 0) => {
        const a = PI * (0.051 + 0.887 * t);
        return [s * Math.sin(a) * r, 0.113 * Math.sin(a) + h + 0.14 * (0.52 - t), -r * Math.cos(a)];
      };
      for (const [r, h, m, w] of [
        [0.514, 0, carbon, 0.038],
        [0.429, 0.022, iron, 0.034],
        [0.458, -0.017, copper, 0.014],
        [0.394, 0.01, garnet, 0.008],
      ]) {
        tube(
          bow,
          m,
          path(20, (t) => pathAt(t, r, h)),
          w,
          w * 0.63,
          high ? 8 : 5,
          high ? 36 : 16,
        );
      }
      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12;
        beam(
          bow,
          i % 5 === 0 ? paint : black,
          pathAt(t, 0.554, 0.024),
          pathAt(t, 0.408, 0.024),
          0.048,
          0.055,
          0.007,
        );
        if (high) {
          strip(bow, pathAt(t, 0.541, 0.056), pathAt(t, 0.428, 0.056), silver, 0.011);
          rod(bow, copper, pathAt(t, 0.452, -0.033), pathAt(t, 0.452, 0.073), 0.014);
        }
      }
      const end = pathAt(0.02, 0.491),
        tip = pathAt(0.963, 0.478);
      knife(bow, end, add(end, [s * 0.086, 0.371, 0.036]), 0.078);
      beam(bow, iron, tip, [s * -0.063, -0.035, 0.513], 0.069, 0.062);
      lens(bow, [s * -0.064, -0.036, 0.514], 0.039);
      beam(head, carbon, [s * 0.103, 0.133, 0.01], [s * 0.558, 0.231, -0.073], 0.087, 0.057);
      pin(head, [s * 0.118, 0.129, -0.039], 0.064);
    }
    // The optics and discharge point rotate in elevation independently.
    const gun = group(head, 'recoil', [0, 0.149, 0.006]);
    rod(gun, carbon, [0, 0, -0.328], [0, 0, 0.217], 0.137, 0.096, 9);
    for (let i = 0; i < 5; i++)
      ring(gun, i % 2 ? copper : iron, [0, 0, 0.104 - i * 0.073], 0.134, 0.018, [0, 0, 0]);
    iris(gun, 0.169, 0.206, 7);
    for (const s of sides) strip(gun, [s * 0.132, 0, 0.214], [s * 0.034, 0, 0.461], edge, 0.023);
    ball(gun, light, [0, 0, 0.45], [0.037, 0.039, 0.057]);
    group(gun, 'muzzle', [0, 0, 0.504]);
  } else {
    foundation(0.541);
    // The sensor tower rides the same azimuth bearing as its lens. Fixed
    // posts would mask part of the field when aiming backwards.
    const mount = group(body, 'Turret', [0, 0.731, 0]);
    const frame = group(mount, 'fork', [0, -0.731, 0]);
    for (const s of sides) {
      const foot = [s * 0.357, 0.172, 0],
        apex = [s * 0.135, 1.402, -0.271];
      lattice(frame, foot, apex, [0, 0.038, -0.249], [0, -0.244, -0.053], 8, 0.038);
      beam(frame, carbon, [s * 0.437, 0.155, 0.183], [s * 0.269, 0.811, -0.163], 0.094, 0.068, 0.012);
      beam(frame, paint, [s * 0.366, 0.283, 0.081], [s * 0.273, 0.674, -0.116], 0.103, 0.061, 0.011);
      rod(frame, copper, [s * 0.324, 0.316, 0.031], [s * 0.239, 1.068, -0.143], 0.022, 0.009);
      for (let j = 0; j < 4; j++) {
        const x = s * (0.123 + 0.056 * j),
          h = 1.661 - 0.126 * j;
        knife(frame, [x, 0.899 - j * 0.122, -0.223], [x * 1.19, h, -0.297], 0.056);
      }
      if (high)
        tube(
          frame,
          black,
          [foot, [s * 0.439, 0.552, -0.242], [s * 0.319, 0.867, -0.221], apex],
          0.016,
          0.007,
        );
    }
    disc(body, iron, [0, 0.418, 0], 0.23, 0.49, 0.147, 9);
    const turret = group(mount, 'recoil', [0, 0.11, 0]);
    for (const s of sides) {
      beam(mount, iron, [s * 0.153, -0.143, -0.15], [s * 0.335, 0.102, 0], 0.106, 0.091, 0.012);
      pin(mount, [s * 0.32, 0.108, 0], 0.051);
    }
    ring(turret, carbon, [0, 0, 0], 0.327, 0.043, [0, 0, 0]);
    const rotor = group(turret, 'objective');
    iris(rotor, 0.32, 0.031, 14);
    // A concave annulus around the central red glass.
    sheet(rotor, visor, high ? 32 : 16, 6, (u, v) => {
      const a = u * tau,
        r = 0.12 + 0.131 * v;
      return [Math.cos(a) * r, Math.sin(a) * r, 0.071 + 0.068 * v * v, 0.67 + 0.31 * v];
    });
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      box(
        rotor,
        i % 3 === 1 ? garnet : light,
        [0.29 * Math.sin(a), 0.29 * Math.cos(a), 0.081],
        [0.058, 0.013, 0.015],
        [0, 0, -a],
      );
    }
    group(turret, 'muzzle', [0, 0, 0.193]);
  }
}
export function opticsPose(parts, p, beat) {
  if (parts.reed) {
    parts.reed.rotation.x = -0.093 * p.run + 0.036 * Math.sin(beat * 0.63);
    parts.reticle.rotation.z = 0.3 * Math.sin(beat) + p.time * 0.43;
    parts.reticle.rotation.y = 0.301 * Math.sin(beat * 0.716);
    parts.reticle.rotation.x = 0.93 - 1.068 * p.aperture;
  }
  if (parts.shutter1) {
    // The flaps expose the forward baseline when the feet settle.
    const open = p.aperture;
    for (const s of sides) {
      const fin = parts['shutter' + s];
      fin.rotation.z = -s * (0.13 + open * 0.48 + p.charge * 0.039);
      fin.rotation.x = -0.21 * (1 - open);
    }
  }
  if (parts.objective) parts.objective.rotation.z = p.time * 0.34 + p.charge * 0.31 - 0.273 * p.kick;
  if (parts.inductor1)
    for (const s of sides) {
      parts['inductor' + s].rotation.z =
        s * (0.104 * Math.sin(beat * 0.84) + 0.283 * p.charge - 0.41 * p.kick);
      parts['inductor' + s].rotation.y = s * (0.181 * p.charge - 0.058 * p.kick);
    }
}
