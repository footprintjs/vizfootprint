import assert from 'node:assert/strict';
import { registryEntry } from '../native-cohort/registry-lock.mjs';

// The older agent exercises the public engine floor, including its compatible reader.
const floorPins = Object.freeze({
  agentfootprint: Object.freeze({
    version: '16.0.0',
    integrity: 'sha512-cTM5/XDuJwfUGoMj73ZS/jk40l8omEvbozhE1aXLOyzCRuDZ499Aktco27DwKklrhPbF2jskRERmI3WHMmsHGw==',
  }),
  footprintjs: Object.freeze({
    version: '14.0.0',
    integrity: 'sha512-u3KY0b8E4PKeneYzb77vk1qWvX9HeLlKewagFYjsdBFXK7EjEv+x9XjOItiP8/8okTDlYwvBvWBMtEuIsYEP2w==',
  }),
  foottrace: Object.freeze({
    version: '2.2.0',
    integrity: 'sha512-jVs9jjZwQbByxPHFMS4sDX0RC4JIFAihD1llnsB0BSXn9LVwkfr17h9Kl+LFryp5H3axDOyHYonxQKdCncABfA==',
  }),
});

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
  const pins = id === 'af16' ? floorPins : id === 'af20' ? hostPins : null;
  if (!pins) throw Error('Unknown AgentFootprint report profile');
  return { agent: pins.agentfootprint.version, pins };
}

export function suiteManifest(original, profile) {
  const { root, demo } = structuredClone(original);
  demo.dependencies.agentfootprint = profile.agent;
  root.devDependencies.footprintjs = profile.pins.footprintjs.version;
  root.dependencies.foottrace = profile.pins.foottrace.version;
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
const changedCore = shared.map(name => 'node_modules/' + name);

// Admit only the selected core packages before npm runs the root prepare scripts.
export function inspectCoreLock(original, lock, manifest, profile) {
  assert.deepEqual(lock.packages[''], {
    ...original.packages[''],
    dependencies: manifest.dependencies,
    devDependencies: manifest.devDependencies,
  }, 'unexpected temporary lock root');
  const selected = {};
  for (const name of shared) selected[name] = registryEntry(lock, name, profile.pins[name]);
  const changed = changedRows(original, lock, ['', ...changedCore]);
  return { selected, changed };
}

export function inspectSuiteLock(original, lock, manifest, profile) {
  const core = inspectCoreLock(original.root, lock.root, manifest.root, profile);
  assert.deepEqual(lock.demo.packages[''], {
    ...original.demo.packages[''],
    dependencies: manifest.demo.dependencies,
  }, 'unexpected temporary demo root');
  const selected = { ...core.selected, agentfootprint: registryEntry(lock.demo, 'agentfootprint', profile.pins.agentfootprint) };
  assert.equal(selected.agentfootprint.version, profile.agent);
  for (const name of shared) {
    const location = 'node_modules/' + name;
    assert.equal(lock.demo.packages['../' + location].version, selected[name].version, 'stale demo link');
    assert.deepEqual(lock.demo.packages[location], { resolved: '../' + location, link: true });
  }
  const demo = changedRows(original.demo, lock.demo, ['', 'node_modules/agentfootprint', ...changedCore.map(path => '../' + path)]);
  return { changed: { root: core.changed, demo }, selected };
}

export function requireSameSuiteLock(qualified, current) {
  assert(qualified.equals(current), 'qualified alternate lock changed during the suite');
}
