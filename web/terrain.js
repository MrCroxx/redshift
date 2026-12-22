import * as T from 'three';
import { Parts, rng, TAU, materials } from './geometry.js';
import { model } from './models.js';
import { W, H } from '../engine.js';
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
  DX = 68,
  DZ = 52;
function surface(land) {
  const canvas = document.createElement('canvas'),
    s = 42;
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
  for (let t = 0; t < 2; t++) {
    g.save();
    if (t) {
      g.translate(W - 1, H - 1);
      g.rotate(Math.PI);
    }
    road(new Path2D('M4 10 Q4 16 7 19 Q9 21 12 21 Q15 21 17 24 Q20 27 25 24 L33 23'), 1.1);
    road(new Path2D('M4 10 C10 7 10 12 13 6 S24 6 30 5'), 1);
    road(new Path2D('M6 17 C11 18 10 15 15 15 L27 14 Q32 13 34 9'), 1.25);
    road(new Path2D('M8 19 Q10 17 10 13'), 0.8);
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
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function terrain(scene, land, material) {
  const idx = (x, z) => Math.round(x) + W * Math.round(z);
  function height(x, z) {
    const u = Math.floor(x),
      v = Math.floor(z);
    let h = 0;
    for (let i = u - 1; i <= u + 1; i++)
      for (let j = v - 1; j <= v + 1; j++) {
        if (land[i + j * W] === 2) h = Math.max(h, 0.35 * Math.min(1, 1.46 - Math.hypot(i - x, j - z)));
      }
    const d = Math.min(
      1,
      Math.abs(x - 6) * 0.4 + Math.abs(z - 17) * 0.4,
      Math.abs(x - 41) * 0.4 + Math.abs(z - 12) * 0.4,
    );
    return h + d * (noise(x * 1.6, z * 1.6) * 0.052 + noise(x * 0.5, z * 0.5) * 0.082 - 0.065);
  }
  const ground = new T.PlaneGeometry(DX, DZ, DX * 4, DZ * 4);
  ground.rotateX(-Math.PI / 2);
  ground.translate(X + DX / 2, 0, Z + DZ / 2);
  const pos = ground.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  ground.computeVertexNormals();
  const map = surface(land),
    floor = new T.Mesh(
      ground,
      new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.032, roughness: 1 }),
    );
  floor.receiveShadow = true;
  scene.add(floor);
  const rockMat = materials(true);
  // Broken hexagonal basalt columns with different fracture planes, surrounded by scree.
  function rock(p, x, z, r, h, low = false) {
    const n = low ? 4 : 5 + Math.floor(random() * 3),
      rot = random() * TAU,
      base = height(x, z) - 0.048;
    const tilt = random() * 0.63 - 0.35,
      dx = random() * 0.22,
      dz = random() * 0.16;
    const verts = Array.from({ length: n }, (_, i) => {
      const a = rot + (i * TAU) / n,
        b = r * (0.78 + random() * 0.36);
      return [b * Math.cos(a), b * Math.sin(a), r * (random() * 0.36 - 0.15)];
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
      low ? [layer(1, 0, 0), layer(0.53, 1, 1)] : [layer(1.25, 0, 0), layer(1, 0.87, 0.92), layer(0.79, 1, 1)],
      col,
    );
  }
  for (let tx = -8; tx < 55; tx += 8)
    for (let tz = -8; tz < 38; tz += 8) {
      const p = new Parts();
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
                const near = x < 15 || x > 32;
                const h =
                  (0.43 + noise(u * 0.6, v * 0.6) * 1.32 + random() * 0.49) *
                  (outside ? 1.81 : near ? 0.68 : 1.03);
                rock(p, u, v, (0.59 + random() * 0.38) / density, h);
              }
            if (!outside)
              for (let i = 0; i < 34; i++) {
                const u = x + random() * 2.55 - 1.28,
                  v = z + random() * 2.55 - 1.28;
                const r = 0.052 + random() ** 3 * 0.238;
                rock(p, u, v, r, r * (1 + random() * 1.28), i % 3 !== 0);
              }
          } else {
            for (let i = 0; i < 6; i++) {
              const r = 0.023 + random() ** 5 * 0.082;
              rock(p, x + random() - 0.5, z + random() - 0.5, r, 0.052 + r * 0.75, true);
            }
          }
        }
      if (p.vertices.length) scene.add(p.finish(rockMat));
    }
  for (let t = 0; t < 2; t++) {
    const pit = model('pit', t, material);
    pit.position.set(t ? 43 : 4, 0, t ? 19 : 10);
    scene.add(pit);
  }
  const markers = [];
  for (const [x, z] of [
    [14, 6],
    [17, 24],
    [33, 23],
    [30, 5],
  ]) {
    const p = new Parts();
    for (let i = 0; i < 12; i++)
      p.at(0, 0, 0, (i * TAU) / 12, () => {
        p.box(0, 0.05, 1.04, 0.49, 0.087, 0.143, 0x464348, 0.026);
        if (i % 3 === 0) {
          p.cyl(0, 0.192, 1.05, 0.054, 0.37, 0x343438, 6);
          p.cyl(0, 0.387, 1.05, 0.051, 0.071, [3, 0.9, 0.114], 6);
        }
      });
    for (let i = 0; i < 22; i++)
      rock(p, random() - 0.5, random() - 0.5, random() * 0.29, 0.11 + random() * 0.26, true);
    const marker = p.finish(material);
    marker.position.set(x, 0, z);
    scene.add(marker);
    markers.push(marker);
  }
  return { height, markers };
}
