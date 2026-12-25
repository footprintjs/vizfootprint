/** One public archive. Private workspaces supply the UI, Studio and renderer builds. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packWorkspace } from './unified/pack.mjs';
import { CHECKSUM_FILES, checksumText } from './checksums.mjs';
import { lockstepProblems, readRelease, releaseVersion } from './lockstep.mjs';
import { verifyPackedFiles, writeSnapshot } from './snapshot.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const RELEASE_DIR = join(ROOT, 'release');

const npm = (args, capture = false, cwd = ROOT) =>
  execFileSync('npm', args, {
    cwd,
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
  }

  rmSync(RELEASE_DIR, { recursive: true, force: true });
  mkdirSync(RELEASE_DIR);
  const manifest = release.packages[0].manifest;
  const { reports, unreached } = packWorkspace(npm, ROOT, manifest, RELEASE_DIR);
  if (reports.length !== 1) throw new Error('Expected exactly one VizFootprint archive');
  const [report] = reports;
  const filename = 'vizfootprint-' + version + '.tgz';
  if (report.filename !== filename) throw new Error('Unexpected npm archive ' + report.filename);
  verifyPackedFiles(manifest, report);
  const bytes = readFileSync(join(RELEASE_DIR, filename));
  if (bytes.length !== report.size) throw new Error('Size mismatch for ' + filename);
  const archives = [{ filename, bytes, report }];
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
  console.log(`packed ${version} into release/:\n${archives.map((a) => `  ${a.filename} (${a.bytes.length} bytes)`).join('\n')}\n  ${Object.values(CHECKSUM_FILES).join('\n  ')}
left out ${unreached} type declarations that no public entry reaches`);
}

main(process.argv.slice(2));
