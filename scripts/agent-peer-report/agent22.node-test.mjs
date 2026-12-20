import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { candidate } from './agent22.mjs';
import { registryEntry } from '../native-cohort/registry-lock.mjs';

const copy = () => ['package-lock.json', 'demo-agent/package-lock.json', 'demo-agent/package.json']
  .map(path => JSON.parse(readFileSync(path)));

test('the isolated demo uses the candidate and the engine shares its reader', () => {
  const [root, demo, manifest] = candidate(...copy());
  const agent = demo.packages['node_modules/agentfootprint'];
  assert.equal(agent.version, '22.0.0-rc.0');
  assert.equal(manifest.dependencies.agentfootprint, agent.version);
  assert.deepEqual(demo.packages[''].dependencies, manifest.dependencies);
  assert.equal(root.packages['node_modules/agentfootprint'], undefined);
  assert.equal(root.packages['node_modules/foottrace'].version, '3.4.0');
  assert.equal(demo.packages['../node_modules/foottrace'].version, '3.4.0');
  assert.deepEqual(demo.packages['node_modules/foottrace'], {resolved: '../node_modules/foottrace', link: true});
  assert.throws(() => registryEntry(demo, 'agentfootprint'), /stable core required/);
});

test('refuse a public demo, an out-of-sync private manifest and an unreviewed core', () => {
  for (const edit of [
    ([, , app]) => { app.private = false; },
    ([, , app]) => { app.dependencies.agentfootprint = 'latest'; },
    ([root]) => { root.packages['node_modules/footprintjs'].version = '15.0.0'; },
  ]) {
    const data = copy();
    edit(data);
    assert.throws(() => candidate(...data), assert.AssertionError);
  }
});
