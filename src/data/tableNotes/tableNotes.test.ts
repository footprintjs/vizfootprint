/**
 * tableNotes — each kind on a hand-made table, the order, the cap, the
 * refusals, the bounded tallies, and a 100,000-row table against a stated time.
 * The generated tables with an independent oracle are in
 * `./tableNotes.generated.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Row } from '../types.js';
import { cellKey, columnTally, sameCell } from './column.js';
import { columnFamilies } from './families.js';
import { sameCellGroups } from './sameCells.js';
import { LISTED_NAMES, NOTE_SENTENCES, percentOf } from './sentences.js';
import { tableNotes } from './tableNotes.js';
import { NOTES_DISTINCT_CAP, NOTES_PER_KIND, TABLE_NOTE_KINDS, type TableNoteKind } from './types.js';

const sentences = (input: string | readonly Row[], kind?: TableNoteKind): string[] =>
  tableNotes(input)
    .notes.filter((note) => kind === undefined || note.kind === kind)
    .map((note) => note.sentence);

const long = (i: number): string => `a sentence long enough to be read as prose, number ${String(i)}`;

describe('each kind, on a table made by hand', () => {
  it('a column with no values', () => {
    expect(tableNotes([{ a: 1, b: null }, { a: 2, b: Number.NaN }, { a: 3, b: new Date('nope') }]).notes).toContainEqual({
      kind: 'no-values',
      columns: ['b'],
      count: 0,
      of: 3,
      sentence: '"b" holds a value in 0 of 3 rows',
    });
  });

  it('a column named like an inherited member is read only where a row owns it', () => {
    // a row without the column has no cell there: not the function every object inherits under that name
    expect(sentences([{ a: 1, toString: null }, { a: 2 }, { a: 3 }], 'no-values')).toEqual(['"toString" holds a value in 0 of 3 rows']);
    // two such columns missing from the same row hold the same (missing) cell, not two different inherited functions
    expect(sentences([{ constructor: 1, valueOf: 1, a: 'p' }, { a: 'q' }, { constructor: 3, valueOf: 3, a: 'r' }], 'same-cells')).toEqual([
      '2 columns hold identical cells in all 3 rows: "constructor", "valueOf"',
    ]);
  });

  it('a column with one distinct value, counting only the cells that hold one', () => {
    expect(tableNotes([{ u: 'kg' }, { u: null }, { u: 'kg' }]).notes).toEqual([
      { kind: 'one-value', columns: ['u'], count: 2, of: 3, distinct: 1, sentence: '"u" holds the same value in all 2 of its cells that hold a value, of 3 rows' },
    ]);
  });

  it('one row, or one cell holding a value, proves nothing about whether a column varies', () => {
    expect(sentences([{ u: 'kg', n: 3 }], 'one-value')).toEqual([]);
    expect(sentences([{ u: 'kg' }, { u: null }, { u: null }], 'one-value')).toEqual([]);
  });

  it('columns whose cells are identical in every row, named in the table order', () => {
    const rows = [0.5, 1.5, 2.5].map((x) => ({ x, y: x * 3, z: x }));
    expect(tableNotes(rows).notes).toEqual([
      { kind: 'same-cells', columns: ['x', 'z'], count: 2, of: 3, sentence: '2 columns hold identical cells in all 3 rows: "x", "z"' },
    ]);
  });

  it('a number and the same number as text are not the same cell', () => {
    expect(sentences([{ a: 0.5, b: '0.5' }, { a: 1.5, b: '1.5' }], 'same-cells')).toEqual([]);
  });

  it('whole numbers, few of them, without calling the column a label', () => {
    const rows = [1, 2, 3, 2, 1, null].map((rating) => ({ rating }));
    const [note] = tableNotes(rows).notes;
    expect(note).toEqual({
      kind: 'few-whole-numbers',
      columns: ['rating'],
      count: 3,
      of: 5,
      distinct: 3,
      sentence: '"rating" holds whole numbers only, 3 different ones across its 5 cells that hold a value',
    });
    expect(note!.sentence).not.toMatch(/label/);
  });

  it('a fraction anywhere, or more than twelve different whole numbers, is not that note', () => {
    expect(sentences([1, 2, 2.5].map((n) => ({ n })), 'few-whole-numbers')).toEqual([]);
    expect(sentences(Array.from({ length: 13 }, (_, n) => ({ n })), 'few-whole-numbers')).toEqual([]);
  });

  it('text nearly all different and long: the share and the longest', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ text: i === 9 ? long(0) : long(i) }));
    expect(tableNotes(rows).notes).toEqual([
      {
        kind: 'nearly-all-different-text',
        columns: ['text'],
        count: 9,
        of: 10,
        distinct: 9,
        longest: long(0).length,
        sentence: `"text" holds 9 different texts in its 10 cells that hold a value (90%), the longest ${String(long(0).length)} characters long`,
      },
    ]);
  });

  it('short text, fewer than ten cells, or many repeats is not that note', () => {
    expect(sentences(Array.from({ length: 20 }, (_, i) => ({ t: `short ${String(i)}` })), 'nearly-all-different-text')).toEqual([]);
    expect(sentences(Array.from({ length: 9 }, (_, i) => ({ t: long(i) })), 'nearly-all-different-text')).toEqual([]);
    expect(sentences(Array.from({ length: 20 }, (_, i) => ({ t: long(i % 10) })), 'nearly-all-different-text')).toEqual([]);
  });

  it('JSON arrays and objects, as text or as values', () => {
    const rows: Row[] = [{ j: '[1,2]' }, { j: ' {"a":1}' }, { j: '[not json' }, { j: { a: 1 } as unknown as string }, { j: 'plain' }];
    expect(tableNotes(rows).notes).toEqual([
      { kind: 'nested-cells', columns: ['j'], count: 3, of: 5, sentence: '3 of the 5 cells of "j" that hold a value hold a JSON array or object' },
    ]);
  });

  it('several values joined by a separator, one note per separator, the separator named', () => {
    const rows = [{ t: 'a;b' }, { t: 'a; b;c' }, { t: 'x|y' }, { t: 'x|z' }, { t: 'a;' }, { t: ';' }, { t: 'plain' }];
    expect(sentences(rows, 'joined-cells')).toEqual([
      '2 of the 7 cells of "t" that hold a value hold several values joined by ";"',
      '2 of the 7 cells of "t" that hold a value hold several values joined by "|"',
    ]);
    expect(tableNotes(rows).notes.filter((note) => note.kind === 'joined-cells').map((note) => note.separator)).toEqual([';', '|']);
  });

  // A FALSE NOTE IS WORSE THAN A MISSING ONE: the claim needs two joined cells, and pieces that recur or are one token each
  it.each([
    ['prose with semicolons', ['I came; I saw; I conquered', 'Fine; thanks', 'plain'], false],
    ['one joined cell only', ['red;green', 'plain', 'other'], false],
    ['pieces of one token each', ['red;green', 'blue;teal', 'plain'], true],
    ['pieces with spaces that recur', ['New York; Los Angeles', 'Los Angeles; Lima', 'plain'], true],
    ['pieces with spaces that never recur', ['New York; Los Angeles', 'São Paulo; Mexico City'], false],
    ['an empty piece is not a list', ['red;', ';green', 'a;;b'], false],
    ['a comma is not a separator', ['one, two', 'three, four'], false],
    ['a pipe between tokens', ['a|b', 'c|d|e'], true],
    ['the same prose cell twice is one value repeated', ['yes; I agree', 'yes; I agree', 'plain'], false],
    ['the same prose cell twice, spaced differently', ['yes; I agree', ' yes ;I agree ', 'plain'], false],
    ['a piece shared by two different prose cells', ['yes; I agree', 'yes; I do not', 'yes; I agree'], true],
  ] as const)('%s', (_case, cells, noted) => {
    expect(sentences(cells.map((t) => ({ t })), 'joined-cells').length > 0).toBe(noted);
  });

  it.each([
    ['two long ids one apart', ['1234567890123456780', '1234567890123456781']],
    ['two overflowing exponents', ['1e400', '2e400']],
    ['a tenth and a tenth and a little', ['0.1', '0.1000000000000000000001']],
    ['a hex and its decimal', ['0x10', '16']],
    ['Infinity spelled out', ['Infinity', '1e999']],
    ['a space in the text', [' 1', '1']],
  ] as const)('not two spellings: %s', (_case, cells) => {
    expect(sentences(cells.map((s) => ({ s })), 'two-spellings')).toEqual([]);
  });

  it.each([
    ['trailing zeros', ['1.5', '1.50']],
    ['a leading zero', ['0.5', '.5']],
    ['an exponent', ['1500', '1.5e3']],
    ['a plus sign', ['+2', '2']],
    ['two zeros', ['0', '-0.000e7']],
    ['a capital exponent', ['12e-1', '1.2E0']],
  ] as const)('two spellings: %s', (_case, cells) => {
    expect(tableNotes(cells.map((s) => ({ s }))).notes.find((note) => note.kind === 'two-spellings')).toMatchObject({ count: 1, spellings: cells });
  });

  it('the same number written two ways, when the reader keeps the text', () => {
    const rows = ['0', '0.0', '1', '0', '1e0', 'n/a'].map((s) => ({ s }));
    expect(tableNotes(rows).notes).toEqual([
      {
        kind: 'two-spellings',
        columns: ['s'],
        count: 2,
        spellings: ['0', '0.0'],
        sentence: '2 cells of "s" write a number differently from an earlier cell of it, such as "0" and then "0.0"',
      },
    ]);
  });

  it('two spellings whose quotes would print the same say where they differ', () => {
    // same value, same length, the same first 40 characters: a cut quote cannot tell them apart
    const a = `1.${'0'.repeat(48)}`;
    const b = `1.${'0'.repeat(46)}e0`;
    const [sentence] = sentences([a, b].map((s) => ({ s })), 'two-spellings');
    expect(sentence).toBe(
      '1 cells of "s" write a number differently from an earlier cell of it, such as "1.00000000000000000000000000000000000000"… (50 characters) and then "1.00000000000000000000000000000000000000"… (50 characters), which agree in their first 48 characters; around where they differ: …"00000000000000" against …"000000000000e0"',
    );
  });

  it('two spellings whose shown quotes agree and whose lengths differ are cut around where they differ', () => {
    // 50 digits, then ".5" and ".50": the quotes show the same 40 characters, and only their lengths differ
    const digits = '12345678901234567890123456789012345678901234567890';
    const [sentence] = sentences([`${digits}.5`, `${digits}.50`].map((s) => ({ s })), 'two-spellings');
    expect(sentence).toBe(
      '1 cells of "s" write a number differently from an earlier cell of it, such as "1234567890123456789012345678901234567890"… (52 characters) and then "1234567890123456789012345678901234567890"… (53 characters), which agree in their first 52 characters; around where they differ: …"1234567890.5" against …"1234567890.50"',
    );
  });

  it('a long part after the first difference is cut too, marked after the quote', () => {
    const digits = '123456789012345678901234567890123456789012345';
    const [sentence] = sentences([`${digits}.${'0'.repeat(21)}`, `${digits}e0`].map((s) => ({ s })), 'two-spellings');
    expect(sentence).toContain('which agree in their first 45 characters; around where they differ: …"456789012345.00000000000"… against …"456789012345e0"');
  });

  it('a CSV number column keeps no text, so it has no two spellings', () => {
    expect(sentences('s\n0\n0.0\n1.5\n', 'two-spellings')).toEqual([]);
  });

  it('families of column names, by a number and by a short last part', () => {
    const rows = [{ q1_score: 0.5, q2_score: 1.5, q3_score: 2.5, temp_min: 0.1, temp_max: 0.2, temp_avg: 0.3 }];
    expect(tableNotes(rows).notes.filter((note) => note.kind === 'column-family')).toEqual([
      {
        kind: 'column-family',
        columns: ['q1_score', 'q2_score', 'q3_score'],
        count: 3,
        family: 'q…_score',
        sentence: '3 columns are named "q…_score", differing only by a number: "q1_score", "q2_score", "q3_score"',
      },
      {
        kind: 'column-family',
        columns: ['temp_min', 'temp_max', 'temp_avg'],
        count: 3,
        family: 'temp_…',
        sentence: '3 columns are named "temp_…", differing only by a short last part: "temp_min", "temp_max", "temp_avg"',
      },
    ]);
  });
});

describe('a clean table', () => {
  it('returns no notes', () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ city: ['Oslo', 'Lima', 'Pune'][i % 3]!, price: i + 0.25, when: new Date(2026, 0, 1 + i) }));
    expect(tableNotes(rows)).toEqual({ rows: 50, notes: [], omitted: [] });
  });

  it('an empty table has no rows, no columns and no notes', () => {
    expect(tableNotes([])).toEqual({ rows: 0, notes: [], omitted: [] });
    expect(tableNotes('')).toEqual({ rows: 0, notes: [], omitted: [] });
  });
});

describe('order, cap and options', () => {
  it('notes come by kind, then by column order', () => {
    const rows = [{ b: null, a: null, k: 'x', j: 'x' }, { b: null, a: null, k: 'x', j: 'x' }];
    const notes = tableNotes(rows).notes;
    expect(notes.map((note) => `${note.kind}:${note.columns.join('+')}`)).toEqual(['no-values:b', 'no-values:a', 'one-value:k', 'one-value:j', 'same-cells:k+j']);
    const kinds = notes.map((note) => TABLE_NOTE_KINDS.indexOf(note.kind));
    expect([...kinds].sort((x, y) => x - y)).toEqual(kinds);
  });

  it('at most notesPerKind of one kind come back; the rest are counted', () => {
    const row = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`empty${String(i)}x`, null]));
    const result = tableNotes([row], { notesPerKind: 2 });
    expect(result.notes.filter((note) => note.kind === 'no-values').map((note) => note.columns[0])).toEqual(['empty0x', 'empty1x']);
    expect(result.omitted).toContainEqual({ kind: 'no-values', count: 3, sentence: '3 more notes of kind "no-values" were left out; at most 2 of a kind come back' });
    expect(tableNotes([row], { notesPerKind: 0 }).notes).toEqual([]);
    expect(tableNotes([row], { notesPerKind: Number.POSITIVE_INFINITY }).omitted).toEqual([]);
  });

  it('the default cap is NOTES_PER_KIND', () => {
    const row = Object.fromEntries(Array.from({ length: NOTES_PER_KIND + 1 }, (_, i) => [`c${String(i)}x`, null]));
    const result = tableNotes([row]);
    expect(result.notes.filter((note) => note.kind === 'no-values')).toHaveLength(NOTES_PER_KIND);
    expect(result.omitted.find((o) => o.kind === 'no-values')?.count).toBe(1);
  });

  it('a cap that is not a whole number of zero or more is refused', () => {
    for (const notesPerKind of [-1, 1.5, Number.NaN]) {
      expect(() => tableNotes([], { notesPerKind })).toThrow(RangeError);
    }
    expect(() => tableNotes([], { notesPerKind: -1 })).toThrow('tableNotes: notesPerKind must be a whole number of zero or more, or Infinity, not -1');
  });

  it('reads CSV with the delimiter it is given', () => {
    expect(sentences('a;b\nx;\ny;\n', 'no-values')).toEqual([]);
    expect(tableNotes('a;b\nx;\ny;\n', { delimiter: ';' }).notes.map((note) => note.kind)).toEqual(['no-values']);
  });

  it('a column name is quoted by the one quoting rule', () => {
    expect(sentences([{ 'a\u0007"b': null }])).toEqual(['"a\\u0007\\"b" holds a value in 0 of 1 rows']);
  });

  it('is deterministic', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ a: i % 3, b: i % 3, c: `${String(i)};x`, d: null }));
    expect(tableNotes(rows)).toEqual(tableNotes(rows));
  });
});

describe('the bounded tallies', () => {
  it('past NOTES_DISTINCT_CAP distinct values the share is the one measured up to the cap, and says so', () => {
    const rows = [{ t: long(0), n: '-1' }, ...Array.from({ length: NOTES_DISTINCT_CAP + 1 }, (_, i) => ({ t: long(i), n: String(i) }))];
    rows.push({ t: long(1), n: '5.0' });
    const notes = tableNotes(rows).notes;
    const text = notes.find((note) => note.kind === 'nearly-all-different-text')!;
    expect(text).toMatchObject({ count: NOTES_DISTINCT_CAP + 1, of: NOTES_DISTINCT_CAP + 2, distinct: NOTES_DISTINCT_CAP + 1 });
    expect(text.sentence).toMatch(/^"t" holds more than 10000 different texts: its first 10002 cells that hold a value hold 10001 different ones \(99%\), the longest \d+ characters long$/);
    // the first spellings are kept up to the cap too; one still kept is still caught
    expect(notes.find((note) => note.kind === 'two-spellings')).toMatchObject({ count: 1, spellings: ['5', '5.0'] });
  });

  it('a joined list keeps its pieces up to the cap, and still finds a piece that recurs among them', () => {
    const tally = columnTally('j');
    for (let i = 0; i <= NOTES_DISTINCT_CAP; i++) tally.step({ j: `p${String(i)};q${String(i)}` }, i);
    tally.step({ j: 'p1;fresh' }, NOTES_DISTINCT_CAP + 1);
    expect(tally.result().joined.get(';')).toEqual({ cells: NOTES_DISTINCT_CAP + 2, recurring: true, tokens: true });
  });

  it('every kind of cell counts toward the signature', () => {
    const tally = columnTally('v');
    [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '', true, false, new Date(3), [1]].forEach((v, i) => tally.step({ v: v as Row[string] }, i));
    expect(tally.result()).toMatchObject({ nonMissing: 7, distinct: 7 });
  });

  it('a second respelling keeps the first pair', () => {
    const tally = columnTally('s');
    ['1', '1.0', '1.00'].forEach((s, i) => tally.step({ s }, i));
    expect(tally.result()).toMatchObject({ respelled: 2, spellings: ['1', '1.0'] });
  });

  it('a text column has no whole numbers to speak of', () => {
    const tally = columnTally('s');
    tally.step({ s: 'x' }, 0);
    expect(tally.result().allWhole).toBe(false);
  });
});

describe('cellKey — one comparable key per cell', () => {
  it('keys each kind apart, and missing cells alike', () => {
    expect(cellKey(0)).not.toBe(cellKey('0'));
    expect(cellKey(true)).toBe('btrue');
    expect(cellKey(new Date(5))).toBe('d5');
    expect(cellKey({ a: 1 })).toBe('o{"a":1}');
    expect(new Set([null, undefined, Number.NaN, new Date('nope')].map(cellKey)).size).toBe(1);
  });

  it('a value JSON cannot write keys by its kind alone', () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(cellKey(cycle)).toBe('oobject');
    expect(cellKey(BigInt(1))).toBe('obigint');
    expect(cellKey(() => 1)).toBe('ofunction');
  });
});

describe('sameCellGroups — candidates by signature, then an exact compare within a budget', () => {
  const talliesOf = (rows: readonly Row[], names: readonly string[]) =>
    names.map((name) => {
      const tally = columnTally(name);
      rows.forEach((row, i) => tally.step(row, i));
      return tally.result();
    });
  // `b` is `a` with two rows seven apart swapped: the same counts, sums, first and last cell — one signature, other cells
  const base = Array.from({ length: 10 }, (_, i) => i + 1);
  const swapped = base.map((v, i) => (i === 1 ? base[8]! : i === 8 ? base[1]! : v));
  const rows = base.map((a, i) => ({ a, b: swapped[i]!, c: a, d: swapped[i]!, e: 9 }));

  it('equal signatures with different cells are compared and kept apart', () => {
    const tallies = talliesOf(rows, ['a', 'b', 'c', 'd', 'e']);
    expect(tallies[0]!.signature).toBe(tallies[1]!.signature);
    expect(sameCellGroups(rows, tallies, Number.POSITIVE_INFINITY)).toEqual({ groups: [['a', 'c'], ['b', 'd']], notLookedFor: [] });
  });

  it('a signature shared by columns that all differ gives no group', () => {
    expect(sameCellGroups(rows, talliesOf(rows, ['a', 'b']), Number.POSITIVE_INFINITY)).toEqual({ groups: [], notLookedFor: [] });
  });

  it('when the budget ends, the columns left are named and nothing unfinished is claimed', () => {
    const tallies = talliesOf(rows, ['a', 'b', 'c', 'd', 'e']);
    // no budget at all: every candidate after each group's first is left
    expect(sameCellGroups(rows, tallies, 0)).toEqual({ groups: [], notLookedFor: ['b', 'c', 'd'] });
    // enough to finish a against c (10 cells) and part of a against b — b stops at row 2 and is settled, d is not reached
    expect(sameCellGroups(rows, tallies, 12)).toEqual({ groups: [['a', 'c']], notLookedFor: ['d'] });
    // a comparison cut short is not a twin: a against c needs 10 cells, and 9 are not enough
    expect(sameCellGroups(rows, talliesOf(rows, ['a', 'c']), 9)).toEqual({ groups: [], notLookedFor: ['c'] });
  });

  it('the note says so, with its counts', () => {
    const result = tableNotes(rows, { compareBudget: 0 });
    expect(result.notes.filter((note) => note.kind.startsWith('same-cells'))).toEqual([
      {
        kind: 'same-cells-not-looked-for',
        columns: ['b', 'c', 'd'],
        count: 3,
        of: 5,
        sentence: 'identical columns were not looked for in 3 of 5 columns: the table is too large to compare them all',
      },
    ]);
    expect(() => tableNotes(rows, { compareBudget: -1 })).toThrow('tableNotes: compareBudget must be a whole number of zero or more, or Infinity, not -1');
  });

  it('cells compare by kind and value', () => {
    expect(sameCell(0, '0')).toBe(false);
    expect(sameCell(null, undefined)).toBe(true);
    expect(sameCell(null, 0)).toBe(false);
    expect(sameCell(new Date(5), new Date(5))).toBe(true);
    expect(sameCell(new Date(5), { a: 1 })).toBe(false);
    expect(sameCell({ a: 1 }, { a: 1 })).toBe(true);
    const f = (): number => 1;
    const g = (): number => 2;
    expect(sameCell(f, g)).toBe(true); // one key for every function, as `cellKey` writes them
  });
});

describe('columnFamilies', () => {
  it('a number may differ at any of a name’s digit runs; the largest family is taken first', () => {
    expect(columnFamilies(['y2019_q1', 'y2020_q1', 'y2021_q1', 'y2021_q2', 'y2021_q3', 'y2021_q4'])).toEqual([
      { family: 'y2021_q…', columns: ['y2021_q1', 'y2021_q2', 'y2021_q3', 'y2021_q4'], by: 'number' },
    ]);
  });

  it('equal sizes: the family whose first name stands first wins', () => {
    expect(columnFamilies(['a1', 'a2', 'a3', 'b1', 'b2', 'b3'])).toEqual([
      { family: 'a…', columns: ['a1', 'a2', 'a3'], by: 'number' },
      { family: 'b…', columns: ['b1', 'b2', 'b3'], by: 'number' },
    ]);
    expect(columnFamilies(['b1', 'a1', 'b2', 'a2', 'b3', 'a3']).map((f) => f.family)).toEqual(['b…', 'a…']);
    expect(columnFamilies(['a1', 'b1', 'b2', 'b3', 'a2', 'a3']).map((f) => f.family)).toEqual(['a…', 'b…']);
  });

  it('names wholly numbers are a family too', () => {
    expect(columnFamilies(['2019', '2020', '2021', 'region'])).toEqual([{ family: '…', columns: ['2019', '2020', '2021'], by: 'number' }]);
  });

  it('a last part must be short and follow a separator; fewer than three names is no family', () => {
    expect(columnFamilies(['temp_minimum', 'temp_maximum', 'temp_average'])).toEqual([]);
    expect(columnFamilies(['alpha', 'beta', 'gamma'])).toEqual([]);
    expect(columnFamilies(['x_a', 'x_b'])).toEqual([]);
    expect(columnFamilies(['_a', '_b', '_c'])).toEqual([]);
    expect(columnFamilies(['p-lo', 'p-hi', 'p-mid', 'w.x', 'w.y', 'w.z'])).toEqual([
      { family: 'p-…', columns: ['p-lo', 'p-hi', 'p-mid'], by: 'last-part' },
      { family: 'w.…', columns: ['w.x', 'w.y', 'w.z'], by: 'last-part' },
    ]);
  });

  it('a number family takes its names before a last-part family can', () => {
    expect(columnFamilies(['m_1', 'm_2', 'm_3', 'm_x'])).toEqual([{ family: 'm_…', columns: ['m_1', 'm_2', 'm_3'], by: 'number' }]);
  });
});

describe('the sentences', () => {
  it('a long family lists the first names and counts the rest', () => {
    const columns = Array.from({ length: LISTED_NAMES + 2 }, (_, i) => `c${String(i)}`);
    expect(NOTE_SENTENCES.columnFamily({ family: 'c…', columns, by: 'number' })).toBe(
      '7 columns are named "c…", differing only by a number: "c0", "c1", "c2", "c3", "c4" and 2 more',
    );
  });

  it('a share is rounded down, so it is never overstated', () => {
    expect(percentOf(29, 100)).toBe(29);
    expect(percentOf(2, 3)).toBe(66);
  });
});

describe('a 100,000-row table', () => {
  it('finishes within the stated time', () => {
    const rows = Array.from({ length: 100_000 }, (_, i) => ({
      id: i,
      price: i * 0.37,
      copy: i * 0.37,
      grade: i % 5,
      city: ['Oslo', 'Lima', 'Pune', 'Kobe'][i % 4]!,
      note: `row ${String(i)} says something long enough to be prose`,
      tags: i % 3 === 0 ? 'a;b' : 'c',
      empty: null,
      q1: i % 7,
      q2: i % 11,
    }));
    const started = performance.now();
    const result = tableNotes(rows);
    const elapsed = performance.now() - started;
    expect(result.rows).toBe(100_000);
    expect(result.notes.map((note) => note.kind)).toEqual([
      'no-values',
      'same-cells',
      'few-whole-numbers',
      'few-whole-numbers',
      'few-whole-numbers',
      'nearly-all-different-text',
      'joined-cells',
    ]);
    // stated budget: 3 seconds, with room for a loaded runner and coverage instrumentation
    expect(elapsed).toBeLessThan(3000);
  });
});
