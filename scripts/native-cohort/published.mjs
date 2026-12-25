// Normal published installations share the existing physical census, without producer effects.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { realpathSync as canonical } from 'node:fs';
import { regular } from './files.mjs';
import { owner, physicalCensus } from './installed.mjs';
import { registryEntry } from './registry-lock.mjs';
import { inspectDemo } from './demo.mjs';

export function inspectPublished(root) {
  return inspectInstalled(root, null);
}

export function inspectAlternate(root, pins) {
  assert(pins?.agentfootprint && pins?.footprintjs && pins?.foottrace, 'exact host profile required');
  return inspectDemo(root, inspectInstalled(root, pins), pins.agentfootprint);
}

function inspectInstalled(root, pins) {
  root = canonical(root);
  const parse = bytes => JSON.parse(bytes);
  const manifest = parse(regular(join(root, 'package.json')));
  const lock = parse(regular(join(root, 'package-lock.json'), 8 * 1024 * 1024));
  assert.equal(manifest.dependencies.footprintjs, undefined, 'the host owns the engine peer');
  assert.equal(typeof manifest.peerDependencies.footprintjs, 'string', 'required engine peer missing');
  assert.notEqual(manifest.peerDependenciesMeta?.footprintjs?.optional, true, 'engine peer must be required');
  const census = physicalCensus(root, parse), versions = {}, roots = {};
  for (const name of ['agentfootprint', 'agentthinkingui']) {
    assert(!census.packages.some(pkg => pkg.name === name), 'demo-only package installed in root graph');
    for (const section of ['dependencies', 'peerDependencies', 'optionalDependencies', 'devDependencies'])
      assert.equal(manifest[section]?.[name], undefined, 'demo-only dependency in chart manifest');
    for (const [path, pkg] of Object.entries(lock.packages))
      assert(!(path.endsWith('node_modules/' + name) || pkg.name === name), 'demo-only package in chart lock');
  }
  for (const name of ['footprintjs', 'foottrace']) {
    const actual = census.packages.filter(pkg => pkg.name === name);
    assert.equal(actual.length, 1, `one physical ${name} required`);
    const selected = registryEntry(lock, name, pins?.[name]);
    assert.equal(actual[0].version, selected.version, 'installed version differs from the genuine lock');
    roots[name] = actual[0].root; versions[name] = selected.version;
    const key = relative(root, roots[name]).split('\\').join('/');
    assert(census.hiddenLocks.some(hidden => (!hidden.base || key.startsWith(hidden.base + '/'))
      && Object.hasOwn(hidden.packages, hidden.base ? key.slice(hidden.base.length + 1) : key)),
      'selected core missing from actual hidden lock');
  }
  if (pins) {
    assert.equal(manifest.peerDependencies.footprintjs, '^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0', 'authored engine range changed');
    assert.equal(manifest.devDependencies.footprintjs, pins.footprintjs.version);
    assert.equal(manifest.dependencies.foottrace, pins.foottrace.version);
  } else {
    inspectFloor(manifest, versions);
  }
  for (const hidden of census.hiddenLocks) for (const [path, item] of Object.entries(hidden.packages)) {
    const expected = lock.packages[hidden.base ? hidden.base + '/' + path : path];
    assert(expected, 'hidden lock contains an unrecorded package');
    for (const key of ['version', 'resolved', 'integrity', 'link']) assert.deepEqual(item[key], expected[key]);
  }
  for (const path of [...census.workspaceRoots, ...census.packages.map(pkg => pkg.root)]) {
    const here = createRequire(join(path, 'package.json'));
    for (const name of ['footprintjs', 'foottrace']) {
      assert.equal(owner(here.resolve(name), name, parse), roots[name], 'owner resolves another physical core');
    }
  }
  return { kind: 'published-installed-cohort', versions, workspaces: census.workspaceRoots.length,
    roots, dependencyNamespaces: census.dependencyNamespaces, hiddenLocks: census.hiddenLocks.length };
}

function inspectFloor(manifest, versions) {
  // Keep the public floor independent of the newer engine required by the development agent.
  assert.equal(manifest.peerDependencies.footprintjs, '^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0', 'authored engine range changed');
  assert.equal(manifest.devDependencies.footprintjs, '14.11.0', 'authored development engine changed');
  assert.equal(versions.footprintjs, manifest.devDependencies.footprintjs, 'authored development engine differs');
  assert.equal(manifest.dependencies.foottrace, '^2.1.0 || ^3.1.0 || ^4.0.0', 'authored stable reader ranges changed');
  // The checked-out 14.11.0 engine cannot share Foottrace 4. Exercise 4 with the packed core on 15.3.0, 16.0.0 and 17.0.0.
  const floors = [[2, 1, 0], [3, 1, 0]];
  const reader = versions.foottrace.split('.').map(Number);
  assert(reader.every(Number.isSafeInteger), 'bounded reader version required');
  assert(floors.some(([major, minor, patch]) => reader[0] === major &&
    (reader[1] > minor || reader[1] === minor && reader[2] >= patch)), 'installed reader excludes authored range');
}
