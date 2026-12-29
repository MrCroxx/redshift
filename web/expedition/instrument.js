// Radio equipment is supported on three isolated piers to keep the
// reference plane stable. All four silhouettes share the datum, never
// the object carried above it.
import { black, iron, edge, copper, garnet, voids, PI, tau, point, add, sides, lerp } from './craft.js';
const carbon = [0x25252e, 0.66, 0.42],
  nickel = [0x88838a, 0.58, 0.36],
  violet = [0x543b56, 0.418, 0.45],
  cathode = [0xb9301d, 0.32, 0.31, 0.826];
const front = [0, 0, 0];
export function instrument(kind, c, { lens, lattice, pin }) {
  const { body: g, group, disc, ball, box, rod, beam, ring, keel, high, paint, light } = c;
  const aa = kind === 'halo',
    scan = kind === 'tripod',
    jam = kind === 'veil';
  const h = aa ? 0.412 : 0.479;
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3 + PI;
    const p = group(g, 'buttress' + j, [0, 0, 0], [0, a, 0]);
    const r = aa ? 0.521 : 0.652;
    disc(p, black, [0, 0.037, r], 0.112, 0.074, 0.088, 7);
    keel(p, carbon, [
      [0, 0.027, r, 0.18, 0.133],
      [0, 0.164, r * 0.825, 0.164, 0.137],
      [0, h, 0.151, 0.128, 0.176],
      [0, h, 0.061, 0.073, 0.091],
    ]);
    keel(p, j ? iron : paint, [
      [0, 0.076, r, 0.117, 0.071],
      [0, 0.242, r * 0.82, 0.088, 0.07],
      [0, h + 0.074, 0.133, 0.077, 0.038],
    ]);
    if (high)
      lattice(p, [0, 0.016, r], [0, h - 0.076, 0.119], [0, 0.037, -0.059], [0, 0.105, 0], 6, 0.016);
    box(p, light, [0, 0.128, r], [0.087, 0.042, 0.024]);
    for (const s of sides) rod(p, iron, [s * 0.077, 0.097, r * 0.86], [s * 0.06, h, 0.137], 0.022, 0.029);
  }
  disc(g, black, [0, h, 0], 0.239, 0.168, 0.221, 6);
  ring(g, paint, [0, h + 0.065, 0], 0.217, 0.037, undefined, tau, 6);
  for (let i = 0; i < 6; i++)
    box(
      g,
      i % 2 ? garnet : edge,
      point(0.235, (i * PI) / 3, h - 0.043),
      [0.04, 0.021, 0.021],
      [0, (i * PI) / 3, 0],
    );
  if (aa) {
    // Two C-shaped coils flank an unobstructed bore. The plates bank
    // in opposition as a shot is stored, then spring back on release.
    const turret = group(g, 'Turret', [0, 0.907, 0]);
    turret.userData.lift = { slope: 0.476, stroke: 0.307 };
    rod(turret, black, [0, -0.703, 0], [0, 0, 0], 0.153, 0.073, 7);
    for (const s of sides) {
      keel(turret, paint, [
        [s * 0.131, -0.397, 0, 0.094, 0.243],
        [s * 0.206, -0.187, 0.011, 0.153, 0.218],
        [s * 0.193, 0, 0.013, 0.114, 0.129],
      ]);
    }
    pin(turret, [0, 0, 0], 0.097);
    const emitter = group(turret, 'recoil', [0, 0, 0.069], [-0.607, 0, 0]);
    lens(emitter, [0, 0, 0.086], 0.129);
    for (const s of sides) {
      const arc = group(emitter, 'sweep' + s);
      const at = (t, z, r = 0.398) => [s * r * Math.cos(t * 1.292), r * Math.sin(t * 1.292), z];
      beam(arc, iron, [s * 0.058, 0, 0], at(0, 0.142), 0.137, 0.108);
      for (let j = 0; j < 6; j++) {
        const t = j / 3 - 1;
        keel(
          arc,
          j % 3 ? carbon : paint,
          [
            [...at(t, 0.167), 0.142, 0.091],
            [...at(t + 0.134, 0.142), 0.253, 0.125],
            [...at(t + 0.314, 0.163), 0.161, 0.103],
          ],
          [0, 0, 1],
        );
        beam(
          arc,
          j % 3 ? cathode : garnet,
          at(t + 0.013, 0.242, 0.361),
          at(t + 0.308, 0.239, 0.367),
          0.033,
          0.022,
        );
        if (high) beam(arc, nickel, at(t, 0.238, 0.451), at(t + 0.231, 0.244, 0.45), 0.022, 0.018);
      }
      keel(arc, iron, [
        [s * 0.34, 0, 0.139, 0.136, 0.126],
        [s * 0.269, 0, 0.328, 0.088, 0.146],
        [s * 0.173, 0, 0.539, 0.037, 0.041],
      ]);
      box(arc, garnet, [s * 0.173, 0, 0.531], [0.031, 0.037, 0.036]);
    }
    group(emitter, 'muzzle', [0, 0, 0.557]);
  } else if (scan) {
    const unit = group(g, 'surveyHead', [0, h + 0.021, 0]);
    disc(unit, carbon, [0, 0.268, 0], 0.131, 0.559, 0.061, 7);
    for (const s of sides) {
      const bench = group(unit, 'baseline' + s, [s * 0.051, 0.216, 0]);
      pin(bench, [0, 0.083, 0], 0.084, PI / 2);
      keel(
        bench,
        paint,
        [
          [0, 0, 0, 0.186, 0.098],
          [s * 0.35, 0.21, 0, 0.142, 0.167],
          [s * 0.556, 0.184, 0, 0.079, 0.091],
        ],
        [0, 0, 1],
      );
      lattice(
        bench,
        [0, 0.023, 0.093],
        [s * 0.493, 0.166, 0.093],
        [0, -0.064, -0.071],
        [0, -0.132, -0.078],
        6,
        0.018,
      );
      for (let j = 0; j < 4; j++) {
        const q = [s * (0.251 + 0.091 * j), 0.153 + 0.03 * j, 0];
        const tip = add(q, [s * (0.037 + j * 0.018), 0.285 + 0.189 * j, -0.073]);
        keel(bench, j % 2 ? carbon : iron, [
          [...q, 0.084, 0.153],
          [...add(q, [0, 0.19, 0.021]), 0.073, 0.153],
          [...tip, 0.024, 0.051],
        ]);
        ball(bench, j % 2 ? garnet : light, tip, 0.018, null, 6);
      }
      lens(bench, [s * 0.471, 0.207, 0.084], 0.128);
    }
    lens(unit, [0, 0.472, 0.031], 0.095);
  } else if (jam) {
    // Offset screens align briefly during each cancellation cycle.
    for (let i = -1; i < 2; i++) {
      const leaf = group(g, 'screen' + i, [0.262 * i, h + 0.084 - 0.039 * Math.abs(i), -0.147 * i]);
      const height = i === 0 ? 0.94 : 0.684;
      pin(leaf, [0, 0, 0], 0.083);
      for (const s of sides) {
        keel(leaf, s === 1 ? iron : paint, [
          [0, -0.124, 0, 0.091, 0.097],
          [s * 0.102, 0.082, 0, 0.046, 0.151],
          [s * 0.112, height, 0.126, 0.022, 0.054],
        ]);
        beam(leaf, edge, [s * 0.09, 0.068, 0.065], [s * 0.091, height, 0.16], 0.016, 0.022);
      }
      for (let j = 0; j < 10; j++) {
        const y = 0.097 + (j * (height - 0.161)) / 9;
        const q = [-0.091, y, 0.151 * y];
        beam(
          leaf,
          j === 6 || j === 1 ? cathode : j % 2 ? carbon : iron,
          q,
          add(q, [0.185, 0.068, 0.03]),
          0.031,
          0.057,
        );
      }
      ball(leaf, garnet, [0, height - 0.036, 0.161], 0.032, null, 7);
      beam(g, black, [0, h - 0.081, 0], leaf.position.toArray(), 0.084, 0.144);
    }
  } else {
    // A two-axis optical test cage. Its central octahedron remains
    // centred even with both gimbals in motion.
    for (const s of sides) {
      keel(g, paint, [
        [s * 0.086, h - 0.068, 0, 0.134, 0.237],
        [s * 0.509, h + 0.148, 0, 0.09, 0.149],
        [s * 0.523, h + 0.568, 0, 0.101, 0.122],
      ]);
      pin(g, [s * 0.526, h + 0.567, 0], 0.076);
    }
    let outer = group(g, 'gimbal', [0, h + 0.567, 0]);
    const inner = group(outer, 'gimbalCore');
    for (let j = 0; j < 2; j++) {
      const m = j ? inner : outer,
        r = j ? 0.281 : 0.462;
      for (let i = 0; i < 8; i++) {
        const a = (PI * i) / 4,
          p = (a, w) => [w * Math.sin(a), w * Math.cos(a), 0];
        beam(m, i % 2 ? iron : j ? edge : paint, p(a, r), p(a + PI / 4, r), 0.081, 0.092);
        box(m, i % 2 ? garnet : nickel, p(a, r), [0.077, 0.092, 0.108], [0, 0, -a]);
        if (high) beam(m, copper, p(a, r - 0.056), p(a + PI / 4, r - 0.056), 0.018, 0.022);
      }
    }
    rod(inner, violet, [0, -0.217, 0], [0, 0, 0], 0.003, 0.164, 4);
    rod(inner, carbon, [0, 0, 0], [0, 0.217, 0], 0.164, 0.003, 4);
    ring(inner, garnet, [0, 0, 0], 0.163, 0.014, undefined, tau, 4);
    lens(inner, [0, 0, 0.132], 0.064);
  }
}
export function instrumentPose(b, u, p, beat) {
  if (b.gimbal) {
    b.gimbal.rotation.x = p.time * (u.project ? 0.921 : 0.274);
    b.gimbalCore.rotation.y = -0.57 * p.time;
  }
  if (b.screen0)
    for (let j = -1; j < 2; j++) {
      const screen = b['screen' + j];
      screen.rotation.set(
        -0.223 + 0.099 * Math.cos(beat * 0.419 + j),
        0.426 * Math.sin(0.412 * beat + j * 0.141),
        -0.095 * j,
      );
    }
  if (b.surveyHead) b.surveyHead.rotation.y = 0.23 * p.time + 0.473 * p.scan;
  for (const s of sides) {
    const part = b['baseline' + s];
    if (part) part.rotation.z = s * (0.074 + 0.029 * Math.sin(beat * 0.537) - 0.186 * p.scan);
    const arc = b['sweep' + s];
    if (arc) arc.rotation.z = s * (0.058 + 0.129 * p.charge - 0.057 * p.kick);
  }
}
