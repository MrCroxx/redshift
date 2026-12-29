import { flying, kinds, airfield } from '../roster.js';
import { heavyShot, barrage, melee } from './weapon.js';
import { flightHeight } from './footprint.js';
import { nearestHit } from './picking.js';
import * as T from 'three';
import { HZ } from '../engine.js';
import { clamp, ease } from './kinematics.js';
import { rng } from './geometry.js';

// Aim at the near face of the target. A round hitting the roof of the
// factory or an airborne scout should not end beneath it at ground level.
const profiles = {
  picket: [0.11, 0],
  falcon: [0.13, 0],
  condor: [0.22, 0],
  manta: [0.13, 0],
  wasp: [0.168, 0],
  medusa: [0.32, 0],
  iris: [0.106, 0],
  razor: [0.099, 0],
  eclipse: [0.152, 0],
  marksman: [0.094, 0.367],
  ram: [0.286, 0.258],
  tender: [0.273, 0.245],
  howler: [0.25, 0.36],
  leech: [0.129, 0.189],
  slug: [0.176, 0.313],
  aegis: [0.333, 0.264],
  geyser: [0.25, 0.337],
  dart: [0.082, 0.157],
  fuse: [0.128, 0.282],
  weaver: [0.095, 0.351],
  obelisk: [0.137, 0.476],
  hangar: [0.998, 0.605],
  roost: [0.84, 0.605],
  gantry: [0.55, 0.549],
  spectrum: [0.154, 0.567],
  hollow: [0.256, 0.442],
  tripod: [0.154, 0.535],
  flakpost: [0.211, 0.316],
  anemone: [0.216, 0.34],
  halo: [0.135, 0.522],
  depot: [0.279, 0.368],
  mantle: [0.288, 0.302],
  veil: [0.129, 0.413],
  works: [0.265, 0.332],
  vent: [0.232, 0.382],
  matrix: [0.155, 0.435],
  armory: [0.304, 0.421],
  mortar: [0.204, 0.332],
  gunship: [0.171, 0],
  spire: [0.27, 0.476],
  urchin: [0.236, 0.211],
  borer: [0.276, 0.229],
  ring: [0.116, 0.601],
  kite: [0.079, 0],
  driver: [0.149, 0.412],
  tank: [0.282, 0.25],
  outrider: [0.191, 0.21],
  breaker: [0.287, 0.291],
  skitter: [0.155, 0.157],
  spitter: [0.241, 0.34],
  needle: [0.089, 0.332],
  arc: [0.137, 0.363],
  bastion: [0.236, 0.375],
  snare: [0.21, 0.368],
  lens: [0.122, 0.605],
  lab: [0.221, 0.51],
  truck: [0.278, 0.23],
  guard: [0.1, 0.313],
  turret: [0.19, 0.45],
  hq: [0.788, 0.873],
  factory: [0.865, 0.65],
  drone: [0.16, 0],
  listener: [0.22, 0.26],
  flak: [0.275, 0.337],
  augur: [0.22, 0.28],
  bulwark: [0.34, 0.395],
  fan: [0.15, 0.48],
  lance: [0.144, 0.34],
  warden: [0.216, 0.32],
  microphone: [0.22, 0.63],
  well: [0.29, 0.36],
  reef: [0.31, 0.39],
  jammer: [0.24, 0.57],
  beacon: [0.09, 0.44],
  prism: [0.21, 0.72],
};
// Use the same world-space parabola for the 3D afterglow, the incoming
// direction of the armour strike and the spectator's terrain diagram.
export const arcs = (s) =>
  barrage(s.k) || (s.faction === 'shell' && !melee(s.k) && !['wasp', 'anemone'].includes(kinds[s.k]));
