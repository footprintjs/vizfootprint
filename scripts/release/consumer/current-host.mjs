import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registryEntry } from '../../native-cohort/registry-lock.mjs';
import { assertUnified, withoutEngine } from './isolated.mjs';
import { archivesFor } from './archives.mjs';

const root = fileURLToPath(new URL('../../..', import.meta.url));
export const pins = {
  footprintjs: { version: '15.1.0', integrity: 'sha512-H5pxP9dH7UqfxvNpt/sezrh42lLC7SnLTjHr+MV326WpLADHMwZj/UDAoTYc4A8LcUt2HdqMf65MiBxvKovrCw==' },
  foottrace: { version: '3.4.0', integrity: 'sha512-HUUTXCnESWKVMQxYGnYEqWeHVU74+yRiSqdo9ql3e2S3VLhjufxNommS8FrdzK7KZnCt68Pr/Hbn/cucXAxtlg==' },
  agentfootprint: { version: '21.8.0', integrity: 'sha512-rvSdu+DxKEtCYpf/OfqcIhxHLW57v1QIlWuEjbnwezLSONn7usTm3iZS2a+fHkngdpDiFpxQETmgkfM5n91Q/g==' },
};

// Start outside the checkout. Only the archives and each explicitly requested peer are available.
export function inHost({ archives, online }, check) {
  const scratch = mkdtempSync(join(tmpdir(), 'viz-current-'));
  const run = (command, args) => execFileSync(command, args, {
    cwd: scratch, encoding: 'utf8', env: { ...process.env, NODE_PATH: '', npm_config_update_notifier: 'false' },
  });
  const write = (name, text) => writeFileSync(join(scratch, name), text);
  try {
    const { packs, lock } = archivesFor({ root, archives, scratch, run, report: {} });
    const archive = './' + packs[0].filename;
    const vegaPeers = ['vega', 'vega-lite'].map(name => name + '@' + lock['node_modules/' + name].version);
    const host = createRequire(join(scratch, 'package.json'));
    write('package.json', JSON.stringify({ private: true, name: 'viz-current-host', type: 'module' }));

    function install(specs, { fresh = false } = {}) {
      const cache = fresh ? '--prefer-online' : '--prefer-offline';
      run('npm', ['install', '--save-exact', '--ignore-scripts', '--strict-peer-deps', '--no-audit', '--no-fund',
        '--registry=https://registry.npmjs.org', online ? cache : '--offline', ...specs]);
      run('npm', ['ls', '--all']);
      return JSON.parse(readFileSync(join(scratch, 'package-lock.json'), 'utf8'));
    }

    // A page that calculates nothing installs no engine. Its host has the reader alone.
    function verify(lock, { defaults = false, agent = false, engine = true } = {}) {
      assertUnified(lock);
      const shared = engine ? ['footprintjs', 'foottrace'] : ['foottrace'];
      if (!engine) withoutEngine(lock);
      for (const name of shared) registryEntry(lock, name, defaults ? undefined : pins[name]);
      if (agent) registryEntry(lock, 'agentfootprint', pins.agentfootprint);
      for (const { name, integrity } of packs) {
        assert.equal(lock.packages['node_modules/' + name]?.integrity, integrity, name + ' archive changed');
      }
      for (const name of ['vizfootprint', ...(engine ? ['footprintjs'] : []), ...(agent ? ['agentfootprint'] : [])]) {
        const owner = createRequire(join(scratch, 'node_modules', name, 'package.json'));
        for (const key of shared) assert.equal(owner.resolve(key), host.resolve(key));
      }
    }

    check({ scratch, archive, vegaPeers, run, install, verify, write });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
