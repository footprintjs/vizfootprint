import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyAssets } from './assets.mjs';

test('public release, archive and both checksum files must match before publishing', t => {
  const dir = mkdtempSync(join(tmpdir(), 'viz-assets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const assets = ['package.tgz', 'SHA256SUMS', 'SHA512SUMS'].map((name, id) => {
    writeFileSync(join(dir, name), String(id));
    return { id, name, state: 'uploaded', size: 1 };
  });
  const release = { tag_name: 'v1.0.0', draft: false, prerelease: false, assets };
  const check = (overrides, wrong) => verifyAssets({ ...release, ...overrides }, 'v1.0.0',
    [{ filename: 'package.tgz' }], dir, id => Buffer.from(String(id === wrong ? 9 : id)));
  check({ assets: [...assets].reverse() });
  for (const asset of assets) assert.throws(() => check({}, asset.id), /differs/);
  for (const bad of [{ draft: true }, { prerelease: true }, { tag_name: 'v0' },
    { assets: assets.slice(1) }, { assets: [...assets, assets[0]] }]) assert.throws(() => check(bad));
});
