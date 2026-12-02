import assert from 'node:assert/strict';

export function registryEntry(lock, name, pin) {
  const root = `node_modules/${name}`;
  const entries = Object.entries(lock.packages).filter(([path, item]) =>
    path === root || path.endsWith(`/${root}`) || item.name === name);
  assert.equal(entries.length, 1, `one locked ${name} required`);
  assert.equal(entries[0][0], root, 'core package must be hoisted');
  const selected = entries[0][1];
  assert.match(selected.version, /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/, 'published stable core required');
  assert.equal(selected.resolved, `https://registry.npmjs.org/${name}/-/${name}-${selected.version}.tgz`);
  if (pin) {
    assert.equal(selected.version, pin.version, `wrong locked version for ${name}`);
    assert.equal(selected.integrity, pin.integrity, `wrong registry integrity for ${name}`);
  }
  return selected;
}
