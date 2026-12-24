import { hinge, pivot, jaw, sweep, spar } from './fork.js';
import { Vector3 } from 'three';
import {
  Tooling,
  sides,
  skin,
  shadow,
  plate,
  frame,
  steel,
  chrome,
  black,
  paint,
  warm,
  glass,
} from './tooling.js';
import { bogie } from './rover.js';

const iron = 0x424247,
  enamel = 0x35353a,
  bone = 0xd8ccb3;
const mix = (a, b, t) => a + (b - a) * t;

// A rolled plate is a sheet with a continuous normal, its own grain direction
// and a recessed return. Edge wear follows the perimeter, not the triangulation.
function sheet(p, nu, nv, sign, point, finish, depth) {
  const start = p.vertices.length,
    normals = [],
    edges = [];
  const rows = Array.from({ length: nv + 1 }, (_, j) =>
    Array.from({ length: nu + 1 }, (_, i) => {
      const v = j / nv,
        u = i / nu;
      return { xyz: point(u, v), u, v };
    }),
  );
  const delta = (a, b) => new Vector3(...a.xyz).sub(new Vector3(...b.xyz));
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const a = rows[j][i];
      const du = delta(rows[j][Math.min(nu, i + 1)], rows[j][Math.max(0, i - 1)]);
      const dv = delta(rows[Math.min(nv, j + 1)][i], rows[Math.max(0, j - 1)][i]);
      a.normal = dv.cross(du).normalize().multiplyScalar(sign);
      a.width = i ? rows[j][i - 1].width + delta(a, rows[j][i - 1]).length() : 0;
      a.length = j ? rows[j - 1][i].length + delta(a, rows[j - 1][i]).length() : 0;
    }
  function face(a, b, c, d, col) {
    const corners = sign > 0 ? [a, b, c, d] : [d, c, b, a];
    p.quad(...corners.map((t) => t.xyz), col);
    p.uv.length -= 12;
    for (const k of [0, 1, 2, 2, 3, 0]) {
      const t = corners[k],
        w = rows[Math.round(t.v * nv)][nu].width,
        l = rows[nv][Math.round(t.u * nu)].length;
      normals.push(...t.normal.toArray());
      edges.push(Math.min(t.width, w - t.width), Math.min(t.length, l - t.length), 1);
      p.uv.push(t.width * 1.23 + 0.08, t.length * 1.23 + 0.41);
    }
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = rows[j],
        b = rows[j + 1];
      face(a[i], b[i], b[i + 1], a[i + 1], typeof finish === 'function' ? finish(i, j) : finish);
    }
  (p.surfaces ??= []).push({ start, normals, edges });
  const rim = [
    ...rows.map((r) => r[0]),
    ...rows[nv].slice(1),
    ...rows
      .slice(0, nv)
      .reverse()
      .map((r) => r[nu]),
    ...rows[0].slice(1, nu).reverse(),
  ];
  if (sign < 0) rim.reverse();
  const recess = (t, f) => t.xyz.map((x, i) => x + depth[i] * f);
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i],
      b = rim[(i + 1) % rim.length];
    p.quad(b.xyz, a.xyz, recess(a, 0.18), recess(b, 0.18), steel);
    p.quad(recess(b, 0.18), recess(a, 0.18), recess(a, 1), recess(b, 1), frame);
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const corners = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
      if (sign < 0) corners.reverse();
      p.quad(...corners.map((t) => recess(t, 1)), shadow);
    }
}

