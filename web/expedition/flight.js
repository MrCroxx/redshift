// Survey, pursuit and strike craft are separate airframes. All moving
// equipment is parented to the physical hinge that carries it.
import {
  craft,
  claywork,
  black,
  iron,
  voids,
  edge,
  copper,
  gold,
  garnet,
  PI,
  tau,
  point,
  sides,
} from './craft.js';
import { pelagic } from './pelagic.js';
import { ease } from '../kinematics.js';

const steel = [0x494745, 0.65, 0.44],
  ceramic = [0xb8b09c, 0.47, 0.44],
  smoked = [0x23363c, 0.81, 0.17],
  amber = [0xff6e21, 0.18, 0.4, 1.85],
  slate = [0x282633, 0.73, 0.4],
  edgeBlue = [0x73747e, 0.8, 0.31];
const chord = [0, 0, 1],
  front = [0, 0, 0];

function foundryWing(c, k) {
  const { body: g, group, high, paint, light, beam, keel, disc, ring, rod, box, ball } = c;
  const scout = k === 'picket',
    heavy = k === 'condor';
  function intake(b, x, y, z, r) {
    const at = (t) => [x, y, z + r * t];
    rod(b, black, at(-0.9), at(0.62), r * 0.9, r, 12);
    rod(b, iron, at(-1.17), at(-0.71), r * 0.72, r * 0.93);
    rod(b, voids, at(-1.21), at(-1.18), r * 0.64);
    ring(b, amber, at(-1.211), r * 0.47, r * 0.068, front);
    rod(b, copper, at(-1.23), at(-1.19), r * 0.21, r * 0.33);
    rod(b, voids, at(0.61), at(0.68), r * 0.9, r * 0.81, 12);
    if (high) {
      for (let n = 0; n < 10; n++) {
        const a = (n * tau) / 10;
        const vane = (f, h) => [x + Math.cos(a) * f * r, y + Math.sin(a) * f * r, z + h * r];
        rod(b, n % 3 ? edge : paint, vane(0.76, -1.17), vane(0.98, -0.72), r * 0.06, r * 0.092, 5);
        beam(b, steel, vane(0.26, 0.7), vane(0.84, 0.67), 0.01, 0.017);
      }
    }
  }
  function panels(b, s, x, y, z, n, r) {
    for (let i = 0; i < n; i++) {
      const p = [s * (x + i * 0.047), y - i * 0.002, z - i * 0.013];
      box(b, voids, p, [0.028, 0.012, r - 0.008 * i], [0.04, s * 0.12, s * -0.046]);
      if (high)
        box(
          b,
          i === 0 ? edge : steel,
          [p[0] + s * 0.009, p[1] + 0.006, p[2]],
          [0.009, 0.012, r - 0.008 * i],
          [0.04, s * 0.12, s * -0.046],
        );
    }
  }
  function pylon(g, s, x, y, z, h) {
    keel(g, paint, [
      [s * x, y, z, 0.092, 0.32],
      [s * (x + 0.081), y + h * 0.58, z - 0.18, 0.056, 0.225],
      [s * (x + 0.12), y + h, z - 0.32, 0.02, 0.11],
    ]);
    keel(g, iron, [
      [s * (x - 0.008), y, z - 0.053, 0.111, 0.13],
      [s * (x + 0.066), y + h * 0.84, z - 0.31, 0.042, 0.045],
    ]);
    if (high)
      box(
        g,
        ceramic,
        [s * (x + 0.097), y + h * 0.83, z - 0.264],
        [0.033, 0.05, 0.086],
        [-0.57, 0, -s * 0.14],
      );
  }
  // Deep longitudinal keel with a recessed, faceted optical hood.
  const w = heavy ? 0.68 : scout ? 0.308 : 0.4;
  keel(g, black, [
    [0, 0.025, -0.84, w * 0.31, 0.09],
    [0, 0.014, -0.59, w * 0.79, 0.256],
    [0, 0.016, -0.08, w, 0.327],
    [0, 0.012, 0.36, w * 0.79, 0.244],
    [0, -0.02, 0.65, w * 0.58, 0.15],
    [0, -0.058, scout ? 0.86 : 1.015, 0.047, 0.071],
  ]);
  keel(g, steel, [
    [0, 0.066, -0.716, w * 0.34, 0.11],
    [0, 0.122, -0.29, w * 0.7, 0.168],
    [0, 0.135, 0.24, w * 0.69, 0.151],
    [0, 0.083, 0.59, w * 0.43, 0.094],
    [0, 0.034, 0.801, w * 0.19, 0.057],
  ]);
  if (heavy) {
    // A flying bunker has a recessed bomb director rather than the
    // fighter's elongated canopy. The spine bridges two annular lifts.
    keel(g, iron, [
      [0, 0.019, -0.709, 0.393, 0.154],
      [0, 0.139, -0.34, 0.416, 0.27],
      [0, 0.167, 0.176, 0.41, 0.24],
      [0, 0.136, 0.556, 0.349, 0.155],
      [0, 0.044, 0.797, 0.164, 0.13],
    ]);
    keel(g, paint, [
      [0, 0.109, -0.742, 0.066, 0.111],
      [0, 0.281, -0.299, 0.112, 0.038],
      [0, 0.298, 0.129, 0.141, 0.033],
      [0, 0.234, 0.431, 0.062, 0.019],
    ]);
    keel(g, black, [
      [0, 0.119, 0.396, 0.338, 0.143],
      [0, 0.119, 0.523, 0.381, 0.141],
      [0, 0.076, 0.692, 0.338, 0.094],
    ]);
    keel(g, smoked, [
      [0, 0.211, 0.384, 0.345, 0.061],
      [0, 0.159, 0.54, 0.331, 0.051],
      [0, 0.102, 0.684, 0.199, 0.017],
    ]);
    for (const s of sides) {
      beam(g, edge, [s * 0.153, 0.233, 0.38], [s * 0.113, 0.118, 0.67], 0.023);
      beam(g, gold, [s * 0.052, 0.122, 0.668], [s * 0.131, 0.125, 0.657], 0.023, 0.019);
      for (let i = 0; i < 5; i++)
        box(
          g,
          i % 3 ? black : steel,
          [s * 0.146, 0.276 - i * 0.001, -0.315 + i * 0.099],
          [0.153, 0.028, 0.064],
          [0.021, s * 0.19, -s * 0.161],
        );
    }
  } else {
    keel(g, smoked, [
      [0, 0.21, 0.071, w * 0.25, 0.038],
      [0, 0.212, 0.25, w * 0.56, 0.121],
      [0, 0.132, 0.51, w * 0.49, 0.11],
      [0, 0.08, 0.64, 0.053, 0.032],
    ]);
    keel(g, ceramic, [
      [0, 0.206, -0.415, 0.045, 0.012],
      [0, 0.248, 0.026, 0.035, 0.018],
      [0, 0.268, 0.252, 0.012, 0.009],
    ]);
  }
  for (const s of sides) {
    keel(g, paint, [
      [s * w * 0.37, 0.056, -0.69, w * 0.13, 0.069],
      [s * w * 0.48, 0.029, -0.25, w * 0.38, 0.227],
      [s * w * 0.455, 0.03, 0.24, w * 0.272, 0.161],
      [s * w * 0.211, -0.02, 0.728, 0.024, 0.083],
    ]);
    rod(g, edge, [s * w * 0.244, 0.22, 0.169], [s * 0.025, 0.078, 0.646], 0.016, 0.011);
    if (high)
      for (let i = 0; i < 6; i++) {
        const z = -0.567 + i * 0.061;
        box(
          g,
          i === 0 ? copper : voids,
          [s * w * 0.22, 0.162 + i * 0.008, z],
          [0.083, 0.024, 0.028],
          [-0.17, 0, -s * 0.15],
        );
      }
    ball(g, gold, [s * 0.052, -0.012, scout ? 0.76 : 0.895], [0.022, 0.019, 0.045], null, 7);
  }
  if (scout) {
    // A single high-aspect, forward-swept wing and a rotating loop aerial.
    for (const s of sides) {
      const b = group(g, 'wing' + s, [s * 0.124, 0.026, -0.16]);
      keel(
        b,
        steel,
        [
          [0, 0, 0, 0.61, 0.168],
          [s * 0.53, 0.018, 0.026, 0.41, 0.087],
          [s * 0.98, 0.069, 0.23, 0.21, 0.043],
          [s * 1.19, 0.19, 0.32, 0.067, 0.029],
        ],
        chord,
      );
      keel(
        b,
        paint,
        [
          [s * 0.05, 0.066, -0.03, 0.291, 0.069],
          [s * 0.59, 0.052, 0.016, 0.235, 0.045],
          [s * 0.96, 0.081, 0.218, 0.144, 0.025],
        ],
        chord,
      );
      keel(
        b,
        black,
        [
          [s * 0.21, 0.041, 0.24, 0.05, 0.09],
          [s * 0.7, 0.045, 0.259, 0.05, 0.043],
          [s * 1.183, 0.192, 0.344, 0.035, 0.019],
        ],
        chord,
      );
      beam(b, light, [s * 0.806, 0.095, 0.29], [s * 1.14, 0.178, 0.34], 0.018);
      for (let i = 0; i < 4; i++) {
        const x = 0.6 + i * 0.107;
        rod(
          b,
          i === 0 ? edge : iron,
          [s * x, 0.05, (x - 0.62) * 0.3],
          [s * x, 0.041, -0.31 + i * 0.096],
          0.017,
          0.006,
        );
      }
      intake(g, s * 0.219, -0.008, -0.452, 0.122);
      pylon(g, s, 0.124, 0.031, -0.42, 0.187);
      if (high) panels(b, s, 0.208, 0.095, 0.018, 6, 0.145);
      // Separated booms make its baseline legible from a high camera.
      rod(g, steel, [s * 0.081, 0.005, -0.43], [s * 0.17, 0.095, -1.185], 0.042, 0.016);
      ball(g, light, [s * 0.17, 0.095, -1.185], 0.019, null, 6);
    }
    disc(g, black, [0, 0.239, -0.156], 0.096, 0.127, 0.074);
    const h = group(g, 'dorsalScope', [0, 0.335, -0.156]);
    disc(h, steel, [0, 0, 0], 0.299, 0.054, 0.261, 16);
    disc(h, black, [0, 0.023, 0], 0.233, 0.028, 0.088);
    ring(h, edge, [0, -0.011, 0], 0.298, 0.012);
    for (const s of sides) box(h, s < 0 ? light : paint, [s * 0.165, 0.054, 0], [0.196, 0.022, 0.07]);
    rod(g, black, [0, -0.024, 0.65], [0, -0.064, 1.076], 0.062, 0.018);
    rod(g, light, [0, -0.064, 1.075], [0, -0.069, 1.101], 0.018, 0.01);
    return;
  }
  for (const s of sides) {
    const x = heavy ? 0.286 : 0.167,
      z = heavy ? -0.03 : 0.053;
    const b = group(g, 'wing' + s, [s * x, 0, z]);
    if (heavy) {
      // Clipped cranked arrow. Deep trailing cuts break up a broad shadow.
      keel(
        b,
        black,
        [
          [0, 0, 0, 1.28, 0.237],
          [s * 0.33, 0.036, 0.039, 1.01, 0.232],
          [s * 0.59, 0.062, -0.155, 0.62, 0.139],
          [s * 1.05, 0.158, -0.493, 0.46, 0.088],
          [s * 1.19, 0.181, -0.677, 0.19, 0.041],
        ],
        chord,
      );
      keel(
        b,
        steel,
        [
          [0, 0.084, 0.195, 0.81, 0.12],
          [s * 0.34, 0.097, 0.097, 0.711, 0.154],
          [s * 0.728, 0.155, -0.239, 0.352, 0.087],
          [s * 1.159, 0.207, -0.627, 0.149, 0.027],
        ],
        chord,
      );
      keel(
        b,
        paint,
        [
          [s * 0.395, 0.174, 0.027, 0.42, 0.051],
          [s * 0.753, 0.173, -0.251, 0.314, 0.058],
          [s * 1.117, 0.206, -0.585, 0.102, 0.046],
        ],
        chord,
      );
      beam(b, edge, [s * 0.36, 0.149, 0.428], [s * 1.136, 0.221, -0.531], 0.019, 0.031);
      for (let j = 0; j < 3; j++) {
        const x = 0.623 + j * 0.127;
        keel(b, j === 2 ? paint : iron, [
          [s * x, 0.097, -0.296 - j * 0.123, 0.138, 0.08],
          [s * (x + 0.093), 0.098, -0.577 - j * 0.074, 0.12, 0.037],
          [s * (x + 0.103), 0.09, -0.69 - j * 0.067, 0.04, 0.022],
        ]);
      }
      const cx = s * 0.287;
      disc(b, black, [cx, 0.157, -0.069], 0.267, 0.163, 0.241, 12);
      disc(b, voids, [cx, 0.241, -0.069], 0.221, 0.012, 0.216);
      ring(b, edge, [cx, 0.24, -0.069], 0.217, 0.019);
      ring(b, copper, [cx, 0.252, -0.069], 0.179, 0.012);
      const fan = group(b, 'fanDrive' + s, [cx, 0.26, -0.069]);
      disc(fan, iron, [0, 0, 0], 0.068, 0.072, 0.032);
      for (let i = 0; i < 14; i++) {
        const a = (i * tau) / 14;
        const tangent = [Math.cos(a), 0, -Math.sin(a)];
        keel(
          fan,
          i % 4 === 0 ? paint : steel,
          [
            [...point(0.045, a, 0.012), 0.027, 0.013],
            [...point(0.174, a - 0.151, 0.004), 0.059, 0.01],
          ],
          tangent,
        );
      }
      panels(b, s, 0.036, 0.169, 0.295, 4, 0.104);
      keel(b, paint, [
        [s * 0.274, 0.099, 0.278, 0.154, 0.144],
        [s * 0.36, 0.074, 0.477, 0.119, 0.107],
        [s * 0.39, 0.026, 0.549, 0.019, 0.061],
      ]);
      // Ribbed shield over each outboard nacelle.
      for (let j = 0; j < 4; j++) {
        const t = 0.094 * j;
        box(
          b,
          j === 0 ? ceramic : iron,
          [s * (0.769 + t), 0.197 + t * 0.106, -0.182 - t * 0.72],
          [0.034, 0.026, 0.126],
          [0.095, s * 0.7, 0],
        );
      }
      pylon(b, s, 0.275, 0.135, -0.32, 0.279);
      intake(b, s * 0.165, -0.017, -0.451, 0.168);
      intake(b, s * 0.446, 0.019, -0.384, 0.129);
      // Hinged bomb bay doors protect the downward gimbal in transit.
      const door = group(g, 'bombDoor' + s, [s * 0.251, -0.106, -0.042]);
      keel(door, paint, [
        [0, 0, -0.296, 0.072, 0.07],
        [s * 0.005, -0.045, -0.154, 0.092, 0.117],
        [-s * 0.032, -0.052, 0.231, 0.068, 0.114],
        [-s * 0.048, -0.02, 0.326, 0.045, 0.064],
      ]);
    } else {
      // Pursuit craft with a split tail, low swept wing and raised canard.
      keel(
        b,
        iron,
        [
          [0, 0.026, 0.091, 0.935, 0.159],
          [s * 0.363, 0.062, -0.095, 0.592, 0.115],
          [s * 0.711, 0.114, -0.446, 0.32, 0.063],
          [s * 0.858, 0.186, -0.711, 0.099, 0.031],
        ],
        chord,
      );
      keel(
        b,
        paint,
        [
          [s * 0.07, 0.067, 0.083, 0.711, 0.128],
          [s * 0.357, 0.088, -0.069, 0.458, 0.106],
          [s * 0.699, 0.137, -0.448, 0.283, 0.058],
          [s * 0.844, 0.19, -0.694, 0.069, 0.013],
        ],
        chord,
      );
      beam(b, edge, [s * 0.164, 0.119, 0.338], [s * 0.8, 0.178, -0.562], 0.019, 0.031);
      beam(b, light, [s * 0.51, 0.119, -0.443], [s * 0.71, 0.143, -0.56], 0.015);
      keel(
        g,
        paint,
        [
          [s * 0.12, 0.043, 0.545, 0.291, 0.071],
          [s * 0.5, 0.16, 0.271, 0.067, 0.016],
        ],
        chord,
      );
      keel(b, black, [
        [s * 0.132, 0.021, -0.735, 0.153, 0.14],
        [s * 0.151, 0.07, -0.091, 0.282, 0.214],
        [s * 0.183, 0.093, 0.369, 0.155, 0.142],
        [s * 0.222, 0.126, 0.619, 0.027, 0.037],
      ]);
      intake(b, s * 0.14, 0.009, -0.62, 0.138);
      pylon(b, s, 0.113, 0.126, -0.331, 0.352);
      if (high) panels(b, s, 0.293, 0.143, -0.098, 4, 0.146);
      rod(b, iron, [s * 0.608, 0.075, -0.592], [s * 0.647, 0.064, -0.205], 0.042, 0.017);
    }
  }
  const turret = group(g, 'Turret', [0, heavy ? -0.228 : -0.201, 0.055]);
  disc(turret, black, [0, 0.049, 0], 0.127, 0.116, 0.145);
  const r = group(turret, 'recoil');
  ball(r, iron, [0, 0, 0], [0.135, 0.101, 0.161]);
  if (heavy) {
    keel(r, black, [
      [0, 0, -0.142, 0.181, 0.143],
      [0, 0, 0.084, 0.296, 0.153],
      [0, 0, 0.336, 0.221, 0.144],
      [0, 0, 0.442, 0.139, 0.072],
    ]);
    for (const s of sides)
      keel(r, steel, [
        [s * 0.108, 0, 0, 0.072, 0.163],
        [s * 0.117, 0, 0.298, 0.082, 0.134],
        [s * 0.092, 0, 0.467, 0.036, 0.052],
      ]);
    rod(r, gold, [0, 0, 0.348], [0, 0, 0.453], 0.041, 0.032);
    group(r, 'muzzle', [0, 0, 0.485]);
  } else {
    for (const s of sides) {
      keel(r, steel, [
        [s * 0.06, 0, 0.041, 0.096, 0.133],
        [s * 0.069, 0, 0.296, 0.071, 0.089],
        [s * 0.061, 0, 0.469, 0.044, 0.061],
      ]);
      box(r, light, [s * 0.063, 0, 0.469], [0.031, 0.031, 0.018]);
    }
    for (let i = 0; i < 8; i++) group(r, 'port' + i, [i % 2 ? 0.063 : -0.063, 0, 0.516]);
  }
}

