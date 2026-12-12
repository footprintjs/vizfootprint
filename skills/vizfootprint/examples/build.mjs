// Run with Node after installing the example dependencies and esbuild.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = file => fileURLToPath(new URL(file, import.meta.url));
const result = await build({
  entryPoints: [path('browser.mjs')], outfile: 'example.js', write: false, bundle: true,
  platform: 'browser', format: 'iife', minify: true, legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
  external: ['@duckdb/duckdb-wasm'], // in-memory only
});
const asset = ext => result.outputFiles.find(file => file.path.endsWith(ext)).text;
const html = readFileSync(path('page.html'), 'utf8')
  .replace('/* STYLES */', () => asset('.css'))
  .replace('/* BUNDLE */', () => asset('.js').replace(/<\/script/gi, '<\\/script'));
writeFileSync('dashboard.html', html);
console.log('Open dashboard.html in a browser.');
