import { flying, radius } from '../roster.js';
import { factoryFloor, emptyFloor } from './line.js';
import { flightHeight } from './footprint.js';
import { specimen as exhibit } from './expedition/demo.js';
import { models, releaseActor } from './actors.js';
import { nearestHit, preparePicking } from './picking.js';
import { quality as renderQuality, shadowClock } from './quality.js';
import { sightLayer } from './cast/sight.js';
import { selectionRing } from './cast/ring.js';
import { special } from './expedition/rig.js';
import { HZ, W, H } from '../engine.js';
import { crown, ramStroke } from '../art/source/truck.js';
import { advanceMotion, clamp, sampleFormation, sampleMotion, ease, arc } from './kinematics.js';
import { poseActor, muzzle } from './pose.js';
import { ordnance } from './ordnance.js';
import { munition, heavyShot, barrage } from './weapon.js';
import { weathering, debris, impact, contact, strike, weldSite, barragePath, arcs } from './damage.js';
import { wreck } from './wreck.js';
import { weather } from './weather.js';
import { plumes } from './plumes.js';
import { atmosphere, hasDetail } from './pbr.js';
import * as T from 'three';
import { materials, rng } from './geometry.js';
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
export function renderer(canvas, land, setup, homes) {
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
    { height, ore, printMap, ground, flecks } = terrain(scene, land, mat, air, setup?.factions, homes);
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
  const modelsOfMatch = models(mat),
    actors = new Map(),
    barrages = new Map(),
    inFlight = new Map(),
    embers = [];
  const rounds = ordnance(scene);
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
      if (!spill || !root.visible || !body.visible) continue;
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
  function actor(u, high, exhibit = false) {
    const actor = modelsOfMatch.create(u, high, exhibit);
    const { body, scale, root, custom, lights } = actor;
    const k = u.kind;
    const footSize = {
      hq: 5.49,
      factory: 4.5,
      turret: 1.51,
      truck: 1.55,
      tank: 1.93,
      guard: 0.91,
    }[k];
    if (footSize || (custom && !flying(k))) {
      const sh = new T.Mesh(foot, shadow);
      sh.position.y = 0.043;
      // Match the tile-space footprint even for a lightweight distant
      // mesh. The same wheelbase casts the same contact shadow at both LODs.
      sh.userData.diameter = radius[k] && !exhibit ? radius[k] * 2.55 : (footSize ?? 1.556) * scale;
      sh.scale.setScalar(sh.userData.diameter);
      actor.contactShadow = sh;
      root.add(sh);
    }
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
      if (flying(k)) light(0x4cafff, 0.75, 0, 0.002, -0.47);
      if (k === 'truck' || k === 'tank')
        for (let s of [-1, 1])
          if (high && k === 'truck') light(0xffc274, 0.183, s * 0.218, 0.593, 0.531);
          else if (high) light(0xffb458, 0.14, s * 0.206, 0.162, 0.919);
          else light(0xffbe70, 0.34, s * 0.211, 0.29, k === 'tank' ? 0.71 : 0.632);
    }
    scene.add(root);
    actor.spill = spill;
    return actor;
  }
  // Compile the shared material variants before the simulation clock
  // starts. Only prepare the two public rosters, independent of orders.
  function prepare(catalog) {
    const previews = new T.Group();
    const coats = new Set();
    for (const [team, faction] of (setup?.factions ?? ['human', 'human']).entries()) {
      for (const kind of Object.keys(catalog[faction])) {
        for (const high of [false, true]) {
          const unit = { team, faction, kind, face: 0 };
          const template = modelsOfMatch.prepare(unit, high);
          previews.add(template);
          if (high) preparePicking(template);
          // Keep one compiled damage variant per shader family. Otherwise
          // hitting a skinned soldier or a tank with morphing tracks for
          // the first time stalls playback to link a new shader.
          const family = special(unit)
            ? 'expedition'
            : !high
              ? 'far'
              : kind === 'guard' || kind === 'tank'
                ? kind
                : 'rigid';
          if (!coats.has(family)) {
            coats.add(family);
            const primer = modelsOfMatch.create(unit, high);
            weathering(primer.body);
            previews.add(primer.body);
          }
        }
      }
    }
    // A compile alone leaves the first upload of indexed buffers, skin
    // and track morph textures on the frame where a unit first arrives.
    // Keep the real lights, fog and output colour space, but rasterise at
    // postage-stamp resolution under the loading screen. The simulation
    // hasn't started and no actors, orders or positions have been read.
    const original = gl.getViewport(new T.Vector4());
    const lens = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 24);
    lens.position.set(0, 1, 9);
    scene.add(previews);
    gl.setViewport(0, 0, 2, 2);
    gl.render(scene, lens);
    gl.setViewport(original);
    previews.removeFromParent();
    previews.clear();
    rounds.reset();
  }
  // Projectiles keep their original release point. Only the live
  // discharge and bore light follow the moving, recoiling mount.
  function socket(shot) {
    const actor = actors.get(shot.source);
    return actor?.root.visible && actor.motion.shot === shot ? muzzle(actor) : null;
  }
  function spark(v, size, tint, life, drift, energy = 0, mount = null) {
    const g = glow(tint, size, ...v.toArray());
    scene.add(g);
    embers.push({ g, life, origin: v.clone(), v: drift, birth, size, energy, mount });
  }
  function launch(shot, actor) {
    // Capture the animated joint, including suspension, traverse and the
    // active feed. Its world position must stay fixed after the vehicle moves.
    poseActor(actor, 0, height);
    const a = muzzle(actor);
    if (!a) return;
    const { k, team } = shot;
    const b = contact(shot, height);
    const path = arcs(shot) ? barragePath(shot, a, b) : null;
    const jump =
      shot.bounce &&
      contact(
        { ...shot, kind: shot.bounce.kind, x: shot.bx, y: shot.by, bx: shot.bounce.x, by: shot.bounce.y },
        height,
      );
    inFlight.set(shot.source, { a, b, path, jump });
    if (barrage(k)) barrages.set(shot.source + '/' + shot.hitTick, { tick: shot.hitTick, path });
    const type = munition(shot);
    rounds.emit(shot, a, b, path, birth, jump);
    if (type === 'shear' || type === 'grind') return;
    if (type === 'snap') {
      spark(a, 0.54, 0x95f7d4, 0.156, new V(), 0.57);
      return;
    }
    const big = heavyShot(k);
    if (shot.faction === 'shell') {
      spark(a, big ? 0.39 : 0.18, 0xbdb554, 0.13, new V(), 0.19, shot);
      return;
    }
    const optical = type === 'pulse';
    const tint = optical ? [0xff5342, 0x9adeff, 0xc2a8e9][team] : 0xffac54;
    spark(a, big ? 0.83 : 0.35, tint, 0.113, new V(), big ? 1.66 : 0.27, shot);
    if (!optical && (big || type === 'flak')) particles.fire(a, path?.v1 ?? b);
  }
  function arrive(shot, victim) {
    const { x, y, bx, by, k, team } = shot;
    const flight = inFlight.get(shot.source);
    inFlight.delete(shot.source);
    // A perspective change can put the cursor in the middle of a flight.
    // Only the impact is then known. Never invent a second muzzle flash.
    const b = flight?.b ?? contact(shot, height);
    const from = flight?.path?.v1 ?? flight?.a ?? new V(x, height(x, y) + 0.42, y);
    if (victim) strike(victim, shot, from, b);
    if (flight?.jump && shot.bounce) {
      const other = actors.get(shot.bounce.target);
      if (other) {
        poseActor(other, 0, height);
        strike(other, shot, b, flight.jump);
      }
      spark(flight.jump, 0.43, 0xc6c1ff, 0.173, new V(0, 0.113, 0), 0.56);
    }
    const type = munition(shot),
      big = heavyShot(k);
    if (type === 'shear' || type === 'grind') {
      spark(b, 0.35, 0xffdd97, 0.125, new V(0, 0.18, 0), 0.47);
      fragments.burst(b, Math.atan2(x - bx, y - by), 5, 0.31, 0);
      return;
    }
    if (type === 'snap') {
      spark(b, 0.635, 0xdafff1, 0.177, new V(0, 0.16, 0), 0.87);
      fragments.burst(b, Math.atan2(x - bx, y - by), 8, 0.52, 0);
      particles.hit(b.x, b.z);
      return;
    }
    if (shot.faction === 'shell') {
      spark(b, big ? 0.67 : 0.24, 0xcee274, 0.315, new V(0, 0.067, 0), 0.26);
      if (k === 8) particles.hit(b.x, b.z);
      return;
    }
    const tint = type === 'pulse' ? [0xff5342, 0x9adeff, 0xc2a8e9][team] : 0xff9e48;
    spark(b, big ? 1.16 : 0.5, tint, 0.255, new V(0, 0.24, 0), big ? 2.7 : 0.56);
    fragments.burst(b, Math.atan2(x - bx, y - by), big ? 12 : 4, big ? 0.91 : 0.57, big ? 2 : 0);
    if (big) particles.hit(b.x, b.z);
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
  }
  const updateShadow = shadowClock();
  let shadowSpan = 0;
  let screenWidth = 1,
    screenHeight = 1;
  const cameraSpace = new V();
  scene.fog = new T.Fog(0x8594aa, 49, 73);
  gl.shadowMap.autoUpdate = false;
  function removeActor(a) {
    emptyFloor(a);
    releaseActor(a);
  }
  function reset() {
    for (const a of actors.values()) removeActor(a);
    actors.clear();
    barrages.clear();
    inFlight.clear();
    for (const w of wrecks) removeActor(w.actor);
    wrecks.clear();
    fragments.clear();
    rounds.reset();
    particles.clear();
    random = rng(58);
    shadowSpan = 0;
    embers.forEach(remove);
    embers.length = 0;
  }
  function atDetail(u, width) {
    const old = actors.get(u.id);
    const high =
      (special(u) || hasDetail(u.kind)) &&
      width < (quality.economical ? (old?.high ? 30 : 27) : old?.high ? 39 : 35);
    if (old?.high === high && old.motion.u.kind === u.kind) return old;
    const a = actor(u, high);
    if (old) {
      if (old.motion.u.kind === u.kind) {
        a.motion = old.motion;
        a.stamp = old.stamp;
        a.marks = old.marks;
      }
      removeActor(old);
      shadowSpan = 0;
    }
    actors.set(u.id, a);
    return a;
  }
  const feeds = new Map();
  function present(frame, { cues, paths, repairs, departures }, width, events) {
    feeds.clear();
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
      // Only a real disembarkation emerges from a closing mantle. A paid
      // pilot is already full size on the ramp, as is a newly seen scout.
      if (u.kind === 'pilot' && a.motion.prior === u && !a.motion.hatch) {
        const hull = units.find((v) => v.vacant && v.sources?.[0] === u.id);
        if (hull) a.motion.hatch = { x: hull.x, y: hull.y, time: tick / HZ };
      }
      if (u.kind === 'factory' || u.kind === 'hq') a.motion.departure = departures?.get(u.id);
      if (u.kind === 'truck' && u.link && u.link === u.sources[0]) {
        if (!feeds.has(u.link)) feeds.set(u.link, []);
        feeds.get(u.link).push(u);
      }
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
      for (const [id, cue] of cues) {
        if (cue.tick === tick && actors.has(id)) launch(cue, actors.get(id));
      }
      for (const shot of shots) {
        const victim = actors.get(shot.target);
        if (victim) poseActor(victim, 0, height);
        arrive(shot, victim);
      }
    }
    for (const [id, a] of actors) {
      if (alive.has(id)) continue;
      actors.delete(id);
      emptyFloor(a);
      if (
        restricted ||
        !events ||
        (frame.active?.[a.motion.u.team] === false && !shots.some((s) => s.target === id)) ||
        (a.motion.u.kind === 'pilot' && units.some((u) => u.boarded === id))
      ) {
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
          particles.drive(x, z, Math.atan2(z - prev.z, x - prev.x), k === 'tank', step, a.scale);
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
  function draw(tick, ratio, tail, focus, width, selected, stamp) {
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
    const samples = sampleFormation(actors.values(), ratio, tail, land);
    for (const current of actors.values()) {
      const u = current.motion.u;
      const p = samples.get(u.id);
      // Always simulate the whole formation. Only pose and submit rigs that
      // can contribute pixels or shadows, leaving room for tall structures.
      cameraSpace.set(p.x, 0.9, p.z).applyMatrix4(cam.matrixWorldInverse);
      const pad = u.kind === 'hq' || u.kind === 'factory' ? 5.5 : 2.9;
      if (Math.abs(cameraSpace.x) > half + pad || Math.abs(cameraSpace.y) > vertical + pad) {
        current.root.visible = false;
        current.root.position.set(p.x, flying(u.kind) ? flightHeight(time) : height(p.x, p.z), p.z);
        continue;
      }
      const a = atDetail(u, width);
      a.root.visible = true;
      const builder = u.builder && samples.get(u.builder);
      a.builder = builder ? { x: builder.x, y: builder.z, ground: height(builder.x, builder.z) } : null;
      poseActor(a, ratio, height, p);
      if (u.kind === 'factory' || u.kind === 'hq')
        factoryFloor(a, modelsOfMatch, ratio, height, feeds.get(u.id));
    }
    illuminate(target);
    const hz = Math.min(width >= 30 ? 12 : Infinity, quality.shadowRate);
    gl.shadowMap.needsUpdate = updateShadow(
      time,
      stamp,
      hz,
      Math.abs(d - shadowSpan) > 0.15 || sun.target.position.distanceToSquared(target) > 0.35,
    );
    if (gl.shadowMap.needsUpdate) {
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
    rounds.draw(time, socket);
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
      g.material.opacity = (1 - f) * 0.91;
      g.scale.setScalar(e.size * (1 - f * 0.37));
      if (e.mount) g.position.copy(socket(e.mount) ?? e.origin);
      else {
        g.position.copy(e.origin).addScaledVector(e.v, elapsed);
        g.position.y -= 1.35 * elapsed * elapsed;
      }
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
      const h = nearestHit(a.site?.root ?? a.body, ray);
      if (h && h.distance < nearest) {
        picked = id;
        nearest = h.distance;
      }
    }
    return picked ?? fallback;
  }
  function specimen(u) {
    const a = actor(u, hasDetail(u.kind) || special(u), true);
    a.root.removeFromParent();
    if (a.spill) a.body.add(a.spill);
    return exhibit(a, u, removeActor, modelsOfMatch);
  }
  function trajectory(id, tick) {
    const mark = barrages.get(id + '/' + tick);
    if (!mark) return null;
    const { v0, v1, v2 } = mark.path;
    return [v0, v1, v2].map((v) => project(v.x, v.z, v.y));
  }
  return {
    quality,
    prepare,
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
