/**
 * Install one real release beside an older app. npm works offline with tiny local
 * archives for the engine, the reader and FootTrail. Actual runtime imports run in
 * consumer/. There npm brings the real FootTrail along, and nothing asks for it by name.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveFrom } from './placement.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const { version, exports: paths } = json(join(root, 'package.json'));
const filename = 'vizfootprint-' + version + '.tgz';
const old = '1.0.0';
const workspace = 'apps/new';

function install(dir) {
  const npm = args => execFileSync('npm', [...args, '--ignore-scripts', '--offline', '--cache', join(dir, 'cache')], {
    cwd: dir, encoding: 'utf8', env: { ...process.env, npm_config_update_notifier: 'false' },
  });
  function manifest(folder, value) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'package.json'), JSON.stringify(value));
  }
  function stub(name, version) {
    const folder = join(dir, 'stubs', name);
    manifest(folder, { name, version, main: 'index.js' });
    writeFileSync(join(folder, 'index.js'), 'module.exports = {};');
    const [report] = JSON.parse(npm(['pack', folder, '--json']));
    return report.filename;
  }

  const legacy = Object.fromEntries(
    ['vizfootprint', 'vizfootprint-ui'].map(name => [name, 'file:./' + stub(name, old)]),
  );
  manifest(dir, { name: 'older-app', private: true, workspaces: [workspace], dependencies: legacy });
  copyFileSync(join(root, 'release', filename), join(dir, filename));
  const dependencies = { vizfootprint: 'file:../../' + filename };
  for (const name of ['footprintjs', 'foottrace', 'foottrailjs']) {
    const peer = json(join(root, 'node_modules', name, 'package.json'));
    dependencies[name] = 'file:../../' + stub(name, peer.version);
  }
  manifest(join(dir, workspace), { name: 'new-app', private: true, dependencies });
  npm(['install', '--strict-peer-deps', '--no-audit', '--no-fund']);
  return json(join(dir, 'package-lock.json'));
}

// Resolve from the caller's folder, including assets and import-only entries.
function checkPaths(app, installed) {
  const caller = createRequire(join(app, 'package.json'));
  for (const [key, target] of Object.entries(paths)) {
    const name = 'vizfootprint' + key.slice(1);
    const expected = typeof target === 'string' ? target : target.require ?? target.default;
    assert.equal(caller.resolve(name), realpathSync(join(installed, expected)), name + ' resolved outside the release');
  }
}

const scratch = mkdtempSync(join(tmpdir(), 'vzf-install-proof-'));
try {
  const lock = install(scratch);
  assert.equal(resolveFrom(lock, '', 'vizfootprint')?.version, old);
  assert.equal(resolveFrom(lock, workspace, 'vizfootprint-ui')?.version, old);
  const actual = resolveFrom(lock, workspace, 'vizfootprint');
  assert.equal(actual?.version, version);
  const installed = join(scratch, actual.location);
  assert.deepEqual(json(join(installed, 'package.json')).exports, paths);
  checkPaths(join(scratch, workspace), installed);
  // Negative control: a caller without the new dependency finds only the old install.
  assert.throws(() => checkPaths(scratch, installed), {
    code: 'ERR_ASSERTION', actual: realpathSync(join(scratch, 'node_modules/vizfootprint/index.js')),
  });
  console.log('Resolved ' + Object.keys(paths).length + ' entries within ' + actual.location
    + ' at ' + version + '. The old root at ' + old + ' failed the same probe.');
} finally {
  if (process.argv.includes('--keep')) console.log('kept ' + scratch);
  else rmSync(scratch, { recursive: true, force: true });
}
