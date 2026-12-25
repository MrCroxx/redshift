import * as T from 'three';
import { atmosphere } from '../../web/pbr.js';
import { displayUnit } from '../../web/expedition/guide.js';
import { renderer } from '../../web/render.js';
import { portraits, cols, rows } from '../../web/cast/sheet.js';
import { W, H } from '../../engine.js';

window.bake = async () => {
  const w = 140,
    h = 112;
  const sheet = document.createElement('canvas');
  sheet.width = w * cols;
  sheet.height = h * rows;
  const ctx = sheet.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.setSize(w * 3, h * 3);
  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-w / h, w / h, 1, -1, 0.01, 100);
  cam.position.z = 24;
  const stage = new T.Group();
  const sky = new T.HemisphereLight(0xd5e5ff, 0xaf9783, 1.38);
  const key = new T.DirectionalLight(0xffe0c3, 4.15);
  key.position.set(-2, 3, 2);
  const rim = new T.DirectionalLight(0xb3d6ff, 4.6);
  rim.position.set(1, 1, -2);
  const fill = new T.DirectionalLight(0xffdbae, 1.3);
  fill.position.set(2, 0, 2);
  scene.add(key, rim, sky, fill, stage);
  atmosphere(scene, 0.62);
  const loaded = new Promise((resolve, reject) => {
    T.DefaultLoadingManager.onLoad = resolve;
    T.DefaultLoadingManager.onError = () => reject(Error('Model texture unavailable'));
  });
  const match = renderer(document.createElement('canvas'), new Uint8Array(W * H));
  const models = portraits.map(({ kind, team, faction }) => match.specimen(displayUnit(team, faction, kind)));
  await loaded;
  for (const [i, model] of models.entries()) {
    const { team, kind } = portraits[i];
    stage.clear();
    stage.add(model.object);
    // Keep the team-facing pose but fit the actual view-space silhouette.
    // Decals, point lights and sprites do not contribute to the bounds.
    for (const c of model.object.children.slice(1)) c.visible = false;
    const pitch = kind === 'drone' ? 0.62 : 0.43;
    const yaw = (team ? 1 : -1) * 0.98 + (kind === 'hq' && team ? Math.PI : 0);
    stage.rotation.set(pitch, -yaw, 0, 'XYZ');
    stage.scale.setScalar(1);
    stage.position.set(0, 0, 0);
    stage.updateMatrixWorld(true);
    const box = new T.Box3(),
      tmp = new T.Box3();
    stage.traverseVisible((obj) => {
      if (!obj.isMesh) return;
      tmp.makeEmpty();
      const position = obj.geometry.attributes.position;
      const p = new T.Vector3();
      // Rigid pieces share vertex arrays. Fit the indices actually drawn
      // by this piece, not every other part transformed around its hinge.
      const index = obj.geometry.index;
      for (let v = 0; v < (index ?? position).count; v++)
        tmp.expandByPoint(obj.getVertexPosition(index ? index.getX(v) : v, p).applyMatrix4(obj.matrixWorld));
      box.union(tmp);
    });
    const center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3());
    const scale = 1.9 / Math.max(size.y, (size.x * h) / w);
    stage.scale.setScalar(scale);
    stage.position.copy(center).multiplyScalar(-scale);
    gl.render(scene, cam);
    ctx.drawImage(gl.domElement, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    model.release();
  }
  return sheet.toDataURL('image/webp', 0.94);
};
