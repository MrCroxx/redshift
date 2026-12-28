import { modes, reasons, stances, signals } from '../../decisions.js';
import { clock } from './common.js';
import { unitName } from '../../lexicon.js';

const place = (point, key, label) =>
  point
    ? `<button data-plan="${key}" title="移到${label}附近">${label}<b>${point.x} · ${point.y}</b></button>`
    : '';
const number = (value) => value.toFixed(1);

// Compact report in the formation drawer. The row above the divider is
// the selected commander's estimate at order time. The sighting count below
// is live optical intelligence, never the omniscient order of battle.
export function assessment(s) {
  if (s.hidden || !s.strength || s.active === false) return '';
  const p = s.plan;
  const { own, visible } = s.strength;
  const enemies = visible.reduce((n, v) => n + v.army.units, 0);
  const strength = `<div class="estimate" title="当前目视的敌方机动火力单位，不含模糊信号">目视敌方战斗单位<b>${enemies || '未发现'}</b></div>
     <div class="estimate" title="单体持续输出估算，分别对装甲 2 的地面目标和无甲空中目标计算">地 / 空秒伤<b>${Math.round(own.army.groundDps)} / ${Math.round(own.army.airDps)}</b></div>`;
  if (!p) return '<section class="assessment">' + strength + '</section>';
  const gather = p.mode === 'muster' || (p.mode === 'regroup' && !p.theirs);
  const ratio = gather
    ? `${number(p.assembled)} / ${number(p.need)}`
    : `${number(p.ours)}　${p.theirs ? number(p.theirs) : '未知'}`;
  const counter = p.counter ? unitName({ kind: p.counter, faction: s.faction }) : null;
  return `<section class="assessment">
    <div class="posture"><span>AI</span><strong>${modes[p.mode]}</strong><time>${clock(p.tick)}</time></div>
    <p>${reasons[p.reason]}</p>
    ${p.opening ? `<div class="estimate">${stances[p.opening]}<b>${signals[p.read] ?? ''}</b></div>` : ''}
    <div class="estimate" title="按耐久、火力、装甲、冷却与抵达时间估算。敌方只计目视及尚未过期的目击，未发现时兵力未知。">
      ${gather ? '已集结 / 目标' : '局部战力　己 / 敌'}<b>${ratio}</b></div>
    <div class="estimate" title="约 7 秒内可开火的单位数。守备包括受派拦截的单位及矿区留守。">可参战 / 守备<b>${p.ready} / ${p.guards}</b></div>
    ${counter ? `<div class="estimate">优先补充<b>${counter}</b></div>` : ''}
    <div class="directives">${place(p.goal ?? p, 'goal', p.goal ? '目标' : gather ? '集结' : '战线')}${place(p.scout, 'scout', '侦察')}</div>
    ${strength}
  </section>`;
}
