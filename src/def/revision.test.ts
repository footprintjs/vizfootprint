/**
 * THE DEFINITION'S REVISION — its SHA-256 content name, made once at build.
 *
 * "3.x" is the revision 3.2.0 made (`r-` and FNV-1a 32 over `stableJson`,
 * `./revision.coverage.helpers.ts`); "now" is this head's.
 *
 * | case | 3.x | now |
 * |---|---|---|
 * | the form | `r-<8 hex>` | `r-sha256:<64 hex>` = `contentNameOfText('revision', canonicalDefinitionText(def))` |
 * | one def, its keys written in another order at every depth, typed and untyped inline rows | one revision | one revision |
 * | a chosen title (ten characters, met in the middle) | the same revision as the real title | two revisions |
 * | a chosen label in an untyped inline row | the same revision | two revisions |
 * | an analysis function renamed | two revisions | two revisions |
 * | an analysis function's body changed, its name kept | one revision | one revision (the stated limit) |
 * | an anonymous function, and a function named "anonymous" | one revision | two revisions |
 * | an inline bytes resource, one byte changed | two revisions (bytes as an object of indexes) | two revisions (bytes as hex) |
 * | the same bytes as a `Uint8Array` and as a Node `Buffer` | two revisions (Buffer's `toJSON`) | one revision |
 * | an inline row holding `NaN`, and one holding `null` | one revision | two revisions |
 * | `Infinity`, `-Infinity` and `null` | one revision | three revisions |
 * | `-0` and `0` | one revision | one revision |
 * | a `Date` and its ISO string | one revision | one revision (merged by the canonical rule, (e)) |
 * | an invalid `Date` and `null` | one revision | one revision (its `toJSON` is `null`) |
 * | a hole in a row list, and `null` | two revisions (`[1,,2]`) | one revision (a hole is `null`) |
 * | a def holding a `Map` (or a class instance) | built, the `Map` read as `{}` | refused at build: one problem, the sentence naming the path |
 * | a def holding a bigint | a raw `TypeError` from the build | refused at build: one problem, naming the path |
 * | the same, at the async builder | read the sources first | refused before any source is read |
 * | an adapter (or any code the async builder awaits) edits the def | the revision named the def as frozen at the end, after the edit | the def is named then frozen, in one synchronous step before the first await: the edit is refused, and the revision is the held def's |
 * | a throwing getter, a proxy whose `ownKeys` trap throws, nesting past 10,000 levels (under `meta`) | a raw error | refused by the walk, before the freeze: one problem naming the path, the def not frozen |
 * | a proxy the walk accepts whose `preventExtensions` trap throws | a raw error | refused as the freeze meets it: one problem naming the path |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, DashboardDefError, type DashboardDef } from './index.js';
import { defRevision, isEarlierRevision, isRevision } from './revision.js';
import { revision3x } from './revision.coverage.helpers.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { untypedDef } from '../agent/admitDelta.coverage.helpers.js';
import { canonicalDefinitionText, contentNameOfText } from '../name/index.js';
import { collide } from '../../test/historical-names/index.mjs';
import { stableJson } from '../source/stableJson.js';
import type { SourceAdapter } from '../source/index.js';

const built = (def: DashboardDef): string => buildDashboard(def).revision;

/** The def with every plain object's keys written in the reverse order, at every depth; functions and bytes as they are. */
function reversed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversed);
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.keys(value).reverse().map((key) => [key, reversed((value as Record<string, unknown>)[key])]));
}

/** A def over inline rows that declare no column types, the rows given. */
const withRows = (rows: readonly Record<string, unknown>[]): DashboardDef => ({ ...untypedDef(), data: { data: { rows: rows as never } } });

describe('the form', () => {
  it('is `r-sha256:` and 64 lowercase hex: the content name of kind revision of the definition\'s canonical text', () => {
    const def = makeDashboardDef();
    const revision = built(def);
    expect(revision).toMatch(/^r-sha256:[0-9a-f]{64}$/);
    expect(revision).toBe(contentNameOfText('revision', canonicalDefinitionText(def)));
    expect(revision).toBe(defRevision(def));
    expect([isRevision(revision), isEarlierRevision(revision)]).toEqual([true, false]);
  });

  it('3.x made `r-<8 hex>` for the same def: the helper gives the value 3.1.0 served (pinned in a byte fixture), and only the old reader knows it', () => {
    expect(revision3x(makeDashboardDef())).toBe('r-71db458e');
    expect([isRevision('r-71db458e'), isEarlierRevision('r-71db458e')]).toEqual([false, true]);
    // neither is a read position (`r-` and a UUID), nor anything near either form
    for (const other of ['r-00000000-0000-4000-8000-000000000000', 'r-71DB458E', 'r-71db458', 'r-71db458e0', `r-sha256:${'0'.repeat(63)}`, `r-sha256:${'A'.repeat(64)}`, 5, undefined]) {
      expect([isRevision(other), isEarlierRevision(other)]).toEqual([false, false]);
    }
  });
});

