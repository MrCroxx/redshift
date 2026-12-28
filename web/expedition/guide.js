import * as T from 'three';
import { names, factions, mobile } from '../../roster.js';
import { acoustics, channel } from '../../acoustics.js';
import { radarRadius } from '../../sensors.js';
import { atmosphere } from '../pbr.js';
import { catalogText } from '../../lexicon.js';
import { buildSeconds, siteProgress, sitePhase } from './demo.js';

// The guide instantiates the same high-detail actors as the match. It has
// a separate camera and no access to the orders or the opposing observation.
export function turntable(canvas) {
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  atmosphere(scene, 0.46);
  const key = new T.DirectionalLight(0xffdeb7, 3.31);
  key.position.set(3, 5, 1.65);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.left = key.shadow.camera.bottom = -2;
  key.shadow.camera.right = key.shadow.camera.top = 2;
  key.shadow.camera.far = 19;
  key.shadow.normalBias = 0.002;
  const cold = new T.DirectionalLight(0xb5d7ff, 2.41);
  cold.position.set(-1, 2, -3);
  const sky = new T.HemisphereLight(0xaac9ff, 0x8a695d, 1.07);
  const floor = new T.Mesh(
    new T.PlaneGeometry(18, 18).rotateX(-Math.PI / 2),
    new T.ShadowMaterial({ opacity: 0.51 }),
  );
  floor.receiveShadow = true;
  const pad = new T.Group();
  for (const r of [0.969, 1.006, 1.109]) {
    const b = new T.Mesh(
      new T.RingGeometry(r, r + 0.004, 128),
      new T.MeshBasicMaterial({
        color: 0xbbc6d2,
        transparent: true,
        opacity: r === 0.969 ? 0.21 : 0.094,
        depthWrite: false,
      }),
    );
    b.rotation.x = -Math.PI / 2;
    pad.add(b);
  }
  const divisions = [];
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48;
    for (const r of [1.023, i % 8 === 0 ? 1.084 : 1.039])
      divisions.push(r * Math.cos(a), 0, r * Math.sin(a));
  }
  const scales = new T.BufferGeometry();
  scales.setAttribute('position', new T.Float32BufferAttribute(divisions, 3));
  pad.add(
    new T.LineSegments(
      scales,
      new T.LineBasicMaterial({ color: 0xcfb37c, transparent: true, opacity: 0.45 }),
    ),
  );
  const stage = new T.Group();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  scene.add(stage, sky, key, cold, floor, pad);
  const defaults = { yaw: 0.896, pitch: 0.427 };
  let yaw = 1,
    pitch = 0.397,
    turn = true,
    last,
    anchor = null,
    zoom = 1,
    baseZoom = 1;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    anchor = [e.clientX, e.clientY, yaw, pitch];
    turn = false;
  };
  canvas.onpointermove = (e) => {
    if (!anchor) return;
    yaw = anchor[2] - (e.clientX - anchor[0]) * 0.009;
    pitch = T.MathUtils.clamp(anchor[3] + (e.clientY - anchor[1]) * 0.008, 0.026, 1.492);
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => (anchor = null);
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.71, 1.77);
  };
  return {
    reset() {
      yaw = defaults.yaw;
      pitch = defaults.pitch;
      turn = true;
      zoom = 1;
      last = undefined;
    },
    get rotating() {
      return turn;
    },
    set rotating(on) {
      turn = on;
    },
    zoomBy(step) {
      zoom = T.MathUtils.clamp(zoom * step, 0.71, 1.77);
    },
    show(specimen, kind) {
      stage.clear();
      stage.scale.setScalar(1);
      stage.position.set(0, 0, 0);
      stage.add(specimen.object);
      // The previous model used a different stage transform. Resolve the
      // neutral parent before measuring only visible, indexed surfaces. Hidden
      // weapon effects and contact decals would lift the tank off the floor.
      stage.updateMatrixWorld(true);
      const box = new T.Box3();
      const point = new T.Vector3();
      specimen.object.children[0].traverseVisible((mesh) => {
        if (!mesh.isMesh || mesh.material?.transparent || !mesh.geometry.attributes.position) return;
        if (mesh.isSkinnedMesh) mesh.skeleton.update();
        const { index } = mesh.geometry;
        for (let i = 0; i < (index?.count ?? mesh.geometry.attributes.position.count); i++) {
          mesh.getVertexPosition(index ? index.getX(i) : i, point);
          box.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
        }
      });
      const center = box.getCenter(new T.Vector3()),
        size = box.getSize(new T.Vector3());
      const scale = 1.85 / Math.max(size.x, size.y, size.z);
      stage.position.copy(center).multiplyScalar(-scale);
      stage.scale.setScalar(scale);
      floor.position.y = pad.position.y =
        (box.min.y - center.y) * scale - (kind === 'drone' ? 0.29 : 0.009);
      baseZoom = kind === 'hq' || kind === 'factory' ? 0.91 : 1;
      this.reset();
    },
    draw(ts, assembling = false) {
      const dt = last ? Math.min(70, ts - last) : 0;
      if (turn) yaw += dt * 0.000169;
      last = ts;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!(w && h)) return;
      const ratio = Math.min(2, devicePixelRatio);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio))
        gl.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
      // Leave space for the crane and suspended modules, which extend
      // past the bounds of the completed building.
      cam.top = ((assembling ? 1.65 : 1.256) / (zoom * baseZoom)) * Math.max(1, h / w);
      cam.bottom = -cam.top;
      cam.right = (cam.top * w) / h;
      cam.left = -cam.right;
      cam.position.set(
        7 * Math.sin(yaw) * Math.cos(pitch),
        7 * Math.sin(pitch),
        7 * Math.cos(yaw) * Math.cos(pitch),
      );
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      gl.render(scene, cam);
    },
  };
}
export function stats(faction, k, spec) {
  const result = [
    ['耐久', spec.hp],
    ['装甲', spec.armour],
    ['目视', spec.sight],
    ['移速', spec.speed || '固定'],
  ];
  if (spec.damage)
    result.push(
      ['对地射程', spec.range],
      ['单击伤害', spec.damage],
      ['穿甲', spec.pen],
      ['射击间隔', spec.cycle / 10 + ' s'],
      ['对空', spec.air ? '可以' : '—'],
    );
  if (spec.minRange) result.push(['近距盲区', spec.minRange]);
  if (spec.vsBuilding) result.push(['对建筑', '+' + spec.vsBuilding]);
  if (spec.vsSupport) result.push(['对后勤', '+' + spec.vsSupport]);
  if (spec.secondary)
    result.push(
      [spec.secondary.mode === 'chain' ? '跳跃范围' : '破裂半径', spec.secondary.range],
      ['次级伤害', spec.secondary.damage],
    );
  if (spec.scanCooldown) result.push(['扫描冷却', spec.scanCooldown / 10 + ' s']);
  if (spec.resin) result.push(['减速时长', spec.resin / 10 + ' s']);
  if (spec.fix) result.push(['交叉增程', '+' + spec.fix]);
  const medium = channel(k),
    passive = radarRadius({ kind: k });
  if (medium) result.push([medium === 'air' ? '听音基准' : '地振基准', acoustics[medium][k]]);
  if (passive) result.push(['移动回波', passive]);
  if (acoustics.scan[k]) result.push(['主动扫描', acoustics.scan[k]]);
  if (k === 'jammer') result.push(['干扰半径', acoustics.jamming]);
  if (k === 'reef') result.push(['修复半径', 4.5]);
  if (k === 'fan' || (k === 'truck' && faction === 'array'))
    result.push(['展开目视', k === 'fan' ? 10 : 8]);
  return result;
}
export function madeBy(k) {
  return !mobile(k) || k === 'warden' ? 'truck' : k === 'truck' || k === 'pilot' ? 'hq' : 'factory';
}
export function sourceLabel(faction, k) {
  return catalogText[faction][madeBy(k)][0] + (k === 'warden' ? '改装' : !mobile(k) ? '施工' : '生产');
}
export function displayUnit(team, faction, k, hp = 100) {
  return {
    team,
    faction,
    kind: k,
    x: 0,
    y: 0,
    aim: Math.PI / 2,
    face: Math.PI / 2,
    order: 'idle',
    id: 1,
    hp,
    max: hp,
    cargo: 0,
    fill: k === 'truck' ? 0.69 : 0,
    work: 0,
    silent: false,
    still: 10,
    pulse: 0,
    station: k === 'fan',
    deploy: 0,
    queue: [],
  };
}

