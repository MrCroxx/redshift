import { emitter, demonstrate } from './pulse.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { mechanism, machinery, vehicles, march } from './motion.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { detailed, atmosphere, rockSurface } from './pbr.js';
import basalt from './basalt.jpg';
import { rng, Parts } from './geometry.js';

const canvas = document.querySelector('canvas'),
  gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
gl.setPixelRatio(Math.min(Math.max(1.5, devicePixelRatio), 2));
gl.shadowMap.enabled = true;
gl.shadowMap.type = T.PCFSoftShadowMap;
gl.shadowMap.autoUpdate = false;
gl.toneMapping = T.ACESFilmicToneMapping;
gl.toneMappingExposure = 1.09;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(27, 1, 0.025, 135),
  controls = new OrbitControls(cam, canvas);
controls.maxPolarAngle = Math.PI * 0.493;
controls.minDistance = 1;
controls.maxDistance = 19;
controls.enablePan = false;
const random = rng(283),
  vec = (...v) => new T.Vector3(...v);
scene.fog = new T.FogExp2(0x8393a3, 0.019);
atmosphere(scene, 0.51);
const sun = new T.DirectionalLight(0xffe8cd, 4.65);
sun.position.set(6.2, 4.6, -4.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 0.1, far: 20 });
sun.shadow.normalBias = 0.006;
sun.shadow.bias = -0.00009;
const fill = new T.DirectionalLight(0xeeeaff, 1.41);
fill.position.set(-4, 2, 5);
scene.add(sun, fill, new T.HemisphereLight(0xdfebff, 0x76605b, 0.64));
const sky = new T.Mesh(
  new T.SphereGeometry(88, 48, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 world;void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 world;
 float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1079,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
 void main(){
 vec3 d=normalize(world-cameraPosition);
 vec2 p=d.xz*1.85/(max(.01,d.y)+.13);
 float n=0.,f=.5;
 for(int j=0;j<7;j++){n+=f*noise(p);p=mat2(1.65,1.15,-1.15,1.65)*p;f*=.55;}
 vec3 c=mix(vec3(.234,.301,.39),vec3(.026,.052,.09),smoothstep(-.021,.104,d.y));
 c+=.14*(n-.5);
 float lane=d.y+.218*d.x-.194;
 float span=1.-smoothstep(.0021,.0031,abs(lane));
 c=mix(c,vec3(.076,.1,.126)+.065*noise(900.*d.xy),span*.87);
 c+=.36*(1.-smoothstep(.0001,.0007,abs(lane-.002)))*(.49+.6*hash(floor(840.*d.xy)));
 float r=length(d-normalize(vec3(.574,.106,-.82)));
 c+=vec3(1.,.84,.66)*(.005/(.0015+abs(r-.026))+.09*exp(-r*6.));
 c=mix(vec3(.036,.053,.08)+n*.04,c,smoothstep(.024,.026,r));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  }),
);
scene.add(sky);
const groundMap = new T.TextureLoader().load(basalt, draw);
groundMap.colorSpace = T.SRGBColorSpace;
groundMap.wrapS = groundMap.wrapT = T.MirroredRepeatWrapping;
groundMap.repeat.set(14, 14);
groundMap.anisotropy = 8;
const floorMat = new T.MeshStandardMaterial({
  map: groundMap,
  ...rockSurface(14, 14),
  normalScale: new T.Vector2(0.079, 0.079),
  roughness: 0.94,
  metalness: 0.28,
  color: 0x6f7279,
});
floorMat.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
 #include <map_fragment>
 vec2 metre=(vMapUv-7.)*vec2(8.,-8.);
 vec2 pos=metre*vec2(.548,.74)+.49;
 vec2 grid=abs(fract(pos+.5)-.5);
 float seam=min(grid.x,grid.y);
 float dust=texture2D(map,vMapUv*.23).r;
 float grit=texture2D(map,vMapUv*3.).r;
 float wet=smoothstep(.012,.21,.39*dust+.61*texture2D(map, vMapUv*1.4).r);
 float tilt=dot(vec2(.47,.71),floor(pos));
 diffuseColor.rgb=mix(vec3(.033,.036,.044),diffuseColor.rgb,.41)*(.79+.27*wet+.206*sin(tilt*3.));
 float streak=texture2D(map,vMapUv*vec2(.26,3.)).r;
 diffuseColor.rgb+=.009*smoothstep(.092,.32,streak);
 float dash=abs(fract((pos.x+.22)*.33)-.5);
 diffuseColor.rgb+=vec3(.155,.069,.014)*(1.-smoothstep(.002,.005,dash))*(1.-smoothstep(.23,.3,grid.y))*smoothstep(.015,.108,grit);
 diffuseColor.rgb*=mix(.24,1.,smoothstep(.0,.007,seam+grit*.005));
 diffuseColor.rgb+=.018*(1.-smoothstep(.0,.004,abs(seam-.007)))*wet;
 `,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
 #include <roughnessmap_fragment>
 roughnessFactor=clamp(.718+.07*grit-.088*wet-.058*sin(tilt*3.),.41,.93);
 `,
    )
    .replace(
      '#include <opaque_fragment>',
      `
      // Oblique skylight is broken up by dust on the landing pad.
      outgoingLight *= vec3(.83,.9,1.)*(.32+.052*wet+.142*grit+.046*sin(tilt*3.));
      // Paired tread prints curve off the right loading ramp.
      vec2 track=metre-vec2(.741,4.25);
      float across=abs(track.x-.52*track.y-.135*track.y*track.y);
      float mark=(1.-smoothstep(.068,.116,abs(across-.535)))*smoothstep(-1.44,-.75,track.y)*(1.-smoothstep(-.3,.07,track.y));
      outgoingLight*=1.-mark*(.33+.29*sin(track.y*144.));
      outgoingLight+=vec3(.007,.008,.011)*(.84+grit);
      outgoingLight *= mix(.38,1.,smoothstep(.0,.008,seam+grit*.006));
      outgoingLight+=vec3(.05,.058,.068)*smoothstep(10.,28.,length(cameraPosition-vec3(metre.x,0.,metre.y)));
      #include <opaque_fragment>
    `,
    );
};
const ground = new T.Mesh(new T.PlaneGeometry(112, 112), floorMat);
ground.rotation.x = -Math.PI * 0.5;
ground.position.y = -0.009;
ground.receiveShadow = true;
scene.add(ground);