describe('equal definitions, one revision', () => {
  it.each([
    ['the typed fixture (analyses as functions, encodings, fdr)', makeDashboardDef],
    ['untyped inline rows', untypedDef],
  ])('%s: keys written in another order at every depth', (_name, make) => {
    const def = make();
    const other = reversed(def) as DashboardDef;
    expect(JSON.stringify(Object.keys(other))).not.toBe(JSON.stringify(Object.keys(def)));
    expect(built(other)).toBe(built(def));
    expect(built({ ...def })).toBe(built(def));
  });
});

describe('a chosen text: one revision under 3.x, two now', () => {
  it('a title of ten characters chosen by meeting in the middle over the old check (row 2 of the design note), through the real build', () => {
    const def = makeDashboardDef();
    const text = stableJson(def);
    const [, ten] = collide(text, text.indexOf('"title":"dresses"') + '"title":"'.length, 'dresses'.length);
    const chosen: DashboardDef = { ...def, meta: { title: ten } };
    expect(ten).not.toBe('dresses');
    expect(revision3x(chosen)).toBe(revision3x(def));
    expect(built(chosen)).not.toBe(built(def));
  });

  it('a label in an untyped inline row, chosen the same way', () => {
    const rows = [{ category: 'zzzzzzzzzz', price: 10 }, { category: 'B', price: 20 }];
    const def = withRows(rows);
    const text = stableJson(def);
    const [, ten] = collide(text, text.indexOf('"zzzzzzzzzz"') + 1, 10);
    const chosen = withRows([{ category: ten, price: 10 }, rows[1]!]);
    expect(revision3x(chosen)).toBe(revision3x(def));
    expect(built(chosen)).not.toBe(built(def));
  });
});

describe('a function counts by its name only', () => {
  const withRun = (run: (...args: never[]) => unknown): DashboardDef => {
    const def = makeDashboardDef();
    const analyses = def.analyses as unknown as Record<string, Record<string, unknown>>;
    return { ...def, analyses: { ...analyses, correlation: { ...analyses['correlation'], run } } } as unknown as DashboardDef;
  };

  it('a renamed analysis function moves the revision; a changed body under one name does not (the stated limit)', () => {
    const one = withRun(function score() { return 1; });
    const body = withRun(function score() { return 2; });
    const renamed = withRun(function rank() { return 1; });
    expect(built(body)).toBe(built(one));
    expect(built(renamed)).not.toBe(built(one));
    expect([revision3x(body) === revision3x(one), revision3x(renamed) === revision3x(one)]).toEqual([true, false]);
  });

  it('an anonymous function and a function named "anonymous" were one revision under 3.x and are two now', () => {
    const anonymous = withRun((() => () => 1)());
    const named = withRun(Object.defineProperty(() => 1, 'name', { value: 'anonymous' }));
    expect(revision3x(anonymous)).toBe(revision3x(named));
    expect(built(anonymous)).not.toBe(built(named));
  });
});

describe('an inline bytes resource is covered byte for byte', () => {
  const withBytes = (at: Uint8Array): DashboardDef => ({ ...untypedDef(), resources: { structure: { format: 'bytes', via: 'inline', at } } });

  it('one byte changed moves the revision; the same bytes as a Uint8Array and as a Node Buffer are one revision now, two under 3.x', () => {
    const bytes = new Uint8Array([1, 2, 3, 250]);
    const changed = new Uint8Array([1, 2, 3, 251]);
    const buffer = Buffer.from(bytes);
    expect(built(withBytes(changed))).not.toBe(built(withBytes(bytes)));
    expect(built(withBytes(buffer))).toBe(built(withBytes(bytes)));
    expect(revision3x(withBytes(buffer))).not.toBe(revision3x(withBytes(bytes)));
    expect(canonicalDefinitionText(withBytes(bytes))).toContain('"at":[bytes 010203fa]');
  });
});

