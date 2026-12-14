/** Check the installed public surface without changing the checkout or its dependencies. */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [core, ui, renderer] = process.argv.slice(2);
if (!core || !ui) throw Error('Pass the local core and UI npm archives, followed optionally by native, visx, or highcharts.');
const cwd = mkdtempSync(join(tmpdir(), 'viz-renderer-'));
const run = (command, args) => execFileSync(command, args, { cwd, stdio: ['ignore', 2, 2] });
try {
  for (const name of ['run.mjs', 'checks.mjs', 'measure.mjs', 'dashboard.js', 'highcharts.js', 'visx.jsx',
    'native.jsx', 'page.html', 'contract.tsx', 'points.jsx', 'pointChecks.mjs']) {
    cpSync(new URL(name, import.meta.url), join(cwd, name));
  }
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  run('npm', ['install', '--ignore-scripts', '--strict-peer-deps', '--prefer-offline', '--no-audit', '--no-fund',
    resolve(core), resolve(ui), 'footprintjs@14.0.0', 'foottrace@2.2.0',
    'react@18.3.1', 'react-dom@18.3.1', '@types/react@18.3.32', '@types/react-dom@18.3.7',
    'highcharts@12.6.2', '@visx/shape@3.12.0', '@visx/scale@3.12.0',
    'typescript@5.9.3', 'esbuild@0.28.1', 'playwright-core@1.61.1']);
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--strict', '--noEmit', '--module', 'NodeNext',
    '--target', 'ES2022', '--jsx', 'react-jsx', '--skipLibCheck', 'contract.tsx']);
  execFileSync(process.execPath, ['run.mjs', ...(renderer ? [renderer] : [])], { cwd, stdio: 'inherit' });
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
