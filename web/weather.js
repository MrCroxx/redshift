import { W, H } from '../engine.js';
import * as T from 'three';
import { rng } from './geometry.js';

// A periodic density field shared by wind shadows, airborne dust and smoke.
export function windNoise() {
  const size = 256,
    seed = rng(748),
    pixels = new Uint8ClampedArray(size * size);
  for (let cells = 4; cells <= 128; cells *= 2) {
    const v = Float32Array.from({ length: cells * cells }, seed);
    const at = (x, y) => v[(y % cells) * cells + (x % cells)];
    const smooth = (x) => x * x * (3 - 2 * x);
    const lerp = (a, b, t) => a + (b - a) * t;
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (i * cells) / size,
          y = (j * cells) / size,
          u = Math.floor(x),
          w = Math.floor(y);
        const fx = smooth(x - u),
          fy = smooth(y - w);
        pixels[j * size + i] += Math.round(
          94 *
            (4 / cells) ** 0.61 *
            lerp(lerp(at(u, w), at(u + 1, w), fx), lerp(at(u, w + 1), at(u + 1, w + 1), fx), fy),
        );
      }
  }
  const t = new T.DataTexture(new Uint8Array(pixels.buffer), size, size, T.RedFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Intersect a low aerosol layer with the actual terrain. Drift it in world
// coordinates so that camera pans don't drag the haze with the screen.
export function weather(scene) {
  const field = windNoise(),
    clock = { value: 0 },
    density = { value: 1 };
  const veil = new T.Mesh(
    new T.PlaneGeometry(W + 28, H + 30).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { field: { value: field }, clock, density },
      vertexShader: `varying vec2 at;
    void main(){
     vec4 world=modelMatrix*vec4(position,1.);
     at=world.xz;gl_Position=projectionMatrix*viewMatrix*world;
    }`,
      fragmentShader: `uniform sampler2D field;uniform float clock,density;varying vec2 at;
    void main(){
     vec2 p=at+vec2(.32,-.079)*clock;
     float cloud=texture2D(field,p*vec2(.043,.136)).r;
     float detail=texture2D(field,(p+.059*clock)*vec2(.159,.266)).r;
     float dusk=smoothstep(.44,.76,.72*cloud+.28*detail);
     float haze=.017+.148*dusk;
     gl_FragColor=vec4(.38,.448,.54,haze*density);
     #include <colorspace_fragment>
    }`,
    }),
  );
  veil.position.set((W - 1) / 2, 0.333, (H - 1) / 2);
  veil.renderOrder = -3;
  scene.add(veil);
  return {
    field,
    clock,
    update(t, far) {
      clock.value = t;
      density.value = 1 - far * 0.9;
      veil.visible = far < 0.91;
    },
  };
}
