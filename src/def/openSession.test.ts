/**
 * PARSE, BUILD, OPEN — OR SAY WHY NOT, with no screen code.
 *
 * | case                                   | in                                         | out                                                  |
 * |----------------------------------------|--------------------------------------------|------------------------------------------------------|
 * | a definition as data                   | an object                                  | an open session on a built dashboard, the def        |
 * | the same definition as JSON text       | `JSON.stringify` of it                     | a session in the same state                          |
 * | text that is not JSON                  | `'{ data: '`                               | one sentence naming the definition, never a throw    |
 * | JSON text that is not an object        | `'42'`, `'null'`, `'[]'`                   | the parse's own sentence                             |
 * | what the parse refuses                 | a table of broken definitions              | exactly `parseDashboardDef`'s problems               |
 * | what only the build refuses            | a remote source, an unjudged analysis      | exactly the build's own sentences (`buildRefusals`)  |
 * | anything at all                        | undefined, a symbol, a function, a Map …   | a refusal, never a throw                             |
 * | the host's session options             | `{ session: { as: 'user' } }`              | passed through to `createSession`                    |
 * | no screen                              | `window`, `document` undefined             | the door opens and the session dispatches            |
 * | nothing it imports reaches a screen    | the import graph, read by the TS parser    | no React, no `.tsx`, no `window`/`document` name      |
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import { buildDashboard, buildRefusals, DashboardDefError, openSession, parseDashboardDef, type DashboardDef } from './index.js';
import { openSession as fromRoot } from '../agent/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

/** A definition that is data and nothing else — it survives JSON text unchanged. */
const books = (): DashboardDef => ({
  meta: { title: 'the library' },
  data: {
    books: {
      source: {
        format: 'rows',
        via: 'inline',
        at: [
          { id: 'b1', shelf: 'poetry', year: 1990, pages: 120 },
          { id: 'b2', shelf: 'history', year: 2001, pages: 340 },
          { id: 'b3', shelf: 'poetry', year: 2012, pages: 88 },
        ],
      },
    },
  },
  actors: { shelves: { actor: 'user', label: 'Shelves' }, years: { actor: 'user', label: 'Years' } },
  encodings: [
    { viewId: 'shelves', chartKind: 'bar', channels: ['category'], initial: { category: 'shelf' } },
    { viewId: 'years', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'year', y: 'pages' } },
  ],
  defaultTable: 'books',
});

const cause = { requestedBy: 'user', computedBy: 'user' } as const;

describe('openSession — a definition as data', () => {
  it('opens a session on the built dashboard, and hands back the narrowed definition', async () => {
    const opened = openSession(books());
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.def).toEqual(books());
    expect(opened.session.commits('anywhere')).toEqual([]);
    const landed = await opened.session.dispatch({ verb: 'select', viewId: 'shelves', field: 'shelf', value: 'poetry', cause }, { as: 'user' });
    expect(landed.ok).toBe(true);
    expect(opened.session.commits('anywhere')).toHaveLength(1);
  });

  it('opens what buildDashboard builds — a definition carrying functions too', () => {
    const opened = openSession(makeDashboardDef());
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(JSON.stringify(opened.session.overview())).toBe(JSON.stringify(buildDashboard(makeDashboardDef()).createSession().overview()));
  });

  it('passes the host\'s build and session options through', () => {
    const opened = openSession(books(), { build: {}, session: { as: 'user', defaultTable: 'books' } });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.session.defaultTable).toBe('books');
  });

  it('is exported where buildDashboard is — the package root too', () => {
    expect(fromRoot).toBe(openSession);
  });
});

describe('openSession — a definition as JSON text', () => {
  it('opens the same session from the text as from the data', () => {
    const fromData = openSession(books());
    const fromText = openSession(JSON.stringify(books()));
    expect(fromData.ok && fromText.ok).toBe(true);
    if (!fromData.ok || !fromText.ok) return;
    expect(fromText.def).toEqual(fromData.def);
    expect(JSON.stringify(fromText.session.overview())).toBe(JSON.stringify(fromData.session.overview()));
  });

  it('refuses text that is not JSON in one sentence that names the definition as a whole', () => {
    const opened = openSession('{ data: ');
    expect(opened.ok).toBe(false);
    if (opened.ok) return;
    expect(opened.refusals).toHaveLength(1);
    expect(opened.refusals[0]).toMatch(/^the definition is not JSON text: /);
  });

  it.each(['42', 'null', '[]', '"a string"'])('hands JSON text that is not an object (%s) to the parse, and says what it says', (text) => {
    const opened = openSession(text);
    expect(opened).toEqual({ ok: false, refusals: (parseDashboardDef(JSON.parse(text)) as { problems: readonly string[] }).problems });
  });
});

