// Optional offline art bake. The shipped spectator never starts another
// renderer for its icons. Rebuild after a model or field guide order change.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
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
    entryPoints: ['art/source/portraits.js'],
    bundle: true,
    loader: { '.jpg': 'dataurl', '.ao': 'binary' },
    format: 'iife',
    write: false,
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const base64 = await page.evaluate(() => window.bake());
  if (!base64.startsWith('data:image/webp;base64,')) throw Error('WebP is required');
  const bytes = Buffer.from(base64.split(',')[1], 'base64');
  writeFileSync('web/cast/portraits.webp', bytes);
  console.log('web/cast/portraits.webp', bytes.length);
} finally {
  await browser.close();
}
