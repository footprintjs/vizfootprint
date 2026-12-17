import { expect, it } from 'vitest';
import { reuseSources } from '../../scripts/release/unified/sourceMaps.mjs';

it('keeps all mappings and retains every source that cannot be read from the archive', () => {
  const map = {
    version: 3, mappings: 'AAAA',
    sources: ['../src/a.ts', '../src/b.ts', '../src/c.ts', 'virtual:a', '../../../src/a.ts', '../../src/a.ts'],
    sourcesContent: ['a', 'b', 'c', 'd', 'e', 'a'],
  };
  const files = new Map([['ui/src/a.ts', 'a'], ['ui/src/b.ts', 'different'], ['src/a.ts', 'a']]);
  const before = structuredClone(map);
  reuseSources('ui/dist/view.js.map', map, path => files.get(path));
  expect(map).toEqual({ ...before, sourcesContent: [null, 'b', 'c', 'd', 'e', null] });
  const remote = { ...before, sourceRoot: 'https://example.org/' };
  reuseSources('ui/dist/view.js.map', remote, () => { throw Error('remote source'); });
  expect(remote.sourcesContent).toEqual(before.sourcesContent);
});
