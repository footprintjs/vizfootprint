/** Verify four existing archives, or pack a built checkout. Never publishes. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { install } from './prepare-consumer.mjs';
import { examples, fixture, namedImports } from './examples.mjs';
import { types } from './types.mjs';

const args = new Set(process.argv.slice(2));
const full = args.has('--full');
const report = { node: process.version, profile: full ? 'all' : 'base', packs: [], tests: [] };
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
  for (const arg of args) assert(['--full', '--online', '--strict-adapters', '--publication'].includes(arg), 'Unknown option ' + arg);
  const context = { root, scratch, report, full, test, run, write, archives: process.env.VIZ_ARCHIVES,
    adapters: args.has('--strict-adapters'), online: args.has('--online') };
  assert(!context.adapters || full, '--strict-adapters requires --full');
  const entries = install(context);
  test('strict-dependencies', () => run('npm', ['ls', '--all', '--json']));
  test('no-test-artifacts', () => {
    for (const pack of report.packs) assert.equal(pack.testFiles, 0, pack.name + ' contains ' + pack.residuals.join(', '));
  });
  if (args.has('--publication')) test('publishable', () => {
    for (const pack of report.packs) assert(!pack.private, pack.name + ' is marked private');
  });
  const names = full ? namedImports(scratch, report.packs) : [];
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
