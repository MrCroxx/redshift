import { formations, factions, mapNames, caldera, names } from '../../roster.js';

// The hash is also a shareable link into an offline file. Only the index
// chooses sides. Replays always take both their roster and map from the tape.
export function chooseMatch(record, select, initialCue) {
  const hash = location.hash.slice(1),
    params = new URLSearchParams(hash);
  const scene = params.get('cue') || (hash.includes('=') ? '' : hash);
  let list = record?.matches;
  if (!list && record) list = [record];
  if (!list) {
    const other = factions.flatMap((a) => factions.map((b) => ({ factions: [a, b], map: 'basin' })));
    const all = [...other, ...other.map((o) => ({ ...o, map: 'rift' }))];
    const extra = all.filter(
      (setup) =>
        !formations.some((f) => f.map === setup.map && f.factions.join() === setup.factions.join()),
    );
    list = [...formations, ...extra, caldera, null].map((setup) => ({ setup }));
  }
  const title = ({ setup }, i) =>
    !setup
      ? '人类 · 经典规则'
      : (record ? String(i + 1).padStart(2, '0') + '　' : '') +
        setup.factions.map((f) => names[f]).join(' / ') +
        ' · ' +
        mapNames[setup.map];
  for (const [i, m] of list.entries()) select.add(new Option(title(m, i), i + 1));
  const cue = scene || initialCue;
  let wanted = Number(params.get('match'));
  if (!record && ['classic', 'trace', 'scan', 'sight', '80', '90', '110'].includes(scene))
    wanted = list.length;
  else if (!params.has('match') && record?.matches && cue)
    wanted = 1 + list.findIndex((m) => Object.hasOwn(m, cue));
  const index = Number.isInteger(wanted) && wanted > 0 && wanted <= list.length ? wanted - 1 : 0;
  select.selectedIndex = index;
  select.hidden = list.length < 2;
  select.onchange = () => {
    if (select.selectedIndex === index) return;
    location.hash = 'match=' + select.value;
  };
  window.addEventListener('hashchange', () => location.reload());
  const match = list[index];
  return { log: record ? match : null, setup: match.setup, scene, index };
}
