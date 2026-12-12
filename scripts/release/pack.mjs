/**
 * `npm run pack:release` — builds the four packages and packs each into `release/` (git-ignored),
 * beside `SHA256SUMS` and `SHA512SUMS`. A release attaches those six files; a host vendors the
 * archives and checks them against the sums.
 *
 * It refuses, before building anything, when the checkout breaks the lockstep (`lockstep.mjs`):
 * four versions that differ, a first-party peer that does not name the release, a missing LICENSE,
 * or a lock that disagrees.
 *
 *   npm run pack:release                  build, then pack
 *   npm run pack:release -- --no-build    pack what is already built (a check that just built it)
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKSUM_FILES, checksumText } from './checksums.mjs';
import { PACKAGES, lockstepProblems, readRelease, releaseVersion } from './lockstep.mjs';
import { verifyPackedFiles, writeSnapshot } from './snapshot.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const RELEASE_DIR = join(ROOT, 'release');

const npm = (args, capture = false) =>
  execFileSync('npm', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    env: { ...process.env, npm_config_update_notifier: 'false' },
    shell: process.platform === 'win32',
  });

function main(argv) {
  const release = readRelease(ROOT);
  const problems = lockstepProblems(release);
  if (problems.length > 0) {
    console.error(`pack:release refused, nothing was built or packed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exit(1);
  }
  const version = releaseVersion(release);

  if (!argv.includes('--no-build')) {
    npm(['run', 'build']);
    npm(['run', 'postprepare']);
    npm(['run', 'build', '-w', 'vizfootprint-studio']);
  }

  rmSync(RELEASE_DIR, { recursive: true, force: true });
  mkdirSync(RELEASE_DIR);
  const archives = PACKAGES.map(({ dir, name }, index) => {
    const where = dir === '.' ? ['--workspaces=false'] : ['-w', name];
    const reports = JSON.parse(npm(['pack', ...where, '--json', '--ignore-scripts', '--pack-destination', RELEASE_DIR], true));
    if (reports.length !== 1) throw new Error(`Expected exactly one archive for ${name}`);
    const [report] = reports;
    const expected = `${name}-${version}.tgz`;
    if (report.filename !== expected) throw new Error(`npm packed ${report.filename} for ${name}; expected ${expected}`);
    verifyPackedFiles(release.packages[index].manifest, report);
    const bytes = readFileSync(join(RELEASE_DIR, report.filename));
    if (bytes.length !== report.size) throw new Error(`${expected} is ${bytes.length} bytes; npm reported ${report.size}`);
    return { filename: report.filename, bytes, report };
  });
  for (const [algorithm, file] of Object.entries(CHECKSUM_FILES)) {
    writeFileSync(join(RELEASE_DIR, file), checksumText(archives, algorithm));
  }
  if (argv.includes('--snapshot')) {
    const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
    writeSnapshot(join(process.env.RUNNER_TEMP, 'viz-pack'), RELEASE_DIR, archives, {
      head: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'),
      run: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT, node: process.version,
    });
  }
  console.log(`packed ${version} into release/:\n${archives.map((a) => `  ${a.filename} (${a.bytes.length} bytes)`).join('\n')}\n  ${Object.values(CHECKSUM_FILES).join('\n  ')}`);
}

main(process.argv.slice(2));
