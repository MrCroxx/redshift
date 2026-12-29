import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { writeTimestampedHtml } from './html-export.mjs';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], { stdio: 'inherit' });
const bytes = readFileSync('target/wasm32-unknown-unknown/release/redshift.wasm');
const generatedAt = new Date();
for (const [entry, page] of [
  ['viewer', 'index'],
  ['showroom', 'showroom'],
  ['gothic', 'gothic'],
  ['codex', 'codex'],
]) {
  const bundle = await build({
    entryPoints: ['web/' + entry + '.js'],
    bundle: true,
    loader: { '.jpg': 'dataurl', '.ao': 'binary' },
    write: false,
    minify: true,
    format: 'iife',
    legalComments: 'inline',
  });
  const license = readFileSync('node_modules/three/LICENSE', 'utf8');
  const html = readFileSync('web/' + page + '.tpl', 'utf8')
    .replace('__CAST_CSS__', () =>
      ['spectator', 'guide', 'details']
        .map((file) => readFileSync('web/cast/' + file + '.css', 'utf8'))
        .join('\n')
        .replace('__PORTRAITS__', () => readFileSync('web/cast/portraits.webp').toString('base64')),
    )
    .replace('__CODEX_CSS__', () =>
      readFileSync('web/codex.css', 'utf8').replace('__PORTRAITS__', () =>
        readFileSync('web/cast/portraits.webp').toString('base64'),
      ),
    )
    .replace('__WASM__', () => bytes.toString('base64'))
    // Three's embedded GLSL contains line-ending spaces in its directives.
    .replace('__GAME__', () => bundle.outputFiles[0].text.replace(/[ \t]+$/gm, ''));
  const document = html + '\n<!--\n' + license + '-->\n';
  // Keep the checked-in entry points reproducible and archive each build separately.
  writeFileSync(page + '.html', document);
  console.log(writeTimestampedHtml(page, document, generatedAt));
}
