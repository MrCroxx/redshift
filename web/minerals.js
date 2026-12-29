import { Parts, rng, TAU } from './geometry.js';
import { W } from '../engine.js';

// Bladed metallic inclusions grow in battered, tilted fans. The foot stays
// in the terrain when the workable part has been removed.
function blade(p, rand, x, z, w, h, yaw, lean, rich) {
  // Fracture planes continue through the host rock. Different widths on
  // adjacent layers break up the polished faces with ledges and fissures.
  const edge = [
    [-1, -0.11],
    [-0.63, -0.53],
    [0.44, -0.47],
    [1, -0.06],
    [0.64, 0.39],
    [-0.52, 0.54],
  ];
  const tilt = rand() * 0.92 - 0.46;
  const corners = edge.map(([a, b]) => [
    a * (0.83 + rand() * 0.23),
    b * (0.72 + rand() * 0.56),
    (tilt * a + rand() * 0.32 - 0.18) * w,
  ]);
  const ring = (level, d) =>
    corners.map(([a, b, c]) => [
      a * w * d + level * lean,
      level * h + c * level,
      b * w * d + w * (0.4 * level + 0.15 * Math.sin(level * 17)),
    ]);
  const matrix = [0x2f373d, 0x423e3e, 0x474e52, 0x595757, 0x575c5b];
  const ore = [0x175450, 0x256a61, 0x408a7a, 0x47af92, 0x78c8a8];
  const pick = (colors) => colors[Math.floor(rand() * colors.length)];
  const shade = rich ? pick(ore) : pick(matrix);
  p.at(x, 0, z, yaw, () => {
    const bands = [
      [0.27, 1.04, pick(matrix)],
      [0.48, 1, shade],
    ];
    let level = 0.52;
    const count = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i++) {
      level += (0.46 / count) * (0.19 + rand() * 0.49);
      const d = 1.12 - level * 0.4;
      bands.push(
        [level, d + 0.07, shade],
        [level + 0.026, d + 0.075, rand() < 0.23 ? 0xc29c5b : rich ? 0x9ce6cd : pick(ore)],
        [level + 0.04, d - 0.045, 0x203939],
      );
    }
    bands.push([0.943, 0.74, shade], [1, 0.62, rich ? 0x76b49f : pick(matrix)]);
    let lower = ring(-0.33, 1.16);
    for (const [l, d, col] of bands) {
      const upper = ring(l, d);
      for (let i = 0; i < lower.length; i++) {
        const j = (i + 1) % lower.length;
        p.quad(lower[i], upper[i], upper[j], lower[j], col, (0.7 + rand() * 0.34) * (0.55 + l * 0.55));
      }
      lower = upper;
    }
    const face = rich ? pick(ore) : pick(matrix);
    for (let i = 1; i < lower.length - 1; i++)
      p.tri(lower[0], lower[i + 1], lower[i], face, 0.79 + rand() * 0.29);
  });
}

export function minerals(scene, land, height, metal, stone) {
  const seams = new Map();
  const bed = new Parts();
  for (let i = 0; i < land.length; i++) {
    if (land[i] !== 3) continue;
    const x = i % W,
      z = Math.floor(i / W);
    const rand = rng(331 * i + 57),
      yaw = rand() * TAU;
    // Weathered host rock and loose chips scatter further than the solid
    // outcrop. Only low scree can extend beyond the occupied grid square.
    for (let n = 0; n < 72; n++) {
      const a = rand() * TAU;
      const radius = n < 19 ? rand() * 0.365 : 0.34 + rand() ** 2 * 0.633;
      const xx = x + radius * Math.cos(a),
        zz = z + radius * Math.sin(a);
      const width = n < 19 ? 0.11 + rand() * 0.132 : 0.025 + rand() ** 3 * 0.068;
      const shade = rand() < 0.18 ? 0x38544c : rand() < 0.18 ? 0x706259 : 0x41434a;
      bed.at(
        xx,
        height(xx, zz) + 0.3 * width,
        zz,
        rand() * TAU,
        () => bed.cyl(0, 0, 0, width, 1.46 * width, shade, 5, 0.58),
        rand() * 0.46,
        rand() * 0.59,
      );
    }
    const outcrop = new Parts();
    const spread = 0.54 + 0.37 * rand();
    const tall = 0.73 + rand() * 0.26;
    for (let n = 0; n < 38; n++) {
      const a = n * 2.4,
        r = Math.sqrt(n / 38) * 0.474;
      const w = (0.072 + rand() * 0.13) * (1.03 - r * 0.71);
      const h = (1 - r * 1.55) * tall * (0.42 + rand() * 0.65);
      const xx = r * Math.cos(a),
        zz = r * Math.sin(a);
      const dir = yaw + 1.22 * (rand() - 0.5);
      blade(outcrop, rand, xx, zz, w, h, dir, (rand() - 0.18) * h * spread, rand() < 0.76 - r * 0.55);
    }
    // Fine green needles follow the grain of the same lens rather than
    // standing vertically like towers. The brightest faces are small.
    for (let n = 0; n < 24; n++) {
      const a = n * 2.4,
        r = Math.sqrt(n / 24) * 0.441;
      const w = 0.037 + rand() * 0.05,
        h = (1 - r * 1.46) * tall * (0.64 + rand() * 0.55);
      blade(
        outcrop,
        rand,
        r * Math.cos(a),
        r * Math.sin(a),
        w,
        h,
        yaw + rand() * 0.34,
        (rand() - 0.4) * h * spread,
        true,
      );
    }
    const ore = outcrop.finish(metal);
    ore.position.set(x, height(x, z) + 0.047, z);
    scene.add(ore);
    seams.set(i, ore);
  }
  if (bed.vertices.length) scene.add(bed.finish(stone));
  return (deposits) => {
    for (const { x, y, remaining, capacity } of deposits) {
      const ore = seams.get(x + W * y);
      // An unknown reserve is drawn as a surveyed location. Never scale
      // its crystals from the omniscient value in a team view.
      const ratio = remaining == null ? 1 : remaining / capacity;
      ore.visible = ratio > 0;
      const rich = capacity > 240;
      if (rich && !ore.userData.gilded) {
        // Warmer, high-contrast inclusions identify rich deposits from the broadcast camera.
        const color = ore.geometry.getAttribute('color');
        for (let i = 0; i < color.count; i++) {
          const g = color.getY(i);
          color.setXYZ(i, Math.min(1, g * 1.69 + 0.065), g * 0.86 + 0.017, g * 0.235);
        }
        color.needsUpdate = true;
        ore.userData.gilded = true;
      }
      ore.scale.y = (0.22 + 0.78 * ratio) * (rich ? 1.28 : capacity < 240 ? 0.74 : 1);
    }
  };
}
