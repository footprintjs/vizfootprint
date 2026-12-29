// The last job of a publication: both public installs have passed, so this version becomes the default one.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { moveLatest } from './latest.mjs';
import { existing } from './registry.mjs';
import { packsOfRun, registry, repo } from './verify.mjs';

const { GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_REPOSITORY } = process.env;
assert.equal(GITHUB_EVENT_NAME, 'workflow_dispatch');
assert.equal(GITHUB_REF, 'refs/heads/main');
assert.equal(GITHUB_REPOSITORY, repo);

const move = spec => execFileSync('npm', ['dist-tag', 'add', spec, 'latest', '--workspaces=false', '--registry=' + registry],
  { stdio: 'inherit' });
for (const pack of packsOfRun(process.env)) {
  assert(await existing(pack), `${pack.name}@${pack.version} is not on npm`);
  const moved = await moveLatest(pack, { move });
  console.log(`latest names ${pack.name}@${pack.version}` + (moved ? ' now.' : ' already.'));
}
