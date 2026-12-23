// @vitest-environment jsdom
/**
 * FROM A RECORDED ACT TO A PLACEMENT, AS A TABLE: every act kind the session
 * records, and a step, against one lookup. Each row is written out by hand.
 *
 * The view `scatter` shows `price` on x and `weight` on y; `bars` shows
 * `region` on its band (x), and `residues` the number field `resnum` on its
 * band (x, declared a band), and `stock` the boolean field `inStock` on its
 * band; `table` names its rows by `id`. `heat` shows the bucketed `price`
 * on x and the band of `category` on y, `grid` a band on each channel (`shop`
 * on x, `region` on y); `map` names its regions by `state` on no channel, and
 * `net` its nodes by `name`. `dots` is a scatter showing `price` on x and
 * `weight` on y, coloured by `team` with a legend a press acts on. `gone` is
 * not on screen.
 *
 * For a walk: `ties` is the view of the edges between the nodes of `net`, and
 * `roads` between the regions of `map`. `lost` names nodes on a view that is
 * not on screen, and `wrong` a field that `net` does not show.
 *
 * For a view's window: `plot` is a scatter that can draw a window on x and y
 * and shows none; `zoomed` is the same and shows one on both; `trend` is a
 * line (a window on x only) showing one on its run of days; `half` can draw
 * one on both and shows a column on y only; `logs` is a scatter whose x axis
 * is logarithmic. `scatter` and `bars` declare no channel they can draw a
 * window on.
 */
import { describe, expect, it } from 'vitest';
import type { DispatchAction } from 'vizfootprint/session';
import { locatePort, type LocateQuestion, type LocateValue } from '../contract/locate.js';
import { cssString, NO_PLACEMENT_REASONS, placementOf, type NoPlacementReason, type PlacementAnswer, type RecordedAct, type ViewOnScreen } from './index.js';

const cause = { requestedBy: { actor: 'user' }, computedBy: { actor: 'user' } } as unknown as DispatchAction['cause'];
const act = (body: Record<string, unknown>): DispatchAction => ({ ...body, cause }) as unknown as DispatchAction;

/** A scatter's two axes of numbers, drawn straight. */
const NUMBERS = { x: { kind: 'numbers' }, y: { kind: 'numbers' } } as const;

const VIEWS: Readonly<Record<string, ViewOnScreen>> = {
  scatter: { locate: locatePort(), element: '[data-view-chart="scatter"]', shows: { x: 'price', y: 'weight' } },
  bars: { locate: locatePort(), element: '#bars', shows: { x: 'region' } },
  residues: { locate: locatePort(), element: '#residues', shows: { x: 'resnum' }, bands: ['x'] },
  stock: { locate: locatePort(), element: '#stock', shows: { x: 'inStock' }, bands: ['x'] },
  table: { locate: locatePort(), element: '#table', shows: {}, rowField: 'id' },
  heat: { locate: locatePort(), element: '#heat', shows: { x: 'price', y: 'category' }, bands: ['y'] },
  grid: { locate: locatePort(), element: '#grid', shows: { x: 'shop', y: 'region' }, bands: ['x', 'y'] },
  map: { locate: locatePort(), element: '#map', shows: {}, categoryField: 'state' },
  net: { locate: locatePort(), element: '#net', shows: {}, rowField: 'name' },
  ties: { locate: locatePort(), element: '#net', shows: {}, rowField: 'tie', nodes: { viewId: 'net', field: 'name' } },
  roads: { locate: locatePort(), element: '#map', shows: {}, nodes: { viewId: 'map', field: 'state' } },
  lost: { locate: locatePort(), element: '#net', shows: {}, nodes: { viewId: 'gone', field: 'name' } },
  wrong: { locate: locatePort(), element: '#net', shows: {}, nodes: { viewId: 'net', field: 'title' } },
  dots: { locate: locatePort(), element: '#dots', shows: { x: 'price', y: 'weight' }, colorField: 'team' },
  plot: { locate: locatePort(), element: '#plot', shows: { x: 'price', y: 'weight' }, zooms: NUMBERS },
  zoomed: { locate: locatePort(), element: '#zoomed', shows: { x: 'price', y: 'weight' }, zooms: NUMBERS, window: { x: [10, 20], y: [1, 2] } },
  trend: { locate: locatePort(), element: '[data-view-chart="trend"]', shows: { x: 'day', y: 'amount' }, zooms: { x: { kind: 'dates' } }, window: { x: ['2024-01-01', '2024-02-01'] } },
  half: { locate: locatePort(), element: '#half', shows: { y: 'weight' }, zooms: NUMBERS },
  logs: { locate: locatePort(), element: '#logs', shows: { x: 'price', y: 'weight' }, zooms: { x: { kind: 'numbers', transform: 'log' }, y: { kind: 'numbers', transform: 'linear' } } },
};
const views = (id: string): ViewOnScreen | undefined => VIEWS[id];