export function guide(game, renderer, onOpen, onClose, subject) {
  const panel = document.getElementById('guide');
  const el = (id) => document.getElementById(id);
  el('guide-open').hidden = false;
  let display,
    active,
    team = 0,
    faction = game.setup?.factions[0] || 'human',
    kind,
    frame;
  const build = el('turntable-build'),
    progress = el('site-progress'),
    toggle = el('site-play');
  let assembling = false,
    held = false,
    seconds = 0,
    previous = 0;
  function pauseDemo(value) {
    held = value;
    toggle.textContent = value ? '继续' : '暂停';
  }
  function assembly(value) {
    assembling = value;
    seconds = previous = 0;
    pauseDemo(false);
    el('site-study').hidden = !value;
    build.setAttribute('aria-pressed', String(value));
    build.textContent = value ? '退出演示' : '建造演示';
  }
  build.onclick = () => assembly(!assembling);
  toggle.onclick = () => pauseDemo(!held);
  progress.oninput = () => {
    pauseDemo(true);
    seconds = (progress.valueAsNumber / 1000) * buildSeconds;
  };
  const make = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  function update(k) {
    kind = k;
    const spec = game.catalog[faction][kind];
    active?.release();
    active = renderer.specimen(displayUnit(team, faction, k, spec.hp));
    display.show(active, k);
    build.hidden = mobile(k);
    assembly(assembling && !mobile(k));
    const [title, description] = catalogText[faction][k];
    el('model-title').textContent = title;
    el('model-copy').textContent = description;
    const origin =
      sourceLabel(faction, k) + (spec.requires ? '　需' + catalogText[faction][spec.requires][0] : '');
    el('model-code').textContent =
      (mobile(k) ? (k === 'drone' ? '空中单位' : '地面单位') : '建筑') + '　/　' + k.toUpperCase();
    el('model-source').textContent =
      origin +
      (spec.price
        ? '　' + spec.price + ' 材料 · ' + spec.rare + ' 精材 · ' + spec.time / 10 + ' 秒'
        : '');
    el('model-stats').replaceChildren(
      ...stats(faction, k, spec).map(([k, v]) => {
        const div = document.createElement('div');
        div.append(make('dt', k), make('dd', v));
        return div;
      }),
    );
    for (const button of el('catalog').querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(k === button.dataset.kind));
  }
  function choose(f, entry, side) {
    faction = f;
    team = side ?? Math.max(0, game.setup?.factions.indexOf(f) ?? 0);
    for (const button of el('races').children)
      button.setAttribute('aria-pressed', String(f === button.dataset.race));
    el('catalog').replaceChildren(
      ...Object.entries(catalogText[f]).map(([k, [name]]) => {
        const b = make('button', name);
        b.dataset.kind = k;
        b.onclick = () => update(k);
        return b;
      }),
    );
    el('catalog').scrollLeft = 0;
    update(entry ?? Object.keys(catalogText[faction])[0]);
    if (entry)
      el('catalog')
        .querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  for (const f of factions) {
    const b = make('button', names[f]);
    b.dataset.race = f;
    b.onclick = () => choose(f);
    el('races').append(b);
  }
  el('turntable-reset').onclick = () => display.reset();
  el('guide-exit').onclick = () => panel.close();
  panel.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    active?.release();
    active = null;
    assembly(false);
    onClose();
  });
  panel.addEventListener('click', (e) => {
    if (e.target === panel) panel.close();
  });
  el('guide-open').onclick = () => {
    onOpen();
    panel.showModal();
    display ??= turntable(el('specimen'));
    const selected = subject?.();
    if (selected) choose(selected.faction, selected.kind, selected.team);
    else if (kind) update(kind);
    else choose(faction);
    function loop(ts) {
      if (!panel.open) return;
      if (assembling) {
        if (previous && !held) seconds += Math.min(0.08, (ts - previous) / 1000);
        previous = ts;
        const v = siteProgress(seconds),
          phase = sitePhase(faction, v),
          percent = Math.floor(v * 100) + '%';
        const position = Math.round(v * 1000);
        if (progress.valueAsNumber !== position) progress.value = position;
        if (el('site-phase').textContent !== phase) el('site-phase').textContent = phase;
        if (el('site-ratio').textContent !== percent) {
          el('site-ratio').textContent = percent;
          progress.style.setProperty('--position', percent);
          progress.setAttribute('aria-valuetext', phase + ' ' + percent);
        }
        active.pose(seconds, 'build', v);
      } else active.pose(ts / 1000, 'action');
      display.draw(ts, assembling);
      frame = requestAnimationFrame(loop);
    }
    loop(performance.now());
  };
}