/** Broken definitions the parse narrows away — each refused in the parse's own sentences, which name the path. */
const PARSE_BROKEN: ReadonlyArray<readonly [string, unknown]> = [
  ['not an object', 42],
  ['null', null],
  ['an array', []],
  ['no data, no actors', {}],
  ['an empty data block', { data: {}, actors: {} }],
  ['a source with no format', { ...books(), data: { books: { source: { via: 'inline', at: [] } } } }],
  ['an actor that is no actor', { ...books(), actors: { shelves: { actor: 'robot' } } }],
  ['a built-in analysis missing an option', { ...books(), analyses: { byShelf: { builtin: 'groupBy', by: 'shelf' } } }],
  ['a default table that is not declared', { ...books(), defaultTable: 'magazines' }],
];

describe('openSession — what the parse refuses', () => {
  it.each(PARSE_BROKEN)('%s: the parse\'s own sentences, each naming where', (_name, def) => {
    const parsed = parseDashboardDef(def);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(openSession(def)).toEqual({ ok: false, refusals: parsed.problems });
    expect(parsed.problems.length).toBeGreaterThan(0);
  });
});

/** Definitions the parse accepts and only the build can judge. */
const BUILD_BROKEN: ReadonlyArray<readonly [string, DashboardDef]> = [
  ['a remote source on the offline door', { ...books(), data: { books: { source: { format: 'csv', via: 'http', at: 'https://example.test/rows.csv' } } } }],
  ['an inline source on the SQL engine, on the offline door', { ...books(), data: { books: { ...books().data.books!, engine: 'wasm' } } }],
];

describe('openSession — what only the build refuses', () => {
  it.each(BUILD_BROKEN)('%s: the build\'s own sentences', (_name, def) => {
    expect(parseDashboardDef(def).ok).toBe(true);
    let thrown: unknown;
    try {
      buildDashboard(def);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeDefined();
    expect(openSession(def)).toEqual({ ok: false, refusals: buildRefusals(thrown) });
  });

  it('buildRefusals takes a DashboardDefError\'s list, and says anything else in its own words', () => {
    expect(buildRefusals(new DashboardDefError(['one thing', 'another']))).toEqual(['one thing', 'another']);
    expect(buildRefusals(new Error('the engine would not load'))).toEqual(['the engine would not load']);
    expect(buildRefusals('no rows')).toEqual(['no rows']);
  });
});

describe('openSession — never throws', () => {
  const throwingGetter = { get data(): never { throw new Error('getter boom'); }, actors: {} };
  const throwingTraps = new Proxy({}, {
    ownKeys() { throw new Error('keys boom'); },
    get() { throw new Error('get boom'); },
    has() { throw new Error('has boom'); },
    getOwnPropertyDescriptor() { throw new Error('descriptor boom'); },
    getPrototypeOf() { throw new Error('prototype boom'); },
  });
  const odd: readonly unknown[] = [undefined, Symbol('def'), () => books(), new Map(), new Date(0), Object.create(null), { data: null, actors: null }, { data: { books: null }, actors: {} }, '', ' ', '{}',
    throwingGetter, throwingTraps];
  it.each(odd.map((value, i) => [i, value] as const))('odd input #%i is refused, not thrown', (_i, value) => {
    const opened = openSession(value);
    expect(opened.ok).toBe(false);
    if (opened.ok) return;
    expect(opened.refusals.length).toBeGreaterThan(0);
    for (const sentence of opened.refusals) expect(typeof sentence).toBe('string');
  });

  it('says what a throwing getter or a throwing Proxy threw, in one sentence, quoted', () => {
    expect(openSession(throwingGetter)).toEqual({ ok: false, refusals: ['the definition could not be read: reading it threw "getter boom"'] });
    const opened = openSession(throwingTraps);
    expect(opened.ok).toBe(false);
    if (opened.ok) return;
    expect(opened.refusals).toHaveLength(1);
    expect(opened.refusals[0]).toMatch(/^the definition could not be read: reading it threw "[a-z]+ boom"$/);
  });

  it('says a thrown value with no readable message without throwing in turn', () => {
    const noMessage = { get data(): never { throw { code: 1 }; }, actors: {} };
    const unreadable = { get data(): never { throw new Proxy({}, { get() { throw new Error('again'); } }); }, actors: {} };
    const primitive = { get data(): never { throw 'x'.repeat(70); }, actors: {} };
    const fn = { get data(): never { throw () => 1; }, actors: {} };
    const nothing = { get data(): never { throw null; }, actors: {} };
    expect(openSession(fn)).toEqual({ ok: false, refusals: ['the definition could not be read: reading it threw "a thrown function with no message"'] });
    expect(openSession(nothing)).toEqual({ ok: false, refusals: ['the definition could not be read: reading it threw "null"'] });
    expect(openSession(noMessage)).toEqual({ ok: false, refusals: ['the definition could not be read: reading it threw "a thrown object with no message"'] });
    expect(openSession(unreadable)).toEqual({ ok: false, refusals: ['the definition could not be read: reading it threw "a thrown value whose message could not be read"'] });
    expect(openSession(primitive)).toEqual({ ok: false, refusals: [`the definition could not be read: reading it threw "${'x'.repeat(60)}" (the first 60 of 70 characters)`] });
  });

  it('a build or a session that throws something odd is said, not thrown', () => {
    const prototypeless = new Proxy({}, { getPrototypeOf() { throw new Error('no prototype'); }, get: (_t, key) => (key === 'message' ? 'odd build' : undefined) });
    expect(buildRefusals(prototypeless)).toEqual(['odd build']);
    const opened = openSession(books(), { session: new Proxy({}, { get() { throw new Error('session options boom'); }, has() { throw new Error('session options boom'); } }) as never });
    expect(opened).toEqual({ ok: false, refusals: ['session options boom'] });
  });
});

describe('openSession — no screen', () => {
  it('opens and dispatches in a plain Node context, with window and document undefined', async () => {
    const host = globalThis as { window?: unknown; document?: unknown };
    expect(host.window).toBeUndefined();
    expect(host.document).toBeUndefined();
    const opened = openSession(JSON.stringify(books()));
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect((await opened.session.dispatch({ verb: 'select', viewId: 'years', field: 'year', value: 1990, cause }, { as: 'user' })).ok).toBe(true);
    expect(host.window).toBeUndefined();
    expect(host.document).toBeUndefined();
  });
});

// ── the import graph, read by the TypeScript parser ─────────────────────────────

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** A screen package or a test-DOM package: a module the door, or anything it imports, must never name. */
const SCREEN_PACKAGES = /^(react|react-dom|vizfootprint-ui|jsdom|@testing-library)(\/|$)/;
const SCREEN_GLOBALS = new Set(['window', 'document']);

/** Every module a file names: `import`, `export … from`, `import()` and `require()`. */
function specifiersOf(tree: ts.SourceFile): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const arg = node.arguments[0];
      if (arg !== undefined && ts.isStringLiteral(arg)) found.push(arg.text);
    }
    node.forEachChild(visit);
  };
  visit(tree);
  return found;
}