const onChart = (view: string, question: LocateQuestion, gesture: 'press' | 'drag'): PlacementAnswer => ({
  placed: true,
  placement: { target: { on: 'chart', locate: VIEWS[view]!.locate, question, element: VIEWS[view]!.element }, gesture },
});
const press = (selector: string, name: string): PlacementAnswer => ({ placed: true, placement: { target: { on: 'element', selector, name }, gesture: 'press' } });
const chip = (view: string): PlacementAnswer => press(`[data-vzf="selection-chips"] [data-view="${view}"] [data-vzf="selection-clear"]`, `the clear button for the selection on "${view}"`);
const cell = (x: LocateValue | readonly [LocateValue, LocateValue], y: LocateValue | readonly [LocateValue, LocateValue], xField: string, yField: string): LocateQuestion => ({ kind: 'mark', mark: { by: 'cell', x, y, xField, yField } });
/** The press on a node, as a pick of it on the view that draws it, with the words that say which walk. */
const node = (view: string, id: string): PlacementAnswer => onChart(view, { kind: 'mark', mark: { by: 'row', id } }, 'press');
const asks = (answer: PlacementAnswer, words: string): PlacementAnswer => {
  if (!answer.placed) throw new Error('expected a place');
  return { placed: true, placement: { ...answer.placement, words } };
};
const walk = (viewId: string, seed: unknown, asked?: object): DispatchAction => act({ verb: 'select', viewId, field: 'source', seed, ...(asked && { walk: asked }) });
const none = (reason: NoPlacementReason, because: string): PlacementAnswer => ({ placed: false, reason, words: `No placement: ${because}.` });
/** A window the chart's axis refuses to draw: no drag is offered, and the reason is the chart's own. */
const refused = (view: string, channel: 'x' | 'y', why: string): PlacementAnswer => none('no-place-known', `view "${view}" draws no window on ${channel} between these bounds, because ${why}; it shows its whole range, so there is no place to drag`);

