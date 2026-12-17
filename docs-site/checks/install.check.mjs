import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ARCHIVE, installCommand } from '../src/docs/packages.ts';
import { snippet } from './support/page.mjs';

const manifest = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('both distribution modes install one VizFootprint package', () => {
  const { version } = manifest('../../package.json');
  assert.equal(ARCHIVE, `vizfootprint-${version}.tgz`);
  assert.equal(installCommand(false), `shasum -a 256 -c SHA256SUMS &&\n  npm install ./${ARCHIVE}`);
  assert.equal(installCommand(true), 'npm install vizfootprint');
  const { dependencies } = manifest('../package.json');
  assert.deepEqual(Object.keys(dependencies).filter((key) => key.startsWith('vizfootprint')), ['vizfootprint']);
  assert.equal(dependencies.vizfootprint, 'file:..');
});

test('the lazy imports resolve the same bar as the dashboard and a separate report reader', async () => {
  const { loadBar, loadReport } = await snippet('lazy.ts');
  const { VizBar } = await import('vizfootprint/ui');
  assert.equal(typeof VizBar, 'function');
  assert.equal((await loadBar()).default, VizBar);
  assert.equal(typeof (await loadReport()).ReportReader, 'function');
});

test('the renderer guide follows the supported Vega peer ranges', () => {
  const { peerDependencies, peerDependenciesMeta } = manifest('../../package.json');
  const guide = readFileSync(new URL('../src/content/docs/packages.mdx', import.meta.url), 'utf8');
  const { dependencies } = manifest('../../bridges/vega-lite/package.json');
  for (const name of ['vega', 'vega-lite']) {
    assert.equal(peerDependencies[name], '^' + dependencies[name]);
    assert.equal(peerDependenciesMeta[name].optional, true);
    assert.ok(guide.includes(`${name}@${peerDependencies[name]}`));
  }
});
