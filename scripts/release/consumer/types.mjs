import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { guideTypes } from './guide-types.mjs';
import { fixture } from './examples.mjs';

export function types({ scratch, adapters, test, run, write }, modules) {
  function check(name, source, bundler = false, extra = []) {
    write(name + '.mts', source);
    test(name, () => run(process.execPath, [
      'node_modules/typescript/bin/tsc', '--strict', '--noEmit', '--target', 'es2022',
      '--module', bundler ? 'preserve' : 'NodeNext', '--moduleResolution', bundler ? 'bundler' : 'NodeNext',
      '--lib', 'es2022,dom,dom.iterable', '--pretty', 'false', '--jsx', 'react-jsx', name + '.mts', ...extra,
    ]));
  }
  const separate = ['vizfootprint-vega-lite', 'vizfootprint/mosaic', 'vizfootprint-studio/story'];
  const imports = modules.filter(s => !separate.includes(s)).map((s, i) => 'import * as P' + i + ' from ' + JSON.stringify(s) + ';');
  const ui = readFileSync(join(scratch, 'node_modules/vizfootprint-ui/README.md'), 'utf8');
  const snippet = ui.match(/## Quick start\s+```tsx\n([\s\S]*?)^```/m);
  assert(snippet, 'UI quick start missing');
  write('ui-example.tsx', [
    'declare const session: Parameters<typeof sessionSource>[0];',
    "declare const points: Parameters<typeof VizScatter>[0]['data'];",
    snippet[1],
  ].join('\n'));
  const entries = readFileSync(join(scratch, 'node_modules/vizfootprint-ui/src/entries/README.md'), 'utf8');
  const example = entries.match(/^```tsx\n([\s\S]*?)^```/m);
  assert(example, 'Lazy chart example missing');
  write('lazy-chart.tsx', example[1]);
  const context = readFileSync(join(scratch, 'node_modules/vizfootprint-ui/src/chartContext/README.md'), 'utf8');
  const meter = context.match(/### Measured custom marks[\s\S]*?^```tsx\n([\s\S]*?)^```/m);
  assert(meter, 'Measured chart example missing');
  write('custom-chart.tsx', meter[1]);
  const sheets = guideTypes({ scratch, write });
  check('strict-public', [...imports, fixture('example.mts')].join('\n'), false, ['ui-example.tsx', 'lazy-chart.tsx', 'custom-chart.tsx', ...sheets]);
  check('story-bundler', "import * as story from 'vizfootprint-studio/story';", true, ['books-desk.tsx']);
  if (adapters) {
    check('story-nodenext', "import * as story from 'vizfootprint-studio/story';");
    check('strict-mosaic', "import * as mosaic from 'vizfootprint/mosaic';");
  }
  check('strict-bridge', [
    "import { validateVegaLiteSpec } from 'vizfootprint-vega-lite';",
    "const accepts: boolean = validateVegaLiteSpec({ mark: 'circle', data: { values: [] } }).ok;",
  ].join('\n'));
}
