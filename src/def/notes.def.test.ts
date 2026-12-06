/**
 * The def door for `notes` — words placed on a frame's own axes, declared as data.
 *
 * | case                                                        | today (4.10.0)                      | after                                                         |
 * |-------------------------------------------------------------|-------------------------------------|---------------------------------------------------------------|
 * | a text, an arrow and a region on a view with layers         | accepted, never drawn, never judged | accepted, frozen on `dashboard.def`, covered by the revision  |
 * | `notes` not an array; an entry not an object; unknown kind  | accepted                            | refused with the shape, the path named                        |
 * | a key the kind does not have                                | accepted                            | refused: not a key of a <kind> note                           |
 * | text / label missing, blank or only invisible characters    | accepted                            | refused: the note's words, a character a reader can see       |
 * | `at` naming neither axis, or another key                    | accepted                            | refused                                                       |
 * | an arrow end missing an axis                                | accepted                            | refused: must name both x and y                               |
 * | a coordinate that is not a finite number or a filled string | accepted                            | refused: a number or a non-empty string                       |
 * | a region with both x and y, or neither                      | accepted                            | refused: exactly one of x or y                                |
 * | a region range that is not a pair, or mixes the two kinds   | accepted                            | refused                                                       |
 * | notes on a view with no layers                              | accepted, never drawn               | refused: declare the mark as one layer (a later step to lift) |
 * | notes on a network view                                     | accepted, never drawn               | refused: a network draws no notes in this version             |
 * | `notes: []`                                                 | accepted                            | accepted                                                      |
 * | more than MAX_NOTES (50) notes                              | accepted                            | refused in words with the count; never cut short              |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, MAX_NOTES, NOTE_KINDS, noteListProblems, noteProblems, noteWords, validateDashboardDef } from './index.js';
import type { DashboardDef, NoteDecl } from './index.js';

const TEXT: NoteDecl = { kind: 'text', at: { x: '2026-03-01', y: 420 }, text: 'Launch' };
const ARROW: NoteDecl = { kind: 'arrow', from: { x: '2026-05-01', y: 300 }, to: { x: '2026-04-12', y: 180 }, text: 'Outage' };
const REGION: NoteDecl = { kind: 'region', x: ['2026-06-01', '2026-08-31'], label: 'Summer' };

const LAYER = { layerId: 'sold', table: 'sales', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'day', y: 'units' } };

/** One view over a sales table; `view` changes the encoding entry, `notes` is what it declares. */
function defWith(notes: unknown, view: Record<string, unknown> = {}): DashboardDef {
  return {
    data: { sales: { rows: [{ day: '2026-03-01', units: 400 }, { day: '2026-09-01', units: 120 }], columns: { day: { type: 'date' }, units: { type: 'number' } } } },
    actors: { sales: { actor: 'user', label: 'Sales' } },
    encodings: [{ viewId: 'sales', chartKind: 'line', channels: ['x', 'y'], layers: [LAYER], notes, ...view }],
  } as unknown as DashboardDef;
}
const problemsOf = (notes: unknown, view?: Record<string, unknown>): string[] => validateDashboardDef(defWith(notes, view));
const at = (j: number): string => `encodings[0].notes[${j}]`;

