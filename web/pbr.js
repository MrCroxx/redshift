import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { guard } from '../art/source/guard.js';
import { drone } from '../art/source/drone.js';
import { truck } from '../art/source/truck.js';
import guardAO from '../art/models/guard.ao';
import droneAO from '../art/models/drone.ao';
import truckAO from '../art/models/truck.ao';
import { assemble } from './motion.js';
import { workshop } from '../art/source/workshop.js';
import workshopAO from '../art/models/workshop.ao';
import * as T from 'three';
import { lander } from '../art/source/lander.js';
import { gothic } from '../art/source/gothic.js';
import { geometry } from '../art/source/mesh.js';
import { finishes } from '../art/source/tooling.js';
import worksAO from '../art/models/lander.ao';
import vehicleAO from '../art/models/gothic.ao';
import albedo from '../art/materials/alloy-albedo.jpg';
import normal from '../art/materials/alloy-normal.jpg';
import orm from '../art/materials/alloy-orm.jpg';
import groundNormal from '../art/materials/basalt-normal.jpg';
import groundOrm from '../art/materials/basalt-orm.jpg';

function load(url, wrap = T.RepeatWrapping) {
  const t = new T.TextureLoader().load(url, () => window.dispatchEvent(new Event('resize')));
  t.wrapS = t.wrapT = wrap;
  t.anisotropy = 4;
  t.flipY = false;
  return t;
}
export function rockSurface(x, y) {
  const normalMap = load(groundNormal, T.MirroredRepeatWrapping),
    mask = load(groundOrm, T.MirroredRepeatWrapping);
  for (const t of [normalMap, mask]) {
    t.flipY = true;
    t.repeat.set(x, y);
  }
  return { normalMap, normalScale: new T.Vector2(1.4, 1.4), roughnessMap: mask, aoMap: mask, roughness: 1 };
}
let materials;
function coatings() {
  const map = load(albedo),
    normalMap = load(normal),
    mask = load(orm);
  map.colorSpace = T.SRGBColorSpace;
  const set = finishes.map(
    ([name, metalness, roughness, light]) =>
      new T.MeshStandardMaterial({
        name,
        metalness,
        roughness,
        vertexColors: true,
        ...(light
          ? { emissive: new T.Color(...light), emissiveIntensity: 2.35 }
          : { map, normalMap, metalnessMap: mask, roughnessMap: mask, aoMap: mask }),
      }),
  );
  // World-scale wear on individual rigid faces. The fourth varying carries
  // object height so grime collects along skirts and lower armour.
  for (const m of set.filter((m) => m.map)) {
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'attribute vec3 bevel; varying vec4 edge;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nedge=vec4(bevel,position.y);',
        );
      shader.fragmentShader =
        'varying vec4 edge;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec2 q=vMapUv;
        float pits=texture2D(map,q*.52+.23).g;
        float grit=texture2D(map,q*vec2(3.1,.24)+.49).b;
        float salt=texture2D(map,q*vec2(.33,1.54)).g;
        float seam=min(edge.x,min(edge.y,edge.z));
        float lip=1.-smoothstep(.0003,.0046,seam);
        float dust=1.-smoothstep(0.,.31,edge.w);
        float exposed=smoothstep(.59,.807,.4*pits+.6*grit);
        diffuseColor.rgb*=clamp(.73+(pits-.53)*1.94+(salt-.49)*.86,.26,1.43);
        diffuseColor.rgb*=mix(vec3(1),vec3(.79,.69,.64),dust);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.241,.221),.55*lip*exposed);
        diffuseColor.rgb+=.049*lip;
        diffuseColor.rgb*=.64+.36*smoothstep(.001,.024,seam+.01*grit);
        diffuseColor.rgb+=vec3(.057,.04,.028)*dust*grit;
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.18*(grit-.5)-lip*.24,.23,.91);
      `,
          );
    };
  }
  return set;
}
// Distances to the four physical edges of a plate. Omit the diagonal
// between its two triangles so the wear never outlines tessellation.
function panelEdges(g, surfaces) {
  const pt = g.attributes.position.array,
    attr = new Float32Array(pt.length).fill(1);
  const distance = (a, b) => Math.hypot(pt[a] - pt[b], pt[a + 1] - pt[b + 1], pt[a + 2] - pt[b + 2]);
  for (let i = 0; i < pt.length - 17; i += 9) {
    if (distance(i, i + 15) > 1e-6 || distance(i + 6, i + 9) > 1e-6) continue;
    for (const k of [i, i + 9]) {
      const a = distance(k, k + 3),
        b = distance(k + 3, k + 6),
        c = distance(k, k + 6),
        s = (a + b + c) / 2;
      const twice = 2 * Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
      if (twice < 0.0003) continue;
      attr[k] = twice / b;
      attr[k + 3] = attr[k + 6] = 0;
      attr[k + 1] = attr[k + 4] = 0;
      attr[k + 7] = twice / a;
    }
    i += 9;
  }
  for (const { start, edges } of surfaces ?? []) attr.set(edges, start);
  g.setAttribute('bevel', new T.BufferAttribute(attr, 3));
  return g;
}
const models = {
  guard: [guard, guardAO],
  truck: [truck, truckAO],
  drone: [drone, droneAO],
  hq: [lander, worksAO],
  tank: [gothic, vehicleAO],
  factory: [workshop, workshopAO],
};
export function hasDetail(kind) {
  return Object.hasOwn(models, kind);
}
export function detailed(kind, team) {
  const [build, ao] = models[kind];
  return assembly(build(), ao, team);
}
export function assembly(parts, ao, team = 0) {
  materials ??= coatings();
  let start = 0,
    root;
  for (const part of parts) {
    const end = start + part.vertices.length / 3;
    const m = assemble(
      part,
      panelEdges(geometry(part, team, ao.subarray(start, end)), part.surfaces),
      materials,
    );
    if (!root) root = m;
    else root.add(m);
    start = end;
  }
  return root;
}

// Linear HDR sky and broad strip reflections, prefiltered by Three.js.
export function atmosphere(scene, intensity) {
  const w = 128,
    h = 64,
    values = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const y = Math.sin(Math.PI * ((j + 0.5) / h - 0.5)),
        x = i / w;
      const sky = y > 0 ? 0.63 + 0.45 * y : 0.09;
      const horizon = 1.2 * Math.exp(-Math.abs(y - 0.12) * 9);
      const key = 12 * Math.exp(-((x - 0.35) ** 2 * 79 + (y - 0.46) ** 2 * 48));
      const rim = 7 * Math.exp(-((x - 0.86) ** 2 * 42 + (y - 0.14) ** 2 * 270));
      values.set(
        [
          sky * 0.67 + horizon + key + rim * 0.62,
          sky * 0.82 + horizon + key * 0.86 + rim * 0.79,
          sky + horizon + key * 0.71 + rim,
          1,
        ],
        (i + j * w) * 4,
      );
    }
  const env = new T.DataTexture(values, w, h, T.RGBAFormat, T.FloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  scene.environment = env;
  scene.environmentIntensity = intensity;
}

export function squad(source) {
  const group = new T.Group();
  group.name = 'Squad';
  for (const [x, z] of [
    [0, 0.216],
    [-0.228, -0.177],
    [0.228, -0.177],
  ]) {
    const soldier = cloneRig(source);
    soldier.scale.setScalar(0.875);
    soldier.position.set(x, 0, z);
    group.add(soldier);
  }
  return group;
}
