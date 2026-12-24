import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeTimestampedHtml } from '../html-export.mjs';

const midnight = new Date('2026-12-31T16:00:00.007Z');
const page = '<title>REDSHIFT</title>';

function exportDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'redshift-export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('filename, tab title and metadata use the same Beijing time across a year boundary', (t) => {
  const dir = exportDir(t);
  const file = writeTimestampedHtml(join(dir, '抢修 1.2.html'), page, midnight);
  assert.equal(file, join(dir, '抢修 1.2-20270101-000000-007.html'));
  const html = readFileSync(file, 'utf8');
  assert.ok(html.includes('<title>REDSHIFT · 2027-01-01 00:00:00.007 UTC+8</title>'));
  const generated = html.match(/<meta name="generated-at" content="([^"]+)">/)[1];
  assert.equal(generated, '2027-01-01T00:00:00.007+08:00');
  assert.equal(Date.parse(generated), midnight.getTime());
});

test('exports in the same millisecond preserve all previous HTML files', (t) => {
  const stem = join(exportDir(t), 'Redshift');
  const files = [1, 2, 3].map((n) => writeTimestampedHtml(stem, page + n, midnight));
  assert.deepEqual(
    files,
    ['', '-2', '-3'].map((suffix) => stem + '-20270101-000000-007' + suffix + '.html'),
  );
  assert.deepEqual(
    files.map((file) => readFileSync(file, 'utf8').at(-1)),
    ['1', '2', '3'],
  );
});
