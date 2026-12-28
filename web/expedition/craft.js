// Articulated models are built once per LOD and side. Each rigid assembly,
// including its glass, trim and lights, is a single indexed draw.
import * as T from 'three';
import { fieldLight } from '../field-light.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from '../geometry.js';

export const PI = Math.PI,
  tau = PI * 2,
  sides = [-1, 1];
export const V = (...p) => new T.Vector3(...p);
export const point = (r, a, y = 0) => [r * Math.sin(a), y, r * Math.cos(a)];
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const path = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));

// Tileable clay crazing and brushed grain. The red channel is the fine
// displacement, green is the wall of each Voronoi cell, blue is oxide.
function pattern() {
  const n = 256,
    data = new Uint8Array(n * n * 4),
    rand = rng(378);
  const sites = Array.from({ length: 144 }, () => [rand(), rand()]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const warp = (a, b) =>
        0.049 * Math.sin((a * tau) / 16 + 1.4 * Math.cos((b * tau) / 32)) + 0.036 * (rand() - 0.5);
      const u = (x / n) * 12 + warp(y, x),
        v = (y / n) * 12 + warp(x, y);
      let first = 10,
        second = 10;
      for (let a = Math.floor(u) - 1; a <= Math.floor(u) + 1; a++)
        for (let b = Math.floor(v) - 1; b <= Math.floor(v) + 1; b++) {
          const site = sites[((a + 12) % 12) + 12 * ((b + 12) % 12)];
          const d = (a + site[0] - u) ** 2 + (b + site[1] - v) ** 2;
          if (d < first) {
            second = first;
            first = d;
          } else if (d < second) second = d;
        }
      const edge = Math.min(1, 15 * (Math.sqrt(second) - Math.sqrt(first)));
      const grit = rand();
      data[i] = Math.round(75 + grit * 81 + 51 * edge);
      data[i + 1] = Math.round(255 * edge);
      data[i + 2] = Math.round(
        120 +
          70 * (grit - 0.5) +
          46 * Math.sin((u * tau) / 3 + Math.cos((v * tau) / 4) * 2) +
          24 * Math.cos(((v + u) * tau) / 2),
      );
      data[i + 3] = 255;
    }
  const map = new T.DataTexture(data, n, n, T.RGBAFormat, T.UnsignedByteType);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

let shared;
function coating() {
  if (shared) return shared;
  const tile = pattern();
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    metalness: 1,
    roughness: 1,
    bumpMap: tile,
    bumpScale: 0.0028,
  });
  m.name = 'Expedition surfaces';
  m.customProgramCacheKey = () => 'expedition/strata/4';
  m.onBeforeCompile = (s) => {
    s.uniforms.strata = { value: tile };
    s.vertexShader =
      'attribute vec4 finish; varying vec4 skinParams;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n skinParams=finish;');
    s.fragmentShader =
      'uniform sampler2D strata; varying vec4 skinParams;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 q=vBumpMapUv;
        vec3 pat=texture2D(strata,q).rgb;
        float grain=texture2D(strata,q*vec2(.12,1.95)).r;
        float ceramicChip=texture2D(strata,q*3.17).b;
        float clay=max(0.,skinParams.w);
        vec3 closeup=texture2D(strata,q*.263+.541).rgb;
        float vein=clay*max(1.-pat.g,(1.-closeup.g)*.88);
        float bevel=max(0.,-skinParams.w);
        float abrasion=bevel*smoothstep(.35,.62,pat.b*.57+grain*.43);
        float dust=.24*(pat.b-.45)+.42*(grain-.59)+.28*(ceramicChip-.43);
        float fleck=smoothstep(.71,.88,ceramicChip)*smoothstep(.49,.73,pat.b);
        float oxide=smoothstep(.24,.69,closeup.b*.62+pat.r*.38);
        float worn=smoothstep(.35,.78,grain*.37+pat.b*.63);
        vec3 finishTint=mix(vec3(.91,.975,1.04),vec3(1.11,.966,.834),oxide);
        vec3 raw=diffuseColor.rgb;
        diffuseColor.rgb*=mix((.79+dust*1.26+(.37*oxide))*finishTint,vec3(.215,.124,.081),vein);
        diffuseColor.rgb*=1.-clay*.19*(1.-worn);
        diffuseColor.rgb*=mix(vec3(.73,.69,.68),vec3(1.),smoothstep(.12,.55,pat.b*.67+closeup.r*.33));
        diffuseColor.rgb+=vec3(.088,.058,.032)*fleck*(1.-clay);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.235,.193,.153),.64*abrasion);
        diffuseColor.rgb*=1.-.26*bevel*(1.-abrasion);
        if(skinParams.z>0.) diffuseColor.rgb=raw; `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\n metalnessFactor*=skinParams.x;',
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n roughnessFactor=clamp(skinParams.y-dust*.42+vein*.15-.18*abrasion,.13,1.);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*skinParams.z;',
        );
    fieldLight(s);
  };
  return (shared = m);
}
// Albedo, metallic, roughness, radiance, ceramic crazing.
export const black = [0x19191d, 0.62, 0.55],
  iron = [0x3f4144, 0.69, 0.52],
  edge = [0x847f77, 0.78, 0.38],
  voids = [0x0e0d13, 0.15, 0.8],
  copper = [0x875533, 0.78, 0.45],
  bone = [0xc9bca9, 0.06, 0.64, 0, 1],
  ash = [0xab937c, 0.1, 0.76, 0, 1],
  ivory = [0xd4c2af, 0.11, 0.53, 0, 0.81],
  lip = [0x563d32, 0.23, 0.6],
  flesh = [0x361c22, 0.09, 0.38],
  muscle = [0x291622, 0.05, 0.43],
  scar = [0x562a27, 0.11, 0.43],
  garnet = [0xed2a16, 0.26, 0.23, 2.8],
  gold = [0xffab43, 0.12, 0.32, 2.3],
  frost = [0x94fff0, 0.14, 0.23, 1.85];
const up = V(0, 1, 0);
export function claywork(team, high) {
  const c = craft(team, high);
  c.paint = [[0x733727, 0x345455, 0x58444f][team], 0.13, 0.725, 0, 1];
  c.light = [0xf2a153, 0.12, 0.46, 0.68];
  return c;
}
export function craft(team, high = true) {
  const body = new T.Group();
  const paint = [[0x812619, 0x23516a, 0x554064][team], 0.54, 0.55];
  const light = [[0xff793d, 0x76bbc5, 0xb999ce][team], 0.17, 0.32, 1.08];
  const batches = new Map();
  function group(parent, name, p = [0, 0, 0], rotation) {
    const g = new T.Group();
    g.name = name;
    g.position.set(...p);
    if (rotation) g.rotation.set(...rotation);
    parent.add(g);
    return g;
  }
  // Apply each local transform before baking geometry into the moving parent.
  function mesh(parent, geo, material, position, rotation, scale, uv = false) {
    // Compute bevel wear before rotating the panel. The fourth finish
    // component stores positive clay crack strength or negative metal wear.
    let bevel;
    if (geo instanceof RoundedBoxGeometry && material[1] > 0.33) {
      const n = geo.attributes.normal;
      bevel = new Float32Array(n.count);
      for (let i = 0; i < n.count; i++) {
        const major = Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i)));
        bevel[i] = Math.min(1, (1 - major) * 5);
      }
    }
    if (scale) geo.scale(...scale);
    if (rotation) {
      if (rotation.isQuaternion) geo.applyQuaternion(rotation);
      else geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    }
    if (position) geo.translate(...position);
    if (!batches.has(parent))
      batches.set(parent, { p: [], n: [], uv: [], c: [], finish: [], i: [], partEnds: [] });
    const a = batches.get(parent);
    const { position: p, normal: n, uv: tex, color: shade } = geo.attributes;
    const off = a.p.length / 3;
    const [tint, metal, rough, light = 0, clay = 0] = material;
    const color = new T.Color(tint);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      a.p.push(x, y, z);
      a.n.push(nx, ny, nz);
      a.finish.push(metal, rough, light, bevel ? -bevel[i] : clay);
      if (uv) a.uv.push(tex.getX(i), tex.getY(i));
      else a.uv.push((x + 0.69 * z) * 2.9, (y + 0.39 * z - 0.26 * x) * 2.9);
      const f = (shade ? shade.getX(i) : 1) * (light ? 1 : 0.91 + 0.09 * ny);
      a.c.push(color.r * f, color.g * f, color.b * f);
    }
    // Keep the authored primitive boundaries after batching. A hinge must
    // carry a whole plate, including its bevels and side walls.
    a.partEnds.push(off + p.count);
    const index = geo.index;
    for (let i = 0; i < (index?.count || p.count); i++) a.i.push(off + (index ? index.getX(i) : i));
    geo.dispose();
  }
  function finish() {
    for (const [parent, a] of batches) {
      const geo = new T.BufferGeometry();
      for (const [key, data, n] of [
        ['position', a.p, 3],
        ['normal', a.n, 3],
        ['color', a.c, 3],
        ['uv', a.uv, 2],
        ['finish', a.finish, 4],
      ])
        geo.setAttribute(key, new T.Float32BufferAttribute(data, n));
      geo.setIndex(a.i);
      geo.userData.partEnds = a.partEnds;
      const m = new T.Mesh(geo, coating());
      m.name = 'plate.' + (parent.name || 'body');
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    }
    return body;
  }
  // Faceted, tapered solids follow a centreline. The last two columns
  // give full width along the specified rib and full depth normal to
  // the path. Closed ends and small chamfers catch a raking light.
  function keel(g, m, stations, across = [1, 0, 0]) {
    const p = [],
      idx = [],
      n = [],
      tones = [];
    const outline = [
      [-0.73, 1],
      [0.73, 1],
      [1, 0.59],
      [1, -0.59],
      [0.73, -1],
      [-0.73, -1],
      [-1, -0.59],
      [-1, 0.59],
    ];
    const path = stations.map(([x, y, z, w, d], i) => {
      const t = V(...stations[Math.min(i + 1, stations.length - 1)])
        .sub(V(...stations[Math.max(0, i - 1)]))
        .normalize();
      const normal = t
        .clone()
        .cross(V(...across))
        .normalize();
      const base = normal.clone().cross(t);
      return outline.map(([u, v]) =>
        V(x, y, z)
          .addScaledVector(base, (u * w) / 2)
          .addScaledVector(normal, (v * d) / 2),
      );
    });
    function face(a, b, c, d, brightness = 1) {
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const i = p.length / 3;
      for (const v of [a, b, c, d]) {
        p.push(...v.toArray());
        n.push(...normal.toArray());
        tones.push(brightness, brightness, brightness);
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    for (let i = 1; i < path.length; i++)
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        face(path[i - 1][j], path[i][j], path[i][k], path[i - 1][k], j % 2 ? 1.34 : 1);
      }
    for (const ring of [path[0], path.at(-1).slice().reverse()])
      for (let j = 1; j < 7; j += 2) face(ring[0], ring[j], ring[j + 1], ring[j + 2], 0.82);
    const geo = new T.BufferGeometry();
    for (const [key, b] of [
      ['position', p],
      ['normal', n],
      ['color', tones],
    ])
      geo.setAttribute(key, new T.Float32BufferAttribute(b, 3));
    geo.setIndex(idx);
    mesh(g, geo, m);
  }
  function box(g, m, p, size, rot, r = 0) {
    mesh(
      g,
      high && r > 0 ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size),
      m,
      p,
      rot,
    );
  }
  function ball(g, m, p, size, rot, n = high ? 14 : 8) {
    mesh(
      g,
      new T.SphereGeometry(1, n, Math.max(5, Math.floor(n * 0.62))),
      m,
      p,
      rot,
      typeof size === 'number' ? [size, size, size] : size,
    );
  }
  function rod(g, m, a, b, r, r2 = r, n = high ? 9 : 5) {
    const v = V(...b).sub(V(...a)),
      len = v.length();
    if (len < 0.00001) return;
    const q = new T.Quaternion().setFromUnitVectors(up, v.normalize());
    mesh(g, new T.CylinderGeometry(r2, r, len, n, 1, false), m, lerp(a, b, 0.5), q);
  }
  function beam(g, m, a, b, w, d = w, r = 0) {
    const v = V(...b).sub(V(...a)),
      len = v.length();
    if (len < 0.00001) return;
    box(g, m, lerp(a, b, 0.5), [w, len, d], new T.Quaternion().setFromUnitVectors(up, v.normalize()), r);
  }
  function disc(g, m, p, r, h, r2 = r, n = high ? 24 : 12) {
    rod(g, m, add(p, [0, -h / 2, 0]), add(p, [0, h / 2, 0]), r, r2, n);
  }
  function ring(g, m, p, r, w, rot = [PI / 2, 0, 0], arc = tau, n = high ? 32 : 16) {
    mesh(g, new T.TorusGeometry(r, w, high ? 7 : 4, n, arc), m, p, rot);
  }
  // A parametric patch carries its own UVs and baked occlusion. The
  // optional final coordinate darkens deep folds and plate intersections.
  function sheet(g, m, a, b, fn, uv = [1, 1], flip = false) {
    const p = [],
      tex = [],
      idx = [],
      sh = [];
    for (let j = 0; j <= b; j++)
      for (let i = 0; i <= a; i++) {
        const u = i / a,
          v = j / b;
        const [x, y, z, c = 1] = fn(u, v);
        p.push(x, y, z);
        tex.push(uv[0] * u, uv[1] * v);
        sh.push(c, c, c);
        if (i && j) {
          const d = j * (a + 1) + i,
            s = d - a - 2;
          if (flip) idx.push(s, d, s + 1, s, d - 1, d);
          else idx.push(s, s + 1, d, s, d, d - 1);
        }
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(sh, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(g, geo, m, null, null, null, true);
  }
  // Parallel-transported frames keep a taper circular through tight bends.
  function tube(g, m, pts, r, r2 = r, n = high ? 8 : 5, len = (pts.length - 1) * (high ? 3 : 2)) {
    const curve = new T.CatmullRomCurve3(pts.map((p) => V(...p.slice(0, 3))));
    curve.arcLengthDivisions = Math.max(32, len * 2);
    const frames = curve.computeFrenetFrames(len, false),
      centres = curve.getSpacedPoints(len);
    sheet(
      g,
      m,
      n,
      len,
      (u, v) => {
        const i = Math.round(v * len),
          a = tau * u;
        const radius = typeof r === 'function' ? r(v) : r + (r2 - r) * v;
        return centres[i]
          .clone()
          .addScaledVector(frames.normals[i], radius * Math.cos(a))
          .addScaledVector(frames.binormals[i], radius * Math.sin(a))
          .toArray();
      },
      [0.58, curve.getLength() * 2.4],
    );
  }
  return {
    team,
    high,
    body,
    paint,
    light,
    group,
    box,
    ball,
    mesh,
    keel,
    rod,
    beam,
    disc,
    ring,
    sheet,
    tube,
    finish,
  };
}
