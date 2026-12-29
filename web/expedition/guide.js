import { linePhase } from './line-study.js';
import { displayUnit } from './specimen.js';
export { displayUnit };
import * as T from 'three';
import { sourceLabel, productionLine, related, projectGate, layers } from './handbook.js';
import { flying, names, factions, mobile, airfield } from '../../roster.js';
import { acoustics, channel } from '../../acoustics.js';
import { radarRadius } from '../../sensors.js';
import { atmosphere } from '../pbr.js';
import { catalogText, projectName, projectEffect } from '../../lexicon.js';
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
  // The lift carries a full chassis below the apron. Write depth without
  // filling the transparent gallery with an opaque ground texture.
  const apron = new T.Mesh(floor.geometry, new T.MeshBasicMaterial({ colorWrite: false }));
  apron.visible = false;
  apron.renderOrder = -2;
  scene.add(apron);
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
    baseZoom = 1,
    vertical = false;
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
      floor.position.y = pad.position.y = (box.min.y - center.y) * scale - (flying(kind) ? 0.29 : 0.009);
      vertical = airfield(kind);
      baseZoom = kind === 'hq' || productionLine(kind) ? 0.91 : 1;
      this.reset();
    },
    draw(ts, assembling = false, delivery = null) {
      const line = delivery !== null;
      apron.visible = line;
      apron.position.y = floor.position.y - 0.001;
      const dt = last ? T.MathUtils.clamp(ts - last, 0, 70) : 0;
      // A full turn would hide the bay behind its own wall by the time
      // the unit reaches the ramp. Follow the exercise clock while the
      // door opens, so a scrub or a replay restores the same angle.
      if (turn)
        yaw = line
          ? defaults.yaw - 0.462 * T.MathUtils.smoothstep(delivery, 0.13, 1)
          : yaw + dt * 0.000169;
      last = ts;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!(w && h)) return;
      const ratio = Math.min(2, devicePixelRatio);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio))
        gl.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
      // Leave space for the crane and suspended modules, which extend
      // past the bounds of the completed building.
      const span = line
        ? 1.48 + 0.229 * T.MathUtils.smoothstep(delivery, 0.48, 0.915)
        : assembling
          ? 1.65
          : 1.256;
      cam.top = ((vertical && line ? span + 0.183 : span) / (zoom * baseZoom)) * Math.max(1, h / w);
      cam.bottom = -cam.top;
      cam.right = (cam.top * w) / h;
      cam.left = -cam.right;
      cam.position.set(
        7 * Math.sin(yaw) * Math.cos(pitch),
        7 * Math.sin(pitch),
        7 * Math.cos(yaw) * Math.cos(pitch),
      );
      // Follow the vertical release without moving the base out of frame.
      const lift = vertical && line ? 0.443 * T.MathUtils.smoothstep(delivery, 0.676, 1) : 0;
      cam.position.y += lift;
      cam.lookAt(0, lift, 0);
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
  if (spec.vsBuilding) result.push(['对建筑', (spec.vsBuilding > 0 ? '+' : '') + spec.vsBuilding]);
  if (spec.vsSupport) result.push(['对后勤', '+' + spec.vsSupport]);
  if (spec.secondary)
    result.push(
      [
        { chain: '跳跃范围', burst: '破裂半径', splash: '友伤半径' }[spec.secondary.mode],
        spec.secondary.range,
      ],
      ['次级伤害', spec.secondary.damage],
    );
  if (spec.antiAir)
    result.push(
      ['对空射程', spec.antiAir.range],
      ['对空伤害', spec.antiAir.damage],
      ['对空间隔', spec.antiAir.cycle / 10 + ' s'],
    );
  if (spec.lockDamage) result.push(['交叉增伤', '+' + spec.lockDamage]);
  if (spec.restoreOnBuilding) result.push(['破城修复', '≤ ' + spec.restoreOnBuilding]);
  if (spec.scanCooldown) result.push(['扫描冷却', spec.scanCooldown / 10 + ' s']);
  if (spec.resin) result.push(['减速时长', spec.resin / 10 + ' s']);
  if (spec.fix) result.push(['交叉增程', '+' + spec.fix]);
  const medium = channel(k),
    passive = radarRadius({ kind: k });
  if (medium) result.push([medium === 'air' ? '听音基准' : '地振基准', acoustics[medium][k]]);
  if (passive) result.push(['移动回波', passive]);
  if (acoustics.scan[k]) result.push(['主动扫描', acoustics.scan[k]]);
  for (const [key, label] of Object.entries({
    spectrum: '信号截收',
    work: '采掘振动',
    wake: '尾流感知',
    cartography: '交叉测绘',
    jamming: '干扰半径',
    damping: '隔振半径',
  }))
    if (spec.sensors?.[key]) result.push([label, spec.sensors[key]]);
  if (spec.sensors?.bearing)
    result.push([
      '测向条件',
      { 'stationary-10': '停稳 1 秒', deployed: '展开', always: '移动中可用' }[spec.sensors.bearing],
    ]);
  if (spec.cover) result.push(['掩护半径', spec.cover.range], ['直击减伤', spec.cover.reduction]);
  if (spec.maintenance)
    result.push(['维修半径', spec.maintenance.range], ['每秒维修', spec.maintenance.heal]);
  if (spec.drain) result.push(['吸取上限', spec.drain]);
  if (k === 'truck') result.push(['载货移速', spec.loadedSpeed ?? spec.speed]);
  if (mobile(k)) result.push(['溅射减伤', Math.round(100 * (1 - (spec.splashFactor ?? 1))) + '%']);
  if (k === 'reef') result.push(['修复半径', 4.5]);
  if (k === 'fan' || (k === 'truck' && faction === 'array'))
    result.push(['展开目视', k === 'fan' ? 10 : 8]);
  return result;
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
    produce = el('turntable-line'),
    progress = el('site-progress'),
    toggle = el('site-play');
  let study = null,
    held = false,
    seconds = 0,
    previous = 0;
  function pauseDemo(value) {
    held = value;
    toggle.textContent = value ? (study === 'line' && seconds >= buildSeconds ? '重播' : '继续') : '暂停';
  }
  function selectStudy(value) {
    study = value;
    seconds = previous = 0;
    pauseDemo(false);
    el('site-study').hidden = !study;
    build.hidden = mobile(kind) || study === 'line';
    produce.hidden = !productionLine(kind) || study === 'build';
    progress.setAttribute('aria-label', study === 'line' ? '出兵演示进度' : '建造演示进度');
    for (const [key, button, label] of [
      ['build', build, '建造演示'],
      ['line', produce, airfield(kind) ? '起飞演示' : '出兵演示'],
    ]) {
      button.setAttribute('aria-pressed', String(study === key));
      button.textContent = study === key ? '退出演示' : label;
    }
  }
  build.onclick = () => selectStudy(study ? '' : 'build');
  produce.onclick = () => selectStudy(study ? '' : 'line');
  toggle.onclick = () => {
    if (held && study === 'line' && seconds >= buildSeconds) seconds = 0;
    pauseDemo(!held);
  };
  progress.oninput = () => {
    seconds = (progress.valueAsNumber / 1000) * buildSeconds;
    pauseDemo(true);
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
    selectStudy((study === 'line' ? productionLine(k) : !mobile(k)) ? study : null);
    const [title, description] = catalogText[faction][k];
    el('model-title').textContent = title;
    el('model-copy').textContent = description;
    const origin =
      sourceLabel(game.catalog[faction], k) +
      (spec.requires ? '　需' + catalogText[faction][spec.requires][0] : '') +
      (spec.requiresTech ? ' · ' + projectName(spec.requiresTech, faction) : '');
    el('model-code').textContent = layers[spec.layer] + '　/　' + spec.role;
    el('model-source').textContent =
      origin +
      (spec.price
        ? '　' + spec.price + ' 材料 · ' + spec.rare + ' 精材 · ' + spec.time / 10 + ' 秒'
        : '');
    el('specs').scrollTop = 0;
    const relatedTech = related(game.catalog[faction], faction, k);
    el('model-tech').replaceChildren(
      ...relatedTech.map((t) => {
        const p = game.projects[t],
          host = game.catalog[faction][p.byFaction[faction]];
        const node = document.createElement('details');
        node.append(
          make('summary', projectName(t, faction)),
          make(
            'div',
            [host.name, p.time / 10 + ' 秒', p.price + ' 材料', p.rare + ' 精材', projectGate(p, faction)]
              .filter(Boolean)
              .join(' · '),
          ),
          make('p', projectEffect(t, faction)),
        );
        return node;
      }),
    );
    el('model-tech').hidden = !relatedTech.length;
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
      ...Object.entries(layers).flatMap(([layer, label]) => [
        make('small', label),
        ...Object.keys(catalogText[f])
          .filter((k) => game.catalog[f][k].layer === layer)
          .map((k) => {
            const spec = game.catalog[f][k],
              b = make('button', spec.name);
            b.dataset.kind = k;
            b.title = spec.role;
            b.onclick = () => update(k);
            return b;
          }),
      ]),
    );
    el('catalog').scrollLeft = 0;
    update(entry ?? 'tank');
    if (entry)
      el('catalog')
        .querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  for (const f of factions) {
    const b = make('button', names[f]);
    b.dataset.race = f;
    b.onclick = () => choose(f, catalogText[f][kind] ? kind : undefined);
    el('races').append(b);
  }
  el('turntable-reset').onclick = () => display.reset();
  el('guide-exit').onclick = () => panel.close();
  panel.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    active?.release();
    active = null;
    selectStudy(null);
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
      const line = study === 'line';
      if (study) {
        if (previous && !held) seconds += Math.min(0.08, (ts - previous) / 1000);
        previous = ts;
        if (line && seconds >= buildSeconds && !held) {
          seconds = buildSeconds;
          pauseDemo(true);
        }
        const v = line ? seconds / buildSeconds : siteProgress(seconds),
          phase = (line ? linePhase : sitePhase)(faction, v, kind),
          position = Math.round(v * 1000),
          percent = Math.floor(position / 10) + '%';
        if (progress.valueAsNumber !== position) progress.value = position;
        if (el('site-phase').textContent !== phase) el('site-phase').textContent = phase;
        if (el('site-ratio').textContent !== percent) {
          el('site-ratio').textContent = percent;
          progress.style.setProperty('--position', percent);
          progress.setAttribute('aria-valuetext', phase + ' ' + percent);
        }
        active.pose(seconds, study, v);
      } else active.pose(ts / 1000, 'action');
      display.draw(
        ts,
        study === 'build',
        line ? seconds / buildSeconds : !study && airfield(kind) ? siteProgress(ts / 1000) : null,
      );
      frame = requestAnimationFrame(loop);
    }
    loop(performance.now());
  };
}
