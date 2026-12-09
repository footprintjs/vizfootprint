/**
 * `src/meaning/` is free of the session: its shipping files import only each
 * other and two leaf modules of `src/name` (the visible-words rule and the
 * quoting of caller text), so the folder can move to a shared base unchanged.
 * Read with the TypeScript parser, every import, export-from and dynamic
 * import alike.
 *
 * `ViewInfo` (`vizfootprint/session`) satisfies `ViewActs`, so a host hands
 * `overview().views` straight in: pinned here at the type level, by a
 * type-only import that the compiler erases.
 */
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { ViewInfo } from '../session/types.js';
import type { ViewActs } from './index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ALLOWED_OUTSIDE = new Set(['../name/visible.js', '../name/quote.js']);

/** Every module a file names: static imports, exports from, and dynamic imports with a literal. */
function importsOf(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [first] = node.arguments;
      found.push(first !== undefined && ts.isStringLiteral(first) ? first.text : '<computed>');
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const shipping = readdirSync(here).filter((name) => name.endsWith('.ts') && !/\.(?:test|fixture|helpers)\.ts$/.test(name));

describe('src/meaning is free of the session', () => {
  it('reads every shipping file of the folder', () => {
    expect(shipping.sort()).toEqual(['bounds.ts', 'index.ts', 'nearest.ts', 'readData.ts', 'readMeanings.ts', 'serve.ts', 'types.ts', 'words.ts']);
  });

  it.each(shipping)('%s imports only its own folder and the two name leaves', (name) => {
    const outside = importsOf(path.join(here, name)).filter((spec) => !/^\.\/[A-Za-z]+\.js$/.test(spec) && !ALLOWED_OUTSIDE.has(spec));
    expect(outside).toEqual([]);
  });

  it('ViewInfo satisfies ViewActs', () => {
    const fits = (views: readonly ViewInfo[]): readonly ViewActs[] => views;
    expect(fits([])).toEqual([]);
  });
});
