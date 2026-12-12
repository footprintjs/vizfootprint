import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';

export async function educationPage({ live = false, findings = [] } = {}) {
  const output = await build({
    entryPoints: [fileURLToPath(new URL('main.jsx', import.meta.url))],
    bundle: true, write: false, minify: true, legalComments: 'inline', outfile: 'education.js',
    platform: 'browser', format: 'iife', target: 'es2022', logOverride: { 'empty-import-meta': 'silent' }, jsx: 'automatic',
    external: ['@duckdb/duckdb-wasm'], // local records only
    define: { '__SAVED_FINDINGS__': JSON.stringify(findings), '__LIVE_EDUCATION__': JSON.stringify(live), 'process.env.NODE_ENV': '"production"' },
  });
  const body = ext => output.outputFiles.find(f => f.path.endsWith(ext)).text;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>UAE Education · VizFootprint</title><style>${body('.css')}</style></head>
<body><div id="root"></div><script>${body('.js').replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!process.argv[2]) throw Error('Provide an output HTML path');
  await writeFile(process.argv[2], await educationPage());
}
