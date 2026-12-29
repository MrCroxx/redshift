import { Parts, TAU } from '../../web/geometry.js';
import * as T from 'three';

// Material slot occupies the high byte. Linear vertex colour carries the
// individual plate finish, with independent slots for bare metal and paint.
export const skin = 0x55565b,
  shadow = 0x292b30,
  plate = 0x686868,
  white = 0xbdb8aa,
  frame = 0x1383a41,
  steel = 0x19da0a3,
  chrome = 0x1d6d6cf,
  black = 0x2212328,
  paint = 0x3cb431e,
  warm = 0x4ffb65c,
  cold = 0x5e2f5ff,
  glass = 0x6102129;
export const finishes = [
  ['Ceramic graphite', 0.23, 0.82],
  ['Milled titanium', 0.96, 0.46],
  ['Elastomer', 0.02, 1],
  ['Identification lacquer', 0.24, 0.71],
  ['Sodium work light', 0, 0.6, [1, 0.36, 0.07]],
  ['Optical array', 0, 0.4, [0.55, 0.85, 1]],
  ['Sensor glass', 0.81, 0.18],
];
export const sides = [-1, 1];
export class Tooling extends Parts {
  constructor(name) {
    super();
    this.name = name;
    this.slots = [];
    this.ranges = [];
    this.modules = {};
    this.uv = [];
  }
  // Attach hardware and trim to a common hinge during installation.
  // Leave the production mesh, AO order and animated ranges unchanged.
  module(name, build) {
    const first = this.vertices.length / 3;
    const part = this.partEnds.length;
    build();
    this.partEnds.length = part;
    this.partEnds.push(this.vertices.length / 3);
    this.modules[first] = name;
  }
  // Ranges refer to the rest-pose triangle stream. The asset baker and
  // the viewer share it, including all per-corner ambient occlusion.
  moving(name, build) {
    const start = this.vertices.length / 3;
    build();
    this.ranges.push({ name, start, end: this.vertices.length / 3 });
  }
  tri(a, b, c, col, f = 1) {
    const start = this.vertices.length;
    super.tri(a, b, c, col & 0xffffff, f);
    this.slots.push(col >>> 24);
    const v = this.vertices,
      pt = (i) => new T.Vector3().fromArray(v, start + i * 3);
    const n = T.Triangle.getNormal(pt(0), pt(1), pt(2), new T.Vector3());
    const ax = Math.abs(n.x),
      ay = Math.abs(n.y),
      az = Math.abs(n.z);
    const axes = ax > ay && ax > az ? [2, 1] : ay > az ? [0, 2] : [0, 1];
    for (let i = start; i < v.length; i += 3) this.uv.push(v[i + axes[0]] * 0.84, -v[i + axes[1]] * 0.84);
  }
  // True annular cross section perpendicular to local +Z, with a bevel
  // on each lip and uninterrupted open bore.
  ring(x, y, z, ri, ro, len, c, n = 64, span = TAU, offset = 0) {
    const chamfer = Math.min(0.011, (ro - ri) * 0.22, len * 0.26),
      f = len * 0.5;
    const profile = [
      [ri, -f],
      [ro, -f],
      [ro, f - chamfer],
      [ro - chamfer, f],
      [ri + chamfer, f],
      [ri, f - chamfer],
    ];
    const section = (a) => profile.map(([r, h]) => [x + r * Math.cos(a), y + r * Math.sin(a), z + h]);
    let s = section(offset);
    for (let j = 0; j < n; j++) {
      const t = section(offset + (span * (j + 1)) / n);
      for (let i = 0; i < s.length; i++) {
        const k = (i + 1) % s.length;
        this.quad(s[i], t[i], t[k], s[k], c, i === 1 || i === 2 ? 1.22 : i === 4 ? 0.68 : 1);
      }
      if (span < TAU && j === 0) for (let k = 1; k < 5; k++) this.tri(s[0], s[k], s[k + 1], c, 0.72);
      if (span < TAU && j === n - 1) for (let k = 1; k < 5; k++) this.tri(t[0], t[k + 1], t[k], c, 0.72);
      s = t;
    }
    this.partEnds.push(this.vertices.length / 3);
  }
  hose(points, r, c, n = 10) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const tube = new T.TubeGeometry(curve, n, r, 7),
      pos = tube.attributes.position;
    const at = (i) => new T.Vector3().fromBufferAttribute(pos, tube.index.getX(i)).toArray();
    for (let i = 0; i < tube.index.count; i += 3) this.tri(at(i), at(i + 1), at(i + 2), c);
    tube.dispose();
    this.partEnds.push(this.vertices.length / 3);
  }
  // Circular fasteners around a local Z-axis.
  studs(x, y, z, r, n, size, c = steel) {
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n,
        u = x + r * Math.cos(a),
        v = y + r * Math.sin(a);
      this.rod([u, v, z - 0.003], [u, v, z + size * 0.54], size, c, 6);
    }
  }
  radial(n, fn, phase = 0) {
    for (let i = 0; i < n; i++) this.at(0, 0, 0, phase + (TAU * i) / n, () => fn(i));
  }
}
