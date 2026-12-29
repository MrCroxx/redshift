import * as T from 'three';
import { ease, recoil } from './kinematics.js';
import { hinge, aperture, pivot } from '../art/source/fork.js';

const origin = new T.Vector3(...pivot);
const localTip = new T.Vector3(...aperture).sub(origin);
const mounts = [-1, 1].map((s) => new T.Vector3(hinge[0] * s, hinge[1], hinge[2]).sub(origin));

// The two jaws are meshes in turret space. Rotate about each trunnion,
// keeping the open centreline fixed under turret yaw and hull roll.
export function moveJaws(jaws, deploy, charge, flash, down = 0, side = 1) {
  const spread = 0.057 * deploy + 0.118 * charge - 0.041 * flash;
  for (const [i, m] of jaws.entries()) {
    const sign = i ? 1 : -1;
    const loose = sign === side;
    m.rotation.set(
      down * (loose ? 0.071 : 0.009),
      sign * (spread + down * (loose ? 0.189 : 0.027)),
      loose ? -sign * down * 0.21 : 0,
      'YXZ',
    );
    m.position.copy(mounts[i]).negate().applyQuaternion(m.quaternion).add(mounts[i]);
  }
}
export function releasePoint(turret) {
  return turret.localToWorld(localTip.clone());
}

const bead = new T.OctahedronGeometry(1, 1);
const ray = new T.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2);
let glowMap;
function glowTexture() {
  if (glowMap) return glowMap;
  const size = 96,
    pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      pixels.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - r) ** 2.8)], (y * size + x) * 4);
    }
  glowMap = new T.DataTexture(pixels, size, size);
  glowMap.magFilter = T.LinearFilter;
  glowMap.needsUpdate = true;
  return glowMap;
}

// Each actor owns its own brightness and pose. Only the geometry and
// glow texture are shared. The gallery may also show an untargeted beam.
export function emitter(turret, team = 0, demo = false) {
  const jaws = ['jawL', 'jawR'].map((name) => turret.getObjectByName(name));
  const pale = [0xffedbf, 0xb9faff, 0xe3caff][team],
    accent = [0xff5716, 0x20aaff, 0xa667f4][team];
  const fx = new T.Group();
  turret.add(fx);
  const additive = {
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  };
  const glow = new T.Sprite(new T.SpriteMaterial({ ...additive, map: glowTexture(), color: accent }));
  const core = new T.Mesh(bead, new T.MeshBasicMaterial({ ...additive, color: pale }));
  const corona = new T.Mesh(ray, new T.MeshBasicMaterial({ ...additive, color: accent }));
  fx.add(glow, core, corona);
  const beam = demo ? new T.Mesh(ray, new T.MeshBasicMaterial({ ...additive, color: pale })) : null;
  if (beam) fx.add(beam);
  function pose(deploy, charge, flash, stroke = flash, down = 0, side = 1) {
    moveJaws(jaws, deploy, charge, stroke, down, side);
    const power = Math.max(charge, flash);
    fx.visible = power > 0.001;
    if (!fx.visible) return;
    const z = localTip.z - 0.73 * (1 - charge) * (1 - flash);
    core.position.set(0, localTip.y, z);
    glow.position.copy(core.position);
    glow.scale.setScalar(0.46 + power * 0.54 + 0.54 * flash);
    glow.material.opacity = power;
    const radius = 0.014 + 0.042 * power;
    core.scale.set(radius, radius, radius * (2.35 + flash));
    core.material.opacity = power;
    const start = 0.38 - pivot[2];
    const end = localTip.z + (beam ? 4.8 : 0);
    corona.position.set(0, localTip.y, (start + (flash ? end : z)) * 0.5);
    const width = 0.008 + 0.039 * flash;
    corona.scale.set(width, width, (flash ? end : z) - start);
    corona.material.opacity = power * 0.72;
    if (beam) {
      beam.position.copy(corona.position);
      beam.scale.set(0.017, 0.017, corona.scale.z);
      beam.material.opacity = flash;
    }
  }
  pose(0, 0, 0);
  return {
    pose,
    turret,
    dispose() {
      fx.removeFromParent();
      fx.children.forEach((m) => m.material.dispose());
    },
  };
}
export function demonstrate(device, seconds) {
  const deploy = ease(Math.min(seconds, 2.5 - seconds) * 2);
  const charge = ease((seconds - 0.25) / 1.01);
  const fired = seconds < 1.26 ? Infinity : seconds - 1.26;
  const turn = ease(seconds / 1.12) - ease((seconds - 1.64) / 0.85);
  device.turret.rotation.set(-0.034 * recoil(fired), 0.38 * turn, 0, 'YXZ');
  cycle(device, deploy, seconds < 1.26 ? charge : 0, fired);
}

// The field collapses faster than the armatures can close. Retain their
// pre-shot spread at the instant the beam appears, then brake and recover.
export function cycle(device, deploy, charge, fired, down = 0, side = 1) {
  const squeeze = ease(fired / 0.094);
  const release = 1 - ease((fired - 0.094) / 0.24);
  device.pose(
    deploy,
    Math.max(charge, 1 - squeeze),
    1 - ease(fired / 0.237),
    squeeze * release,
    down,
    side,
  );
}
