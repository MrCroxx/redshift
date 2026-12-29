import { H, W } from '../../engine.js';
import { large } from '../../roster.js';
import { clamp, arc, mix } from '../kinematics.js';
import { byId, updateText } from './common.js';

const movement = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'Equal',
  'Minus',
  'NumpadAdd',
  'NumpadSubtract',
];
// Orthographic camera looking toward the ground from (+sin yaw, +cos yaw).
// Inverting its screen basis gives both drag displacement and the offset
// needed to keep a wheel or two-finger zoom anchored under the pointer.
export function offset(p, dx, dy, scale) {
  const x = dx * scale,
    y = (dy * scale) / Math.sin(p.pitch);
  return { x: x * Math.cos(p.yaw) + y * Math.sin(p.yaw), y: y * Math.cos(p.yaw) - x * Math.sin(p.yaw) };
}
export function translate(p, dx, dy, scale) {
  const a = offset(p, dx, dy, scale);
  p.x += a.x;
  p.y += a.y;
}
function limit(p) {
  p.x = clamp(p.x, 0, W - 1);
  p.y = clamp(p.y, 0, H - 1);
  p.pitch = clamp(p.pitch, 0.48, 1.49);
  p.yaw = arc(p.yaw);
}
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const halfway = (a, b) => ({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });

