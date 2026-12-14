// These checks run before either dependency installation. Never execute a fixture entry.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { inspectDemo } from './demo.mjs';
import { inspectPublished } from './published.mjs';
import { fixture, put } from './published-fixture.mjs';

const read = (root, path) => JSON.parse(readFileSync(join(root, path)));
const inspect = root => inspectDemo(root, inspectPublished(root));
function setup(t) {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const demo = join(root, 'demo-agent');
  const dependencies = { agentfootprint: '15.0.0', agentthinkingui: '0.23.0' };
  const packages = {};
  for (const [name, version] of Object.entries(dependencies)) {
    put(demo, 'node_modules/' + name + '/package.json', { name, version, main: 'index.js' });
    put(demo, 'node_modules/' + name + '/index.js', 'throw Error("fixture executed")');
    packages['node_modules/' + name] = {
      version, resolved: 'https://registry.npmjs.org/' + name + '/-/' + name + '-' + version + '.tgz',
      integrity: 'sha512-inert',
    };
  }
  for (const name of ['contextfootprint', 'react', 'react-dom'])
    put(root, 'node_modules/' + name + '/package.json', { name, version: '1.0.0' });
  for (const name of ['footprintjs', 'foottrace', 'contextfootprint', 'react', 'react-dom']) {
    const target = 'node_modules/' + name;
    const { version } = read(root, target + '/package.json');
    dependencies[name] = 'file:../' + target;
    packages['../' + target] = { version };
    packages[target] = { resolved: '../' + target, link: true };
    symlinkSync(join(root, target), join(demo, target), 'dir');
  }
  put(demo, 'package.json', { private: true, dependencies });
  put(demo, 'package-lock.json', { packages: { '': { dependencies }, ...packages } });
  put(demo, 'node_modules/.package-lock.json', { packages });
  return { root, demo };
}

test('the demo is a private host outside the four clean chart namespaces', t => {
  const { root } = setup(t);
  const result = inspect(root);
  assert.equal(result.workspaces, 4);
  assert.equal(result.demo.versions.agentfootprint, '15.0.0');
  assert.equal(result.demo.links.length, 5);
});

for (const [where, file, edit, reason] of [
  ['root', 'package.json', manifest => manifest.devDependencies.agentfootprint = '15.0.0', /demo-only dependency/],
  ['root', 'package-lock.json', lock => lock.packages['node_modules/alias'] = { name: 'agentthinkingui' }, /chart lock/],
  ['demo', 'package.json', manifest => manifest.private = false, /stay private/],
  ['demo', 'package-lock.json', lock => lock.packages['../node_modules/foottrace'].version = '9.9.9', /stale demo/],
  ['demo', 'node_modules/.package-lock.json', lock => delete lock.packages['node_modules/agentfootprint'], /differs from its lock/],
]) test('rejects ' + where + ' drift in ' + file, t => {
  const pair = setup(t);
  const data = read(pair[where], file);
  edit(data);
  put(pair[where], file, data);
  assert.throws(() => inspect(pair.root), reason);
});

for (const name of ['foottrace', 'agentfootprint']) test('refuses a second private ' + name, t => {
  const { root, demo } = setup(t);
  put(demo, 'node_modules/agentfootprint/node_modules/.alias/package.json', { name });
  assert.throws(() => inspect(root), /unexpected physical demo/);
});

test('a matching version copied into the demo cannot replace the shared reader', t => {
  const { root, demo } = setup(t);
  unlinkSync(join(demo, 'node_modules/foottrace'));
  put(demo, 'node_modules/foottrace/package.json', read(root, 'node_modules/foottrace/package.json'));
  assert.throws(() => inspect(root), /must reuse/);
});

test('a hidden alias cannot bring the host package back into the chart tree', t => {
  const { root } = setup(t);
  put(root, 'studio/node_modules/.hidden/agent/package.json', { name: 'agentfootprint' });
  assert.throws(() => inspect(root), /demo-only package/);
});
