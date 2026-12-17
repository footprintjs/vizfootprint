/** Verify a release archive, or pack a built checkout. Never publishes. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { install } from './prepare-consumer.mjs';
import { examples, fixture, namedImports } from './examples.mjs';
import { checkReadmeLinks } from './readme-links.mjs';
import { types } from './types.mjs';

const args = new Set(process.argv.slice(2));
const full = args.has('--full');
const agent21RC = args.has('--agent21-rc');
const report = { node: process.version, profile: agent21RC ? 'agent21-rc' : full ? 'all' : 'base', packs: [], tests: [] };
const root = fileURLToPath(new URL('../../..', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'viz-npm-consumer-'));
const write = (name, data) => writeFileSync(join(scratch, name), typeof data === 'string' ? data : JSON.stringify(data));
const run = (cmd, argv, cwd = scratch) => execFileSync(cmd, argv, {
  cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, npm_config_update_notifier: 'false', npm_config_logs_max: '0', NODE_PATH: '' },
});
const reason = error => String(error.stderr || error.stdout || error.message).replaceAll(scratch, '<consumer>').slice(0, 2200);
function test(name, body) {
  try {
    body();
    report.tests.push({ name, pass: true });
  } catch (error) {
    report.tests.push({ name, pass: false, error: reason(error) });
    process.exitCode = 1;
  }
}

try {
  for (const arg of args) assert(['--full', '--agent21-rc', '--online', '--strict-adapters', '--publication'].includes(arg), 'Unknown option ' + arg);
  const context = { root, scratch, report, full, agent21RC, test, run, write, archives: process.env.VIZ_ARCHIVES,
    adapters: args.has('--strict-adapters'), online: args.has('--online') };
  assert(!context.adapters || full, '--strict-adapters requires --full');
  const entries = install(context);
  test('strict-dependencies', () => run('npm', ['ls', '--all', '--json']));
  const host = createRequire(join(scratch, 'package.json'));
  if (!full) test('no-agent-installed', () => assert.throws(() => host.resolve('agentfootprint'), { code: 'MODULE_NOT_FOUND' }));
  test('shared-engine-and-reader', () => {
    const owners = [...report.packs.map(p => p.name), 'footprintjs', ...(full ? ['agentfootprint'] : [])];
    for (const name of owners) {
      const owner = createRequire(join(scratch, 'node_modules', name, 'package.json'));
      for (const dependency of ['footprintjs', 'foottrace'])
        assert.equal(owner.resolve(dependency), host.resolve(dependency), name + ' resolves a different ' + dependency);
    }
  });
  test('no-test-artifacts', () => {
    for (const pack of report.packs) assert.equal(pack.testFiles, 0, pack.name + ' contains ' + pack.residuals.join(', '));
  });
  if (args.has('--publication')) test('publishable', () => {
    for (const pack of report.packs) assert(!pack.private, pack.name + ' is marked private');
  });
  test('installed-readme-links', () => checkReadmeLinks(context));
  write('first-install.mjs', fixture('first-install.mjs'));
  // Mosaic brings the optional database into the full consumer.
  test(full ? 'lazy-duckdb-chunk' : 'browser-entries-without-duckdb',
    () => run(process.execPath, ['first-install.mjs', full ? 'with-db' : 'no-db']));
  write('split.mjs', fixture('split.mjs'));
  test('lazy-readme-chart-and-report', () => run(process.execPath, ['split.mjs']));
  const names = full ? namedImports(scratch) : [];
  report.docImports = names.length;
  write('selected.mjs', 'export const {assets,modules,names}=' + JSON.stringify({ ...entries, names }) + ';');
  write('entries.mjs', fixture('entries.mjs'));
  test('all-entry-points-and-readme-imports', () => run(process.execPath, ['entries.mjs']));
  examples(context);
  types(context, entries.modules);
} catch (error) {
  report.fatal = reason(error);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
  console.log(JSON.stringify(report, null, 2));
}
