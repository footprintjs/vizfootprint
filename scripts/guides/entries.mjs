// Package exports are the source for aliases, build inputs and guide links.
// Workspace types use types/ except for core and the Vega bridge, which use dist/.
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));

export function sourceFile(types, base = root) {
  const parts = types.split('/');
  const dir = parts.findIndex(part => part === 'types' || part === 'dist');
  if (dir < 1 || parts[0] !== '.' || parts.includes('..') || !types.endsWith('.d.ts')) {
    throw new Error('Unexpected public declaration path ' + types);
  }
  parts[dir] = 'src';
  const stem = parts.slice(1).join('/').slice(0, -5);
  const files = ['.ts', '.tsx'].map(ext => stem + ext).filter(file => existsSync(join(base, file)));
  if (files.length !== 1) throw new Error('Expected one source module for ' + types);
  return files[0];
}

export function typedEntries(manifest) {
  return Object.entries(manifest.exports)
    .filter(([, entry]) => entry.types)
    .map(([key, entry]) => ({ name: manifest.name + key.slice(1), path: sourceFile(entry.types) }));
}
