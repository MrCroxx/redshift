import { W, H } from '../engine.js';
import * as T from 'three';
import { rng } from './geometry.js';

// Fixed-size pools. Smoke, grit and grounded imprints cost two draw calls
// regardless of the number of moving units or overlapping detonations.
function pool(scene, field, max, ground) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  const data = new Float32Array(max * 12),
    buffer = new T.InstancedInterleavedBuffer(data, 12);
  buffer.setUsage(T.DynamicDrawUsage);
  for (const [i, name] of ['center', 'tint', 'params'].entries())
    geo.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, 4 * i));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { field: { value: field } },
    defines: ground ? { DECAL: 1 } : {},
    vertexShader: `
    attribute vec4 center,tint,params;
    varying vec4 shade;
    varying vec3 sampleAt;
    varying float burn;
    void main(){
      vec2 p=position.xy;
      float a=params.x;
      mat2 rot=mat2(cos(a),-sin(a),sin(a),cos(a));
      vec4 v;
      #ifdef DECAL
        vec2 q=rot*(p*vec2(center.w,params.y));
        v=viewMatrix*vec4(center.xz+q,0.,1.);
      #else
        v=viewMatrix*vec4(center.xyz,1.);
        v.xy+=rot*p*vec2(center.w,params.y);
      #endif
      gl_Position=projectionMatrix*v;
      sampleAt=vec3(p,params.z);
      shade=tint;
      burn=params.w;
    }`,
    fragmentShader: `uniform sampler2D field;
    varying vec3 sampleAt;varying vec4 shade;varying float burn;
    void main(){
     vec2 p=sampleAt.xy;
     float n=texture2D(field,p*.65+sampleAt.z).r;
     #ifdef DECAL
       float a;
       if(shade.r>0.5){
         float cleat=1.-smoothstep(.28,.47,abs(fract(p.y*4.)-.5));
         a=(.4+.62*cleat)*(1.-smoothstep(.31,.49,abs(p.x)))*smoothstep(.15,.6,n);
       }else{
         a=1.-smoothstep(.04,.46,length(p)+.33*(n-.48));
       }
       gl_FragColor=vec4(1.,1.,1.,a*shade.a);
     #else
       float m=texture2D(field,p*1.47-sampleAt.z*.35).r;
       float r=length(p)+.32*(n-.44)+.14*(m-.44);
       float a=(1.-smoothstep(.02,.485,r))*smoothstep(.08,.72,m*.72+n*.28);
       gl_FragColor=vec4(shade.rgb*(.51+1.04*n+.66*p.y),a*shade.a);
       if(burn>0.){
         // Incandescent gas narrows and breaks up as it rises. Only
         // the small, dense base saturates to white.
         float age=burn-1.;
         float h=clamp(p.y+.47,0.,1.);
         float eddy=texture2D(field,vec2(p.x*1.5,p.y*.63-age*.45)+sampleAt.z).r;
         float core=1.-length(vec2((p.x+.21*(n-.5)+.14*(eddy-.5))*(2.42+h*2.28),1.83*(h-.31)));
         float heat=clamp((core+.79*(m-.49)+.56*(eddy-.44)-age*.35)*1.4,0.,1.);
         vec3 rgb=mix(vec3(.49,.031,.005),vec3(1.6,.38,.026),heat);
         rgb=mix(rgb,vec3(3.,1.96,.61),smoothstep(.57,.96,heat));
         float edge=(1.-smoothstep(.32,.49,abs(p.x)))*smoothstep(0.,.16,h)*(1.-smoothstep(.72,.96,h));
         gl_FragColor=vec4(rgb,shade.a*edge*smoothstep(.06,.61,heat));
       }
     #endif
     #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = ground ? -5 : -1;
  geo.instanceCount = 0;
  scene.add(mesh);
  const particles = Array.from({ length: max }, () => ({ life: 0 }));
  let next = 0;
  return {
    add(values) {
      Object.assign(particles[next], values);
      next = (next + 1) % max;
    },
    clear() {
      next = 0;
      for (const p of particles) p.life = 0;
      geo.instanceCount = 0;
    },
    draw(time, intensity) {
      let count = 0;
      for (const p of particles) {
        if (!p.life) continue;
        const t = time - p.birth;
        if (t >= p.life) {
          p.life = 0;
          continue;
        }
        const f = t / p.life,
          k = count++ * 12;
        if (ground) {
          data.set(
            [p.x, 0, p.z, p.width, p.scar ? 0 : 1, 0, 0, p.alpha * (1 - f * f), p.angle, p.len, p.seed, 0],
            k,
          );
        } else {
          const size = p.size * (0.39 + 1.03 * Math.sqrt(f));
          const lift = p.rise * t * (1 - 0.31 * f);
          data.set(
            [
              p.x + p.vx * t - 0.29 * t * t,
              p.y + lift,
              p.z + p.vz * t + 0.08 * t * t,
              size,
              p.r,
              p.g,
              p.b,
              p.alpha * (1 - f) ** 1.24 * intensity,
              p.angle + p.spin * t,
              size * p.aspect,
              p.seed + t * 0.07,
              p.flame ? 1 + f : 0,
            ],
            k,
          );
        }
      }
      geo.instanceCount = count;
      if (count) buffer.needsUpdate = true;
    },
  };
}

export function plumes(scene, field, height, printMap, clock = () => 0) {
  // Project footprints into a field sampled by the terrain material itself.
  // This avoids floating decals on slopes and caps the darkening from salvos.
  const ink = new T.Scene(),
    cam = new T.OrthographicCamera(-0.5, W - 0.5, H - 0.5, -0.5, 0.1, 4);
  cam.position.z = 2;
  ink.background = new T.Color(0);
  const clouds = pool(scene, field, 448, false),
    marks = pool(ink, field, 1250, true);
  let rand = rng(899),
    imprint = -1;
  function puff(x, y, z, size, life, rgb, alpha, rise, vx, vz, aspect = 1, flame = false) {
    const [r, g, b] = rgb;
    clouds.add({
      birth: clock(),
      x,
      y,
      z,
      size,
      life,
      r,
      g,
      b,
      alpha,
      rise,
      vx,
      vz,
      aspect,
      flame,
      angle: (rand() - 0.5) * 0.82,
      spin: rand() * 0.72 - 0.36,
      seed: rand() * 7,
    });
  }
  function mark(x, z, angle, width, len, scar) {
    marks.add({
      birth: clock(),
      x,
      z,
      angle,
      width,
      len,
      life: scar ? 17 : 7,
      scar,
      seed: rand(),
      alpha: scar ? 0.68 : 0.87,
    });
  }
  const dust = [0.323, 0.267, 0.214],
    char = [0.034, 0.03, 0.032];
  return {
    seed(n) {
      rand = rng(n);
    },
    clear() {
      clouds.clear();
      marks.clear();
      imprint = -1;
      rand = rng(899);
    },
    drive(x, z, face, tank, step, scale) {
      const a = Math.PI / 2 - face,
        s = Math.sin(a),
        c = Math.cos(a);
      for (const sign of [-1, 1]) {
        const d = sign * (tank ? 0.509 : 0.374) * scale;
        const u = x - s * 0.68 * scale + c * d,
          v = z - c * 0.68 * scale - s * d;
        const n = Math.ceil(step / 0.32);
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) * step) / n;
          mark(u - s * t, v - c * t, a, (tank ? 0.325 : 0.225) * scale, step / n + 0.048, false);
        }
        puff(
          u,
          height(u, v) + 0.128,
          v,
          1.27 + rand() * 0.4,
          1.04 + rand() * 0.49,
          dust,
          0.46,
          0.32,
          -s * 0.35,
          -c * 0.35,
          0.64,
        );
      }
    },
    cut({ x, y, z }, angle) {
      puff(
        x,
        y,
        z,
        0.54 + rand() * 0.26,
        0.52,
        [0.285, 0.34, 0.3],
        0.39,
        0.18,
        0.35 * Math.sin(angle),
        0.35 * Math.cos(angle),
        0.31,
      );
    },
    smoke(x, y, z, severity = 1) {
      const k = 0.39 + 0.61 * severity;
      puff(
        x,
        y,
        z,
        k * (0.91 + rand() * 0.49),
        1.4 + k * 0.55,
        char,
        0.44 * k,
        0.82 + k * 0.32,
        rand() * 0.33 - 0.17,
        rand() * 0.19 - 0.1,
      );
    },
    flame({ x, y, z }, size) {
      puff(
        x,
        y + size * 0.27,
        z,
        size,
        0.27 + 0.19 * rand(),
        char,
        0.96,
        1.07 + 0.45 * rand(),
        -0.21,
        0.03,
        1.9,
        true,
      );
    },
    land({ x, z }, angle, heavy) {
      const scale = heavy ? 1 : 0.58;
      mark(x, z, angle, 0.63 * scale, 0.99 * scale, true);
      for (let i = 0; i < 6; i++) {
        const dir = angle + 3.5 * (rand() - 0.5);
        puff(
          x,
          height(x, z) + 0.073,
          z,
          scale * (0.72 + 0.65 * rand()),
          0.57 + 0.26 * rand(),
          dust,
          0.54,
          0.29,
          scale * Math.sin(dir) * (1.73 + rand()),
          scale * Math.cos(dir) * (1.73 + rand()),
          0.53,
        );
      }
    },
    burst({ x, y, z }, power) {
      if (power > 0.51) mark(x, z, rand() * 6.28, 2.11 * power, 2.46 * power, true);
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4;
        const dx = Math.sin(a) * power,
          dz = Math.cos(a) * power;
        const speed = 1.13 + rand() * 1.56;
        puff(
          x,
          height(x, z) + 0.084,
          z,
          power * (1.4 + rand() * 0.91),
          0.61 + rand() * 0.5,
          dust,
          0.49,
          0.21,
          dx * speed,
          dz * speed,
          0.48,
        );
        if (power < 0.4) continue;
        const h = 1.04 + rand() * 2.21;
        puff(
          x,
          y,
          z,
          power * (0.87 + rand()),
          0.23 + rand() * 0.26,
          [2.84, 0.51 + 0.38 * rand(), 0.079],
          0.81,
          h,
          dx * speed,
          dz * speed,
          1.08,
          true,
        );
        puff(
          x,
          y,
          z,
          power * (1.19 + rand()),
          1.37 + rand() * 1.33,
          char,
          0.63,
          0.5 * h,
          dx * 0.63,
          dz * 0.63,
        );
      }
    },
    fire(a, b) {
      const dir = b.clone().sub(a).normalize();
      puff(a.x, a.y, a.z, 1.42, 0.66, [0.48, 0.411, 0.337], 0.47, 0.34, dir.x * 0.81, dir.z * 0.81);
      for (const sign of [-1, 1])
        puff(
          a.x,
          a.y - 0.12,
          a.z,
          1.68,
          0.59,
          dust,
          0.42,
          0.21,
          dir.z * sign * 1.68,
          -dir.x * sign * 1.68,
          0.56,
        );
    },
    hit(x, z, large = false) {
      const y = height(x, z) + 0.16,
        k = large ? 1.45 : 1;
      mark(x, z, rand() * 6.28, 1.59 * k, 1.71 * k, true);
      for (let j = 0; j < 7; j++) {
        const a = (j * 6.283) / 7,
          r = rand() * 0.9 + 0.48;
        puff(
          x,
          y,
          z,
          k * (1.52 + rand() * 0.67),
          0.93 + rand() * 0.47,
          dust,
          0.36,
          0.34,
          Math.cos(a) * r * k,
          Math.sin(a) * r * k,
          0.61,
        );
      }
      for (let j = 0; j < (large ? 5 : 2); j++)
        puff(
          x,
          y,
          z,
          k * (1.28 + rand()),
          1.43 + rand() * k,
          char,
          0.55,
          0.76 + rand() * 0.82,
          rand() - 0.5,
          rand() - 0.5,
        );
    },
    draw(gl, time, far) {
      clouds.draw(time, 1 - 0.62 * far);
      // Tyre marks are emitted at 10 Hz, fade over 7–17 seconds and do
      // not move. Do not repaint the entire battlefield at display rate.
      const step = Math.floor(time * 10 + 1e-6);
      if (step === imprint) return;
      imprint = step;
      marks.draw(time, 1);
      gl.setRenderTarget(printMap);
      gl.render(ink, cam);
      gl.setRenderTarget(null);
    },
  };
}
