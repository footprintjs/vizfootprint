/**
 * THE DEFINITION — one table of loans, three charts and a picture, as data.
 *
 * Plain JavaScript on purpose: the build runs it in Node to script the analyst's
 * acts (`author.mjs`), and the page bundles the same file to replay them, so one
 * module is the dashboard both times and nothing is translated in between.
 * `tsc` checks it through the example's tsconfig (`checkJs`).
 *
 * The four views:
 *   - `days`   a histogram of how many days each loan was kept;
 *   - `tools`  loans per tool, a bar chart that can bind a `group` channel;
 *   - `when`   every loan as a point, by the day of the year it went out and the days it was
 *              kept — the one view with LAYERS, because chart notes are declared
 *              on a view with layers: a shaded region, an arrow with words, a text;
 *   - `sketch` a picture panel: an SVG made in this folder, with its alt and source.
 */
import { LIMIT_DAYS, LONGEST, SEASON, dayOfYear } from './loans.mjs';

/** @typedef {import('vizfootprint/def').DashboardDef} DashboardDef */
/** @typedef {import('vizfootprint/def').NoteDecl} NoteDecl */

export const TABLE = 'loans';

/** The loans' key column: each row's id, the id a hover names it by. */
export const KEY = 'id';

/** The dashboard's DECLARED words — what `toStory` falls back to, and the title the page carries. */
export const DECLARED = {
  title: 'Who keeps the tools so long?',
  caption: 'Example data, generated: a year of loans from an invented tool library with three branches.',
};

/** The sentence every reader sees first, on the page and in the story's first beat. */
export const SYNTHETIC_SENTENCE = 'Example data, generated: every loan on this page was made by a seeded generator (examples/story/gen-data.mjs); the pattern it finds was planted there.';

/** The picture's words — required by the def door, and printed under the panel. */
export const SKETCH = {
  alt: 'A sketch map of an invented town: the North and Hill branches inland, joined by two roads to the Harbor branch by the water.',
  source: 'Drawn by hand for this example (examples/story/sketch.svg); an invented town, not a map of a real place.',
};

/**
 * The notes on the `when` chart, in the chart's own data values: the day of
 * 2025 a loan went out on x (1 January = 1), the days it was kept on y. Declared, so no act writes them and every beat
 * shows them; the words of the beats say when to look. The arrow's tail stands
 * well below the top, so its words (which hang below a tail when the arrow
 * points up) never share a line with the region's label at the band's top.
 *
 * @type {readonly NoteDecl[]}
 */
export const WHEN_NOTES = [
  { kind: 'region', x: [dayOfYear(SEASON.from), dayOfYear(SEASON.to)], label: 'mid-June to August' },
  { kind: 'arrow', from: { x: 300, y: 36 }, to: { x: LONGEST.day, y: LONGEST.days }, text: `one ladder, ${String(LONGEST.days)} days` },
  { kind: 'text', at: { x: 4, y: LIMIT_DAYS }, text: `the ${String(LIMIT_DAYS)}-day limit` },
];

/**
 * The definition over the CSV text the page carries.
 *
 * @param {string} csv the loans, as `data/loans.csv` holds them
 * @param {string} sketchSvg the picture, as `sketch.svg` holds it
 * @returns {DashboardDef}
 */
export function storyDef(csv, sketchSvg) {
  return {
    meta: { title: DECLARED.title },
    data: {
      [TABLE]: {
        csv,
        key: KEY,
        columns: { id: { role: 'identifier' }, out: { type: 'date' }, day: { type: 'number', label: 'day of 2025 it went out' }, days: { type: 'number', label: 'days kept' } },
      },
    },
    defaultTable: TABLE,
    actors: {
      days: { actor: 'user', label: 'Days each loan was kept' },
      tools: { actor: 'user', label: 'Loans per tool' },
      when: { actor: 'user', label: 'Every loan, by the day it went out' },
      sketch: { actor: 'user', label: 'The three branches' },
    },
    encodings: [
      { viewId: 'days', chartKind: 'histogram', channels: ['x', 'group'], initial: { x: 'days' } },
      { viewId: 'tools', chartKind: 'bar', channels: ['x', 'group'], initial: { x: 'tool' } },
      {
        viewId: 'when',
        chartKind: 'point',
        channels: ['x', 'y'],
        layers: [{ layerId: 'loans', table: TABLE, chartKind: 'point', channels: ['x', 'y'], initial: { x: 'day', y: 'days' } }],
        notes: WHEN_NOTES,
      },
    ],
    resources: { sketch: { format: 'text', via: 'inline', at: sketchSvg } },
    pictures: [{ viewId: 'sketch', resource: 'sketch', type: 'svg', alt: SKETCH.alt, source: SKETCH.source }],
    prose: [
      {
        viewId: 'dashboard',
        slots: {
          title: { text: DECLARED.title, author: { kind: 'human' } },
          caption: { text: DECLARED.caption, author: { kind: 'human' } },
        },
      },
    ],
  };
}
