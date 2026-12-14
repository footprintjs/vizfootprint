// The demo is deliberately outside the release workspaces. Check both its own
// registry entries and every explicitly shared package before running that host.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { regular } from './files.mjs';
import { owner, scanNamespaces } from './installed.mjs';
import { registryEntry } from './registry-lock.mjs';

const shared = ['footprintjs', 'foottrace', 'contextfootprint', 'react', 'react-dom'];
const local = ['agentfootprint', 'agentthinkingui'];
const parse = bytes => JSON.parse(bytes);
const read = path => parse(regular(path, 1024 * 1024));

export function inspectDemo(root, core, agentPin) {
  root = realpathSync(root);
  const demo = join(root, 'demo-agent');
  const manifest = read(join(demo, 'package.json'));
  const lock = read(join(demo, 'package-lock.json'));
  assert.equal(manifest.private, true, 'the agent demo must stay private');
  assert.deepEqual(Object.keys(manifest.dependencies).sort(), [...local, ...shared].sort());
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
  const links = new Map();
  for (const name of shared) {
    const location = 'node_modules/' + name;
    const target = join(root, location);
    assert.equal(manifest.dependencies[name], 'file:../' + location);
    assert.deepEqual(lock.packages[location], { resolved: '../' + location, link: true });
    assert.equal(realpathSync(join(demo, location)), target, 'demo must reuse the root dependency');
    const installed = read(join(target, 'package.json'));
    assert.equal(installed.name, name);
    assert.equal(lock.packages['../' + location].version, installed.version, 'stale demo dependency link');
    links.set(join(demo, location), target);
  }
  const census = scanNamespaces(demo, parse, [demo], links);
  assert.equal(census.hiddenLocks.length, 1, 'one private installation lock required');
  const { '': _root, ...entries } = lock.packages;
  assert.deepEqual(census.hiddenLocks[0].packages, entries, 'demo installation differs from its lock');
  assert.deepEqual(census.packages.map(pkg => pkg.name).sort(), local, 'unexpected physical demo package');
  const host = createRequire(join(demo, 'package.json'));
  const versions = {};
  for (const name of local) {
    const installed = census.packages.find(pkg => pkg.name === name);
    const locked = registryEntry(lock, name, name === 'agentfootprint' ? agentPin : undefined);
    assert.equal(installed.version, locked.version);
    assert.equal(locked.version, manifest.dependencies[name]);
    assert.equal(installed.root, join(demo, 'node_modules', name));
    assert.equal(owner(host.resolve(name), name, parse), installed.root);
    versions[name] = installed.version;
  }
  for (const folder of [demo, ...census.packages.map(pkg => pkg.root)]) {
    const consumer = createRequire(join(folder, 'package.json'));
    for (const name of ['footprintjs', 'foottrace'])
      assert.equal(owner(consumer.resolve(name), name, parse), core.roots[name], 'demo resolves a different ' + name);
  }
  return { ...core, demo: { versions, links: shared } };
}
