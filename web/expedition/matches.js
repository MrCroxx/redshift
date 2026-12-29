import { formations, factions, mapNames, caldera, names, openingNames } from '../../roster.js';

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
  const hasStyle = (style) => Object.hasOwn(openingNames, style);
  function title({ setup, names: players }, i, pov) {
    if (!setup) return names.human + ' · 经典规则';
    const number = record ? String(i + 1).padStart(2, '0') + '　' : '';
    if (
      players?.every(hasStyle) &&
      pov === -1 &&
      players.every((k) => ['rush', 'hold', 'expand'].includes(k))
    )
      return number + players.map((k) => openingNames[k]).join(' / ');
    const sides = setup.factions.map((f, t) => {
      const style = players?.[t];
      return names[f] + ((pov === -1 || t === pov) && hasStyle(style) ? '·' + openingNames[style] : '');
    });
    return number + sides.join(' / ') + ' · ' + mapNames[setup.map];
  }
  for (const [i, m] of list.entries()) select.add(new Option(title(m, i, -1), i + 1));
  function labelMatches(pov) {
    for (const [i, m] of list.entries()) select.options[i].textContent = title(m, i, pov);
    select.title = select.options[index].textContent;
  }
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
  labelMatches(-1);
  return { log: record ? match : null, setup: match.setup, scene, index, labelMatches };
}
