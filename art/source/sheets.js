import * as T from 'three';
import { atmosphere } from '../../web/pbr.js';
import { displayUnit } from '../../web/expedition/specimen.js';
import { models, releaseActor } from '../../web/actors.js';
import { materials } from '../../web/geometry.js';
import { poseActor } from '../../web/pose.js';
import { advanceMotion, sampleMotion } from '../../web/kinematics.js';
import { names, flying, branches, industry, factions } from '../../roster.js';
import { unitName, unitRole } from '../../lexicon.js';
// Reference sheets use the full-detail animation rig and the same labels
// as the production queue. No simulation or private state is involved.
window.bake = async (page) => {
  const aviation = page === 'aircraft',
    cols = 3,
    n = 440,
    angle = 0.63,
    el = aviation ? 0.98 : 0.82;
  const list = factions.flatMap((f) => {
    const b = branches[f],
      s = industry[f];
    return aviation ? [b.eye, b.interceptor, b.bomber] : [s.site, s.line, s.apex];
  });
  const headings = aviation ? ['侦察', '截击', '对地'] : ['专用设施', '直接解锁', '研究解锁'];

  const lineup = models(materials());
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  atmosphere(scene, 0.46);
  const key = new T.DirectionalLight(0xffdeb7, 3.3);
  key.position.set(3, 5, 1.65);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -2.7,
    right: 2.7,
    bottom: -2.7,
    top: 2.7,
    near: 0.05,
    far: 21,
  });
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.005;
  key.shadow.bias = -0.00023;
  const rim = new T.DirectionalLight(0xb5d7ff, 2.51);
  rim.position.set(-1, 2, -3);
  const sky = new T.HemisphereLight(0xaac9ff, 0x8a695d, 1.07);
  const floor = new T.Mesh(
    new T.PlaneGeometry(30, 30).rotateX(-Math.PI / 2),
    new T.ShadowMaterial({ opacity: 0.38 }),
  );
  floor.receiveShadow = true;
  floor.position.y = 0.001;
  scene.add(key, rim, sky, floor);
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 41);
  const canvas = document.createElement('canvas');
  const rows = Math.ceil(list.length / cols),
    gap = 2;
  canvas.width = cols * n + (cols - 1) * gap;
  const head = 62;
  canvas.height = rows * n + (rows - 1) * gap + head;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#090b0e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  gl.setSize(n * 2, n * 2);
  await document.fonts.ready;
  ctx.fillStyle = '#afb6b8';
  ctx.font = '500 22px -apple-system,PingFang SC,sans-serif';
  for (const [i, label] of headings.entries()) {
    ctx.fillText('0' + (i + 1) + '    /    ' + label, n * 0.064 + i * (n + gap), 40);
  }
  for (let i = 0; i < list.length; i++) {
    const k = list[i],
      team = Math.floor(i / cols),
      f = factions[team];
    const u = displayUnit(team, f, k);
    const a = lineup.create(u, true, true),
      { root } = a;
    a.motion = advanceMotion(null, u, 11);
    const p = sampleMotion(a.motion, 0.52);
    poseActor(a, 0, () => 0, p);
    root.position.set(0, 0, 0);
    scene.add(root);
    root.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(root, true),
      centre = box.getCenter(new T.Vector3());
    const angleY = angle + (k === 'iris' ? 0.18 : 0);
    cam.position.set(6 * Math.sin(angleY), el * 6, 6 * Math.cos(angleY)).add(centre);
    cam.lookAt(centre);
    cam.updateMatrixWorld();
    const v = new T.Vector3(),
      proj = new T.Box3();
    root.traverseVisible((m) => {
      if (!m.isMesh || m.material?.transparent) return;
      const b = m.geometry.attributes.position;
      for (let j = 0; j < b.count; j++) {
        v.fromBufferAttribute(b, j).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        proj.expandByPoint(v);
      }
    });
    const radius = Math.max((proj.max.x - proj.min.x) * 0.61, (proj.max.y - proj.min.y) * 0.68);
    const x = (proj.max.x + proj.min.x) * 0.5,
      y = (proj.max.y + proj.min.y) * 0.5 - radius * 0.125;
    Object.assign(cam, { left: -radius + x, right: radius + x, top: radius + y, bottom: -radius + y });
    cam.updateProjectionMatrix();
    floor.position.y = flying(k) ? box.min.y - radius * 0.15 : Math.min(0.006, box.min.y);
    gl.render(scene, cam);
    const dx = (i % cols) * (n + gap),
      dy = head + team * (n + gap);
    ctx.save();
    ctx.translate(dx, dy);
    const bg = ctx.createRadialGradient(n * 0.51, n * 0.406, 0, n * 0.51, n * 0.406, n * 0.64);
    bg.addColorStop(0, ['#353337', '#403836', '#323d49'][team]);
    bg.addColorStop(1, '#101317');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, n, n);
    ctx.drawImage(gl.domElement, 0, 0, n, n);
    ctx.fillStyle = '#dedfdb';
    ctx.font = '600 ' + Math.round(n * 0.068) + 'px -apple-system,PingFang SC,sans-serif';
    ctx.fillText(unitName(u), n * 0.067, n * 0.917);
    ctx.textAlign = 'right';
    ctx.font = '500 ' + Math.round(n * 0.047) + 'px -apple-system,PingFang SC,sans-serif';
    ctx.fillStyle = ['#d9a27d', '#dbc7a5', '#9fbbda'][team];
    ctx.fillText(unitRole(u), n * 0.927, n * 0.919, n * 0.378);
    if (i % cols === 0) {
      ctx.textAlign = 'left';
      ctx.fillText(names[f], n * 0.067, n * 0.096);
    }
    ctx.restore();
    scene.remove(root);
    releaseActor(a);
  }
  gl.dispose();
  return canvas.toDataURL('image/png');
};
