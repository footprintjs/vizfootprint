/**
 * The door rules of a ref's claim (./claimDoor.ts, called by ./validate.ts)
 * and the digit rule (./claim.ts · spanDigitsAgree). Every refusal has its own
 * sentence; none of them prints text the caller sent.
 *
 * | case                                             | today (3.1.0)                         | after                                   |
 * |--------------------------------------------------|---------------------------------------|-----------------------------------------|
 * | a ref with a well-formed claim                   | admitted, the claim kept as unknown data | admitted, the claim a typed field     |
 * | claim not a record                               | admitted                              | `claim`                                 |
 * | claim on a saved selection                       | admitted                              | `claim-saved` (cite a commit instead)   |
 * | claim on a bookmark the store holds              | admitted                              | `claim-bookmark`, naming the commit it marks; citing that commit is admitted |
 * | claim on a bookmark the store does not hold, or at the def door | admitted                  | `claim-bookmark` (cite the commit it marks) and `ref-bookmark` when not held |
 * | unknown measure                                  | admitted                              | `claim-measure`                         |
 * | value -1, 1.5, "3", NaN, 2^53                    | admitted                              | `claim-value`                           |
 * | digits in the span disagree with the value (any script's digits; `8 9` is two numbers, `1,204` one, `1.204` two) | admitted | `claim-digits`       |
 * | a number grouped by one of the six separators (`,` space U+00A0 U+2009 U+202F U+066C), and `Intl` fr-FR / ar-EG output | admitted | admitted       |
 * | table not a string                               | admitted                              | `claim-table` (must be a table name)    |
 * | table the dashboard does not hold                | admitted                              | `claim-table` (lists the tables)        |
 * | no table on a dashboard with several             | admitted                              | `claim-table` (name one)                |
 * | no table on a dashboard with one; tables unknown | admitted                              | admitted                                |
 */
import { describe, expect, it } from 'vitest';
import { GROUPING_SEPARATORS, spanDigitsAgree } from './claim.js';
import { validateProseRecord, type ProseWorld } from './validate.js';

const WORLD: ProseWorld = { tables: ['sales'] };
const judge = (ref: Record<string, unknown>, text = 'There are 8 orders.', world: ProseWorld = WORLD) =>
  validateProseRecord('note:n1', 'caption', { text, author: { kind: 'human' }, refs: [{ span: [10, 18], commit: 's1', ...ref }] }, world).map((p) => [p.rule, p.sentence]);
const rows = (value: unknown, extra: Record<string, unknown> = {}) => ({ claim: { measure: 'rows', value, ...extra } });

describe('the door admits a well-formed claim', () => {
  it('on a commit ref; with no table on a one-table dashboard, or when the tables are not known', () => {
    expect(judge(rows(8))).toEqual([]);
    expect(judge(rows(8, { table: 'sales' }))).toEqual([]);
    expect(judge(rows(8), undefined, {})).toEqual([]);
  });
});

describe('a claim is made about a commit, never about a bookmark', () => {
  const onBookmark = (world: ProseWorld) =>
    validateProseRecord('note:n1', 'caption', { text: '8 orders', author: { kind: 'human' }, refs: [{ span: [0, 1], bookmark: 'b1', claim: { measure: 'rows', value: 8 } }] }, world).map((p) => [p.rule, p.sentence]);
  it('a bookmark the store holds: refused, and the sentence names the commit it marks', () => {
    expect(onBookmark({ ...WORLD, bookmarks: new Set(['b1']), bookmarkCommits: new Map([['b1', 's4']]) })).toEqual([
      ['claim-bookmark', '"note:n1".caption.refs[0] carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit this bookmark marks, s4, in place of the bookmark'],
    ]);
  });
  it('a bookmark the store does not hold, or a door that knows no bookmarks: refused without a commit to name', () => {
    const sentence = '"note:n1".caption.refs[0] carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit the bookmark marks in place of the bookmark';
    expect(onBookmark(WORLD)).toEqual([['claim-bookmark', sentence]]);
    expect(onBookmark({ ...WORLD, bookmarks: new Set(), bookmarkCommits: new Map() }).map(([rule]) => rule)).toEqual(['ref-bookmark', 'claim-bookmark']);
  });
  it('a bookmark ref with no claim is judged as before', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '8 orders', author: { kind: 'human' }, refs: [{ span: [0, 1], bookmark: 'b1' }] }, { ...WORLD, bookmarks: new Set(['b1']), bookmarkCommits: new Map([['b1', 's4']]) })).toEqual([]);
  });
});

