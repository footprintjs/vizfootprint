/**
 * THE DOORS ARE HEADLESS: no file they reach brings React or a component. A
 * worker or a test can fold a view without a screen.
 *
 * Read with the TypeScript compiler's parser. From every source file in this
 * folder, each import that brings a VALUE is followed through the package's
 * own files (a type-only import brings nothing at run time). No file reached
 * may be a component (`.tsx`) or import `react`, `react-dom` or anything under
 * them.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The modules a file imports values from: `import` and `export … from`, skipping type-only ones. */
function valueImports(file: string): string[] {
  const tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  for (const node of tree.statements) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const named = clause?.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : undefined;
      const typesOnly = clause !== undefined && (clause.isTypeOnly || (clause.name === undefined && named !== undefined && named.length > 0 && named.every((n) => n.isTypeOnly)));
      if (!typesOnly) found.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier) && !node.isTypeOnly) {
      found.push(node.moduleSpecifier.text);
    }
  }
  return found;
}

/** A relative specifier to the source file it names (`./x.js` → `./x.ts` or `./x.tsx`). */
function resolve(from: string, spec: string): string {
  const base = path.resolve(path.dirname(from), spec).replace(/\.js$/, '');
  return [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find(existsSync)!;
}

/** Every file reached from `start` by value imports, and every bare module named on the way. */
function reach(start: readonly string[]): { readonly files: Set<string>; readonly modules: Set<string> } {
  const files = new Set<string>();
  const modules = new Set<string>();
  const queue = [...start];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    for (const spec of valueImports(file)) {
      if (spec.startsWith('.')) queue.push(resolve(file, spec));
      else modules.add(spec);
    }
  }
  return { files, modules };
}

describe('the marks doors reach no React', () => {
  const sources = readdirSync(HERE).filter((name) => name.endsWith('.ts') && !name.includes('.test.')).map((name) => path.join(HERE, name));

  it('no component and no React module is reached from any door', () => {
    const { files, modules } = reach(sources);
    expect([...files].filter((f) => f.endsWith('.tsx')).map((f) => path.relative(HERE, f))).toEqual([]);
    expect([...modules].filter((m) => m === 'react' || m.startsWith('react/') || m.startsWith('react-dom'))).toEqual([]);
    // it does reach the library's own owners (the bins and the cell law, and the one reader of what a date is), and nothing else outside the package
    expect([...modules].sort()).toEqual(['vizfootprint/data', 'vizfootprint/def']);
  });

  it('the walk sees a value import, and skips a type-only one (a check on the check)', () => {
    const { files } = reach([path.join(HERE, 'bar.ts')]);
    expect(files.has(path.join(HERE, 'walk.ts'))).toBe(true);
    expect(files.has(path.resolve(HERE, '../../charts/barProps.ts'))).toBe(false);
  });
});
