// Optional offline art bake. The shipped spectator never starts another
// renderer for its icons. Rebuild after a model or field guide order change.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
const sheets = process.argv.includes('--sheets');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: [
    '--enable-unsafe-swiftshader',
    ...(process.env.CHROMIUM_ANGLE ? ['--use-angle=' + process.env.CHROMIUM_ANGLE] : []),
  ],
});
try {
  const page = await browser.newPage({ offline: true });
  const bundle = await build({
    entryPoints: [sheets ? 'art/source/sheets.js' : 'art/source/portraits.js'],
    bundle: true,
    loader: { '.jpg': 'dataurl', '.ao': 'binary' },
    format: 'iife',
    write: false,
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const outputs = sheets ? ['aircraft', 'breakthrough'] : ['portraits'];
  for (const name of outputs) {
    const data = await page.evaluate((id) => window.bake(id), name);
    const format = sheets ? 'png' : 'webp';
    if (!data.startsWith('data:image/' + format + ';base64,')) throw Error('Expected ' + format);
    const bytes = Buffer.from(data.split(',')[1], 'base64');
    const file = sheets ? 'docs/design/art/' + name + '.png' : 'web/cast/portraits.webp';
    writeFileSync(file, bytes);
    console.log(file, bytes.length);
  }
} finally {
  await browser.close();
}
