import { apron as paintApron } from './expedition/aprons.js';
import { rockSurface } from './pbr.js';
import basalt from './basalt.jpg';
import * as T from 'three';
import { Parts, rng, TAU, materials } from './geometry.js';
import { minerals } from './minerals.js';
import { W, H, bases } from '../engine.js';
const random = rng(73);
const table = Float32Array.from({ length: 65536 }, random);
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = i + (j << 8);
  const a = x - i,
    b = y - j;
  return (
    (table[k & 65535] * (1 - a) + table[(k + 1) & 65535] * a) * (1 - b) +
    (table[(k + 256) & 65535] * (1 - a) + table[(k + 257) & 65535] * a) * b
  );
}
const X = -10,
  Z = -11,
  DX = W - 2 * X,
  DZ = H - 2 * Z;
const pads = (homes = bases) =>
  homes.map(([x, y], i) => [
    x,
    y,
    homes.length === 3 ? [Math.PI / 2, -Math.PI / 2, 0][i] : i * Math.PI,
    5,
    5,
    i,
  ]);
function paving(x, z, aprons) {
  let weight = 0;
  for (const [u, v, yaw, cols, rows] of aprons) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const a = Math.abs((x - u) * c - (z - v) * s) - cols * 0.67,
      b = Math.abs((x - u) * s + (z - v) * c) - rows * 0.67;
    weight = Math.max(weight, Math.min(1, 0.5 - 2 * Math.max(a, b, (a + b + 0.75) * 0.707)));
  }
  return weight;
}
function surface(land, sides, aprons) {
  const canvas = document.createElement('canvas'),
    // Keep even the enlarged marchlands inside a 4096 texture. Detail
    // normals and surface wear are tiled in world space, independently.
    s = Math.min(38, Math.floor(4096 / Math.max(DX, DZ)));
  canvas.width = DX * s;
  canvas.height = DZ * s;
  const g = canvas.getContext('2d'),
    im = g.createImageData(canvas.width, canvas.height);
  for (let j = 0, n = 0; j < canvas.height; j++)
    for (let i = 0; i < canvas.width; i++) {
      const x = i / s + X,
        z = j / s + Z,
        w = noise(x * 3, z * 3);
      const f =
        34 +
        noise(x / 3, z / 3) * 36 +
        noise(x + 0.19 * w, z * 0.65) * 20 +
        w * 13 +
        noise(x * 11, z * 15) * 16 +
        random() * 32;
      im.data[n++] = f - 1;
      im.data[n++] = f - 2;
      im.data[n++] = f + 1;
      im.data[n++] = 255;
    }
  g.putImageData(im, 0, 0);
  g.scale(s, s);
  g.translate(-X, -Z);
  function road(path, width) {
    for (let i = 0; i < 120; i++) {
      g.save();
      const r = random() - 0.5;
      g.translate(r * width * 0.65, r * width);
      g.lineWidth = 0.025 + random() * 0.18;
      g.strokeStyle = i % 3 ? '#e5d0ac09' : '#1b1e260e';
      g.stroke(path);
      g.restore();
    }
    for (let dir of [-1, 1])
      for (let k = 0; k < 4; k++) {
        g.save();
        let d = dir * (0.22 * width + k * 0.032);
        g.translate(0.65 * d, d);
        g.lineWidth = k === 0 ? 0.09 : 0.036;
        g.strokeStyle = k === 0 ? '#18192146' : '#352d2744';
        g.stroke(path);
        g.setLineDash([0.022, 0.054]);
        g.lineWidth = 0.131;
        g.strokeStyle = '#e8d5b423';
        g.stroke(path);
        g.restore();
      }
  }
  // Heavy traffic radiates from each real apron. Keep the side routes
  // visible past the first ridge, including Caldera's rear mineral belts.
  if (aprons.length === 3) {
    for (let t = 0; t < 2; t++) {
      g.save();
      if (t) {
        g.translate(W, 0);
        g.scale(-1, 1);
      }
      road(new Path2D('M9 62 Q16 61 21 59 Q26 58 29 54 C34 52 36 47 39 45 L48 43'), 1.35);
      road(new Path2D('M16 62 C25 63 34 61 40 60 L48 59'), 1.08);
      road(new Path2D('M16 62 Q12 59 14 51 C13 43 16 40 21 38 L25 34'), 0.82);
      road(new Path2D('M48 8 C46 14 43 16 41 20 Q39 26 34 28 L29 31'), 0.93);
      g.restore();
    }
    road(new Path2D('M35 12 Q44 9 48 8 Q55 7 61 10'), 0.97);
    road(new Path2D('M48 8 C50 17 44 20 44 26 C44 29 49 31 48 43'), 1.26);
  } else
    for (let t = 0; t < 2; t++) {
      g.save();
      if (t) {
        g.translate(W - 1, H - 1);
        g.rotate(Math.PI);
      }
      road(new Path2D('M3 14 Q5 22 9 24 Q13 25 13 28 C14 31 19 30 24 31 Q38 29 47 35'), 1.1);
      road(new Path2D('M4 14 Q8 11 14 8 C19 5 26 6 34 6 Q43 8 46 16'), 1);
      road(new Path2D('M7 21 C12 22 14 19 19 19 L30 18 Q39 18 43 21 Q40 30 48 35'), 1.25);
      road(new Path2D('M8 21 Q11 18 11 14'), 0.8);
      road(new Path2D('M12 29 C12 33 20 37 18 42 Q16 51 8 52'), 0.87);
      g.restore();
    }

  // The ash gives way to modular load-bearing plates under the permanent
  // landing aprons. Paint them into the ground so ruts and shadows cross
  // the joints without z-fighting.
  const patina = rng(587);
  for (const [x, z, yaw, cols, rows, team] of aprons) {
    g.save();
    g.translate(x, z);
    g.rotate(-yaw);
    const faction = sides?.[team];
    if (faction && faction !== 'human') {
      paintApron(g, faction, cols);
      g.restore();
      continue;
    }
    const w = cols * 0.67,
      d = rows * 0.67;
    const slab = new Path2D();
    slab.moveTo(-w + 0.75, -d);
    slab.lineTo(w - 0.75, -d);
    slab.lineTo(w, -d + 0.75);
    slab.lineTo(w, d - 0.75);
    slab.lineTo(w - 0.75, d);
    slab.lineTo(-w + 0.75, d);
    slab.lineTo(-w, d - 0.75);
    slab.lineTo(-w, -d + 0.75);
    slab.closePath();
    g.lineWidth = 0.17;
    g.strokeStyle = '#242128c5';
    g.stroke(slab);
    g.clip(slab);
    g.fillStyle = '#22232ae5';
    g.fill(slab);
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const u = i * 1.34 - w,
          v = j * 1.34 - d;
        const val = 70 + Math.floor(patina() * 21);
        g.fillStyle = 'rgb(' + val + ',' + (val + 1) + ',' + (val + 4) + ')';
        g.fillRect(u + 0.019, v + 0.019, 1.302, 1.302);
        g.strokeStyle = '#d7d1c44c';
        g.lineWidth = 0.016;
        g.strokeRect(u + 0.041, v + 0.041, 1.255, 1.255);
        g.fillStyle = '#202028a1';
        for (const k of [0.105, 1.235])
          for (const l of [0.095, 1.245]) g.fillRect(u + k - 0.021, v + l - 0.021, 0.042, 0.042);
        if (patina() < 0.28) {
          g.fillRect(u + 0.148, v + 0.105, 0.304, 0.069);
          g.fillStyle = '#a4a09377';
          g.fillRect(u + 0.173, v + 0.12, 0.248, 0.021);
        }
        for (let k = 0; k < 10; k++) {
          g.fillStyle = patina() < 0.5 ? '#fff5d909' : '#1a172110';
          g.fillRect(u + patina(), v + patina() * 1.2, 0.3, 0.023 + patina() * 0.091);
        }
      }
    g.lineWidth = 0.05;
    g.strokeStyle = '#c9b07da6';
    g.stroke(slab);
    g.save();
    g.scale(0.95, 0.95);
    g.setLineDash([0.38, 0.24]);
    g.lineWidth = 0.064;
    g.strokeStyle = '#d6a86694';
    g.stroke(slab);
    g.restore();
    const radius = cols === 5 ? 2.69 : 1.77;
    for (const sign of [-1, 1]) {
      g.save();
      g.scale(sign, 1);
      g.beginPath();
      g.arc(0, 0, radius, -2.07, 1.073);
      g.lineWidth = 0.055;
      g.strokeStyle = '#dcd6b8a6';
      g.stroke();
      g.fillStyle = '#d3c9ac99';
      g.fillRect(1.026, radius * 0.836, 0.049, d - radius * 0.836);
      for (let j = 0; j < 7; j++) {
        g.save();
        g.translate(1.125 + j * 0.119, d - 0.41);
        g.rotate(0.59);
        g.fillStyle = '#e5a05299';
        g.fillRect(0, 0, 0.059, 0.254);
        g.restore();
      }
      g.restore();
    }
    for (let k = 0; k < 3800; k++) {
      g.fillStyle = k % 3 ? '#342f3339' : '#ddc7af20';
      g.fillRect((patina() * 2 - 1) * w, (patina() * 2 - 1) * d, patina() * 0.119, 0.037);
    }
    g.restore();
  }
  for (let i = 0; i < 18500; i++) {
    const x = random() * W,
      z = random() * H,
      r = random() ** 4 * 0.094 + 0.009;
    g.fillStyle = random() < 0.6 ? '#221f217d' : '#c2b7a958';
    g.fillRect(x, z, r, r * 0.54);
  }
  for (let i = 0; i < W * H; i++)
    if (land[i] === 1) {
      const x = i % W,
        z = Math.floor(i / W),
        a = g.createRadialGradient(x, z, 0.23, x, z, 1.22);
      a.addColorStop(0, '#0b0b1277');
      a.addColorStop(1, '#00000000');
      g.fillStyle = a;
      g.fillRect(x - 1.22, z - 1.22, 2.44, 2.44);
    }
  // Oxidation follows the buried vein in broken streaks across the ash.
  const fissures = rng(24863);
  for (let i = 0; i < W * H; i++) {
    if (land[i] !== 3) continue;
    g.save();
    g.translate(i % W, Math.floor(i / W));
    g.rotate(fissures() * 2.2);
    const stain = g.createRadialGradient(0, 0, 0, 0, 0, 1.42);
    stain.addColorStop(0, '#080f16e6');
    stain.addColorStop(0.39, '#0f171e9d');
    stain.addColorStop(0.66, '#253b375e');
    stain.addColorStop(1, '#36251e00');
    g.fillStyle = stain;
    g.fillRect(-1.5, -1.5, 3, 3);
    for (let j = 0; j < 330; j++) {
      g.fillStyle = j % 4 ? '#18262264' : j % 3 ? '#67a58e78' : '#ae8b6b66';
      const u = fissures() * 2 - 1;
      g.fillRect(
        1.6 * u,
        (fissures() - 0.5) * (1.5 - u * u),
        0.038 + 0.157 * fissures(),
        0.011 + 0.056 * fissures(),
      );
    }
    g.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function groundHeight(land, homes = bases) {
  const aprons = pads(homes);
  return function height(x, z) {
    // Include the full support of the ridge falloff on both sides of a
    // cell. A 3x3 stencil starting at floor(x) - 1 drops part of the
    // eastern and southern slopes as a vehicle crosses a grid line.
    const reach = 1.57;
    let h = 0;
    for (let i = Math.ceil(x - reach); i <= x + reach; i++)
      for (let j = Math.ceil(z - reach); j <= z + reach; j++) {
        if (i >= 0 && j >= 0 && i < W && j < H && land[i + j * W] === 2) {
          const k = Math.max(0, Math.min(1, (reach - Math.hypot(i - x, j - z)) / 1.18));
          h = Math.max(h, 0.61 * k * k * (3 - 2 * k));
        }
      }
    const variability = 1 - 0.984 * paving(x, z, aprons);
    return h + variability * (noise(x * 1.6, z * 1.6) * 0.052 + noise(x * 0.5, z * 0.5) * 0.098 - 0.075);
  };
}

export function terrain(scene, land, material, air, sides, homes) {
  const aprons = pads(homes);
  const idx = (x, z) => Math.round(x) + W * Math.round(z);
  const height = groundHeight(land, homes);
  const ground = new T.PlaneGeometry(DX, DZ, DX * 4, DZ * 4);
  ground.rotateX(-Math.PI / 2);
  ground.translate(X + DX / 2, 0, Z + DZ / 2);
  const pos = ground.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  ground.computeVertexNormals();
  const apron = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) apron[i] = paving(pos.getX(i), pos.getZ(i), aprons);
  ground.setAttribute('apron', new T.BufferAttribute(apron, 1));
  const printMap = new T.WebGLRenderTarget(W * 32, H * 32, { depthBuffer: false });
  const map = surface(land, sides, aprons),
    floor = new T.Mesh(ground, new T.MeshStandardMaterial({ map, ...rockSurface(DX / 9, DZ / 9) }));
  const grain = new T.TextureLoader().load(basalt, () => window.dispatchEvent(new Event('resize')));
  grain.wrapS = grain.wrapT = T.MirroredRepeatWrapping;
  grain.repeat.set(DX / 9, DZ / 9);
  grain.anisotropy = 4;
  floor.material.onBeforeCompile = (s) => {
    s.uniforms.strata = { value: grain };
    s.uniforms.printMap = { value: printMap.texture };
    s.uniforms.mapSize = { value: new T.Vector2(W, H) };
    s.uniforms.wind = { value: air.field };
    s.uniforms.clock = air.clock;
    s.vertexShader =
      'attribute float apron; varying vec4 site;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsite=vec4(position,apron);',
      );
    s.fragmentShader =
      'uniform sampler2D strata,wind,printMap; uniform vec2 mapSize; uniform float clock; varying vec4 site;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    vec3 clay=texture2D(strata,vNormalMapUv).rgb;
    float speckle=texture2D(strata,vNormalMapUv*2.8).r;
    vec2 markUv=(site.xz+.5)/mapSize;
    float imprint=texture2D(printMap,clamp(markUv,.0,1.)).r;
    imprint*=step(0.,min(markUv.x,markUv.y))*step(max(markUv.x,markUv.y),1.);
    diffuseColor.rgb*=1.-imprint*.68;
    float pad=site.w;
    float dust=texture2D(strata,vNormalMapUv*.24+.29).r;
    float ash=texture2D(strata,vNormalMapUv*.533).r;
    float damp=smoothstep(.29,.504,.61*dust+.39*ash);
    float crust=smoothstep(.09,.55,site.y);
    vec2 p=site.xz+clock*vec2(.32,-.079);
    float shade=texture2D(wind,p*.024+.09).r;
    float chip=clamp(clay.r*3.1+speckle*.97-.74,.27,1.76);
    diffuseColor.rgb*=mix(chip,.69+.38*chip,pad);
    diffuseColor.rgb*=mix(vec3(.87,.87,.924),vec3(1.15,.912,.72),smoothstep(.29,.49,ash));
    diffuseColor.rgb*=mix(1.,.71,damp);
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.44,1.31,1.06),crust);
    diffuseColor.rgb*=1.-.31*smoothstep(.35,.67,shade);
    float ledge=smoothstep(.088,.158,site.y)*(1.-smoothstep(.35,.538,site.y));
    diffuseColor.rgb*=1.-ledge*(.29+.12*sin(site.y*62.+ash*8.));

    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-.35*pad-.24*damp+.12*imprint+.06*chip,.28,.99);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;
      mapN.xy*=normalScale*(1.-.805*pad)*sign(1.-mod(vNormalMapUv,2.));
      normal=normalize(tbn*mapN);`,
        );
  };
  floor.receiveShadow = true;
  scene.add(floor);
  const rockMat = materials(true, grain);
  // Broken hexagonal basalt columns with different fracture planes, surrounded by scree.
  function rock(p, x, z, r, h, low = false) {
    const n = low ? 4 : 5 + Math.floor(random() * 3),
      rot = random() * TAU,
      base = height(x, z) - 0.048;
    const tilt = random() * 0.81 - 0.43,
      dx = random() * 0.22,
      dz = random() * 0.16;
    const verts = Array.from({ length: n }, (_, i) => {
      const a = rot + (i * TAU) / n,
        b = r * (0.78 + random() * 0.36);
      return [b * Math.cos(a), b * Math.sin(a), r * (random() * 0.51 - 0.22)];
    });
    const layer = (s, y, t) =>
      verts.map(([u, v, f]) => [
        x + u * s + dx * t * r,
        base + h * y + (tilt * u + f) * t,
        z + v * s + dz * t * r,
      ]);
    let tint = random();
    const col = tint < 0.16 ? 0x373a43 : tint < 0.61 ? 0x50525b : tint < 0.92 ? 0x63636a : 0x77767a;
    p.layers(
      low
        ? [layer(1, 0, 0), layer(0.53, 1, 1)]
        : [layer(1.25, 0, 0), layer(1.03, 0.56, 0.6), layer(0.91, 0.88, 0.89), layer(0.64, 1, 1)],
      col,
    );
  }
  const flecks = new T.Group();
  scene.add(flecks);
  for (let tx = -8; tx < W + 8; tx += 8)
    for (let tz = -8; tz < H + 8; tz += 8) {
      const p = new Parts(),
        loose = new Parts();
      for (let x = tx; x < tx + 8; x++)
        for (let z = tz; z < tz + 8; z++) {
          const outside = x < 0 || z < 0 || x >= W || z >= H;
          const cliff = outside ? noise(x * 0.22, z * 0.24) > 0.34 : land[idx(x, z)] === 1;
          if (cliff) {
            const density = outside ? 2 : 3;
            for (let i = 0; i < density; i++)
              for (let j = 0; j < density; j++) {
                const u = x + (i + random() * 0.5) / density - 0.4,
                  v = z + (j + random() * 0.5) / density - 0.4;
                const near = x < 15 || x > W - 16;
                const h =
                  (0.43 + noise(u * 0.6, v * 0.6) * 1.32 + random() * 0.49) *
                  (outside ? 1.81 : near ? 0.68 : 1.03);
                // Clip the outer columns to the actual blocked tile. Tiny
                // scree can extend past the cliff, tall pillars cannot.
                const radius = (0.59 + random() * 0.38) / density;
                const edgeX = land[idx(x + Math.sign(u - x), z)] === 1 ? 1 : 0.53 - Math.abs(u - x);
                const edgeY = land[idx(x, z + Math.sign(v - z))] === 1 ? 1 : 0.53 - Math.abs(v - z);
                const edge = Math.min(edgeX, edgeY) / 1.43;
                rock(p, u, v, outside ? radius : Math.min(radius, edge), h);
              }
            if (!outside)
              for (let i = 0; i < 34; i++) {
                const u = x + random() * 1.39 - 0.695,
                  v = z + random() * 1.39 - 0.695;
                const r = 0.028 + random() ** 3 * 0.132;
                rock(loose, u, v, r, r * (1 + random() * 1.28), i % 3 !== 0);
              }
          } else {
            for (let i = 0; i < 6; i++) {
              const r = 0.023 + random() ** 5 * 0.082;
              if (paving(x, z, aprons) > 0.5) continue;
              rock(loose, x + random() - 0.5, z + random() - 0.5, r, 0.052 + r * 0.75, true);
            }
          }
        }
      if (p.vertices.length) scene.add(p.finish(rockMat));
      // Gravel receives light but its sub-pixel shadow is both unstable
      // and expensive. The large columns still cast their full silhouette.
      if (loose.vertices.length) {
        const chips = loose.finish(rockMat);
        chips.castShadow = false;
        flecks.add(chips);
      }
    }
  // Low-profile transfer grates in the landing apron. Loading lights on
  // the truck illuminate the slots as the paired bins empty.
  const grates = new Parts();
  for (const [x, z, angle, cols] of aprons) {
    if (cols !== 5) continue;
    grates.at(x, 0, z, angle, () => {
      for (const side of [-1, 1])
        grates.at(side * 1.3, 0, -2.45, 0, () => {
          grates.box(0, 0.003, 0, 1.21, 0.019, 1.12, 0x22272d, 0.124);
          for (let i = -5; i <= 5; i++) {
            grates.box(0, 0.014, i * 0.089, 0.962, 0.019, 0.047, i % 2 ? 0x53575a : 0x44464b, 0.009);
          }
          for (const sign of [-1, 1]) {
            grates.box(0.527 * sign, 0.014, 0, 0.053, 0.025, 0.924, 0xaba18d, 0.011);
            for (const end of [-1, 1]) {
              grates.box(sign * 0.527, 0.028, end * 0.388, 0.036, 0.011, 0.118, [1.9, 0.63, 0.11]);
              grates.box(sign * 0.372, 0.023, end * 0.491, 0.239, 0.012, 0.033, 0xd28b36);
            }
          }
        });
    });
  }
  scene.add(grates.finish(material));
  const ore = minerals(scene, land, height, material, rockMat);
  return { height, ore, printMap, ground, flecks };
}
