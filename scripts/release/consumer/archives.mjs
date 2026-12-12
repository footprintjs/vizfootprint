import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKSUM_FILES, checksumText } from '../checksums.mjs';
import { PACKAGES, readRelease, lockstepProblems, releaseVersion } from '../lockstep.mjs';

const integrity = bytes => 'sha512-' + createHash('sha512').update(bytes).digest('base64');

// Consume checked build outputs in CI. Local runs can pack a built tree once.
export function archivesFor({ root, archives, scratch, run, report }) {
  const release = readRelease(root);
  assert.deepEqual(lockstepProblems(release), []);
  const version = releaseVersion(release);
  assert.match(version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
  report.input = archives ? 'verified archives' : 'fresh local packs';
  report.npm = run('npm', ['--version']).trim();
  if (!archives) assert.match(report.npm, /^11\.(19|[2-9]\d)\./,
    'Use npm 11.19+ to pack locally. npm 10 may run prepare even with --ignore-scripts.');

  const packs = PACKAGES.map(({ name, dir }) => {
    const filename = name + '-' + version + '.tgz';
    const file = join(scratch, filename);
    if (archives) {
      copyFileSync(join(archives, filename), file);
    } else {
      const args = ['pack', '--ignore-scripts', '--workspaces=false', '--json', '--pack-destination', scratch];
      const [result] = JSON.parse(run('npm', args, join(root, dir)));
      assert.equal(result.filename, filename);
      assert.equal(result.integrity, integrity(readFileSync(file)));
    }
    const bytes = readFileSync(file);
    return { name, dir, filename, bytes, version, integrity: integrity(bytes) };
  });
  if (archives) {
    for (const [algorithm, file] of Object.entries(CHECKSUM_FILES)) {
      const expected = readFileSync(join(archives, file), 'utf8');
      assert.equal(checksumText(packs, algorithm), expected, file + ' mismatch');
    }
  }
  return { packs, lock: release.lock.packages };
}
