import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './examples.mjs';
import { compile } from './strict.mjs';

export const history = 'node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs';

export function runExample({ run, write }, name) {
  write(name, fixture(name));
  run(process.execPath, [name]);
}

export function checkHistory({ run }) {
  assert.match(run(process.execPath, [history]), /North resolved to row n\./);
}

export function checkRuntime(host) {
  checkCharts(host);
  runExample(host, 'reader.mjs');
}

// Charts, a report and a replayed history. None of them needs the engine.
export function checkCharts(host) {
  checkHistory(host);
  runExample(host, 'react.mjs');
  host.write('imports.cjs', [
    "const assert = require('node:assert/strict');",
    "assert.equal(typeof require('vizfootprint/dashboard-charts').buildChart, 'function');",
    "assert.equal(typeof require('vizfootprint/ui/screen').screenFindingTool, 'function');",
  ].join('\n'));
  host.run(process.execPath, ['imports.cjs']);
}

// `plain.mjs` lists the doors that need no engine. Their types need none either.
export function checkPlainTypes(host) {
  host.verify(host.install(['typescript@5.9.3', '@types/node@22.20.1']), { defaults: true, engine: false });
  for (const bundler of [true, false]) compile(host.run, ['plain.mts'], bundler);
}

// Compile the exact installed guide examples, including their CSS imports.
export function checkReact({ scratch, run, write }) {
  const read = path => readFileSync(join(scratch, path), 'utf8');
  function example(pkg, index = 0, page = 'README.md') {
    const text = read('node_modules/' + pkg + '/' + page);
    const code = [...text.matchAll(/^```tsx\n([\s\S]*?)^```/gm)][index]?.[1];
    assert(code, pkg + '/' + page + ' missing TSX example ' + (index + 1));
    return code;
  }
  const chart = example('vizfootprint');
  assert.equal(example('vizfootprint/ui'), chart, 'Keep the two first charts in sync');
  write('chart.tsx', chart);
  const start = 'docs/guide/start.md';
  write('raw.tsx', example('vizfootprint', 0, start));
  write('lazy.tsx', example('vizfootprint', 1, start));
  write('layout.tsx', example('vizfootprint/studio'));
  const pkg = JSON.parse(read('node_modules/vizfootprint/package.json'));
  const entries = Object.keys(pkg.exports).filter(key => (key === './ui' || key.startsWith('./ui/'))
    && !['./ui/styles.css', './ui/umd', './ui/package.json'].includes(key));
  assert(entries.includes('./ui/bar') && entries.includes('./ui/context'), 'Missing UI subpaths');
  const imports = entries.map(key => 'vizfootprint' + key.slice(1));
  imports.push('vizfootprint', 'vizfootprint/studio/workspace', 'vizfootprint/studio/report');
  write('public.mts', imports.map((id, i) => "import * as P" + i + " from '" + id + "';").join('\n'));
  const files = ['chart.tsx', 'lazy.tsx', 'layout.tsx', 'raw.tsx', 'public.mts'];
  compile(run, files, true);
  compile(run, files, false, true);

  // Node SSR has no stylesheet loader. Drop only that import after compilation.
  for (const file of ['chart.js', 'layout.js']) {
    write(file, read(file).replace(/^import ['"]vizfootprint\/ui\/styles\.css['"];$/m, ''));
  }
  runExample({ run, write }, 'current-render.mjs');
}

// An app using the bridge should get the real types in either module resolution mode.
export function checkVega(host) {
  host.verify(host.install(host.vegaPeers));
  host.write('bridge.mts', "import * as bridge from 'vizfootprint/vega-lite';");
  for (const bundler of [true, false]) compile(host.run, ['bridge.mts'], bundler);
  runExample(host, 'vega.mjs');
}
