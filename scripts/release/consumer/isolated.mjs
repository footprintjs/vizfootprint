import assert from 'node:assert/strict';

// npm records a package alias under its installation name, with the real name in the entry.
const legacy = ['vizfootprint-ui', 'vizfootprint-studio', 'vizfootprint-vega-lite'];
function exclude(lock, names) {
  for (const [path, pkg] of Object.entries(lock.packages)) {
    assert(!names.includes(path.split('node_modules/').at(-1)) && !names.includes(pkg.name), 'unexpected package at ' + path);
  }
}

export function assertUnified(lock) {
  exclude(lock, legacy);
  const copies = Object.keys(lock.packages).filter(path =>
    path.endsWith('node_modules/vizfootprint') || lock.packages[path].name === 'vizfootprint');
  assert.deepEqual(copies, ['node_modules/vizfootprint'], 'Expected one installed copy of VizFootprint');
}

export const withoutEngine = lock => exclude(lock, ['footprintjs']);

// Chart and report consumers must not be forced to install a second renderer.
export function noExtras(lock, { react = false } = {}) {
  assertUnified(lock);
  const optional = ['agentfootprint', 'storydeck', 'footprint-storydeck', 'vega', 'vega-lite', '@duckdb/duckdb-wasm'];
  if (!react) optional.push('react', 'react-dom');
  exclude(lock, optional);
}