const rise = (s) => {
  const distance = Math.hypot(s.bx - s.x, s.by - s.y);
  return barrage(s.k)
    ? Math.max(2.025, 0.42 * (distance - 0.68))
    : Math.min(1.04, distance * (s.k === 26 ? 0.209 : s.k === 6 ? 0.175 : 0.074));
};
export function barragePath(shot, a, b) {
  const control = a.clone().lerp(b, 0.5);
  control.y += 2 * rise(shot);
  return new T.QuadraticBezierCurve3(a, control, b);
}
// The launch tangent intersects the vertical through the impact point at
// four times the mid-span lift. This also holds on unequal ground heights.
export function aimPoint(shot, height) {
  const v = contact(shot, height);
  if (arcs(shot)) v.y += 4 * rise(shot);
  return v;
}
export function contact(shot, height) {
  const { x, y, bx, by, kind, hitTick: tick = shot.tick } = shot;
  const [radius, elevation] = profiles[kind] || [0, 0.32];
  const distance = Math.hypot(x - bx, y - by);
  const inset = barrage(shot.k)
    ? 0
    : melee(shot.k) && (kind === 'hq' || kind === 'factory' || airfield(kind))
      ? 1.21 / Math.max(1.21, Math.abs(x - bx), Math.abs(y - by))
      : Math.min(radius, Math.max(0, distance - (melee(shot.k) ? 0.6 : shot.k >= 6 ? 1.12 : 0.44))) /
        (distance || 1);
  const h = flying(kind) ? flightHeight(tick / HZ) : height(bx, by) + elevation;
  // Different emitters address different plates on the same vehicle.
  // The offset is part of the aim solution as well as the visible strike.
  const offset = kind === 'tank' && shot.source ? Math.sin(shot.source * 47 + tick * 1.23) * 0.16 : 0;
  const side = offset / (distance || 1);
  return new T.Vector3(
    bx + (x - bx) * inset + (y - by) * side,
    h + offset * 0.27,
    by + (y - by) * inset - (x - bx) * side,
  );
}

// Resolve all simultaneous impulses, including a siege blast near a
// different unit. A fatal shot has no survivor in the new frame.
export function impact(before, u, shots, tick) {
  if (!before || (u && u.hp >= before.hp && !(u.down && !before.down))) return;
  const force = !u || (u.down && !before.down) ? 1.85 : clamp((before.hp - u.hp) / 29, 0.32, 1.56);
  let dx = 0,
    dz = 0;
  for (const shot of shots) {
    const direct = shot.target === before.id;
    const x = before.x - (direct ? shot.x : shot.bx);
    const z = before.y - (direct ? shot.y : shot.by);
    const range = Math.hypot(x, z);
    const siege = shot.k === 8;
    // The replay copies the public blast profile from the actual shooter.
    // Chain attacks have a named second victim, never a disk of victims.
    const blast = shot.burst;
    const jump = shot.bounce?.target === before.id;
    const radial = blast && (blast.friendlyFire || shot.team !== before.team);
    const splash = siege ? 1.8 : radial ? blast.range : 0;
    if (!direct && !jump && (flying(before.kind) || range >= splash)) continue;
    const weight =
      (!direct
        ? siege
          ? 25
          : (blast?.damage ?? 10)
        : siege
          ? 56
          : heavyShot(shot.k)
            ? 34
            : shot.k === 3
              ? 16
              : 8) / (range || 1);
    dx += x * weight;
    dz += z * weight;
  }
  return {
    tick,
    force,
    angle: Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : Math.PI / 2 - before.face,
  };
}

// Only intersect the intended target, never blockers or friendly units.
// A scar is stored on the struck rigid part, so it follows that exact
// piece even when it is torn off the vehicle or the LOD changes.
const ray = new T.Raycaster();
function surface(body, from, to) {
  body.updateWorldMatrix(true, true);
  ray.set(from, to.clone().sub(from).normalize());
  ray.far = from.distanceTo(to) + 0.97;
  return nearestHit(body, ray, (m) => Array.isArray(m.material) || m.material.isMeshStandardMaterial);
}
export function weldSite(body, truck, job, time) {
  const dir = Math.atan2(job.x - truck.x, job.y - truck.y);
  const sweep = Math.sin(time * 4.8) * 0.11;
  const center = new T.Vector3(
    job.x - 0.226 * Math.sin(dir) + sweep * Math.cos(dir),
    body.parent.position.y,
    job.y - 0.226 * Math.cos(dir) - sweep * Math.sin(dir),
  );
  const above = center.clone();
  above.y += 1.75;
  const hit = surface(body, above, center);
  center.y = hit ? hit.point.y + 0.021 : center.y + 0.413;
  return center;
}
export function strike(actor, shot, from, to) {
  const { motion, site } = actor;
  const body = site?.root ?? actor.body;
  let part = body;
  if (site || actor.custom || motion.u.kind === 'tank' || motion.u.kind === 'truck') {
    // A partly laid deck can be well below the finished roof. A strike
    // caught by the rig follows that part, never the hidden final hull.
    if (site) to.y = Math.min(to.y, actor.root.position.y + 0.119 + site.progress * 0.72);
    const hit = surface(body, from, to);
    if (hit) {
      to.copy(hit.point);
      part = hit.object;
    }
  }
  const marks = (actor.marks ??= []);
  marks.unshift({
    site: !!site,
    mount: part === body ? '' : part.name,
    local: part.worldToLocal(to.clone()),
    radius: shot.k === 8 ? 0.39 : heavyShot(shot.k) || shot.k === 11 ? 0.31 : 0.15,
    tick: shot.tick,
  });
  if (marks.length > 3) marks.pop();
  return to;
}

