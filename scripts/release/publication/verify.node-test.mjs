import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { CHECKSUM_FILES, checksumText } from '../checksums.mjs';
import { writeSnapshot } from '../snapshot.mjs';
import { checkInventory, checkOrigin, checkRun, json, repo } from './verify.mjs';

const targets = [{ name: 'vizfootprint' }];
const jobs = ['Node 22', 'Node 24', 'installed-examples (22)', 'installed-examples (24)']
  .map(name => ({ name, conclusion: 'success' }));
const run = { repository: { full_name: repo }, path: '.github/workflows/checks.yml', event: 'push',
  head_branch: 'main', head_sha: 'commit', id: 123, conclusion: 'success' };

test('only completed main checks including both installed consumers qualify', () => {
  checkRun(run, jobs, 'commit', '123');
  for (const change of [{ event: 'pull_request' }, { head_branch: 'other' }, { head_sha: 'different' },
    { repository: { full_name: 'other' } }, { path: '.github/workflows/other.yml' }, { id: 55 }, { conclusion: 'failure' }]) {
    assert.throws(() => checkRun({ ...run, ...change }, jobs, 'commit', '123'));
  }
  for (const set of [jobs.slice(0, 3), [...jobs, jobs[0]], [{ ...jobs[0], conclusion: 'skipped' }, ...jobs.slice(1)]]) {
    assert.throws(() => checkRun(run, set, 'commit', '123'));
  }
});

test('source, tree, run and attempt must match the tested Node 24 snapshot', () => {
  const origin = { head: 'a', tree: 'b', run: '123', attempt: '1' };
  const source = { ...origin, node: 'v24.21.0' };
  checkOrigin(source, origin);
  for (const key of Object.keys(source)) assert.throws(() => checkOrigin({ ...source, [key]: 'different' }, origin));
});

test('only one matching root archive and its checksums qualify', t => {
  const root = mkdtempSync(join(tmpdir(), 'viz-inventory-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'snapshot');
  const packages = targets.map(({ name }) => ({ manifest: { name, exports: { '.': './index.js' } } }));
  const version = '1.0.0';
  const archives = targets.map(({ name }) => {
    const filename = name + '-' + version + '.tgz';
    const bytes = Buffer.from(name);
    const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
    const files = ['index.js', 'README.md', 'LICENSE'].map(path => ({ path }));
    return { filename, bytes, report: { name, version, filename, size: bytes.length, files, integrity } };
  });
  for (const [algorithm, file] of Object.entries(CHECKSUM_FILES))
    writeFileSync(join(root, file), checksumText(archives, algorithm));
  writeSnapshot(dir, root, archives, {});
  const reports = json(join(dir, 'npm-pack-all.json'));
  const { assets } = json(join(dir, 'source.json'));
  const check = (items = reports) => checkInventory(dir, items, assets, packages, version);
  assert.equal(check().length, 1);
  assert.throws(() => check([...reports, ...reports]));
  assert.throws(() => check(reports.slice(1)));
  for (const change of [{ version: 'wrong' }, { integrity: 'different' }, { name: 'extra' }, { files: [] }]) {
    assert.throws(() => check([{ ...reports[0], ...change }, ...reports.slice(1)]));
  }
  writeFileSync(join(dir, archives[0].filename), 'tampered bytes');
  assert.throws(() => check());
  writeFileSync(join(dir, archives[0].filename), archives[0].bytes);
  writeFileSync(join(dir, 'extra.tgz'), 'extra');
  assert.throws(() => check());
});