describe('the def door — notes', () => {
  it('a text, an arrow and a region pass, are frozen on the dashboard, and are covered by the revision', () => {
    expect(problemsOf([TEXT, ARROW, REGION])).toEqual([]);
    const dashboard = buildDashboard(defWith([TEXT, ARROW, REGION]));
    expect(dashboard.def.encodings![0]!.notes).toEqual([TEXT, ARROW, REGION]);
    expect(Object.isFrozen(dashboard.def.encodings![0]!.notes![1])).toBe(true);
    // the words and the places are data: a different note is a different definition
    expect(buildDashboard(defWith([TEXT, ARROW, { ...REGION, label: 'Winter' }])).revision).not.toBe(dashboard.revision);
    expect(buildDashboard(defWith([{ ...TEXT, at: { x: '2026-03-02', y: 420 } }, ARROW, REGION])).revision).not.toBe(dashboard.revision);
  });

  it.each([
    ['no notes', undefined],
    ['an empty list', []],
  ])('a view with %s is judged as before', (_case, notes) => {
    expect(problemsOf(notes)).toEqual([]);
  });

  it.each([
    ['a text with only x', { kind: 'text', at: { x: '2026-04-01' }, text: 'April' }],
    ['a text with only y', { kind: 'text', at: { y: 0 }, text: 'Zero' }],
    ['a region over y', { kind: 'region', y: [100, 200], label: 'Target' }],
    ['a category', { kind: 'text', at: { x: 'North', y: 2 }, text: 'Here' }],
  ])('accepts %s', (_case, note) => {
    expect(problemsOf([note])).toEqual([]);
  });

  it.each([
    ['not an array', 'Launch', [`encodings[0].notes must be a list of notes: { kind: "text", at, text }, { kind: "arrow", from, to, text } or { kind: "region", x or y, label }`]],
    ['an entry that is not an object', ['Launch'], [`${at(0)} must be an object: { kind: "text", at, text }, { kind: "arrow", from, to, text } or { kind: "region", x or y, label }`]],
    ['an unknown kind', [{ kind: 'circle', text: 'x' }], [`${at(0)}.kind must be one of text|arrow|region`]],
    ['a key its kind does not have', [{ ...TEXT, label: 'x' }], [`${at(0)}: "label" is not a key of a text note`]],
    ['an arrow with a region key', [{ ...ARROW, x: [1, 2] }], [`${at(0)}: "x" is not a key of a arrow note`]],
  ])('refuses %s, naming the path', (_case, notes, problems) => {
    expect(problemsOf(notes)).toEqual(problems);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '  '],
    ['a zero-width space', '​'],
    ['not a string', 7],
  ])('refuses words that are %s, on a text, an arrow and a region', (_case, words) => {
    expect(problemsOf([{ ...TEXT, text: words }, { ...ARROW, text: words }, { ...REGION, label: words }])).toEqual([
      `${at(0)}.text is required: the note's words, with at least one character a reader can see`,
      `${at(1)}.text is required: the note's words, with at least one character a reader can see`,
      `${at(2)}.label is required: the note's words, with at least one character a reader can see`,
    ]);
  });

  it.each([
    ['missing', undefined, [`${at(0)}.at must name x, y or both: { x?, y? }`]],
    ['not an object', [1, 2], [`${at(0)}.at must name x, y or both: { x?, y? }`]],
    ['naming no axis', {}, [`${at(0)}.at must name x, y or both: { x?, y? }`]],
    ['with another key', { x: 1, z: 2 }, [`${at(0)}.at: "z" is not an axis of a note — name x or y`]],
  ])('refuses a text whose at is %s', (_case, place, problems) => {
    expect(problemsOf([{ ...TEXT, at: place }])).toEqual(problems);
  });

  it.each([
    ['from without y', { from: { x: 1 } }, [`${at(0)}.from must name both x and y: { x, y }`]],
    ['to missing', { to: undefined }, [`${at(0)}.to must name both x and y: { x, y }`]],
  ])('refuses an arrow with %s', (_case, change, problems) => {
    expect(problemsOf([{ ...ARROW, ...change }])).toEqual(problems);
  });

  it.each([
    ['an infinite number', Number.POSITIVE_INFINITY],
    ['NaN', Number.NaN],
    ['an empty string', ''],
    ['null', null],
    ['a boolean', true],
    ['an object', { day: 1 }],
  ])('refuses a coordinate that is %s', (_case, value) => {
    expect(problemsOf([{ ...TEXT, at: { x: value } }, { ...ARROW, to: { x: 1, y: value } }])).toEqual([
      `${at(0)}.at.x must be a number or a non-empty string (a category, or a date as the axis reads dates)`,
      `${at(1)}.to.y must be a number or a non-empty string (a category, or a date as the axis reads dates)`,
    ]);
  });

  it.each([
    ['both x and y', { kind: 'region', x: [1, 2], y: [3, 4], label: 'Both' }, [`${at(0)} must give exactly one of x or y — a region is a range of one axis, across the whole plot`]],
    ['neither', { kind: 'region', label: 'None' }, [`${at(0)} must give exactly one of x or y — a region is a range of one axis, across the whole plot`]],
    ['one value', { kind: 'region', x: [1], label: 'One' }, [`${at(0)}.x must be a pair [from, to], each a number or a non-empty string (a category, or a date as the axis reads dates)`]],
    ['three values', { kind: 'region', y: [1, 2, 3], label: 'Three' }, [`${at(0)}.y must be a pair [from, to], each a number or a non-empty string (a category, or a date as the axis reads dates)`]],
    ['not a list', { kind: 'region', x: '2026', label: 'Text' }, [`${at(0)}.x must be a pair [from, to], each a number or a non-empty string (a category, or a date as the axis reads dates)`]],
    ['a number and a string', { kind: 'region', x: [1, 'North'], label: 'Mixed' }, [`${at(0)}.x mixes a number and a string — both ends of a range are on one axis, so give two numbers or two strings`]],
  ])('refuses a region with %s', (_case, note, problems) => {
    expect(problemsOf([note])).toEqual(problems);
  });

  it('refuses notes on a view with no layers, saying how to draw them', () => {
    expect(problemsOf([TEXT], { layers: undefined, initial: { x: 'day', y: 'units' } })).toEqual([
      'encodings[0].notes: notes are drawn on a frame of layers, and view "sales" declares no layers — declare its mark as one layer (layers: [{ layerId, table, chartKind, channels, initial }]) and draw the view with the layered renderer; notes on a view drawn alone are a later step',
    ]);
    // following the advice draws: the same view with its mark as one layer passes
    expect(problemsOf([TEXT])).toEqual([]);
  });

  it('refuses notes on a network view', () => {
    const problems = problemsOf([TEXT], { chartKind: 'network' });
    expect(problems).toContain('encodings[0].notes: view "sales" is a network, and a network draws no notes in this version — drop notes from this view');
  });

  it('judges each entry after a view-level refusal too, so every problem is said at once', () => {
    expect(problemsOf([{ ...TEXT, text: '' }], { layers: [], initial: { x: 'day', y: 'units' } })).toEqual([
      expect.stringContaining('encodings[0].notes: notes are drawn on a frame of layers, and view "sales" declares no layers'),
      `${at(0)}.text is required: the note's words, with at least one character a reader can see`,
    ]);
  });
});

