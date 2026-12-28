// All research equipment is articulated on the same platform and with
// the same surface shaders as the units it upgrades. No baked animations.
import {
  ash,
  black,
  bone,
  copper,
  craft,
  claywork,
  edge,
  flesh,
  frost,
  garnet,
  gold,
  iron,
  ivory,
  lip,
  muscle,
  path,
  PI,
  point,
  scar,
  sides,
  tau,
  voids,
} from './craft.js';

export function laboratory(u, high) {
  const c = u.faction === 'shell' ? claywork(u.team, high) : craft(u.team, high);
  if (u.faction === 'human') furnace(c);
  else if (u.faction === 'shell') incubator(c);
  else interferometer(c);
  return c.finish();
}

// A shielded induction crucible, surrounded by two opposed straining
// frames. Faceted buttresses double as housings for the hydraulic rams.
function furnace({ body, high, group, paint, light, box, ball, disc, rod, beam, ring, tube, keel }) {
  const heat = [0xff6516, 0.19, 0.27, 2.1];
  const scale = [0x79553d, 0.79, 0.51];
  const bronze = [0xb89976, 0.78, 0.38];
  disc(body, black, [0, 0.085, 0], 0.705, 0.17, 0.58, 10);
  disc(body, iron, [0, 0.19, 0], 0.584, 0.11, 0.58, 10);
  disc(body, voids, [0, 0.27, 0], 0.475, 0.09, 0.43, 10);
  ring(body, copper, [0, 0.255, 0], 0.472, 0.023);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      r = [0, a, 0];
    box(body, black, point(0.56, a, 0.138), [0.23, 0.19, 0.25], r, 0.023);
    box(body, i % 5 ? iron : paint, point(0.588, a, 0.215), [0.209, 0.087, 0.235], r, 0.019);
    if (high) {
      for (const s of sides)
        rod(
          body,
          edge,
          point(0.622, a + s * 0.104, 0.251),
          point(0.622, a + s * 0.104, 0.267),
          0.018,
          0.018,
          6,
        );
      box(body, i % 5 ? scale : light, point(0.693, a, 0.166), [0.139, 0.024, 0.014], r);
    }
  }
  // A specimen inside the winding is lifted along the furnace axis.
  const stage = group(body, 'sample', [0, 0.57, 0]);
  disc(stage, black, [0, -0.13, 0], 0.231, 0.28, 0.19, 12);
  disc(stage, black, [0, 0.044, 0], 0.195, 0.337, 0.175, 12);
  for (let i = 0; i < 6; i++) {
    ring(stage, i === 5 ? bronze : iron, [0, 0.249 - i * 0.062, 0], 0.197, 0.025);
    ring(stage, i % 2 ? copper : heat, [0, 0.218 - i * 0.062, 0], 0.193, 0.008);
  }
  disc(stage, voids, [0, 0.229, 0], 0.196, 0.013, 0.196, 16);
  ring(stage, heat, [0, 0.247, 0], 0.126, 0.014);
  ring(stage, scale, [0, 0.264, 0], 0.165, 0.021);
  for (const s of sides) {
    for (const d of sides) {
      const foot = [0.494 * s, 0.1, d * 0.472],
        cap = [0.028 * s, 1.528, d * 0.13];
      const A = [s * 0.552, 1.101, d * 0.24],
        B = [s * 0.326, 1.378, d * 0.186];
      keel(
        body,
        iron,
        [
          [...foot, 0.183, 0.199],
          [...A, 0.146, 0.151],
          [...B, 0.119, 0.127],
          [...cap, 0.092, 0.059],
        ],
        [0, 0, 1],
      );
      beam(body, paint, [s * 0.571, 1.119, 0.307 * d], [s * 0.323, 1.399, d * 0.247], 0.073, 0.043);
      beam(body, bronze, [s * 0.323, 1.399, d * 0.246], [s * 0.022, 1.551, 0.174 * d], 0.021, 0.029);
      if (high)
        for (let i = 0; i < 4; i++) {
          const x = s * (0.096 + 0.064 * i);
          beam(
            body,
            scale,
            [x, 1.508 - 0.034 * i, d * 0.162],
            [x, 1.487 - 0.038 * i, -d * 0.082],
            0.023,
            0.014,
          );
        }
    }
    keel(
      body,
      black,
      [
        [s * 0.359, 1.182, -0.195, 0.094, 0.075],
        [s * 0.151, 1.48, -0.325, 0.088, 0.099],
        [s * 0.036, 1.653, -0.236, 0.048, 0.037],
      ],
      [0, 0, 1],
    );
  }
  for (const s of sides) {
    const a = s * 0.405;
    beam(body, iron, [a, 0.21, -0.05], [s * 0.47, 1.08, 0.01], 0.205, 0.41, 0.029);
    beam(body, black, [a, 0.22, 0.28], [s * 0.47, 1.05, 0.061], 0.162, 0.186, 0.018);
    for (const z of sides) {
      const foot = [s * 0.414, 0.13, z * 0.44],
        apex = [s * 0.49, 1.13, z * 0.14];
      beam(body, black, foot, apex, 0.188, 0.119, 0.018);
      beam(body, paint, [s * 0.486, 0.22, z * 0.448], [s * 0.546, 0.93, z * 0.242], 0.121, 0.098, 0.014);
      rod(body, bronze, [s * 0.489, 0.19, z * 0.492], [s * 0.558, 1.064, z * 0.202], 0.026, 0.015);
      if (high)
        for (let k = 0; k < 5; k++) {
          box(
            body,
            iron,
            [s * (0.571 + 0.006 * k), 0.35 + k * 0.093, z * (0.308 - k * 0.023)],
            [0.025, 0.047, 0.12],
            [z * 0.37, 0, 0],
            0.006,
          );
        }
    }
    box(body, black, [s * 0.498, 1.079, 0], [0.234, 0.124, 0.473], [0, 0, s * 0.081], 0.033);
    box(body, scale, [s * 0.524, 1.157, 0], [0.21, 0.062, 0.422], [0, 0, s * 0.21], 0.012);
    for (let j = 0; j < 6; j++)
      box(body, iron, [s * 0.522, 1.203, j * 0.059 - 0.144], [0.155, 0.022, 0.024], [0, 0, s * 0.21]);
    const vise = group(body, 'vise' + s, [s * 0.389, 0.94, 0]);
    rod(vise, black, [s * 0.202, 0, 0], [-s * 0.096, 0, 0], 0.138, 0.14, 10);
    rod(vise, copper, [0, 0, 0], [-s * 0.154, 0, 0], 0.114, 0.069, 10);
    for (let i = 0; i < 4; i++)
      rod(vise, bronze, [-s * i * 0.039, 0, 0], [-s * (i * 0.039 + 0.019), 0, 0], 0.147 - i * 0.012);
    box(vise, heat, [-s * 0.163, 0, 0], [0.018, 0.092, 0.121], null, 0.011);
    tube(
      body,
      black,
      [
        [s * 0.32, 0.24, -0.41],
        [s * 0.37, 0.56, -0.5],
        [s * 0.46, 0.95, -0.34],
        [s * 0.41, 1.03, -0.15],
      ],
      0.045,
    );
    if (high)
      tube(
        body,
        copper,
        [
          [s * 0.28, 0.24, -0.4],
          [s * 0.315, 0.56, -0.49],
          [s * 0.42, 0.95, -0.33],
          [s * 0.36, 1.03, -0.15],
        ],
        0.016,
      );
  }
  for (const s of sides) {
    const x = s * 0.156;
    box(body, black, [x, 0.409, -0.448], [0.192, 0.493, 0.205], null, 0.027);
    for (let i = 0; i < 6; i++)
      box(body, edge, [x, 0.27 + i * 0.064, -0.555], [0.163, 0.02, 0.041], [0.33, 0, 0]);
  }
  box(body, iron, [0, 0.302, 0.448], [0.426, 0.208, 0.222], [0.43, 0, 0], 0.025);
  for (let i = -2; i <= 2; i++)
    box(body, i === 0 ? light : gold, [i * 0.062, 0.39, 0.531], [0.035, 0.021, 0.053], [0.43, 0, 0]);
  ball(body, light, [0.488, 1.24, 0.161], 0.033);
}

