/**
 * A COUNT IS AN AMOUNT. Rows, marks, values, groups and what a chart leaves out are written by the one
 * helper (`./amount.ts`) wherever a person or an assistant reads them: `1,200`, never `1200`.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { overview } from '../accessibility/describe.js';
import type { ChartAccessSnapshot } from '../accessibility/source.js';
import type { RefreshDeltaView } from '../adapter/types.js';
import { announceChange } from '../accessibility/updates.js';
import { VizCandlestick } from '../candlestick/index.js';
import { candles } from '../candlestick/model.js';
import { groupRefusal, readGroups, unplacedNotes } from '../charts/groups/groups.js';
import { hoverWords } from '../charts/hover/index.js';
import { moreName, sharedColours } from '../charts/legend/words.js';
import { joinRegions } from '../charts/regions/join.js';
import { sharesOf } from '../charts/share/index.js';
import { unknownInName } from '../charts/share/words.js';
import { Dot, Layer, Plot } from '../compose/index.js';
import { EmptyLayer } from '../compose/labels.js';
import { countWords } from '../contract/layers/laws.js';
import { locatePort } from '../contract/locate.js';
import { undrawnWords } from '../contract/marks/words.js';
import { planGrid, type GridPlan } from '../facets/plan.js';
import { filteredWords, partlyWords, pointedWords } from '../linkedPhrases/phraseRows.js';
import { phraseCheck } from '../panels/phraseCheck.js';
import { travelledWords } from '../panels/SelectionChips.js';
import { stepWords } from '../pointer/captions.js';
import { placementOf, type ViewOnScreen } from '../pointer/index.js';
import { ReferenceLine } from '../reference/index.js';
import { exportRowsDelivered, findWords, travelledSaid } from '../sheet/index.js';
import { outcomeWords } from '../sources/Sources.js';
import { nothingDrawn } from './nothingDrawn.js';
import { excludedNote, noValueNote, outsideNotes, undatedNote } from './scales.js';

const names = (n: number): string[] => Array.from({ length: n }, (_unused, i) => `v${i}`);
const html = (element: ReactElement): string => renderToStaticMarkup(element);
const size = { width: 380, height: 230 };

const read = (at: number): ChartAccessSnapshot => ({
  title: 'Trips', summary: 'Bar chart.', unit: 'rides', rows: names(1200).map((label) => ({ label, measure: at, outline: 'none' })),
});
const view: ViewOnScreen = { locate: locatePort(), element: '#v', shows: {}, headers: names(1206) };
const pick = (field: string) => ({ verb: 'select', viewId: 'v', field, values: names(1200), cause: { requestedBy: 'user', computedBy: 'user' } }) as const;
const grid = (rows: readonly { g: string; x: number; y: number }[]): GridPlan => planGrid({ field: 'g' }, { x: 'x', y: 'y', facet: 'g' }, undefined, 's', 'v', {
  ok: true, cursor: 's', version: 'v', columns: ['g', 'x', 'y'], rows, start: 0, count: rows.length, rowIds: rows.map((r) => r.g), positional: true, clauses: [],
});
/** One area with a boundary, and one value for each of `regions`. */
const shape = { type: 'Feature', properties: { name: 'A' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } } as const;
const onMap = (regions: readonly string[]): string => joinRegions([shape], 'name', regions.map((region) => ({ region, value: 1 }))).note;
/** What a refresh of 1,200 rows answered. */
const refreshed = (delta: RefreshDeltaView): string => html(<>{outcomeWords({ changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 1200, delta })}</>);
const hit = { ok: true, position: 1199, version: null, cursor: null } as const;
const far = { clause: { kind: 'match' as const, field: 'ref', values: names(1200) }, via: { path: [], label: 'the key', rows: 1200 } };

