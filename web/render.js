import { emitter, releasePoint } from './pulse.js';
import { drive, mechanism, machinery, march, vehicles } from './motion.js';
import { weather } from './weather.js';
import { plumes } from './plumes.js';
import { atmosphere, detailed, hasDetail, squad } from './pbr.js';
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
  atmosphere(scene, 0.32);
  scene.background = new T.Color(0x42444e);
  const sun = new T.DirectionalLight(0xffd6af, 4.05);
  sun.castShadow = true;
  const driver = gl.getContext().getExtension('WEBGL_debug_renderer_info');
  const cpu =
    driver && /swiftshader|llvmpipe/i.test(gl.getContext().getParameter(driver.UNMASKED_RENDERER_WEBGL));
  const res = cpu ? 1024 : 2048;
  sun.shadow.mapSize.set(res, res);
  sun.shadow.bias = -0.00023;
  sun.shadow.normalBias = 0.022;
  sun.shadow.camera.far = 90;
  const sky = new T.HemisphereLight(0xdde7ff, 0x68616b, 1.22);
  const rim = new T.DirectionalLight(0xb4ceff, 0.88);
  rim.position.set(-4, 3, 4);
  scene.add(sun, sun.target, sky, rim);
  const air = weather(scene);
  const mat = materials(),
    { height, markers, printMap } = terrain(scene, land, mat, air);
  const particles = plumes(scene, air.field, height, printMap);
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
  function actor(u, high) {
    const k = u.kind,
      key = k + u.team + high;
    if (!cache.has(key)) cache.set(key, high ? detailed(k, u.team) : model(k, u.team, mat));
    const body = high && k === 'guard' ? squad(cache.get(key)) : cache.get(key).clone(),
      pivot = high ? body.getObjectByName('Turret') : body.children[0],
      root = new T.Group();
    // Arena scale aligns the load-bearing hull with the simulation disk.
    const scale = { tank: 0.718, truck: 0.77, drone: 0.91, hq: 0.84, factory: 0.86 }[k] ?? 1;
    body.scale.setScalar(scale);
    root.add(body);
    const footSize = {
      hq: 5.49,
      factory: 4.5,
      turret: 1.51,
      truck: 1.55,
      tank: 1.93,
      mine: 3.65,
      guard: 0.91,
    }[k];
    if (footSize) {
      const sh = new T.Mesh(foot, shadow);
      sh.position.y = 0.043;
      sh.scale.setScalar(footSize * scale);
      root.add(sh);
    }
    const lights = [];
    let spill;
    function light(...args) {
      const g = glow(...args);
      body.add(g);
      lights.push(g);
    }
    if (k === 'hq') {
      light(0xff7413, high ? 0.92 : 1.61, 0, 1, high ? 1.84 : 1.991);
      light(0xffc548, 0.46, 0, 0.975, high ? 1.855 : 2.005);
      for (let s of [-1, 1]) light(0xff9326, 0.43, s * 0.91, 0.441, 1.69);
    }
    if (k === 'hq' || k === 'factory') {
      spill = new T.PointLight(0xff9533, k === 'hq' ? 1.9 : 1.25, 2.9);
      spill.position.set(0, k === 'hq' ? 1.12 : 0.727, k === 'hq' ? 2.26 : 0.44);
      body.add(spill);
    }
    if (k === 'factory') {
      if (high) {
        light(0xff8d27, 0.62, 0.117, 0.555, 0.358);
        light(0xff8d27, 0.58, -0.117, 0.555, 0.074);
      } else light(0xff831b, 1.63, 0, 0.55, 0.23);
    }
    if (k === 'drone') light(0x4cafff, 0.75, 0, 0.002, -0.47);
    if (k === 'truck' || k === 'tank')
      for (let s of [-1, 1])
        if (high && k === 'truck') light(0xffcf91, 0.103, s * 0.191, 0.399, 0.593);
        else if (high) light(0xffb458, 0.14, s * 0.206, 0.162, 0.919);
        else light(0xffbe70, 0.34, s * 0.211, 0.29, k === 'tank' ? 0.71 : 0.632);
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
    return {
      body,
      root,
      pivot,
      lights,
      spill,
      dir,
      high,
      rig: high ? mechanism(body) : null,
      pulse: k === 'tank' ? emitter(pivot, u.team) : null,
      alive: true,
      recoil: 0,
      travel: 0,
      run: 0,
    };
  }
  function spark(v, size, tint, life, drift) {
    const g = glow(tint, size, ...v.toArray());
    scene.add(g);
    embers.push({ g, life, v: drift, t: 0, size });
  }
  function attack({ x, y, bx, by, k, team }, muzzle) {
    const big = k >= 6,
      a = new V(x, height(x, y) + (k === 0 ? 1.17 : big ? 0.63 : 0.24), y);
    const b = new V(bx, height(bx, by) + 0.32, by),
      delta = b.clone().sub(a);
    a.addScaledVector(delta.clone().normalize(), Math.min(delta.length() * 0.31, big ? 0.94 : 0.31));
    if (muzzle) a.copy(muzzle);
    delta.subVectors(b, a);
    const tint = team ? 0x86d7ff : 0xffba68;
    spark(a, big ? 1.34 : 0.62, big ? tint : 0xffb14c, 0.19, new V());
    spark(b, big ? 1.32 : 0.53, 0xff9e48, 0.27, new V(0, 0.24, 0));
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
    embers.push({
      g,
      beam: true,
      a,
      b,
      t: 0,
      pulse: big,
      size: k === 8 ? 0.048 : big ? 0.028 : 0.009,
      life: big ? 0.16 : 0.111,
    });
    for (let i = 0; i < (big ? 9 : 3); i++)
      spark(
        b,
        0.123,
        0xff9a34,
        0.16 + random() * 0.4,
        new V(random() * 2 - 1, random() * 2, random() * 2 - 1),
      );
    if (big) {
      particles.fire(a, b);
      particles.hit(bx, by);
    }
  }
  function remove(e) {
    scene.remove(e.g);
    e.g.material.dispose();
  }
  let lastTick = -1,
    prevWidth = 0;
  function removeActor(a) {
    scene.remove(a.root);
    a.pulse?.dispose();
    for (const light of a.lights) light.material.dispose();
    a.body.traverse((m) => {
      if (m.isSkinnedMesh) m.skeleton.dispose();
    });
  }
  function reset() {
    for (const a of actors.values()) removeActor(a);
    actors.clear();
    particles.clear();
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
        new V(0.305 * (1 - far), 0.858 + far * 0.782 + Math.min(0.66, Math.max(0, (time - 8.5) * 0.3)), 1)
          .normalize()
          .multiplyScalar(52),
      );
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    scene.fog = new T.Fog(0x8594aa, 49 + far * 10, 73 + far * 51);
    air.update(time, far);
    sun.target.position.copy(target);
    sun.position.copy(target).add(new V(21, 23, -19));
    const sc = sun.shadow.camera,
      d = Math.max(12, half * 1.34, vertical * 1.9);
    sc.left = sc.bottom = -d;
    sc.right = sc.top = d;
    sc.updateProjectionMatrix();
    for (const a of actors.values()) a.alive = false;
    const muzzles = new Map();
    const old = new Map(previous.units.map((u) => [u.id, u]));
    for (const u of units) {
      const oldActor = actors.get(u.id);
      const high = hasDetail(u.kind) && width < (oldActor?.high ? 31 : 28);
      if (!oldActor || oldActor.high !== high) {
        const replacement = actor(u, high);
        if (oldActor) {
          replacement.body.rotation.copy(oldActor.body.rotation);
          replacement.recoil = oldActor.recoil;
          if (oldActor.pivot && replacement.pivot) replacement.pivot.rotation.copy(oldActor.pivot.rotation);
          removeActor(oldActor);
          gl.shadowMap.needsUpdate = true;
        }
        actors.set(u.id, replacement);
      }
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
      const lastAngle = body.rotation.y;
      const movement = Math.hypot(u.x - before.x, u.y - before.y);
      const delta = a.prior ? Math.hypot(x - a.prior.x, z - a.prior.z) : 0;
      a.prior = { x, z };
      a.travel += delta;
      a.run += ((movement > 0.005 ? 1 : 0) - a.run) * (1 - Math.exp(-dt * 17));
      if (a.high && ['drone', 'truck'].includes(k)) {
        const bank = Math.sin(Math.PI / 2 - u.face - lastAngle) * 0.54;
        vehicles(a.rig, time, {
          travel: a.travel / body.scale.x,
          working: u.work > 0,
          bank,
          scan: u.pulse > 0,
        });
        if (k === 'drone') {
          body.rotation.order = 'YXZ';
          body.rotation.z = bank + 0.055 * Math.sin(3 * time);
          body.rotation.x = 0.119 * a.run + 0.037 * Math.sin(2 * time);
        }
      }
      if (['tank', 'guard', 'truck', 'drone'].includes(k)) rotate(body, Math.PI / 2 - u.face);
      if (k === 'tank' || k === 'truck') {
        // Follow the slope underneath the bogies, not the normal of a single pebble.
        const s = Math.sin(body.rotation.y),
          c = Math.cos(body.rotation.y);
        body.rotation.order = 'YXZ';
        body.rotation.x = Math.atan2(
          height(x - 0.55 * s, z - 0.55 * c) - height(x + 0.55 * s, z + 0.55 * c),
          1.1,
        );
        body.rotation.z = Math.atan2(
          height(x + 0.45 * c, z - 0.45 * s) - height(x - 0.45 * c, z + 0.45 * s),
          0.9,
        );
      }
      if (pivot) rotate(pivot, Math.PI / 2 - u.aim - body.rotation.y);
      // Offsets for the two tracks are integrated in chassis space.
      if (k === 'tank') {
        const shot =
          fresh &&
          shots.find((q) => q.team === u.team && q.k >= 6 && Math.hypot(q.x - u.x, q.y - u.y) < 0.18);
        if (shot) {
          a.recoil = 1;
          pivot.rotation.y = Math.atan2(shot.bx - shot.x, shot.by - shot.y) - body.rotation.y;
          muzzles.set(shot, releasePoint(pivot));
        } else a.recoil = Math.max(0, a.recoil - dt / 0.32);
        const deploy = u.siege ? (u.deploy ? u.deploy / 12 : 1) : u.deploy ? 1 - u.deploy / 35 : 0;
        // Charge only from the visible cooldown. No new aim or hidden targets.
        const charge =
          !u.down && !u.silent && !u.deploy && u.cd > 0 ? Math.max(0, 1 - (u.cd - ratio) / 6) : 0;
        a.pulse.pose(deploy, charge, a.recoil ** 2);
        if (a.high) {
          const along =
            (x - root.userData.x) * Math.sin(body.rotation.y) +
            (z - root.userData.z) * Math.cos(body.rotation.y);
          if (Number.isFinite(along)) drive(body, along / body.scale.x, body.rotation.y - lastAngle);
          root.userData.x = x;
          root.userData.z = z;
        }
      }
      if (k === 'guard' && a.high) {
        const shot =
          fresh &&
          shots.find((q) => q.team === u.team && q.k === 5 && Math.hypot(q.x - u.x, q.y - u.y) < 0.23);
        a.recoil = shot ? 1 : Math.max(0, a.recoil - dt / 0.205);
        const angle = Math.PI / 2 - u.aim - body.rotation.y;
        march(a.rig, a.travel / 0.322, a.run, time, Math.atan2(Math.sin(angle), Math.cos(angle)), a.recoil);
        if (shot) {
          body.updateWorldMatrix(true, true);
          muzzles.set(shot, a.rig.soldiers[0].rifle.localToWorld(new V(0.007, -0.024, 0.332)));
        }
      }
      if (k === 'hq' || k === 'factory') {
        // Cosmetic cycle is independent of any hidden production orders.
        const power = a.high ? machinery(a.rig, time) : 1;
        if (a.high && k === 'hq') a.spill.intensity = 0.38 + 1.52 * power;
        if (a.high && k === 'factory') {
          lights[0].position.z = 0.358 + a.rig.starboard.position.z;
          lights[1].position.z = 0.074 + a.rig.port.position.z;
        }
        for (const l of lights.slice(0, 2))
          l.material.opacity =
            (0.12 + 0.88 * power) * (0.69 + 0.22 * Math.sin(18 * time) + 0.09 * Math.cos(33 * time));
        if (fresh && width < 32 && power > 0.8 && !u.build) {
          for (const lamp of lights.slice(0, k === 'hq' ? 1 : 2)) {
            const v = body.localToWorld(lamp.position.clone());
            for (let i = 0; i < 3; i++)
              spark(v, 0.068, 0xffad41, 0.32, new V(random() * 2 - 1, random() * 2 - 0.85, random() * 2 - 1));
          }
        }
      }
      body.scale.y = body.scale.x * (1 - (u.build || 0) / 150);
      if (u.down) body.scale.y *= 0.59;
      if (fresh && u.hp < u.max * 0.42) particles.smoke(x, root.position.y + 0.62, z);
      if (k === 'tank' || k === 'truck') {
        const prev = a.stamp;
        const step = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
        if (!prev || step > 0.12) {
          if (step > 0.12 && step < 3.1 && (!frame.restricted || u.team === frame.observer))
            particles.drive(x, z, Math.atan2(z - prev.z, x - prev.x), k === 'tank', step);
          a.stamp = { x, z };
        }
      }
    }
    for (const [id, a] of actors)
      if (!a.alive) {
        const v = a.root.position;
        if (!frame.restricted)
          for (let i = 0; i < 6; i++)
            spark(
              v,
              1.04 + random() * 0.66,
              0xff6d15,
              0.31 + random() * 0.39,
              new V(random() * 2 - 1, random() * 1.6, random() * 2 - 1),
            );
        if (!frame.restricted) particles.hit(v.x, v.z, true);
        removeActor(a);
        actors.delete(id);
      }
    for (const m of markers)
      m.visible = !units.some((u) => u.kind === 'mine' && u.x === m.position.x && u.y === m.position.z);
    if (fresh) shots.forEach((q) => attack(q, muzzles.get(q)));
    particles.draw(gl, dt, far);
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
      g.material.opacity = (1 - f) * (e.beam ? 0.96 : 0.91);
      if (e.beam) {
        const p = e.pulse ? e.a : e.a.clone().lerp(e.b, f),
          q = e.pulse ? e.b : e.a.clone().lerp(e.b, Math.min(1, f + 0.55));
        g.position.lerpVectors(p, q, 0.5);
        g.scale.set(e.size, p.distanceTo(q), e.size);
      } else {
        g.scale.setScalar(e.size * (1 - f * 0.37));
        g.position.addScaledVector(e.v, dt);
        e.v.y -= dt * 2.7;
      }
      e.t += dt;
    }
    gl.render(scene, cam);
  }
  function project(x, y, h = 0) {
    const v = new V(x, h, y).project(cam);
    return [((v.x + 1) * canvas.clientWidth) / 2, ((1 - v.y) * canvas.clientHeight) / 2];
  }
  return { draw, reset, project };
}
