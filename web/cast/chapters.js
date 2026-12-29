import { byId, clock, icon } from './common.js';

// A chapter has one action, shared by a tick on the filmstrip and an
// accessible, time-ordered menu. Never retain a label across a POV switch.
export function chapters(log, highlights) {
  const clips = byId('cuts'),
    menu = byId('chapter-list'),
    button = byId('chapters-open'),
    group = byId('chapters');
  for (const [id, glyph] of Object.entries({
    again: 'restart',
    full: 'expand',
    'layers-toggle': 'layers',
    'chapters-open': 'chapter',
    'guide-open': 'book',
  })) {
    const el = byId(id);
    el.insertAdjacentHTML('afterbegin', icon(glyph));
  }
  if (!log) {
    group.hidden = true;
    group.after(clips);
    return () => {};
  }
  document.querySelector('main').classList.add('recorded');
  const entries = Array.from(clips.children, (el) => ({
    el,
    title: el.textContent,
    tick: log[el.id === 'moments' ? 'combat' : el.id]?.tick,
  }))
    .filter(({ tick }) => Number.isInteger(tick) && tick >= 0 && tick <= log.tick)
    .sort((a, b) => a.tick - b.tick);
  for (const { el } of entries) clips.append(el);
  // Tactical studies are also reachable via the layer menu. List them
  // here without duplicating timeline pins or moving those controls.
  const studies = highlights
    .filter((k) => log[k])
    .map((k) => ({
      el: byId(k),
      title: byId(k).firstChild.textContent,
      tick: log[k].tick,
      layer: true,
    }));
  let shown = [];
  function opened(value) {
    menu.hidden = !value;
    button.setAttribute('aria-expanded', String(value));
  }
  function arrange() {
    const width = clips.clientWidth;
    if (!width || !shown.length) return;
    // Two cues seconds apart can be nearly coincident on a phone.
    // Place neighbours on separate rows so neither drifts in time.
    const ends = [];
    // Keep every cue in the accessible list. On narrow screens, reserve
    // the filmstrip for combat and scouting before placing craft studies.
    // Otherwise a stack of simultaneous build orders covers the minimap.
    const compact = window.matchMedia('(max-width:700px)').matches;
    const primary = [
      'crossfire',
      'discovery',
      'response',
      'airbattle',
      'signature',
      'moments',
      'expansion',
      'rebuild',
      'advanced',
    ];
    const rank = ({ el }) => (primary.includes(el.id) ? primary.indexOf(el.id) : primary.length);
    for (const { el, tick } of [...shown].sort((a, b) => rank(a) - rank(b) || a.tick - b.tick)) {
      const position = tick / Math.max(1, log.tick);
      const x = width * position;
      let lane = ends.findIndex((xs) => xs.every((other) => Math.abs(x - other) >= 18));
      if (lane < 0) lane = ends.length;
      // Too close to the edge or another active pin. Its exact timestamp
      // is still clickable in the menu and safe to open via the URL.
      el.style.display = lane >= (compact ? 2 : 5) || x < 4 || width - x < 4 ? 'none' : '';
      if (el.style.display) continue;
      (ends[lane] ??= []).push(x);
      el.style.left = position * 100 + '%';
      el.style.bottom = lane * 14 + 'px';
      const half = Math.min(76, width / 2);
      el.style.setProperty('--nudge', Math.min(width - half, Math.max(half, x)) - x + 'px');
    }
  }
  const size = new ResizeObserver(arrange);
  size.observe(clips);
  group.addEventListener('keydown', (e) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    opened(true);
    const items = Array.from(menu.children);
    const at = items.indexOf(e.target),
      n = items.length;
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? n - 1
          : e.key === 'ArrowUp'
            ? at <= 0
              ? n - 1
              : at - 1
            : (at + 1) % n;
    items[next]?.focus();
  });
  button.onclick = () => opened(menu.hidden);
  document.addEventListener('pointerdown', (e) => {
    if (!group.contains(e.target) && !menu.hidden) opened(false);
  });
  document.addEventListener('focusin', (e) => {
    if (!group.contains(e.target) && !menu.hidden) opened(false);
  });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !menu.hidden) {
        opened(false);
        button.focus({ preventScroll: true });
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  return () => {
    opened(false);
    shown = entries.filter(({ el }) => !el.hidden);
    group.hidden = !shown.length;
    for (const { el } of entries)
      if (el.hidden) {
        el.removeAttribute('aria-label');
        el.removeAttribute('data-label');
        el.removeAttribute('style');
      }
    const items = group.hidden
      ? []
      : [...shown, ...studies.filter(({ el }) => !el.hidden)].sort((a, b) => a.tick - b.tick);
    menu.replaceChildren(
      ...items.map(({ el, title, tick, layer }) => {
        const item = document.createElement('button');
        const time = document.createElement('span');
        time.textContent = clock(tick);
        item.dataset.chapter = el.id;
        item.append(time, title);
        if (!layer) {
          const label = clock(tick) + '　' + title;
          el.dataset.label = label;
          el.setAttribute('aria-label', label);
        }
        item.onclick = () => {
          opened(false);
          button.focus({ preventScroll: true });
          el.click();
        };
        return item;
      }),
    );
    arrange();
  };
}
