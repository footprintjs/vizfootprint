import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import library from '../../../package.json' with { type: 'json' };
import { promote } from './promote.mjs';
import { packsOfRun } from './verify.mjs';

const env = { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_REPOSITORY: 'footprintjs/vizfootprint' };
const pack = { name: 'vizfootprint', version: '12.1.1' };

/** Stand-ins for all that is outside. They note what is asked of them. */
function outside(changes) {
  const asked = [];
  return {
    asked,
    run: (...call) => { asked.push(call); },
    packsOf: given => (assert.equal(given.GITHUB_REF, env.GITHUB_REF), [pack]),
    present: async one => one === pack,
    toLatest: async (one, { move }) => { move(`${one.name}@${one.version}`); return true; },
    ...changes,
  };
}

test('it moves the label of the version that this run has tested', async () => {
  const npm = outside();
  assert.deepEqual(await promote(env, npm), ['latest names vizfootprint@12.1.1 now.']);
  assert.deepEqual(npm.asked, [['npm', ['dist-tag', 'add', 'vizfootprint@12.1.1', 'latest', '--workspaces=false',
    '--registry=https://registry.npmjs.org/'], { stdio: 'inherit' }]]);
  assert.deepEqual(await promote(env, outside({ toLatest: async () => false })), ['latest names vizfootprint@12.1.1 already.']);
});

test('only a run by hand from main of this repository gets that far', async () => {
  for (const change of [{ GITHUB_EVENT_NAME: 'push' }, { GITHUB_REF: 'refs/heads/other' }, { GITHUB_REPOSITORY: 'other/vizfootprint' }]) {
    const npm = outside({ packsOf: () => assert.fail('read the packages') });
    await assert.rejects(promote({ ...env, ...change }, npm), /strictly equal/);
    assert.deepEqual(npm.asked, []);
  }
});

test('started by its address, or through a linked folder, it does its work and never ends green for nothing', t => {
  const dir = mkdtempSync(join(tmpdir(), 'viz-promote-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const real = fileURLToPath(new URL('.', import.meta.url));
  symlinkSync(real, join(dir, 'linked'));
  const start = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8', env: { GITHUB_EVENT_NAME: 'push' } });
  for (const args of [[join(real, 'promote.mjs')], [join(dir, 'linked', 'promote.mjs')], ['--preserve-symlinks-main', join(dir, 'linked', 'promote.mjs')]]) {
    const { status, stderr } = start(...args);
    assert.equal(status, 1, args.join(' '));
    assert.match(stderr, /workflow_dispatch/);
  }
  // Only looked at by another program, it does nothing.
  const looked = start('--input-type=module', '-e', `await import(${JSON.stringify(new URL('promote.mjs', import.meta.url).href)})`, 'a-word');
  assert.deepEqual([looked.status, looked.stdout, looked.stderr], [0, '', '']);
});

test('a version that npm does not serve stays without the label, and every later failure says that it is public', async () => {
  const absent = outside({ present: async () => false });
  await assert.rejects(promote(env, absent), /vizfootprint@12\.1\.1 is not on npm/);
  assert.deepEqual(absent.asked, []);
  const cause = new Error('HTTP 503');
  await assert.rejects(promote(env, outside({ toLatest: async () => { throw cause; } })), error =>
    error.message === 'vizfootprint@12.1.1 is on npm and stays there. HTTP 503' && error.cause === cause);
});

test('an archive of another commit, tree or run is refused', t => {
  const dir = mkdtempSync(join(tmpdir(), 'viz-promote-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = ref => execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim();
  const source = { head: git('HEAD'), tree: git('HEAD^{tree}'), run: '7', attempt: '1', node: 'v24.0.0' };
  const read = changes => {
    writeFileSync(join(dir, 'source.json'), JSON.stringify({ ...source, ...changes }));
    return () => packsOfRun({ VIZ_ARCHIVES: dir, RELEASE_VERSION: library.version, GITHUB_SHA: source.head, CHECK_RUN: '7' });
  };
  for (const other of [{ head: 'other' }, { tree: 'other' }, { run: '8' }]) assert.throws(read(other), /strictly equal/);
  // The right receipt gets past that, and then the archive itself is missing.
  assert.throws(read({}), { code: 'ENOENT' });
});