// Distant fault escarpments and an uneven fringe of broken basalt.
const cliffs = new Parts();
function crag(x, z, r, h) {
  const n = 6 + Math.floor(random() * 5),
    pts = Array.from({ length: n }, (_, i) => {
      const a = ((i + random() * 0.5) * Math.PI * 2) / n;
      return [r * Math.sin(a), r * Math.cos(a)];
    }).reverse();
  const tilt = random() * 0.95 - 0.47;
  const layer = (y, s) =>
    pts.map(([a, b]) => [x + s * a, h * y + (y ? tilt * a + random() * 0.32 * r : -0.25), z + s * b]);
  cliffs.layers(
    [layer(0, 1.14), layer(0.65, 0.88), layer(0.91, 0.8), layer(1, 0.51)],
    new T.Color(0x393941).multiplyScalar(0.28 + 0.65 * random()).toArray(),
    true,
  );
}
for (let j = 0; j < 3; j++)
  for (let i = 0; i < 920; i++) {
    const a = (2 * Math.PI * i) / 920,
      r = 20 + random() * 6 + j * 12;
    const tall =
      1.01 +
      0.31 * Math.sin(a * 15 + j) +
      0.28 * Math.cos(a * 34) +
      j * 1.21 +
      1.62 * Math.max(0, Math.sin(a * 7 + j)) ** 8;
    crag(r * Math.cos(a), r * Math.sin(a), 0.18 + random() * 0.65, tall * (0.87 + random() * 0.136));
  }
