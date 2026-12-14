/** Check the installed public surface without changing the checkout or its dependencies. */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { inputs, pins } from './matrix.mjs';

const { values: { matrix }, positionals } = parseArgs({
  options: { matrix: { type: 'string', default: 'matched' } }, allowPositionals: true,
});
const [core, ui, renderer] = positionals;
if (!core || !ui || positionals.length > 3 || (renderer && !['native', 'visx', 'highcharts'].includes(renderer)))
  throw Error('Pass the local core and UI npm archives, followed optionally by native, visx, or highcharts.');
const archives = { vizfootprint: resolve(core), 'vizfootprint-ui': resolve(ui) };
const packages = Object.entries(pins(matrix)).map(([name, version]) => name + '@' + version);
const cwd = mkdtempSync(join(tmpdir(), 'viz-renderer-'));
const run = (command, args) => execFileSync(command, args, { cwd, stdio: ['ignore', 2, 2] });
try {
  for (const name of ['run.mjs', 'checks.mjs', 'resize.mjs', 'measure.mjs', 'dashboard.js', 'highcharts.js', 'visx.jsx',
    'native.jsx', 'page.html', 'contract.tsx', 'points.jsx', 'pointChecks.mjs']) {
    cpSync(new URL(name, import.meta.url), join(cwd, name));
  }
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  run('npm', ['install', '--ignore-scripts', '--strict-peer-deps', '--prefer-offline', '--package-lock', '--no-audit', '--no-fund',
    ...Object.values(archives), ...packages]);
  const installed = inputs(cwd, matrix, archives);
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--strict', '--noEmit', '--module', 'NodeNext',
    '--target', 'ES2022', '--jsx', 'react-jsx', '--skipLibCheck', 'contract.tsx']);
  if (renderer) run(process.execPath, ['run.mjs', renderer]);
  else {
    const output = execFileSync(process.execPath, ['run.mjs'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 2] });
    console.log(JSON.stringify({ ...JSON.parse(output), installed }, null, 2));
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
