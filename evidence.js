// A listening report spans a fixed 4×4 sector. A scan can resolve four
// smaller cells inside it. Evidence in one sector does not imply identity:
// an engine and a moving return can even originate on the same aerial decoy.
const tile = (v) => Math.floor((v + 0.5) / 4);
export const sector = (p) => tile(p.x) + ',' + tile(p.y);
export function evidence(view, point) {
  const key = sector(point);
  const reports = view.contacts.filter((c) => c.at === view.tick && sector(c) === key);
  const channels = new Set(reports.map((c) => c.channel));
  const seen = view.enemies.filter((u) => sector(u) === key);
  const classes = [
    ...new Set(
      reports
        .filter((c) => c.channel === 'scan' && (c.quality === 'class' || c.quality === 'layer'))
        .map((c) => c.band),
    ),
  ];
  const physical =
    channels.has('tremor') ||
    channels.has('work') ||
    classes.some((b) => b === 'foot' || b === 'ground' || b === 'vehicle' || b === 'mixed');
  const suggested = channels.has('sound') || channels.has('ground');
  const possibleFeint =
    suggested &&
    !physical &&
    (classes.includes('air') || (channels.has('sound') && channels.has('ground')));
  return { seen, classes, channels, physical, possibleFeint };
}
