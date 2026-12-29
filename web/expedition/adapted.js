// Independent shells for four different diets. The exposed foot keeps its
// gait while the inner membrane slews the entire test toward the target.
import {
  bone,
  ash,
  ivory,
  lip,
  scar,
  flesh,
  muscle,
  voids,
  frost,
  PI,
  tau,
  sides,
  point,
  path,
  add,
} from './craft.js';
import { nacre } from './pelagic.js';
const patina = [0x286467, 0.16, 0.39],
  gill = [0xb59c83, 0.07, 0.72, 0, 1],
  resin = [0x90b048, 0.19, 0.3, 0.28],
  nectar = [0xc9fa76, 0.22, 0.26, 1.16];

export function adapted(kind, c, { feet, eyes, spire, chimney }) {
  const { body, paint, light, group, ball, ring, rod, sheet, tube, high } = c;
  const { shell, tooth, opening } = nacre(c);
  const feed = kind === 'leech',
    cone = kind === 'slug',
    roof = kind === 'aegis';
  const radius = feed ? 0.397 : cone ? 0.449 : roof ? 0.69 : 0.643;
  feet(group(body, 'occupant'), radius, feed ? 7 : cone ? 8 : 11);
  const mantle = group(body, 'mantle', [0, radius * 0.59, 0]);
  const top = group(mantle, 'Turret');
  ball(top, flesh, [0, 0.023, 0], [radius * 0.87, radius * 0.43, radius * 0.929]);
  function aperture(y, z, length, w) {
    const tubeRoot = group(top, 'recoil', [0, y, z]);
    tube(
      tubeRoot,
      scar,
      [
        [0, 0, -0.132],
        [0, 0, length * 0.52],
        [0, 0, length - 0.088],
      ],
      w * 1.24,
      w * 0.66,
    );
    const lips = group(tubeRoot, 'collarValve', [0, 0, length - 0.036]);
    opening(lips, [0, 0, 0], w);
    group(tubeRoot, 'muzzle', [0, 0, length + 0.057]);
    return tubeRoot;
  }
  if (feed) {
    // Eight shingled plates, a buried rasp, no telescoping limb.
    ball(top, muscle, [0, 0.094, -0.062], [0.281, 0.142, 0.463]);
    for (let i = 0; i < 7; i++) {
      const z = 0.34 - i * 0.127,
        u = i / 6,
        w = 0.266 + 0.148 * Math.sin(PI * (0.09 + 0.866 * u));
      const part = high && i % 2 === 1 ? group(top, 'scale' + i) : top;
      const fn = (s, v) => {
        const a = (s - 0.5) * 2;
        return [
          a * w * (0.883 + 0.155 * v),
          0.073 + (0.148 + 0.134 * Math.sin(u * PI) + 0.084 * v) * (1 - a * a) + 0.04 * v,
          z + 0.105 * (1 - v) - 0.094 * v - 0.103 * (1 - a * a) * v + 0.091 * a * a,
        ];
      };
      shell(part, i === 1 || i === 5 ? paint : i % 2 ? gill : bone, fn, high ? 6 : 4, 0.009);
      if (high || !(i % 2))
        for (const side of sides) {
          const foot = fn(side > 0 ? 1 : 0, 0.67);
          tooth(part, foot, add(foot, [side * 0.084, -0.068, -0.133]), 0.046, ash);
        }
    }
    const mouth = aperture(0.094, 0.269, 0.226, 0.145);
    const wheel = group(mouth, 'rasp', [0, 0, 0.185]);
    ring(wheel, lip, [0, 0, 0], 0.132, 0.027, [0, 0, 0]);
    for (let j = 0; j < 12; j++) {
      const a = (j * PI) / 6;
      const at = (r, d, z) => [Math.sin(a + d) * r, Math.cos(a + d) * r, z];
      rod(wheel, j % 3 ? ivory : patina, at(0.135, 0, 0.011), at(0.094, 0.21, 0.065), 0.027, 0.004);
    }
    for (const s of sides) {
      eyes(top, [s * 0.159, 0.169, 0.422], 0.085);
      tube(
        top,
        ash,
        [
          [s * 0.124, 0.164, 0.292],
          [s * 0.172, 0.208, 0.381],
          [s * 0.252, 0.178, 0.463],
        ],
        0.032,
        0.004,
      );
    }
  } else if (cone) {
    // A single, off-axis helicoid, interrupted by the narrow slot
    // where the harpoon rests. The opening follows the animal's gaze.
    const pot = group(top, 'conch', [0, 0.05, -0.049], [-0.61, 0.097, -0.238]);
    spire(pot, [0, 0.037, 0], 0.375, 0.985, bone, 4.86);
    ball(top, lip, [0, 0.087, -0.05], [0.342, 0.175, 0.352]);
    for (const side of sides) {
      const edge = (u, v) => {
        const a = (0.109 + u * 1.67) * side,
          m = 0.215 + 0.196 * Math.sin(v * PI * 0.775);
        return [
          Math.sin(a) * m,
          0.037 + 0.465 * (1 - v) ** 1.34 + 0.095 * Math.sin(PI * u),
          Math.cos(a) * m + 0.036 - 0.191 * (1 - v),
        ];
      };
      shell(top, side > 0 ? ash : paint, edge, 7, 0.014);
      tube(
        top,
        patina,
        path(13, (t) => edge(0.042, t)),
        0.034,
        0.023,
      );
      eyes(top, [side * 0.17, 0.152, 0.334], 0.094);
    }
    const gun = aperture(0.085, 0.302, 0.401, 0.078);
    for (const side of sides) {
      tooth(gun, [side * 0.105, 0.026, 0.059], [side * 0.041, 0.057, 0.434], 0.046, ivory, [
        side * 0.015,
        0.035,
        0.02,
      ]);
      tube(
        gun,
        patina,
        [
          [side * 0.084, 0.015, 0.006],
          [side * 0.053, -0.042, 0.258],
          [side * 0.027, -0.036, 0.365],
        ],
        0.024,
        0.008,
      );
    }
  } else if (roof) {
    // Three overlapping growth fronts spread toward the rear. The
    // outer pair lift when the animal braces over its neighbours.
    ball(top, muscle, [0, 0.184, -0.049], [0.657, 0.307, 0.569]);
    for (const s of sides) {
      const skirt = group(top, 'skirt' + s, [s * 0.168, 0.031, 0.018]);
      const plate = (u, v) => {
        const a = 0.122 + u * 2.545;
        const r = 0.113 + 0.672 * Math.sin(PI * v * 0.59) + 0.041 * Math.sin(PI * u);
        return [
          s * (r * Math.sin(a) + 0.045 * v),
          0.494 * (1 - v * v) + 0.044 * Math.sin(u * PI * 3) * v + 0.056 * Math.sin(PI * u) - 0.047 * v,
          0.923 * r * Math.cos(a) - 0.147 * u + 0.035,
        ];
      };
      shell(skirt, bone, plate, high ? 14 : 8, 0.019);
      for (let j = 0; j < 3; j++) {
        const at = (v) => plate(v, 0.904 + j * 0.032);
        tube(
          skirt,
          j === 1 ? paint : j ? lip : ivory,
          path(24, at),
          j === 1 ? 0.031 : 0.019,
          0.018,
          7,
          26,
        );
      }
      for (let i = 1; i < 9; i++) {
        const base = plate(i * 0.107, 0.938);
        tooth(
          skirt,
          base,
          add(base, [s * (0.084 + 0.029 * Math.cos(i * 1.72)), -0.131, -0.119]),
          0.049,
          ash,
        );
        if (high || i % 2)
          ball(skirt, i === 3 || i === 4 ? frost : patina, plate(i * 0.107, 0.859), 0.025, null, 7);
      }
    }
    shell(
      top,
      ash,
      (u, v) => {
        const x = 2 * u - 1;
        return [
          x * (0.303 + 0.128 * Math.sin(PI * v)),
          0.274 + 0.443 * Math.sin(PI * (0.056 + 0.827 * v)) - 0.124 * x * x,
          0.627 - 1.37 * v - 0.162 * x * x * Math.cos(PI * v),
        ];
      },
      10,
      0.016,
    );
    for (const side of sides) eyes(top, [side * 0.138, 0.26, 0.583], 0.099);
    aperture(0.126, 0.429, 0.31, 0.119);
  } else {
    // A paired reservoir feeds the central vent. Pressure builds in
    // sequence from the low posterior lobes to the transparent neck.
    for (const s of sides) {
      const bladder = group(top, 'ampulla' + s, [s * 0.297, 0.29, -0.083]);
      ball(bladder, resin, [0, 0.041, 0], [0.273, 0.377, 0.418]);
      const cage = (u, v) => {
        const a = v * PI;
        const b = u * PI * 1.396 + 0.153;
        return [
          s * 0.292 * Math.cos(a),
          0.037 + 0.413 * Math.sin(a) * Math.sin(b),
          0.475 * Math.sin(a) * Math.cos(b),
        ];
      };
      shell(bladder, s === 1 ? ash : paint, cage, 7, 0.016);
      for (let j = 0; j < 4; j++) {
        const x = s * (0.349 + 0.063 * j),
          y = 0.131 + 0.088 * Math.sin((j * PI) / 3);
        if (!high) {
          tube(
            top,
            ash,
            [
              [x, y, -0.22 + 0.137 * j],
              [x, 0.53, -0.33 + 0.137 * j],
              [x + s * 0.101, 0.621 + 0.27 * Math.sin((PI * j) / 3) + j * 0.026, -0.431 + 0.137 * j],
            ],
            0.083,
            0.096,
            7,
            8,
          );
          continue;
        }
        chimney(
          top,
          [x, y, -0.22 + 0.137 * j],
          0.104 - 0.009 * j,
          0.527 + 0.245 * Math.sin((PI * j) / 3) + j * 0.026,
          [s * 0.094, -0.217],
        );
      }
      eyes(top, [s * 0.179, 0.106, 0.525], 0.109);
    }
    shell(
      top,
      ash,
      (u, v) => {
        const a = (u - 0.5) * 2;
        return [
          0.494 * a * (1 - 0.399 * v),
          0.049 + 0.418 * (1 - v) * Math.cos(a * 1.461) + 0.165 * (1 - v),
          0.541 - 0.337 * (1 - v) ** 2 - 0.283 * a * a + 0.053 * Math.cos(2 * PI * u),
        ];
      },
      10,
      0.019,
    );
    const stem = group(top, 'stem', [0, 0.091, -0.227]);
    tube(
      stem,
      lip,
      [
        [0, 0, 0],
        [0, 0.375, 0.011],
        [0, 0.74, 0.168],
        [0, 0.856, 0.329],
      ],
      0.275,
      0.118,
    );
    for (let i = -3; i <= 3; i++) {
      const x = 0.069 * i;
      tube(
        stem,
        i % 2 ? patina : bone,
        [
          [x, 0, -0.137],
          [x, 0.383, -0.17 + 0.009 * i * i],
          [x * 0.83, 0.829, 0.094],
          [x * 0.42, 0.908, 0.305],
        ],
        0.052,
        0.026,
      );
    }
    const gun = aperture(0.954, 0.059, 0.507, 0.149);
    ball(gun, resin, [0, 0, 0.117], [0.178, 0.175, 0.239]);
    for (let j = 0; j < 6; j++) {
      const a = (PI * j) / 3;
      const at = (r, z) => [r * Math.sin(a), r * Math.cos(a), z];
      tube(
        gun,
        j % 2 ? ivory : ash,
        [at(0.154, 0.008), at(0.178, 0.189), at(0.121, 0.313), at(0.165, 0.484)],
        0.069,
        0.031,
      );
      if (j % 2) ball(gun, nectar, at(0.174, 0.396), 0.025);
    }
  }
}

export function adaptedPose(b, p, beat) {
  const wave = Math.sin(beat);
  b.collarValve.scale.setScalar(1 + 0.034 * wave + 0.216 * p.charge - 0.169 * p.kick);
  if (b.rasp) {
    b.rasp.rotation.z = -0.122 * wave + 0.467 * p.charge - 1.109 * p.kick;
    for (let i = 1; i < 6; i += 2)
      if (b['scale' + i])
        b['scale' + i].position.y = 0.021 * Math.sin(beat + p.distance * 9 - i) * (p.run + 0.12);
  } else if (b.conch) b.conch.rotation.x = b.conch.userData.rest.r.x - 0.047 * wave + 0.109 * p.kick;
  for (const s of sides) {
    const skirt = b['skirt' + s],
      lobe = b['ampulla' + s];
    if (skirt) skirt.rotation.z = s * (0.041 * wave + 0.112 * p.run - 0.084 * p.charge);
    if (lobe) {
      const pump = 0.036 * Math.sin(beat + s * 0.48) + 0.165 * p.charge - 0.131 * p.kick;
      lobe.scale.set(1 + pump * 0.41, 1 + pump, 1 + pump * 0.635);
    }
  }
}
