import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKSUM_FILES, checksumText } from '../checksums.mjs';
import { readRelease, lockstepProblems, releaseVersion } from '../lockstep.mjs';

// CI supplies the exact artifact. Locally, use the same packer as CI.
export function archivesFor({ root, archives, scratch, run, report }) {
  const release = readRelease(root);
  assert.deepEqual(lockstepProblems(release), []);
  const version = releaseVersion(release);
  assert.match(version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
  report.input = archives ? 'verified archive' : 'fresh local pack';
  report.npm = run('npm', ['--version']).trim();
  if (!archives) {
    assert.match(report.npm, /^11\.(19|[2-9]\d)\./, 'Use npm 11.19+ to pack locally.');
    run('npm', ['run', 'pack:release', '--', '--no-build'], root);
    archives = join(root, 'release');
  }

  const name = 'vizfootprint';
  const filename = name + '-' + version + '.tgz';
  const file = join(scratch, filename);
  copyFileSync(join(archives, filename), file);
  const bytes = readFileSync(file);
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  const packs = [{ name, filename, bytes, version, integrity }];
  for (const [algorithm, file] of Object.entries(CHECKSUM_FILES)) {
    const expected = readFileSync(join(archives, file), 'utf8');
    assert.equal(checksumText(packs, algorithm), expected, file + ' mismatch');
  }
  return { packs, lock: release.lock.packages };
}