function vault(p, s, d) {
  // Nested load paths spring from one bearing and split over each track.
  for (let i = 0; i < 3; i++) {
    const reach = 0.985 - 0.083 * i,
      height = 0.294 - 0.037 * i;
    sheet(
      p,
      4,
      32,
      -s * d,
      (u, v) => {
        const a = v * 1.414;
        const z = 0.021 + 0.035 * i + reach * (1 - Math.cos(a)) + 0.098 * v;
        const y = 0.218 + height * Math.sin(a * 1.52) + 0.033 * v - 0.179 * v ** 4;
        const breadth = (0.095 - i * 0.024) * (1 - 0.948 * v ** 3);
        return [
          s * (0.528 + 0.03 * i + 0.027 * Math.sin(v * Math.PI) + 0.0026 * Math.sin(u * Math.PI)),
          y + (u - 0.5) * breadth * v,
          d * (z - (u - 0.5) * breadth * (1 - v)),
        ];
      },
      i === 1 ? iron : enamel,
      [-s * 0.117, 0, 0],
    );
  }
  // The deep web joins the arch springs to the central pressure hull.
  sheet(
    p,
    4,
    24,
    -s * d,
    (u, v) => {
      const h = 0.348 + 0.12 * Math.sin(v * 3.38);
      return [s * (0.425 + 0.031 * u), mix(0.212, h, u), d * (0.004 + 0.718 * v)];
    },
    shadow,
    [-s * 0.127, 0, 0],
  );
  for (let i = 0; i < 5; i++) {
    p.hose(
      [
        [s * 0.486, 0.198 + i * 0.009, d * 0.098],
        [s * 0.471, 0.259 + i * 0.012, d * 0.134],
        [s * 0.462, 0.334 + i * 0.011, d * 0.255],
        [s * 0.452, 0.324 + i * 0.008, d * 0.422],
      ],
      0.006,
      i % 3 ? black : steel,
    );
  }
  const hub = [s * 0.594, 0.227, 0];
  p.rod(hub, [s * 0.591, 0.165, d * 0.347], 0.032, frame, 10);
  p.rod([s * 0.589, 0.208, d * 0.082], [s * 0.589, 0.177, d * 0.243], 0.018, chrome, 10);
  for (let i = 0; i < 10; i++) {
    const z = 0.14 + 0.055 * i;
    p.box(0.4 * s, 0.292, d * z, 0.097, 0.127, 0.046, i % 3 ? frame : steel, 0.008, 0.77);
    if (i === 2 || i === 3 || i === 7) p.box(0.451 * s, 0.316, d * z, 0.009, 0.013, 0.021, warm);
  }
  // External trailing arms, wheel bosses and upper tensioner.
  const z = d * 0.491;
  for (const q of [-1, 0, 1]) {
    p.rod([s * 0.62, 0.126, z + 0.184 * q], [s * 0.62, 0.198, z + 0.092 * q - 0.071 * d], 0.017, plate, 8);
    p.rod([0.613 * s, 0.126, z + 0.184 * q], [0.64 * s, 0.126, z + 0.184 * q], 0.019, frame, 12);
  }
  p.rod([s * 0.62, 0.198, z - 0.155], [s * 0.62, 0.198, z + 0.134], 0.014, frame, 10);
  p.box(s * 0.501, 0.267, z, 0.19, 0.029, 0.316, frame, 0.016, 0.81);
  for (let i = -3; i <= 3; i++) p.box(s * 0.539, 0.287, z + i * 0.034, 0.09, 0.011, 0.019, skin, 0.005);
  for (let i = -2; i <= 2; i++) {
    const u = z + i * 0.073;
    p.rod([s * 0.588, 0.073, u], [s * 0.607, 0.073, u], 0.039, black, 14);
    p.rod([s * 0.607, 0.073, u], [s * 0.617, 0.073, u], 0.027, plate, 12);
    p.rod([s * 0.617, 0.073, u], [s * 0.623, 0.073, u], 0.013, frame, 10);
  }
  for (let i = -3; i <= 3; i++) {
    p.box(s * 0.49, 0.258, z + i * 0.042, 0.192, 0.011, 0.009, steel);
  }
  p.rod([s * 0.497, 0.267, z], [s * 0.334, 0.339, z], 0.047, steel, 12);
}

