import { verifyAssets } from './assets.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { checkRun, registry, repo, verifiedPacks } from './verify.mjs';
import { reconcile } from './registry.mjs';

const { GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_REPOSITORY, GITHUB_SHA: head,
  CHECK_RUN: run, RELEASE_VERSION: version, VIZ_ARCHIVES } = process.env;
const mode = process.argv[2];
assert(['preview', 'publish'].includes(mode));
assert.equal(GITHUB_EVENT_NAME, 'workflow_dispatch');
assert.equal(GITHUB_REF, 'refs/heads/main');
assert.equal(GITHUB_REPOSITORY, repo);
assert.match(run, /^[1-9]\d*$/);
const api = route => JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/' + route], { encoding: 'utf8' }));
const git = ref => execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim();
assert.equal(git('HEAD'), head);
assert.equal(api('git/ref/heads/main').object.sha, head);
const path = 'actions/runs/' + run;
const checks = api(path);
checkRun(checks, api(path + '/jobs?per_page=100').jobs, head, run);
const dir = resolve(VIZ_ARCHIVES);
const packs = verifiedPacks(dir, version, {
  head, tree: git('HEAD^{tree}'), run, attempt: String(checks.run_attempt),
});
function publish(pack, dry) {
  execFileSync('npm', ['publish', join(dir, pack.filename), '--ignore-scripts', '--workspaces=false',
    '--access=public', '--registry=' + registry, '--tag=next', ...(dry ? ['--dry-run'] : ['--provenance'])],
  { stdio: 'inherit' });
}
if (mode === 'publish') {
  const tag = `v${version}`;
  const target = api('git/ref/tags/' + tag).object;
  assert.equal(target.type, 'commit');
  assert.equal(target.sha, head, 'Release requires a matching direct tag');
  verifyAssets(api('releases/tags/' + tag), tag, packs, dir, id =>
    execFileSync('gh', ['api', 'repos/' + repo + '/releases/assets/' + id, '-H', 'Accept: application/octet-stream'],
      { maxBuffer: 64 * 1024 * 1024 }));
}
await reconcile(packs, {
  dryRun: pack => publish(pack, true),
  publish: mode === 'publish' ? pack => publish(pack, false) : undefined,
});