/**
 * Every place a file names `window` or `document` as a VALUE it reaches for — a
 * free identifier. A property called so (`x.document`, `{ document: … }`), a
 * declaration's own name and a type position are not the screen's globals.
 */
function screenGlobalsIn(tree: ts.SourceFile): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && SCREEN_GLOBALS.has(node.text)) {
      const parent = node.parent;
      const named =
        (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
        (ts.isPropertyAssignment(parent) && parent.name === node) ||
        ((ts.isPropertySignature(parent) || ts.isPropertyDeclaration(parent) || ts.isMethodDeclaration(parent) || ts.isParameter(parent) || ts.isVariableDeclaration(parent) || ts.isBindingElement(parent)) && parent.name === node) ||
        ts.isQualifiedName(parent) ||
        ts.isTypeReferenceNode(parent);
      if (!named) found.push(`${node.text} at ${tree.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    }
    node.forEachChild(visit);
  };
  visit(tree);
  return found;
}

/** The door's whole reach: every source file it imports, at any depth, by relative path. */
function reachOf(entry: string): Map<string, ts.SourceFile> {
  const reached = new Map<string, ts.SourceFile>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (reached.has(file)) continue;
    const tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    reached.set(file, tree);
    for (const spec of specifiersOf(tree)) {
      if (!spec.startsWith('.')) continue;
      const target = path.resolve(path.dirname(file), spec.replace(/\.js$/, '.ts'));
      queue.push(target);
    }
  }
  return reached;
}

describe('openSession — nothing it reaches is screen code', () => {
  const reached = reachOf(path.join(HERE, 'openSession.ts'));
  const name = (file: string): string => path.relative(HERE, file).split(path.sep).join('/');

  it('reads a real graph: the door, the parse, the build and the session', () => {
    const names = [...reached.keys()].map(name);
    expect(names).toEqual(expect.arrayContaining(['openSession.ts', 'validate.ts', 'buildDashboard.ts', '../session/session.ts']));
  });

  it('names no React, no screen package and no test DOM, at any depth', () => {
    const offending = [...reached].flatMap(([file, tree]) => specifiersOf(tree).filter((spec) => SCREEN_PACKAGES.test(spec)).map((spec) => `${name(file)} → ${spec}`));
    expect(offending).toEqual([]);
  });

  it('reaches no component file (.tsx)', () => {
    expect([...reached.keys()].filter((file) => file.endsWith('.tsx')).map(name)).toEqual([]);
  });

  it('reaches for no window and no document, at any depth', () => {
    const offending = [...reached].flatMap(([file, tree]) => screenGlobalsIn(tree).map((at) => `${name(file)}: ${at}`));
    expect(offending).toEqual([]);
  });

  it('the screen-globals reader sees a reach for the global, not a property or a declaration called so (a shadowed use is counted: it errs toward refusing)', () => {
    const tree = (text: string) => ts.createSourceFile('probe.ts', text, ts.ScriptTarget.Latest, true);
    expect(screenGlobalsIn(tree('const w = window.innerWidth; document.title = "x";'))).toEqual(['window at 1', 'document at 1']);
    expect(screenGlobalsIn(tree('const a = x.window; const b = { document: 1 }; interface P { window: number } function f(document: string) { return document; }'))).toEqual(['document at 1']);
  });
});
