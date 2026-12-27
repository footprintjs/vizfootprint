/** Exercise the actual chart core with each engine line the package accepts and the checkout does not install. */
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

const engines = {
  first15: {
    version: '15.0.0',
    integrity: 'sha512-+qR4H3MDKxk4oVp6pYWOfwJjBOoyluIQbWSr4Acv7h6a9a8sjeHI3SNR8bqk7Affhib7zps/QNbXur54XAOAoQ==',
  },
  later15: {
    version: '15.3.0',
    integrity: 'sha512-TpaYyEJ2BFjs2n39eLH9d5cfhAESIqJ2UzgWc3vWoDK98QudH72cPTjbdiw7x6DyR1qT6HkSos5JcSy+fg6Kyw==',
  },
  first16: {
    version: '16.0.0',
    integrity: 'sha512-VqfroVIha0FdRKKKydgbm8BXAkW/zX099IWCtZD50VHdF+jauOXHzZiGsIf9ghR1oExEdI4XXUQbS9TFLUYrLg==',
  },
  first17: {
    version: '17.0.0',
    integrity: 'sha512-/kd2ltyD4vpRoWzOdGC+NYNEUojuMlfCZ5KZAtA+scK8tgJrZKx4ClCbUChCnkb/Od1S/1Vina57UPmfgC/icw==',
  },
};
const archives = process.env.VIZ_ARCHIVES;
assert(archives, 'Set VIZ_ARCHIVES to the tested release directory.');
const online = process.argv.includes('--online');
assert.deepEqual(process.argv.slice(2), online ? ['--online'] : []);
const root = fileURLToPath(new URL('../../..', import.meta.url));
// The compiler of the locked checkout: it reads the installed reader's own declarations.
const typescript = '5.9.3';

check(engines.first15);
check(engines.later15, {
  version: '4.0.0',
  integrity: 'sha512-5zfq0c60PGxWjFX2yq3BXMnTMntf0giqpNZUNGNavhANw2V51upMFBmgff/DVJZRpQLw3zBU2SoDl2ZqkBufYA==',
});
check(engines.later15, {
  version: '4.2.0',
  integrity: 'sha512-bllttPMTRHyot60kJFuy1HXUJ91GCMz7XuML4Ht5HuMH1apmUAM1zkpTUuXxrmAkWjYwZ/eToW/Pu4T4F0TmDQ==',
});
check(engines.first16, {
  version: '4.6.2',
  integrity: 'sha512-xNXllHF28tkTT1ml/FtyYjOYdHhNYEVz6qE2Opia8sWS1eWIu4V0SCRcHyI6mBIbkqi/o1LxW9e8OsO3InQ70w==',
}, { namesAbsentReads: true });
check(engines.first17, {
  version: '4.6.3',
  integrity: 'sha512-sq2aKRJXGI183/70ciqcKaoqvJtpt5fl0/2NenpKo0tKs9cXph6F/y1Fiq85y7H1SechFSfBi/M/96ehLFJ29w==',
}, { namesAbsentReads: true });

function check(engine, pinnedReader, { namesAbsentReads = false } = {}) {
  const scratch = mkdtempSync(join(tmpdir(), 'viz-engine-'));
  const run = (cmd, args) => execFileSync(cmd, args, {
    cwd: scratch, encoding: 'utf8', env: { ...process.env, NODE_PATH: '' },
  });
  try {
    const { packs, lock } = archivesFor({ root, archives, scratch, run, report: {} });
    const core = packs.find(p => p.name === 'vizfootprint');
    const reader = pinnedReader ?? lock['node_modules/foottrace'];
    const dependencies = {
      vizfootprint: 'file:./' + core.filename, footprintjs: engine.version, foottrace: reader.version, typescript,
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
    const said = JSON.parse(run(process.execPath, ['reader.mjs']));
    assert.deepEqual(said, { namesAbsentReads }, 'the reader names a read that found nothing from Foottrace 4.3.0 on');
    // The lists of every field `why()` knows of the reader's slice, compiled against this reader's own types.
    copyFileSync(join(root, 'src/calculations/trace/readerShape.fixture.ts'), join(scratch, 'reader-shape.mts'));
    run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--module', 'nodenext', 'reader-shape.mts']);
    console.log(JSON.stringify({ core: core.integrity, engine, reader: reader.version, writer: 'recorded and missing', ...said }));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
