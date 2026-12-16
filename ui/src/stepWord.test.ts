/**
 * ON SCREEN IT IS A STEP. What one act leaves in the record is a commit in the API, in a message for a host or
 * an agent, and on the raw commit log. Everywhere else a person reads "step", with its id after it where there
 * is one (`step #s2`), so one thing has one name.
 *
 * It reads every component (`.tsx`) of this package and of the Studio: each string, template part and piece of
 * JSX text that holds a space. A class name, a data attribute and a `kind` hold none.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
/** The components that show the log itself, and why each keeps its word. */
const OF_THE_LOG = new Map([
  ['ui/src/panels/CommitLog.tsx', 'the raw log: its chips are commits'],
  ['studio/src/cards/DemoCard.tsx', 'a card for the author of a demo, which quotes what a log proves'],
]);
/** The name the Studio's menu gives the raw log. */
const ITS_NAME = 'Commit log';

/** Every piece of text in a component that calls a step a commit. */
function saysCommit(name: string, text: string): readonly string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    const isPart = node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail;
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || isPart) {
      const said = (node as ts.LiteralLikeNode).text.trim();
      if (/\bcommits?\b/i.test(said) && /\s/.test((node as ts.LiteralLikeNode).text) && said !== ITS_NAME) found.push(`${name}: ${said}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return found;
}

it('sees the word in an attribute, a template, JSX text and a string, and not in a name or a comment', () => {
  const sample = `
    /** every commit is kept */
    const row = { kind: 'commit', says: 'one commit per condition' };
    const a = <p title="clear (a commit, like any act)" data-vzf="commit-log">marks commit <b>#s2</b></p>;
    const b = <p aria-label={\`actions for commit #\${row.kind}\`} className="commit">Commit log</p>;`;
  expect(saysCommit('sample', sample)).toEqual([
    'sample: one commit per condition', 'sample: clear (a commit, like any act)', 'sample: marks commit', 'sample: actions for commit #',
  ]);
});

it.each(['ui/src', 'studio/src'])('no component of %s calls a step a commit', (folder) => {
  const files = readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.tsx') && !/\.(?:test|fixture|helpers?)\./.test(name))
    .map((name) => `${folder}/${name}`);
  expect(files.length).toBeGreaterThan(20);
  const said = files.map((file) => [file, saysCommit(file, readFileSync(path.join(ROOT, file), 'utf8'))] as const);
  expect(said.filter(([file]) => !OF_THE_LOG.has(file)).flatMap(([, words]) => words)).toEqual([]);
  expect(said.filter(([file, words]) => OF_THE_LOG.has(file) && words.length === 0), 'an exception that is needed no more').toEqual([]);
});