for (let i = 0; i < 480; i++) {
  const a = random() * 6.283,
    r = 6.42 + random() ** 2 * 13,
    s = 0.005 + random() ** 5 * 0.059 * (r - 4.89);
  crag(r * Math.cos(a), r * Math.sin(a), s, s * (0.16 + random() * 0.23));
}
// Exposed edge of the pad and wind-scoured foreground rubble.
for (let i = 0; i < 145; i++) {
  const x = -4.39 + random() * 3.45,
    z = 5.65 + random() * 1.34;
  const scale = 0.036 + random() ** 3 * 0.238;
  crag(x, z, scale, scale * (0.42 + 0.37 * random()));
}
for (let i = 0; i < 340; i++) {
  const x = random() * 33 - 16,
    z = -6.8 + Math.sin(x * 0.6) * 1.2 + random() * 2.6;
  const scale = 0.034 + random() ** 2 * 0.51;
  crag(x, z, scale, scale * (0.45 + 0.39 * random()));
}
const rock = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
rock.onBeforeCompile = (shader) => {
  shader.uniforms.stone = { value: groundMap };
  shader.vertexShader =
    'varying vec3 vRock;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock=position;');
  shader.fragmentShader =
    'uniform sampler2D stone;varying vec3 vRock;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
 #include <color_fragment>
 vec2 uvRock=vec2(vRock.x+vRock.z*.879,vRock.y*.46);
 float fracture=texture2D(stone,uvRock*vec2(.43,.17)).r;
 float surface=texture2D(stone,uvRock*vec2(.93,.42)).r;
 diffuseColor.rgb*=clamp(fracture*5.+surface*4.9,.08,2.9);
 diffuseColor.rgb*=.68+.22*sin(vRock.y*21.+fracture*7.);
 `,
      )
      .replace(
        '#include <fog_fragment>',
        `
 #include <fog_fragment>
 float mist=smoothstep(10.,51.,vFogDepth)*.69+smoothstep(8.,28.,vFogDepth)*.44*exp(-max(0.,vRock.y)*.61);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.44,.52,.61),min(.93,mist));
 `,
      );
};
const rocks = cliffs.finish(rock);
rocks.castShadow = false;
scene.add(rocks);
// A suspended freight line and distant extraction towers give the valley scale.
const bridge = new Parts();
for (let i = -7; i < 13; i++) {
  const x = 2.61 * i,
    y = 0.82 + 0.051 * x;
  bridge.at(x, y, -10 - 0.25 * x, 0.245, () => {
    bridge.box(0, 0, 0, 2.708, 0.132, 0.217, 0x353840, 0.018);
    bridge.box(0, 0.092, 0.079, 2.709, 0.023, 0.044, 0x858179);
    for (let j = -4; j <= 4; j++) {
      bridge.box(j * 0.3, 0.063, 0.132, 0.019, 0.069, 0.023, 0x373941);
      bridge.box(j * 0.3, 0.021, 0.136, 0.092, 0.023, 0.013, 0xb39363);
    }
    bridge.box(0, -y * 0.51, 0, 0.349, Math.abs(y) + 0.1, 0.336, 0x303136, 0.062, 0.51);
    bridge.box(0, -0.111, 0, 0.41, 0.187, 0.313, 0x454549, 0.02, 1.872);
  });
}
for (let x of [12.4, 12.59, 12.87, 15.42, -4.71]) {
  const h = x === 12.4 ? 2.951 : 1.78;
  bridge.box(x, h * 0.5, -12.42, 0.349, h, 0.479, 0x414349, 0.067, 0.103);
  bridge.cyl(x, h, -12.42, 0.042, 0.793, 0x242932, 9, 0.6);
  bridge.box(x, h * 0.62, -12.42, 0.433, 0.052, 0.343, 0x99928a);
}
scene.add(bridge.finish(new T.MeshStandardMaterial({ vertexColors: true })));
const works = detailed('hq', 0),
  car = detailed('tank', 0);
const line = detailed('factory', 0);
const soldier = detailed('guard', 0),
  skimmer = detailed('drone', 0),
  truck = detailed('truck', 0);
const units = [works, line, car, soldier, skimmer, truck];
const rigs = units.map(mechanism);
const pulse = emitter(car.getObjectByName('Turret'), 0, true);
const patrol = new T.Group();
const sentries = [];
for (const [x, z, k] of [
  [2.082, 4.991, 0.43],
  [1.62, 5.237, 0.407],
  [-1.68, 3.89, 0.414],
  [-1.97, 4.1, 0.45],
]) {
  const man = cloneRig(soldier);
  man.position.set(x, 0, z);
  man.scale.setScalar(k);
  man.rotation.y = -0.84;
  patrol.add(man);
  sentries.push(mechanism(man));
}
const formation = [];
for (let j = 0; j < 3; j++) {
  const obj = skimmer.clone();
  obj.scale.setScalar(0.297 - j * 0.046);
  obj.rotation.y = 1.82;
  obj.position.set(3.05 + j * 0.828, 2.2 + j * 0.125, -2.86 - j * 0.4);
  patrol.add(obj);
  formation.push(mechanism(obj));
}
scene.add(...units, patrol);
const tasklight = new T.PointLight(0xff9936, 0.74, 1.84);
tasklight.position.set(0.041, 0.688, 0.284);
line.add(tasklight);
const worklamps = new T.PointLight(0xff943b, 0.53, 1.6);
worklamps.position.set(-1.14, 0.313, 2.424);
works.add(worklamps);
const bulb = new T.PointLight(0xff7725, 1.48, 2.76);
bulb.position.set(0, 1.016, 1.948);
works.add(bulb);
const strip = new T.PointLight(0xffa345, 0.82, 2.83);
strip.position.set(-0.455, 0.438, 2.53);
works.add(strip);

function softMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, a] of [
    [0, 1],
    [0.35, 0.85],
    [0.69, 0.35],
    [1, 0],
  ])
    fade.addColorStop(k, 'rgba(255,255,255,' + a + ')');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
const soft = softMap(),
  shadow = new T.MeshBasicMaterial({
    map: soft,
    color: 0x050508,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
  });
function footprint(parent, x, z, w, d) {
  const obj = new T.Mesh(new T.PlaneGeometry(w, d), shadow);
  obj.rotation.x = -Math.PI / 2;
  obj.position.set(x, -0.005, z);
  parent.add(obj);
}
footprint(truck, 0, 0, 1.68, 2.37);
footprint(soldier, 0, 0, 0.64, 0.39);
const airShadow = new T.Mesh(new T.PlaneGeometry(1.88, 1.45), shadow);
airShadow.rotation.x = -Math.PI / 2;
airShadow.position.y = -0.005;
scene.add(airShadow);
footprint(works, 0, 0.45, 5, 5.6);
footprint(line, 0, 0, 4.9, 4.4);
for (const s of [-1, 1]) {
  footprint(line, 1.275 * s, 0, 1.86, 4.18);
  halo(
    line.getObjectByName(s > 0 ? 'starboard' : 'port'),
    0.117 * s,
    0.554,
    s > 0 ? 0.358 : 0.074,
    0.36,
    0xff6e1a,
    0.68,
  );
  halo(line, 1.21 * s, 0.49, 1.47, 0.41, 0xff973e, 0.36);
}
footprint(car, 0, 0, 1.92, 2.28);
for (const s of [-1, 1]) {
  footprint(works, 2.43 * s, 1.32, 1.83, 1.53);
  footprint(works, 0.549 * s, 2.874, 1.52, 2.653);
  for (const d of [-1, 1]) footprint(car, 0.51 * s, d * 0.49, 0.47, 0.96);
}
function halo(parent, x, y, z, size, color, opacity) {
  const lamp = new T.Sprite(
    new T.SpriteMaterial({ map: soft, blending: T.AdditiveBlending, color, opacity, depthWrite: false }),
  );
  lamp.scale.setScalar(size);
  lamp.position.set(x, y, z);
  parent.add(lamp);
  return lamp;
}
const haze = [];
for (let i = 0; i < 28; i++) {
  const x = random() * 26 - 13,
    z = -3.84 - random() * 4;
  const puff = halo(scene, x, 0.32 + random() * 0.32, z, 1, 0xa9bed5, 0.073);
  puff.scale.set(3 + random() * 3, 0.6 + random() * 0.79, 1);
  haze.push([puff, x]);
}
for (let i = 0; i < 15; i++) {
  const u = random();
  const puff = halo(
    patrol,
    0.52 - u * 0.93,
    0.061 + random() * 0.064,
    3.83 - u * 0.54,
    1,
    0xd0bba4,
    0.075,
  );
  puff.scale.set(0.33 + random() * 0.41, 0.19 + u * 0.22, 1);
}
const weld = halo(works, 0, 0.947, 1.84, 0.126, 0xffc060, 1);
const glare = halo(works, 0, 0.957, 1.851, 0.91, 0xff5c16, 0.28);
for (const s of [-1, 1]) {
  halo(car, 0.152 * s, 0.26, 0.841, 0.14, 0x9fdfff, 0.33);
  halo(works, s * 1.042, 0.331, 2.234, 0.461, 0xff841f, 0.43);
  for (let j = 0; j < 4; j++)
    halo(works, s * (0.549 + 0.343), 0.611 - j * 0.179, 2.09 + j * 0.519, 0.167, 0xff8932, 0.46);
  halo(works, s * 1.118, 0.885, 2.104, 0.223, 0xff9825, 0.32);
}
const sparks = Array.from({ length: 156 }, () => {
  const a = random() * Math.PI * 2,
    r = 0.45 + random() * 1.2;
  return {
    vx: r * Math.cos(a),
    vy: random() * 1.43,
    vz: r * Math.sin(a),
    start: random(),
    life: 0.25 + random() * 0.2,
  };
});
const streaks = new T.BufferAttribute(new Float32Array(sparks.length * 6), 3);
function spray(time) {
  for (const [i, s] of sparks.entries()) {
    const age = ((time / s.life + s.start) % 1) * s.life;
    for (let j = 0; j < 2; j++) {
      const t = Math.max(0, age - 0.013 * j);
      streaks.setXYZ(i * 2 + j, s.vx * t, 0.946 + t * (s.vy - 3.12 * t), 1.832 + s.vz * t);
    }
  }
  streaks.needsUpdate = true;
}
spray(0);
const shower = new T.LineSegments(
  new T.BufferGeometry().setAttribute('position', streaks),
  new T.LineBasicMaterial({
    color: 0xffb040,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
  }),
);
works.add(shower);
const views = [
  [[-3.37, 1.525, 11.27], [0.505, 0.997, 1.46], '登陆场'],
  [[-3.93, 3.53, 11.3], [0, 0.991, 0.73], '指挥中心'],
  [[-2.74, 1.385, 2.489], [0, 0.343, 0.221], '野牛坦克'],
  [[-2.55, 3.53, 6.609], [0, 0.671, 0.108], '军工厂'],
  [[-4.34, 14.81, 9.28], [0, 0.645, 1.18], '战术俯视'],
  [[-1.072, 0.571, 1.344], [0, 0.31, 0.059], '步枪兵'],
  [[-1.58, 1.976, 2.225], [0, 0.082, 0], '无人机'],
  [[-2.329, 1.477, 2.127], [0, 0.408, 0.087], '工程车'],
];
let current = 0;
function draw() {
  gl.render(scene, cam);
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  gl.setSize(w, h, false);
  cam.aspect = w / h;
  cam.fov =
    (2 * Math.atan(Math.tan((27 * Math.PI) / 360) * Math.max(1, 1.6 / cam.aspect)) * 180) / Math.PI;
  cam.updateProjectionMatrix();
  draw();
}
function view(i) {
  current = i;
  const [eye, target, label] = views[i];
  controls.minDistance = i === 5 ? 0.51 : i === 2 || i >= 6 ? 0.82 : 2.45;
  works.visible = [0, 1, 4].includes(i);
  patrol.visible = i === 0;
  soldier.visible = i === 5;
  skimmer.visible = airShadow.visible = i === 6;
  truck.visible = i === 7;
  line.visible = i === 3;
  car.visible = [0, 2, 4].includes(i);
  car.position.set(...(i === 2 ? [0, 0, 0] : [0.741, 0, 4.25]));
  car.rotation.y = i === 2 ? 0 : 0.49;
  if (i === 4) car.position.set(1.33, 0, 4.489);
  demonstrate(pulse, 0);
  if (i !== 2) pulse.turret.rotation.y = 0.103;
  for (const b of document.querySelectorAll('[data-view]'))
    b.setAttribute('aria-pressed', Number(b.dataset.view) === i);
  document.querySelector('#label').textContent = '0' + (i + 1) + ' / ' + label;
  let faces = 0;
  for (const model of [...units, patrol])
    model.traverseVisible((o) => {
      if (o.isMesh && Array.isArray(o.material)) faces += o.geometry.index.count / 3;
    });
  document.querySelector('#count').textContent = faces.toLocaleString('en-US') + ' TRI';
  cam.position.set(...eye);
  controls.target.set(...target);
  gl.shadowMap.needsUpdate = true;
  controls.update();
  resize();
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => view(Number(b.dataset.view));
document.querySelector('#reset').onclick = () => view(current);
const wire = document.querySelector('#wire');
wire.onclick = () => {
  const on = wire.getAttribute('aria-pressed') !== 'true';
  wire.setAttribute('aria-pressed', on);
  for (const m of works.material) m.wireframe = on;
  pulse.pose(0, 0, 0);
  for (const model of [...units, patrol])
    model.traverse((o) => {
      if (o.isSprite || o.isLineSegments) o.visible = !on;
    });
  draw();
};
const [mill, arms] = rigs;
let lastTime = 0;
function animate(ms) {
  requestAnimationFrame(animate);
  if (document.hidden || ms - lastTime < 15.9 || wire.getAttribute('aria-pressed') === 'true') return;
  lastTime = ms;
  const t = ms * 0.001;
  for (const [puff, x] of haze) puff.position.x = x + Math.sin(t * 0.17 + x) * 0.71;
  if (works.visible) {
    const power = machinery(mill, t);
    shower.material.opacity = power ** 4 * (0.79 + 0.2 * Math.sin(42 * t));
    spray(t);
    weld.material.opacity = power;
    glare.material.opacity = power * 0.28;
    bulb.intensity = 0.17 + 1.3 * power;
  }
  if (line.visible) machinery(arms, t);
  if (current === 2) demonstrate(pulse, t % 5);
  if (patrol.visible) {
    formation.forEach((r, i) => vehicles(r, t + i));
    sentries.forEach((r, i) => march(r, 0, 0, t + i, 0.22 * Math.sin(0.75 * t + i), 0));
  }
  if (soldier.visible) {
    const run = Math.min(1, (t % 7) * 2.5, Math.max(0, 3.65 - (t % 7)));
    march(rigs[3], t * 1.87, run, t, 0.18 * Math.sin(t * 1.5), run ? 0 : Math.max(0, 1 - (t % 0.67) * 5));
  }
  if (truck.visible) {
    const phase = t % 5;
    const working = Math.min(1, phase * 4, Math.max(0, 3.25 - phase) * 4);
    const fill = Math.min(1, phase / 3, Math.max(0, 4.6 - phase) * 1.67);
    vehicles(rigs[5], t, {
      working,
      fill,
      cutter: 8.5 * (Math.floor(t / 5) * 3.25 + Math.min(phase, 3.25)),
    });
  }
  if (skimmer.visible) {
    skimmer.position.y = 0.225 + 0.036 * Math.sin(t * 2.8);
    skimmer.rotation.z = 0.106 * Math.sin(t * 1.95);
    vehicles(rigs[4], t, { scan: true, bank: skimmer.rotation.z });
  }
  gl.shadowMap.needsUpdate = true;
  draw();
}
view(0);
requestAnimationFrame(animate);
controls.addEventListener('change', draw);
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas);
