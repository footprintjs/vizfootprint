// Verify the real packed public surface and the emitted dependency boundary.
// This is a local check: no registry install, network, live database, or browser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, cp, lstat, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { checkAgentConsumer } from './check-agent-consumer.mjs';
import { checkRoutingPackage } from './routing-package/check.mjs';
import { forInstall, packWorkspace } from './release/unified/pack.mjs';
import { verifyPackedFiles } from './release/snapshot.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = await mkdtemp(join(tmpdir(), 'viz-profile-package-'));
const env = { ...process.env, NODE_PATH: '', npm_config_cache: join(scratch, 'npm-cache'), npm_config_offline: 'true', npm_config_audit: 'false', npm_config_fund: 'false' };
function run(command, args, cwd = root) {
  try { return execFileSync(command, args, { cwd, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }); }
  catch (error) {
    throw new Error(`${command} ${args.join(' ')} failed\n${error.stdout ?? ''}${error.stderr ?? ''}`, { cause: error });
  }
}
try {
  // A fresh CI install already ran prepare. A standalone check still builds first.
  if (!process.argv.includes('--no-build')) {
    run('npm', ['run', 'build']);
    run('npm', ['run', 'postprepare']);
  }
  // Keep the original source-import and debug-map checks even though the
  // release only contains compiled modules and declarations.
  for (const folder of ['src', 'dist']) {
    const entries = await readdir(join(root, folder), { recursive: true, withFileTypes: true });
    const files = entries.filter(entry => entry.isFile() && !/\b(?:test|fixture|coverage\.helpers)\./.test(entry.name))
      .map(entry => ({ path: relative(root, join(entry.parentPath, entry.name)).split(sep).join('/') }));
    await checkRoutingPackage(root, files);
  }
  const sourceManifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const { reports: packed } = packWorkspace((args, capture, cwd) => run('npm', args, cwd), root, sourceManifest, scratch);
  assert.equal(packed.length, 1);
  verifyPackedFiles(sourceManifest, packed[0]);
  assert(!packed[0].files.some(file => file.path.startsWith('node_modules/')),
    'The packed library bundles no dependency: ContextFootprint is a host\'s install, never ours');
  await checkAgentConsumer(root, scratch, join(scratch, packed[0].filename), run);
  const consumer = join(scratch, 'consumer');
  const packageDir = join(consumer, 'node_modules', 'vizfootprint');
  await mkdir(packageDir, { recursive: true });
  run('tar', ['-xzf', join(scratch, packed[0].filename), '--strip-components=1', '-C', packageDir]);
  assert.deepEqual(JSON.parse(await readFile(join(packageDir, 'package.json'), 'utf8')), forInstall(sourceManifest),
    'The packed manifest must equal the reviewed consumer manifest');
  await checkRoutingPackage(packageDir, packed[0].files);
  const controlPath = join(packageDir, packed[0].files.find(file => file.path.startsWith('dist/') && file.path.endsWith('.js')).path);
  const originalControl = await readFile(controlPath);
  try {
    await writeFile(controlPath, Buffer.concat([originalControl, Buffer.from('\n// agentfootprint negative control\n')]));
    await assert.rejects(checkRoutingPackage(packageDir, packed[0].files), /host agent name/);
  } finally { await writeFile(controlPath, originalControl); }
  await checkRoutingPackage(packageDir, packed[0].files);
  await writeFile(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  assert.deepEqual(await readdir(join(consumer, 'node_modules')), ['vizfootprint']);
  const chartEntry = join(consumer, 'chart-only-entry.mjs');
  await writeFile(chartEntry, "export { builtinSelection, causeClauseFromEmission } from 'vizfootprint/selection';\n");
  const chartBundle = await build({ absWorkingDir: consumer, entryPoints: [chartEntry], outfile: join(consumer, 'chart-only.mjs'),
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', treeShaking: true, metafile: true,
    // Resolve the broad barrel without installing unused optional adapters, as
    // the profile check does below; no external may survive, and the host agent
    // is deliberately absent from this resolver allowance.
    external: ['node:*', '@duckdb/*', '@modelcontextprotocol/*', '@uwdata/*', 'footprintjs', 'react', 'react-dom'], logLevel: 'silent' });
  for (const output of Object.values(chartBundle.metafile.outputs)) {
    assert.deepEqual(output.imports, [], 'Chart-only selection must retain no external host dependency');
    assert(!Object.keys(output.inputs).some(path => /agentfootprint/i.test(path)), 'Chart-only bundle contains the host agent');
  }
  const chartPublic = run(process.execPath, ['--input-type=module', '-e', "import { builtinSelection } from './chart-only.mjs'; console.log(typeof builtinSelection);"], consumer).trim();
  assert.equal(chartPublic, 'function');
  console.log('PASS packed routing boundary and chart-only bundle without the host agent');
  const example = await readFile(join(packageDir, 'examples/profile-data.mjs'), 'utf8');
  await writeFile(join(consumer, 'example.mjs'), example);
  const direct = JSON.parse(run(process.execPath, ['example.mjs', '--sqlite'], consumer));
  assert.equal(direct.examples.length, 3);
  const groupedExample = await readFile(join(packageDir, 'examples/group-profile-data.mjs'), 'utf8');
  await writeFile(join(consumer, 'group-example.mjs'), groupedExample);
  const groupedDirect = JSON.parse(run(process.execPath, ['group-example.mjs', '--sqlite'], consumer));
  assert.equal(groupedDirect.examples.length, 4);
  console.log('PASS packed public import: vizfootprint/data; no separately installed optional engines; seven synthetic profile/group fixtures');

  const measureExample = await readFile(join(packageDir, 'examples/measure-data.mjs'), 'utf8');
  await writeFile(join(consumer, 'measure.mjs'), measureExample);
  const comparison = JSON.parse(run(process.execPath, ['measure.mjs'], consumer));
  assert.equal(comparison.percentChange, 50);
  assert.equal(comparison.baseline.known, 600_000);

  const semanticExample = await readFile(join(packageDir, 'examples/profile-semantics.mjs'), 'utf8');
  await writeFile(join(consumer, 'semantics.mjs'), semanticExample);
  const semanticDirect = JSON.parse(run(process.execPath, ['semantics.mjs'], consumer));
  assert.equal(semanticDirect.pages.length, 2);
  assert.equal(semanticDirect.rankPages.length, 2);
  assert.equal(semanticDirect.rankPages[0].rowPage.total, 2);
  assert.equal(semanticDirect.rankPages[0].ranking.total, 3);
  const namespaceExample = await readFile(join(packageDir, 'examples/field-namespace.mjs'), 'utf8');
  await writeFile(join(consumer, 'namespace.mjs'), namespaceExample);
  const namespaceDirect = JSON.parse(run(process.execPath, ['namespace.mjs'], consumer));
  assert.equal(namespaceDirect.bindings.length, 2);
  assert.notEqual(namespaceDirect.bindings[0].nativeField, namespaceDirect.distinctTableAddress);
  // The comparison example needs ContextFootprint, which the LIBRARY does not depend on (its assertion
  // is the library's own shape, `src/data/profile/assertion.types.ts`): install it as a host would —
  // the normal locked development install, offline, beside the packed library.
  const installedComparator = join(root, 'node_modules', 'contextfootprint');
  assert((await lstat(installedComparator)).isDirectory());
  assert.equal(await realpath(installedComparator), installedComparator, 'canonical comparator owner required');
  const comparator = JSON.parse(await readFile(join(installedComparator, 'package.json'), 'utf8'));
  assert.equal(comparator.name, 'contextfootprint');
  assert.equal(comparator.version, sourceManifest.devDependencies.contextfootprint);
  assert.equal(Object.keys(comparator.dependencies ?? {}).length, 0);
  assert.equal(Object.keys(comparator.peerDependencies ?? {}).length, 0);
  const comparatorDir = join(consumer, 'node_modules', 'contextfootprint');
  await cp(installedComparator, comparatorDir, { recursive: true, force: false, errorOnExist: true });
  const assertionExample = join(packageDir, 'examples/profile-assertion.mjs');
  const assertionDirect = JSON.parse(run(process.execPath, [assertionExample], consumer));
  assert.equal(assertionDirect.observedValue, 10);
  assert.equal(assertionDirect.mismatchConflicts, 1);
  assert.equal(assertionDirect.unknownParticipates, false);
  const assertionBundle = await build({
    absWorkingDir: consumer, entryPoints: [assertionExample], outfile: join(consumer, 'assertion-only.mjs'),
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', treeShaking: true, metafile: true,
    external: ['node:*', '@duckdb/*', '@modelcontextprotocol/*', '@uwdata/*', 'footprintjs', 'agentfootprint', 'react', 'react-dom'],
    logLevel: 'silent',
  });
  const assertionInputs = new Set();
  for (const output of Object.values(assertionBundle.metafile.outputs)) {
    assert.deepEqual(output.imports, [], 'An external dependency escaped the assertion bundle');
    for (const [path, contribution] of Object.entries(output.inputs)) if (contribution.bytesInOutput > 0) assertionInputs.add(path.replaceAll('\\', '/'));
  }
  assert([...assertionInputs].some(path => path.endsWith('/contextfootprint/dist/esm/conflicts.js')),
    'The example must use the shared comparator');
  assert([...assertionInputs].some(path => path.endsWith('/data/profile/assertion.js')),
    'The example must use the Viz observation adapter');
  const entry = join(consumer, 'profile-entry.mjs');
  await writeFile(entry, "export { calculateMeasure, compareMeasures, profileMeasureAdapter, sqlMeasureAdapter, profileData, profileGroups, createArrayProfileProvider, listProfileOperations, describeProfileOperation, summarizeProfileResult, rankData, summarizeRankResult, summarizeDataResult, listDataOperations, createFieldNamespace, FIELD_NAMESPACE_PREFIX } from 'vizfootprint/data';\n");
  const bundled = await build({
    absWorkingDir: consumer, entryPoints: [entry], outfile: join(consumer, 'profile-only.mjs'),
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', treeShaking: true, metafile: true,
    // The broad data barrel declares optional engines. Permit resolution to skip their packages,
    // but REFUSE any retained external import below: none may reach the profile consumer.
    external: ['node:*', '@duckdb/*', '@modelcontextprotocol/*', '@uwdata/*', 'footprintjs', 'agentfootprint', 'react', 'react-dom'],
    logLevel: 'silent',
  });
  const outputs = Object.values(bundled.metafile.outputs);
  assert(outputs.length > 0);
  const retained = new Set();
  for (const output of outputs) {
    assert.deepEqual(output.imports, [], 'A runtime import escaped into the standalone profile bundle');
    for (const [path, contribution] of Object.entries(output.inputs)) if (contribution.bytesInOutput > 0) retained.add(path.replaceAll('\\', '/'));
  }
  const forbidden = /(?:^|\/)(?:ui|renderer|session|agent|mcp|mosaic)\/|(?:react|sqlite|duckdb|wasmProvider|serverProvider|footprintjs)/i;
  for (const path of retained) assert(!forbidden.test(path), `Profile bundle retained a forbidden dependency: ${path}`);
  for (const path of assertionInputs) assert(!forbidden.test(path), `Assertion bundle retained a forbidden dependency: ${path}`);
  assert(![...retained].some(path => path.includes('/contextfootprint/')),
    'Using ordinary profile operations must not retain the shared comparator');
  assert([...retained].some((path) => path.endsWith('/data/profile/run.js')));
  assert([...retained].some((path) => path.endsWith('/data/profile/groups.js')));
  assert([...retained].some((path) => path.endsWith('/data/rank/summary.js')));
  assert([...retained].some((path) => path.endsWith('/data/fieldNamespace.js')));
  await writeFile(join(consumer, 'bundle-example.mjs'), example.replace("from 'vizfootprint/data'", "from './profile-only.mjs'"));
  await writeFile(join(consumer, 'bundle-group-example.mjs'), groupedExample.replace("from 'vizfootprint/data'", "from './profile-only.mjs'"));
  await writeFile(join(consumer, 'bundle-semantics.mjs'), semanticExample.replace("from 'vizfootprint/data'", "from './profile-only.mjs'"));
  await writeFile(join(consumer, 'bundle-namespace.mjs'), namespaceExample.replace("from 'vizfootprint/data'", "from './profile-only.mjs'"));
  // Remove even the packed package: this execution has no node_modules directory at all.
  await rm(join(consumer, 'node_modules'), { recursive: true });
  const standalone = JSON.parse(run(process.execPath, ['bundle-example.mjs'], consumer));
  assert.equal(standalone.examples.length, 2);
  assert.deepEqual(standalone.examples, direct.examples.slice(0, 2));
  const groupedStandalone = JSON.parse(run(process.execPath, ['bundle-group-example.mjs'], consumer));
  assert.equal(groupedStandalone.examples.length, 3);
  assert.deepEqual(groupedStandalone.examples, groupedDirect.examples.slice(0, 3));
  const semanticStandalone = JSON.parse(run(process.execPath, ['bundle-semantics.mjs'], consumer));
  assert.deepEqual(semanticStandalone, semanticDirect);
  const assertionStandalone = JSON.parse(run(process.execPath, ['assertion-only.mjs'], consumer));
  assert.deepEqual(assertionStandalone, assertionDirect);
  const namespaceStandalone = JSON.parse(run(process.execPath, ['bundle-namespace.mjs'], consumer));
  assert.deepEqual(namespaceStandalone, namespaceDirect);
  console.log('PASS standalone profile bundle: no renderer, session, agent, React, MCP, SQLite, WASM, or external runtime imports');
  console.log(JSON.stringify({
    packedFiles: packed[0].files.length,
    bundleBytes: outputs.reduce((sum, output) => sum + output.bytes, 0),
    retainedModules: [...retained].map((path) => path.replace(/^node_modules\/vizfootprint\//, '')).sort(),
    checks: ['packed-public-import', 'synthetic-requests', 'synthetic-inventory', 'sqlite-iterator-parity',
      'packed-group-example', 'grouped-requests-include-exclude', 'grouped-inventory', 'group-scope-reconstruction',
      'grouped-sqlite-iterator-parity', 'semantic-discovery-ui-tool-parity', 'bounded-result-context', 'rank-paged-context', 'shared-data-discovery', 'qualified-field-namespace', 'shared-profile-assertion', 'standalone-assertion-comparison', 'bundle-dependency-boundary', 'dependency-free-bundle-execution'],
  }, null, 2));
} finally {
  await rm(scratch, { recursive: true, force: true });
}
