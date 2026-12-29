const { build } = require('esbuild');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

async function verifyRigs(browser, filename, additional) {
  const html = readFileSync(filename, 'utf8');
  const core = html.match(/id="core">([^<]+)/)[1];
  const record = JSON.parse(html.match(/id="record">([^<]+)/)[1]);
  const matches = record.matches ?? [record];
  if (additional) {
    const second = readFileSync(additional, 'utf8');
    assert.equal(second.match(/id="core">([^<]+)/)[1], core);
    matches.push(JSON.parse(second.match(/id="record">([^<]+)/)[1]));
  }
  const bundle = await build({
    entryPoints: [require.resolve('./field-models.js')],
    bundle: true,
    format: 'iife',
    globalName: 'rigs',
    loader: { '.ao': 'binary', '.jpg': 'dataurl' },
    write: false,
  });
  const page = await browser.newPage({ offline: true });
  try {
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const bytes = await page.evaluateHandle(
      (raw) => Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
      core,
    );
    const result = await page.evaluate((bytes) => rigs.verify(bytes), bytes);
    assert.deepEqual(result, { count: 184, ranged: 100 });
    assert.equal(await page.evaluate((bytes) => rigs.verifyConstruction(bytes), bytes), 78);
    const shots = await page.evaluate(
      ([bytes, matches]) => rigs.verifyBattles(bytes, matches),
      [bytes, matches],
    );
    assert(shots.ranged > 0 && shots.snaps > 0 && shots.flak > 0);
    if (additional)
      for (const k of ['falcon', 'condor', 'wasp', 'medusa', 'razor', 'eclipse'])
        assert(shots.fired.includes(k), k);
    console.log('Checked 92 models at both LODs in 16 poses and real combat', shots);
  } finally {
    await page.close();
  }
}
module.exports = { verifyRigs };
