// Run inside the isolated consumer. A database exception in an example
// must never be necessary for an ordinary chart to build.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const host = createRequire(import.meta.url);
// Check the installed archive. The development checkout may have files the consumer lacks.
const manifestPath = host.resolve('vizfootprint/package.json');
const installed = createRequire(manifestPath);
for (const entry of Object.values(host(manifestPath).imports)) {
  for (const path of Object.values(entry)) {
    if (path.startsWith('./')) installed.resolve(path);
  }
}
if (process.argv[2] === 'with-db') {
  const { metafile } = await build({
    stdin: { contents: "export { duckdbConnection } from 'vizfootprint/data'", resolveDir: process.cwd() },
    write: false, bundle: true, format: 'esm', platform: 'browser', splitting: true,
    outdir: 'split', metafile: true, logLevel: 'silent',
  });
  const loaded = Object.values(metafile.outputs).some(file =>
    file.entryPoint?.includes('@duckdb/duckdb-wasm') && file.bytes > 0);
  assert(loaded, 'Installed DuckDB engine needs its own lazy browser chunk');
} else {
  assert.equal(process.argv[2], 'no-db');
  assert.throws(() => host.resolve('@duckdb/duckdb-wasm'), { code: 'MODULE_NOT_FOUND' });
  await chartImports();
}
await engineComesLater();

// A page that brings no calculation holds nothing of the packages that run one and read its record.
// A page that brings one starts without them too: the first calculation loads them, from a file of their own.
async function engineComesLater() {
  const dashboard = "export { buildDashboard } from 'vizfootprint';";
  assert.deepEqual(await engineOf(dashboard), { first: [], later: [] }, 'A page without a calculation must not hold the calculation engine');
  assert.deepEqual(await engineOf(dashboard + "export { formula } from 'vizfootprint/calculations';"),
    { first: [], later: ['footprintjs', 'foottrace'] }, 'The calculation engine must come in a file of its own');
}

async function engineOf(contents) {
  const { metafile: { outputs } } = await build({
    stdin: { contents, resolveDir: process.cwd() },
    write: false, bundle: true, format: 'esm', platform: 'browser', splitting: true,
    outdir: 'first-download', metafile: true, logLevel: 'silent',
  });
  const first = new Set();
  const follow = path => {
    if (first.has(path)) return;
    first.add(path);
    for (const item of outputs[path].imports) if (!item.external && item.kind !== 'dynamic-import') follow(item.path);
  };
  follow(Object.keys(outputs).find(path => outputs[path].entryPoint === '<stdin>'));
  const engineIn = paths => {
    const used = paths.flatMap(path => Object.entries(outputs[path].inputs)).filter(([, { bytesInOutput }]) => bytesInOutput > 0);
    return ['footprintjs', 'foottrace'].filter(name => used.some(([file]) => file.includes('node_modules/' + name + '/')));
  };
  return { first: engineIn([...first]), later: engineIn(Object.keys(outputs).filter(path => !first.has(path))) };
}

async function chartImports() {
  const entries = [
    ['vizfootprint/dense', 'prepareDensePlot, prepareDensePlotAsync'],
    ['vizfootprint/ui/session', 'createSessionView'],
    // 26000 up to 11.1.0. Knowing a date in a selection added about 950, and 650 of it is the shared ISO date reader.
    ['vizfootprint/ui/bar', 'VizBar', 27500],
    // Both drawings of the network, the classic one and the one with arrows, edges to press and a host's own marks. It was 10267 in 11.2.0, with the classic one alone. 31500 in 11.3.0. Boxes, a map the chart lays out, going inside a box and the kinds of edges came with 11.4.0, and what only they need comes in with the option.
    ['vizfootprint/ui/network', 'VizNetwork', 32500],
    ['vizfootprint/ui/binding', 'createDashboardContext, bindChartContext', 5000],
    ['vizfootprint/ui/binding', 'networkSurface, networkSelected, networkNotes, selectionForView', 11500],
    ['vizfootprint/ui', 'VizBar', 32000],
    ['vizfootprint/ui', 'ChartFrame, Axis, linearScale', 8000],
    ['vizfootprint/ui/context', 'createDashboardContext', 1500],
    ['vizfootprint/ui/context', 'useCustomChart'],
    ['vizfootprint/ui/map', 'VizMap'],
    ['vizfootprint/ui/pointer', 'createVizDashboardAssistant'],
    ['vizfootprint/agent', 'vizAsTools'],
    ['vizfootprint', 'buildDashboard'],
    ['vizfootprint/conversation', 'createConversationDashboard, addResult, readPanel, restoreConversationDashboard'],
    ['vizfootprint/studio/conversation', 'ConversationDashboard'],
    ['vizfootprint/studio/report', 'ReportReader'],
    ['vizfootprint/studio/workspace', 'DashboardWorkspace, WorkspaceStory, createWorkspaceAssistant'],
  ];
  // In-memory hosts must resolve all these imports without any database workaround.
  for (const [path, names, budget] of entries) {
    const headless = path === 'vizfootprint/conversation' || path === 'vizfootprint/dense' || path === 'vizfootprint/ui/session';
    const { outputFiles, metafile } = await build({
      stdin: { contents: 'export {' + names + '} from ' + JSON.stringify(path), resolveDir: process.cwd() },
      write: false, bundle: true, format: 'esm', platform: 'browser', minify: true,
      metafile: true, external: headless ? [] : ['react', 'react-dom'], logLevel: 'silent',
    });
    if (headless) {
      assert(!Object.keys(metafile.inputs).some(file => /node_modules\/react(-dom)?\//.test(file)), path);
    }
    if (path === 'vizfootprint/ui/binding') {
      // a file that is listed with 0 bytes gave nothing to the bundle: an entry that was only read for one helper
      const emitted = Object.values(metafile.outputs).flatMap(output => Object.keys(output.inputs).filter(file => output.inputs[file].bytesInOutput > 0));
      assert(!emitted.some(file => /\b(?:def|session|studio)\//.test(file)), path);
      assert(Object.values(metafile.outputs).every(file => !file.imports.length), 'Binding must load without peers');
    }
    const bytes = gzipSync(outputFiles[0].contents).length;
    if (budget) assert(bytes <= budget, path + ' ' + names + ' grew to ' + bytes + ' gzip bytes');
    assert(!Object.keys(metafile.inputs).some(key => key.includes('/agentfootprint/')), path);
    console.log(path, names, bytes);
  }
}
