/**
 * WHICH DOORS OF THE PACKAGE NEED THE ENGINE. A page that calculates nothing installs `vizfootprint` alone, so every other
 * door has to do without footprintjs, in its code and in its types: a type that names it would not compile there either.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const { exports: entries } = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8')) as { exports: Record<string, string | { default: string }> };
const PACKAGE = /^(footprintjs|foottrace)(?:\/|$)/;

/** The source file behind each door of the core. The UI, Studio and the bridge are built by themselves, on top of these doors. */
const DOORS = Object.entries(entries).flatMap(([door, to]) => {
  const file = typeof to === 'string' ? undefined : /^\.\/dist\/(.+)\.js$/.exec(to.default)?.[1];
  return file === undefined ? [] : [[door, `${ROOT}src/${file}.ts`] as const];
});

const DOOR_FILES = new Map(DOORS.map(([door, file]) => [`vizfootprint${door.slice(1)}`, file]));

/** A file and everything it imports, and the packages they name, as code or as a type. What is loaded later (`import()`) counts too. */
function behind(start: string): { files: string[]; packages: string[] } {
  const named = new Set<string>();
  const files = new Set([start]);
  for (const file of files) {
    for (const { fileName: to } of ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles) {
      const [, name] = PACKAGE.exec(to) ?? [];
      if (name !== undefined) named.add(name);
      const next = [to.replace(/\.js$/, '.ts'), to.replace(/\.js$/, '.tsx')].map((path) => resolve(dirname(file), path)).find((path) => to.startsWith('.') && existsSync(path)) ?? DOOR_FILES.get(to);
      if (next !== undefined) files.add(next);
    }
  }
  return { files: [...files], packages: [...named].sort() };
}

describe('a page installs footprintjs when it calculates, and not before', () => {
  it('is needed by the door of the calculations alone', () => {
    expect(DOORS.length).toBeGreaterThan(25);
    expect(DOORS.map(([door, file]) => [door, behind(file).packages] as const).filter(([, names]) => names.length > 0)).toEqual([
      ['./calculations', ['footprintjs', 'foottrace']],
      ['./record', ['foottrace']], // writes the record of a session, and foottrace is installed with the library
    ]);
  });

  it('and no other door reaches a file of src/calculations', () => {
    const reach = DOORS.filter(([, file]) => behind(file).files.some((path) => path.startsWith(`${ROOT}src/calculations/`))).map(([door]) => door);
    expect(reach).toEqual(['./calculations']);
  });
});
