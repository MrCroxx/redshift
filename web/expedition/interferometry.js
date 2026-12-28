import { tau, PI, sides, lerp, add, black, voids, iron, edge, copper, garnet } from './craft.js';

const carbon = [0x1d1e23, 0.58, 0.37],
  silver = [0xb9b0a6, 0.81, 0.36];
const z = [0, 0, 1],
  y = [0, 1, 0];

// Separated conductive arcs repeat from the field receiver on the
// aircraft to the phased accelerator and the calibration bench.
export function interferometry(kind, c, { legs, pin, lens, lattice, bearing, foundation }) {
  const { high, body, paint, light, keel, rod, disc, group, beam, box, ball, ring, tube } = c;
  function rotor(g, r, count) {
    const at = (a, w, h) => [r * w * Math.cos(a), r * w * Math.sin(a), r * h];
    ring(g, black, [0, 0, 0], r, 0.064 * r, [0, 0, 0]);
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count,
        delta = tau / count;
      const p = at(a, 1, 0),
        q = at(a + delta * 0.843, 1, 0);
      const ir = i % 3 === 1;
      keel(
        g,
        ir ? paint : iron,
        [
          [...p, r * 0.132, r * 0.163],
          [...at(a + delta * 0.443, 1.01, 0.03), r * 0.2, r * 0.224],
          [...q, r * 0.153, r * 0.081],
        ],
        z,
      );
      beam(
        g,
        ir ? garnet : edge,
        at(a, 0.906, 0.084),
        at(a + delta * 0.58, 0.924, 0.084),
        r * 0.036,
        r * 0.029,
      );
      if (high || ir) {
        beam(g, carbon, at(a, 1.08, 0), at(a + 0.081, 0.74, 0.087), r * 0.092, r * 0.069);
        rod(
          g,
          ir ? light : copper,
          at(a + 0.081, 0.76, 0.07),
          at(a + 0.081, 0.76, 0.146),
          r * 0.049,
          r * 0.033,
          6,
        );
      }
    }
  }
  function kite() {
    // The leading spars support two slotted, swept vanes. Their
    // baseline increases when the vehicle is stationary and observing.
    keel(body, carbon, [
      [0, 0.09, -0.683, 0.031, 0.064],
      [0, 0.068, -0.266, 0.119, 0.131],
      [0, 0.039, 0.189, 0.261, 0.199],
      [0, 0.031, 0.518, 0.027, 0.053],
    ]);
    for (const s of sides) {
      const fin = group(body, 'outrigger' + s, [s * 0.093, 0.039, 0.209]);
      const a = [0, 0, 0.104],
        elbow = [0.608 * s, 0.016, -0.34],
        b = [0.751 * s, 0.137, -0.639];
      keel(
        fin,
        black,
        [
          [...a, 0.129, 0.117],
          [s * 0.376, -0.013, -0.141, 0.194, 0.082],
          [...elbow, 0.112, 0.092],
          [...b, 0.021, 0.051],
        ],
        z,
      );
      beam(fin, edge, [0, 0.057, 0.113], [s * 0.497, 0.043, -0.162], 0.022, 0.03);
      lattice(fin, [0, -0.027, -0.419], elbow, [0, 0.047, -0.081], [0, 0, -0.051], 6, 0.021);
      for (let i = 0; i < 7; i++) {
        const t = (i + 0.446) / 7;
        const p = lerp(a, elbow, t);
        const v = add(p, [s * 0.042, 0.032, -0.262 * (1 - t) + 0.029]);
        const q = add(p, [s * (0.061 + 0.129 * t), 0.078 * Math.sin(t * PI), -0.809 + 0.166 * t]);
        // Split the outer trailing edge into three visibly longer fingers.
        if (i % 3 === 1) q[2] += 0.143;
        keel(fin, i === 2 || i === 5 ? paint : carbon, [
          [...p, 0.079, 0.077],
          [...v, 0.072, 0.042],
          [...q, 0.022, 0.016],
        ]);
        if (high) beam(fin, iron, add(p, [0, 0.038, -0.016]), add(q, [0, 0.009, 0]), 0.013, 0.012);
        if (i % 3 !== 1) ball(fin, i === 3 ? light : garnet, q, 0.018, null, 8);
      }
      pin(fin, elbow, 0.061);
      box(fin, garnet, b, [0.031, 0.043, 0.051]);
      keel(
        body,
        iron,
        [
          [s * 0.034, 0.079, -0.131, 0.052, 0.08],
          [s * 0.123, 0.238, -0.436, 0.061, 0.127],
          [s * 0.232, 0.361, -0.657, 0.021, 0.019],
        ],
        z,
      );
    }
    if (high)
      for (const s of sides) {
        const a = [s * 0.159, 0.092, 0.122];
        tube(
          body,
          copper,
          [a, [s * 0.256, 0.084, -0.141], [s * 0.234, 0.069, -0.311], [s * 0.076, 0.061, -0.342]],
          0.011,
          0.008,
        );
        for (let i = 0; i < 5; i++) {
          const p = [s * (0.194 + 0.063 * i), 0.091, 0.173 - i * 0.037];
          box(body, i ? iron : light, p, [0.034, 0.031, 0.071], [0, 0.581 * s, 0]);
        }
      }
    const turret = group(body, 'Turret', [0, -0.119, 0.002]);
    const eye = group(turret, 'recoil', [0, -0.079, 0]);
    ball(eye, black, [0, 0, -0.061], [0.149, 0.148, 0.174]);
    lens(eye, [0, 0, 0.074], 0.143);
    for (const s of sides) {
      keel(eye, paint, [
        [s * 0.125, 0, -0.102, 0.05, 0.106],
        [s * 0.163, 0, 0.071, 0.043, 0.102],
        [s * 0.081, 0, 0.47, 0.026, 0.021],
      ]);
      beam(eye, garnet, [s * 0.12, 0, 0.145], [s * 0.081, 0, 0.462], 0.013, 0.02);
    }
    group(eye, 'muzzle', [0, 0, 0.506]);
  }
  function driver() {
    legs(0.709, 0.545, 4, 1.016);
    bearing(body, 0.581, 0.261);
    const head = group(body, 'Turret', [0, 0.71, 0]);
    for (const s of sides) {
      keel(
        head,
        paint,
        [
          [s * 0.129, -0.137, 0, 0.219, 0.26],
          [s * 0.369, 0.029, -0.104, 0.13, 0.237],
          [s * 0.412, 0.265, 0, 0.094, 0.139],
        ],
        z,
      );
      lattice(
        head,
        [s * 0.134, -0.052, 0.103],
        [s * 0.371, 0.19, 0.095],
        [0, 0, -0.229],
        [0, 0, -0.149],
        4,
        0.033,
      );
      rod(head, black, [s * 0.191, 0.198, 0], [s * 0.441, 0.198, 0], 0.098, 0.097);
      pin(head, [s * 0.424, 0.198, 0], 0.081);
    }
    // The rear mass balances a visibly open multi-coil accelerator.
    const barrel = group(head, 'recoil', [0, 0.194, 0]);
    rod(barrel, black, [0, 0, -0.607], [0, 0, 0.019], 0.156, 0.203, 10);
    lens(barrel, [0, 0, 0.017], 0.169);
    for (const s of sides) {
      keel(barrel, iron, [
        [s * 0.136, 0, -0.842, 0.051, 0.114],
        [s * 0.199, 0, -0.513, 0.16, 0.251],
        [s * 0.186, 0, 0.106, 0.109, 0.104],
        [s * 0.145, 0, 0.92, 0.058, 0.08],
      ]);
      keel(barrel, carbon, [
        [0, s * 0.176, -0.712, 0.149, 0.028],
        [0, s * 0.198, -0.351, 0.244, 0.059],
        [0, s * 0.126, 0.848, 0.044, 0.046],
      ]);
      beam(barrel, silver, [s * 0.217, 0.037, -0.244], [s * 0.153, 0.043, 0.813], 0.022, 0.032);
      beam(barrel, garnet, [s * 0.134, 0.006, 0.166], [s * 0.096, 0.006, 0.914], 0.016, 0.017);
      for (let i = 0; i < 8; i++) {
        const a = [s * 0.172, 0, -0.151 - i * 0.064],
          b = [s * (0.289 + 0.146 * Math.sin((PI * i) / 10)), 0.043, -0.236 - i * 0.069];
        keel(
          barrel,
          i % 4 ? black : paint,
          [
            [...a, 0.246, 0.047],
            [...b, 0.18, 0.018],
          ],
          y,
        );
        if (high) beam(barrel, edge, add(b, [0, -0.066, 0.004]), add(b, [0, 0.072, 0.004]), 0.016, 0.014);
      }
      tube(
        barrel,
        copper,
        [
          [s * 0.196, -0.098, -0.631],
          [s * 0.234, -0.121, -0.353],
          [s * 0.244, -0.056, 0.262],
          [s * 0.154, -0.036, 0.714],
        ],
        0.017,
      );
    }
    for (let i = 0; i < 3; i++) {
      const coil = group(barrel, 'windings' + i, [0, 0, 0.124 + i * 0.347]);
      rotor(coil, 0.278 - i * 0.027, 9);
    }
    group(barrel, 'muzzle', [0, 0, 0.94]);
  }
  function interferometer() {
    foundation(0.689);
    disc(body, black, [0, 0.342, 0], 0.297, 0.119, 0.317, 12);
    disc(body, iron, [0, 0.454, 0], 0.245, 0.154, 0.174, 8);
    const dial = group(body, 'dial', [0, 1.077, 0]);
    rotor(dial, 0.567, 18);
    const core = group(body, 'crest', [0, 1.077, 0]);
    rotor(core, 0.405, 12);
    const mirror = group(body, 'mirror', [0, 1.077, 0]);
    rotor(mirror, 0.239, 9);
    // Rear sighting fork rises above the three physical rings.
    for (const s of sides) {
      lattice(
        body,
        [s * 0.234, 0.278, -0.291],
        [s * 0.268, 1.558, -0.49],
        [s * 0.122, 0, 0.097],
        [s * 0.037, 0, -0.041],
        10,
        0.021,
      );
      for (let i = 0; i < 4; i++) {
        const a = [s * (0.192 + 0.056 * i), 1.418, -0.476];
        const b = add(a, [s * (0.01 + 0.02 * i), 0.441 - 0.045 * i, -0.114]);
        keel(body, i === 1 ? paint : carbon, [
          [...a, 0.052, 0.077],
          [...b, 0.021, 0.047],
        ]);
        if (i === 0) ball(body, garnet, b, 0.022);
      }
    }
    ball(body, voids, [0, 1.077, 0], 0.137);
    lens(body, [0, 1.077, 0.071], 0.126);
    lens(body, [0, 1.077, -0.071], 0.126, -1);
    for (const s of sides) {
      keel(
        body,
        carbon,
        [
          [s * 0.159, 0.354, 0, 0.259, 0.147],
          [s * 0.599, 0.604, 0, 0.187, 0.133],
          [s * 0.642, 1.09, 0, 0.08, 0.081],
          [s * 0.617, 1.711, 0, 0.031, 0.026],
        ],
        z,
      );
      lattice(
        body,
        [s * 0.134, 0.409, 0.184],
        [s * 0.681, 0.991, 0.042],
        [0, 0, -0.369],
        [0, 0, -0.084],
        9,
        0.031,
      );
      rod(body, black, [s * 0.117, 1.077, 0], [s * 0.662, 1.077, 0], 0.024, 0.033);
      pin(body, [s * 0.652, 1.077, 0], 0.096);
      ball(body, garnet, [s * 0.619, 1.71, 0], 0.025);
      for (let j = 0; j < 6; j++) {
        const p = [s * (0.678 + j * 0.016), 0.69 - 0.054 * j, 0],
          q = add(p, [0, -0.357, 0]);
        keel(
          body,
          j % 2 ? paint : iron,
          [
            [...p, 0.079, 0.016],
            [...q, 0.137, 0.017],
          ],
          z,
        );
        beam(body, black, p, [s * 0.396, 0.442, 0], 0.023, 0.031);
      }
    }
  }
  if (kind === 'kite') kite();
  else if (kind === 'driver') driver();
  else interferometer();
}

export function baselinePose(parts, u, p) {
  if (parts.windings0)
    for (let i = 0; i < 3; i++) {
      const coil = parts['windings' + i];
      coil.rotation.z = (i === 1 ? -1 : 1) * (0.226 * p.time + 0.51 * p.charge + 0.086 * i);
      coil.position.z = coil.userData.rest.p.z - 0.077 * i * p.kick;
    }
  if (parts.outrigger1) {
    const spread = Math.max(0, Math.min(1, (u.still || 0) / 10)) * (1 - p.run);
    for (const s of sides) {
      const fin = parts['outrigger' + s];
      fin.rotation.y = s * (0.361 * (1 - spread) + 0.033 * Math.cos(p.time * 3));
      fin.rotation.z = s * (0.037 + 0.236 * spread - 0.081 * p.kick);
    }
  }
  if (u.kind === 'ring') {
    const t = p.time * (u.project ? 1.348 : 0.376);
    parts.dial.rotation.x = 0.316 * Math.sin(0.692 * t);
    parts.crest.rotation.y = t;
    parts.mirror.rotation.set(0.46 * t, 0, -0.92 * t);
  }
}
