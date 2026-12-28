import * as T from 'three';
import { fieldLight } from './field-light.js';
export const TAU = Math.PI * 2;
export function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const basis = new T.Matrix4(),
  color = new T.Color(),
  pt = new T.Vector3();
const shader = `
varying vec3 vPanel;
varying vec3 vLocalNormal;
`;
// Brushed and chipped metal across all panels, in model space so it follows
// the articulated part. Bright vertex colours double as emissive insets.
function alloy(tex, stone, grain) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.67 });
  m.customProgramCacheKey = () => (stone ? 'rock' : 'metal');
  m.onBeforeCompile = (s) => {
    s.uniforms.wear = { value: tex };
    s.uniforms.basalt = { value: grain || tex };
    s.vertexShader =
      shader +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
  #include <begin_vertex>
  vPanel=position;vLocalNormal=normal;`,
      );
    s.fragmentShader =
      (stone ? '#define ROCK\n' : '') +
      'uniform sampler2D basalt; uniform sampler2D wear;\n' +
      shader +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec3 a=abs(vLocalNormal);
   vec2 q=a.y>a.x&&a.y>a.z?vPanel.xz:(a.x>a.z?vPanel.zy:vPanel.xy);
   float texel=texture2D(wear,q*.108).r;
   float coarse=texture2D(wear,q*.018).r;
   float dirt=texture2D(wear,q*.043).r;
   float dust=texture2D(wear,q*.234,-1.3).r;
   float flake=texture2D(wear,q*vec2(.028,.51),-1.8).r;
   #ifdef ROCK
    float streak=texture2D(wear,q*vec2(.135,.012)).r;
    float n=texel*.6+coarse*.54+dirt*.45+streak*.58+dust*.48;
    diffuseColor.rgb*=max(.21,n-.31)*mix(.38,1.,smoothstep(.0,.93,vPanel.y));
    diffuseColor.rgb+=.045*smoothstep(.61,.84,dust);
    diffuseColor.rgb*=.84+.34*flake;
    vec3 split=texture2D(basalt,q*vec2(.38,.13)).rgb;
    diffuseColor.rgb*=clamp(split*4.5-.62,.23,2.);
    diffuseColor.rgb*=.86+.28*sin(q.y*27.+12.*split.x);
   #else
    float scratches=texture2D(wear,q*vec2(.51,.025),-1.8).r;
    diffuseColor.rgb*=.19+.38*texel+.35*dirt+.48*coarse+.34*flake+.23*dust;
    diffuseColor.rgb+=.052*smoothstep(.64,.91,dust)+.039*smoothstep(.66,.82,scratches);
    diffuseColor.rgb*=.67+.33*smoothstep(.0,.48,vPanel.y);
   #endif
   if(max(max(vColor.r,vColor.g),vColor.b)>1.01)totalEmissiveRadiance+=vColor.rgb;
  `,
      );
    if (!stone) fieldLight(s);
  };
  return m;
}
export function materials(stone = false, grain) {
  const random = rng(91),
    n = 512,
    data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    let v = 60 + random() * 130 + (i % 43 < 2 ? 26 : 0);
    if (random() < 0.025) v = 250;
    data.set([v, v, v, 255], 4 * i);
  }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return alloy(tex, stone, grain);
}
// Local axes: +Y up, +Z front. Batch the plates of each rigid body into one mesh.
export class Parts {
  constructor() {
    this.vertices = [];
    this.colors = [];
    this.partEnds = [];
    this.m = basis;
  }
  at(x, y, z, angle, fn, rx = 0, rz = 0) {
    const m = this.m;
    this.m = m
      .clone()
      .multiply(
        new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, angle, rz, 'YXZ')).setPosition(x, y, z),
      );
    fn();
    this.m = m;
  }
  tri(a, b, c, col, f = 1) {
    if (Array.isArray(col)) color.setRGB(...col);
    else color.set(col);
    for (const v of [a, b, c]) {
      pt.fromArray(v).applyMatrix4(this.m);
      this.vertices.push(pt.x, pt.y, pt.z);
      this.colors.push(color.r * f, color.g * f, color.b * f);
    }
  }
  quad(a, b, c, d, col, f = 1) {
    this.tri(a, b, c, col, f);
    this.tri(c, d, a, col, f);
  }
  // Counterclockwise in XZ when viewed from below.
  layers(loops, col, bevel = false) {
    const n = loops[0].length,
      top = loops.at(-1);
    for (let i = 1; i < n - 1; i++) {
      this.tri(top[0], top[i + 1], top[i], col);
      this.tri(loops[0][0], loops[0][i], loops[0][i + 1], col, 0.55);
    }
    for (let k = 1; k < loops.length; k++) {
      const a = loops[k - 1],
        b = loops[k];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.quad(a[i], b[i], b[j], a[j], col, bevel && k === loops.length - 1 ? 1.55 : 0.89);
      }
    }
    this.partEnds.push(this.vertices.length / 3);
  }
  box(x, y, z, w, h, d, col, ch = 0, taper = 1, shift = 0) {
    const ring = (a, b, level, r, off) => {
      const points =
        r > 0
          ? [
              [-a + r, -b],
              [a - r, -b],
              [a, -b + r],
              [a, b - r],
              [a - r, b],
              [-a + r, b],
              [-a, b - r],
              [-a, -b + r],
            ]
          : [
              [-a, -b],
              [a, -b],
              [a, b],
              [-a, b],
            ];
      return points.map(([u, v]) => [x + u, y + level, z + v + off]);
    };
    const a = w / 2,
      b = d / 2,
      l = h / 2,
      r = Math.min(ch, a * 0.7, b * 0.7),
      edge = Math.min(0.018, r * 0.38, l * 0.48);
    const rings = [ring(a, b, -l, r, 0), ring(a * taper, b * taper, l - edge, r * taper, shift)];
    if (edge) rings.push(ring(a * taper - edge, b * taper - edge, l, r * taper * 0.8, shift));
    this.layers(rings, col, edge > 0);
  }
  cyl(x, y, z, r, h, col, n = 12, taper = 1, phase = 0) {
    const ring = (s, l) =>
      Array.from({ length: n }, (_, i) => [
        x + s * Math.cos(phase + (i * TAU) / n),
        y + l,
        z + s * Math.sin(phase + (i * TAU) / n),
      ]);
    this.layers([ring(r, -h / 2), ring(r * taper, h / 2)], col);
  }
  rod(a, b, r, col, n = 8) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a)),
      mid = v
        .clone()
        .multiplyScalar(0.5)
        .add(new T.Vector3(...a));
    const h = v.length(),
      m = this.m;
    this.m = m
      .clone()
      .multiply(
        new T.Matrix4()
          .makeRotationFromQuaternion(
            new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()),
          )
          .setPosition(mid),
      );
    this.cyl(0, 0, 0, r, h, col, n);
    this.m = m;
  }
  finish(material) {
    const g = new T.BufferGeometry();
    g.userData.partEnds = this.partEnds;
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
