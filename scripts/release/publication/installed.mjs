import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { noExtras } from '../consumer/isolated.mjs';
import { json, packsOfRun, registry } from './verify.mjs';

const { RELEASE_VERSION: version } = process.env;
const packs = packsOfRun(process.env);
const cwd = mkdtempSync(join(tmpdir(), 'viz-public-'));
const runCommand = (command, args) => execFileSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, NODE_PATH: '' } });
try {
  writeFileSync(join(cwd, 'package.json'), '{"name":"viz-public-check","private":true}');
  runCommand('npm', ['install', '--strict-peer-deps', '--ignore-scripts', '--no-fund', '--no-audit',
    '--registry=' + registry, '--save-exact', ...packs.map(pack => pack.name + '@' + version)]);
  const { packages } = json(join(cwd, 'package-lock.json'));
  for (const pack of packs) {
    const installed = packages['node_modules/' + pack.name];
    const manifest = json(join(cwd, 'node_modules', pack.name, 'package.json'));
    assert.equal(manifest.scripts, undefined, 'workspace lifecycle scripts must stay in the checkout');
    assert.equal(manifest.workspaces, undefined);
    assert.equal(installed.version, version);
    assert.equal(installed.integrity, pack.integrity);
  }
  runCommand('npm', ['audit', 'signatures', '--registry=' + registry]);
  noExtras({ packages });
  runCommand(process.execPath, ['--input-type=module', '-e',
    "import 'vizfootprint'; import 'vizfootprint/session'; import 'vizfootprint/action-list'"]);
  runCommand('npm', ['install', '--strict-peer-deps', '--ignore-scripts', '--no-fund', '--no-audit',
    '--registry=' + registry, 'footprintjs@15.1.0', 'foottrace@3.4.0', 'react@19.3.1', 'react-dom@19.3.1']);
  noExtras(json(join(cwd, 'package-lock.json')), { react: true });
  runCommand(process.execPath, ['node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs']);
  runCommand(process.execPath, ['--input-type=module', '-e',
    "import 'vizfootprint/ui'; import 'vizfootprint/studio/workspace'; import 'vizfootprint/studio/report'"]);
  runCommand('npm', ['install', '--strict-peer-deps', '--ignore-scripts', '--no-fund', '--no-audit',
    '--registry=' + registry, 'vega@^6.2.0', 'vega-lite@^6.4.3']);
  runCommand(process.execPath, ['--input-type=module', '-e', "import 'vizfootprint/vega-lite'"]);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