// Only damaged actors need private uniforms. Materials and attributes are
// shared by the different parts of one actor. The hottest edge fades back
// to metal and soot. Keep the team lacquer legible on damaged vehicles.
export function weathering(body) {
  const state = new T.Vector4(),
    spots = Array.from({ length: 3 }, () => new T.Vector4(0, 0, 0, 0)),
    heat = new T.Vector3(),
    world = new T.Vector3();
  const mounts = new Map([['', body]]);
  body.traverse((m) => {
    if (m.name) mounts.set(m.name, m);
  });
  const copies = new Map();
  function coat(source) {
    if (!source.isMeshStandardMaterial) return source;
    if (copies.has(source)) return copies.get(source);
    const m = source.clone();
    m.customProgramCacheKey = () => source.customProgramCacheKey() + '/battle';
    m.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      shader.uniforms.wounds = { value: spots };
      shader.uniforms.heat = { value: heat };
      shader.uniforms.damage = { value: state };
      shader.vertexShader =
        'varying vec3 panelPos, hitPos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\npanelPos=position; hitPos=(modelMatrix*vec4(transformed,1.)).xyz;',
        );
      shader.fragmentShader =
        'varying vec3 panelPos, hitPos; uniform vec4 wounds[3], damage; uniform vec3 heat;\n' +
        shader.fragmentShader
          .replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.-damage.y;',
          )
          .replace(
            '#include <opaque_fragment>',
            `
          vec3 p=panelPos*vec3(23.,36.,21.);
          float chip=fract(52.982*fract(dot(floor(p*6.),vec3(.06711,.00584,.03642))));
          float scaleDamage=.53+.19*sin(p.y+sin(p.z))+.15*cos(p.x-p.z)+.27*(chip-.5);
          float soot=0., rim=0., hot=0.;
          for(int i=0;i<3;i++){
            vec4 scar=wounds[i];
            if (scar.w<=0.) continue;
            float r=distance(hitPos,scar.xyz)/scar.w+.19*(scaleDamage-.5);
            float groove=1.-smoothstep(.04,.23,r);
            float edge=1.-smoothstep(.02,.085,abs(r-.32));
            soot=max(soot,1.-smoothstep(.18,.88,r));
            rim=max(rim,edge);
            hot=max(hot,heat[i]*(groove*.22+edge*(.33+.8*chip)));
          }
          soot=clamp(soot+damage.x*.68*(1.12-scaleDamage),0.,.95);
          outgoingLight*=mix(vec3(1.),vec3(.113,.088,.074),soot)*(1.-damage.z*.29);
          outgoingLight+=vec3(.106,.101,.097)*rim*(.12+.55*chip);
          outgoingLight+=vec3(3.2,.46,.032)*hot+vec3(1.4,.95,.28)*hot*hot;
          if (damage.w>0. && chip<damage.w) discard;
          #include <opaque_fragment>
          `,
          );
    };
    copies.set(source, m);
    return m;
  }
  body.traverse((part) => {
    if (!part.isMesh) return;
    part.material = Array.isArray(part.material) ? part.material.map(coat) : coat(part.material);
  });
  return {
    update(marks, time, severity, down, fade = 0, outage = down) {
      for (let i = 0; i < spots.length; i++) {
        const mark = marks?.[i];
        if (!mark) {
          spots[i].w = 0;
          continue;
        }
        const mount = mounts.get(mark.mount) || mounts.get('Turret') || body;
        mount.localToWorld(world.copy(mark.local));
        spots[i].set(world.x, world.y, world.z, mark.radius);
        const age = Math.max(0, time - mark.tick / HZ);
        heat.setComponent(i, Math.exp(-age * 6.1) + 0.09 * Math.exp(-age * 2.1));
      }
      state.set(severity, outage, down, fade);
    },
    dispose() {
      for (const m of copies.values()) m.dispose();
    },
  };
}