const CASES: readonly (readonly [string, RecordedAct, PlacementAnswer])[] = [
  // a range selection on a channel: dragged across, on the channel that shows its field now, with the field
  ['a range on x', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: [10, 20] }), onChart('scatter', { kind: 'range', channel: 'x', from: 10, to: 20, field: 'price' }, 'drag')],
  ['a range on y', act({ verb: 'filter', viewId: 'scatter', field: 'weight', range: [1, 2] }), onChart('scatter', { kind: 'range', channel: 'y', from: 1, to: 2, field: 'weight' }, 'drag')],
  ['a range of dates', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: ['2024-01-01', '2024-02-01'] }), onChart('scatter', { kind: 'range', channel: 'x', from: '2024-01-01', to: '2024-02-01', field: 'price' }, 'drag')],
  ['a range that leaves its high end out: dragged from 20 to 30', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: [20, { exclusive: 30 }] }), onChart('scatter', { kind: 'range', channel: 'x', from: 20, to: 30, field: 'price' }, 'drag')],
  ['a range that leaves both ends out, dates', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: [{ exclusive: '2024-01-01' }, { exclusive: '2024-02-01' }] }), onChart('scatter', { kind: 'range', channel: 'x', from: '2024-01-01', to: '2024-02-01', field: 'price' }, 'drag')],
  ['a left-out end with no other end is still open', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: [{ exclusive: 150 }, null] }), none('open-range', 'the range on "price" is open at one end, so it has no second edge to drag to')],
  ['a range open at one end', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: [150, null] }), none('open-range', 'the range on "price" is open at one end, so it has no second edge to drag to')],
  ['a range open at the other end', act({ verb: 'filter', viewId: 'scatter', field: 'price', range: [null, 150] }), none('open-range', 'the range on "price" is open at one end, so it has no second edge to drag to')],
  ['a range on a field the view no longer shows', act({ verb: 'filter', viewId: 'scatter', field: 'age', range: [1, 2] }), none('field-not-shown', 'view "scatter" shows "age" on no channel now, so the act has no true place there')],
  ['a range on a view not on screen', act({ verb: 'filter', viewId: 'gone', field: 'price', range: [1, 2] }), none('unknown-view', 'no view "gone" is on screen')],
  ['a range cleared', act({ verb: 'filter', viewId: 'gone', field: 'price', range: null }), chip('gone')],
  // a pick of a mark or a row: pressed
  ['a pick of a row, by its id field', act({ verb: 'select', viewId: 'table', field: 'id', value: 7 }), onChart('table', { kind: 'mark', mark: { by: 'row', id: '7' } }, 'press')],
  // the one reading of a row id (`rowIdText`): an integer is its plain decimal, minus zero is the row 0
  ['a pick of a row by a negative integer', act({ verb: 'select', viewId: 'table', field: 'id', value: -7 }), onChart('table', { kind: 'mark', mark: { by: 'row', id: '-7' } }, 'press')],
  ['a pick of a row by minus zero', act({ verb: 'select', viewId: 'table', field: 'id', value: -0 }), onChart('table', { kind: 'mark', mark: { by: 'row', id: '0' } }, 'press')],
  ['a pick of a row by the largest whole number a number holds exactly', act({ verb: 'select', viewId: 'table', field: 'id', value: Number.MAX_SAFE_INTEGER }), onChart('table', { kind: 'mark', mark: { by: 'row', id: '9007199254740991' } }, 'press')],
  ['a pick of a row by a bigint', act({ verb: 'select', viewId: 'table', field: 'id', value: 9007199254740993n as unknown as number }), onChart('table', { kind: 'mark', mark: { by: 'row', id: '9007199254740993' } }, 'press')],
  ['a pick of a row by a number past 2^53 - 1', act({ verb: 'select', viewId: 'table', field: 'id', value: 9007199254740992 }), none('not-a-value', 'the value picked on "id", 9007199254740992, is a number past 9007199254740991 from zero, which may be two row ids made one, so it names no row a chart can place')],
  ['a pick of a row by 1e21', act({ verb: 'select', viewId: 'table', field: 'id', value: 1e21 }), none('not-a-value', 'the value picked on "id", 1e+21, is a number past 9007199254740991 from zero, which may be two row ids made one, so it names no row a chart can place')],
  ['a pick of a row by a number that is not finite', act({ verb: 'select', viewId: 'table', field: 'id', value: Number.NaN }), none('not-a-value', 'the value picked on "id" is not a number or a text, so no chart places it')],
  ['a pick of a bar, by its category and field', act({ verb: 'select', viewId: 'bars', field: 'region', value: 'East' }), onChart('bars', { kind: 'mark', mark: { by: 'category', category: 'East', field: 'region' } }, 'press')],
  ['a pick of a number on a band: the category the band draws it under, with its field', act({ verb: 'select', viewId: 'residues', field: 'resnum', value: 2 }), onChart('residues', { kind: 'mark', mark: { by: 'category', category: '2', field: 'resnum' } }, 'press')],
  ['one number in a match on a band', act({ verb: 'select', viewId: 'residues', field: 'resnum', values: [31.5] }), onChart('residues', { kind: 'mark', mark: { by: 'category', category: '31.5', field: 'resnum' } }, 'press')],
  ['a text on a band', act({ verb: 'select', viewId: 'residues', field: 'resnum', value: '7' }), onChart('residues', { kind: 'mark', mark: { by: 'category', category: '7', field: 'resnum' } }, 'press')],
  // on a band the band's own slot rule names every value: what the chart draws a cell under is what it is asked by
  ['true on a band', act({ verb: 'select', viewId: 'stock', field: 'inStock', value: true }), onChart('stock', { kind: 'mark', mark: { by: 'category', category: 'true', field: 'inStock' } }, 'press')],
  ['false on a band', act({ verb: 'select', viewId: 'stock', field: 'inStock', value: false }), onChart('stock', { kind: 'mark', mark: { by: 'category', category: 'false', field: 'inStock' } }, 'press')],
  ['a numeric text on a band', act({ verb: 'select', viewId: 'residues', field: 'resnum', value: '2' }), onChart('residues', { kind: 'mark', mark: { by: 'category', category: '2', field: 'resnum' } }, 'press')],
  ['a number that is not finite on a band: the slot the band draws it under', act({ verb: 'select', viewId: 'residues', field: 'resnum', value: Number.POSITIVE_INFINITY }), onChart('residues', { kind: 'mark', mark: { by: 'category', category: 'Infinity', field: 'resnum' } }, 'press')],
  // null: `value: null` is the act's own word for a clear (the chip), so it never reaches the band; a match of [null] is
  // the null cell, which a band draws under the slot "null"
  ['null as a pick on a band: a clear', act({ verb: 'select', viewId: 'stock', field: 'inStock', value: null }), chip('stock')],
  ['null as the one value of a match on a band: the slot a null cell is drawn under', act({ verb: 'select', viewId: 'stock', field: 'inStock', values: [null] }), onChart('stock', { kind: 'mark', mark: { by: 'category', category: 'null', field: 'inStock' } }, 'press')],
  ['a pick of a number on a channel', act({ verb: 'select', viewId: 'scatter', field: 'price', value: 12 }), onChart('scatter', { kind: 'value', channel: 'x', value: 12, field: 'price' }, 'press')],
  ['a pick of one value in a match', act({ verb: 'select', viewId: 'bars', field: 'region', values: ['West'] }), onChart('bars', { kind: 'mark', mark: { by: 'category', category: 'West', field: 'region' } }, 'press')],
  ['a pick of several values', act({ verb: 'select', viewId: 'bars', field: 'region', values: ['West', 'East', 'North'] }), none('many-values', 'the pick names 3 values, so it has no one place to press')],
  ['a pick of no value', act({ verb: 'select', viewId: 'bars', field: 'region', values: [] }), none('many-values', 'the pick names 0 values, so it has no one place to press')],
  ['a pick of all but some', act({ verb: 'select', viewId: 'bars', field: 'region', values: ['West'], exclude: true }), none('many-values', 'the pick names all values but some, so it has no one place to press')],
  ['a pick that is not a number or a text', act({ verb: 'select', viewId: 'scatter', field: 'price', value: true }), none('not-a-value', 'the value picked on "price" is not a number or a text, so no chart places it')],
  ['a pick of a number that is not finite', act({ verb: 'select', viewId: 'scatter', field: 'price', value: Number.NaN }), none('not-a-value', 'the value picked on "price" is not a number or a text, so no chart places it')],
  ['a pick of a row id that is an object', act({ verb: 'select', viewId: 'table', field: 'id', value: { id: 1 } }), none('not-a-value', 'the value picked on "id" is not a number or a text, so no chart places it')],
  ['a pick on a field the view does not show', act({ verb: 'select', viewId: 'bars', field: 'shop', value: 'A' }), none('field-not-shown', 'view "bars" shows "shop" on no channel now, so the act has no true place there')],
  ['a pick on a view not on screen', act({ verb: 'select', viewId: 'gone', field: 'id', value: 1 }), none('unknown-view', 'no view "gone" is on screen')],
  // a region and a node: pressed, by the field the chart names its marks by
  ['a pick of a region, by the field the map names them by', act({ verb: 'select', viewId: 'map', field: 'state', value: 'Ohio' }), onChart('map', { kind: 'mark', mark: { by: 'category', category: 'Ohio', field: 'state' } }, 'press')],
  ['a region named by a number: the name the map draws it under', act({ verb: 'select', viewId: 'map', field: 'state', values: [39] }), onChart('map', { kind: 'mark', mark: { by: 'category', category: '39', field: 'state' } }, 'press')],
  // a group of a scatter's colour: pressed on its legend entry, by the name the legend gives it, with its field
  ['a pick of a colour group: its legend entry', act({ verb: 'select', viewId: 'dots', field: 'team', value: 'East' }), onChart('dots', { kind: 'mark', mark: { by: 'category', category: 'East', field: 'team' } }, 'press')],
  ['a colour group named by a number: the name the legend gives it', act({ verb: 'select', viewId: 'dots', field: 'team', value: 7 }), onChart('dots', { kind: 'mark', mark: { by: 'category', category: '7', field: 'team' } }, 'press')],
  ['true as a colour group', act({ verb: 'select', viewId: 'dots', field: 'team', value: true }), onChart('dots', { kind: 'mark', mark: { by: 'category', category: 'true', field: 'team' } }, 'press')],
  ['one colour group in a match', act({ verb: 'select', viewId: 'dots', field: 'team', values: ['West'] }), onChart('dots', { kind: 'mark', mark: { by: 'category', category: 'West', field: 'team' } }, 'press')],
  ['several colour groups', act({ verb: 'select', viewId: 'dots', field: 'team', values: ['West', 'East'] }), none('many-values', 'the pick names 2 values, so it has no one place to press')],
  ['a number on the same scatter\'s x is still a value on its axis', act({ verb: 'select', viewId: 'dots', field: 'price', value: 12 }), onChart('dots', { kind: 'value', channel: 'x', value: 12, field: 'price' }, 'press')],
  ['a colour group cleared', act({ verb: 'select', viewId: 'dots', field: 'team', value: null }), chip('dots')],
  ['a pick of a node, by its key', act({ verb: 'select', viewId: 'net', field: 'name', value: 'n1' }), onChart('net', { kind: 'mark', mark: { by: 'row', id: 'n1' } }, 'press')],
  // a cell: a value on either side is the drawn cell a press acts on; two closed ranges are the box a drag draws
  ['a heatmap cell as the chart records it: its bucket, the top edge left out, by its row', act({ verb: 'select', viewId: 'heat', fields: ['price', 'category'], values: [[0, { exclusive: 50 }], 'Formal'] }), onChart('heat', cell([0, 50], 'Formal', 'price', 'category'), 'press')],
  ['the last bucket keeps its top edge', act({ verb: 'select', viewId: 'heat', fields: ['price', 'category'], values: [[50, 100], 'Formal'] }), onChart('heat', cell([50, 100], 'Formal', 'price', 'category'), 'press')],
  ['a cell recorded with its fields the other way round: each side on the channel that shows it', act({ verb: 'select', viewId: 'heat', fields: ['category', 'price'], values: ['Casual', [0, { exclusive: 50 }]] }), onChart('heat', cell([0, 50], 'Casual', 'price', 'category'), 'press')],
  ['a bucket of dates', act({ verb: 'select', viewId: 'heat', fields: ['price', 'category'], values: [['2024-01-01', { exclusive: '2024-02-01' }], 'A'] }), onChart('heat', cell(['2024-01-01', '2024-02-01'], 'A', 'price', 'category'), 'press')],
  ['a number on the band of rows: the row the band draws it under', act({ verb: 'select', viewId: 'heat', fields: ['price', 'category'], values: [[0, 10], 63] }), onChart('heat', cell([0, 10], '63', 'price', 'category'), 'press')],
  ['true on the band of rows', act({ verb: 'select', viewId: 'heat', fields: ['price', 'category'], values: [[0, 10], true] }), onChart('heat', cell([0, 10], 'true', 'price', 'category'), 'press')],
  ['two categories, one on each band', act({ verb: 'select', viewId: 'grid', fields: ['shop', 'region'], values: ['A', 'East'] }), onChart('grid', cell('A', 'East', 'shop', 'region'), 'press')],
  ['two numbers, one on each channel', act({ verb: 'select', viewId: 'scatter', fields: ['price', 'weight'], values: [3, 9] }), onChart('scatter', cell(3, 9, 'price', 'weight'), 'press')],
  ['two closed ranges: dragged across the box, each with its field', act({ verb: 'select', viewId: 'scatter', fields: ['price', 'weight'], values: [[1, 2], [3, 4]] }), onChart('scatter', { kind: 'box', x: [1, 2], y: [3, 4], xField: 'price', yField: 'weight' }, 'drag')],
  ['two closed ranges recorded y first, ends left out', act({ verb: 'select', viewId: 'scatter', fields: ['weight', 'price'], values: [[{ exclusive: 3 }, 4], [1, { exclusive: 2 }]] }), onChart('scatter', { kind: 'box', x: [1, 2], y: [3, 4], xField: 'price', yField: 'weight' }, 'drag')],
  ['a cell whose range is open at one end', act({ verb: 'select', viewId: 'scatter', fields: ['price', 'weight'], values: [[1, null], [3, 4]] }), none('open-range', 'the range on "price" is open at one end, so it has no second edge to drag to')],
  ['a heatmap cell open below', act({ verb: 'select', viewId: 'heat', fields: ['price', 'category'], values: [[null, { exclusive: 50 }], 'Formal'] }), none('open-range', 'the range on "price" is open at one end, so it has no second edge to drag to')],
  ['a cell on a field the view does not show', act({ verb: 'select', viewId: 'heat', fields: ['age', 'category'], values: [[0, 1], 'Formal'] }), none('field-not-shown', 'view "heat" shows "age" on no channel now, so the act has no true place there')],
  ['a cell whose second field is not shown', act({ verb: 'select', viewId: 'heat', fields: ['price', 'shop'], values: [[0, 1], 'A'] }), none('field-not-shown', 'view "heat" shows "shop" on no channel now, so the act has no true place there')],
  ['a cell on a view not on screen', act({ verb: 'select', viewId: 'gone', fields: ['a', 'b'], values: [1, 'x'] }), none('unknown-view', 'no view "gone" is on screen')],
  ['a cell side that is not a number or a text', act({ verb: 'select', viewId: 'scatter', fields: ['price', 'weight'], values: [[1, 2], true] }), none('not-a-value', 'the value picked on "weight" is not a number or a text, so no chart places it')],
  ['a null cell side on a number channel', act({ verb: 'select', viewId: 'scatter', fields: ['price', 'weight'], values: [null, 3] }), none('not-a-value', 'the value picked on "price" is not a number or a text, so no chart places it')],
  ['a cell on one field twice', act({ verb: 'select', viewId: 'scatter', fields: ['price', 'price'], values: [[1, 2], 3] }), none('no-place-known', 'the library knows no place on screen where a cell on "price" twice is made')],
  // a clear: the remove button on the view's chip, whatever form the selection took
  ['a point cleared', act({ verb: 'select', viewId: 'bars', field: 'region', value: null }), chip('bars')],
  ['a match cleared', act({ verb: 'select', viewId: 'bars', field: 'region', values: null }), chip('bars')],
  ['a cell cleared', act({ verb: 'select', viewId: 'heat', fields: ['a', 'b'], values: null }), chip('heat')],
  ['a walk cleared', act({ verb: 'select', viewId: 'net', field: 'source', seed: null }), chip('net')],
  // a move back or forward, and a bookmark: the desk controls' hooks, each with a name a person reads
  ['a step back', { step: 'back' }, press('[data-step="back"]', 'the step back button')],
  ['a step forward', { step: 'forward' }, press('[data-step="forward"]', 'the step forward button')],
  ['a bookmark', act({ verb: 'bookmark', label: 'here' }), press('[data-vzf="bookmark-open"]', 'the bookmark button')],
  // a move to one commit: its chip on the commit rail
  ['a move to a commit', { seek: 'c-7' }, press('[data-commit="c-7"]', 'step "c-7"')],
  // the arrangement's notes: a preset by its option, the focused view by its thumbnail; any other note has no place
  ['an arrangement preset', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus' }), press('[data-preset-option="focus"]', 'the "focus" layout button')],
  ['an arrangement focus', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 'scatter' }), press('[data-chart="scatter"] [data-vzf="focus-thumb"]', 'the thumbnail of view "scatter"')],
  ['an arrangement order', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'order', value: 'a,b' }), none('no-place-known', 'the library knows no place on screen where an order note of the arrangement is made')],
  ['an arrangement preset with no value', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset' }), none('no-place-known', 'the library knows no place on screen where a preset note of the arrangement is made')],
  ['an arrangement focus on a value that is not a text', act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 3 }), none('no-place-known', 'the library knows no place on screen where a focus note of the arrangement is made')],
  ['an arrangement note with no field', act({ verb: 'navigate', viewId: 'layout:dashboard' }), none('no-place-known', 'the library knows no place on screen where a layout note of the arrangement is made')],
  ['a navigate act on another view', act({ verb: 'navigate', viewId: 'layout:other', field: 'focus', value: 'scatter' }), none('no-place-known', 'the library knows no place on screen where a navigate act is made')],
  // a view's window: dragged along the channel between its bounds, as a range is; across the box when it names both
  ['a window on x', act({ verb: 'navigate', viewId: 'plot', window: { x: [10, 20] } }), onChart('plot', { kind: 'range', channel: 'x', from: 10, to: 20, field: 'price' }, 'drag')],
  ['a window on y', act({ verb: 'navigate', viewId: 'plot', window: { y: [1, 2] } }), onChart('plot', { kind: 'range', channel: 'y', from: 1, to: 2, field: 'weight' }, 'drag')],
  ['a window of dates on a line', act({ verb: 'navigate', viewId: 'trend', window: { x: ['2024-03-01', '2024-04-01'] } }), onChart('trend', { kind: 'range', channel: 'x', from: '2024-03-01', to: '2024-04-01', field: 'day' }, 'drag')],
  ['a window on both channels: the box', act({ verb: 'navigate', viewId: 'plot', window: { y: [1, 2], x: [10, 20] } }), onChart('plot', { kind: 'box', x: [10, 20], y: [1, 2], xField: 'price', yField: 'weight' }, 'drag')],
  ['a window on x that leaves the y window as it is', act({ verb: 'navigate', viewId: 'zoomed', window: { x: [12, 18] } }), onChart('zoomed', { kind: 'range', channel: 'x', from: 12, to: 18, field: 'price' }, 'drag')],
  ['a window on x with a reset of a y that holds none', act({ verb: 'navigate', viewId: 'plot', window: { x: [10, 20], y: null } }), onChart('plot', { kind: 'range', channel: 'x', from: 10, to: 20, field: 'price' }, 'drag')],
  ['a window on x with a reset of the y window shown', act({ verb: 'navigate', viewId: 'zoomed', window: { x: [12, 18], y: null } }), none('no-place-known', 'the act sets a window on x and resets the one on y, and no one gesture does both')],
  ['a window on a channel the chart draws none on (a line\'s y)', act({ verb: 'navigate', viewId: 'trend', window: { y: [1, 2] } }), none('no-place-known', 'the library knows no place on screen where a window on y of view "trend" is made')],
  ['a window on a view whose chart draws none (a bar)', act({ verb: 'navigate', viewId: 'bars', window: { x: [0, 1] } }), none('no-place-known', 'the library knows no place on screen where a window on x of view "bars" is made')],
  ['a window on a channel that shows no column', act({ verb: 'navigate', viewId: 'half', window: { x: [0, 1] } }), none('field-not-shown', 'view "half" shows no column on x now, so a window there has no true place')],
  ['a window whose low bound is not a number', act({ verb: 'navigate', viewId: 'plot', window: { x: [Number.NaN, 2] } }), none('not-a-value', 'a bound of the x window is not a number or a text, so no chart places it')],
  ['a window whose high bound is not finite', act({ verb: 'navigate', viewId: 'plot', window: { y: [1, Number.POSITIVE_INFINITY] } }), none('not-a-value', 'a bound of the y window is not a number or a text, so no chart places it')],
  ['a window on a view not on screen', act({ verb: 'navigate', viewId: 'gone', window: { x: [1, 2] } }), none('unknown-view', 'no view "gone" is on screen')],
  // bounds the chart's axis refuses to draw: it would show its whole range, so no drag is offered, and the reason is the chart's own
  ['a window whose bounds run high to low', act({ verb: 'navigate', viewId: 'plot', window: { x: [20, 10] } }), refused('plot', 'x', 'the two bounds do not run low to high')],
  ['a window with no length', act({ verb: 'navigate', viewId: 'plot', window: { y: [5, 5] } }), refused('plot', 'y', 'the two bounds do not run low to high')],
  ['a window of dates on an axis of numbers', act({ verb: 'navigate', viewId: 'plot', window: { x: ['2024-01-01', '2024-02-01'] } }), refused('plot', 'x', 'its axis places numbers, and the two bounds are not both numbers')],
  ['a window with one number and one text on an axis of numbers', act({ verb: 'navigate', viewId: 'plot', window: { x: [1, '2'] } }), refused('plot', 'x', 'its axis places numbers, and the two bounds are not both numbers')],
  ['a window of numbers on an axis of dates', act({ verb: 'navigate', viewId: 'trend', window: { x: [1, 2] } }), refused('trend', 'x', 'its axis places dates, and the two bounds are not both dates')],
  ['a window of texts that are not dates', act({ verb: 'navigate', viewId: 'trend', window: { x: ['soon', 'later'] } }), refused('trend', 'x', 'its axis places dates, and the two bounds are not both dates')],
  ['a window of dates that run late to early', act({ verb: 'navigate', viewId: 'trend', window: { x: ['2024-04-01', '2024-03-01'] } }), refused('trend', 'x', 'the two bounds do not run low to high')],
  ['a window from zero on a logarithmic axis', act({ verb: 'navigate', viewId: 'logs', window: { x: [0, 10] } }), refused('logs', 'x', 'a logarithmic axis has no place for a low end at or below zero')],
  ['a window from below zero on a logarithmic axis', act({ verb: 'navigate', viewId: 'logs', window: { x: [-5, 10] } }), refused('logs', 'x', 'a logarithmic axis has no place for a low end at or below zero')],
  ['a window above zero on a logarithmic axis', act({ verb: 'navigate', viewId: 'logs', window: { x: [0.5, 10] } }), onChart('logs', { kind: 'range', channel: 'x', from: 0.5, to: 10, field: 'price' }, 'drag')],
  ['a window from zero on the straight axis beside a logarithmic one', act({ verb: 'navigate', viewId: 'logs', window: { y: [0, 10] } }), onChart('logs', { kind: 'range', channel: 'y', from: 0, to: 10, field: 'weight' }, 'drag')],
  ['a box one side of which the chart refuses', act({ verb: 'navigate', viewId: 'plot', window: { x: [10, 20], y: [2, 1] } }), refused('plot', 'y', 'the two bounds do not run low to high')],
  ['a window that names no channel', act({ verb: 'navigate', viewId: 'plot', window: {} }), none('no-place-known', 'the library knows no place on screen where a navigate act is made')],
  // a reset: the chart's reset control, drawn only while the view shows a window, and it shows the whole range on every channel
  ['a reset of both channels of a view that shows a window', act({ verb: 'navigate', viewId: 'zoomed', window: { x: null, y: null } }), press('#zoomed [data-vzf="window-reset"]', 'the reset button of view "zoomed"')],
  ['a reset of the one channel a line shows a window on', act({ verb: 'navigate', viewId: 'trend', window: { x: null } }), press('[data-view-chart="trend"] [data-vzf="window-reset"]', 'the reset button of view "trend"')],
  ['a reset of x that leaves the y window in place', act({ verb: 'navigate', viewId: 'zoomed', window: { x: null } }), none('no-place-known', 'the reset control of view "zoomed" shows the whole range on every channel, and this act leaves the y window in place')],
  ['a reset of y that leaves the x window in place', act({ verb: 'navigate', viewId: 'zoomed', window: { y: null } }), none('no-place-known', 'the reset control of view "zoomed" shows the whole range on every channel, and this act leaves the x window in place')],
  ['a reset of a view that shows no window: no reset control is drawn', act({ verb: 'navigate', viewId: 'plot', window: { x: null, y: null } }), none('no-place-known', 'view "plot" shows no window now, so it draws no reset control to press')],
  ['a reset of a view whose chart draws no window', act({ verb: 'navigate', viewId: 'bars', window: { x: null } }), none('no-place-known', 'view "bars" shows no window now, so it draws no reset control to press')],
  ['a reset on a view not on screen', act({ verb: 'navigate', viewId: 'gone', window: { x: null } }), none('unknown-view', 'no view "gone" is on screen')],
  // a look: pointed at where a pick of the mark is pressed, with its own words; its misses are the pick's
  ['a look at a bar', { look: { viewId: 'bars', field: 'region', value: 'East' } }, { placed: true, placement: { ...(onChart('bars', { kind: 'mark', mark: { by: 'category', category: 'East', field: 'region' } }, 'press') as { placement: object }).placement, gesture: 'point', words: 'pointing at "East" on "region"' } } as PlacementAnswer],
  ['a look at a row by a number', { look: { viewId: 'table', field: 'id', value: 7 } }, { placed: true, placement: { ...(onChart('table', { kind: 'mark', mark: { by: 'row', id: '7' } }, 'press') as { placement: object }).placement, gesture: 'point', words: 'pointing at 7 on "id"' } } as PlacementAnswer],
  ['a look on a view not on screen', { look: { viewId: 'gone', field: 'region', value: 'East' } }, none('unknown-view', 'no view "gone" is on screen')],
  ['a look at a row by a value no chart places', { look: { viewId: 'table', field: 'id', value: true } }, none('not-a-value', 'the value picked on "id" is not a number or a text, so no chart places it')],
  // a walk: recorded on the edges, pressed on a node of the view that draws the nodes; a path on the node it goes to
  ['a walk of one hop', walk('ties', 'n1'), asks(node('net', 'n1'), 'Ask for the neighbourhood of "n1".')],
  ['a walk of two hops', walk('ties', 'n1', { derivation: 'ego', hops: 2 }), asks(node('net', 'n1'), 'Ask for the neighbourhood of "n1" two hops out.')],
  ['a walk to all it is joined to', walk('ties', 'n1', { derivation: 'component' }), asks(node('net', 'n1'), 'Ask for everything "n1" connects to.')],
  ['a walk to all that led to it, on a number key', walk('ties', 7, { derivation: 'upstream' }), asks(node('net', '7'), 'Ask for everything that leads to 7.')],
  ['a walk to all it leads to', walk('ties', 'n1', { derivation: 'downstream' }), asks(node('net', 'n1'), 'Ask for everything "n1" leads to.')],
  ['a path', walk('ties', 'n1', { derivation: 'path', to: 9 }), asks(node('net', '9'), 'Ask for the path from "n1" to 9.')],
  ['a path to where it starts', walk('ties', 'n1', { derivation: 'path', to: 'n1' }), asks(node('net', 'n1'), 'Ask for the path from "n1" to "n1".')],
  ['a walk of a later version', walk('ties', 'n1', { derivation: 'cycle' }), asks(node('net', 'n1'), 'Ask for a walk from "n1".')],
  ['a walk between the regions of a map', walk('roads', 'Ohio'), asks(onChart('map', { kind: 'mark', mark: { by: 'category', category: 'Ohio', field: 'state' } }, 'press'), 'Ask for the neighbourhood of "Ohio".')],
  ['a walk whose nodes are not on screen', walk('lost', 'n1'), none('unknown-view', 'no view "gone" is on screen')],
  ['a walk whose nodes are named by a field not shown', walk('wrong', 'n1'), none('field-not-shown', 'view "net" shows "title" on no channel now, so the act has no true place there')],
  ['a walk from a value that names no node', walk('ties', true), none('not-a-value', 'the value picked on "name" is not a number or a text, so no chart places it')],
  ['a path from a value that names no node', walk('ties', { a: 1 }, { derivation: 'path', to: 'n1' }), none('not-a-value', 'the value picked on "name" is not a number or a text, so no chart places it')],
  ['a path that names no end', walk('ties', 'n1', { derivation: 'path' }), none('not-a-value', 'the value picked on "name" is not a number or a text, so no chart places it')],
  // the acts the library knows no place for
  ['a walk on a view that does not say where its nodes are', walk('net', 'n1'), none('no-place-known', 'the library knows no place on screen where a walk from a node is made')],
  ['a walk on a view not on screen', walk('gone', 'n1'), none('no-place-known', 'the library knows no place on screen where a walk from a node is made')],
  // a clear of several selections in one act: the chips' clear-all button for every one; a list of one is that chip
  ['a clear of every selection', act({ verb: 'select', viewId: 'selections:clear', clear: 'all' }), press('[data-vzf="selection-chips"] [data-vzf="selection-clear-all"]', 'the clear all button')],
  ['a clear of the selection on one named view', act({ verb: 'select', viewId: 'selections:clear', clear: ['scatter'] }), chip('scatter')],
  // the chips' clear-all lands one clear naming each view they show: the act an agent's clear-all shows
  ['a clear of the selections on named views', act({ verb: 'select', viewId: 'selections:clear', clear: ['scatter', 'bar'] }), press('[data-vzf="selection-chips"] [data-vzf="selection-clear-all"]', 'the clear all button')],
  // the article by the written rule: "an" before a vowel letter
  ...([['annotate', 'an'], ['link', 'a'], ['describe', 'a'], ['navigate', 'a'], ['analyze', 'an'], ['fork', 'a'], ['reencode', 'a'], ['Edit', 'an']] as const).map(([verb, article]) => [`${article} ${verb} act`, act({ verb, viewId: 'scatter' }), none('no-place-known', `the library knows no place on screen where ${article} ${verb} act is made`)] as const),
];

