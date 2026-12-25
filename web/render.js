import { nearestHit } from './picking.js';
import { quality as renderQuality } from './quality.js';
import { sightLayer } from './cast/sight.js';
import { selectionRing } from './cast/ring.js';
import { special, buildBody, joints } from './expedition/rig.js';
import { HZ, W, H } from '../engine.js';
import { crown, ramStroke } from '../art/source/truck.js';
import { emitter } from './pulse.js';
import { mechanism } from './motion.js';
import { advanceMotion, clamp, sampleFormation, sampleMotion, ease, arc } from './kinematics.js';
import { poseActor, muzzle } from './pose.js';
import { debris, impact, contact, strike, weldSite, barragePath } from './damage.js';
import { wreck } from './wreck.js';
import { weather } from './weather.js';
import { plumes } from './plumes.js';
import { atmosphere, detailed, hasDetail, squad } from './pbr.js';
import * as T from 'three';
import { materials, rng } from './geometry.js';
import { model } from './models.js';
import { terrain } from './terrain.js';

const V = T.Vector3;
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
export function renderer(canvas, land, setup) {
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
  const quality = renderQuality(cpu);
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
    { height, ore, printMap, ground, flecks } = terrain(scene, land, mat, air, setup?.factions);
  const ring = selectionRing(scene, height);
  const highlightSight = sightLayer(scene, ground);
  let birth = 0;
  const particles = plumes(scene, air.field, height, printMap, () => birth);
  const fragments = debris(scene, height, () => birth);
  const wrecks = new Set();
  let random = rng(58);
  // Start a deterministic stream for each emission time. Seeking across
  // an old battle must not change the current fire or fragment pattern.
  function eventTime(time) {
    birth = time;
    const seed = Math.imul(Math.round(time * 10000), 2654435761);
    random = rng(seed + 58);
    particles.seed(seed + 899);
  }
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
    barrages = new Map(),
    embers = [];
  const beamMesh = new T.CylinderGeometry(1, 1, 1, 5);
  // Keep the light count fixed during salvos. The strongest nearby flashes
  // illuminate the ground, other vehicles and the airborne debris.
  const bounce = [new T.PointLight(0, 0, 4.8), new T.PointLight(0, 0, 4.8)];
  // Changing the light count recompiles every standard material. Keep two
  // local lamps even as structures come online, fall or vanish into fog.
  const lamps = [new T.PointLight(0, 0), new T.PointLight(0, 0)];
  scene.add(...bounce, ...lamps);
  function illuminate(target) {
    for (const light of lamps) light.intensity = light.userData.score = 0;
    for (const { root, body, spill } of actors.values()) {
      if (!spill || !root.visible) continue;
      const light = lamps[0].userData.score < lamps[1].userData.score ? lamps[0] : lamps[1];
      const score = spill.intensity / (1 + root.position.distanceToSquared(target));
      if (score <= light.userData.score) continue;
      light.position.copy(spill.position);
      body.localToWorld(light.position);
      light.intensity = spill.intensity;
      light.color.copy(spill.color);
      light.distance = spill.distance;
      light.userData.score = score;
    }
  }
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
      custom = special(u),
      key = u.faction + k + u.team + high;
    if (!cache.has(key))
      cache.set(key, custom ? buildBody(u, high) : high ? detailed(k, u.team) : model(k, u.team, mat));
    const body = !custom && high && k === 'guard' ? squad(cache.get(key)) : cache.get(key).clone(),
      pivot = custom
        ? body.getObjectByName('Turret') || body
        : high
          ? body.getObjectByName('Turret')
          : body.children[0],
      root = new T.Group();
    // Arena scale aligns the load-bearing hull with the simulation disk.
    const scale = custom
      ? u.faction === 'shell'
        ? { tank: 0.918, bulwark: 0.914, guard: 0.936, hq: 0.945, drone: 0.888 }[k] || 1
        : u.faction === 'human' && k === 'listener'
          ? 0.834
          : 1
      : ({ tank: 0.718, truck: 0.77, drone: 0.91, hq: 0.84, factory: 0.86 }[k] ?? 1);
    body.scale.setScalar(scale);
    root.add(body);
    const footSize = {
      hq: 5.49,
      factory: 4.5,
      turret: 1.51,
      truck: 1.55,
      tank: 1.93,
      guard: 0.91,
    }[k];
    if (footSize || (custom && k !== 'drone')) {
      const sh = new T.Mesh(foot, shadow);
      sh.position.y = 0.043;
      sh.scale.setScalar((footSize ?? 1.556) * scale);
      root.add(sh);
    }
    const lights = [];
    let spill;
    function light(...args) {
      const g = glow(...args);
      body.add(g);
      lights.push(g);
    }
    if (custom) {
      if (k === 'hq' || k === 'factory' || k === 'reef') {
        const tone = u.faction === 'shell' ? 0xff9842 : 0xff3015;
        light(
          tone,
          k === 'reef' ? 0.56 : 1.07,
          0,
          k === 'reef' ? 0.681 : 0.447,
          k === 'factory' ? 0.637 : 0,
          0.615,
        );
        spill = new T.PointLight(tone, k === 'hq' ? 1.47 : 0.78, 2.17);
        spill.position.set(0, 0.61, 0.47);
      }
    } else {
      if (k === 'hq') {
        light(0xff7413, high ? 0.92 : 1.61, 0, 1, high ? 1.84 : 1.991);
        light(0xffc548, 0.46, 0, 0.975, high ? 1.855 : 2.005);
        for (let s of [-1, 1]) light(0xff9326, 0.43, s * 0.91, 0.441, 1.69);
      }
      if (k === 'hq' || k === 'factory') {
        spill = new T.PointLight(0xff9533, k === 'hq' ? 1.9 : 1.25, 2.9);
        spill.position.set(0, k === 'hq' ? 1.12 : 0.727, k === 'hq' ? 2.26 : 0.44);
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
          if (high && k === 'truck') light(0xffc274, 0.183, s * 0.218, 0.593, 0.531);
          else if (high) light(0xffb458, 0.14, s * 0.206, 0.162, 0.919);
          else light(0xffbe70, 0.34, s * 0.211, 0.29, k === 'tank' ? 0.71 : 0.632);
    }
    // Centre the rear landing strut between the two receiving grates.
    // The opposing base is a half-turn of the same layout.
    const dir =
      k === 'hq' ? u.team * Math.PI : k === 'factory' ? (u.team ? -0.45 : 0.4) : Math.PI / 2 - u.face;
    body.rotation.y = dir;
    scene.add(root);
    return {
      body,
      root,
      pivot,
      lights,
      spill,
      high,
      custom: custom ? joints(body) : null,
      rig: !custom && high ? mechanism(body) : null,
      pulse: !custom && k === 'tank' ? emitter(pivot, u.team) : null,
    };
  }
  function spark(v, size, tint, life, drift, energy = 0) {
    const g = glow(tint, size, ...v.toArray());
    scene.add(g);
    embers.push({ g, life, origin: v.clone(), v: drift, birth, size, energy });
  }
  function attack(shot, muzzle, victim) {
    const { x, y, bx, by, k, team } = shot;
    const big = [6, 8, 11, 13].includes(k),
      a = new V(x, height(x, y) + (k === 0 ? 1.17 : big ? 0.63 : 0.24), y);
    const b = contact(shot, height),
      delta = b.clone().sub(a);
    a.addScaledVector(delta.clone().normalize(), Math.min(delta.length() * 0.31, big ? 0.94 : 0.31));
    if (muzzle) a.copy(muzzle);
    const path = k === 8 ? barragePath(shot, a, b) : null;
    if (victim) strike(victim, shot, path?.v1 ?? a, b);
    // The contact vector is shared with the curve. Keep the exact endpoints
    // after the trail fades for the frozen firing diagram.
    if (path) barrages.set(shot.source + '/' + shot.tick, { tick: shot.tick, path });
    delta.subVectors(b, a);
    const tint = team ? 0x86d7ff : 0xffba68;
    spark(a, big ? 1.24 : 0.52, big ? tint : 0xffb14c, 0.19, new V(), big ? 2.1 : 0);
    spark(b, big ? 1.61 : 0.63, 0xff9e48, 0.27, new V(0, 0.24, 0), big ? 3.75 : 0.65);
    const g = new T.Mesh(
      path ? new T.TubeGeometry(path, 30, 0.027, 6, false) : beamMesh,
      new T.MeshBasicMaterial({
        color: tint,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    if (!path) g.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.clone().normalize());
    scene.add(g);
    embers.push({
      g,
      beam: true,
      path,
      a,
      b,
      birth,
      pulse: big,
      size: big ? 0.028 : 0.009,
      life: path ? 0.29 : big ? 0.16 : 0.111,
    });
    fragments.burst(b, Math.atan2(x - bx, y - by), big ? 14 : 4, big ? 1.06 : 0.63, big ? 2 : 0);
    if (big) {
      particles.fire(a, path?.v1 ?? b);
      particles.hit(b.x, b.z);
    }
  }
  function rupture(origin, power, time) {
    eventTime(time);
    particles.burst(origin, power);
    if (power < 0.4) return;
    spark(origin, power * 3.75, 0xff7818, 0.47, new V(0, 0.53, 0), 18 * power);
    spark(origin, power * 1.87, 0xffdf91, 0.21, new V(0, 0.78, 0));
    for (const angle of [0, Math.PI])
      fragments.burst(origin, angle, Math.round(19 * power), power, Math.round(9 * power));
  }
  function landing(origin, angle, time, heavy) {
    eventTime(time);
    particles.land(origin, angle, heavy);
    fragments.burst(origin, angle, heavy ? 13 : 6, heavy ? 0.56 : 0.33);
  }
  function remove(e) {
    scene.remove(e.g);
    e.g.material.dispose();
    if (e.path) e.g.geometry.dispose();
  }
  let lastShadow = -Infinity,
    shadowSpan = 0;
  let screenWidth = 1,
    screenHeight = 1;
  const cameraSpace = new V();
  scene.fog = new T.Fog(0x8594aa, 49, 73);
  gl.shadowMap.autoUpdate = false;
  function removeActor(a) {
    a.root.removeFromParent();
    a.pulse?.dispose();
    a.wear?.dispose();
    for (const light of a.lights) light.material.dispose();
    a.body.traverse((m) => {
      if (m.isSkinnedMesh) m.skeleton.dispose();
    });
  }
  function reset() {
    for (const a of actors.values()) removeActor(a);
    actors.clear();
    barrages.clear();
    for (const w of wrecks) removeActor(w.actor);
    wrecks.clear();
    fragments.clear();
    particles.clear();
    random = rng(58);
    lastShadow = -Infinity;
    embers.forEach(remove);
    embers.length = 0;
  }
  function atDetail(u, width) {
    const old = actors.get(u.id);
    const high = (special(u) || hasDetail(u.kind)) && width < (old?.high ? 31 : 28);
    if (old?.high === high && old.motion.u.kind === u.kind) return old;
    const a = actor(u, high);
    if (old) {
      a.motion = old.motion;
      a.stamp = old.stamp;
      a.marks = old.marks;
      removeActor(old);
      lastShadow = -Infinity;
    }
    actors.set(u.id, a);
    return a;
  }
  function present(frame, { cues, paths, repairs }, width, events) {
    const { units, shots, restricted, tick } = frame;
    for (const [id, mark] of barrages) if (tick - mark.tick > 4 * HZ || restricted) barrages.delete(id);
    eventTime(tick / HZ);
    observer = restricted ? frame.observer : -1;
    const alive = new Set();
    for (const snapshot of units) {
      const job = repairs.get(snapshot.id);
      const u = job ? { ...snapshot, job } : snapshot;
      const a = atDetail(u, width);
      const hit = !restricted && events ? impact(a.motion?.u, u, shots, tick) : null;
      a.motion = advanceMotion(a.motion, u, tick, cues.get(u.id), hit, observer, paths?.get(u.id));
      alive.add(u.id);
    }
    for (const [id, job] of repairs) {
      const target = actors.get(job.id),
        truck = actors.get(id).motion;
      poseActor(target, 0, height);
      job.tip = weldSite(target.body, truck.u, job, (tick + 1) / HZ);
      job.start = truck.prior.job?.tip ?? job.tip;
    }
    // Capture world-space muzzle positions at the shot tick, even if a
    // frame is skipped or a shooter is destroyed in the same exchange.
    if (events && !restricted) {
      for (const [id, a] of actors) {
        if (!alive.has(id))
          a.motion = advanceMotion(
            a.motion,
            a.motion.u,
            tick,
            cues.get(id),
            impact(a.motion.u, null, shots, tick),
          );
      }
      for (const shot of shots) {
        const a = actors.get(shot.source);
        const victim = actors.get(shot.target);
        if (a) poseActor(a, 0, height);
        if (victim) poseActor(victim, 0, height);
        attack(shot, a && muzzle(a), victim);
      }
    }
    for (const [id, a] of actors) {
      if (alive.has(id)) continue;
      actors.delete(id);
      if (restricted || !events || (a.motion.u.kind === 'pilot' && units.some((u) => u.boarded === id))) {
        removeActor(a);
      } else {
        poseActor(a, 0, height);
        a.root.visible = true;
        const w = wreck(a, tick / HZ, height, rupture, landing);
        w.update(tick / HZ);
        wrecks.add(w);
      }
    }
    if (events) {
      for (const a of actors.values()) emit(a, tick, width, repairs);
      settle(tick / HZ);
    }
    ore(frame.deposits);
  }
  // Emitter sockets are sampled at tick boundaries, even when a fast
  // replay advances over several exchanges in one animation frame.
  function emit(a, tick, width, repairs) {
    const u = a.motion.u;
    if (
      u.kind === 'guard' ||
      u.build ||
      (!['tank', 'truck', 'hq', 'factory'].includes(u.kind) && u.hp >= u.max * 0.55)
    )
      return;
    poseActor(a, 0, height);
    const { body, lights, root } = a,
      k = u.kind;
    const { x, z } = root.position;
    // Extraction and discharge are different operations. Emit only from
    // a visible working tool, never from an unobserved enemy order.
    if (k === 'truck' && u.order === 'mine' && u.work > 0 && width < 30) {
      if (!u.cargo && !u.kit && u.work >= 3) {
        for (const side of [-1, 1]) {
          const point = body.localToWorld(new V(side * crown[0], crown[1], crown[2] + ramStroke + 0.13));
          const dir = body.rotation.y + side * (1.6 + random() * 0.65);
          // Eject slag from the exposed rim, above the rock/tool contact.
          point.x += side * 0.113 * Math.cos(body.rotation.y);
          point.z -= side * 0.113 * Math.sin(body.rotation.y);
          point.y += 0.094 + random() * 0.044;
          spark(point, 0.74 + random() * 0.23, 0x51dcca, 0.175, new V(), 0.5);
          spark(point, 0.29, 0xf1ffec, 0.14, new V(0, 0.14, 0));
          if ((tick + side) % 3 !== 0) {
            fragments.burst(point, dir, 5, 0.52);
            particles.cut(point, dir);
          }
        }
      } else if (u.cargo > 0) {
        const point = body.localToWorld(new V(0, 0.12, -0.42));
        spark(point, 1.11, 0x68e3ce, 0.16, new V(), 0.67);
      }
    }
    if (a.weld) {
      const point = a.weld;
      spark(point, 0.64 + random() * 0.29, 0x5de7ff, 0.17, new V(0, 0.17, 0), 1.06);
      spark(point, 0.22, 0xf4faff, 0.12, new V());
      fragments.burst(point, body.rotation.y + Math.PI, 4, 0.41);
    }
    if (a.power > 0.8 && !u.build && width < 32) {
      for (const lamp of lights.slice(0, k === 'hq' ? 1 : 2)) {
        const v = body.localToWorld(lamp.position.clone());
        for (let i = 0; i < 3; i++)
          spark(v, 0.068, 0xffad41, 0.32, new V(random() * 2 - 1, random() * 2 - 0.85, random() * 2 - 1));
      }
    }
    if (u.hp < u.max * 0.55 && !u.build && k !== 'guard') {
      const work = u.down ? ([...repairs.values()].find((job) => job.id === u.id)?.work ?? 0) : 0;
      const severity = u.down ? 1 - clamp(work / 69) * 0.89 : clamp((0.55 - u.hp / u.max) * 2.1);
      const side = a.motion.failure?.jaw ?? 1;
      const vent =
        k === 'tank'
          ? a.pivot.localToWorld(new V(0.145 * side, 0.149, -0.221))
          : body.localToWorld(new V(0, k === 'hq' || k === 'factory' ? 1.68 : 0.42, 0));
      particles.smoke(vent.x, vent.y, vent.z, severity);
      if (u.down && work < 27) {
        const fault = tick - Math.round(a.motion.disabled.time * HZ);
        if (fault === 1 || fault === 3 || (tick + u.id) % 8 === 0)
          fragments.burst(vent, body.rotation.y + a.pivot.rotation.y + side * 1.77, 8, 0.53);
        if (fault > 1) {
          const size = 1 - work / 27;
          particles.flame(vent, (0.3 + random() * 0.15) * size);
          spark(vent, (0.43 + random() * 0.19) * size, 0xff4e0d, 0.19, new V(0, 0.64, 0), 0.26 * size);
        }
      }
    }
    if (u.faction === 'human' && ['tank', 'truck', 'listener', 'flak'].includes(k)) {
      const prev = a.stamp;
      const step = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
      if (!prev || step > 0.12) {
        if (step > 0.12 && step < 3.1 && (observer === -1 || u.team === observer))
          particles.drive(x, z, Math.atan2(z - prev.z, x - prev.x), k === 'tank', step);
        a.stamp = { x, z };
      }
    }
  }
  function settle(time) {
    for (const w of wrecks) {
      if (!w.update(time)) {
        removeActor(w.actor);
        wrecks.delete(w);
      } else
        while (w.vent && time >= w.nextSmoke) {
          eventTime(w.nextSmoke);
          const v = w.vent;
          particles.smoke(v.x, v.y, v.z, 0.95);
          particles.flame(v, 0.64 + random() * 0.31);
          spark(v, random() * 0.58 + 0.51, 0xff6b1a, 0.26, new V(0, 0.72, 0), 0.67);
          w.nextSmoke += 0.073 + random() * 0.086;
        }
    }
  }
  let observer = -1;
  function draw(tick, ratio, tail, focus, width, selected) {
    const time = (tick + ratio) / HZ + tail;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    screenWidth = w;
    screenHeight = h;
    const dpi = quality.ratio(w, h, devicePixelRatio || 1);
    if (canvas.width !== Math.floor(w * dpi) || canvas.height !== Math.floor(h * dpi))
      gl.setDrawingBufferSize(w, h, dpi);
    flecks.visible = width < (quality.economical ? 15 : 36);
    const half = width / 2,
      vertical = (half * h) / w;
    cam.left = -half;
    cam.right = half;
    cam.top = vertical;
    cam.bottom = -vertical;
    const target = new V(focus.x, 0.52, focus.y),
      far = Math.min(1, Math.max(0, (width - 16) / 34));
    const direction = focus.free
      ? new V().setFromSphericalCoords(1, Math.PI / 2 - focus.free.pitch, focus.free.yaw)
      : new V(
          0.305 * (1 - far),
          0.858 + far * 0.782 + clamp((time - 8.5) * 0.3, 0, 0.66) * (1 - 0.84 * focus.detail),
          1,
        )
          .normalize()
          .applyAxisAngle(new V(0, 1, 0), focus.orbit ?? 0);
    if (focus.returnFrom) {
      const { pitch, yaw, elapsed } = focus.returnFrom;
      const t = ease(elapsed / 0.55);
      const turn = arc(Math.atan2(direction.x, direction.z) - yaw);
      const lift = Math.asin(direction.y) - pitch;
      direction.setFromSphericalCoords(1, Math.PI / 2 - (pitch + t * lift), yaw + t * turn);
    }
    cam.position.copy(target).addScaledVector(direction, 52);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    scene.fog.near = 49 + far * 10;
    scene.fog.far = 73 + far * 51;
    air.update(time, far);
    const d = Math.max(9, half * 1.26, vertical * 1.7);
    const samples = sampleFormation(actors.values(), ratio, tail);
    for (const current of actors.values()) {
      const u = current.motion.u;
      const p = samples.get(u.id);
      // Always simulate the whole formation. Only pose and submit rigs that
      // can contribute pixels or shadows, leaving room for tall structures.
      cameraSpace.set(p.x, 0.9, p.z).applyMatrix4(cam.matrixWorldInverse);
      const pad = u.kind === 'hq' || u.kind === 'factory' ? 5.5 : 2.9;
      if (Math.abs(cameraSpace.x) > half + pad || Math.abs(cameraSpace.y) > vertical + pad) {
        current.root.visible = false;
        current.root.position.set(p.x, u.kind === 'drone' ? 1.695 : height(p.x, p.z), p.z);
        continue;
      }
      const a = atDetail(u, width);
      a.root.visible = true;
      poseActor(a, ratio, height, p);
    }
    illuminate(target);
    const hz = Math.min(width >= 30 ? 12 : Infinity, quality.shadowRate);
    gl.shadowMap.needsUpdate =
      time - lastShadow >= 1 / hz - 1e-6 ||
      time < lastShadow ||
      Math.abs(d - shadowSpan) > 0.15 ||
      sun.target.position.distanceToSquared(target) > 0.35;
    if (gl.shadowMap.needsUpdate) {
      lastShadow = time;
      shadowSpan = d;
      sun.target.position.copy(target);
      sun.position.copy(target).add(new V(21, 23, -19));
      const sc = sun.shadow.camera;
      sc.left = sc.bottom = -d;
      sc.right = sc.top = d;
      sc.updateProjectionMatrix();
    }
    ring(actors.get(selected), width / w);
    settle(time);
    fragments.draw(time);
    particles.draw(gl, time, far);

    for (const light of bounce) light.intensity = light.userData.score = 0;
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i],
        g = e.g;
      const elapsed = time - e.birth;
      const f = elapsed / e.life;
      if (f >= 1) {
        remove(e);
        embers.splice(i, 1);
        continue;
      }
      g.material.opacity = (1 - f) * (e.beam ? 0.96 : 0.91);
      if (e.path) continue;
      if (e.beam) {
        const p = e.pulse ? e.a : e.a.clone().lerp(e.b, f),
          q = e.pulse ? e.b : e.a.clone().lerp(e.b, Math.min(1, f + 0.55));
        g.position.lerpVectors(p, q, 0.5);
        g.scale.set(e.size, p.distanceTo(q), e.size);
      } else {
        g.scale.setScalar(e.size * (1 - f * 0.37));
        g.position.copy(e.origin).addScaledVector(e.v, elapsed);
        g.position.y -= 1.35 * elapsed * elapsed;
        if (e.energy > 0) {
          const light = bounce[0].userData.score < bounce[1].userData.score ? bounce[0] : bounce[1];
          const intensity = e.energy * (1 - f) ** 2;
          const score = intensity / (1 + g.position.distanceToSquared(target) / 35);
          if (score > light.userData.score) {
            light.userData.score = score;
            light.color.copy(g.material.color);
            light.intensity = intensity;
            light.position.copy(g.position);
            light.position.y += 0.31;
          }
        }
      }
    }
    gl.render(scene, cam);
  }
  function project(x, y, h = 0) {
    const v = new V(x, h, y).project(cam);
    return [((v.x + 1) * screenWidth) / 2, ((1 - v.y) * screenHeight) / 2];
  }
  // Orthographic rays are parallel. Intersect the four image corners with
  // the ground plane so that the map follows the camera during a haul.
  function footprint() {
    const dir = cam.getWorldDirection(new V());
    return [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([x, y]) => {
      const v = new V(x, y, 0).unproject(cam);
      v.addScaledVector(dir, -v.y / dir.y);
      return [v.x, v.z];
    });
  }
  // Use the rendered pose between simulation steps, including local avoidance.
  function trackingPoint(id, ratio) {
    const a = actors.get(id);
    if (!a) return;
    const { x, z } = sampleMotion(a.motion, ratio);
    return { x, y: z };
  }
  function actorPoint(id) {
    const p = actors.get(id)?.root.position;
    return p && project(p.x, p.z, p.y + 0.04);
  }
  const groundPoint = (x, y) => project(x, y, height(x, y) + 0.04);
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new V(
      (2 * (clientX - rect.left)) / rect.width - 1,
      1 - (2 * (clientY - rect.top)) / rect.height,
      0,
    );
    const origin = ndc.unproject(cam),
      dir = cam.getWorldDirection(new V());
    const p = origin.clone();
    for (let i = 0; i < 5; i++) {
      const at = (height(p.x, p.z) - origin.y) / dir.y;
      p.copy(origin).addScaledVector(dir, at);
    }
    const x = Math.round(p.x),
      y = Math.round(p.z);
    return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
  }
  function orientation() {
    const dir = cam.getWorldDirection(new V());
    return { yaw: Math.atan2(-dir.x, -dir.z), pitch: Math.asin(-dir.y) };
  }
  // Only currently presented actors are eligible. At low zoom give a
  // tiny silhouette a few extra pixels, but always prefer a real hit.
  function hit(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    const x = clientX - box.left,
      y = clientY - box.top;
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((2 * x) / box.width - 1, 1 - (2 * y) / box.height), cam);
    const reach = (cam.right - cam.left) / box.width;
    let picked = null,
      nearest = Infinity,
      fallback = null,
      pad = 10;
    for (const [id, a] of actors) {
      const [px, py] = actorPoint(id);
      const dist = Math.hypot(px - x, py - y);
      if (dist < pad) {
        fallback = id;
        pad = dist;
      }
      if (dist * reach > 4.5) continue;
      const h = nearestHit(a.body, ray);
      if (h && h.distance < nearest) {
        picked = id;
        nearest = h.distance;
      }
    }
    return picked ?? fallback;
  }
  function specimen(u) {
    const a = actor(u, hasDetail(u.kind) || special(u));
    a.root.removeFromParent();
    if (a.spill) a.body.add(a.spill);
    const flat = () => 0;
    const still = advanceMotion(null, u, 0);
    const pose = (seconds) => {
      a.motion = { ...still, tick: seconds * HZ };
      poseActor(a, 0, flat);
    };
    pose(0);
    return { object: a.root, pose, release: () => removeActor(a) };
  }
  function trajectory(id, tick) {
    const mark = barrages.get(id + '/' + tick);
    if (!mark) return null;
    const { v0, v1, v2 } = mark.path;
    return [v0, v1, v2].map((v) => project(v.x, v.z, v.y));
  }
  return {
    quality,
    present,
    draw,
    reset,
    project,
    footprint,
    actorPoint,
    groundPoint,
    specimen,
    pick,
    trajectory,
    orientation,
    hit,
    highlightSight,
    trackingPoint,
  };
}
