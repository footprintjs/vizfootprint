import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registryEntry } from '../../native-cohort/registry-lock.mjs';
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
    const { packs } = archivesFor({ root, archives, scratch, run, report: {} });
    const files = Object.fromEntries(packs.map(p => [p.name, './' + p.filename]));
    const host = createRequire(join(scratch, 'package.json'));
    write('package.json', JSON.stringify({ private: true, name: 'viz-current-host', type: 'module' }));

    function install(specs) {
      run('npm', ['install', '--save-exact', '--ignore-scripts', '--strict-peer-deps', '--no-audit', '--no-fund',
        '--registry=https://registry.npmjs.org', online ? '--prefer-offline' : '--offline', ...specs]);
      run('npm', ['ls', '--all']);
      return JSON.parse(readFileSync(join(scratch, 'package-lock.json'), 'utf8'));
    }

    function verify(lock, { defaults = false, agent = false, libraries = Object.keys(files) } = {}) {
      for (const name of ['footprintjs', 'foottrace']) registryEntry(lock, name, defaults ? undefined : pins[name]);
      if (agent) registryEntry(lock, 'agentfootprint', pins.agentfootprint);
      for (const { name, integrity } of packs.filter(p => libraries.includes(p.name))) {
        assert.equal(lock.packages['node_modules/' + name]?.integrity, integrity, name + ' archive changed');
      }
      for (const name of [...libraries, 'footprintjs', ...(agent ? ['agentfootprint'] : [])]) {
        const owner = createRequire(join(scratch, 'node_modules', name, 'package.json'));
        for (const key of ['footprintjs', 'foottrace']) assert.equal(owner.resolve(key), host.resolve(key));
      }
    }

    check({ scratch, files, run, install, verify, write });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// Also inspect nested and aliased installs, which a top-level import test could miss.
export function noExtras(lock) {
  const forbidden = new Set(['agentfootprint', 'storydeck', 'footprint-storydeck']);
  for (const [path, pkg] of Object.entries(lock.packages)) {
    assert(!forbidden.has(path.split('/').at(-1)) && !forbidden.has(pkg.name), 'unexpected peer at ' + path);
  }
}