// Mineralised irregular shell lips follow logarithmic seams. Three
// growing valves open around a warm vascular sac, each on its own hinge.
function incubator({ body, high, group, light, ball, ring, sheet, tube }) {
  const pearl = [0xffd1a4, 0.14, 0.24, 1.28],
    cord = [0xd99f7f, 0.19, 0.52];
  ball(body, muscle, [0, 0.164, 0], [0.49, 0.178, 0.49]);
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9;
    tube(
      body,
      i % 2 ? scar : flesh,
      path(6, (t) =>
        point(0.31 + 0.384 * t, a + t * t * 0.61, 0.271 * (1 - t) + 0.065 + 0.057 * Math.sin(PI * 2 * t)),
      ),
      0.104,
      0.02,
    );
    const stem = point(0.49, a, 0.159);
    ball(body, i % 3 ? ash : bone, stem, [0.143, 0.175, 0.209], [0.53, a, 0]);
  }
  const egg = group(body, 'sample', [0, 0.752, 0]);
  ball(egg, pearl, [0, 0, 0], [0.247, 0.319, 0.247]);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    tube(
      egg,
      cord,
      path(9, (t) => point(0.253 * Math.sin(t * PI), a + 0.72 * t, -0.313 * Math.cos(t * PI))),
      0.022,
      0.009,
    );
  }
  for (let i = 0; i < 3; i++) {
    const valve = group(body, 'valve' + i, [0, 0.175, 0], [0, (i * tau) / 3, 0]);
    const shape = (u, t, extra = 0) => {
      const flare = Math.sin(PI * t),
        ribs = Math.cos(t * PI * 23 - 2 * u);
      const a = (u - 0.5) * (1.67 + 0.2 * flare) * (1 - t ** 5) + 0.78 * t;
      const r = 0.351 + 0.174 * flare + 0.013 * ribs - 0.185 * t ** 3 + extra;
      const p = point(
        r,
        a,
        t * (1.002 + 0.127 * (i === 0)) + 0.045 * flare * Math.sin(PI * u) + 0.072 * Math.sin(PI * u) * t,
      );
      return [...p, 0.81 + 0.15 * ribs + 0.04 * Math.sin(u * 17)];
    };
    sheet(valve, ivory, high ? 20 : 8, high ? 52 : 23, (u, v) => shape(u, v), [1.5, 2.8]);
    sheet(valve, lip, high ? 16 : 8, high ? 32 : 12, (u, v) => shape(1 - u, v, -0.057), [1.5, 2.8]);
    for (const s of [0, 1]) {
      tube(
        valve,
        bone,
        path(18, (t) => shape(s, t)),
        0.047,
        0.014,
      );
      tube(
        valve,
        i === 1 ? light : scar,
        path(18, (t) => shape(s, t, -0.047)),
        0.019,
        0.01,
      );
    }
    for (const u of [0.25, 0.49, 0.75])
      tube(
        valve,
        bone,
        path(23, (t) => shape(u, t, 0.011)),
        0.026,
        0.004,
      );
    if (high)
      for (let j = 0; j < 7; j++) {
        const v = 0.15 + j * 0.106;
        ball(valve, j === 5 ? pearl : lip, shape(0.18, v, 0.017).slice(0, 3), 0.031 - j * 0.0015);
      }
  }
  ring(body, bone, [0, 0.326, 0], 0.433, 0.051);
}

