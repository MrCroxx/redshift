import {
  PI,
  tau,
  point,
  add,
  lerp,
  path,
  sides,
  bone,
  ash,
  ivory,
  lip,
  flesh,
  muscle,
  scar,
  gold,
  frost,
} from './craft.js';

const chalk = [0xc6b497, 0.12, 0.67, 0, 1],
  enamel = [0x785d46, 0.23, 0.48, 0, 0.64],
  wet = [0x361c19, 0.09, 0.32],
  mineral = [0x417775, 0.21, 0.29, 0.17];

// Mineralised plates have a rolled pale rim and a pigmented hinge.
// Growth rings follow the curvature of each plate, including the spikes.
export function calcites(kind, c, { feet, eyes, chimney }) {
  const { body, high, group, ball, sheet, tube, ring, paint, light } = c;
  function valve(g, surface, mat, n = 12) {
    const w = high ? 24 : 9,
      h = high ? n : 6;
    sheet(g, mat, w, h, surface, [1.2, 1.3]);
    // Dark underside turns under the front lip, without sealing negative space.
    sheet(g, lip, high ? 12 : 5, high ? 6 : 4, (u, v) => surface(u, v, -0.025), [0.72, 0.9], true);
    for (const edge of [0, 1]) {
      tube(
        g,
        edge ? ivory : ash,
        path(w, (u) => surface(u, edge, -0.008)),
        edge ? 0.021 : 0.014,
        0.016,
        high ? 6 : 4,
        w,
      );
      tube(
        g,
        bone,
        path(h, (v) => surface(edge, v, -0.01)),
        0.015,
        0.012,
        5,
        h,
      );
    }
    if (high)
      for (let j = 1; j < 7; j++) {
        const t = j / 7;
        tube(
          g,
          j === 3 ? chalk : ash,
          path(h, (v) => surface(t, 0.055 + 0.868 * v, 0.004)),
          0.011,
          0.0021,
          5,
          h,
        );
      }
  }
  function barb(g, a, b, w, m) {
    const d = lerp(a, b, 0.45);
    const curve = [a, add(d, [0, 0.62 * w, -0.26 * w]), b];
    tube(
      g,
      m,
      curve,
      (v) => w * (1 - 0.993 * v) ** 0.771 * (1 + 0.096 * Math.cos(v * 31)),
      null,
      high ? 8 : 5,
      high ? 12 : 6,
    );
    if (high) {
      tube(g, enamel, [lerp(d, b, 0.46), lerp(d, b, 0.79), b], w * 0.341, 0.001, 6, 7);
      ball(g, lip, a, [w * 1.126, w * 0.98, w * 1.241], null, 9);
    }
  }
  function urchin() {
    feet(group(body, 'occupant'), 0.474, 8);
    const back = group(body, 'mantle', [0, 0.246, 0]);
    const head = group(back, 'Turret', [0, 0.026, 0]);
    ball(head, muscle, [0, 0.095, -0.031], [0.486, 0.271, 0.481]);
    eyes(head, [0, 0.013, 0.47], 0.166);
    // Broad aboral dome, split into ten tapering ambulacral fields.
    // The paired spines are absent in the firing notch at the front.
    const band = group(head, 'ambulacra', [0, 0, 0]);
    for (let j = 0; j < 10; j++) {
      const a = ((j + 0.5) * tau) / 10;
      const section = (u, v, bias = 0) => {
        const angle = a + 0.625 * (u - 0.5) + 0.11 * (v - 0.5);
        const t = v * PI * 0.547;
        const step = Math.sin(PI * u);
        const ribs = 0.5 + 0.5 * Math.cos(tau * (u * 6 + v * 0.083));
        const r = 0.127 + 0.427 * Math.sin(t) + 0.061 * step * v + 0.018 * ribs + bias;
        return [
          ...point(r, angle, 0.043 + 0.384 * Math.cos(t) + 0.046 * step + 0.02 * ribs + bias),
          0.724 + 0.19 * ribs,
        ];
      };
      valve(band, section, j % 5 === 0 ? paint : j % 2 ? chalk : bone);
      for (let i = 0; i < 2; i++) {
        const short = j === 0 || j === 9;
        const y = (i ? 0.392 : 0.822) + 0.112 * Math.sin(a * 3);
        const start = section(i ? 0.571 : 0.403, i ? 0.74 : 0.39, 0.014);
        const tip = point(i ? 0.865 : 0.692, a + 0.104, short ? y * 0.471 : y);
        barb(band, start, tip, i ? 0.059 : 0.089, i ? ash : ivory);
        if (high)
          for (let m = 0; m < 3; m++)
            ball(
              band,
              m === 2 ? light : wet,
              section(0.197, 0.306 + i * 0.28 + m * 0.079, 0.01),
              0.026,
              null,
              7,
            );
      }
    }
    ball(head, muscle, [0, 0.411, 0.086], [0.151, 0.19, 0.147]);
    const shooter = group(head, 'recoil', [0, 0.538, 0.139], [-0.213, 0, 0]);
    ball(shooter, flesh, [0, 0, -0.042], [0.153, 0.122, 0.209]);
    for (let j = 0; j < 5; j++) {
      const a = (j * tau) / 5;
      const spoke = (r, z, spin) => [r * Math.sin(a + spin), r * Math.cos(a + spin), z];
      tube(
        shooter,
        j % 2 ? bone : ivory,
        [
          spoke(0.095, -0.123, 0),
          spoke(0.148, 0.027, 0.32),
          spoke(0.086, 0.212, 0.401),
          spoke(0.053, 0.423, 0.57),
        ],
        0.073,
        0.013,
      );
    }
    tube(
      shooter,
      mineral,
      [
        [0, 0, 0.051],
        [0, 0, 0.325],
        [0, 0, 0.511],
      ],
      0.099,
      0.003,
    );
    ring(shooter, frost, [0, 0, 0.272], 0.059, 0.012, [0, 0, 0]);
    group(shooter, 'muzzle', [0, 0, 0.529]);
  }
  function borer() {
    feet(group(body, 'occupant'), 0.581, 12);
    const mantle = group(body, 'mantle', [0, 0.356, 0]);
    const head = group(mantle, 'Turret');
    ball(head, scar, [0, 0.028, -0.079], [0.594, 0.342, 0.742]);
    // Seven overlapping transverse valves, like a chiton. The dark
    // muscular girdle is continuous around a low, blunt wedge.
    for (let j = 0; j < 7; j++) {
      const f = j / 6,
        z = 0.39 - 0.973 * f;
      const span = 0.717 - 0.367 * f ** 2;
      const arch = 0.567 - 0.248 * f ** 2;
      const layer = (u, v, d = 0) => {
        const a = (u - 0.5) * 3.159;
        const t = Math.cos(a);
        const mark = 0.5 + 0.5 * Math.sin(tau * (u * 13.88 - 0.276 * v + 0.267 * f));
        const rib = 0.116 * Math.exp(-a * a * 14) + 0.024 * mark;
        return [
          Math.sin(a) * (span + 0.037 * v + 0.021 * mark + d),
          (arch + rib + 0.114 * v + d) * t - 0.106 + 0.057 * (1 - f) + 0.039 * v,
          z - 0.242 * v - 0.134 * (1 - t) + 0.081 * t * t * (1 - v),
          0.691 + 0.23 * mark + 0.079 * v,
        ];
      };
      const g = group(head, 'tergite' + j);
      valve(g, layer, j === 1 || j === 5 ? paint : j % 2 ? bone : chalk);
      for (const s of sides) {
        const p = layer(0.5 + s * 0.331, 0.745);
        barb(g, p, add(p, [s * 0.136, 0.144, -0.18]), 0.082, ash);
        if (high) {
          tube(
            g,
            enamel,
            path(9, (t) => layer(0.5 + s * (0.219 + 0.071 * t), t, 0.007)),
            0.025,
            0.004,
          );
          for (let i = 0; i < 3; i++)
            ball(
              g,
              i === 2 ? mineral : lip,
              layer(0.5 + s * (0.419 + i * 0.023), 0.613, 0.008),
              0.023,
              null,
              8,
            );
        }
      }
    }
    for (const s of sides) {
      eyes(head, [s * 0.364, 0.139, 0.436], 0.156);
      tube(
        head,
        muscle,
        [
          [s * 0.225, 0.026, 0.34],
          [s * 0.412, -0.038, 0.386],
          [s * 0.501, -0.091, 0.538],
        ],
        0.238,
        0.141,
      );
      barb(head, [s * 0.521, -0.04, 0.421], [s * 0.531, 0.14, 0.802], 0.126, ivory);
    }
    const throat = group(head, 'recoil', [0, 0.017, 0.38]);
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.387;
      const start = [0.489 * Math.sin(a), 0.439 * Math.cos(a), 0.311];
      const end = [0.393 * Math.sin(a), 0.322 * Math.cos(a), 0.65];
      tube(
        head,
        i % 2 ? ash : ivory,
        [start, add(lerp(start, end, 0.53), [0, 0.05, 0.059]), end],
        0.102,
        0.048,
      );
      if (high)
        tube(
          head,
          lip,
          [start, add(lerp(start, end, 0.53), [0, 0.124, 0.059]), add(end, [0, 0.045, 0])],
          0.012,
          0.009,
          5,
        );
    }
    ball(throat, wet, [0, 0, 0.143], [0.399, 0.346, 0.276]);
    const tooth = group(throat, 'radula', [0, 0, 0.231]);
    // Exposed counter-raked mineral teeth. The grinding face turns
    // inside a fixed collar. It never telescopes through the target.
    for (let row = 0; row < 2; row++) {
      const mat = row ? ivory : ash,
        n = row ? 7 : 11,
        r = row ? 0.172 : 0.329;
      ring(tooth, row ? mineral : lip, [0, 0, row * 0.104 + 0.076], r, 0.054, [0, 0, 0]);
      for (let i = 0; i < n; i++) {
        const offset = (i * tau) / n;
        const fang = (s, a, z) => [
          Math.sin(offset + a) * r * s,
          Math.cos(offset + a) * r * s,
          z + row * 0.113,
        ];
        tube(
          tooth,
          i % 4 ? mat : chalk,
          [
            fang(1, 0, 0.032),
            fang(1.08, 0.041, 0.128),
            fang(0.92, 0.235, 0.211),
            fang(0.591, 0.527, 0.292),
          ],
          r * 0.239,
          0.008,
          high ? 9 : 5,
          high ? 13 : 6,
        );
        if (high) ball(tooth, i % 2 ? ash : enamel, fang(1, 0, 0.029), r * 0.265, null, 9);
      }
    }
    ball(tooth, gold, [0, 0, 0.209], [0.109, 0.109, 0.111]);
    group(throat, 'muzzle', [0, 0, 0.656]);
  }

  function roost() {
    ball(body, muscle, [0, 0.137, 0], [0.692, 0.186, 0.669]);
    for (let j = 0; j < 9; j++) {
      const a = (j * tau) / 9;
      tube(
        body,
        j % 2 ? scar : flesh,
        [point(0.267, a, 0.286), point(0.489, a + 0.076, 0.117), point(0.819, a - 0.167, 0.044)],
        0.146,
        0.035,
      );
      if (high)
        chimney(body, point(0.508, a, 0.145), 0.063, 0.208 + 0.116 * Math.cos(a * 2) ** 2, [
          0.169 * Math.sin(a),
          0.169 * Math.cos(a),
        ]);
    }
    // Between old calcium sheets a polished nacreous core is visible
    // through the three scrolls of discarded armour.
    for (let j = 0; j < 16; j++) {
      const a = (j * tau) / 16;
      const rim = point(0.624, a, 0.162);
      tube(
        body,
        j % 3 ? bone : ash,
        [point(0.461, a - 0.077, 0.321), rim, point(0.733, a + 0.255, 0.074)],
        0.082,
        0.008,
        high ? 8 : 5,
        11,
      );
      if (high) ball(body, lip, rim, 0.058);
    }
    const pearl = group(body, 'sample', [0, 0.864, 0]);
    ball(pearl, mineral, [0, 0, 0], [0.348, 0.617, 0.355]);
    for (let j = 0; j < 9; j++) {
      const a = (j * tau) / 9;
      tube(
        pearl,
        j % 2 ? frost : ivory,
        path(16, (t) => point(0.373 * Math.sin(t * PI), a + t * 0.812, -0.59 * Math.cos(t * PI))),
        0.019,
        0.007,
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3;
      const petal = group(body, 'frond' + i, point(0.249, a, 0.16), [0, a, 0, 'YXZ']);
      const l = 1.6 - 0.213 * i;
      const fold = (u, v, d = 0) => {
        const theta = (u - 0.5) * (1.83 - 0.88 * v * v) + v * 1.699;
        const stripe = (0.5 + 0.5 * Math.cos(tau * (8 * u - 0.203 * v + 0.151 * Math.cos(v * 6)))) ** 2;
        const r = 0.537 + 0.084 * Math.sin(v * tau) - 0.113 * v ** 1.5 + 0.057 * stripe + d;
        return [
          r * Math.sin(theta),
          l * v * (0.623 + 0.39 * Math.sin(PI * u) ** 0.68) + 0.081 * u,
          r * Math.cos(theta) - 0.249,
          0.706 + 0.29 * stripe,
        ];
      };
      valve(petal, fold, i === 2 ? chalk : bone, 28);
      tube(
        petal,
        paint,
        path(24, (t) => fold(0.04, t, 0.012)),
        0.05,
        0.021,
      );
      for (let j = 0; j < 6; j++) {
        const p = fold(0.135, 0.168 + j * 0.117, 0.008);
        barb(petal, p, add(p, [-0.141, 0.177, 0.061]), 0.072, ivory);
        if (high)
          tube(
            petal,
            j % 3 ? ash : paint,
            path(13, (t) => fold(t, 0.202 + 0.105 * j + 0.021 * Math.sin(t * PI), 0.021)),
            0.012,
            0.002,
            5,
            16,
          );
      }
    }
  }
  if (kind === 'urchin') urchin();
  else if (kind === 'borer') borer();
  else roost();
}

