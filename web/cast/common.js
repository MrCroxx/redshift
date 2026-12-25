import { HZ } from '../../engine.js';
import { names, technology } from '../../roster.js';
import { unitName, projectName } from '../expedition/lexicon.js';
import { portrait } from './sheet.js';

export const byId = (id) => document.getElementById(id);
export const clock = (tick) => {
  const sec = Math.floor(tick / HZ);
  return [Math.floor(sec / 60), sec % 60].map((v) => String(v).padStart(2, '0')).join(':');
};
export const stamp = (tick) => clock(tick) + '.' + Math.floor(tick % HZ);
export const seconds = (ticks) => (ticks / HZ).toFixed(1) + 's';
export const faction = (s) => names[s.faction];

// All markup here is fixed vocabulary or bounded numeric simulation data.
// In particular, labels from untrusted agent logs are never inserted as HTML.
const icons = {
  restart: '<path d="M4 5v6h6M4 11a8 8 0 1 1 2.2 6"/>',
  expand: '<path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5"/>',
  layers: '<path d="m2.5 8 9.5-5 9.5 5-9.5 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  chapter: '<path d="M4 5h16v14H4zM9 5v14m11-8H9"/>',
  book: '<path d="M3 4q6-1 9 2 3-3 9-2v15q-5-1-9 2-4-3-9-2Zm9 2v15"/>',
  human:
    '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 0 23 7V18L18 21V9L15 7V22L12 24L9 22V7L6 9V21L1 18V7ZM12 4 10 5.5 12 7 14 5.5Z"/>',
  array:
    '<path fill="currentColor" stroke="none" d="M1 1 10 12V22L7 20V13L1 6ZM6 1 12 9 18 1 17 8 13.5 12V23L12 24 10.5 23V12L7 8ZM23 1V6L17 13V20L14 22V12Z"/>',
  shell:
    '<path d="M21.5 16.5A10.3 10.3 0 1 0 6 20Q10 23 15 20Q21 16 18 10Q15 4.7 10 7Q5.4 9 7 14Q9 18 13 16Q16 14.4 14 12Q12 10 11 12.6" stroke-width="2.5"/><path d="M15 20Q21 22 23 17L18 16M4 9 1.8 9M13.5 3V1"/>',
  materials:
    '<path d="M2 14 8 4 13 3 21 11 16 21 6 21Z" fill="currentColor" fill-opacity=".19"/><path d="m2 14 8 1 6 6m-6-6 3-12m-3 12 11-4"/>',
  precision:
    '<path d="m12 1 8 7-8 15L4 8Z" fill="currentColor" fill-opacity=".22"/><path d="m12 1 3 7-3 15L9 8ZM4 8h16"/>',
  workers:
    '<path d="m3 13 1-5h11v5h3V6l4 5v6H2v-4Zm3 4a2.5 2.5 0 1 0 3.5 0m5 0a2.5 2.5 0 1 0 3.5 0M7 10v2m4-2v2"/>',
  army: '<path d="m2 12 10-8 10 8M2 19l10-8 10 8" stroke-width="3"/><path d="m12 16 3 3-3 3-3-3Z" fill="currentColor" stroke="none"/>',
  lost: '<path d="m2 2 20 20M2 22l7-7m6-6 7-7M2 7V2h5m10 0h5v5M6 21l-3-3m15 3 3-3"/>',
  jobs: '<path d="m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  economy: '<path d="M3 9v11m6-7v7m6-12v12m6-16v16M2 20h20"/>',
  target: '<circle cx="12" cy="12" r="7.6"/><path d="M1 12h6m10 0h6M12 1v6m0 10v6"/>',
  free: '<path d="M1 12h22M12 1v22M5 8l-4 4 4 4m14-8 4 4-4 4M8 5l4-4 4 4M8 19l4 4 4-4"/>',
  film: '<path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M5 12h14"/>',
  sheet: '<path d="M2 3v18h20M6 15l5-6 4 3 6-8m-5 0h5v5"/>',
  collapsed: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5M12 4v16"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  sight: '<path d="M1 12q11-15 22 0-11 15-22 0Z"/><circle cx="12" cy="12" r="3"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  back: '<path d="M5 4v6h6M5 10a8 8 0 1 1 2 8"/>',
  bars: '<path d="M3 8h8m4 0h6M3 16h4m4 0h10" stroke-width="3"/>',
  hq: '<path d="M3 20V7l9-5 9 5v13h-6v-8H9v8Z"/>',
};
export const icon = (key) =>
  `<svg aria-hidden="true" class="glyph ico-${key}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${icons[key]}</svg>`;

export const eventText = {
  lost: '被摧毁',
  built: '建成',
  trained: '出厂',
  repaired: '恢复作战',
  disabled: '失能',
  converted: '改装完成',
  boarded: '乘员接管',
  exited: '乘员离壳',
  delivery: '资源入库',
  salvaged: '装载残骸',
  withdrawn: '撤离',
  researched: '研发完成',
};
export function eventRow(e, i) {
  return `<button class="incident side-${e.team} is-${e.type}" data-incident="${i}" title="${faction(e)} · ${unitName(e)} #${e.id}　回看现场">
    <small>${clock(e.tick)}</small>${portrait(e)}<span>${e.type === 'researched' ? projectName(technology[e.amount - 1], e.faction) : unitName(e)}</span><b>${e.type === 'delivery' ? '+' + e.amount : eventText[e.type]}</b>
  </button>`;
}
export function percent(n) {
  return Math.max(0, Math.min(100, Math.round(n * 100))) + '%';
}
export const statusOf = (u) =>
  u.build
    ? u.growing
      ? '自行生长'
      : u.builder
        ? '建造中'
        : '停工待援'
    : u.down
      ? '失能'
      : u.vacant
        ? '空壳'
        : u.refit
          ? '改装中'
          : u.deploy
            ? '切换中'
            : u.siege
              ? '架设'
              : u.station
                ? '观测中'
                : u.silent
                  ? '静默'
                  : u.project
                    ? '研发中'
                    : u.queue?.length
                      ? '生产中'
                      : u.order === 'mine'
                        ? u.cargo
                          ? u.work
                            ? '卸矿'
                            : '运矿'
                          : u.work
                            ? '采掘'
                            : '前往矿脉'
                        : {
                            idle: '待命',
                            build: u.site ? '施工 / 接替' : '运送建材',
                            salvage: '回收待命',
                            move: '移动',
                            push: '推进',
                            focus: '集火',
                            link: u.sources?.[0] ? '接入生产' : '前往接入',
                            repair: u.work ? '抢修' : '前往抢修',
                            board: '接管',
                            leave: '离壳',
                            stop: '停驻',
                          }[u.order] || '目视';
export const jobLabels = {
  train: '生产',
  build: '建造',
  dispatch: '运送建材',
  research: '研究',
  repair: '抢修',
  refit: '改装',
  leave: '离壳',
  board: '接管',
};
export const etaText = (job) =>
  job.stalled
    ? '停工待援'
    : job.blocked
      ? job.type === 'train'
        ? '等待出厂'
        : '等待空位'
      : job.moving
        ? '前往中'
        : seconds(job.eta);
export function fill(value, cls = '') {
  return `<span class="meter ${cls}"><i style="width:${percent(value)}"></i></span>`;
}
export function updateText(node, text) {
  if (node.textContent !== String(text)) node.textContent = text;
}