// Three pointed field vanes, a free-turning split annulus and a suspended
// calibration reference. Each knife-edge is a real, folded section.
function interferometer({ body, high, group, light, paint, disc, ball, ring, beam, rod, box, sheet }) {
  const basalt = [0x12121a, 0.84, 0.33],
    film = [0x878190, 0.9, 0.37];
  disc(body, black, [0, 0.067, 0], 0.603, 0.117, 0.46, 6);
  disc(body, voids, [0, 0.163, 0], 0.465, 0.076, 0.215, 6);
  for (let i = 0; i < 3; i++) {
    const arm = group(body, 'anvil' + i, [0, 0, 0], [0, (tau * i) / 3, 0]);
    beam(arm, iron, [0, 0.176, 0.21], [0, 0.084, 0.661], 0.19, 0.089, 0.014);
    beam(arm, film, [-0.075, 0.21, 0.257], [-0.075, 0.132, 0.651], 0.018, 0.013);
    const vane = (v, s, b) => [
      s * (1 - v) * 0.115 + b * 0.051,
      0.1 + v * 1.33,
      0.368 + 0.218 * Math.sin(PI * 0.82 * v) + b * 0.088 * (1 - v),
    ];
    for (const s of sides) {
      sheet(arm, s > 0 ? basalt : iron, 1, high ? 13 : 6, (u, v) => vane(v, s * (1 - u), u));
      sheet(arm, basalt, 1, high ? 13 : 6, (u, v) => vane(v, s * (1 - u), -u));
      for (let j = 0; j < 5; j++) {
        const a = vane(j * 0.17, s, 0),
          b = vane((j + 1) * 0.17, s, 0);
        rod(arm, j === 1 ? paint : edge, a, b, 0.016, 0.011, 5);
      }
    }
    rod(arm, light, [0.051, 1.284, 0.531], [0.051, 1.45, 0.488], 0.012, 0.003);
    for (let j = 0; j < 5; j++)
      box(
        arm,
        j === 2 ? light : paint,
        [0.05, 0.188 + j * 0.045, 0.499 + j * 0.019],
        [0.067, 0.016, 0.048],
        [0.22, 0.15, 0],
      );
  }
  const dial = group(body, 'dial', [0, 0.78, 0]);
  const horizon = group(dial, 'horizon', [0, 0, 0], [0.38, 0, 0]);
  for (const s of sides) {
    const arc = group(horizon, 'measuring' + s, [0, 0, 0], [0, 0, (s * PI) / 2 + 0.125]);
    ring(arc, iron, [0, 0, 0], 0.368, 0.049, [0, 0, 0], PI - 0.25);
    ring(arc, light, [0, 0, 0.049], 0.361, 0.009, [0, 0, 0], PI - 0.25);
    if (high)
      for (let i = 0; i <= 16; i++) {
        const a = ((PI - 0.25) * i) / 16;
        box(
          arc,
          i % 4 ? film : frost,
          [0.388 * Math.cos(a), 0.388 * Math.sin(a), 0.029],
          [i % 4 ? 0.042 : 0.067, 0.01, 0.018],
          [0, 0, a],
        );
      }
  }
  ring(dial, film, [0, 0, 0], 0.28, 0.013, [0.83, 0.2, 0]);
  const sample = group(body, 'sample', [0, 0.77, 0]);
  for (const s of sides) rod(sample, basalt, [0, 0, 0], [0, 0.265 * s, 0], 0.137, 0.002, 5);
  ring(sample, garnet, [0, 0, 0], 0.132, 0.015);
  disc(body, black, [0, 0.047, 0], 0.134, 0.094, 0.095, 6);
  rod(body, iron, [0, 0.063, 0], [0, 0.242, 0], 0.053, 0.021, 5);
  disc(body, garnet, [0, 0.23, 0], 0.043, 0.029, 0.026, 6);
  for (const s of sides) rod(body, black, [0.271 * s, 0.017, 0.069], [0, 0.194, 0], 0.015, 0.005, 6);
}