// Fast incandescent streaks and larger tumbling plates share two fixed
// instance buffers. A fragment gets one low bounce, then settles in the ash.
export function debris(scene, height, clock = () => 0) {
  const streaks = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    512,
  );
  // A torn edge and a crease through the sheet catch the light as the
  // shards spin. Keep the underside flat so they settle on the terrain.
  const plate = new T.BoxGeometry(2.27, 0.69, 1.63, 3, 1, 2);
  const vertices = plate.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i);
    vertices.setXYZ(
      i,
      x + 0.29 * z - (x > 1 && z === 0 ? 0.42 : 0),
      vertices.getY(i) + Math.max(0, x - 0.26) * 0.53,
      z * (0.94 - x * 0.4),
    );
  }
  plate.computeVertexNormals();
  const plates = new T.InstancedMesh(
    plate,
    new T.MeshStandardMaterial({ metalness: 0.58, roughness: 0.76, flatShading: true }),
    144,
  );
  for (const mesh of [streaks, plates]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
  }
  const list = [],
    matrix = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    direction = new T.Vector3(),
    tint = new T.Color();
  function burst(origin, angle, count, power = 1, fragments = 0) {
    const birth = clock();
    const random = rng(Math.round(birth * 19087 + angle * 487 + origin.x * 331 + origin.z * 661));
    for (let i = -fragments; i < count; i++) {
      const plate = i < 0;
      const dir = angle + (random() - 0.5) * (plate ? 6.28 : 3.4);
      const speed = (plate ? 0.39 + random() * 1.84 : 1.35 + random() * 4.92) * power;
      const size = (plate ? 0.035 + random() * 0.103 : 0.006 + random() * 0.015) * power;
      const p = {
        birth,
        plate,
        size,
        life: plate ? 1.87 + random() * 1.63 : 0.165 + random() * 0.34,
        origin,
        velocity: new T.Vector3(
          Math.sin(dir) * speed,
          (0.6 + random() * (plate ? 2.7 : 3.25)) * power,
          Math.cos(dir) * speed,
        ),
        spin: (random() - 0.5) * 24,
        phase: random() * 6.28,
      };
      // Solve once, including the elevation at the expected landing site.
      // Ages can then be sampled directly without Euler drift at low FPS.
      const v = p.velocity;
      p.landing = 0;
      for (let j = 0; j < 2; j++) {
        const ground = height(origin.x + v.x * p.landing, origin.z + v.z * p.landing);
        p.landing = (v.y + Math.sqrt(v.y ** 2 + 22 * Math.max(0, origin.y - ground))) / 11;
      }
      if (list.length >= 656) list.shift();
      list.push(p);
    }
  }
  return {
    burst,
    clear() {
      list.length = streaks.count = plates.count = 0;
    },
    draw(time) {
      streaks.count = plates.count = 0;
      let keep = 0;
      for (const p of list) {
        const { velocity: v, origin, landing, plate, size } = p;
        const age = time - p.birth;
        if (age >= p.life) continue;
        list[keep++] = p;
        const mesh = plate ? plates : streaks;
        if (mesh.count === mesh.instanceMatrix.count) continue;
        const f = age / p.life;
        const t = Math.min(age, landing);
        const after = clamp(age - landing, 0, 0.17);
        const pos = matrix.position.copy(origin).addScaledVector(v, t + after * 0.42);
        const floor = height(pos.x, pos.z) + size * (plate ? 0.11 : 0.42);
        pos.y =
          t < landing
            ? Math.max(floor, origin.y + v.y * t - 5.5 * t * t)
            : floor + 5.5 * after * (0.17 - after);
        if (plate) {
          const a = (t + after * 0.38) * p.spin;
          const rest = ease(after / 0.17);
          const flat = (r) => r + (Math.round(r / Math.PI) * Math.PI - r) * rest;
          matrix.rotation.set(flat(a), p.phase + a * 0.45, flat(a * 0.7), 'YXZ');
          const r = size * ease(age / 0.058) * (1 - ease((f - 0.81) / 0.19));
          matrix.scale.set(r, r * 0.27, r * 0.67);
          const glow = Math.exp(-age * 5.7);
          tint.setRGB(0.071 + glow, 0.062 + glow * 0.27, 0.066 + glow * 0.021);
        } else {
          direction.copy(v);
          direction.y -= 11 * t;
          matrix.quaternion.setFromUnitVectors(up, direction.normalize());
          const w = size * (1 - f * f);
          matrix.scale.set(w, w + v.length() * 0.037 * (1 - f), w);
          tint.setRGB(1.9, 0.19 + 0.73 * (1 - f) ** 3, 0.038 + 0.29 * (1 - f) ** 6).multiplyScalar(1 - f);
        }
        matrix.updateMatrix();
        mesh.setMatrixAt(mesh.count, matrix.matrix);
        mesh.setColorAt(mesh.count++, tint);
      }
      list.length = keep;
      for (const m of [streaks, plates]) {
        if (!m.count) continue;
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      }
    },
  };
}