function hull(p, s) {
  for (const d of sides) {
    bogie(p, s, d * 0.491, false);
    vault(p, s, d);
  }
  p.rod([s * 0.303, 0.226, 0], [s * 0.619, 0.226, 0], 0.072, frame, 28);
  p.at(s * 0.612, 0.226, 0, (s * Math.PI) / 2, () => {
    p.ring(0, 0, 0, 0.054, 0.079, 0.04, skin, 36);
    p.ring(0, 0, 0.024, 0.049, 0.067, 0.015, steel, 36);
    p.rod([0, 0, 0.008], [0, 0, 0.038], 0.048, iron, 24);
    p.ring(0, 0, 0.039, 0.029, 0.033, 0.005, steel, 24);
    p.studs(0, 0, 0.038, 0.041, 10, 0.003, chrome);
  });
  // Continuous backing behind the laps. The exposed tip remains hollow below.
  for (const d of sides)
    sheet(
      p,
      5,
      14,
      s * d,
      (u, v) => {
        const z = v * ((d > 0 ? 1.064 : 0.904) - 0.24 * u) - 0.008;
        const x = u * (0.445 - 0.095 * v ** 4);
        return [s * x, 0.492 - (d > 0 ? 0.318 : 0.261) * z * z - 0.207 * x * x, d * z];
      },
      shadow,
      [0, -0.049, 0],
    );
  // Nested, pointed armour lames. Each row projects beyond the one below.
  for (const d of sides)
    for (let i = 0; i < 4; i++) {
      const n = i / 3;
      sheet(
        p,
        5,
        12,
        s * d,
        (u, v) => {
          const w = (i + u) * 0.129;
          const t = mix(0.023, (d > 0 ? 1.161 : 1.016) - 0.194 * n - 0.119 * u, v);
          const x = w * (0.98 + 0.072 * Math.sin(v * 2.77) - 0.249 * v ** 5);
          const y =
            0.531 -
            (d > 0 ? 0.318 : 0.254) * t * t -
            0.326 * x * x +
            0.055 * n -
            0.013 * u +
            0.007 * Math.sin(u * Math.PI);
          return [s * x, y, d * t];
        },
        i % 2 ? enamel : iron,
        [0, -0.043, 0],
      );
    }
  // High shoulder and inset ceramic identification cheek.
  sheet(
    p,
    7,
    26,
    s,
    (u, v) => {
      const z = mix(-0.836 + 0.104 * u, 0.921 - 0.232 * u, v),
        a = 1 - z * z;
      return [
        s * (0.253 + 0.245 * u + 0.016 * a - 0.111 * z ** 4),
        0.329 + 0.238 * a - 0.055 * u * u - 0.061 * (1 - a),
        z,
      ];
    },
    iron,
    [0, -0.022, 0],
  );
  sheet(
    p,
    5,
    8,
    s,
    (u, v) => {
      const z = mix(0.121 + 0.151 * u, 0.482 + 0.158 * u, v);
      return [s * (0.336 + 0.16 * u - 0.102 * z ** 4), 0.57 - 0.298 * z * z - 0.043 * u * u - 0.021 * u, z];
    },
    bone,
    [0, -0.024, 0],
  );
  p.box(0.246 * s, 0.261, -0.697, 0.217, 0.113, 0.195, frame, 0.018, 0.73, -0.018);
  p.box(0.273 * s, 0.263, -0.81, 0.125, 0.056, 0.036, black, 0.008);
  for (let i = 0; i < 4; i++) p.box(s * (0.235 + 0.026 * i), 0.264, -0.834, 0.018, 0.011, 0.013, warm);
  p.box(0.206 * s, 0.162, 0.886, 0.129, 0.043, 0.046, black, 0.012);
  for (let i = 0; i < 3; i++) p.box(s * (0.169 + 0.036 * i), 0.162, 0.912, 0.029, 0.009, 0.009, warm);
}
function turret(q, s) {
  // The broad canopy wraps around the gun cradle. The red inlay follows
  // the arch, tapering out into the rear heat exchangers.
  q.moving(s < 0 ? 'coverL' : 'coverR', () => {
    sheet(
      q,
      12,
      22,
      s,
      (u, v) => {
        const z = mix(-0.687 - 0.065 * u, 0.277 - 0.168 * u, v);
        const w = 0.375 - 0.158 * (2 * v - 1) ** 2;
        const y = 0.669 - 0.319 * (z + 0.118) ** 2 - 0.132 * u ** 2 + 0.008 * Math.sin(v * Math.PI);
        return [s * w * u, y, z];
      },
      (i, j) => ((i === 9 || i === 10) && j >= 3 && j < 20 ? paint : i < 2 ? iron : enamel),
      [0, -0.036, 0],
    );
    for (let i = 0; i < 2; i++) {
      q.at(
        s * (0.116 + i * 0.078),
        0.661 - i * 0.033,
        -0.327,
        0,
        () => {
          q.box(0, 0, 0, 0.067, 0.014, 0.139, frame, 0.011);
          for (let j = 0; j < 6; j++) q.box(0, 0.008, -0.052 + j * 0.021, 0.054, 0.008, 0.008, plate);
        },
        -0.142,
        -s * (0.275 + i * 0.169),
      );
    }
    for (let i = 0; i < 7; i++)
      q.box(s * 0.147, 0.574 - 0.009 * i, -0.482 - 0.024 * i, 0.191, 0.04, 0.015, frame, 0.004);
    for (let j = 0; j < 9; j++) {
      const z = -0.52 + j * 0.064;
      const v = (z + 0.72) / 0.934;
      const x = s * (0.375 - 0.158 * (2 * v - 1) ** 2) * 0.756;
      const y = 0.669 - 0.319 * (z + 0.118) ** 2 - 0.132 * 0.756 ** 2 + 0.008 * Math.sin(v * Math.PI);
      q.rod([x, y - 0.009, z], [x + 0.006 * s, y + 0.005, z], 0.005, steel, 6);
    }
    q.rod([s * 0.13, 0.64, -0.175], [s * 0.13, 0.653, -0.25], 0.005, frame, 7);
  });
  // The sprung cover lifts clear of the exchanger when the latch lets go.
  // Keep the core and the ribs on the cradle if the cover tears off.
  q.box(s * 0.141, 0.556, -0.356, 0.201, 0.041, 0.395, frame, 0.017);
  for (let j = 0; j < 6; j++) {
    const z = -0.478 + 0.053 * j;
    q.rod([s * 0.056, 0.577, z], [s * 0.249, 0.537, z], 0.017, steel, 8);
    q.rod([s * 0.097, 0.584, z], [s * 0.175, 0.569, z], 0.012, warm, 8);
  }
  q.cyl(s * hinge[0], hinge[1] - 0.032, hinge[2], 0.092, 0.13, frame, 24);
  q.cyl(s * hinge[0], hinge[1] + 0.04, hinge[2], 0.066, 0.029, steel, 24);
  q.moving(s < 0 ? 'jawL' : 'jawR', () => {
    sweep(q, s, 30, spar, (j, i) =>
      j === 6 ? steel : j === 7 ? black : j === 5 ? iron : j === 4 ? skin : frame,
    );
    // Convex dorsal shells nest back into the turret. Swept seams expose
    // a strip of the dark bearing underneath at each overlap.
    for (const [start, end, col] of [
      [0, 0.483, enamel],
      [0.436, 0.773, iron],
      [0.725, 0.993, skin],
    ]) {
      sheet(
        q,
        6,
        12,
        s,
        (u, v) => {
          const t = mix(start + (1 - u) * 0.05, end - u * 0.063, v);
          const { x, y, z, w, h } = jaw(t);
          return [
            s * (x + w * (u * 1.79 - 0.724)),
            y + h * (0.78 + 0.55 * Math.sin(u * Math.PI) - 0.41 * u) + 0.005,
            z,
          ];
        },
        (i, j) => (i === 0 ? plate : j >= 2 && j <= 3 && start === 0 ? paint : col),
        [0, -0.032, 0],
      );
    }
    // The conducting faces run inside the gap, not along a central barrel.
    sweep(
      q,
      s,
      26,
      (t) => {
        const { x, y, z, w, h } = jaw(0.17 + 0.81 * t),
          a = x - w * 0.92;
        return [
          [a - 0.011, y - 0.012, z],
          [a + 0.008, y - 0.012, z],
          [a + 0.008, y + 0.021, z],
          [a - 0.011, y + 0.012, z],
        ];
      },
      (j, i) => (j === 0 ? frame : i % 6 === 0 ? steel : warm),
    );
    for (let i = 0; i < 7; i++) {
      const { x, y, z, w, h } = jaw(0.214 + i * 0.041);
      q.at(
        s * (x + w * 0.894),
        y,
        z,
        s * (0.27 - i * 0.043),
        () => {
          q.box(0, 0, 0, 0.037, h * 1.17, 0.031, frame, 0.006, 0.77, -0.015);
          q.box(s * 0.018, 0.005, 0, 0.007, h * 0.68, 0.011, i % 3 ? steel : warm);
        },
        -0.27,
      );
    }
    q.cyl(s * 0.202, 0.744, 0.172, 0.047, 0.012, frame, 20);
    q.cyl(s * 0.202, 0.752, 0.172, 0.029, 0.009, plate, 16);
    q.cyl(s * 0.202, 0.757, 0.172, 0.019, 0.006, shadow, 8);
  });
}
export function gothic() {
  const p = new Tooling('Chassis'),
    q = new Tooling('Turret');
  p.box(0, 0.306, -0.656, 0.438, 0.122, 0.329, shadow, 0.076, 0.84);
  p.box(0, 0.243, 0, 0.667, 0.229, 1.274, frame, 0.099, 1.072);
  p.box(0, 0.356, 0, 0.712, 0.125, 0.869, shadow, 0.098, 0.882);
  p.box(0, 0.192, 0.674, 0.551, 0.125, 0.483, shadow, 0.098, 0.71, -0.127);
  for (const s of sides) hull(p, s);
  p.cyl(0, 0.502, -0.118, 0.315, 0.079, frame, 44);
  p.cyl(0, 0.536, -0.118, 0.271, 0.038, steel, 44);
  q.box(0, 0.552, -0.114, 0.472, 0.122, 0.716, shadow, 0.073, 0.761);
  for (const s of sides) turret(q, s);
  q.cyl(0, 0.674, -0.21, 0.109, 0.016, frame, 32);
  q.cyl(0, 0.682, -0.21, 0.095, 0.011, iron, 32);
  q.box(0, 0.691, -0.24, 0.071, 0.009, 0.014, steel);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    q.cyl(0.099 * Math.cos(a), 0.684, -0.21 + 0.099 * Math.sin(a), 0.003, 0.005, steel, 6);
  }
  // Recessed lens inside a diamond-shaped armoured throat.
  q.at(
    0,
    0.629,
    0.272,
    0,
    () => {
      q.box(0, 0, 0, 0.132, 0.132, 0.159, frame, 0.021);
      q.box(0, 0, 0.084, 0.088, 0.088, 0.026, glass, 0.009);
      q.box(0, 0, 0.099, 0.054, 0.054, 0.01, warm, 0.005);
    },
    0,
    Math.PI / 4,
  );
  q.pivot = pivot;
  return [p, q];
}
