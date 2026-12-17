// Resolve every typed public entry to source in tests. Mixing source with
// built modules would duplicate session owners and hide lines from coverage.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { typedEntries } from './scripts/guides/entries.mjs';

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const entries = typedEntries(manifest);
export const DOORS = Object.fromEntries(entries
  .filter(entry => entry.path.startsWith('src/'))
  .map(({ name, path }) => [name === manifest.name ? '.' : name.slice(manifest.name.length + 1), path.slice(4)]));

export const vizfootprintAliases = entries.map(({ name, path }) => ({
  find: new RegExp('^' + name + '$'),
  replacement: fileURLToPath(new URL(path, import.meta.url)),
}));
