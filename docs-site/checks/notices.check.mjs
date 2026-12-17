import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { notices } from '../scripts/third-party-notices.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const browser = ['react', 'react-dom', 'three', 'world-atlas', 'd3-geo', 'topojson-client'].map((name) => {
  const { version, license: identifier } = JSON.parse(read(`../node_modules/${name}/package.json`));
  return { name, version, identifier, text: read(`../node_modules/${name}/LICENSE`) };
});

test('the public notices retain complete licenses, including the atlas and search assets', () => {
  const output = notices(browser);
  for (const { name, version, text } of browser) {
    assert.ok(output.includes(`${name}@${version}`), name);
    assert.ok(output.includes(text), name);
  }
  for (const name of ['astro-expressive-code', '@expressive-code/core', '@expressive-code/plugin-frames']) {
    const { version } = JSON.parse(read('../node_modules/' + name + '/package.json'));
    assert.ok(output.includes(name + '@' + version));
    assert.ok(output.includes(read('../node_modules/' + name + '/LICENSE')));
  }
  assert.ok(output.includes(read('../../LICENSE')));
  assert.ok(output.includes(read('../node_modules/pagefind/LICENSE/LICENSE')));
});

test('package-specific notices include the separate Apache Arrow NOTICE and missing MIT texts', () => {
  const output = notices([...browser,
    { name: 'apache-arrow', version: '17.0.0', text: 'Arrow test license' },
    { name: '@duckdb/duckdb-wasm', version: '1.33.1-dev45.0', identifier: 'MIT' },
    { name: '@pagefind/default-ui', version: '1.6.0', identifier: 'MIT' },
  ]);
  assert.ok(output.includes(read('../../node_modules/apache-arrow/NOTICE.txt')));
  assert.match(output, /Stichting DuckDB Foundation\s+Permission is hereby granted/);
  assert.match(output, /@pagefind\/default-ui@1\.6\.0 \(MIT\)\s+pagefind\s+Copyright/);
});

test('an incomplete inventory or unknown license text stops publication', () => {
  assert.throws(() => notices(browser.filter((entry) => entry.name !== 'world-atlas')), /world-atlas/);
  assert.throws(() => notices([...browser, { name: 'other', version: '1.0.0', identifier: 'MIT' }]), /other@1.0.0/);
  assert.throws(() => notices([...browser, { name: '@duckdb/duckdb-wasm', version: '2.0.0', identifier: 'MIT' }]), /duckdb-wasm@2.0.0/);
});
