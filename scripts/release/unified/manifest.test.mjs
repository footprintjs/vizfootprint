import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { lockstepProblems, publicationProblems, readRelease } from '../lockstep.mjs';
import { publicManifest } from './manifest.mjs';

const inputs = readRelease(fileURLToPath(new URL('../../../', import.meta.url)));

it('maps built entries under the public name without exporting workspace manifests', () => {
  const result = publicManifest(inputs);
  expect(result.exports).toEqual(inputs.packages[0].manifest.exports);
  expect(result.exports['./session']).toEqual(inputs.packages[0].manifest.exports['./session']);
  for (const [dir, prefix] of [['ui', 'ui'], ['studio', 'studio'], ['bridges/vega-lite', 'vega-lite']]) {
    const entries = inputs.packages.find(pkg => pkg.dir === dir).manifest.exports;
    expect(result.exports['./' + prefix + '/package.json']).toBeUndefined();
    for (const [key, value] of Object.entries(entries)) {
      if (key === './package.json') continue;
      const target = result.exports['./' + prefix + key.slice(1)];
      expect(JSON.stringify(target)).toBe(JSON.stringify(value).replaceAll('"./', '"./' + dir + '/'));
    }
  }
});

it('detects stale exports and repairs them without mutating the input', () => {
  const release = structuredClone(inputs);
  const paths = release.packages[0].manifest.exports;
  delete paths['./ui'];
  paths['./studio/stale'] = './studio/removed.js';
  expect(lockstepProblems(release)).toContainEqual(expect.stringContaining('exports:sync'));
  expect(publicManifest(release).exports).toEqual(inputs.packages[0].manifest.exports);
  expect(paths['./ui']).toBeUndefined();
});

it.each(['../escape.js', './dist/../../escape.js'])('rejects invalid target %s', target => {
  const release = structuredClone(inputs);
  release.packages[1].manifest.exports['./test'] = { import: target };
  expect(() => publicManifest(release)).toThrow(/Invalid workspace target/);
});

it('refreshes StoryDeck through the same development alias in the root and Studio', () => {
  const root = inputs.packages[0].manifest.devDependencies.storydeck;
  expect(root).toMatch(/^npm:footprint-storydeck@/);
  expect(root).toBe(inputs.packages.find(pkg => pkg.dir === 'studio').manifest.devDependencies.storydeck);
});

it('keeps all renderer peers optional and rejects a second publication target', () => {
  const release = structuredClone(inputs);
  const { peerDependenciesMeta } = release.packages[0].manifest;
  for (const name of ['react', 'react-dom', 'storydeck', 'vega', 'vega-lite']) {
    expect(peerDependenciesMeta[name]?.optional, name).toBe(true);
  }
  expect(publicationProblems(release)).toEqual([]);
  release.packages[1].manifest.publishConfig = { access: 'public' };
  expect(publicationProblems(release)).toEqual(['vizfootprint-ui must be a private workspace']);
});
