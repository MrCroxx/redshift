import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], { stdio: 'inherit' });
const bytes = readFileSync('target/wasm32-unknown-unknown/release/redshift.wasm');
const bundle = await build({
  entryPoints: ['web/viewer.js'],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  legalComments: 'inline',
});
const license = readFileSync('node_modules/three/LICENSE', 'utf8');
const html = readFileSync('web/index.tpl', 'utf8')
  .replace('__WASM__', () => bytes.toString('base64'))
  .replace('__GAME__', () => bundle.outputFiles[0].text);
writeFileSync('index.html', html + '\n<!--\n' + license + '-->\n');
