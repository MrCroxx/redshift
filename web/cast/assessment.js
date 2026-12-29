import { signature } from '../../recon-replay.js';
import { evidenceNames, certainty, hypotheses } from '../../intelligence.js';
import { names } from '../../roster.js';
import { missions, reactions, modes, reasons, stances, signals } from '../../decisions.js';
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
function intelligence(s) {
  const p = s.plan,
    a = s.reaction,
    list = s.outlook || [];
  const r = p?.intel;
  const witness =
    list.find(
      (e) => e.side === r?.side && e.type === r?.type && e.source === r?.source && e.at >= r?.at,
    ) ?? list[0];
  if (!witness && !a && !p?.mission) return '';
  const plan =
    witness && r && witness.side === r.side && witness.type === r.type && witness.level === r.level
      ? reactions[r.action]
      : null;
  const clue = signature(s);
  const items = [...new Set([witness, clue, ...list].filter(Boolean))].slice(0, 3);
  const rows = items
    .map((w) => {
      const age = Math.max(0, Math.floor((s.tick - w.at) / 10));
      const subject = w.side == null ? '归属未知' : names[s.factions[w.side]];
      const model =
        w.count && w.kind !== 'factory'
          ? '地面部队'
          : w.kind
            ? unitName({ kind: w.kind, faction: s.factions[w.side] })
            : '';
      const source = [
        subject,
        model,
        w.count ? w.count + (w.kind === 'factory' ? ' 座' : ' 个单位') : '',
        evidenceNames[w.source],
      ]
        .filter(Boolean)
        .join(' · ');
      return `<button class="observation" data-reference="${list.indexOf(w)}" title="${source}　移到观测位置">
      <strong>${hypotheses[w.type]}</strong><span class="certainty ${w.level}">${certainty[w.level]}</span><time>${age ? age + ' 秒前' : '现在'}</time>
      <small>${source}</small>
    </button>`;
    })
    .join('');
  const observed =
    a?.report.count && a.report.kind !== 'factory'
      ? '地面部队'
      : a && unitName({ kind: a.report.kind, faction: s.factions[a.report.side] });
  const action = a?.kind
    ? unitName({ faction: s.faction, kind: a.kind })
    : a?.report.type === 'research'
      ? '压制研发区'
      : '袭扰分矿';
  return `<section class="briefing">
    <header>侦察情报<span>${missions[p?.mission] || ''}</span></header>
    ${rows}
    ${plan ? `<div class="estimate">当前意图<b>${plan}</b></div>` : ''}
    ${
      a
        ? `<button class="response" data-reference="evidence" title="回看发现时的视野"><time>${clock(a.evidence.tick)}</time><b>${observed}</b><span>回看发现</span></button>
    <button class="response order" data-reference="receipt" title="移到命令位置 · ${hypotheses[a.report.type]}"><time>${clock(a.tick)}</time><b>${action}</b><span>${a.status}</span></button>`
        : ''
    }
  </section>`;
}
export function assessment(s) {
  if (s.hidden || !s.strength || s.active === false) return '';
  const p = s.plan;
  const { own, visible } = s.strength;
  const enemies = visible.reduce((n, v) => n + v.army.units, 0);
  const strength = `<div class="estimate" title="当前目视的敌方机动火力单位，不含模糊信号">目视敌方战斗单位<b>${enemies || '未发现'}</b></div>
     <div class="estimate" title="单体持续输出估算，分别对装甲 2 的地面目标和无甲空中目标计算">地 / 空秒伤<b>${Math.round(own.army.groundDps)} / ${Math.round(own.army.airDps)}</b></div>`;
  const evidence = intelligence(s);
  if (!p) return '<section class="assessment">' + evidence + strength + '</section>';
  const gather = p.mode === 'muster' || (p.mode === 'regroup' && !p.theirs);
  const ratio = gather
    ? `${number(p.assembled)} / ${number(p.need)}`
    : `${number(p.ours)}　${p.theirs ? number(p.theirs) : '未知'}`;
  const counter = p.counter ? unitName({ kind: p.counter, faction: s.faction }) : null;
  return `<section class="assessment">
    <div class="posture"><span>AI</span><strong>${modes[p.mode]}</strong><time>${clock(p.tick)}</time></div>
    <p>${reasons[p.reason]}</p>
    ${p.opening ? `<div class="estimate">${stances[p.opening]}<b>${p.read === 'unknown' && p.intel ? hypotheses[p.intel.type] : (signals[p.read] ?? '')}</b></div>` : ''}
    <div class="estimate" title="按耐久、火力、装甲、冷却与抵达时间估算。敌方只计目视及尚未过期的目击，未发现时兵力未知。">
      ${gather ? '已集结 / 目标' : '局部战力　己 / 敌'}<b>${ratio}</b></div>
    <div class="estimate" title="约 7 秒内可开火的单位数。守备包括受派拦截的单位及矿区留守。">可参战 / 守备<b>${p.ready} / ${p.guards}</b></div>
    ${counter ? `<div class="estimate">优先补充<b>${counter}</b></div>` : ''}
    <div class="directives">${place(p.goal ?? p, 'goal', p.goal ? '目标' : gather ? '集结' : '战线')}${place(p.scout, 'scout', '侦察')}</div>
    ${evidence}
    ${strength}
  </section>`;
}
