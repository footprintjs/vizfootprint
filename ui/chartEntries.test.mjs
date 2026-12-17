import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { chartEntries, standaloneEntries } from './chartEntries.mjs';
import { lazyScheduler } from './lazyScheduler.mjs';

// Traverse the delivered modules, including every static shared chunk.
function closure(outputs, name) {
  const files = new Set();
  function visit(file) {
    if (files.has(file)) return;
    files.add(file);
    for (const edge of outputs[file].imports) {
      if (!edge.external && edge.kind !== 'dynamic-import') visit(edge.path);
    }
  }
  visit('dist/' + name + '.js');
  return [...files].flatMap(file => Object.keys(outputs[file].inputs));
}

it('loads one chart at a time and builds one copy of each context owner', async () => {
  const { metafile: { outputs } } = await build({
    ...chartEntries, absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
    external: ['vizfootprint', 'react', 'react-dom'], plugins: [lazyScheduler],
    bundle: true, minify: true, format: 'esm', jsx: 'automatic', write: false,
  });
  for (const entry of ['vizfootprint-ui', 'theme']) {
    expect(outputs['dist/' + entry + '.js'].exports).toEqual(expect.arrayContaining([
      'VizTheme', 'mergeTokens', 'accentColors', 'themePresets', 'tokensToCSSVars',
      'slateLight', 'slateDark', 'accessibleLight', 'accessibleDark', 'GROUP_TOKEN_VARS', 'TOKEN_VARS', 'FOLLOWING_TOKENS',
    ]));
  }
  for (const name of ['session', 'primitives', 'theme', 'layout', 'sheet', 'time']) {
    const files = closure(outputs, name);
    expect(files.length, name).toBeGreaterThan(0);
    expect(files.filter(file => /^src\/charts\/Viz[A-Z]/.test(file)), name).toEqual([]);
    if (name === 'session') expect(files.filter(path => path.endsWith('.tsx'))).toEqual([]);
  }
  expect(standaloneEntries.map(entry => entry.key).sort()).toEqual([
    './editor', './links', './phrases', './pointer', './scheduler', './story', './story/page', './story/payload',
  ]);
  const charts = Object.entries(chartEntries.entryPoints).filter(([, file]) => file.startsWith('src/entries/'));
  expect(charts).toHaveLength(10);
  const component = /^src\/charts\/Viz\w+\.tsx$/;
  expect(closure(outputs, 'context').filter(file => component.test(file))).toEqual([]);
  for (const [name, source] of [['candlestick', 'VizCandlestick'], ['reference', 'ReferenceLine'], ['infographic', 'Summary'], ['dense', 'VizDense']]) {
    const files = closure(outputs, name);
    expect(files).toContain('src/' + name + '/' + source + '.tsx');
    expect(files).toContain('src/chartContext/useChartDescription.ts');
    expect(files.filter(f => component.test(f) || /^src\/(pointer|editor|story|scheduler)\//.test(f))).toEqual([]);
    for (const entry of Object.keys(chartEntries.entryPoints).filter(entry => entry !== name)) {
      expect(closure(outputs, entry).filter(f => f.startsWith('src/' + name + '/')), entry).toEqual([]);
    }
  }
  const access = closure(outputs, 'accessibility');
  expect(access.some(file => file.startsWith('src/accessibility/'))).toBe(true);
  expect(access.filter(f => component.test(f) || /^src\/(pointer|editor|story|scheduler)\//.test(f))).toEqual([]);
  for (const entry of Object.keys(chartEntries.entryPoints).filter(entry => entry !== 'accessibility')) {
    expect(closure(outputs, entry).filter(f => f.startsWith('src/accessibility/')), entry).toEqual([]);
  }
  const bindings = ['binding', ...['highcharts', 'visx', 'echarts', 'd3'].map(key => 'binding-' + key)];
  const history = closure(outputs, 'history');
  expect(history).toContain('src/history/model.ts');
  expect(history.filter(path => !path.startsWith('src/history/'))).toEqual([]);
  for (const name of ['binding', 'context', 'bar', 'line']) {
    expect(closure(outputs, name).filter(file => file.startsWith('src/history/'))).toEqual([]);
  }
  for (const name of Object.keys(chartEntries.entryPoints)) {
    const files = closure(outputs, name);
    const own = name === 'binding' ? 'index' : name.slice(8);
    if (bindings.includes(name)) {
      expect(files).toContain('src/binding/' + own + '.ts');
      expect(files.filter(file => /\.tsx$|^src\/(pointer|editor|story|scheduler)\//.test(file))).toEqual([]);
    }
    for (const other of bindings.filter(entry => entry !== name)) {
      const entry = other === 'binding' ? 'bind' : other.slice(8);
      expect(files, name).not.toContain('src/binding/' + entry + '.ts');
    }
  }
  const geo = closure(outputs, 'geo');
  expect(geo).toContain('src/geo/GeoMap.tsx');
  expect(geo).toContain('src/charts/VizMap.tsx');
  for (const name of ['vizfootprint-ui', 'compose', 'map', 'context']) {
    expect(closure(outputs, name).filter(file => file.startsWith('src/geo/'))).toEqual([]);
  }
  const compose = closure(outputs, 'compose');
  expect(compose).toContain('src/compose/Plot.tsx');
  expect(compose).toContain('src/compose/period/DataTime.tsx');
  expect(compose).toContain('src/compose/links/members.ts');
  expect(compose.filter(f => component.test(f) || /^src\/(pointer|editor|story|scheduler)\//.test(f))).toEqual([]);
  for (const name of ['vizfootprint-ui', 'context', 'bar']) {
    expect(closure(outputs, name).filter(f => f.startsWith('src/compose/'))).toEqual([]);
  }
  for (const [key] of charts) {
    const files = closure(outputs, key);
    expect(files.filter(file => component.test(file)).map(file => file.slice(14, -4).toLowerCase()), key).toEqual([key]);
    expect(files.some(file => /^src\/(pointer|scheduler|editor|story)\//.test(file)), key).toBe(false);
  }
  for (const owner of ['store.ts', 'useChartDescription.ts']) {
    const path = 'src/chartContext/' + owner;
    const copies = Object.values(outputs).filter(out => out.inputs[path]?.bytesInOutput > 0);
    expect(copies, path).toHaveLength(1);
    expect(closure(outputs, 'context')).toContain(path);
    expect(closure(outputs, 'vizfootprint-ui')).toContain(path);
    // The provider owns the store. The mark reads the registry through React.
    if (owner === 'useChartDescription.ts') expect(closure(outputs, 'bar')).toContain(path);
  }
});
