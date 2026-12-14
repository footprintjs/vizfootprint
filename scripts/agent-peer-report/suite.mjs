import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { manifestPaths } from '../native-cohort/manifests.mjs';
import { inspectAlternate, inspectPublished } from '../native-cohort/published.mjs';
import { inspectDemo } from '../native-cohort/demo.mjs';
import { checkSheetMutant } from '../sheet-mutant.mjs';
import { inspectCoreLock, inspectSuiteLock, requireSameSuiteLock, suiteManifest, suiteProfile } from './profiles.mjs';

const [id, proofDirectory] = process.argv.slice(2);
const profile = suiteProfile(id);
assert.equal(process.argv.length, 4, 'provide the profile and a new proof directory');
assert.equal(process.versions.node.split('.')[0], '22', 'Node 22 required');

const root = process.cwd();
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
function requireCleanSource() {
  assert.equal(git('status', '--porcelain', '--untracked-files=no'), '', 'tracked source must be clean');
}

requireCleanSource();
const head = git('rev-parse', 'HEAD');
if (process.env.SOURCE_HEAD) assert.equal(head, process.env.SOURCE_HEAD);
const npmVersion = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim();
assert.equal(npmVersion, '11.19.0', 'the peer report requires its pinned npm');

const out = resolve(proofDirectory);
mkdirSync(out);
const env = { ...process.env, SOURCE_HEAD: head, RUNNER_TEMP: out,
  npm_config_fetch_retries: '0', NPM_CONFIG_FETCH_RETRIES: '0' };
const paths = { root: '', demo: 'demo-agent/' };
const readPair = file => Object.fromEntries(Object.entries(paths).map(([key, dir]) => [key, readFileSync(dir + file)]));
const parsed = pair => ({ root: JSON.parse(pair.root), demo: JSON.parse(pair.demo) });
const originalManifest = readPair('package.json');
const originalLock = readPair('package-lock.json');
const manifest = suiteManifest(parsed(originalManifest), profile);
const report = { profile: id, head, tree: git('rev-parse', 'HEAD^{tree}'),
  run: env.GITHUB_RUN_ID ?? null, attempt: env.GITHUB_RUN_ATTEMPT ?? null,
  node: process.version, npm: npmVersion, steps: [], status: 'failed', restored: false };

function run(label, executable, ...args) {
  const started = Date.now();
  const result = spawnSync(executable, args, { env, stdio: 'inherit' });
  report.steps.push({ label, exit: result.status, signal: result.signal, durationMs: Date.now() - started });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${label} failed${result.signal ? ` (${result.signal})` : ''}`);
}

function verifyTemporaryMetadata() {
  assert.deepEqual(parsed(readPair('package.json')), manifest);
  for (const path of [...manifestPaths, 'demo-agent/package.json']) assert.equal(JSON.parse(readFileSync(path)).private, true, path);
  return inspectSuiteLock(parsed(originalLock), parsed(readPair('package-lock.json')), manifest, profile);
}

function inspectIdentity(qualifiedLock) {
  for (const [key, dir] of Object.entries(paths))
    requireSameSuiteLock(qualifiedLock[key], readFileSync(dir + 'package-lock.json'));
  verifyTemporaryMetadata();
  return profile.pins ? inspectAlternate(root, profile.pins) : inspectDemo(root, inspectPublished(root));
}

try {
  // The fixture checks inspect the authored floor declarations.
  const floorTests = git('ls-files', 'scripts/native-cohort/*.node-test.mjs', 'scripts/agent-peer-report/*.node-test.mjs').split('\n');
  run('authored floor fixtures', process.execPath, '--test', ...floorTests);
  for (const [key, dir] of Object.entries(paths))
    writeFileSync(dir + 'package.json', JSON.stringify(manifest[key], null, 2) + '\n');
  const prepare = ['install', '--package-lock-only', '--ignore-scripts', '--strict-peer-deps',
    '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org'];
  // The demo points at the installed engine and reader. Prepare that graph first.
  if (profile.pins) run('strict lock preparation', 'npm', ...prepare);
  const prepared = readFileSync('package-lock.json');
  inspectCoreLock(JSON.parse(originalLock.root), JSON.parse(prepared), manifest.root, profile);
  run('strict install', 'npm', 'ci', '--strict-peer-deps', '--ignore-scripts=false');
  requireSameSuiteLock(prepared, readFileSync('package-lock.json'));
  run('private demo lock', 'npm', ...prepare, '--prefix', 'demo-agent', '--install-links=false');
  report.graph = verifyTemporaryMetadata();
  const qualifiedLock = readPair('package-lock.json');
  for (const [key, dir] of Object.entries(paths)) {
    const prefix = key === 'demo' ? 'demo-' : '';
    writeFileSync(join(out, prefix + 'package.json'), readFileSync(dir + 'package.json'));
    writeFileSync(join(out, prefix + 'package-lock.json'), qualifiedLock[key]);
  }
  run('private demo install', 'npm', 'run', 'install:demo-agent');
  const playwright = ['--no-install', 'playwright-core', 'install'];
  if (env.GITHUB_ACTIONS === 'true') playwright.push('--with-deps');
  run('matching browser', 'npx', ...playwright, 'chromium-headless-shell');
  run('dependency tree', 'npm', 'ls', 'footprintjs', 'foottrace', '--all');
  run('host tree', 'npm', 'ls', '--prefix', 'demo-agent', 'agentfootprint', 'footprintjs', 'foottrace', '--all');
  report.installed = inspectIdentity(qualifiedLock);
  run('routing boundary', 'npx', '--no-install', 'vitest', 'run', 'src/links/route.boundary.test.ts');
  for (const script of ['typecheck', 'typecheck:ui', 'typecheck:vega-lite',
    'typecheck:demo', 'typecheck:demo-agent', 'check:profile-package', 'test:coverage', 'test:studio']) {
    run(script, 'npm', 'run', script, ...(script === 'check:profile-package' ? ['--', '--no-build'] : []));
  }
  report.sheetMutant = checkSheetMutant(root, out);
  run('routing negative controls', process.execPath, 'scripts/check-routing-mutant.mjs');
  assert.deepEqual(inspectIdentity(qualifiedLock), report.installed, 'installed identity changed during testing');
  report.status = 'passed';
} catch (error) {
  report.error = String(error);
  throw error;
} finally {
  try {
    for (const [key, dir] of Object.entries(paths)) {
      writeFileSync(dir + 'package.json', originalManifest[key]);
      writeFileSync(dir + 'package-lock.json', originalLock[key]);
    }
    assert.deepEqual(readPair('package.json'), originalManifest);
    assert.deepEqual(readPair('package-lock.json'), originalLock);
    requireCleanSource();
    report.restored = true;
  } catch (error) {
    report.status = 'failed';
    report.restorationError = String(error);
    throw error;
  } finally {
    writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  }
}