describe('MAX_NOTES — a longer list is data, refused in words with its count', () => {
  const many = (n: number): NoteDecl[] => Array.from({ length: n }, (_, i) => ({ ...TEXT, text: `Note ${String(i)}` }));

  it.each([
    ['exactly the most', MAX_NOTES, []],
    ['one more than the most', MAX_NOTES + 1, [`encodings[0].notes holds ${String(MAX_NOTES + 1)} notes, and a view takes at most ${String(MAX_NOTES)} — notes are a figure's words for a reader, and a longer list is data: draw it as a layer from a table`]],
  ] as const)('%s', (_case, n, problems) => {
    expect(MAX_NOTES).toBe(50);
    expect(problemsOf(many(n))).toEqual(problems);
  });

  it('a list past the most is refused by its count alone, so its entries are not judged one by one', () => {
    expect(noteListProblems([...many(MAX_NOTES), { kind: 'circle' }], 'notes')).toEqual([expect.stringMatching(/^notes holds 51 notes, and a view takes at most 50 — /)]);
  });
});

describe('noteProblems and noteWords — the one owner, asked by the frame too', () => {
  it('names the path it is handed', () => {
    expect(noteProblems({ ...TEXT, text: '' }, 'notes[4]')).toEqual(["notes[4].text is required: the note's words, with at least one character a reader can see"]);
    expect(noteProblems(TEXT, 'notes[0]')).toEqual([]);
  });

  it.each(NOTE_KINDS.map((kind) => [kind]))('reads the words of a %s note', (kind) => {
    const note = { text: TEXT, arrow: ARROW, region: REGION }[kind];
    expect(noteWords(note)).toBe(kind === 'region' ? 'Summer' : kind === 'arrow' ? 'Outage' : 'Launch');
  });
});
