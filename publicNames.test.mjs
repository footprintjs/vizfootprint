/**
 * A public name is a plain name. Its version is a number in a field of its
 * own (`src/session/formatNames.ts`), so no format, schema, key or code name
 * ends in a version or a number.
 *
 * This file reads the source the three packages publish (`src`,
 * `bridges/vega-lite/src`, `ui/src`; tests, fixtures and coverage helpers
 * left out) with the TypeScript parser, so it sees string literals and never
 * a comment. It fails on a quoted name that ends in a separator followed by
 * a number or by `v` and a number (`native-match-v1`, `viz.acts/1`), on one
 * that ends in a letter followed by `v` or `V` and a number (`matchV2`), on
 * such a name quoted inside a longer text (`{"schema":"viz.recent-acts/v1"`), and
 * on a template whose last piece ends in `v` or `V` and a number
 * (`${format}-v1`).
 *
 * It does not judge a quoted word with a digit and no separator (`x2`,
 * `float64`): those are other vocabularies' own words. A name that belongs to
 * someone else and does end in a number is listed in `NOT_OURS` with the
 * reason, and only there.
 */
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOTS = ['src', 'bridges/vega-lite/src', 'ui/src'];
const NOT_SOURCE = /\.(test|fixture)\.|\.coverage\.helpers\.|\.d\.ts$/;

/** Names this library did not choose. Each entry says whose it is. */
const NOT_OURS = new Map([
  ['SHA-256', 'the digest algorithm, as Web Crypto spells it'],
  ['IEEE-754', 'the floating-point standard, named in a sentence about precision'],
]);

const NAME = /^[A-Za-z][A-Za-z0-9._/:-]*$/;
const ENDS_IN_VERSION = /(?:[._/:-]v?\d+|[A-Za-z][vV]\d+)$/;
const TEMPLATE_ENDS_IN_VERSION = /(?:^|[._/:-]|[A-Za-z])[vV]\d+$/;

function* sourceFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (/\.tsx?$/.test(entry.name) && !NOT_SOURCE.test(entry.name)) yield path;
  }
}

/** A name quoted inside a longer text, such as the JSON a wire file writes by hand. */
const QUOTED_INSIDE = /(["'`])([A-Za-z][A-Za-z0-9._/:-]*)\1/g;

/** The names one literal text holds: the whole text when it is a name, and every name quoted inside it. */
function namesIn(text) {
  return NAME.test(text) ? [text] : Array.from(text.matchAll(QUOTED_INSIDE), match => match[2]);
}

/** Every quoted name in one source text that ends in a version or a number, as `name (line N)`. */
function versionedNames(text, fileName = 'source.ts') {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const line = node => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const judge = (node, piece) => {
    for (const name of namesIn(piece)) {
      if (ENDS_IN_VERSION.test(name) && !NOT_OURS.has(name)) found.push(`${name} (line ${line(node)})`);
    }
  };
  const visit = node => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) judge(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      const pieces = [node.head.text, ...node.templateSpans.map(span => span.literal.text)];
      // A whole piece is not a name here: it is joined to a value. Only names quoted inside it are.
      for (const piece of pieces) if (!NAME.test(piece)) judge(node, piece);
      const tail = pieces.at(-1);
      if (TEMPLATE_ENDS_IN_VERSION.test(tail)) found.push(`…${tail} (line ${line(node)})`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('no public name ends in a version or a number', () => {
  const files = ROOTS.flatMap(root => [...sourceFiles(join(HERE, root))]);

  it('reads the source of all three packages', () => {
    for (const root of ROOTS) expect(files.some(file => relative(HERE, file).startsWith(root))).toBe(true);
    expect(files.length).toBeGreaterThan(300);
    expect(files.some(file => NOT_SOURCE.test(file))).toBe(false);
  });

  it('finds no quoted name with a version or number at its end', () => {
    const found = files.flatMap(file => versionedNames(readFileSync(file, 'utf8'), file)
      .map(name => `${relative(HERE, file)}: ${name}`));
    expect(found).toEqual([]);
  });

  it.each([
    ["const format = 'native-match-v1';", ['native-match-v1 (line 1)']],
    ["type Key = 'viz.acts/1';", ['viz.acts/1 (line 1)']],
    ['const schema = "viz.recent-acts/v1";', ['viz.recent-acts/v1 (line 1)']],
    ["const code = { code: 'unsupported-in-bridge-v1' };", ['unsupported-in-bridge-v1 (line 1)']],
    ['const name = `value-omission-v2`;', ['value-omission-v2 (line 1)']],
    ["const name = 'matchV2';", ['matchV2 (line 1)']],
    ['const key = `viz.acts/${format}-v1`;', ['…-v1 (line 1)']],
    ['const key = `${name}V3`;\nconst other = `${name}/v10`;', ['…V3 (line 1)', '…/v10 (line 2)']],
    ['const head = `{"schema":"viz.recent-acts/v1",`;', ['viz.recent-acts/v1 (line 1)']],
    ['const body = `{"schema":"viz.recent-acts/v1","count":${count}}`;', ['viz.recent-acts/v1 (line 1)']],
    ["const advice = 'pass format \"native-link-v1\" to the reader';", ['native-link-v1 (line 1)']],
  ])('catches %s', (text, expected) => {
    expect(versionedNames(text)).toEqual(expected);
  });

  it.each([
    "const format = 'native-match'; const version = 1;",
    "// 'native-match-v1' was the earlier name\nconst format = 'native-match';",
    "const channel = 'x2'; const type = 'float64';",
    "const sentence = 'refused in bridge v1';",
    "const day = '2026-12-02';",
    'const text = `${count}.0`;',
    "crypto.subtle.digest('SHA-256', bytes);",
  ])('leaves %s alone', text => {
    expect(versionedNames(text)).toEqual([]);
  });

  it('names every entry of NOT_OURS in the source, so the list cannot outlive its reason', () => {
    const all = files.map(file => readFileSync(file, 'utf8')).join('\n');
    for (const [name, reason] of NOT_OURS) {
      expect(all.includes(`'${name}'`), `${name}: ${reason}`).toBe(true);
    }
  });
});