describe('numbers and dates in inline rows, before and after', () => {
  const cell = (price: unknown): DashboardDef => withRows([{ category: 'A', price }, { category: 'B', price: 20 }]);
  const pairs = (left: unknown, right: unknown): readonly [boolean, boolean] =>
    [revision3x(cell(left)) === revision3x(cell(right)), built(cell(left)) === built(cell(right))];

  it.each([
    ['NaN and null', Number.NaN, null, [true, false]],
    ['Infinity and null', Number.POSITIVE_INFINITY, null, [true, false]],
    ['-Infinity and null', Number.NEGATIVE_INFINITY, null, [true, false]],
    ['Infinity and -Infinity', Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, [true, false]],
    ['NaN and the string "NaN"', Number.NaN, 'NaN', [false, false]],
    ['-0 and 0', -0, 0, [true, true]],
    ['a Date and its ISO string', new Date(Date.UTC(2026, 0, 2)), '2026-01-02T00:00:00.000Z', [true, true]],
    ['an invalid Date and null', new Date(Number.NaN), null, [true, true]],
    ['two different Dates', new Date(0), new Date(1), [false, false]],
  ])('%s: one revision under 3.x? one now? %j', (_name, left, right, expected) => {
    expect(pairs(left, right)).toEqual(expected);
  });

  it('a hole in a list of rows was its own text under 3.x and is null now', () => {
    const holey = (): DashboardDef => ({ ...untypedDef(), meta: { marks: [1, , 2] } }); // eslint-disable-line no-sparse-arrays
    const nulled = (): DashboardDef => ({ ...untypedDef(), meta: { marks: [1, null, 2] } });
    expect(revision3x(holey())).not.toBe(revision3x(nulled()));
    expect(built(holey())).toBe(built(nulled()));
  });
});