function orbitals(c, k) {
  const { body: g, group, high, paint, light, keel, disc, ring, rod, box, ball, beam } = c;
  const eye = k === 'iris',
    eclipse = k === 'eclipse';
  function prong(b, a, h, w) {
    const f = (r, y) => point(r, a, y);
    const tangent = [Math.cos(a), 0, -Math.sin(a)];
    keel(
      b,
      slate,
      [
        [...f(0.205, 0), w, 0.11],
        [...f(0.48, 0.029), w * 1.27, 0.093],
        [...f(0.84, h), w * 0.333, 0.062],
        [...f(0.986, h + 0.074), 0.011, 0.034],
      ],
      tangent,
    );
    beam(b, paint, f(0.471, 0.081), f(0.869, h + 0.054), w * 0.325, 0.031);
    if (high) rod(b, edgeBlue, f(0.47, -0.009), f(0.94, h + 0.046), 0.011, 0.004);
  }
  if (eye) {
    // A precessing, hollow mirror. Optical paths pass through the centre.
    const b = group(g, 'dorsalScope');
    ring(b, slate, [0, 0, 0], 0.421, 0.066, [PI / 2, 0, 0], tau, 16);
    ring(b, edgeBlue, [0, 0.034, 0], 0.477, 0.013);
    ring(b, garnet, [0, -0.032, 0], 0.356, 0.017);
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9;
      const t = [Math.cos(a), 0, -Math.sin(a)];
      const pt = (r, q, h) => point(r, a + q, h);
      keel(
        b,
        i % 3 === 0 ? paint : iron,
        [
          [...pt(0.367, -0.15, -0.066), 0.119, 0.123],
          [...pt(0.507, 0.008, 0.046), 0.243, 0.127],
          [...pt(0.71, 0.31, 0.14), 0.164, 0.081],
          [...pt(0.807, 0.515, 0.19), 0.019, 0.046],
        ],
        t,
      );
      beam(b, slate, pt(0.46, -0.146, 0.071), pt(0.807, 0.28, 0.197), 0.033, 0.073);
      rod(b, light, pt(0.478, -0.119, 0.09), pt(0.525, -0.073, 0.111), 0.016);
      if (high) rod(b, edgeBlue, pt(0.642, 0.185, 0.157), pt(0.786, 0.454, 0.208), 0.009, 0.004);
    }
    for (let i = 0; i < 3; i++) prong(g, (i * tau) / 3 + 1.05, -0.23, 0.131);
    const inner = group(g, 'pupil');
    ring(inner, black, [0, 0.012, 0], 0.269, 0.021, [0.6, 0, 0]);
    ring(inner, paint, [0, 0.012, 0], 0.247, 0.023, [0, 1.06, 0.31]);
    ball(inner, slate, [0, 0, 0], 0.159);
    ball(inner, garnet, [0, 0.041, 0.056], [0.13, 0.105, 0.134]);
    ring(inner, iron, [0, 0.038, 0.133], 0.083, 0.015, front);
    return;
  }
  if (eclipse) {
    // Two incomplete crescents frame an eclipsed optical centre.
    const b = group(g, 'occluder');
    ring(b, black, [0, 0.066, 0], 0.619, 0.077, [PI / 2, 0, 0], tau, 16);
    ring(b, edgeBlue, [0, 0.109, 0], 0.668, 0.021);
    ring(b, garnet, [0, 0.079, 0], 0.541, 0.012);
    for (let i = 0; i < 20; i++) {
      const a = (i * tau) / 20;
      const side = [Math.cos(a), 0, -Math.sin(a)];
      const r = 0.821 + 0.185 * Math.abs(Math.sin(a));
      keel(
        b,
        i % 4 === 1 ? paint : slate,
        [
          [...point(0.554, a, 0.057), 0.086, 0.11],
          [...point(0.647, a, 0.144), 0.178, 0.132],
          [...point(r, a, 0.211), 0.097, 0.078],
          [...point(r + 0.049, a, 0.31), 0.021, 0.054],
        ],
        side,
      );
      if (high) {
        beam(b, edgeBlue, point(0.629, a, 0.212), point(r * 0.94, a, 0.253), 0.021);
        rod(b, i % 4 ? iron : garnet, point(0.531, a, 0.088), point(0.535, a, 0.173), 0.014);
      }
    }
    for (const s of sides) {
      const wing = group(g, 'wing' + s, [s * 0.29, 0, -0.082]);
      for (let i = 0; i < 4; i++) {
        const x = 0.37 + i * 0.101;
        keel(wing, i === 0 ? paint : iron, [
          [s * 0.057, -0.09, 0.039, 0.097, 0.136],
          [s * x, 0.171, -0.348, 0.121, 0.111],
          [s * (x + 0.033), 0.403 + i * 0.049, -0.676 + i * 0.083, 0.087, 0.083],
          [s * (x - 0.019), 0.62 + i * 0.074, -0.954 + i * 0.066, 0.012, 0.029],
        ]);
        beam(
          wing,
          slate,
          [s * 0.031, -0.098, 0],
          [s * (x - 0.032), 0.32, -0.56 + i * 0.061],
          0.021,
          0.039,
        );
        ball(
          wing,
          i === 0 ? garnet : light,
          [s * (x - 0.018), 0.623 + i * 0.074, -0.954 + i * 0.066],
          0.018,
          null,
          6,
        );
      }
      keel(g, slate, [
        [s * 0.242, -0.077, -0.293, 0.186, 0.146],
        [s * 0.27, -0.13, 0.374, 0.207, 0.14],
        [s * 0.336, -0.096, 0.973, 0.08, 0.053],
        [s * 0.455, 0.061, 1.183, 0.012, 0.033],
      ]);
    }
    disc(g, slate, [0, 0.05, 0], 0.357, 0.174, 0.298, 12);
    disc(g, voids, [0, 0.14, 0], 0.267, 0.069, 0.188);
    ring(g, paint, [0, 0.179, 0], 0.221, 0.031);
    ball(g, garnet, [0, 0.175, 0], [0.086, 0.05, 0.086]);
    for (let i = 0; i < 4; i++)
      beam(g, iron, point(0.273, (i * PI) / 2, 0.011), point(0.612, (i * PI) / 2, 0.053), 0.093, 0.108);
  } else {
    // Thin cantilever blades with negative space between the pairs.
    for (const s of sides) {
      const b = group(g, 'wing' + s, [s * 0.059, 0, 0]);
      for (let i = 0; i < 3; i++) {
        const x = 0.57 + i * 0.113;
        keel(b, i === 1 ? paint : slate, [
          [s * 0.015, 0.01, 0.36 - i * 0.16, 0.07, 0.104],
          [s * (x - 0.17), 0.048, 0.131 - i * 0.231, 0.089, 0.134],
          [s * x, 0.12, -0.291 - i * 0.149, 0.076, 0.081],
          [s * (x + 0.04), 0.225, -0.848 + i * 0.098, 0.014, 0.019],
        ]);
        beam(
          b,
          i === 0 ? light : edgeBlue,
          [s * (x - 0.152), 0.118, 0.102 - i * 0.212],
          [s * x, 0.161, -0.269 - i * 0.148],
          0.013,
        );
        if (high) {
          rod(
            b,
            edgeBlue,
            [s * (x + 0.019), 0.135, -0.291 - i * 0.149],
            [s * (x + 0.062), 0.247, -0.878 + i * 0.098],
            0.009,
            0.004,
          );
          ball(b, garnet, [s * (x + 0.062), 0.245, -0.876 + i * 0.098], 0.016, null, 6);
        }
      }
      keel(b, iron, [
        [s * 0.057, 0.026, -0.36, 0.106, 0.157],
        [s * 0.2, 0.059, 0.26, 0.185, 0.113],
        [s * 0.099, 0.036, 0.654, 0.101, 0.082],
        [s * 0.048, 0.064, 1.008, 0.014, 0.024],
      ]);
      beam(b, paint, [s * 0.122, 0.123, 0.144], [s * 0.063, 0.08, 0.686], 0.033, 0.03);
    }
    ring(g, iron, [0, 0, 0], 0.224, 0.045, [PI / 2, 0, 0], tau, 8);
    disc(g, black, [0, 0.015, 0], 0.118, 0.176, 0.094, 8);
    ball(g, garnet, [0, 0.111, 0], [0.076, 0.049, 0.076]);
  }
  const r = eclipse ? 0.218 : 0.156;
  const t = group(g, 'Turret', [0, eclipse ? -0.249 : -0.177, 0]);
  disc(t, slate, [0, 0.081, 0], r, 0.168, r * 0.85, 10);
  const gun = group(t, 'recoil');
  ball(gun, black, [0, 0, 0], r * 0.7);
  for (const s of sides) {
    keel(gun, iron, [
      [s * r * 0.73, 0, -0.107, 0.06, 0.086],
      [s * r, 0, 0.12, 0.093, 0.123],
      [s * r * 0.324, 0, eclipse ? 0.578 : 0.431, 0.018, 0.027],
    ]);
    rod(
      gun,
      paint,
      [s * r * 0.7, 0.052, 0.017],
      [s * r * 0.37, 0.022, eclipse ? 0.538 : 0.382],
      0.021,
      0.009,
    );
  }
  const z = eclipse ? 0.612 : 0.465;
  rod(gun, garnet, [0, 0, 0.026], [0, 0, z - 0.058], 0.037, 0.016);
  group(gun, 'muzzle', [0, 0, z]);
}

