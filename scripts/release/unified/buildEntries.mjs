// Each private workspace declares its own exports. An ESM build reads the
// same mapping that exports:sync mirrors into the public package.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sourceFile } from '../../guides/entries.mjs';

export function buildEntries(manifest) {
  const { exports } = JSON.parse(readFileSync(manifest, 'utf8'));
  const dir = fileURLToPath(new URL('.', manifest));
  return Object.entries(exports).filter(([, entry]) => entry.types).map(([key, entry]) => {
    if (!entry.import?.startsWith('./dist/') || !entry.import.endsWith('.js') || entry.import.includes('..')) {
      throw new Error('Expected a workspace JavaScript output for ' + key);
    }
    return { key, source: sourceFile(entry.types, dir), output: entry.import.slice(2), commonJS: entry.require };
  });
}
