/** Exercise the actual chart core with stable hosts, separate from the Studio lock. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registryEntry } from '../../native-cohort/registry-lock.mjs';
import { noExtras } from './isolated.mjs';
import { archivesFor } from './archives.mjs';

const original = {
  version: '15.0.0',
  integrity: 'sha512-+qR4H3MDKxk4oVp6pYWOfwJjBOoyluIQbWSr4Acv7h6a9a8sjeHI3SNR8bqk7Affhib7zps/QNbXur54XAOAoQ==',
};
const archives = process.env.VIZ_ARCHIVES;
assert(archives, 'Set VIZ_ARCHIVES to the tested release directory.');
const online = process.argv.includes('--online');
assert.deepEqual(process.argv.slice(2), online ? ['--online'] : []);
const root = fileURLToPath(new URL('../../..', import.meta.url));
const current = {
  version: '15.3.0',
  integrity: 'sha512-TpaYyEJ2BFjs2n39eLH9d5cfhAESIqJ2UzgWc3vWoDK98QudH72cPTjbdiw7x6DyR1qT6HkSos5JcSy+fg6Kyw==',
};

check(original);
check(current, {
  version: '4.0.0',
  integrity: 'sha512-5zfq0c60PGxWjFX2yq3BXMnTMntf0giqpNZUNGNavhANw2V51upMFBmgff/DVJZRpQLw3zBU2SoDl2ZqkBufYA==',
});
check(current, {
  version: '4.2.0',
  integrity: 'sha512-bllttPMTRHyot60kJFuy1HXUJ91GCMz7XuML4Ht5HuMH1apmUAM1zkpTUuXxrmAkWjYwZ/eToW/Pu4T4F0TmDQ==',
});

function check(engine, pinnedReader) {
  const scratch = mkdtempSync(join(tmpdir(), 'viz-engine-15-'));
  const run = (cmd, args) => execFileSync(cmd, args, {
    cwd: scratch, encoding: 'utf8', env: { ...process.env, NODE_PATH: '' },
  });
  try {
    const { packs, lock } = archivesFor({ root, archives, scratch, run, report: {} });
    const core = packs.find(p => p.name === 'vizfootprint');
    const reader = pinnedReader ?? lock['node_modules/foottrace'];
    const dependencies = {
      vizfootprint: 'file:./' + core.filename, footprintjs: engine.version, foottrace: reader.version,
    };
    writeFileSync(join(scratch, 'package.json'), JSON.stringify({ private: true, dependencies }));
    const options = ['--strict-peer-deps', '--ignore-scripts', '--no-audit', '--no-fund',
      '--registry=https://registry.npmjs.org', online ? '--prefer-offline' : '--offline'];
    run('npm', ['install', '--package-lock-only', ...options]);
    const lockPath = join(scratch, 'package-lock.json');
    const bytes = readFileSync(lockPath);
    const consumer = JSON.parse(bytes);
    noExtras(consumer);
    registryEntry(consumer, 'footprintjs', engine);
    registryEntry(consumer, 'foottrace', reader);
    assert.equal(consumer.packages['node_modules/vizfootprint'].integrity, core.integrity);
    run('npm', ['ci', ...options]);
    assert.deepEqual(readFileSync(lockPath), bytes);
    run('npm', ['ls', '--all']);
    const host = createRequire(join(scratch, 'package.json'));
    for (const name of ['vizfootprint', 'footprintjs']) {
      const owner = createRequire(join(scratch, 'node_modules', name, 'package.json'));
      for (const dep of ['footprintjs', 'foottrace']) assert.equal(owner.resolve(dep), host.resolve(dep));
    }
    copyFileSync(new URL('./reader.mjs', import.meta.url), join(scratch, 'reader.mjs'));
    run(process.execPath, ['reader.mjs']);
    console.log(JSON.stringify({ core: core.integrity, engine, reader: reader.version, writer: 'recorded and missing' }));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
