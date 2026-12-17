/** Turn Vite's client inventory into the notices linked from the site footer. */
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const site = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, site), 'utf8').trim();
const own = read('../LICENSE');
const mit = (credit) => own.replace(/^Copyright .+$/m, credit);
const pagefind = read('node_modules/pagefind/LICENSE/LICENSE');

// These two npm packages omit the text. Pagefind distributes its license with the
// search indexer. DuckDB's copyright comes from https://github.com/duckdb/duckdb-wasm/blob/main/LICENSE.
function license({ name, version, identifier, text }) {
  if (text?.trim()) return text;
  if (identifier === 'MIT') {
    if (name === '@pagefind/default-ui') return pagefind;
    if (name === '@duckdb/duckdb-wasm' && version === '1.33.1-dev45.0') {
      return mit('Copyright 2018-2025 Stichting DuckDB Foundation');
    }
  }
  throw new Error(`Missing license text for ${name}@${version}`);
}

export function notices(entries) {
  // A server-only inventory would miss both the browser runtime and map data.
  for (const required of ['react', 'react-dom', 'three', 'world-atlas', 'd3-geo', 'topojson-client']) {
    if (!entries.some(({ name }) => name === required)) throw new Error(`Missing client license for ${required}`);
  }
  const parts = ['VizFootprint website', own, 'Third-party notices'];
  for (const entry of entries) {
    const { name, version, identifier } = entry;
    parts.push(`${name}@${version}${identifier ? ' (' + identifier + ')' : ''}`, license(entry));
    // Arrow is pulled in through the root package's DuckDB integration.
    if (name === 'apache-arrow') parts.push(read('../node_modules/apache-arrow/NOTICE.txt'));
    if (name === '@duckdb/duckdb-wasm') {
      // Both are embedded in duckdb-browser.mjs. See its source map and
      // https://github.com/GoogleChromeLabs/wasm-feature-detect/blob/main/LICENSE.
      parts.push('web-worker (Copyright 2020 Google LLC) and wasm-feature-detect (Copyright 2017 Google Inc.)',
        'Apache License, Version 2.0. See the Apache license reproduced below.',
        read('../node_modules/flatbuffers/LICENSE'));
    }
  }
  // Astro emits code highlighting CSS and JavaScript outside Vite's graph.
  for (const name of ['astro-expressive-code', 'expressive-code', '@expressive-code/core',
    '@expressive-code/plugin-frames', '@expressive-code/plugin-shiki', '@expressive-code/plugin-text-markers']) {
    if (entries.some(entry => entry.name === name)) continue;
    const { version } = JSON.parse(read('node_modules/' + name + '/package.json'));
    parts.push(name + '@' + version, read('node_modules/' + name + '/LICENSE'));
  }
  // Pagefind writes its own assets after Vite runs. Its UI also embeds code
  // from the following packages. See @pagefind/default-ui/npm_dist/mjs/ui-core.mjs
  // and https://github.com/sveltejs/svelte/blob/svelte@4.2.20/LICENSE.md.
  parts.push('Pagefind search', pagefind, read('node_modules/pagefind/LICENSE/LICENSE-vscode-ripgrep'),
    'mark.js', mit('Copyright (c) 2014–2018, Julian Kühnel'),
    'Svelte', mit('Copyright (c) 2016-23 [these people](https://github.com/sveltejs/svelte/graphs/contributors)'));
  for (const name of ['bcp-47', 'is-alphabetical', 'is-alphanumerical', 'is-decimal']) {
    parts.push(name, read(`node_modules/${name}/license`));
  }
  return parts.join('\n\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const inventory = 'dist/bundled-licenses.json';
  const text = notices(JSON.parse(read(inventory)));
  writeFileSync(new URL('dist/third-party-notices.txt', site), text);
  unlinkSync(new URL(inventory, site));
}
