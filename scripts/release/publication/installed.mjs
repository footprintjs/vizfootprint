import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { json, registry, verifiedPacks } from './verify.mjs';

const { VIZ_ARCHIVES: dir, RELEASE_VERSION: version, GITHUB_SHA: head, CHECK_RUN: run } = process.env;
const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim();
const packs = verifiedPacks(dir, version, { head, tree, run, attempt: json(join(dir, 'source.json')).attempt });
const cwd = mkdtempSync(join(tmpdir(), 'viz-public-'));
const runCommand = (command, args) => execFileSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, NODE_PATH: '' } });
try {
  writeFileSync(join(cwd, 'package.json'), '{"name":"viz-public-check","private":true}');
  runCommand('npm', ['install', '--strict-peer-deps', '--ignore-scripts', '--no-fund', '--no-audit',
    '--registry=' + registry, ...packs.map(pack => pack.name + '@' + version)]);
  const { packages } = json(join(cwd, 'package-lock.json'));
  for (const pack of packs) {
    const installed = packages['node_modules/' + pack.name];
    assert.equal(installed.version, version);
    assert.equal(installed.integrity, pack.integrity);
  }
  runCommand('npm', ['audit', 'signatures', '--registry=' + registry]);
  runCommand(process.execPath, ['node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs']);
  runCommand(process.execPath, ['--input-type=module', '-e',
    "import 'vizfootprint-ui'; import 'vizfootprint-studio/workspace'; import 'vizfootprint-studio/report'; import 'vizfootprint-vega-lite'"]);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
