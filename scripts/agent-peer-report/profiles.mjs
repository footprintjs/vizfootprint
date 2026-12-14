import assert from 'node:assert/strict';
import { registryEntry } from '../native-cohort/registry-lock.mjs';

const hostPins = Object.freeze({
  agentfootprint: Object.freeze({
    version: '20.2.0',
    integrity: 'sha512-sMMTuZMrJJlKbOw5hlp2+JLSCEgiiVmKVGGFYzkHoxguzgbZKmXpsPS2mqRRqS+qT5SwYnpJ8MBIk18gyJEKEg==',
  }),
  footprintjs: Object.freeze({
    version: '14.3.0',
    integrity: 'sha512-pekliA0XwBZfBI2AF9Ce5YfgmC6p+CwqpERqCJvSjxFvFoBwgy5E9OoDWUs87uUdR9xb4BNxvhMIpe+NTfZYXA==',
  }),
  foottrace: Object.freeze({
    version: '2.3.2',
    integrity: 'sha512-/+jT3hg6SxvHQVd1LVi/CqagL+wkwlqQmNuvaGJCstb7h6nwVyHGKIJGaqQVL5eedXpVYUSV9zXrcMAVZ7xbfA==',
  }),
});

export function suiteProfile(id) {
  switch (id) {
    case 'af16': return { agent: '16.0.0', pins: null };
    case 'af20': return { agent: hostPins.agentfootprint.version, pins: hostPins };
    default: throw Error('Unknown AgentFootprint report profile');
  }
}

export function suiteManifest(original, profile) {
  const { root, demo } = structuredClone(original);
  demo.dependencies.agentfootprint = profile.agent;
  if (profile.pins) {
    root.devDependencies.footprintjs = profile.pins.footprintjs.version;
    root.dependencies.foottrace = profile.pins.foottrace.version;
  }
  return { root, demo };
}

function changedRows(original, lock, allowed) {
  const paths = new Set([...Object.keys(original.packages), ...Object.keys(lock.packages)]);
  const changed = [...paths].filter(path =>
    JSON.stringify(original.packages[path]) !== JSON.stringify(lock.packages[path])).sort();
  assert.deepEqual(changed, allowed.sort(), 'unexpected alternate package graph');
  return changed;
}

const shared = ['footprintjs', 'foottrace'];
const changedCore = profile => profile.pins ? shared.map(name => 'node_modules/' + name) : [];

// Admit only the selected core packages before npm runs the root prepare scripts.
export function inspectCoreLock(original, lock, manifest, profile) {
  assert.deepEqual(lock.packages[''], {
    ...original.packages[''],
    dependencies: manifest.dependencies,
    devDependencies: manifest.devDependencies,
  }, 'unexpected temporary lock root');
  const selected = {};
  for (const name of shared) selected[name] = registryEntry(lock, name, profile.pins?.[name]);
  const paths = changedCore(profile);
  const changed = changedRows(original, lock, paths.length ? ['', ...paths] : []);
  return { selected, changed };
}

export function inspectSuiteLock(original, lock, manifest, profile) {
  const core = inspectCoreLock(original.root, lock.root, manifest.root, profile);
  assert.deepEqual(lock.demo.packages[''], {
    ...original.demo.packages[''],
    dependencies: manifest.demo.dependencies,
  }, 'unexpected temporary demo root');
  const selected = { ...core.selected, agentfootprint: registryEntry(lock.demo, 'agentfootprint', profile.pins?.agentfootprint) };
  assert.equal(selected.agentfootprint.version, profile.agent);
  for (const name of shared) {
    const location = 'node_modules/' + name;
    assert.equal(lock.demo.packages['../' + location].version, selected[name].version, 'stale demo link');
    assert.deepEqual(lock.demo.packages[location], { resolved: '../' + location, link: true });
  }
  const paths = changedCore(profile);
  const demo = changedRows(original.demo, lock.demo, ['', 'node_modules/agentfootprint', ...paths.map(path => '../' + path)]);
  return { changed: { root: core.changed, demo }, selected };
}

export function requireSameSuiteLock(qualified, current) {
  assert(qualified.equals(current), 'qualified alternate lock changed during the suite');
}