export function aircraft(u, high) {
  const c = u.faction === 'shell' ? claywork(u.team, high) : craft(u.team, high);
  if (u.faction === 'human') foundryWing(c, u.kind);
  else if (u.faction === 'array') orbitals(c, u.kind);
  else pelagic(c, u.kind);
  return c.finish();
}
export function flightPose(b, p, u, beat) {
  if (b.dorsalScope)
    b.dorsalScope.rotation.y = p.time * (u.kind === 'iris' ? 0.45 : 0.73) + p.scan * 0.48;
  if (b.occluder) b.occluder.rotation.y = -p.time * 0.186 - 0.083 * p.charge;
  if (b.acidGland) {
    const expand = 0.1 * p.charge - 0.18 * p.kick;
    b.acidGland.scale.set(1 + expand, 1 + expand, 1 - 0.34 * expand);
  }
  if (b.canopy) {
    const pulse = Math.sin(beat * 0.81);
    b.canopy.scale.set(1 - 0.032 * pulse, 1 + 0.083 * pulse, 1 - 0.024 * pulse);
  }
  for (const s of sides) {
    const bay = b['bombDoor' + s],
      fin = b['finRay' + s],
      drive = b['fanDrive' + s];
    if (drive) drive.rotation.y = s * p.time * 6.2;
    if (bay) bay.rotation.z = -s * (0.063 + 0.52 * p.charge + 0.74 * p.kick);
    if (fin) fin.rotation.z = s * (0.164 + 0.196 * Math.sin(beat * 2.04 - 0.89) + 0.06 * p.scan);
  }
  // Gather the bell skirt on intake, then let each tendril unfurl
  // after the gland vents. Keep the low traverse clear even in a bank.
  const gather = b.canopy ? Math.max(p.charge, p.weight, 1 - ease((p.fired - 0.09) / 0.53)) : 0;
  for (let i = 0; i < 8; i++) {
    const fringe = b['streamer' + i];
    if (fringe) {
      fringe.scale.y = 1 - 0.49 * gather;
      fringe.rotation.x = 0.071 * Math.sin(beat * 1.11 + i * 1.67) - 0.18 * p.run - 0.074 * gather;
      fringe.rotation.y = fringe.userData.rest.r.y + 0.053 * Math.cos(beat + i * 1.135);
    }
  }
}