describe('each refusal in its own sentence', () => {
  it('claim is not a record', () => {
    for (const claim of [null, 3, 'rows', [8]]) expect(judge({ claim })).toEqual([['claim', '"note:n1".caption.refs[0].claim must be a record { measure, value, table? }']]);
  });
  it('a claim on a saved selection, which has no position', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '8 orders', author: { kind: 'human' }, refs: [{ span: [0, 1], saved: 'p1', claim: { measure: 'rows', value: 8 } }] }, WORLD).map((p) => [p.rule, p.sentence])).toEqual([
      ['claim-saved', '"note:n1".caption.refs[0] carries a claim but cites a saved selection, which has no position to count at — cite a commit instead'],
    ]);
  });
  it('an unknown measure — the caller\'s word is not printed', () => {
    expect(judge({ claim: { measure: 'sum <b>', value: 8 } })).toEqual([['claim-measure', '"note:n1".caption.refs[0].claim.measure must be one of rows']]);
  });
  it('a value that is not a non-negative safe integer', () => {
    for (const value of [-1, 1.5, '8', Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53, undefined]) {
      expect(judge(rows(value))).toEqual([['claim-value', '"note:n1".caption.refs[0].claim.value must be a whole number from 0 to 9007199254740991']]);
    }
  });
  it('a span whose digits disagree with the value', () => {
    expect(judge(rows(3))).toEqual([['claim-digits', '"note:n1".caption.refs[0] claims 3, but no number in its span is 3 — each run of digits is one number, and only one of six separators joins two runs, when it stands before exactly three digits: comma, space, no-break space (U+00A0), thin space (U+2009), narrow no-break space (U+202F) or Arabic thousands separator (U+066C); nothing else groups (1,204 is 1204; 1.204 is 1 and 204; 8 9 is 8 and 9): make the span hold 3, or no digit at all']]);
  });
  it('a table that is not a name, one the dashboard does not hold, and none on a dashboard with several', () => {
    expect(judge(rows(8, { table: 7 }))).toEqual([['claim-table', '"note:n1".caption.refs[0].claim.table must be a table name']]);
    expect(judge(rows(8, { table: 'secret‮' }))).toEqual([['claim-table', '"note:n1".caption.refs[0].claim.table names a table the dashboard does not hold — the tables are sales']]);
    expect(judge(rows(8), undefined, { tables: ['sales', 'stock'] })).toEqual([['claim-table', '"note:n1".caption.refs[0] claims a count of rows but names no table, and the dashboard holds 2 tables — name one of sales, stock in claim.table']]);
  });
  it('every problem of one claim is named, each once', () => {
    expect(judge({ saved: 'p1', commit: undefined, claim: { measure: 'mean', value: -2, table: 'x' } }).map(([rule]) => rule)).toEqual(['claim-saved', 'claim-measure', 'claim-value', 'claim-table']);
  });
  it('a span outside the text is refused by its own rule, and the digit rule does not read past the text', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '8', author: { kind: 'human' }, refs: [{ span: [0, 9], commit: 's1', claim: { measure: 'rows', value: 3 } }] }, WORLD).map((p) => p.rule)).toEqual(['ref-span']);
  });
});