export function studyPose(parts, u, t) {
  const active = !!u.project;
  const rest = parts.sample.userData.rest.p;
  const phase = t * 2.3 + u.id;
  if (u.faction === 'human') {
    const lift = (1 + Math.cos(phase)) * 0.5;
    parts.sample.position.y = rest.y + lift * (active ? 0.125 : 0.045);
    for (const s of sides) {
      const vise = parts['vise' + s];
      vise.position.x = vise.userData.rest.p.x - s * (active ? 0.091 : 0.028) * Math.pow(lift, 3);
    }
  } else if (u.faction === 'shell') {
    parts.sample.position.y = rest.y + 0.047 * Math.sin(phase * 0.57);
    for (let i = 0; i < 3; i++) {
      const v = parts['valve' + i];
      // Cloning a 120° yaw can produce the equivalent (π, 60°, π).
      // Keep the shell upright when adding the opening pitch.
      const pitch = (active ? 0.23 : 0.139) + 0.063 * Math.sin(phase * 0.48 + i * 1.39);
      v.rotation.set(pitch, (i * tau) / 3, 0, 'YXZ');
    }
  } else {
    parts.dial.rotation.y = t * (active ? 0.87 : 0.18);
    parts.horizon.rotation.x = 0.69 * Math.sin(phase * 0.59);
    parts.sample.position.y = rest.y + 0.056 * Math.sin(phase * 0.71);
    parts.sample.rotation.y = -0.522 * t;
  }
}
