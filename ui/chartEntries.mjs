import { readFileSync } from 'node:fs';

// Package names, declaration paths and emitted files must agree even on a fresh install.
const { exports: entries } = JSON.parse(readFileSync(new URL('package.json', import.meta.url)));
const sources = Object.entries(entries).filter(([name, entry]) =>
  entry.types?.startsWith('./types/binding/') || name === './history' || name === './dense' ||
  ['.', './context', './facets', './candlestick', './reference', './accessibility', './infographic', './compose', './geo'].includes(name) || entry.types?.startsWith('./types/entries/'));

export const chartEntries = {
  entryPoints: Object.fromEntries(sources.map(([, entry]) => [
    entry.import.slice('./dist/'.length, -3),
    entry.types.replace('./types/', 'src/').replace('.d.ts', '.ts'),
  ])),
  outdir: 'dist',
  splitting: true,
  // Flat paths keep the optional scheduler next to each importer.
  chunkNames: 'chart-[hash]',
  metafile: true,
};
