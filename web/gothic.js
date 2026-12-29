import { emitter, demonstrate } from './pulse.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { atmosphere, assembly, rockSurface } from './pbr.js';
import { gothic } from '../art/source/gothic.js';
import { rover } from '../art/source/rover.js';
import newAO from '../art/models/gothic.ao';
import oldAO from '../art/models/rover.ao';
import basalt from './basalt.jpg';
import { Parts, rng } from './geometry.js';

const $ = (s) => document.querySelector(s),
  canvas = $('canvas');
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, Math.max(1.5, devicePixelRatio)));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(23, 1, 0.025, 88);
const orbit = new OrbitControls(camera, canvas);
orbit.enablePan = false;
orbit.maxPolarAngle = Math.PI * 0.488;
orbit.minDistance = 0.83;
scene.fog = new T.FogExp2(0x91827d, 0.028);
atmosphere(scene, 0.52);
const key = new T.DirectionalLight(0xffe5c7, 5.1);
key.position.set(-4, 3.94, -2.8);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.55, right: 2.55, top: 2.55, bottom: -2.55, near: 0.1, far: 12 });
key.shadow.bias = -0.00015;
key.shadow.normalBias = 0.002;
const fill = new T.DirectionalLight(0xfff2e0, 1.16);
fill.position.set(4, 2, 4);
const flare = new T.PointLight(0xff4916, 3.1, 4.9);
flare.position.set(1.27, 0.79, -1.47);
scene.add(key, fill, flare, new T.HemisphereLight(0xe0ebff, 0x91847d, 0.64));
const random = rng(1831);
const groundMap = new T.TextureLoader().load(basalt, draw);
groundMap.wrapS = groundMap.wrapT = T.MirroredRepeatWrapping;
groundMap.colorSpace = T.SRGBColorSpace;
groundMap.anisotropy = 8;
groundMap.repeat.set(18, 18);
const floorMat = new T.MeshStandardMaterial({
  map: groundMap,
  ...rockSurface(18, 18),
  normalScale: new T.Vector2(0.26, 0.26),
  color: 0x918a85,
  metalness: 0.17,
});
floorMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
 #include <map_fragment>
 vec2 p=(vMapUv-9.)*2.;
 vec2 grid=abs(fract(p*vec2(.81,1.12)+.429)-.5);
 float edge=min(grid.x,grid.y);
 float dust=texture2D(map,vMapUv*.41).g;
 float grit=texture2D(map,vMapUv*vec2(.63,2.71)).r;
 float stripe=abs(abs(dot(p,vec2(.495,-.869)))-.509);
 float marks=(1.-smoothstep(.071,.104,stripe))*smoothstep(.0,.86,p.x);
 float seams=smoothstep(.0,.006,edge+grit*.009);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.058,.055,.056),.42)*(.73+grit*1.14+dust*1.03);
 diffuseColor.rgb+=.017*(1.-smoothstep(.0,.005,abs(edge-.006)));
 `,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
 #include <roughnessmap_fragment>
 roughnessFactor=.647+.089*dust-.122*grit;
 `,
    )
    .replace(
      '#include <opaque_fragment>',
      `
 outgoingLight*=.51+.22*grit+.15*dust;
 outgoingLight*=mix(.3,1.,seams)*(1.-marks*(.31+.17*cos(155.*dot(p,vec2(.869,.495)))));
 // Oblique shadows from the suspended ribs beyond the apron.
 float lane=p.x*.57-p.y;
 outgoingLight*=mix(.31,1.,smoothstep(.0,.024,min(abs(lane-1.065)-.086,abs(lane+.842)-.23)));
 #include <opaque_fragment>
 `,
    );
};
const floor = new T.Mesh(new T.PlaneGeometry(36, 36), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.003;
floor.receiveShadow = true;
scene.add(floor);
const sky = new T.Mesh(
  new T.SphereGeometry(48, 48, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { stone: { value: groundMap } },
    vertexShader: `varying vec3 world;void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 world;uniform sampler2D stone;
 void main(){
 vec3 d=normalize(world-cameraPosition);
 vec2 p=d.xy*1.4;
 float cloud=texture2D(stone,p).r+texture2D(stone,p*.32).r;
 float r=distance(d,normalize(vec3(-.124,.034,-1.)));
 vec3 c=vec3(1.,.827,.67)*(.26+cloud*.87+ .009/(abs(r-.036)+.0012));
 c=mix(vec3(.025,.021,.023),c,smoothstep(.035,.036,r));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  }),
);
scene.add(sky);

// Structural lancets on the furnace and receding arcades. Taper the
// buttresses to a knife edge at the crown.
const masonry = new Parts(),
  lights = new Parts();
function lancet(x, z, w, h, tilt, n) {
  for (const side of [-1, 1]) {
    const row = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24,
        k = 0.514 - 0.42 * t;
      const u = x + side * w * (1 - t * t * 0.56 - t ** 4 * 0.44) + tilt * t,
        y = t * h;
      row.push(
        [
          [-k, -0.21],
          [k, -0.21],
          [k, 0.105],
          [k * 0.66, 0.245],
          [-k, 0.291],
        ].map(([a, b]) => [u + a * w * 0.34, y, z + b * w]),
      );
    }
    masonry.layers(row, n % 2 ? 0x232124 : 0x393639, true);
    for (let j = 0; j < 5; j++)
      lights.box(
        x + side * w * 0.932,
        0.164 + j * 0.032,
        z + 0.28 * w,
        0.009,
        0.018,
        0.02,
        [2.7, 0.57, 0.12],
      );
  }
}
for (let i = -6; i <= 6; i++) {
  const x = 1.91 * i;
  lancet(x, -6.45, 0.953, 2.19 + random() * 0.59, 0.76, i);
  masonry.box(x, 0.523, -6.21, 2.01, 0.114, 0.202, 0x28252a, 0.018);
  for (let j = 0; j < 14; j++) {
    masonry.box(x + (j - 7) * 0.14, 0.641, -6.122, 0.01, 0.17, 0.01, 0x29262a);
    lights.box(x + (j - 7) * 0.14, 0.536, -6.098, 0.023, 0.018, 0.01, [3.5, 0.71, 0.09]);
  }
  masonry.box(x, 0.709, -6.119, 2.01, 0.02, 0.02, 0x29262a);
}
for (let i = 0; i < 58; i++) {
  const x = (random() - 0.5) * 24,
    z = -8 - random() * 4,
    h = random() * 2.24 + 0.16;
  if (Math.abs(x / (4.92 - z) + 0.124) < 0.062) continue;
  masonry.box(x, h / 2, z, 0.25 + random() * 0.4, h, 0.423, 0x242127, 0.035, 0.051, 0.048);
}
const gate = 1.48;
for (let i = 0; i < 5; i++) lancet(gate, -3.56 - i * 0.22, 1.013 - 0.099 * i, 1.611 - 0.085 * i, 0.15, i);
for (let s of [-1, 1]) {
  for (let i = 0; i < 4; i++) {
    const x = gate + s * (1.036 + i * 0.221);
    masonry.rod([x, 0, -3.54], [gate + 0.15, 2.123 - 0.151 * i, -3.61], 0.079, 0x29262b, 5);
    masonry.box(x, 0.51, -3.58, 0.129, 1.02, 0.13, 0x302f39, 0.021, 0.369);
  }
  masonry.at(
    gate + s * 0.44,
    0.213,
    -2.71,
    s * 0.134,
    () => {
      masonry.box(0, 0, 0, 0.75, 0.102, 2.107, 0x444143, 0.016);
      for (let j = 0; j < 11; j++) {
        masonry.box(0, 0.054, 0.915 - j * 0.182, 0.693, 0.019, 0.176, 0x272628, 0.009);
        for (const d of [-1, 1])
          masonry.box(0.292 * d, 0.067, 0.915 - j * 0.182, 0.027, 0.006, 0.161, 0x524e4e);
        masonry.box(0.362 * s, 0.079, 0.915 - j * 0.182, 0.052, 0.057, 0.176, 0x25242a, 0.007);
      }
      lights.at(
        gate + s * 0.44,
        0.213,
        -2.71,
        s * 0.134,
        () => {
          for (let j = 0; j < 11; j++)
            lights.box(0.362 * s, 0.112, 0.915 - j * 0.182, 0.023, 0.01, 0.046, [4, 0.74, 0.11]);
        },
        0.243,
      );
    },
    0.243,
  );
}
for (let i = -12; i <= 12; i++) {
  const h = 1.38 - 0.088 * Math.abs(i);
  const x = gate + i * 0.076;
  lights.box(x, h / 2, -4.42, 0.076, h, 0.02, [0.38 + random() * 0.92, 0.015 + 0.04 * random(), 0.004]);
  for (let j = 0; j < 7; j++) {
    const y = 0.4 + random() * (h - 0.4);
    lights.box(x, y, -4.222, 0.031, 0.009, 0.014, [3, 0.38, 0.04]);
  }
  masonry.box(x, h * 0.41, -4.24, 0.034, h * 0.82, 0.028, 0x393232);
}
masonry.box(gate, 1.217, -4.01, 0.192, 0.491, 0.172, 0x2d2828, 0.031, 0.67);
masonry.cyl(gate, 0.864, -4.01, 0.057, 0.286, 0x332c29, 14);
masonry.box(gate, 0.568, -3.791, 0.74, 0.21, 0.39, 0x252225, 0.072, 0.62);
for (let s of [-1, 1]) {
  masonry.rod([gate + s * 0.51, 0.56, -3.82], [gate + s * 0.44, 1.06, -3.82], 0.047, 0x3e3834);
  masonry.rod([gate + s * 0.44, 1.06, -3.82], [gate + s * 0.162, 0.74, -3.82], 0.051, 0x302d2b);
  for (let j = 0; j < 14; j++) {
    const y = 0.116 + j * 0.077;
    masonry.box(gate + s * 0.946, y, -3.19, 0.127, 0.073, 0.119, 0x232325, 0.013);
    lights.box(gate + s * 0.946, y, -3.125, 0.061, 0.011, 0.019, [1.8, 0.192, 0.015]);
  }
}
for (let i = 0; i < 90; i++) {
  const a = random() * 6.283,
    r = random() * 0.273;
  lights.box(
    gate + r * Math.cos(a),
    0.697 + 0.33 * r * Math.sin(a) - r * r * 0.7,
    -3.884 + 0.2 * Math.sin(a),
    0.004,
    0.015,
    0.006,
    [5, 0.437, 0.018],
  );
}
for (let i = 0; i < 740; i++) {
  const x = random() * 9 - 4.5,
    z = random() * 6 - 3;
  if (Math.hypot(x, z) < 1.31) continue;
  const r = 0.004 + 0.035 * random() ** 4;
  masonry.cyl(x, 0, z, r, r * 1.57, 0x484343, 5, 0.4, random() * 6);
}
// Keep the distant structures textured at grazing angles.
const masonryMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.71 });
masonryMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.stone = { value: groundMap };
  shader.vertexShader =
    'varying vec3 masonryPos;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmasonryPos=position;');
  shader.fragmentShader =
    'varying vec3 masonryPos;uniform sampler2D stone;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
   #include <color_fragment>
   vec2 uv=vec2(masonryPos.x+.83*masonryPos.z,masonryPos.y);
   float grain=texture2D(stone,uv*vec2(.83,.12)).g;
   float grit=texture2D(stone,uv*1.1).r;
   diffuseColor.rgb*=.29+grain*3.9+grit*3.2;
   diffuseColor.rgb*=.54+.46*smoothstep(.0,.023,abs(fract(uv.y*4.1)-.5));
  `,
    );
};
const frame = masonry.finish(masonryMaterial);
frame.castShadow = false;
scene.add(frame, lights.finish(new T.MeshBasicMaterial({ vertexColors: true })));
const glowCanvas = document.createElement('canvas');
glowCanvas.width = glowCanvas.height = 128;
const ctx = glowCanvas.getContext('2d'),
  fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
for (const [k, a] of [
  [0, 1],
  [0.51, 0.53],
  [0.82, 0.13],
  [1, 0],
])
  fade.addColorStop(k, 'rgba(255,255,255,' + a + ')');
ctx.fillStyle = fade;
ctx.fillRect(0, 0, 128, 128);
const glowMap = new T.CanvasTexture(glowCanvas);
function glow(x, y, z, w, h, color, opacity) {
  const glow = new T.Sprite(
    new T.SpriteMaterial({ map: glowMap, depthWrite: false, blending: T.AdditiveBlending, color, opacity }),
  );
  glow.position.set(x, y, z);
  glow.scale.set(w, h, 1);
  scene.add(glow);
}
glow(gate, 0.58, -3.22, 3.2, 2.6, 0xff3710, 0.39);
glow(gate, 0.721, -3.79, 0.94, 0.64, 0xff7922, 0.84);
for (let i = 0; i < 44; i++)
  glow(random() * 8 - 4, 0.15 + random() * 0.21, -1.41 - random() * 2, 2, 0.846, 0xffd1ae, 0.052);
for (let i = 0; i < 28; i++)
  glow(random() * 8 - 4, 0.38 + random() * 0.29, -4.93 - random() * 2, 2.4, 1.38, 0xffdcc3, 0.069);
const vehicle = new T.Group();
vehicle.rotation.y = -0.978;
scene.add(vehicle);
const groundShadow = new T.MeshBasicMaterial({
  color: 0x090608,
  transparent: true,
  opacity: 0.91,
  depthWrite: false,
  map: glowMap,
});
function shadow(x, z, w, d) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, d), groundShadow);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, -0.001, z);
  vehicle.add(mesh);
}
shadow(0, 0, 1.897, 2.542);
for (let s of [-1, 1]) for (let d of [-1, 1]) shadow(0.509 * s, 0.491 * d, 0.49, 0.914);
const models = [assembly(gothic(), newAO), assembly(rover(), oldAO)];
vehicle.add(...models);
const wingmen = [
  [-2.29, 0.55, -0.909],
  [2.27, -0.43, -1.043],
].map(([x, z, yaw]) => {
  const tank = vehicle.clone();
  tank.position.set(x, 0, z);
  tank.rotation.y = yaw;
  scene.add(tank);
  return { root: tank, models: models.map((m) => tank.children[vehicle.children.indexOf(m)]) };
});
const views = [
  [-1.05, 2.934, 3.74],
  [2.568, 0.692, 3.815],
  [0.63, 4.21, 3.023],
  [-3.815, 1.047, 2.568],
  [-0.41, 10.52, 8.48],
];
const pulses = [models, ...wingmen.map((t) => t.models)].map(([body]) =>
  emitter(body.getObjectByName('Turret'), 0, true),
);
let firing = 0;
function stop() {
  cancelAnimationFrame(firing);
  firing = 0;
  for (const p of pulses) demonstrate(p, 0);
  renderer.shadowMap.needsUpdate = true;
}
function fire() {
  stop();
  const start = performance.now();
  function frame(ms) {
    const elapsed = (ms - start) * 0.001;
    for (const [i, p] of pulses.entries()) demonstrate(p, elapsed - i * 0.23);
    renderer.shadowMap.needsUpdate = true;
    if (elapsed < 3) firing = requestAnimationFrame(frame);
    else stop();
    draw();
  }
  firing = requestAnimationFrame(frame);
}
$('#fire').onclick = fire;
function canFire() {
  $('#fire').disabled = old || $('#wire').getAttribute('aria-pressed') === 'true';
}
let old = false;
function draw() {
  renderer.render(scene, camera);
}
function view(i) {
  for (const tank of wingmen) tank.root.visible = i === 4;
  const extent = i === 4 ? 4.53 : 2.55;
  Object.assign(key.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent });
  key.shadow.camera.updateProjectionMatrix();
  orbit.maxDistance = i === 4 ? 17 : 6.45;
  renderer.shadowMap.needsUpdate = true;
  camera.position.fromArray(views[i]);
  orbit.target.set(0, i === 0 ? 0.409 : 0.342, 0);
  orbit.update();
  for (const b of document.querySelectorAll('[data-view]'))
    b.setAttribute('aria-pressed', Number(b.dataset.view) === i);
  draw();
}
function show() {
  stop();
  canFire();
  let faces = 0;
  for (const [i, m] of models.entries()) {
    m.visible = i === Number(old);
    for (const tank of wingmen) tank.models[i].visible = m.visible;
  }

  models[Number(old)].traverse((m) => {
    if (Array.isArray(m.material)) faces += m.geometry.index.count / 3;
  });
  $('#label').textContent = old ? '01    /    工业原型' : '02    /    机械哥特';
  $('#count').textContent = faces.toLocaleString('en-US') + ' TRI';
  $('#swap').setAttribute('aria-pressed', old);
  $('#swap').textContent = old ? '返回新版' : '对照旧版';
  renderer.shadowMap.needsUpdate = true;
  draw();
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov =
    (2 * Math.atan(Math.tan((23 * Math.PI) / 360) * Math.max(1, 1.62 / camera.aspect)) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  draw();
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => view(Number(b.dataset.view));
$('#swap').onclick = () => {
  old = !old;
  show();
};
$('#wire').onclick = () => {
  const on = $('#wire').getAttribute('aria-pressed') !== 'true';
  $('#wire').setAttribute('aria-pressed', on);
  stop();
  canFire();
  for (const m of models[0].material) m.wireframe = on;
  draw();
};
orbit.addEventListener('change', draw);
new ResizeObserver(resize).observe(canvas);
window.addEventListener('resize', resize);
view(0);
show();
resize();
