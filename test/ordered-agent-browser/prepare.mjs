// Preflight reads the public build and the existing deterministic dashboard fixture.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { openFixture } from './host.mjs';
import { verifyPage } from './expected.mjs';

const [output, esbuild] = process.argv.slice(2);
assert.ok(output && esbuild, 'Pass an evidence directory and the native esbuild executable');
mkdirSync(output, {recursive:true});
const temp = mkdtempSync(resolve('.ordered-browser-preflight-'));
const root = process.cwd();
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
try {
  const definition = readFileSync('src/session/dashboard.fixture.ts', 'utf8').replace("from '../calculations/index.js'", "from 'vizfootprint/calculations'");
  const copy = join(temp, 'definition.mjs');
  writeFileSync(copy, ts.transpileModule(definition, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
  const { makeDashboardDef } = await import(pathToFileURL(copy));
  const map = new Map();
  const storage = {getItem:k=>map.get(k) ?? null, setItem:(k,v)=>map.set(k,v)};
  const host = await openFixture(makeDashboardDef,storage);
  for (const action of ['brush','clear','pick','reencode','agent']) await host.perform(action);
  const id = host.offer();
  const command = {name:'viz.whats_here',args:{of:['acts']},context:{toolCallId:'native-control',historyDeliveryId:id}};
  const body = await host.read(command,id);
  verifyPage(JSON.parse(body));
  assert.deepEqual(JSON.parse(await host.read({...command,name:'viz.paths'},id)),{status:'unavailable'});
  assert.equal(host.position(),0);
  host.dispose();
  assert.deepEqual(JSON.parse(await host.read(command,id)),{status:'unavailable'});
  const cold = await openFixture(makeDashboardDef,storage);
  assert.equal(cold.offer(),id);
  assert.equal(await cold.read(command,id),body);
  assert.equal(cold.acknowledge(id),'accepted');
  assert.equal(cold.position(),5);
  cold.dispose();
  const bundle = join(output,'fixture.bundle.js');
  const meta = join(temp,'inputs.json');
  execFileSync(esbuild, ['test/ordered-agent-browser/page.mjs','--bundle','--platform=browser','--format=esm','--target=es2022',
    '--external:@duckdb/duckdb-wasm','--alias:fixture-dashboard='+copy,'--outfile='+bundle,'--metafile='+meta]);
  const inputs = Object.keys(JSON.parse(readFileSync(meta)).inputs);
  for (const file of ['dist/agent/orderedActs.js','dist/agent/vizAsTools.js','dist/session/orderedHistory/reader.js','dist/session/orderedHistory/journal.js'])
    assert.equal(inputs.filter(path=>resolve(path)===join(root,file)).length,1);
  assert.ok(inputs.every(path=>!relative(root,resolve(path)).startsWith('src/')));
  const menuSha256 = sha(host.menu);
  assert.equal(menuSha256,'2e9d6e9ba0272c1bccce0fb58b6c10426a11fa6b6b825ec373386c050b7806fb');
  const freeze = {head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    tree:execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),bundleSha256:sha(readFileSync(bundle)),
    definitionSha256:sha(readFileSync('src/session/dashboard.fixture.ts')),fixtureInputs:inputs.length,menuSha256,
    offlineControls:{fiveActs:true,mutatingReadRefused:true,disposedReadRefused:true,reloadBodyIdentical:true,positionAfterAcceptance:5}};
  writeFileSync(join(output,'PREFLIGHT.json'),JSON.stringify(freeze,null,2)+'\n');
  console.log(JSON.stringify(freeze));
} finally {rmSync(temp,{recursive:true});}
