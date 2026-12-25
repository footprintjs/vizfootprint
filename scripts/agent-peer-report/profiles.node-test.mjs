import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { inspectSuiteLock, requireSameSuiteLock, suiteManifest, suiteProfile } from './profiles.mjs';

const read = path => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url)));
const pair = file => ({ root: read(file), demo: read('demo-agent/' + file) });

for (const [id, agent, engine, reader] of [
  ['af16', '16.0.0', '14.0.0', '2.2.0'],
  ['af20', '20.2.0', '14.3.0', '2.3.2'],
]) test(id + ' changes the private host and only the selected shared entries', () => {
  const profile = suiteProfile(id);
  const originalManifest = pair('package.json');
  const original = pair('package-lock.json');
  const manifest = suiteManifest(originalManifest, profile);
  assert.equal(originalManifest.root.devDependencies.footprintjs, '14.11.0');
  assert.equal(originalManifest.demo.dependencies.agentfootprint, '21.3.0');
  assert.equal(manifest.demo.dependencies.agentfootprint, agent);
  assert.equal(manifest.root.devDependencies.footprintjs, engine);
  assert.equal(manifest.root.dependencies.foottrace, reader);
  assert.equal(manifest.root.devDependencies.agentfootprint, undefined);
  assert.equal(manifest.root.peerDependencies.footprintjs, '^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0');
  assert.deepEqual(manifest.root.peerDependencies, originalManifest.root.peerDependencies);
  const lock = structuredClone(original);
  Object.assign(lock.root.packages[''], {
    devDependencies: manifest.root.devDependencies, dependencies: manifest.root.dependencies,
  });
  lock.demo.packages[''].dependencies = manifest.demo.dependencies;
  for (const [name, pin] of Object.entries(profile.pins)) {
    const target = name === 'agentfootprint' ? lock.demo : lock.root;
    target.packages['node_modules/' + name] = { ...pin,
      resolved: `https://registry.npmjs.org/${name}/-/${name}-${pin.version}.tgz` };
    if (name !== 'agentfootprint') lock.demo.packages['../node_modules/' + name].version = pin.version;
  }
  const shared = ['node_modules/footprintjs', 'node_modules/foottrace'];
  assert.deepEqual(inspectSuiteLock(original, lock, manifest, profile).changed, {
    root: ['', ...shared],
    demo: ['', ...shared.map(path => '../' + path), 'node_modules/agentfootprint'],
  });
  for (const key of ['root','demo']) {
    const snapshot = Buffer.from(JSON.stringify(lock[key]));
    requireSameSuiteLock(snapshot, Buffer.from(JSON.stringify(lock[key])));
    assert.throws(() => requireSameSuiteLock(snapshot, Buffer.from('changed')), /qualified alternate lock changed/);
  }
  for (const [change, reason] of [
    [data => { data.demo.packages['../node_modules/foottrace'].version = '3.1.0'; }, /stale demo link/],
    [data => { data.root.packages['node_modules/agentfootprint'] = {}; }, /unexpected alternate/],
    [data => { data.demo.packages['node_modules/agentfootprint/node_modules/foottrace'] = {}; }, /unexpected alternate/],
    [data => { data.root.packages[''].peerDependencies.footprintjs = '^14.3.0'; }, /unexpected temporary lock root/],
    [data => { data.demo.packages['node_modules/agentthinkingui'].version = '99.0.0'; }, /unexpected alternate/],
    [data => { data.root.packages['node_modules/footprintjs'] = original.root.packages['node_modules/footprintjs']; }, /wrong locked version/],
    [data => { data.root.packages['node_modules/foottrace'].integrity = 'sha512-wrong'; }, /wrong registry integrity/],
    [data => { data.demo.packages['node_modules/agentfootprint'].integrity = 'sha512-wrong'; }, /wrong registry integrity/],
  ]) {
    const edited = structuredClone(lock);
    change(edited);
    assert.throws(() => inspectSuiteLock(original, edited, manifest, profile), reason);
  }
});
