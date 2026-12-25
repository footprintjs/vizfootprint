import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fixture, put } from './published-fixture.mjs';
import { inspectPublished } from './published.mjs';

test('the host may supply stable engine 14, 15, 16 or 17 while the workspace keeps its older compatible graph', () => {
  const root = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url)));
  assert.equal(root.peerDependencies.footprintjs, '^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0');
  assert.equal(root.dependencies.footprintjs, undefined);
  assert.equal(root.dependencies.foottrace, '^2.1.0 || ^3.1.0 || ^4.0.0');
  assert.equal(root.devDependencies.footprintjs, '14.11.0');
  assert.equal(root.devDependencies.agentfootprint, undefined);
  assert.equal(root.devDependencies.agentthinkingui, undefined);
  const demo = JSON.parse(readFileSync(new URL('../../demo-agent/package.json', import.meta.url)));
  const demoLock = JSON.parse(readFileSync(new URL('../../demo-agent/package-lock.json', import.meta.url)));
  assert.equal(demo.private, true);
  assert.equal(demo.dependencies.agentfootprint, '21.3.0');
  const agentPaths = Object.keys(demoLock.packages).filter(path => path.endsWith('node_modules/agentfootprint'));
  assert.deepEqual(agentPaths, ['node_modules/agentfootprint']);
  assert.equal(demoLock.packages[agentPaths[0]].version, '21.3.0');
  const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url)));
  assert.equal(lock.packages[''].dependencies.foottrace, root.dependencies.foottrace);
  for (const [name, version] of [['footprintjs', '14.11.0'], ['foottrace', '3.3.1']]) {
    assert.equal(demoLock.packages['../node_modules/' + name].version, version);
    const paths = Object.keys(lock.packages).filter(path => path.endsWith('node_modules/' + name));
    assert.deepEqual(paths, ['node_modules/' + name]);
    assert.equal(lock.packages[paths[0]].version, version);
  }
  assert.equal(root.devDependencies.contextfootprint, '0.1.1');
});

test('normal lock and every workspace resolve one real engine and reader without executing packages', () => {
  const root = fixture();
  try {
    assert.deepEqual(inspectPublished(root).versions, { footprintjs: '14.11.0', foottrace: '3.3.1' });
    assert.equal(inspectPublished(root).workspaces, 4);
  } finally { rmSync(root, { recursive: true }); }
});

test('hidden copies in every dependency namespace and alias packages refuse', () => {
  for (const scope of ['', 'ui/', 'studio/', 'bridges/vega-lite/']) {
    const root = fixture();
    try {
      put(root, scope + 'node_modules/.hidden/alias/package.json', { name: 'foottrace', version: '1.0.0' });
      assert.throws(() => inspectPublished(root), /one physical/);
    } finally { rmSync(root, { recursive: true }); }
  }
});

test('changed selected bytes metadata, missing locks and package aliases refuse', () => {
  for (const change of [
    root => put(root, 'node_modules/footprintjs/package.json', { name: 'footprintjs', version: '13.0.0', main: 'index.js' }),
    root => put(root, 'node_modules/.package-lock.json', { packages: {} }),
    root => symlinkSync(join(root, 'node_modules/foottrace'), join(root, 'node_modules/trace-alias')),
  ]) {
    const root = fixture();
    try { change(root); assert.throws(() => inspectPublished(root)); }
    finally { rmSync(root, { recursive: true }); }
  }
});

test('the engine is a required host peer, not an optional or hidden second owner', () => {
  for (const change of [pkg => { pkg.peerDependenciesMeta = { footprintjs: { optional: true } }; },
    pkg => { pkg.dependencies.footprintjs = '^14.0.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.11.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0 || 15.0.0-rc.1'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0 || 15.0.0-rc.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0 || ^15.0.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0 || ^16.0.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0 || ^15.0.0 || ^16.0.0'; },
    pkg => { pkg.peerDependencies.footprintjs = '^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0 || ^18.0.0'; },
    pkg => { pkg.devDependencies.footprintjs = '14.0.0'; }]) {
    const root = fixture();
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'))); change(pkg);
      put(root, 'package.json', pkg);
      assert.throws(() => inspectPublished(root));
    } finally { rmSync(root, { recursive: true }); }
  }
});

test('the three explicit reader floors cannot be widened or silently dropped', () => {
  for (const range of ['*', '^2.1.0', '^3.1.0', '^2.1.0 || ^3.1.0', '^3.1.0 || ^4.0.0',
    '^2.1.0 || ^3.0.0 || ^4.0.0', '^2.1.0 || ^3.1.0 || ^4.0.0-rc.0', '^2.1.0 || ^3.1.0 || ^4.0.0 || ^5.0.0']) {
    const root = fixture();
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json')));
      pkg.dependencies.foottrace = range;
      put(root, 'package.json', pkg);
      assert.throws(() => inspectPublished(root), /authored stable reader ranges/);
    } finally { rmSync(root, { recursive: true }); }
  }
});

test('the development engine still excludes Foottrace 4 even when all lock entries agree', () => {
  for (const [name, version, accepted] of [['footprintjs', '13.0.0', false],
    ['foottrace', '1.11.1', false], ['foottrace', '2.0.0', false], ['foottrace', '2.1.0', true], ['foottrace', '2.2.0', true],
    ['foottrace', '3.0.99', false], ['foottrace', '3.1.0', true], ['foottrace', '3.3.1', true],
    ['foottrace', '4.0.0', false], ['foottrace', '4.2.0', false], ['foottrace', '5.0.0', false],
    ['foottrace', '3.9007199254740992.0', false]]) {
    const root = fixture();
    try {
      put(root, `node_modules/${name}/package.json`, { name, version, main: 'index.js' });
      for (const path of ['package-lock.json', 'node_modules/.package-lock.json']) {
        const lock = JSON.parse(readFileSync(join(root, path)));
        Object.assign(lock.packages['node_modules/' + name], { version,
          resolved: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz` });
        put(root, path, lock);
      }
      if (accepted) assert.equal(inspectPublished(root).versions.foottrace, version);
      else assert.throws(() => inspectPublished(root), /authored|reader|development/);
    } finally { rmSync(root, { recursive: true }); }
  }
});
