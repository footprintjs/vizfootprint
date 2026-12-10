/**
 * ONE OWNER OF THE COLUMN CONDITION: the core (`vizfootprint/session`). The
 * panels' door holds no rule of its own; it names the core's functions, and
 * the package's root door hands a host those same function objects.
 */
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import * as core from 'vizfootprint/session';
import * as screen from '../index.js';

describe("the screen's condition names are the core's own", () => {
  it('the root door hands the same functions and words the session door does', () => {
    expect(screen.conditionEmission).toBe(core.conditionEmission);
    expect(screen.conditionsFor).toBe(core.conditionsFor);
    expect(screen.conditionWords).toBe(core.conditionWords);
    expect(screen.conditionColumnName).toBe(core.conditionColumnName);
    expect(screen.CONDITION_WORDS).toBe(core.CONDITION_WORDS);
  });

  it('the panels door holds no code: only exports from the session door', () => {
    const file = new URL('./columnCondition.ts', import.meta.url);
    const tree = ts.createSourceFile('columnCondition.ts', readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    expect(tree.statements.length).toBeGreaterThan(0);
    for (const statement of tree.statements) {
      expect(ts.isExportDeclaration(statement)).toBe(true);
      const from = (statement as ts.ExportDeclaration).moduleSpecifier;
      expect(from !== undefined && ts.isStringLiteral(from) ? from.text : undefined).toBe('vizfootprint/session');
    }
  });
});
