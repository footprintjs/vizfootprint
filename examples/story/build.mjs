/**
 * THE BUILD — the loans story as ONE self-contained HTML file.
 *
 *   1. author: act the six beats on a real session in Node (`author.mjs`), so
 *      the log, the bookmarks and the saved selections are the library's own;
 *   2. payload: encode them with the data through the library's codec
 *      (`vizfootprint-ui/story/payload`, gzip then base64, refused past its
 *      ceiling) into the block the page reads on load;
 *   3. bundle: esbuild the page entry (React, the engine, the charts, the story
 *      stage and storydeck's scroll lens) into one script and one stylesheet;
 *   4. inline all three into one HTML document. No file beside it, no network.
 *
 * esbuild rather than the page README's Vite recipe: this repository already
 * bundles its demo and gallery with esbuild, and an inline script is all a
 * single-file page needs. The library packages resolve as a consumer resolves
 * them (their built `dist/`); the story page itself is the app layer's, read
 * from `studio/src` because CI does not build that workspace.
 *
 * Usage: npm run build:story [-- <out.html>]   (needs `npm run build && npm run build:ui` first)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import esbuild from 'esbuild';
import { encodeStoryPayload, formatBytes, storyPayloadScript } from 'vizfootprint-ui/story/payload';
import { authorStory } from './author.mjs';
import { DECLARED, SYNTHETIC_SENTENCE } from './def.mjs';
import { SEED } from './loans.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
export const DEFAULT_OUT = path.join(HERE, 'dist', 'index.html');
/** A single file that can still be mailed: the whole page, not only its payload, stays under this. */
export const PAGE_CEILING_BYTES = 10 * 1024 * 1024;

/**
 * footprintjs's data layer only lazily imports DuckDB-WASM; the memory engine never touches it (the demo's stub).
 *
 * @type {import('esbuild').Plugin}
 */
const stubDuckDb = {
  name: 'stub-duckdb-wasm',
  setup(build) {
    build.onResolve({ filter: /^@duckdb\/duckdb-wasm$/ }, (args) => ({ path: args.path, namespace: 'duckdb-stub' }));
    build.onLoad({ filter: /.*/, namespace: 'duckdb-stub' }, () => ({ contents: 'export default {};', loader: 'js' }));
  },
};

/**
 * The story page door, from the studio workspace's source.
 *
 * @type {import('esbuild').Plugin}
 */
const studioStory = {
  name: 'studio-story-source',
  setup(build) {
    build.onResolve({ filter: /^vizfootprint-studio\/story$/ }, () => ({ path: path.join(REPO, 'studio', 'src', 'story', 'index.ts') }));
  },
};

/**
 * Text that may sit inside a raw-text element without ending it early.
 *
 * @param {string} text
 * @param {'script' | 'style'} tag
 */
function inlineSafe(text, tag) {
  return text.replaceAll(`</${tag}`, `<\\/${tag}`).replaceAll('<!--', '<\\!--');
}

/**
 * The page's script and stylesheet, bundled.
 *
 * @returns {Promise<{ js: string, css: string }>}
 */
export async function bundlePage() {
  const result = await esbuild.build({
    entryPoints: [path.join(HERE, 'entry.tsx')],
    bundle: true,
    write: false,
    outdir: path.join(HERE, 'dist'),
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    jsx: 'automatic',
    minify: true,
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
    plugins: [stubDuckDb, studioStory],
  });
  const js = result.outputFiles.find((f) => f.path.endsWith('.js'));
  const css = result.outputFiles.find((f) => f.path.endsWith('.css'));
  if (js === undefined || css === undefined) throw new Error('esbuild produced no script or no stylesheet for the story page');
  return { js: js.text, css: css.text };
}

/**
 * The document, with everything inline.
 *
 * @param {{ js: string, css: string, payload: string }} parts
 */
export function pageHtml({ js, css, payload }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${DECLARED.title}</title>
<meta name="description" content="${SYNTHETIC_SENTENCE}">
<style>${inlineSafe(css, 'style')}</style>
</head>
<body>
<noscript><p>${SYNTHETIC_SENTENCE} This story replays its record on live charts, which needs JavaScript.</p></noscript>
<div id="root"></div>
${storyPayloadScript(payload)}
<script>${inlineSafe(js, 'script')}</script>
</body>
</html>
`;
}

/**
 * Build the page. Returns the HTML and what it is made of; writes nothing.
 *
 * @param {{ builtAt?: string }} [options]
 */
export async function buildStoryPage(options = {}) {
  const csv = readFileSync(path.join(HERE, 'data', 'loans.csv'), 'utf8');
  const sketch = readFileSync(path.join(HERE, 'sketch.svg'), 'utf8');
  const story = await authorStory(csv, sketch);
  const loans = csv.trim().split('\n').length - 1;
  const encoded = await encodeStoryPayload({
    log: story.log,
    bookmarks: story.bookmarks,
    saved: story.saved,
    meta: {
      title: DECLARED.title,
      builtAt: options.builtAt ?? new Date().toISOString().slice(0, 10),
      data: { via: 'inline', label: `example data, generated: ${String(loans)} loans from seed ${String(SEED)}` },
      notes: [SYNTHETIC_SENTENCE],
    },
    data: { csv, sketch },
  });
  if (!encoded.ok) throw new Error(encoded.sentence); // a file nobody can open is not a build that succeeded
  const { js, css } = await bundlePage();
  const html = pageHtml({ js, css, payload: encoded.text });
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > PAGE_CEILING_BYTES) throw new Error(`the story page is ${formatBytes(bytes)}, past the ${formatBytes(PAGE_CEILING_BYTES)} a single file is held to`);
  return { html, bytes, story, sizes: encoded.sizes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] ?? DEFAULT_OUT);
  const built = await buildStoryPage();
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, built.html);
  console.log(`payload: ${formatBytes(built.sizes.json)} → ${formatBytes(built.sizes.compressed)} gzipped → ${formatBytes(built.sizes.inlined)} inlined`);
  console.log(`${String(built.story.log.length)} commits, ${String(built.story.bookmarks.length)} beats, ${String(built.story.saved.length)} saved selections`);
  console.log(`wrote ${out} (${formatBytes(built.bytes)})`);
}
