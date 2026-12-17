/**
 * THE CONDITION RULE IS CORE CODE. An agent's tool or a headless host reads it
 * from `vizfootprint/session` and loads no screen code: from the rule's file,
 * every module it reaches (value or type, followed file by file) is a source
 * file of this package or a package that is not the screen's. Read with the
 * TypeScript parser: imports, exports-from, dynamic imports and `require`.
 */
import { screenPackages } from '../screenPackages.fixture.js';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RULE = path.join(SRC, 'session', 'columnCondition.ts');
const DOOR = path.join(SRC, 'session', 'index.ts');

/**
 * The one load whose name is held in a constant, each pinned to what it names: the optional DuckDB peer's Node
 * bundle, named apart so a bundler does not try to resolve it (`data/duckdbConnection.ts` · `NODE_BUNDLE`).
 */
const NAMED_LOADS: ReadonlyMap<string, string> = new Map([['data/duckdbConnection.ts', "const NODE_BUNDLE = '@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs';"]]);

/** Every module a file names. */
function specifiersOf(text: string, name: string): string[] {
  const tree = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const [first] = node.arguments;
      found.push(first !== undefined && ts.isStringLiteralLike(first) ? first.text : '<computed>');
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** The source file a relative specifier names, as the compiler resolves a `.js` specifier to its `.ts` file. */
function resolve(from: string, specifier: string): string | undefined {
  const base = path.resolve(path.dirname(from), specifier.replace(/\.js$/, ''));
  return [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find((file) => existsSync(file));
}

/** What the walk from `start` reaches that a headless host must not load: the screen's package, React, a file outside `src`, or a module it cannot name. */
function screenReach(start: string): { readonly files: number; readonly wrong: readonly string[] } {
  const seen = new Set<string>([start]);
  const queue = [start];
  const wrong: string[] = [];
  for (let at = 0; at < queue.length; at += 1) {
    const file = queue[at]!;
    for (const spec of specifiersOf(readFileSync(file, 'utf8'), file)) {
      const name = path.relative(SRC, file).split(path.sep).join('/');
      const where = `${name} → ${spec}`;
      if (spec === '<computed>' && readFileSync(file, 'utf8').includes(NAMED_LOADS.get(name) ?? '\0')) continue;
      if (spec === '<computed>' || screenPackages.test(spec)) {
        wrong.push(where);
        continue;
      }
      if (!spec.startsWith('.')) continue;
      const target = resolve(file, spec);
      if (target === undefined || !target.startsWith(SRC + path.sep) || target.endsWith('.tsx')) {
        wrong.push(where);
        continue;
      }
      if (!seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return { files: seen.size, wrong };
}

describe('the condition rule loads no screen code', () => {
  it('from the rule, every module reached is core source or a package that is not the screen', () => {
    const reach = screenReach(RULE);
    expect(reach.wrong).toEqual([]);
    // the walk went past the rule's own file, so an empty list is a finding and not a walk that stopped
    expect(reach.files).toBeGreaterThan(5);
  });

  it('the session door names the rule, and so the door reaches it', () => {
    expect(specifiersOf(readFileSync(DOOR, 'utf8'), DOOR)).toContain('./columnCondition.js');
  });

  it('rejects screen entries from both package layouts without excluding the session', () => {
    for (const name of ['vizfootprint/ui/pointer', 'vizfootprint/studio', 'vizfootprint/vega-lite', 'vizfootprint-ui']) {
      expect(screenPackages.test(name), name).toBe(true);
    }
    expect(screenPackages.test('vizfootprint/session')).toBe(false);
  });

  it('the walk sees the screen, React, a component and a file outside the core, by any import form', () => {
    const dir = path.join(SRC, 'session');
    const text = [
      "import { ColumnFilter } from 'vizfootprint-ui';",
      "import type { ColumnView } from 'vizfootprint-ui/adapter';",
      "export { useState } from 'react';",
      "const lazy = await import('react-dom/client');",
      "const old = require('vizfootprint-ui');",
      "const name = 'x'; const any = await import(name);",
    ].join('\n');
    expect(specifiersOf(text, path.join(dir, 'x.ts'))).toEqual(['vizfootprint-ui', 'vizfootprint-ui/adapter', 'react', 'react-dom/client', 'vizfootprint-ui', '<computed>']);
    // a relative path out of the package resolves to a file outside the core, which the walk refuses
    expect(resolve(path.join(dir, 'x.ts'), '../../ui/src/panels/ColumnFilter.js')!.startsWith(SRC + path.sep)).toBe(false);
    expect(resolve(path.join(dir, 'x.ts'), './no-such-file.js')).toBeUndefined();
  });
});
