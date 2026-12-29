import {
  black,
  voids,
  iron,
  copper,
  garnet,
  edge,
  PI,
  tau,
  point,
  path,
  add,
  sides,
  lerp,
} from './craft.js';
const carbon = [0x22202b, 0.73, 0.42],
  ceramic = [0x77737c, 0.61, 0.43],
  film = [0x41191c, 0.42, 0.26],
  ruby = [0xbf2923, 0.19, 0.32, 1.21];
const face = [0, 0, 0];
// The emitter, witness line and muzzle share a frame. The two blades can
// articulate independently without dragging the fire origin off-axis.
export function refraction(kind, c, { legs, pin, lens, lattice, bearing }) {
  const { body, high, paint, light, group, keel, box, rod, beam, disc, ball, ring } = c;
  const dart = kind === 'dart',
    relay = kind === 'weaver',
    ion = kind === 'fuse';
  const r = dart ? 0.431 : relay ? 0.506 : ion ? 0.537 : 0.66;
  const hip = dart ? 0.271 : relay ? 0.558 : ion ? 0.362 : 0.581;
  legs(r, hip, dart || relay ? 3 : 4, dart ? 0.696 : relay ? 0.771 : ion ? 0.891 : 1.025);
  bearing(body, hip + 0.034, r * 0.435);
  const pivot = group(body, 'Turret', [0, hip + (dart ? 0.171 : ion ? 0.204 : 0.258), 0]);
  pivot.userData.lift = { slope: 0.141, stroke: 0.317 };
  const frame = group(pivot, 'recoil');
  function emitter(z, w) {
    rod(frame, voids, [0, 0, 0.012], [0, 0, z * 0.59], w, w * 1.214, 8);
    lens(frame, [0, 0, z * 0.587], w);
    group(frame, 'muzzle', [0, 0, z]);
  }
  disc(pivot, black, [0, -0.087, 0], r * 0.273, 0.236, r * 0.255, 7);
  pin(pivot, [0, 0, 0], r * 0.189);
  if (dart) {
    // A crescent nearly parallel to the ground. Its counterweight is
    // also the rear sight; this walker shoots without planting its feet.
    keel(frame, black, [
      [0, 0.068, -0.483, 0.042, 0.044],
      [0, 0.024, -0.171, 0.363, 0.168],
      [0, 0.035, 0.082, 0.279, 0.176],
      [0, 0, 0.255, 0.088, 0.082],
    ]);
    for (const s of sides) {
      keel(frame, carbon, [
        [s * 0.057, 0.078, -0.403, 0.078, 0.131],
        [s * 0.269, 0.015, -0.033, 0.168, 0.164],
        [s * 0.164, -0.027, 0.273, 0.119, 0.108],
        [s * 0.079, 0, 0.652, 0.027, 0.02],
      ]);
      keel(frame, paint, [
        [s * 0.088, 0.131, -0.401, 0.034, 0.036],
        [s * 0.227, 0.096, -0.032, 0.191, 0.054],
        [s * 0.188, 0.024, 0.173, 0.142, 0.065],
        [s * 0.089, 0.016, 0.576, 0.026, 0.017],
      ]);
      beam(frame, ceramic, [s * 0.286, 0.07, 0.039], [s * 0.085, 0.005, 0.65], 0.026, 0.029);
      beam(frame, ruby, [s * 0.146, 0.022, 0.24], [s * 0.059, 0.009, 0.562], 0.012, 0.019);
      if (high)
        for (let j = 0; j < 7; j++) {
          const at = lerp([s * 0.116, 0.169, -0.331], [s * 0.25, 0.122, -0.057], j / 7);
          box(frame, j === 5 ? light : iron, at, [0.099, 0.014, 0.022], [-0.19, s * -0.409, 0.09 * s]);
        }
    }
    lens(frame, [0, 0.096, 0.042], 0.098);
    emitter(0.686, 0.067);
  } else if (ion) {
    // A resonator is missing the front quadrant. Current is visible
    // only at the two polished ends and inside the return channel.
    const hub = group(frame, 'pulseHub', [0, 0, 0.021]);
    ball(hub, film, [0, 0, 0], [0.179, 0.173, 0.2]);
    for (let ringIndex = 0; ringIndex < 2; ringIndex++) {
      const lean = ringIndex ? -0.595 : 0.595;
      ring(hub, ringIndex ? black : paint, [0, 0, 0], 0.219 + ringIndex * 0.069, 0.032, [
        PI / 2,
        0,
        lean,
      ]);
      ring(hub, ringIndex ? edge : ruby, [0, 0.006, 0], 0.201 + ringIndex * 0.069, 0.012, [
        PI / 2,
        0,
        lean,
      ]);
    }
    for (const s of sides) {
      const arm = group(frame, 'returnArc' + s, [0, 0, -0.047]);
      const at = (u, r = 0.522, y = 0) => {
        const a = (0.26 + 0.615 * u) * PI;
        return [s * r * Math.sin(a), y + 0.126 * Math.cos(a * 2.1), -r * Math.cos(a)];
      };
      beam(arm, black, [0, 0, 0], at(0.24), 0.103, 0.131);
      for (let j = 0; j < 6; j++) {
        const a = j / 6;
        keel(
          arm,
          j % 3 ? carbon : paint,
          [
            [...at(a), 0.126, 0.179],
            [...at(a + 0.081), 0.128, 0.209],
            [...at(a + 0.154), 0.102, 0.152],
          ],
          [0, 1, 0],
        );
        beam(
          arm,
          j === 5 ? garnet : ceramic,
          at(a, 0.524, 0.079),
          at(a + 0.148, 0.524, 0.071),
          0.057,
          0.028,
        );
        if (high) beam(arm, film, at(a, 0.445, 0.026), at(a + 0.145, 0.446, 0.025), 0.034, 0.033);
      }
      keel(arm, iron, [
        [...at(0.941), 0.141, 0.131],
        [s * 0.159, 0.121, 0.589, 0.128, 0.113],
        [s * 0.091, 0.083, 0.674, 0.046, 0.037],
      ]);
      beam(arm, garnet, [s * 0.125, 0.091, 0.539], [s * 0.076, 0.067, 0.676], 0.022, 0.027);
      if (high) lattice(arm, [s * 0.064, 0, -0.022], at(0.512), [0, 0.073, 0], [0, 0.058, 0], 4, 0.017);
    }
    emitter(0.683, 0.122);
  } else if (relay) {
    // A folded interferometer: the longest whiskers lie at opposite
    // ends of the comb, leaving a deep notch between the two fields.
    keel(pivot, black, [
      [0, 0.017, 0.071, 0.249, 0.142],
      [0, 0.129, -0.053, 0.204, 0.226],
      [0, 0.211, -0.235, 0.138, 0.083],
    ]);
    lens(pivot, [0, 0.161, -0.059], 0.141);
    for (const s of sides) {
      const panel = group(pivot, 'comb' + s, [s * 0.103, 0.157, -0.128]);
      pin(panel, [0, 0, 0], 0.071);
      keel(
        panel,
        paint,
        [
          [0, 0.011, 0, 0.127, 0.149],
          [s * 0.293, 0.115, -0.048, 0.129, 0.109],
          [s * 0.513, 0.201, -0.17, 0.062, 0.044],
        ],
        [0, 0, 1],
      );
      for (let j = 0; j < 7; j++) {
        const u = j / 6,
          h = 0.248 + 0.403 * u * u;
        const at = (offset) => [
          s * (0.052 + 0.451 * u),
          0.019 + 0.167 * u + offset,
          -0.092 * u - 0.081 * u * u,
        ];
        const tip = add(at(h), [s * 0.058 * u, 0, -0.099 - 0.117 * u]);
        keel(panel, j % 3 ? carbon : iron, [
          [...at(0), 0.052, 0.069],
          [...at(h * 0.174), 0.063, 0.09],
          [...tip, 0.025, 0.029],
        ]);
        if (high) beam(panel, ceramic, at(0.03), add(tip, [0, -0.033, 0.035]), 0.012, 0.011);
        ball(panel, j === 6 || j === 0 ? garnet : light, tip, 0.014, null, 6);
      }
      if (high)
        lattice(
          panel,
          [0, -0.073, 0],
          [s * 0.4, 0.094, -0.095],
          [0, 0.079, 0],
          [0, 0.069, -0.016],
          6,
          0.015,
        );
    }
    for (const s of sides)
      keel(frame, iron, [
        [s * 0.093, -0.024, 0.036, 0.102, 0.112],
        [s * 0.121, 0.017, 0.228, 0.088, 0.111],
        [s * 0.073, 0.003, 0.422, 0.018, 0.048],
      ]);
    emitter(0.455, 0.074);
  } else {
    // Two inclined masses counterbalance a long optical cavity.
    // A suspended secondary optic converges as both bearings lock.
    keel(pivot, black, [
      [0, -0.025, 0.119, 0.289, 0.172],
      [0, 0.038, -0.134, 0.47, 0.268],
      [0, 0.297, -0.369, 0.37, 0.217],
      [0, 0.568, -0.393, 0.186, 0.082],
    ]);
    const eye = group(pivot, 'splitter', [0, 0.59, -0.191]);
    ring(eye, edge, [0, 0, 0], 0.169, 0.021, face);
    lens(eye, [0, 0, 0], 0.123);
    for (const s of sides) {
      const tower = group(pivot, 'vault' + s, [s * 0.187, 0.009, -0.202]);
      const apex = [s * 0.003, 1.018, -0.352];
      keel(tower, carbon, [
        [0, -0.079, 0.04, 0.197, 0.274],
        [s * 0.178, 0.266, -0.017, 0.29, 0.341],
        [s * 0.249, 0.528, -0.172, 0.221, 0.289],
        [...apex, 0.054, 0.066],
      ]);
      keel(tower, paint, [
        [s * 0.026, 0.056, 0.186, 0.143, 0.069],
        [s * 0.125, 0.271, 0.154, 0.184, 0.067],
        [s * 0.19, 0.506, -0.027, 0.153, 0.064],
        [...add(apex, [0, 0.003, 0.028]), 0.044, 0.064],
      ]);
      beam(tower, ceramic, [s * 0.292, 0.526, -0.099], [s * 0.012, 1.024, -0.356], 0.028, 0.039);
      beam(tower, ruby, [s * 0.132, 0.41, -0.066], [s * -0.012, 0.991, -0.342], 0.016, 0.025);
      if (high) {
        for (let j = 0; j < 7; j++) {
          const p = [s * (0.131 - j * 0.02), 0.51 + 0.059 * j, -0.069 - 0.035 * j];
          beam(tower, iron, p, add(p, [s * 0.087, 0.005, -0.036]), 0.017, 0.026);
        }
        lattice(tower, [s * 0.121, 0.32, -0.17], apex, [0, 0, -0.113], [0, -0.12, -0.036], 7, 0.017);
      }
      const rail = group(frame, 'inductor' + s, [s * 0.106, 0, 0]);
      keel(rail, black, [
        [s * 0.117, 0, -0.178, 0.149, 0.248],
        [s * 0.176, 0, 0.185, 0.201, 0.319],
        [s * 0.111, 0, 0.485, 0.107, 0.22],
        [s * 0.059, 0.018, 0.931, 0.028, 0.041],
      ]);
      keel(rail, paint, [
        [0, 0.077, -0.146, 0.115, 0.065],
        [s * 0.155, 0.151, 0.188, 0.153, 0.143],
        [s * 0.084, 0.11, 0.542, 0.107, 0.035],
        [s * 0.038, 0.029, 0.864, 0.029, 0.026],
      ]);
      for (let j = 0; j < 6; j++) {
        const q = [s * (0.155 - 0.021 * j), 0, 0.264 + j * 0.094];
        box(rail, j === 5 ? ceramic : iron, q, [0.131, 0.314 - 0.035 * j, 0.053], [0, -s * 0.189, 0]);
      }
      beam(rail, garnet, [s * 0.063, 0.039, 0.222], [s * 0.006, 0.009, 0.911], 0.021, 0.023);
    }
    emitter(0.936, 0.163);
  }
}

export function refractionPose(b, p, beat, held) {
  if (b.pulseHub) b.pulseHub.rotation.z = 0.426 * p.time + 1.102 * p.charge;
  if (b.splitter) {
    b.splitter.rotation.z = beat * 0.15;
    b.splitter.position.y = 0.59 + 0.043 * Math.cos(beat) - 0.065 * held;
  }
  for (const s of sides) {
    const comb = b['comb' + s],
      arc = b['returnArc' + s],
      tower = b['vault' + s];
    if (comb) {
      comb.rotation.x = -0.086 + 0.061 * Math.sin(beat * 0.724) - 0.253 * p.run;
      comb.rotation.z = s * (0.18 * p.run - 0.084 * (1 - p.run) + 0.087 * Math.sin(beat * 0.391));
    }
    if (arc) arc.rotation.z = s * (0.091 * Math.sin(beat) + 0.23 * p.charge - 0.156 * p.kick);
    if (tower) {
      tower.rotation.z = s * (0.081 * held - 0.214 * p.charge + 0.077 * p.kick);
      b['inductor' + s].position.x = s * (0.106 + 0.034 * p.kick - 0.039 * p.charge);
    }
  }
}
