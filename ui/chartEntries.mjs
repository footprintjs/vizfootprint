import { readFileSync } from 'node:fs';
import { buildEntries } from '../scripts/release/unified/buildEntries.mjs';

// Standalone applications must remain independent of the shared chart chunks.
// Only the server adapter has a separate CommonJS build and no runtime imports.
const entries = buildEntries(new URL('package.json', import.meta.url));
export const screen = entries.find(entry => entry.commonJS);
const standalone = ({ source }) =>
  readFileSync(new URL(source, import.meta.url), 'utf8').startsWith('// @standalone ');
const browser = entries.filter(entry => !entry.commonJS);
export const standaloneEntries = browser.filter(standalone);

export const chartEntries = {
  entryPoints: Object.fromEntries(browser.filter(entry => !standalone(entry))
    .map(({ source, output }) => [output.slice('dist/'.length, -3), source])),
  outdir: 'dist',
  splitting: true,
  // Flat paths keep the optional scheduler next to each importer.
  chunkNames: 'chart-[hash]',
  metafile: true,
};
