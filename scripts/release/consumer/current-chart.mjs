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
  checkHistory(host);
  for (const name of ['react.mjs', 'reader.mjs', 'vega.mjs']) runExample(host, name);
  host.write('imports.cjs', [
    "const assert = require('node:assert/strict');",
    "assert.equal(typeof require('vizfootprint/dashboard-charts').buildChart, 'function');",
    "assert.equal(typeof require('vizfootprint-ui/screen').screenFindingTool, 'function');",
  ].join('\n'));
  host.run(process.execPath, ['imports.cjs']);
}

// Compile the exact installed README examples, including their CSS imports.
export function checkReact({ scratch, run, write }) {
  const read = path => readFileSync(join(scratch, path), 'utf8');
  function example(pkg) {
    const code = read('node_modules/' + pkg + '/README.md').match(/^```tsx\n([\s\S]*?)^```/m)?.[1];
    assert(code, pkg + ' README needs a first chart or layout example');
    return code;
  }
  const chart = example('vizfootprint');
  assert.equal(example('vizfootprint-ui'), chart, 'Keep the two first charts in sync');
  write('chart.tsx', chart);
  write('layout.tsx', example('vizfootprint-studio'));
  const ui = JSON.parse(read('node_modules/vizfootprint-ui/package.json'));
  const entries = Object.keys(ui.exports).filter(key => !['./styles.css', './umd', './package.json'].includes(key));
  const imports = entries.map(key => 'vizfootprint-ui' + key.slice(1));
  imports.push('vizfootprint', 'vizfootprint-studio/workspace', 'vizfootprint-studio/report', 'vizfootprint-vega-lite');
  write('public.mts', imports.map((id, i) => "import * as P" + i + " from '" + id + "';").join('\n'));
  const files = ['chart.tsx', 'layout.tsx', 'public.mts'];
  compile(run, files, true);
  compile(run, files, false, true);

  // Node SSR has no stylesheet loader. Drop only that import after compilation.
  for (const file of ['chart.js', 'layout.js']) {
    write(file, read(file).replace(/^import ['"]vizfootprint-ui\/styles\.css['"];$/m, ''));
  }
  runExample({ run, write }, 'current-render.mjs');
}
