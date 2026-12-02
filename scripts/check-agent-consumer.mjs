import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Install the packed Viz candidate in a fresh consumer, reusing the check's local locked dependencies. */
export async function checkAgentConsumer(root, scratch, archive, run) {
  const consumer = join(scratch, 'selection-consumer');
  await mkdir(consumer);
  const manifest = {
    private: true,
    type: 'module',
    dependencies: {
      vizfootprint: 'file:' + archive,
      footprintjs: 'file:' + join(root, 'node_modules/footprintjs'),
      foottrace: 'file:' + join(root, 'node_modules/foottrace'),
    },
    overrides: { foottrace: '$foottrace' },
  };
  await writeFile(join(consumer, 'package.json'), JSON.stringify(manifest));
  run('npm', ['install', '--offline', '--ignore-scripts', '--legacy-peer-deps', '--install-links=false', '--no-audit', '--no-fund'], consumer);
  const installed = join(consumer, 'node_modules/vizfootprint');
  assert.ok((await lstat(installed)).isDirectory());
  const lock = JSON.parse(await readFile(join(consumer, 'package-lock.json'), 'utf8'));
  const integrity = 'sha512-' + createHash('sha512').update(await readFile(archive)).digest('base64');
  assert.equal(lock.packages['node_modules/vizfootprint'].integrity, integrity);
  await copyFile(join(installed, 'examples/selection-history.mjs'), join(consumer, 'selection-history.mjs'));
  const result = JSON.parse(run(process.execPath, ['selection-history.mjs'], consumer));
  assert.deepEqual(result, { tool: 'viz.selection_changes', value: 'Casual', commitId: 's1' });
  console.log('PASS installed scalar history through vizfootprint/agent', JSON.stringify(result));
  await copyFile(join(root, 'test/point-approval.consumer.mjs'), join(consumer, 'point-approval.consumer.mjs'));
  const approval = JSON.parse(run(process.execPath, ['--input-type=module', '-e', [
    "import { openPointApproval } from 'vizfootprint/agent';",
    "import { runPointApprovalConsumer } from './point-approval.consumer.mjs';",
    "console.log(JSON.stringify(await runPointApprovalConsumer(openPointApproval)));",
  ].join('\n')], consumer));
  assert.deepEqual(approval, { commitId: 's2', commits: 2, spent: true });
  console.log('PASS installed point approval through vizfootprint/agent', JSON.stringify(approval));
}
