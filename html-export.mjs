import { writeFileSync } from 'node:fs';

// Use the same Beijing time in the filename and tab on every build host.
export function writeTimestampedHtml(name, html, now = new Date()) {
  const local = new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, -1);
  const stamp = local.replaceAll('-', '').replaceAll(':', '').replace(/[T.]/g, '-');
  const stem = name.replace(/\.html?$/i, '') + '-' + stamp;
  const document = html.replace(
    '</title>',
    ` · ${local.replace('T', ' ')} UTC+8</title>\n<meta name="generated-at" content="${local}+08:00">`,
  );

  // Parallel exports can share a millisecond. Reserve the filename on creation.
  for (let n = 1; ; n++) {
    const output = stem + (n === 1 ? '' : '-' + n) + '.html';
    try {
      writeFileSync(output, document, { flag: 'wx' });
      return output;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}
