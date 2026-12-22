import * as T from 'three';
import { materials, rng } from './geometry.js';
import { model } from './models.js';
import { terrain } from './terrain.js';

const V = T.Vector3,
  random = rng(58);
function fadeTexture(dark = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of dark
    ? [
        [0, 1],
        [0.45, 0.82],
        [0.69, 0.36],
        [1, 0],
      ]
    : [
        [0, 1],
        [0.09, 0.81],
        [0.28, 0.37],
        [0.55, 0.103],
        [1, 0],
      ])
    fill.addColorStop(t, 'rgba(255,255,255,' + a + ')');
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
export function renderer(canvas, land) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 130);
  scene.background = new T.Color(0x42444e);
  const sun = new T.DirectionalLight(0xffead6, 3.64);
  sun.castShadow = true;
  const driver = gl.getContext().getExtension('WEBGL_debug_renderer_info');
  const cpu =
    driver && /swiftshader|llvmpipe/i.test(gl.getContext().getParameter(driver.UNMASKED_RENDERER_WEBGL));
  const res = cpu ? 1024 : 2048;
  sun.shadow.mapSize.set(res, res);
  sun.shadow.bias = -0.00023;
  sun.shadow.normalBias = 0.022;
  sun.shadow.camera.far = 90;
  const sky = new T.HemisphereLight(0xdde7ff, 0x68616b, 1.55);
  const rim = new T.DirectionalLight(0xb4ceff, 1.04);
  rim.position.set(-4, 3, 4);
  scene.add(sun, sun.target, sky, rim);
  const mat = materials(),
    { height, markers } = terrain(scene, land, mat);
  const soft = fadeTexture(),
    ao = fadeTexture(true);
  const foot = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadow = new T.MeshBasicMaterial({
    map: ao,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    color: 0x090810,
  });
  const cache = new Map(),
    actors = new Map(),
    embers = [];
  const beamMesh = new T.CylinderGeometry(1, 1, 1, 5);
  function glow(tint, size, x, y, z, opacity = 1) {
    const g = new T.Sprite(
      new T.SpriteMaterial({
        map: soft,
        blending: T.AdditiveBlending,
        depthWrite: false,
        color: tint,
        opacity,
      }),
    );
    g.scale.setScalar(size);
    g.position.set(x, y, z);
    return g;
  }
  function actor(u) {
    const k = u.kind,
      key = k + u.team;
    if (!cache.has(key)) cache.set(key, model(k, u.team, mat));
    const body = cache.get(key).clone(),
      pivot = body.children[0],
      root = new T.Group();
    root.add(body);
    const footSize = { hq: 5.49, factory: 4.5, turret: 1.51, truck: 1.55, tank: 1.93, mine: 3.65, guard: 0.91 }[
      k
    ];
    if (footSize) {
      const sh = new T.Mesh(foot, shadow);
      sh.position.y = 0.043;
      sh.scale.setScalar(footSize);
      root.add(sh);
    }
    const lights = [];
    function light(...args) {
      const g = glow(...args);
      body.add(g);
      lights.push(g);
    }
    if (k === 'hq') {
      light(0xff7413, 1.61, 0, 1, 1.991);
      light(0xffc548, 0.46, 0, 0.975, 2.005);
      for (let s of [-1, 1]) light(0xff9326, 0.43, s * 0.91, 0.441, 1.69);
    }
    if (k === 'factory') light(0xff831b, 1.63, 0, 0.55, 0.23);
    if (k === 'drone') light(0x4cafff, 0.75, 0, 0.002, -0.47);
    if (k === 'truck' || k === 'tank')
      for (let s of [-1, 1]) light(0xffbe70, 0.34, s * 0.211, 0.29, k === 'tank' ? 0.71 : 0.632);
    const dir =
      k === 'hq'
        ? u.team
          ? -0.49
          : 0.56
        : k === 'factory'
          ? u.team
            ? -0.45
            : 0.4
          : k === 'mine'
            ? 0
            : Math.PI / 2 - u.face;
    body.rotation.y = dir;
    scene.add(root);
    return { body, root, pivot, lights, dir, alive: true };
  }
  function spark(v, size, tint, life, drift, smoke = false) {
    const g = glow(tint, size, ...v.toArray());
    if (smoke) {
      g.material.blending = T.NormalBlending;
      g.material.map = ao;
    }
    scene.add(g);
    embers.push({ g, life, v: drift, t: 0, size, smoke });
  }
  function attack({ x, y, bx, by, k, team }) {
    const big = k >= 6,
      a = new V(x, height(x, y) + (k === 0 ? 1.17 : big ? 0.63 : 0.24), y);
    const b = new V(bx, height(bx, by) + 0.32, by),
      delta = b.clone().sub(a);
    a.addScaledVector(delta.clone().normalize(), Math.min(delta.length() * 0.31, big ? 0.94 : 0.31));
    const tint = team ? 0x86d7ff : 0xffba68;
    spark(a, big ? 2.15 : 0.79, 0xffb14c, 0.19, new V());
    spark(b, big ? 1.67 : 0.64, 0xff9e48, 0.27, new V(0, 0.24, 0));
    const g = new T.Mesh(
      beamMesh,
      new T.MeshBasicMaterial({
        color: tint,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    g.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.clone().normalize());
    scene.add(g);
    embers.push({ g, beam: true, a, b, t: 0, size: big ? 0.022 : 0.011, life: big ? 0.186 : 0.111 });
    for (let i = 0; i < (big ? 9 : 3); i++)
      spark(b, 0.123, 0xff9a34, 0.16 + random() * 0.4, new V(random() * 2 - 1, random() * 2, random() * 2 - 1));
    if (big) spark(b, 1.45, 0x332e2c, 1.24, new V(-0.3, 0.5, 0.2), true);
  }
  function remove(e) {
    scene.remove(e.g);
    e.g.material.dispose();
  }
  let lastTick = -1,
    prevWidth = 0;
  function reset() {
    for (const a of actors.values()) {
      scene.remove(a.root);
      for (const g of a.lights) g.material.dispose();
    }
    actors.clear();
    embers.forEach(remove);
    embers.length = 0;
    lastTick = -1;
  }
  function draw(frame, previous, ratio, dt, focus, width) {
    const { tick, units, shots } = frame,
      time = (tick + ratio) / 10;
    const fresh = lastTick !== tick;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate =
      fresh ||
      Math.abs(sun.target.position.x - focus.x) > 0.005 ||
      Math.abs(sun.target.position.z - focus.y) > 0.005 ||
      Math.abs(width - prevWidth) > 0.01;
    prevWidth = width;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpi = Math.min(devicePixelRatio || 1, cpu ? Math.min(1, 960 / w) : 1.75);
    if (canvas.width !== Math.floor(w * dpi) || canvas.height !== Math.floor(h * dpi)) {
      gl.setPixelRatio(dpi);
      gl.setSize(w, h, false);
    }
    const half = width / 2,
      vertical = (half * h) / w;
    cam.left = -half;
    cam.right = half;
    cam.top = vertical;
    cam.bottom = -vertical;
    const target = new V(focus.x, 0.52, focus.y),
      far = Math.min(1, Math.max(0, (width - 16) / 34));
    cam.position
      .copy(target)
      .add(
        new V(0.305 * (1 - far), 0.858 + far * 0.782 + Math.min(0.43, Math.max(0, (time - 11) * 0.12)), 1)
          .normalize()
          .multiplyScalar(52),
      );
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    scene.fog = new T.Fog(0x777e90, 53 + far * 14, 77 + far * 41);
    sun.target.position.copy(target);
    sun.position.copy(target).add(new V(20, 29, -17));
    const sc = sun.shadow.camera,
      d = Math.max(12, half * 1.34, vertical * 1.9);
    sc.left = sc.bottom = -d;
    sc.right = sc.top = d;
    sc.updateProjectionMatrix();
    for (const a of actors.values()) a.alive = false;
    const old = new Map(previous.units.map((u) => [u.id, u]));
    for (const u of units) {
      if (!actors.has(u.id)) actors.set(u.id, actor(u));
      const a = actors.get(u.id),
        { body, root, pivot, lights } = a,
        k = u.kind;
      a.alive = true;
      const before = old.get(u.id) || u,
        x = before.x + (u.x - before.x) * ratio,
        z = before.y + (u.y - before.y) * ratio;
      root.position.set(x, k === 'drone' ? 1.695 + 0.097 * Math.sin(time * 3.7) : height(x, z), z);
      const rotate = (o, to) => {
        const dif = to - o.rotation.y;
        o.rotation.y += Math.atan2(Math.sin(dif), Math.cos(dif)) * (1 - Math.exp(-17 * dt));
      };
      if (['tank', 'guard', 'truck', 'drone'].includes(k)) rotate(body, Math.PI / 2 - u.face);
      if (pivot) rotate(pivot, Math.PI / 2 - u.aim - body.rotation.y);
      if (k === 'guard') body.scale.y = 1 + Math.sin(time * 22) * 0.049;
      if (k === 'hq' || k === 'factory') {
        lights[0].material.opacity = 0.65 + 0.24 * Math.sin(18 * time) + 0.11 * Math.cos(33 * time);
        if (fresh && k === 'hq' && width < 32) {
          const v = body.localToWorld(new V(0, 0.957, 1.986));
          for (let i = 0; i < 3; i++)
            spark(v, 0.064, 0xffad41, 0.32, new V(random() * 2 - 1, random() * 2 - 0.85, random() * 2 - 1));
        }
      }
      if (u.build) body.scale.y = 1 - u.build / 150;
      if (u.down) body.scale.y = 0.59;
      else if (k === 'tank') body.scale.y = 1;
      if (fresh && u.hp < u.max * 0.42)
        spark(root.position.clone().add(new V(0, 0.6, 0)), 1.41, 0x1a1819, 1.67, new V(-0.4, 1, 0.15), true);
      if (fresh && ['tank', 'truck'].includes(k) && Math.hypot(u.x - before.x, u.y - before.y) > 0.01)
        spark(
          root.position.clone().add(new V(-Math.cos(u.face) * 0.53, 0.134, -Math.sin(u.face) * 0.53)),
          0.89,
          0xcbbca7,
          0.79,
          new V(-0.16, 0.21, 0.06),
          true,
        );
    }
    for (const [id, a] of actors)
      if (!a.alive) {
        const v = a.root.position;
        for (let i = 0; i < 9; i++)
          spark(
            v,
            1.3 + random(),
            0xff6d15,
            0.31 + random() * 0.39,
            new V(random() * 2 - 1, random() * 1.6, random() * 2 - 1),
          );
        spark(v, 2.11, 0x231f22, 2, new V(-0.41, 1, 0), true);
        scene.remove(a.root);
        a.lights.forEach((l) => l.material.dispose());
        actors.delete(id);
      }
    for (const m of markers)
      m.visible = !units.some((u) => u.kind === 'mine' && u.x === m.position.x && u.y === m.position.z);
    if (fresh) shots.forEach(attack);
    lastTick = tick;
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i],
        f = e.t / e.life,
        g = e.g;
      if (f >= 1) {
        remove(e);
        embers.splice(i, 1);
        continue;
      }
      g.material.opacity = (1 - f) * (e.smoke ? 0.33 : 1.2);
      if (e.beam) {
        const p = e.a.clone().lerp(e.b, f),
          q = e.a.clone().lerp(e.b, Math.min(1, f + 0.55));
        g.position.lerpVectors(p, q, 0.5);
        g.scale.set(e.size, p.distanceTo(q), e.size);
      } else {
        g.scale.setScalar(e.size * (e.smoke ? 0.4 + f * 1.2 : 1 - f * 0.37));
        g.position.addScaledVector(e.v, dt);
        if (!e.smoke) e.v.y -= dt * 2.7;
      }
      e.t += dt;
    }
    gl.render(scene, cam);
  }
  return { draw, reset };
}