describe('placementOf', () => {
  it.each(CASES)('%s', (_, recorded, expected) => {
    expect(placementOf(recorded, views)).toEqual(expected);
  });

  it('every reason has a row', () => {
    const seen = new Set(CASES.map(([, , answer]) => (answer.placed ? undefined : answer.reason)).filter((r) => r !== undefined));
    expect([...seen].sort()).toEqual([...NO_PLACEMENT_REASONS].sort());
  });

  it('every placement that names a channel or a category carries the field the act was on', () => {
    for (const [name, , answer] of CASES) {
      if (!answer.placed || answer.placement.target.on !== 'chart') continue;
      const { question } = answer.placement.target;
      if (question.kind === 'value' || question.kind === 'range') expect(question.field, name).toBeDefined();
      if (question.kind === 'mark' && question.mark.by === 'category') expect(question.mark.field, name).toBeDefined();
      if (question.kind === 'box' || (question.kind === 'mark' && question.mark.by === 'cell')) {
        const named = question.kind === 'box' ? question : (question.mark as Extract<typeof question.mark, { readonly by: 'cell' }>);
        expect([named.xField, named.yField], name).toEqual([expect.any(String), expect.any(String)]);
      }
    }
  });

  it('outside text in a sentence is quoted by the library\'s one rule', () => {
    expect(placementOf(act({ verb: 'filter', viewId: 'v‮', field: 'p', range: [1, 2] }), views)).toMatchObject({ words: 'No placement: no view "v\\u202e" is on screen.' });
  });
});

