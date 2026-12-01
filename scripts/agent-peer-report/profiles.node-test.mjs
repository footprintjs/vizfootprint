import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { inspectSuiteLock, suiteManifest, suiteProfile } from './profiles.mjs';

const read = path => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url)));

test('the host report admits only the three exact public archive entries', () => {
  const profile = suiteProfile('af20');
  const originalManifest = read('package.json');
  const original = read('package-lock.json');
  const manifest = suiteManifest(originalManifest, profile);
  assert.equal(originalManifest.devDependencies.footprintjs, '14.0.0');
  assert.equal(manifest.peerDependencies.footprintjs, '^14.0.0');
  assert.deepEqual(manifest.peerDependencies, originalManifest.peerDependencies);
  const lock = structuredClone(original);
  Object.assign(lock.packages[''], {
    devDependencies: manifest.devDependencies,
    dependencies: manifest.dependencies,
  });
  for (const [name, pin] of Object.entries(profile.pins)) {
    lock.packages['node_modules/' + name] = { ...pin,
      resolved: `https://registry.npmjs.org/${name}/-/${name}-${pin.version}.tgz` };
  }
  assert.deepEqual(inspectSuiteLock(original, lock, manifest, profile).changed,
    ['', 'node_modules/agentfootprint', 'node_modules/footprintjs', 'node_modules/foottrace']);

  for (const [change, reason] of [
    [data => { data.packages['node_modules/footprintjs'] = original.packages['node_modules/footprintjs']; },
      /wrong locked version/],
    [data => { data.packages['node_modules/foottrace'].integrity = 'sha512-wrong'; }, /wrong registry integrity/],
    [data => { data.packages['node_modules/agentfootprint/node_modules/foottrace'] = data.packages['node_modules/foottrace']; },
      /one locked foottrace/],
    [data => { data.packages[''].peerDependencies.footprintjs = '^14.3.0'; }, /unexpected temporary lock root/],
  ]) {
    const edited = structuredClone(lock);
    change(edited);
    assert.throws(() => inspectSuiteLock(original, edited, manifest, profile), reason);
  }
});
