// The last job of a publication: both public installs have passed, so this version becomes the default one.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { moveLatest } from './latest.mjs';
import { existing } from './registry.mjs';
import { packsOfRun, registry, repo } from './verify.mjs';

export async function promote(env, { run = execFileSync, packsOf = packsOfRun, present = existing, toLatest = moveLatest } = {}) {
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.GITHUB_REPOSITORY, repo);
  const move = spec => run('npm', ['dist-tag', 'add', spec, 'latest', '--workspaces=false', '--registry=' + registry],
    { stdio: 'inherit' });
  const told = [];
  for (const pack of packsOf(env)) {
    const spec = `${pack.name}@${pack.version}`;
    assert(await present(pack), spec + ' is not on npm');
    const moved = await toLatest(pack, { move }).catch(cause => {
      throw new Error(`${spec} is on npm and stays there. ${cause.message}`, { cause });
    });
    told.push(`latest names ${spec} ${moved ? 'now' : 'already'}.`);
  }
  return told;
}

// Node may have been given this file through a linked folder, so the real places are compared.
const [started, own] = [process.argv[1] ?? '', fileURLToPath(import.meta.url)];
const isStarted = existsSync(started) && realpathSync(started) === realpathSync(own);
if (isStarted) console.log((await promote(process.env)).join('\n'));
