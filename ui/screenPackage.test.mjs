import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

const cwd = fileURLToPath(new URL('.', import.meta.url));

it('loads both built screen entries without resolving any runtime dependency', () => {
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createRequire, registerHooks } from 'node:module';
    import { basename } from 'node:path';
    const require = createRequire(import.meta.url);
    const entry = 'vizfootprint-ui/screen';
    registerHooks({ resolve(specifier, context, next) {
      if (specifier !== entry) throw Error('Unexpected runtime import ' + specifier);
      return next(specifier, context);
    } });
    assert.equal(basename(require.resolve(entry)), 'screen.cjs');
    assert.ok(import.meta.resolve(entry).endsWith('/dist/screen.js'));
    const common = require(entry);
    const esm = await import(entry);
    assert.deepEqual(Object.keys(common).sort(), Object.keys(esm).sort());
    assert.deepEqual(common.screenFindingTool(), esm.screenFindingTool());
    assert.equal(common.screenFindingTool().name, 'screen_finding');
    const optionsForBins = { histograms: true };
    assert.deepEqual(common.screenFindingTool(optionsForBins), esm.screenFindingTool(optionsForBins));
    for (const api of [common, esm]) {
      const args = { subject: 'largest_value', chart: 'c1' };
      assert.equal(api.checkFindingArgs(args, optionsForBins).ok, true);
      assert.equal(api.checkFindingArgs(args).ok, false);
      assert.equal(api.screenFindingHandoff({ ok: false }), undefined);
      assert.ok(api.screenFindingNotice({ ok: false }));
    }
    assert.equal(common.screenFindingInstructions, esm.screenFindingInstructions);
    const options = { pairedPoints: true, pages: true };
    assert.deepEqual(common.vizScreenToolsMenu(options), esm.vizScreenToolsMenu(options));
    assert.equal(common.measuredInstructions(options), esm.measuredInstructions(options));
    for (const api of [common, esm]) {
      const read = { ok: true, snapshot: 's', charts: [{ chart: 'c1' }],
        marks: [{ chart: 'c1', mark: 'm1', label: 'A', measure: 2 }] };
      assert.deepEqual(api.planScreenPoint(read, { snapshot: 's', subject: { chart: 'c1', label: 'A' } }),
        { ok: true, name: 'point_at_mark', args: { snapshot: 's', mark: 'm1' } });
      assert.equal(api.recordWords('select', 'nodes', 'avg_us', 37, { fieldLabel: 'Mean latency' }), 'Mean latency = 37');
      const pick = { verb: 'select', viewId: 'nodes', field: 'node_id', values: [1, '1', 2] };
      assert.equal(api.stepWords(pick, { rowField: 'node_id' }), 'Selecting 2 rows');
      assert.equal(api.stepWords(pick), 'Selecting 3 values of "node_id"');
    }
  `], { cwd, env: { ...process.env, NODE_OPTIONS: '' } });
});

it('typechecks the server declarations with Node alone and no agent entry', () => {
  const types = fileURLToPath(new URL('./types/', import.meta.url)).replaceAll('\\', '/');
  const program = ts.createProgram([types + 'screen/index.d.ts'], {
    module: ts.ModuleKind.NodeNext, target: ts.ScriptTarget.ES2022,
    strict: true, types: ['node'], lib: ['lib.es2022.d.ts'],
  });
  const diagnostics = ts.getPreEmitDiagnostics(program).map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  expect(diagnostics).toEqual([]);
  const declarations = program.getSourceFiles().filter(file => file.fileName.startsWith(types));
  expect(declarations.length).toBeGreaterThan(0);
  // RecordedAct still accepts the full DispatchAction from the session peer.
  const peers = declarations.flatMap(file => ts.preProcessFile(file.text).importedFiles
    .map(edge => edge.fileName).filter(name => !name.startsWith('.')));
  expect([...new Set(peers)]).toEqual(['vizfootprint/session']);
});
