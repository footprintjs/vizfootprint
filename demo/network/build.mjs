import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

/** The whole page as one HTML text. It loads nothing. */
export async function networkPage() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('main.jsx', import.meta.url))],
    bundle: true, write: false, minify: true, legalComments: 'inline', outfile: 'network.js', platform: 'browser', format: 'esm', target: 'es2022', jsx: 'automatic',
    external: ['@duckdb/duckdb-wasm'], // local rows only
    define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
  });
  const body = ext => outputFiles.find(file => file.path.endsWith(ext)).text;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>One network, three drawings · VizFootprint</title><style>${body('.css')}</style></head>
<body><h1>One network, three drawings</h1>
<p>Press a node or a line, or move with the arrow keys. Each drawing keeps its own steps.
<label>A drag <select id="drag"><option value="nearest">scrolls</option><option value="box">draws a box</option><option value="lasso">draws a line around nodes</option></select></label></p>
<main></main><script type="module">${body('.js').replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}