describe('a def with no canonical text is refused at build, in words, before anything is read', () => {
  it.each([
    ['a Map', { when: new Map([['a', 1]]) }, "the definition's revision: the value at $.meta.when is an object of the kind \"Map\", which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out."],
    ['a bigint', { count: 1n }, "the definition's revision: the value at $.meta.count is a bigint, which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out."],
  ])('%s under `meta`: one problem, the sentence naming the path; following it builds', (_name, meta, sentence) => {
    const def = { ...untypedDef(), meta };
    let thrown: unknown;
    try {
      buildDashboard(def);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(DashboardDefError);
    expect((thrown as DashboardDefError).problems).toEqual([sentence]);
    // the advice followed: written as plain data, or left out
    expect(built({ ...untypedDef(), meta: { when: { a: 1 }, count: '1' } })).toMatch(/^r-sha256:/);
    expect(built(untypedDef())).toMatch(/^r-sha256:/);
  });

  it('the async builder refuses the same def before any source adapter is asked to open', async () => {
    const opened: string[] = [];
    const adapter: SourceAdapter = {
      via: 'http',
      open: async (_decl, { table }) => {
        opened.push(table);
        throw new Error('never reached');
      },
    };
    const def: DashboardDef = {
      ...untypedDef(),
      meta: { when: new Map() },
      data: { data: { source: { format: 'csv', via: 'http', at: 'https://example.invalid/rows.csv' } } },
    } as DashboardDef;
    await expect(buildDashboardAsync(def, { sources: [adapter] })).rejects.toThrow(
      'invalid DashboardDef: the definition\'s revision: the value at $.meta.when is an object of the kind "Map"');
    expect(opened).toEqual([]);
  });
});

describe('the revision names exactly the def the dashboard holds: named then frozen in one synchronous step, in both builders', () => {
  it('an adapter that edits the def while the async builder waits cannot: the def is frozen before the first await, so the edit is refused', async () => {
    const def = { ...untypedDef(), meta: { title: 'before' }, data: { data: { source: { format: 'csv', via: 'http', at: 'https://example.invalid/rows.csv' } } } } as DashboardDef;
    let edit: unknown;
    const adapter: SourceAdapter = {
      via: 'http',
      open: async () => {
        try {
          (def.meta as { title: string }).title = 'EDITED WHILE THE BUILD WAITED';
        } catch (error) {
          edit = error;
        }
        return {
          capabilities: { live: false, pushdown: false as const },
          close: async () => {},
          snapshot: async () => ({ rows: [{ id: 'd1', category: 'a', price: 2, rating: 3 }], version: 'v1', retrievedAt: new Date(0).toISOString() }),
        };
      },
    };
    const dashboard = await buildDashboardAsync(def, { sources: [adapter] });
    expect(edit).toBeInstanceOf(TypeError);
    expect((dashboard.def.meta as { title: string }).title).toBe('before');
    expect(dashboard.revision).toBe(defRevision(dashboard.def));
  });

  it('both builders hold a def that is frozen, under the revision that def gives', async () => {
    for (const dashboard of [buildDashboard(makeDashboardDef()), await buildDashboardAsync(makeDashboardDef())]) {
      expect(Object.isFrozen(dashboard.def)).toBe(true);
      expect(dashboard.revision).toBe(defRevision(dashboard.def));
    }
  });

  it('a def refused for its revision is refused before anything is frozen, so the sentence\'s advice can be followed on the same object', () => {
    const def = { ...untypedDef(), meta: { when: new Map() as unknown } } as DashboardDef;
    expect(() => buildDashboard(def)).toThrow('or leave it out');
    expect(Object.isFrozen(def)).toBe(false);
    delete (def.meta as { when?: unknown }).when; // the advice, followed on the same object
    expect(built(def)).toMatch(/^r-sha256:/);
  });
});

describe('the walk goes before the freeze: a value the freeze would meet first is refused in words, on both builders', () => {
  const deep = (levels: number): unknown => {
    let value: unknown = 1;
    for (let i = 0; i < levels; i++) value = [value];
    return value;
  };
  const cases: [string, () => unknown, string][] = [
    ['a throwing getter', () => Object.defineProperty({}, 'g', { enumerable: true, get() { throw new Error('getter boom'); } }),
      'the definition\'s revision: the value at $.meta.g could not be read: reading it threw "getter boom"; pass a copy made of plain data.'],
    ['a proxy whose ownKeys trap throws', () => new Proxy({}, { ownKeys() { throw new Error('trap boom'); } }),
      'the definition\'s revision: the value at $.meta could not be read: '],
    ['nesting past 10,000 levels', () => deep(10_050), 'the definition\'s revision: the value at $.meta[0][0]'],
    ['a proxy the walk accepts whose preventExtensions trap throws', () => new Proxy({ a: 1 }, { preventExtensions() { throw new Error('no freeze'); } }),
      'the definition\'s revision: the value at $.meta could not be read: freezing it threw "no freeze"; pass a copy made of plain data.'],
  ];
  const problemsOf = async (build: () => unknown): Promise<readonly string[]> => {
    try {
      await build();
    } catch (error) {
      expect(error).toBeInstanceOf(DashboardDefError);
      return (error as DashboardDefError).problems;
    }
    throw new Error('built');
  };

  it.each(cases)('%s: one DashboardDefError naming the path, sync and async', async (_name, make, sentence) => {
    for (const build of [(def: DashboardDef) => buildDashboard(def), (def: DashboardDef) => buildDashboardAsync(def)]) {
      const problems = await problemsOf(() => build({ ...untypedDef(), meta: make() } as DashboardDef));
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(sentence);
    }
  });

  it('a def as deep as the walk accepts is named and frozen, without the call stack', () => {
    const dashboard = buildDashboard({ ...untypedDef(), meta: { deep: deep(9_990) } } as DashboardDef);
    let node = (dashboard.def.meta as { deep: unknown }).deep;
    for (let i = 0; i < 9_990; i++) {
      expect(Object.isFrozen(node)).toBe(true);
      node = (node as unknown[])[0];
    }
    expect(dashboard.revision).toBe(defRevision(dashboard.def));
  });

  it('a value under a symbol key, which the walk never reads (merge (f)), is still frozen; one whose freeze throws is refused naming its key', () => {
    const tag = Symbol('tag');
    const meta = { [tag]: new Proxy({ a: 1 }, { preventExtensions() { throw new Error('no freeze'); } }) };
    expect(() => buildDashboard({ ...untypedDef(), meta } as DashboardDef)).toThrow(
      'the definition\'s revision: the value at $.meta["Symbol(tag)"] could not be read: freezing it threw "no freeze"');
  });

  it('a getter that throws only when read again is refused as the freeze meets it, naming the path', () => {
    const meta: Record<string, unknown> = {};
    Object.defineProperty(meta, 'once', { enumerable: true, get() { if (Object.isFrozen(meta)) throw new Error('read again'); return 1; } });
    expect(() => buildDashboard({ ...untypedDef(), meta } as DashboardDef)).toThrow('the value at $.meta.once could not be read: freezing it threw "read again"');
  });
});