describe('a view id in a selector', () => {
  // the oracle is the page's own selector engine: the chip whose data-view is the id, and no other, is found
  it.each(['plain', 'a"b', 'back\\slash', 'line\nbreak', 'tab\tand\u007f', 'nul\u0000', '] [x="y"'])('%j finds its own chip', (id) => {
    document.body.innerHTML = '<div data-vzf="selection-chips"><span data-view="decoy"><button data-vzf="selection-clear"></button></span><span><button data-vzf="selection-clear"></button></span></div>';
    const chip = document.body.querySelectorAll('span')[1]!;
    // NUL cannot stand in an attribute (the parser writes U+FFFD), so the chip holds what the page would hold
    chip.setAttribute('data-view', id.replace('\u0000', '�'));
    const answer = placementOf(act({ verb: 'select', viewId: id, field: 'f', value: null }), views);
    if (!answer.placed || answer.placement.target.on !== 'element') throw new Error('expected a control');
    expect(document.querySelector(answer.placement.target.selector)).toBe(chip.querySelector('button'));
    document.body.innerHTML = '';
  });

  it('is quoted with escapes', () => {
    expect(cssString('a"b\\c\nd')).toBe('"a\\"b\\\\c\\a d"');
    expect(cssString('\u0000')).toBe('"\\fffd "');
  });
});
