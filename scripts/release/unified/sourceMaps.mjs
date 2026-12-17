import { posix } from 'node:path';

// Source Map v3 allows a null slot when the corresponding source is
// available at its relative URL. Preserve virtual modules, third-party
// inputs and transformed sources even if a file has a similar name.
export function reuseSources(path, map, packagedText) {
  if (map.version !== 3 || map.sourceRoot || !Array.isArray(map.sourcesContent)) return;
  const directory = posix.dirname(path);
  for (const [i, source] of map.sources.entries()) {
    const content = map.sourcesContent[i];
    if (typeof content !== 'string' || !/^\.{1,2}\//.test(source)) continue;
    const file = posix.join(directory, source);
    if (file.startsWith('../') || (!file.includes('/src/') && !file.startsWith('src/'))) continue;
    if (packagedText(file) === content) map.sourcesContent[i] = null;
  }
}
