import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preProcessFile } from 'typescript';
import { expect, it } from 'vitest';

const src = fileURLToPath(new URL('../../', import.meta.url));
const localFiles = (file) => preProcessFile(readFileSync(file, 'utf8')).importedFiles
  .map(({ fileName }) => fileName)
  .filter(name => name.startsWith('.') && name.endsWith('.js'))
  .map(name => resolve(dirname(file), name.slice(0, -3) + '.ts'));

// The builder imports the session factory. Even a type-only return edge to
// that factory pulls the full implementation into the declaration graph.
it('keeps session operations below the factory and the dashboard builder', () => {
  const factory = resolve(src, 'session/session.ts');
  const forbidden = new Set([factory, resolve(src, 'def/buildDashboard.ts'), resolve(src, 'def/index.ts')]);
  const seen = new Set();
  const visit = (file, path) => {
    if (forbidden.has(file)) throw new Error(path.map(p => relative(src, p)).join(' -> '));
    if (seen.has(file)) return;
    seen.add(file);
    for (const next of localFiles(file)) visit(next, [...path, next]);
  };
  for (const file of localFiles(factory)) visit(file, [factory, file]);
  expect(seen.has(resolve(src, 'session/runtime/actions/dispatch.ts'))).toBe(true);
  expect(seen.has(resolve(src, 'def/restore.ts'))).toBe(true);
});