describe('THE DIGIT RULE', () => {
  // span text | value | agrees
  const CASES: readonly (readonly [string, number, boolean])[] = [
    ['three orders', 3, true], // no digit: the library does not read words
    ['8 orders', 8, true],
    ['8 orders', 9, false],
    ['1,234 rows', 1234, true], // a comma before exactly three digits groups them
    ['1 234 rows', 1234, true], // so does a space
    ['1\u00A0234 rows', 1234, true], // a no-break space
    ['1\u2009234 rows', 1234, true], // a thin space
    ['1,234,567', 1234567, true], // every group of three
    ['1,234 rows', 234, false],
    ['8 9', 8, true], // a space before ONE digit ends the run: 8 and 9
    ['8 9', 89, false],
    ['8,9', 89, false],
    ['12,3456', 3456, true], // four digits after it: not a group
    ['12,3456', 123456, false],
    ['8 123', 8, false], // three digits after it: one number, 8123
    ['8 123', 8123, true],
    ['1, 000', 1000, false], // a comma then a space is not one separator
    ['3, 4 and 5', 4, true],
    ['3, 4 and 5', 34, false],
    ['up 2.5 to 12', 12, true],
    ['007', 7, true], // read by its value
    ['0 left', 0, true],
    ['in 2026, 14 orders', 14, true], // one run must equal — a year beside it does not matter
    ['in 2024 12 orders', 12, true], // two digits after the space: two numbers
    ['in 2024 12 orders', 202412, false],
    ['١٤ طلبًا', 14, true], // Arabic-Indic digits, read by their value
    ['٣ formal', 3, true],
    ['٣ formal', 8, false], // the review's span: Arabic-Indic 3 is not 8
    ['۳ formal', 8, false], // Persian 3
    ['３ formal', 8, false], // full-width 3
    ['３ formal', 3, true],
    ['१,२३४', 1234, true], // Devanagari, grouped
    ['𝟖 orders', 8, true], // a mathematical digit: its set follows four others without a gap
    ['9007199254740993', 9007199254740991, false], // compared exactly, never through a rounded float
  ];
  it.each(CASES)('%j with %i → %s', (span, value, agrees) => {
    expect(spanDigitsAgree(span, value)).toBe(agrees);
  });

  it('generated: every set of decimal digits Unicode holds is read like 0–9, grouped or not', () => {
    const zeros: number[] = [];
    for (let code = 0; code <= 0x10ffff; code++) {
      if (code >= 0xd800 && code <= 0xdfff) continue;
      // the first of each set of ten: a digit whose code point is 10 past a set's zero, or one with no digit before it
      if (/^\p{Nd}$/u.test(String.fromCodePoint(code)) && (zeros.length === 0 || code - zeros.at(-1)! >= 10)) zeros.push(code);
    }
    expect(zeros.length).toBeGreaterThan(60);
    for (const [i, zero] of zeros.entries()) {
      const value = 1000 + i * 7919; // four or more digits, a different number per set
      const written = (ascii: string) => [...ascii].map((d) => String.fromCodePoint(zero + Number(d))).join('');
      const grouped = `${written(String(Math.floor(value / 1000)))},${written(String(value % 1000).padStart(3, '0'))}`;
      expect([spanDigitsAgree(`${written(String(value))} rows`, value), spanDigitsAgree(grouped, value), spanDigitsAgree(written(String(value)), value + 1)]).toEqual([true, true, false]);
    }
  });

  it('the six grouping separators, each between a digit and exactly three digits; nothing else groups', () => {
    expect(GROUPING_SEPARATORS.map((sep) => sep.code)).toEqual(['U+002C', 'U+0020', 'U+00A0', 'U+2009', 'U+202F', 'U+066C']);
    for (const { char, code } of GROUPING_SEPARATORS) {
      // joins before three digits (1204, not 204); before two it ends the run (20, not 120)
      expect([code, spanDigitsAgree(`1${char}204`, 1204), spanDigitsAgree(`1${char}204`, 204), spanDigitsAgree(`1${char}20`, 20), spanDigitsAgree(`1${char}20`, 120)]).toEqual([code, true, false, true, false]);
    }
    // every other punctuation or space character ends the run: a period, an apostrophe, a middle dot, an ideographic space, an Arabic decimal separator …
    for (const char of ['.', "'", '\u2019', '\u00B7', '\u3000', '\u066B', '\u2007', '\u2008', '_', '-']) expect([char, spanDigitsAgree(`1${char}204`, 1204)]).toEqual([char, false]);
  });

  it('the platform\'s own number formatting is accepted for its value: Intl fr-FR (U+202F) and ar-EG (Arabic-Indic digits, U+066C)', () => {
    for (const locale of ['fr-FR', 'ar-EG']) {
      for (const value of [1204, 1234567]) {
        const written = new Intl.NumberFormat(locale).format(value);
        expect([locale, written, spanDigitsAgree(written, value)]).toEqual([locale, written, true]);
        expect(validateProseRecord('note:n1', 'caption', { text: `${written} rows`, author: { kind: 'human' }, refs: [{ span: [0, written.length], commit: 's1', claim: { measure: 'rows', value } }] }, WORLD)).toEqual([]);
      }
    }
  });

  it('a period does not group: "1.204 rows" claiming 1204 is refused, as 1 and 204', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '1.204 rows', author: { kind: 'human' }, refs: [{ span: [0, 5], commit: 's1', claim: { measure: 'rows', value: 1204 } }] }, WORLD).map((p) => p.rule)).toEqual(['claim-digits']);
    expect([spanDigitsAgree('1.204', 1), spanDigitsAgree('1.204', 204)]).toEqual([true, true]);
  });

  it('the refusal is true for the span it refuses: a script\'s digits are numbers too', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '٣ formal', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 8 } }] }, WORLD).map((p) => p.rule)).toEqual(['claim-digits']);
  });
});
