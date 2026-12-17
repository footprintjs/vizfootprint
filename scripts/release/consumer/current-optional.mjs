import assert from 'node:assert/strict';
import { fixture } from './examples.mjs';
import { compile } from './strict.mjs';

// Keep native Selection and MosaicClient public. Compare against the *same*
// installed peers in isolation so any additional diagnostic fails the check.
function mosaicDiagnostics(run, name) {
  try {
    compile(run, [name]);
    return '';
  } catch (error) {
    const text = String(error.stdout || '').replaceAll('\\', '/');
    const errors = text.split('\n').filter(line => line.includes('error TS'));
    if (error.status !== 2 || error.stderr?.length || !errors.length) throw error;
    for (const line of errors) {
      assert.match(line, /^node_modules\/(?:@duckdb\/duckdb-wasm|@uwdata\/(?:flechette|mosaic-core))\/.*\.d\.ts\(\d+,\d+\): error TS(?:2304|2416|2503|2688|7008):/);
    }
    return text;
  }
}

export function checkAdapters({ run, write, full, report, test }, bundlerExamples = []) {
  const stage = name => {
    write(name, fixture(name));
    return name;
  };
  test('story-bundler', () => compile(run, [stage('story-peer.mts'), ...bundlerExamples], true));
  test('story-nodenext', () => compile(run, [stage('story-consumer.mts')]));
  test('story-render-and-seek', () => run(process.execPath, [stage('story-runtime.mjs')]));
  if (!full) return;
  test('mosaic-native-selection', () => run(process.execPath, [stage('mosaic-consumer.mjs')]));
  test('mosaic-no-added-diagnostics', () => {
    const peers = mosaicDiagnostics(run, stage('mosaic-peer.mts'));
    const viz = mosaicDiagnostics(run, stage('mosaic-types.mts'));
    assert.equal(viz, peers, 'Mosaic diagnostics changed in the Viz adapter');
    const count = peers.match(/error TS/g)?.length ?? 0;
    if (report) report.upstreamMosaicErrors = count;
    else console.log('Native Mosaic reports ' + count + ' upstream type errors, zero additional.');
  });
}

// Exercise the optional packages only after the fresh application has run without them.
export function checkOptional(host) {
  host.install(['storydeck@npm:footprint-storydeck@0.43.0', '@uwdata/mosaic-core@0.35.1', '@uwdata/mosaic-sql@0.35.1']);
  checkAdapters({ ...host, full: true, test: (_name, body) => body() });
}