export function calcitePose(parts, u, p, beat) {
  if (parts.ambulacra) {
    const lift = 0.022 * Math.sin(beat * 0.79) + 0.079 * p.charge - 0.131 * p.kick;
    parts.ambulacra.scale.set(1 - lift * 0.27, 1 + lift, 1 - lift * 0.27);
  }
  if (parts.radula) {
    // The pitch of the plates propagates backwards from the bite.
    for (let i = 0; i < 7; i++) {
      const plate = parts['tergite' + i];
      plate.position.y = 0.014 * Math.sin(beat - i * 0.407) - 0.038 * p.kick * Math.cos(i * 0.516);
      plate.rotation.x = -0.041 * p.charge * Math.cos(0.214 * i);
    }
    const grind = 1 - Math.exp(-Math.min(1.4, p.fired) * 6);
    parts.radula.rotation.z = 0.19 * p.time + grind * Math.PI * 2 - 0.31 * p.charge;
  }
  if (u.kind === 'spire') {
    const phase = p.time * 1.361;
    parts.sample.position.y = 0.854 + 0.057 * Math.sin(phase);
    parts.sample.rotation.y = p.time * (u.project ? 1.064 : 0.348);
    for (let i = 0; i < 3; i++) {
      const panel = parts['frond' + i];
      panel.rotation.set(
        -(u.project ? 0.109 : 0.036) * (0.5 + 0.5 * Math.cos(phase + i * 0.327)),
        (i * tau) / 3,
        0,
        'YXZ',
      );
    }
  }
}
