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
    case 'af16': return { agent: '16.0.0', pins: null, packages: ['agentfootprint'] };
    case 'af20': return { agent: hostPins.agentfootprint.version, pins: hostPins, packages: Object.keys(hostPins) };
    default: throw Error('Unknown AgentFootprint report profile');
  }
}

export function suiteManifest(original, profile) {
  const manifest = structuredClone(original);
  manifest.devDependencies.agentfootprint = profile.agent;
  if (profile.pins) {
    manifest.devDependencies.footprintjs = profile.pins.footprintjs.version;
    manifest.dependencies.foottrace = profile.pins.foottrace.version;
  }
  return manifest;
}

export function inspectSuiteLock(original, lock, manifest, profile) {
  const allowed = ['', ...profile.packages.map(name => 'node_modules/' + name)].sort();
  const paths = new Set([...Object.keys(original.packages), ...Object.keys(lock.packages)]);
  const changed = [...paths].filter(path =>
    JSON.stringify(original.packages[path]) !== JSON.stringify(lock.packages[path])).sort();
  const expectedRoot = {
    ...original.packages[''],
    dependencies: manifest.dependencies,
    devDependencies: manifest.devDependencies,
  };
  assert.deepEqual(lock.packages[''], expectedRoot, 'unexpected temporary lock root');
  const selected = Object.fromEntries(profile.packages.map(name =>
    [name, registryEntry(lock, name, profile.pins?.[name])]));
  assert.equal(selected.agentfootprint.version, profile.agent);
  assert.deepEqual(changed, allowed, 'unexpected alternate package graph');
  return { changed, selected };
}

export function requireSameSuiteLock(qualified, current) {
  assert(qualified.equals(current), 'qualified alternate lock changed during the suite');
}
