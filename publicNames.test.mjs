/**
 * A public name is a plain name. Its version is a number in a field of its
 * own, so no name ends in a version, and no declared format, schema, kind,
 * code or key name ends in a number.
 *
 * WHAT IT READS. Every source file Git knows, committed or new and not ignored
 * (so never a build's output, such as `ui/types/`, which exists only after a
 * build and would make the input differ between machines): `.ts`, `.tsx`, `.mts`,
 * `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`: the packages, their tests and
 * fixtures, `studio/`, `demo/`, `demo-agent/`, `ui/gallery`, `scripts/`,
 * `test/`, `examples/`, `bench/`, `spikes/`), every `README.md`, and every
 * other `.md` under `src/` and `docs/guide/`. It does not read the rest of
 * `docs/` and the reports under
 * `bench/` (records of past work), `PACKAGING.md`, `SPEC.md`, JSON, or
 * anything under `node_modules`, `dist`, `coverage` or a dot folder.
 *
 * RULE 1, everywhere it reads, comments and identifiers included: no word
 * ends in a separator (`-` `.` `/` `:` `@` `#`), then `v` or `V`, then digits
 * (`native-match-v1`, `viz.recent-acts/v1`, `-V2`), or in a lower-case letter,
 * `V` and digits (`matchV2`). The same ending glued on by a template or by `+`
 * is seen where the parser shows it (`${name}-v${n}`, `name + '/v' + n`).
 * Two things are not names and pass by what they are, not by a list: a URL,
 * and the value of a field called `version` or `revision`, which is a version.
 *
 * RULE 2, only where a name is declared: no name ends in a separator or a
 * space and then digits (`viz.acts/1`, `native-match 1`, `x@2`). A name is
 * declared when it is the value, a literal type, an object key or an array
 * element of something called format, schema, kind or code (the last word of
 * the identifier, plural or not), of a constant called `…_KEY` or of a type
 * called `…Key`, when it is compared with such a thing, or when it is the
 * `name` beside a `version`. So `utf-8`, `SHA-256`,
 * `ISO-8601`, `HTTP/1.1`, `row-0` and `top-10` pass with no list of exceptions.
 *
 * EXEMPT, by name: the files that must spell an earlier name (`EXEMPT` below).
 *
 * WHAT IT STILL CANNOT SEE is listed, and pinned, in the last test.
 *
 * ONE TEST PER FILE. Each file is its own test, so no test's work grows with
 * the repository: the whole pass in one test took 15 s of its 30 s limit on a
 * loaded CI runner, and timed out once.
 */
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const NOT_READ = new Set(['node_modules', 'dist', 'coverage', 'docs']);
const CODE = /\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/;
const GUIDE = 'docs/guide/'; // the pages the front README leads to
const isProse = path => /(?:^|\/)README\.md$/.test(path) || (/^(?:src|docs\/guide)\//.test(path) && path.endsWith('.md'));

/** The files that must spell an earlier name. Each says why, and each must still need its place here. */
const EXEMPT = new Map([
  ['publicNames.test.mjs', 'this test: its examples are the names it catches'],
  ['src/session/orderedHistory/earlierSpelling.fixture.ts', 'the one fixture that writes reader keys, checkpoints and formats as the release before did'],
  ['test/dashboard-join/host.mjs', 'the SQLite host of the dashboard-join tests, which turns its durable state into the earlier spelling and back'],
]);

const WORD = /[A-Za-z0-9_$./:@#-]+/g;
const VERSION_END = /(?:[-./:@#][vV]|[a-z]V)\d+$/;
const GLUED_VERSION = /(?:[-./:@#][vV]|[a-z]V)$/;
const IS_A_VERSION = /(?:version|revision)[A-Za-z0-9_$]*["'`]?\s*[:=]\s*["'`]?$/i;
const NUMBERED_NAME = /^[A-Za-z_$][A-Za-z0-9_$./:@#-]*(?:[-./:@#]| [vV]?)\d+$/;
const DECLARES = new Set(['format', 'formats', 'schema', 'schemas', 'kind', 'kinds', 'code', 'codes']);
const lastWord = identifier => identifier.split(/_|(?<=[a-z0-9])(?=[A-Z])/).at(-1).toLowerCase();
// A constant called `…_KEY` declares a key's name. A property called `key` carries a row's key, which is data.
const declares = identifier => DECLARES.has(lastWord(identifier)) || /^[A-Z][A-Z0-9_]*KEYS?$/.test(identifier);
const holdsVersion = identifier => /^(?:version|revision)$/.test(lastWord(identifier));
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/** Rule 1 on plain text: every word that ends in a version. */
function versionEndedWords(text) {
  const found = [];
  for (const match of text.matchAll(WORD)) {
    const word = match[0].replace(/[^A-Za-z0-9_]+$/, '');
    if (!VERSION_END.test(word) || word.includes('://')) continue;
    if (IS_A_VERSION.test(text.slice(Math.max(0, match.index - 48), match.index))) continue;
    found.push(`line ${lineAt(text, match.index)}: ${word} ends in a version`);
  }
  return found;
}

const isText = node => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);

/** The last identifier of an expression: `kind` for `node.kind` and for `kind`. */
function nameOf(node) {
  if (!node) return '';
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node) || isText(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  return '';
}

/** The text a `+` would glue its right side onto. */
function trailingText(node) {
  if (isText(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.templateSpans.at(-1).literal.text;
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return trailingText(node.right);
  return '';
}

const EQUALITY = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);
/** `name` beside `version`: the shape this package declares a name in. */
const besideVersion = property => nameOf(property.name) === 'name' && ts.isObjectLiteralExpression(property.parent) &&
  property.parent.properties.some(other => nameOf(other.name) === 'version');

/** A value that is itself the version: the right side of something called version or revision. */
function isVersionValue(node) {
  let parent = node.parent;
  while (parent && (ts.isAsExpression(parent) || ts.isParenthesizedExpression(parent))) parent = parent.parent;
  return !!parent && (ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent)) && holdsVersion(nameOf(parent.name));
}

/** Whether a quoted text is where a format, schema, kind, code or key name is declared (rule 2). */
function isDeclaredName(node) {
  let child = node, parent = node.parent;
  if (ts.isLiteralTypeNode(parent)) {
    do { child = parent; parent = parent.parent; }
    while (ts.isUnionTypeNode(parent) || ts.isParenthesizedTypeNode(parent) || ts.isArrayTypeNode(parent) ||
      ts.isTypeOperatorNode(parent) || ts.isTupleTypeNode(parent));
    return (ts.isPropertySignature(parent) || ts.isPropertyDeclaration(parent) || ts.isTypeAliasDeclaration(parent) ||
      ts.isParameter(parent) || ts.isVariableDeclaration(parent)) &&
      // A type holds no row's data: there `key` declares a key's name as well.
      (declares(nameOf(parent.name)) || /^keys?$/.test(lastWord(nameOf(parent.name))));
  }
  if (ts.isBinaryExpression(parent) && EQUALITY.has(parent.operatorToken.kind)) {
    return declares(nameOf(parent.left === node ? parent.right : parent.left));
  }
  if (ts.isCaseClause(parent)) return declares(nameOf(parent.parent.parent.expression));
  // Up through what only wraps a value, through the array it is an element of, and from a key to its object.
  for (;;) {
    const wraps = ts.isAsExpression(parent) || ts.isSatisfiesExpression(parent) || ts.isParenthesizedExpression(parent) ||
      ts.isArrayLiteralExpression(parent) || (ts.isPropertyAssignment(parent) && parent.name === child) ||
      (ts.isObjectLiteralExpression(parent) && ts.isPropertyAssignment(child)) ||
      (ts.isCallExpression(parent) && parent.expression.getText() === 'Object.freeze');
    if (!wraps) break;
    child = parent; parent = parent.parent;
  }
  if (ts.isPropertyAssignment(parent)) return declares(nameOf(parent.name)) || (child === node && besideVersion(parent));
  if (ts.isVariableDeclaration(parent) || ts.isPropertyDeclaration(parent)) return declares(nameOf(parent.name));
  return ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.right === child &&
    declares(nameOf(parent.left));
}

/** Rules that need the parser: a version glued on, and a numbered name where a name is declared. */
function parsedFindings(text, fileName) {
  const kind = /x$/.test(fileName) ? ts.ScriptKind.TSX : /\.[cm]?js$/.test(fileName) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const at = node => `line ${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  const visit = node => {
    if (isVersionValue(node)) {
      // A version, not a name.
    } else if (ts.isTemplateExpression(node) || ts.isTemplateLiteralTypeNode(node)) {
      const pieces = [node.head.text, ...node.templateSpans.map(span => span.literal.text)];
      for (const piece of pieces.slice(0, -1)) {
        if (GLUED_VERSION.test(piece)) found.push(`${at(node)}: a template glues a version onto …${piece.slice(-12)}`);
      }
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const before = trailingText(node.left);
      if (GLUED_VERSION.test(before)) found.push(`${at(node)}: + glues a version onto …${before.slice(-12)}`);
    } else if (isText(node) && NUMBERED_NAME.test(node.text) && isDeclaredName(node)) {
      found.push(`${at(node)}: ${node.text} is declared as a name and ends in a number`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const DECLARED_IN_PROSE = /(?:^|[^A-Za-z0-9_$])["'`]?([A-Za-z_$][A-Za-z0-9_$]*)["'`]?\s*[:=]\s*["'`]([^"'`\n]{1,80})["'`]/g;

/** Rule 2 where there is no parser: `kind: 'thing/1'` and `"schema":"thing/1"` as written in a README. */
function declaredInProse(text) {
  const found = [];
  for (const match of text.matchAll(DECLARED_IN_PROSE)) {
    if (declares(match[1]) && NUMBERED_NAME.test(match[2])) {
      found.push(`line ${lineAt(text, match.index)}: ${match[2]} is declared as a name and ends in a number`);
    }
  }
  return found;
}

/** Everything the rules find in one file's text. */
function findings(text, fileName = 'source.ts') {
  return [...versionEndedWords(text), ...(CODE.test(fileName) ? parsedFindings(text, fileName) : declaredInProse(text))];
}

/** The source files Git knows: committed, or new and not ignored. A tracked file deleted on disk is not read. */
function sourceFiles() {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: HERE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return [...new Set(listed.split('\0'))]
    .filter(name => name !== '' && (CODE.test(name) || isProse(name)))
    .filter(name => name.startsWith(GUIDE) || !name.split('/').slice(0, -1).some(dir => NOT_READ.has(dir) || dir.startsWith('.')))
    .filter(name => existsSync(join(HERE, name)))
    .sort();
}

describe('no public name ends in a version or a number', () => {
  const files = sourceFiles();
  const read = name => readFileSync(join(HERE, name), 'utf8');

  it('reads the packages, their tests and fixtures, the apps, the scripts and the READMEs', () => {
    for (const root of ['src/', 'bridges/vega-lite/src/', 'ui/src/', 'ui/gallery/', 'studio/', 'demo/', 'demo-agent/', 'scripts/', 'test/', 'examples/']) {
      expect(files.some(file => file.startsWith(root)), root).toBe(true);
    }
    for (const kind of [/\.test\.ts$/, /\.test\.mjs$/, /\.fixture\./, /\.coverage\.helpers\./, /\.tsx$/, /README\.md$/, /^src\/.*[A-Z-]+\.md$/]) {
      expect(files.some(file => kind.test(file)), String(kind)).toBe(true);
    }
    expect(files.length).toBeGreaterThan(1200);
    expect(files).not.toContain('CHANGELOG.md');
    expect(files.some(file => /(?:^|\/)(?:node_modules|dist|coverage)\//.test(file))).toBe(false);
    expect(files.filter(file => /(?:^|\/)docs\//.test(file)).every(file => file.startsWith(GUIDE)), 'of docs/ only the guide').toBe(true);
    expect(files).toContain(`${GUIDE}install.md`);
    expect(files.some(file => file.startsWith('ui/types/')), 'a build output is never read').toBe(false);
  });

  it.each(files.filter(file => !EXEMPT.has(file)))('finds none in %s', file => {
    expect(findings(read(file), file)).toEqual([]);
  });

  it('exempts only files that are read and do spell an earlier name', () => {
    for (const [file, reason] of EXEMPT) {
      expect(files, reason).toContain(file);
      expect(findings(read(file), file).length, `${file}: ${reason}`).toBeGreaterThan(0);
    }
  });

  it.each([
    // The nine earlier names, as they stood.
    ["const format = 'native-match-v1';", ['line 1: native-match-v1 ends in a version']],
    ["type Format = 'native-undo-v1' | 'native-link-v1';", ['line 1: native-undo-v1 ends in a version', 'line 1: native-link-v1 ends in a version']],
    ["const consumer = { format: 'value-omission-v1' };", ['line 1: value-omission-v1 ends in a version']],
    ["type Key = 'viz.acts/1';", ['line 1: viz.acts/1 is declared as a name and ends in a number']],
    ['const schema = "viz.recent-acts/v1";', ['line 1: viz.recent-acts/v1 ends in a version']],
    ["const reply = { schema: 'viz.selection-changes/v1' };", ['line 1: viz.selection-changes/v1 ends in a version']],
    ["const refusal = { code: 'unsupported-in-bridge-v1' };", ['line 1: unsupported-in-bridge-v1 ends in a version']],
    // A version at the end, however it is written and wherever it stands.
    ["const name = 'native-match-V1';", ['line 1: native-match-V1 ends in a version']],
    ["const name = 'matchV2';", ['line 1: matchV2 ends in a version']],
    ['const nativeMatchV1 = 1;', ['line 1: nativeMatchV1 ends in a version']],
    ["// 'native-match-v1' is what it was called", ['line 1: native-match-v1 ends in a version']],
    ["const advice = 'the format native-link-v1 is gone.';", ['line 1: native-link-v1 ends in a version']],
    ['const text = "schema=viz.recent-acts/v1";', ['line 1: viz.recent-acts/v1 ends in a version']],
    ['const head = `{"schema":"viz.recent-acts/v1","count":${count}}`;', ['line 1: viz.recent-acts/v1 ends in a version']],
    ['const pattern = /^native-match-v1$/;', ['line 1: native-match-v1 ends in a version']],
    ['const view = <p>native-match-v1</p>;', ['line 1: native-match-v1 ends in a version']],
    ["const suffix = '-v1';", ['line 1: -v1 ends in a version']],
    ['const key = `viz.acts/${format}-v1`;', ['line 1: -v1 ends in a version']],
    // A version glued on.
    ['const name = `${format}-v${version}`;', ['line 1: a template glues a version onto …-v']],
    ['const name = `viz.acts/v${version}/${reader}`;', ['line 1: a template glues a version onto …viz.acts/v']],
    ['type Name = `native-match-v${number}`;', ['line 1: a template glues a version onto …tive-match-v']],
    ["const name = format + '-v' + version;", ['line 1: + glues a version onto …-v']],
    ["const name = 'viz.acts/' + format + '/V' + version;", ['line 1: + glues a version onto …/V']],
    ['const name = `${prefix}-v` + version;', ['line 1: + glues a version onto …-v']],
    // A number at the end of a declared name.
    ["const consumer = { format: 'native-match-1' };", ['line 1: native-match-1 is declared as a name and ends in a number']],
    ["const consumer = { format: 'native-match@1' };", ['line 1: native-match@1 is declared as a name and ends in a number']],
    ["const consumer = { format: 'native-match v1' as const };", ['line 1: native-match v1 is declared as a name and ends in a number']],
    ["const READER_KEY = 'viz.acts#1';", ['line 1: viz.acts#1 is declared as a name and ends in a number']],
    ["interface Receiver { readonly format: 'native-match' | 'native-match/2' }", ['line 1: native-match/2 is declared as a name and ends in a number']],
    ["const RECEIVER_FORMATS = Object.freeze({ 'native-match/1': 1 } as const);", ['line 1: native-match/1 is declared as a name and ends in a number']],
    ["const ACT_KINDS = ['select', 'select-2'] as const;", ['line 1: select-2 is declared as a name and ends in a number']],
    ["const RECORDS = { name: 'viz.acts/1', version: 1 };", ['line 1: viz.acts/1 is declared as a name and ends in a number']],
    ["if (node.kind === 'rank/1') refuse();", ['line 1: rank/1 is declared as a name and ends in a number']],
    ["switch (reply.code) { case 'gone-2': break; }", ['line 1: gone-2 is declared as a name and ends in a number']],
    ["let code; code = 'refused-3';", ['line 1: refused-3 is declared as a name and ends in a number']],
    ["class Reply { schema = 'viz.reply/2'; }", ['line 1: viz.reply/2 is declared as a name and ends in a number']],
  ])('catches %s', (text, expected) => {
    expect(findings(text, 'source.tsx')).toEqual(expected);
  });

  it.each([
    ["Open the receiver with `format: 'native-match-v1'`.", ['line 1: native-match-v1 ends in a version']],
    ['Every reply opens with `"schema":"viz.recent-acts/1"`.', ['line 1: viz.recent-acts/1 is declared as a name and ends in a number']],
    ["| `kind` | `kind: 'rank/1'` |", ['line 1: rank/1 is declared as a name and ends in a number']],
  ])('catches, in a README, %s', (text, expected) => {
    expect(findings(text, 'README.md')).toEqual(expected);
  });

  it.each([
    "const format = 'native-match'; const version = 1;",
    "const records = { name: 'viz.acts', version: 1 }; const key = JSON.stringify([records.name, null]);",
    // Other vocabularies' names end in numbers, and none of them is declared as a format, schema, kind, code or key here.
    "new TextDecoder('utf-8'); new TextDecoder('UTF-8'); crypto.subtle.digest('SHA-256', bytes); hash('sha-256'); hash('SHA-1');",
    "const standard = 'ISO-8601'; const protocol = 'HTTP/1.1'; const other = 'http/2'; const curve = 'P-256'; const charset = 'latin-1';",
    "const id = 'layer-0'; const row = 'row-0'; const x = 'x-1'; const step = 'step-2'; const label = 'top-10'; const p = 'p-95';",
    "const arithmetic: 'IEEE-754' = 'IEEE-754'; interface Summary { readonly arithmetic: 'IEEE-754' }",
    "const nodes = { 'a#0': 1, 'write#1': 2 }; const ideas = { 'same-idea-2': true };",
    // A URL is someone else's name, and a version field holds a version.
    "const api = 'https://api.example.com/v1/messages'; const schema = 'https://vega.github.io/schema/vega-lite/v5';",
    "const source = { id: 'example:requests', version: 'fixture-v1' }; const grant = { reader: 'agent', revision: 'catalog-v2' };",
    "const dataRevision = 'rows-v3'; const body = '{\"version\":\"build-v4\"}'; const page = { version: `page-v${served}` };",
    // A property called `key` carries a row's key, and a reply's fields beside its data version are data.
    "figure.seek({ key: 'bookmark-2-the-spike-0', step: 0 }); const reply = { rowId: 'area-7', version: 'v1' };",
    // No separator, or no version at the end.
    "const channel = 'x2'; const type = 'float64'; const digest = 'sha256'; const target = 'es2022'; const tag = 'h1';",
    "const sentence = 'refused in bridge v1'; const day = '2026-12-02'; const release = 'v2.19.0'; const path = 'M0,0 v10 h5';",
    'const text = `${count}.0`; const key = `${table}:${column}`; const id = `${prefix}-${index}`;',
    "const sum = total + '-' + count; const version = 'v' + major;",
  ])('leaves %s alone', text => {
    expect(findings(text)).toEqual([]);
  });

  it.each([
    ['a number glued on with no `v`, by a template', 'const key = `viz.acts/${version}`;'],
    ['a number glued on with no `v`, by +', "const key = 'viz.acts/' + version;"],
    ['a version that is not the end of the word', "const format = 'native-match-v1-beta';"],
    ['a number with no separator before it', "const format = 'match2'; const kind = 'rank2';"],
    ['`_` as the separator: FIELD_NAMESPACE_PREFIX in src/data/fieldNamespace.ts is the known one, left for its own task', "const PREFIX = '__vzf_field_v1_';"],
    ['a numbered name that is declared under no word the rule knows', "refuse('thing/1'); const label = 'thing/1'; const entry = { name: 'thing/1' };"],
    ['a numbered name written straight into a key that a function builds (the tests of the key\'s shape hold that one)', "function readerKey(stream) { return JSON.stringify(['viz.acts/1', stream]); }"],
    ['a numbered name given as a default: of a parameter, or in a destructuring', "function open(format = 'thing-1') {} const { kind = 'thing/2' } = reply;"],
    ['a numbered name on one side of a choice', "const receiver = { format: flag ? 'thing/3' : 'plain' };"],
    ['a numbered name as the value of an enum member', "enum Format { Thing = 'thing/4' }"],
    ['a numbered name in a list or a set the declared name is looked up in', "if (['thing/5'].includes(format)) refuse(); const FORMATS = new Set(['thing/10']);"],
    ['a numbered name under a computed key', "const receiver = { ['format']: 'thing/6' };"],
    ['a numbered name under a word that only ends in Name', "const reply = { schemaName: 'thing/7' }; type SchemaName = 'thing/8';"],
    ['a numbered name handed through a function into a declared field', "const reply = { code: codeFor('thing/1') };"],
    ['a numbered name in a comment (rule 2 needs the parser; a version ending is seen there)', "// kind: 'thing/1'"],
    ['a name built in more than two steps', "const tail = 'v' + 1; const name = format + '-' + tail;"],
  ])('does not see %s', (_what, text) => {
    expect(findings(text)).toEqual([]);
  });
});
