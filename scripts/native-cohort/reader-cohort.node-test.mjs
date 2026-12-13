import assert from 'node:assert/strict';
import test from 'node:test';
import { candidateIntegrity, readerDependencies, verifyReaderGraph } from '../release/consumer/reader-cohort.mjs';
import { registryEntry } from './registry-lock.mjs';

const stable = { full: true };
const rc = { ...stable, agent21RC: true };

function fixture(options) {
  const packages = {};
  for (const [name, version] of Object.entries(readerDependencies(options))) {
    packages['node_modules/' + name] = {
      version, resolved: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`,
      integrity: options.agent21RC ? candidateIntegrity[name] : 'sha512-inert',
    };
  }
  return { packages };
}

test('the prerelease is confined to an explicit, fully pinned archive consumer', () => {
  assert.deepEqual(readerDependencies({}), { footprintjs: '14.6.0', foottrace: '2.3.2' });
  assert.equal(readerDependencies(stable).agentfootprint, '20.23.0');
  assert.deepEqual(readerDependencies(rc), { agentfootprint: '21.0.0-rc.0', footprintjs: '14.11.0', foottrace: '3.3.1' });
  assert.throws(() => readerDependencies({ agent21RC: true }), /requires --full/);
  verifyReaderGraph(fixture(stable), stable);
  verifyReaderGraph(fixture(rc), rc);
  assert.throws(() => registryEntry(fixture(rc), 'agentfootprint'), /published stable/);
  assert.throws(() => verifyReaderGraph(fixture(rc), stable));
  assert.throws(() => verifyReaderGraph(fixture(stable), rc));
});

test('each consumer rejects a nested engine, reader or agent', () => {
  for (const options of [stable, rc]) {
    for (const name of Object.keys(readerDependencies(options))) {
      const lock = fixture(options);
      lock.packages['node_modules/a/node_modules/' + name] = lock.packages['node_modules/' + name];
      assert.throws(() => verifyReaderGraph(lock, options), /one (locked|candidate)/);
    }
  }
});

test('an agent-free host refuses direct, nested and aliased agent installations', () => {
  verifyReaderGraph(fixture({}), {});
  for (const path of ['node_modules/agentfootprint', 'node_modules/a/node_modules/agentfootprint', 'node_modules/alias']) {
    const lock = fixture({});
    lock.packages[path] = path.endsWith('alias') ? { name: 'agentfootprint' } : {};
    assert.throws(() => verifyReaderGraph(lock, {}), /base consumer/);
  }
});

test('any candidate version, registry URL or digest mismatch refuses', () => {
  for (const name of Object.keys(candidateIntegrity)) {
    for (const key of ['version', 'resolved', 'integrity']) {
      const lock = fixture(rc);
      lock.packages['node_modules/' + name][key] += 'x';
      assert.throws(() => verifyReaderGraph(lock, rc));
    }
  }
});
