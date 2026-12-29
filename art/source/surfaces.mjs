// Generate repeatable material channels in linear space. The baked maps are
// checked in, so the ordinary game build does not require a texture bake.
import jpeg from 'jpeg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { rng } from '../../web/geometry.js';
const rand = rng(214),
  cl = (x) => Math.min(1, Math.max(0, x)),
  mix = (a, b, t) => a + (b - a) * t;
const random = Float32Array.from({ length: 512 * 512 }, rand);
function noise(x, y, n) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = x - i,
    fy = y - j;
  const corner = (a, b) => random[(a % n) + 512 * (b % n)];
  return mix(mix(corner(i, j), corner(i + 1, j), fx), mix(corner(i, j + 1), corner(i + 1, j + 1), fx), fy);
}
function bake(prefix, n, fill) {
  const height = new Float32Array(n * n),
    albedo = new Uint8ClampedArray(n * n * 4),
    orm = albedo.slice(),
    normal = albedo.slice();
  const index = (x, y) => ((x + n) % n) + ((y + n) % n) * n;
  const get = (x, y) => height[index(x, y)];
  const scratch = height.slice();
  if (prefix === 'alloy') {
    for (let j = 0; j < 4900; j++) {
      const x = rand() * n,
        y = rand() * n,
        a = rand() * Math.PI,
        l = rand() ** 4 * 106 + 1;
      for (let i = 0; i < l; i++)
        scratch[index(Math.floor(x + i * Math.cos(a)), Math.floor(y + i * Math.sin(a)))] =
          rand() * 0.72 + 0.23;
    }
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = index(x, y),
        [h, r, m, c] = fill(x, y, i, scratch[i]);
      height[i] = h;
      albedo.set([...c, 255], i * 4);
      orm.set([255, r * 255, m * 255, 255], i * 4);
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = index(x, y) * 4,
        h = get(x, y);
      const dx = (get(x - 1, y) - get(x + 1, y)) * 0.55,
        dy = (get(x, y + 1) - get(x, y - 1)) * 0.55,
        mag = 127 / Math.hypot(dx, dy, 1);
      normal.set([128 + dx * mag, 128 + dy * mag, 128 + mag, 255], k);
      let occlusion = 0;
      for (const d of [1, 3, 8, 17])
        occlusion += Math.max(0, (get(x - d, y) + get(x + d, y) + get(x, y - d) + get(x, y + d)) * 0.25 - h);
      orm[k] = Math.max(91, 255 - occlusion * 37);
    }
  for (const [channel, data] of Object.entries({ albedo, normal, orm })) {
    if (prefix === 'basalt' && channel === 'albedo') continue;
    writeFileSync(
      'art/materials/' + prefix + '-' + channel + '.jpg',
      jpeg.encode({ data, width: n, height: n }, channel === 'normal' ? 88 : 80).data,
    );
  }
}
const size = 2048;
bake('alloy', size, (x, y, i, s) => {
  const f = (n) => noise((x * n) / size, (y * n) / size, n);
  const grain = rand() - 0.5,
    broad = f(8) * 0.37 + f(22) * 0.33 + f(92) * 0.3,
    patina = broad + 0.058 * grain + 0.157 * f(330);
  const chips = cl((patina - 0.77) * 15) + s,
    cores = cl((0.36 - patina) * 10);
  const brush = noise((x * 28) / size, (y * 511) / size, 511) - 0.5;
  const pits = cl((0.38 - patina) * 15);
  const tone = 169 + 69 * broad + 11 * grain + brush * 12 + chips * 79 - cores * 78 - pits * 28;
  return [
    grain * 0.072 + brush * 0.11 + patina * 0.11 - cores * 0.58 - chips * 0.43,
    cl(0.765 + grain * 0.07 + brush * 0.13 - 0.43 * chips + 0.34 * (broad - 0.5) + 0.22 * pits),
    cl(0.94 + chips * 0.06 - cores * 0.31),
    [tone + cores * 16, tone, tone + 2 - cores * 11],
  ];
});
const image = jpeg.decode(readFileSync('web/basalt.jpg'));
const n = image.width;
bake('basalt', n, (x, y, i) => {
  const v = image.data[i * 4] / 255;
  return [v * 2.15 + noise((x * 80) / n, (y * 80) / n, 80) * 0.38, cl(0.97 - v * 0.23), 0, [0, 0, 0]];
});