it.each<[what: string, said: unknown, count: string]>([
  ['the marks a chart draws', overview({ viewId: 'v', kind: 'bar', channels: {}, marks: 1200, omitted: 3400, selections: [] }, undefined, 5600), '1,200 marks. 3,400 omitted. 5,600 omitted from measurements.'],
  ['the rows of its table that changed', announceChange(read(1), read(2)), '1,200 table rows changed.'],
  ['the marks of a layer', countWords(1200, 'one bar', 'bars'), '1,200 bars'],
  ['the rows of a mark pointed at, every one', hoverWords({ ids: [], hovered: 1200, rows: 1200, listed: true }), 'all 1,200 rows hovered'],
  ['the rows of a mark pointed at, some only in part', hoverWords({ ids: [], hovered: 1300, rows: 1400, listed: true, partly: 1200 }), '1,300 of 1,400 rows hovered, 1,200 of them only in part'],
  ['the marks whose highlighted part is not known', unknownInName(sharesOf([{ sent: 1, total: 3 }, ...names(1200).map(() => ({ sent: undefined, total: 3 }))]), ['bar', 'bars']), '1,200 of 1,201 bars'],
  ['the groups past a chart’s colours', groupRefusal(readGroups('city', names(1200)), 'bar chart'), '1,200 groups in "city"'],
  ['the bars no group stands for', unplacedNotes(readGroups('city', names(1200).map(() => null)), ['bar', 'bars']), '1,200 bars have no value in "city"'],
  ['the groups past a legend’s room', moreName({ names: names(1200), total: 1, share: { state: 'none' } }), 'and 1,200 more'],
  ['the groups of one colour', sharedColours(names(1200), () => 'red', 2), 'all 1,200 groups share one colour'],
  ['the groups of one colour a legend cut', sharedColours(['own', ...names(1200)], (group) => (group === 'own' ? 'blue' : 'red'), 2), 'v0 and 1,199 more share one colour'],
  ['the panels a grid would need', grid(names(1200).map((g) => ({ g, x: 1, y: 2 }))), '1,200 facet groups'],
  ['the rows an empty chart was given', nothingDrawn({ drawn: 0, given: 1200 }), '1,200 rows draw nothing'],
  ['the periods left out of an empty price chart', candles(names(1200).map((period) => ({ period, open: null, high: null, low: null, close: null }))), '1,200 omitted'],
  ['the periods left out of a price chart', html(<VizCandlestick viewId="p" title="Price" unit="USD" width={40_000} height={230} domain={[0, 50]}
    data={[{ period: 'Mon', open: 1, high: 4, low: 1, close: 2 }, ...names(1200).map((period) => ({ period, open: null, high: null, low: null, close: null }))]} />), '1,200 omitted · USD'],
  ['the rows left out of a composed plot', html(<Plot id="p" keyField="id" title="Rate" {...size} domain={[0, 100]}
    data={[{ id: 'a', name: 'A', rate: 4 }, ...names(1200).map((id) => ({ id, name: id, rate: null }))]}>
    <Layer id="l" category="name" value="rate" unit="%"><Dot /></Layer>
  </Plot>), '1,200 omitted'],
  ['the rows left out of an empty layer', html(<svg><EmptyLayer title="Rate" omitted={1200} width={380} y={0} /></svg>), 'No values · 1,200 omitted · Rate'],
  ['the readings a guide had to leave out', html(<svg><ReferenceLine viewId="g" axis="y" label="Mean" unit="mV" {...size} domain={[0, 10]} statistic="mean" values={[4, ...names(1200).map(() => null)]} /></svg>), '1,200 missing'],
  ['the rows a chart has no place for', undrawnWords({ filtered: 0, noValue: 1200, notANumber: 0, outside: 1300 }), '2,500 rows draw nothing: 1,200 have no value to draw, 1,300 lie outside the axis'],
  ['the values a logarithm has no place for', excludedNote(1200), '1,200 values are not drawn'],
  ['the cells that are no date', undatedNote(1200), '1,200 values are not drawn'],
  ['the points with no value', noValueNote(1200), '1,200 points are not drawn'],
  ['the values outside declared bounds', outsideNotes([{ channel: 'x', given: [0, 10], values: names(1200).map(() => 20) }])[0], 'x has 1,200 values outside its declared bounds'],
  ['the values outside the span an axis was given', outsideNotes([{ channel: 'x', given: [0, 10], undeclared: true, values: names(1200).map(() => 20) }])[0], 'x has 1,200 values outside the span'],
  ['the values a map leaves out, one area named often', onMap(names(1201).map(() => 'A')), '1,201 omitted · duplicate region keys'],
  ['the values no area of a map stands for', onMap(names(1200)), '1,200 omitted · 1,200 unmatched'],
  ['the rows a phrase holds in part, every one', partlyWords(1200, 1200), 'all 1,200 rows are only partly in it'],
  ['the rows a phrase holds in part, some', partlyWords(1200, 1300), '1,200 of 1,300 rows are only partly in it'],
  ['the rows of a phrase a filter removed, every one', filteredWords(1200, 0), 'all 1,200 rows are filtered out'],
  ['the rows of a phrase a filter removed, some', filteredWords(2500, 1300), '1,200 of 2,500 rows are filtered out'],
  ['the rows of a phrase pointed at, every one', pointedWords({ ids: [], hovered: 1200, rows: 1200, listed: true }), 'all 1,200 rows of this phrase are pointed at'],
  ['the rows of a phrase pointed at, some only in part', pointedWords({ ids: [], hovered: 1300, rows: 1400, listed: true, partly: 1200 }), '1,300 of 1,400 rows of this phrase are pointed at, 1,200 of them only in part'],
  ['the rows a refresh changed', refreshed({ keyed: true, key: 'id', added: 1300, updated: 1400, removed: 1500, unkeyed: 1600 }), '1,200 rows · by id: added 1,300 · updated 1,400 · removed 1,500 · 1,600 rows without a usable key'],
  ['the rows a refresh replaced', refreshed({ keyed: false, replaced: 1300 }), 'replaced 1,300 rows — no row key'],
  ['the place of a match, and of its row', findWords('a', { ...hit, ordinal: 1300, matches: 1400 }, null), 'match 1,300 of 1,400 · row 1,200'],
  ['the matches where the place is not known', findWords('a', { ...hit, matches: 1400 }, null), 'a match of 1,400 · row 1,200'],
  ['the matches behind the row in view', findWords('a', { ...hit, position: null, matches: 1200 }, null), 'no match from here · 1,200 in this view'],
  ['the rows a download carried', exportRowsDelivered({ body: 'a.csv', receipt: 'a.json' }, 1200), 'a.csv and a.json (1,200 rows)'],
  ['the rows a step selected', stepWords(pick('id'), { rowField: 'id' }), 'Selecting 1,200 rows'],
  ['the values a step selected', stepWords(pick('city')), 'Selecting 1,200 values of "city"'],
  ['the values of a pick with no one place', placementOf(pick('v1'), () => view), 'the pick names 1,200 values'],
  ['the columns a view names instead', placementOf({ looksAt: { viewId: 'v', field: 'weight' } }, () => view), 'and 1,200 more'],
  ['the number the record holds for a phrase', phraseCheck({ span: [0, 1], commit: 'c1', check: { status: 'differs', recorded: 1200, at: 'c1' } }), 'record holds 1,200 at'],
  ['the values a selection became on another table', travelledWords('refs', far), '· 1,200 ref values'],
  ['the same values, said by the table', travelledSaid({ ok: true, columns: ['ref'], rows: [], rowIds: [], positional: false, count: 0, start: 0, version: 'v', cursor: 'c',
    clauses: [{ from: 'bar', response: 'filter', clause: far.clause, via: { ...far.via, from: { kind: 'match', field: 'id', values: [] } } }] }), '· 1,200 ref values'],
])('%s', (_what, said, count) => {
  expect(JSON.stringify(said).replaceAll('\\"', '"')).toContain(count);
  expect(JSON.stringify(said)).not.toMatch(/\b1200\b/);
});
