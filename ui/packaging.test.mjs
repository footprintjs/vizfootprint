/**
 * Case                         | 4.0.1                          | Source package
 * Production implementation    | Included                       | Included with styles and source guides
 * Tests, fixtures and helpers  | Included, some reaching outside | Excluded from sources and declarations
 * Public entry points          | Root plus nine subpaths         | The same exports and built entry points
 */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('packs the UI implementation and leaves test-only sources and declarations in the repository', () => {
  const cwd = fileURLToPath(new URL('.', import.meta.url));
  const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd, encoding: 'utf8' });
  const [archive] = JSON.parse(output);
  const paths = archive.files.map(file => file.path);
  const sources = readdirSync(join(cwd, 'src'), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !/\.(?:test|fixture|coverage\.helpers)\./.test(entry.name))
    .map(entry => relative(cwd, join(entry.parentPath, entry.name)).split(sep).join('/'));
  expect(paths.filter(path => path.startsWith('src/')).sort()).toEqual(sources.sort());
  expect(paths.filter(path => /\.(?:test|fixture|coverage\.helpers)\./.test(path))).toEqual([]);
});
