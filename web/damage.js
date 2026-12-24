import * as T from 'three';
import { clamp, ease } from './kinematics.js';
import { rng } from './geometry.js';

// Aim at the near face of the target. A round hitting the roof of the
// factory or an airborne scout should not end beneath it at ground level.
const profiles = {
  tank: [0.42, 0.41],
  truck: [0.36, 0.36],
  guard: [0.15, 0.29],
  turret: [0.28, 0.69],
  hq: [1.21, 1.17],
  factory: [1.08, 0.81],
  mine: [0.95, 0.74],
  drone: [0.16, 0],
};
export function contact(shot, height) {
  const { x, y, bx, by, kind, tick } = shot;
  const [radius, elevation] = profiles[kind] || [0, 0.32];
  const distance = Math.hypot(x - bx, y - by);
  const inset = Math.min(radius, Math.max(0, distance - (shot.k >= 6 ? 1.12 : 0.44))) / (distance || 1);
  const h = kind === 'drone' ? 1.695 + 0.097 * Math.sin(tick * 0.37) : height(bx, by) + elevation;
  return new T.Vector3(bx + (x - bx) * inset, h, by + (y - by) * inset);
}

export function impact(before, u, shot, tick, height) {
  if (!before || !u || (u.hp >= before.hp && !(u.down && !before.down))) return;
  const force = u.down && !before.down ? 1.85 : clamp((before.hp - u.hp) / 29, 0.32, 1.56);
  return {
    tick,
    force,
    angle: shot ? Math.atan2(shot.bx - shot.x, shot.by - shot.y) : Math.PI / 2 - u.face,
    point: shot ? contact(shot, height) : new T.Vector3(u.x, height(u.x, u.y) + 0.38, u.y),
  };
}

// Only damaged actors need private uniforms. Materials and attributes are
// shared by the different parts of one actor. The impact follows its hull,
// while the grain lives in each panel's coordinates as it rotates or falls.
export function weathering(body) {
  const state = new T.Vector4(),
    spot = new T.Vector4(),
    local = new T.Vector3(),
    world = new T.Vector3();
  let previous;
  const copies = new Map();
  function coat(source) {
    if (!source.isMeshStandardMaterial) return source;
    if (copies.has(source)) return copies.get(source);
    const m = source.clone();
    m.customProgramCacheKey = () => source.customProgramCacheKey() + '/battle';
    m.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      shader.uniforms.wound = { value: spot };
      shader.uniforms.damage = { value: state };
      shader.vertexShader =
        'varying vec3 panelPos, hitPos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\npanelPos=position; hitPos=(modelMatrix*vec4(transformed,1.)).xyz;',
        );
      shader.fragmentShader =
        'varying vec3 panelPos, hitPos; uniform vec4 wound, damage;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          vec3 p=panelPos*vec3(23.,36.,21.);
          float chip=fract(52.982*fract(dot(floor(p*6.),vec3(.06711,.00584,.03642))));
          float scaleDamage=.53+.19*sin(p.y+sin(p.z))+.15*cos(p.x-p.z)+.27*(chip-.5);
          float radius=distance(hitPos,wound.xyz)/max(.01,wound.w);
          float crater=1.-smoothstep(.14,.87,radius+.55*(scaleDamage-.5));
          float soot=clamp(.85*crater+damage.x*(1.26-scaleDamage),0.,.91);
          outgoingLight*=mix(vec3(1.),vec3(.122,.093,.082),soot);
          outgoingLight*=1.-damage.z*.58;
          float hot=damage.y*(.24+1.04*scaleDamage)*crater*crater;
          outgoingLight+=vec3(2.9,.47,.043)*hot+vec3(1.4,.95,.28)*hot*hot;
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
    update(hit, timeSince, severity, down, fade = 0) {
      if (hit && hit !== previous) {
        local.copy(body.worldToLocal(hit.point.clone()));
        previous = hit;
      }
      if (hit) {
        body.localToWorld(world.copy(local));
        spot.set(world.x, world.y, world.z, 0.19 + 0.26 * hit.force);
      }
      state.set(severity, hit ? Math.exp(-timeSince * 6.5) * hit.force : 0, down, fade);
    },
    dispose() {
      for (const m of copies.values()) m.dispose();
    },
  };
}

// Fast incandescent streaks and larger tumbling plates share two fixed
// instance buffers. A fragment gets one low bounce, then settles in the ash.
export function debris(scene, height) {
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
  const plate = new T.DodecahedronGeometry(1);
  const vertices = plate.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    vertices.setXYZ(i, x, vertices.getY(i) * (1 + 0.73 * x), vertices.getZ(i) * (1 - 0.39 * x));
  }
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
  let random = rng(353);
  function burst(origin, angle, count, power = 1, fragments = 0) {
    for (let i = -fragments; i < count; i++) {
      const plate = i < 0;
      const dir = angle + (random() - 0.5) * (plate ? 6.28 : 3.4);
      const speed = (plate ? 0.39 + random() * 1.84 : 1.35 + random() * 4.92) * power;
      const size = (plate ? 0.035 + random() * 0.103 : 0.006 + random() * 0.015) * power;
      const p = {
        age: null,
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
      random = rng(353);
    },
    draw(dt) {
      streaks.count = plates.count = 0;
      let keep = 0;
      for (const p of list) {
        const { velocity: v, origin, landing, plate, size } = p;
        p.age = p.age === null ? 0 : p.age + dt;
        if (p.age >= p.life) continue;
        list[keep++] = p;
        const mesh = plate ? plates : streaks;
        if (mesh.count === mesh.instanceMatrix.count) continue;
        const f = p.age / p.life;
        const t = Math.min(p.age, landing);
        const after = clamp(p.age - landing, 0, 0.17);
        const pos = matrix.position.copy(origin).addScaledVector(v, t + after * 0.42);
        const floor = height(pos.x, pos.z) + size * 0.42;
        pos.y =
          t < landing
            ? Math.max(floor, origin.y + v.y * t - 5.5 * t * t)
            : floor + 5.5 * after * (0.17 - after);
        if (plate) {
          const a = (t + after * 0.38) * p.spin;
          const rest = ease(after / 0.17);
          const flat = (r) => r + (Math.round(r / Math.PI) * Math.PI - r) * rest;
          matrix.rotation.set(flat(a), p.phase + a * 0.45, flat(a * 0.7), 'YXZ');
          const r = size * ease(p.age / 0.058) * (1 - ease((f - 0.81) / 0.19));
          matrix.scale.set(r, r * 0.27, r * 0.67);
          const glow = Math.exp(-p.age * 5.7);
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