export function navigation({ scene, pose, units, deposits, begin, change, probe, toast, pov }) {
  const field = byId('field'),
    map = byId('map'),
    free = byId('free'),
    mode = byId('camera-mode');
  const help = byId('help'),
    keys = new Set(),
    points = new Map();
  let manual = null,
    chosen = null,
    mineral = null,
    tracking = false,
    glide = null,
    lastTap = null;
  let drag = false,
    origin = null,
    boost = false,
    mapPointer = null;
  const get = (id) => (id == null ? null : units().find((u) => u.id === id));
  function ui() {
    mode.hidden = !manual;
    free.classList.toggle('on', !!manual);
    free.setAttribute('aria-pressed', String(!!manual));
    updateText(mode.querySelector('span'), tracking ? '跟随中' : '自由镜头');
    change();
  }
  function enter() {
    if (manual) return;
    manual = { ...pose(), ...scene.orientation() };
    // A bookmarked decision can enter before the first WebGL draw,
    // while the default camera still looks horizontally. Projecting a
    // screen offset needs a nonzero pitch, even for a horizontal pan.
    if (!manual.pitch) manual.pitch = Math.PI / 3;
    limit(manual);
    begin();
    ui();
  }
  function detach() {
    if (tracking) {
      tracking = false;
      ui();
    }
    glide = null;
  }
  function clear() {
    detach();
    chosen = mineral = null;
    lastTap = null;
    change();
  }
  function stop() {
    keys.clear();
    points.clear();
    boost = drag = false;
    mapPointer = null;
    field.classList.remove('drag');
  }
  function reset() {
    stop();
    clear();
    manual = null;
    ui();
  }
  function centre(x, y, width, instant = false) {
    enter();
    glide = { x, y, width };
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(manual, glide);
      glide = null;
    }
    change();
  }
  function locate(u, follow = false, instant = false) {
    const target = get(u.id);
    if (!target) {
      toast('该目标已不在当前视野');
      return;
    }
    enter();
    mineral = null;
    chosen = target.id;
    tracking = follow;
    const aspect = field.clientWidth / field.clientHeight;
    const span = large(target) ? 10.8 : follow ? 5.9 : 8.6;
    centre(target.x, target.y, span * clamp(aspect / 1.75, 0.76, 1.5), instant);
    ui();
  }
  function survey(u, reach, approach, instant = false) {
    enter();
    if (approach?.length) {
      const points = [u, ...approach];
      const x = points.map((p) => p.x),
        y = points.map((p) => p.y);
      const mid = { x: (Math.min(...x) + Math.max(...x)) / 2, y: (Math.min(...y) + Math.max(...y)) / 2 };
      reach = Math.max(reach, ...points.map((p) => distance(p, mid) + 1.2));
      u = mid;
    }
    const width = clamp(
      (reach + 1) *
        Math.max(2.9, (2.95 * Math.sin(manual.pitch) * field.clientWidth) / field.clientHeight),
      9.5,
      54,
    );
    // The offset is in the camera's frame. A target has no pitch or yaw.
    const inset = approach && field.clientWidth > 700 ? -115 : 0;
    const shift = offset(manual, inset, 0, width / field.clientWidth);
    centre(u.x + shift.x, u.y + shift.y, width, instant);
  }
  function follow() {
    const u = get(chosen);
    if (!u) return;
    if (tracking) detach();
    else locate(u, true);
  }
  function incident(e) {
    clear();
    centre(e.x, e.y, large(e) ? 12.5 : 9.8, true);
    if (get(e.id)) chosen = e.id;
    ui();
  }
  function pan(dx, dy) {
    enter();
    detach();
    translate(manual, dx, dy, manual.width / field.clientWidth);
    limit(manual);
    change();
  }
  function spin(dx, dy) {
    enter();
    glide = null;
    manual.yaw -= dx;
    manual.pitch += dy;
    limit(manual);
    change();
  }
  function zoom(factor, x = 0, y = 0) {
    enter();
    glide = null;
    const prev = manual.width;
    manual.width = clamp(
      prev * factor,
      3.25,
      Math.max(W + 10, (field.clientWidth / field.clientHeight) * (H + 7)),
    );
    if (!tracking) translate(manual, x, y, (prev - manual.width) / field.clientWidth);
    limit(manual);
    change();
  }
  function north() {
    enter();
    manual.yaw = 0;
    manual.pitch = 1.07;
    ui();
  }
  // Save framing only. A slot never follows a unit through the fog and
  // cannot reveal a saved position from another perspective.
  const saved = new Map([-1, 0, 1, 2].map((k) => [k, new Map()]));
  const pins = byId('pins');
  function switchPins() {
    const group = saved.get(pov());
    pins.replaceChildren();
    for (const n of [5, 6, 7]) {
      const b = document.createElement('button'),
        set = group.has(n);
      b.title = (set ? '回到机位 ' : '保存机位 ') + n + ' · Shift 覆盖';
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(set));
      b.textContent = set ? n : '+' + n;
      b.onclick = (e) => pin(n, e.shiftKey);
      pins.append(b);
    }
  }
  function recall(p) {
    enter();
    clear();
    manual = { ...p };
    ui();
  }
  function pin(n, overwrite) {
    const group = saved.get(pov());
    if (!overwrite && group.has(n)) {
      recall(group.get(n));
    } else {
      const p = manual || { ...pose(), ...scene.orientation() };
      group.set(n, { ...p });
      toast('已保存机位 ' + n + ' · 再按 ' + n + ' 返回');
    }
    switchPins();
  }
  switchPins();
  const compass = byId('north').querySelector('i');
  function press(e) {
    if (!movement.includes(e.code)) return false;
    keys.add(e.code);
    boost = e.shiftKey;
    e.preventDefault();
    enter();
    change();
    return true;
  }
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    boost = e.shiftKey;
  });
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  function update(dt, ratio) {
    if (!manual) return;
    const t = Math.max(1 / 120, Math.min(0.08, dt));
    if (keys.size) {
      const down = (code) => +keys.has(code);
      const dx = down('KeyD') - down('KeyA'),
        dy = down('KeyS') - down('KeyW');
      const rot = down('KeyQ') - down('KeyE');
      const scroll = down('Minus') + down('NumpadSubtract') - down('Equal') - down('NumpadAdd');
      if (rot) spin(rot * t * 1.8, 0);
      if (scroll) zoom(Math.exp(scroll * t * 1.4));
      if (dx || dy) {
        const v = (t * (boost ? 1.34 : 0.62) * field.clientWidth) / Math.hypot(dx, dy);
        pan(dx * v, dy * v);
      }
    }
    const u = get(chosen);
    if (chosen !== null && !u) {
      clear();
      toast('目标已离开视野或被摧毁');
    }
    if (tracking && u) {
      const { x, y } = scene.trackingPoint(u.id, ratio) ?? u;
      glide = { x, y, width: glide?.width ?? manual.width };
    }
    if (glide) {
      const a = 1 - Math.exp(-(tracking ? 14 : 10) * t);
      const near = distance(manual, glide) < 0.006 && Math.abs(manual.width - glide.width) < 0.006;
      for (const k of ['x', 'y', 'width']) manual[k] = near ? glide[k] : mix(manual[k], glide[k], a);
      if (near) glide = null;
    }
    limit(manual);
    compass.style.transform = 'rotate(' + manual.yaw + 'rad)';
  }
  function click(e) {
    if (probe(e)) return;
    const u = get(scene.hit(e.clientX, e.clientY));
    const now = performance.now();
    if (!u) {
      const twice =
        lastTap?.ground &&
        now - lastTap.time < 330 &&
        Math.hypot(lastTap.x - e.clientX, lastTap.y - e.clientY) < 16;
      clear();
      const p = scene.pick(e.clientX, e.clientY);
      const ore = p && deposits().find((d) => d.x === p.x && d.y === p.y);
      if (ore) {
        enter();
        mineral = p;
        ui();
      } else if (twice) {
        if (p) centre(p.x, p.y, Math.max(4.5, (manual || pose()).width * 0.72));
      } else lastTap = { time: now, ground: true, x: e.clientX, y: e.clientY };
      return;
    }
    if (lastTap?.id === u.id && now - lastTap.time < 380) {
      lastTap = null;
      locate(u, true);
      return;
    }
    enter();
    detach();
    mineral = null;
    chosen = u.id;
    lastTap = { id: u.id, time: now };
    ui();
  }
  const local = (el, e) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };
  field.oncontextmenu = (e) => e.preventDefault();
  field.onpointerdown = (e) => {
    if (e.button > 2 || points.size >= 2) return;
    field.setPointerCapture(e.pointerId);
    const p = local(field, e);
    points.set(e.pointerId, p);
    drag = points.size > 1;
    origin = { ...p, rotate: e.button === 2 || e.altKey, button: e.button };
    if (drag) lastTap = null;
  };
  field.onpointermove = (e) => {
    const prev = points.get(e.pointerId);
    if (!prev) return;
    const p = local(field, e);
    if (!drag && distance(p, origin) < 4) return;
    drag = true;
    field.classList.add('drag');
    if (points.size === 2) {
      const [a, b] = points.values();
      const old = halfway(a, b),
        span = distance(a, b),
        angle = bearing(a, b);
      points.set(e.pointerId, p);
      const [c, d] = points.values(),
        center = halfway(c, d);
      const next = distance(c, d);
      enter();
      glide = null;
      if (span > 8 && next > 8) {
        const shift = offset(manual, old.x, old.y, manual.width / field.clientWidth);
        spin(arc(bearing(c, d) - angle), 0);
        zoom(span / next);
        if (!tracking) {
          manual.x += shift.x;
          manual.y += shift.y;
          translate(manual, -center.x, -center.y, manual.width / field.clientWidth);
          limit(manual);
        }
      }
      return;
    }
    points.set(e.pointerId, p);
    if (origin.rotate) spin((p.x - prev.x) * 0.006, (p.y - prev.y) * 0.005);
    else pan(prev.x - p.x, prev.y - p.y);
  };
  field.onpointerup =
    field.onpointercancel =
    field.onlostpointercapture =
      (e) => {
        if (!points.delete(e.pointerId)) return;
        if (!points.size) {
          field.classList.remove('drag');
          if (e.type === 'pointerup' && !drag && origin.button === 0) click(e);
        }
      };
  function pointMap(e) {
    const rect = map.getBoundingClientRect();
    enter();
    detach();
    manual.x = ((e.clientX - rect.left) / rect.width) * W - 0.5;
    manual.y = ((e.clientY - rect.top) / rect.height) * H - 0.5;
    if (manual.width > 40) manual.width = 18;
    limit(manual);
    change();
  }
  map.onpointerdown = (e) => {
    if (e.button !== 0 || mapPointer !== null) return;
    mapPointer = e.pointerId;
    map.setPointerCapture(e.pointerId);
    pointMap(e);
  };
  map.onpointermove = (e) => {
    if (mapPointer === e.pointerId) pointMap(e);
  };
  map.onlostpointercapture =
    map.onpointerup =
    map.onpointercancel =
      (e) => {
        if (e.pointerId === mapPointer) mapPointer = null;
      };
  for (const el of [field, map])
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = el === map ? { x: 0, y: 0 } : local(field, e);
        const delta = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1);
        zoom(Math.exp(clamp(delta * (e.ctrlKey ? 0.006 : 0.00165), -0.65, 0.65)), p.x, p.y);
      },
      { passive: false },
    );
  byId('help-open').onclick = () => {
    help.hidden = !help.hidden;
  };
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#help,#help-open')) help.hidden = true;
  });
  byId('return-auto').onclick = () => byId('auto').click();
  byId('north').onclick = north;
  free.onclick = () => {
    enter();
    detach();
    toast('拖动平移 · 滚轮缩放 · 右键旋转 · 双击跟随');
  };
  return {
    get pose() {
      return manual;
    },
    get active() {
      return !!manual;
    },
    get moving() {
      return !!(keys.size || glide);
    },
    get deposit() {
      return mineral && deposits().find((d) => d.x === mineral.x && d.y === mineral.y);
    },
    get chosen() {
      return chosen;
    },
    get tracking() {
      return tracking;
    },
    update,
    press,
    locate,
    follow,
    incident,
    north,
    reset,
    clear,
    stop,
    pin,
    recall,
    switchPins,
    survey,
  };
}
