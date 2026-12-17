// Each typed public import has a declaration emitted from the corresponding
// source module. Guides and Vitest must point to the same source build.
export function typedEntries(manifest) {
  return Object.entries(manifest.exports)
    .filter(([, entry]) => entry.types)
    .map(([key, entry]) => ({
      name: manifest.name + key.slice(1),
      path: entry.types.slice(2).replace(/(^|\/)(types|dist)\//, '$1src/').replace(/\.d\.ts$/, '.ts'),
    }));
}
