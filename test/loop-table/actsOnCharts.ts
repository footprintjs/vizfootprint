/**
 * ROWS MADE WITH A HAND ON A CHART: picking marks, the gestures a chart keeps to itself, the
 * arrangement of the desk, and one drag under each kind of link.
 */
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { ExportRows, sessionSheetData } from '../../ui/src/index.js';
import { arrangementToLayoutValue, sheetLayoutViewId } from '../../ui/src/sheet/arrangement.js';
import { agentDrag, bar, dispatch, dragSizes, linked, need, onChart, openNetwork, pickSouth, said, twoSteps } from './hand.js';
import type { Performance } from './measure.js';
import { settle } from './screen.js';
import { WINDOW_SETTLE_MS } from '../../ui/src/charts/window/index.js';
import { DEFINITION, TABLE, openWorld } from './world.js';

/** Where a drag of 20 to 40 on `sizes` is said: the chip of the selection it made. */
const DRAG_SHOWS = { 'selection chips': ['"sizes"', '[20,40]'] };

/** The range the person's drag emitted, kept so the agent's call can name the same one. */
let dragged: unknown = null;

const scatter = (el: HTMLElement): Element => need(el.querySelector('svg.vzf-scatter'), 'scatter');

/** The window one `+` leaves on `sizes`: the middle half of each axis's whole range. */
const ZOOMED = { x: [12.175, 24.825], y: [4.45, 5.55] } as const;
const ZOOMED_X = JSON.stringify(ZOOMED.x);

export const CHART_ACTS: Readonly<Record<string, Performance>> = {
  // ── picking marks ──
  'select': {
    person: async (_w, s) => void (await onChart(s, 'regions', (el) => fireEvent.click(bar(el, 'South')))),
    givesReason: true,
    tells: ['"regions"', '"South"'],
    shows: { 'selection chips': ['"regions"', '"South"'] },
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', value: 'South', intent: why }),
  },
  'select-many': {
    setup: pickSouth,
    person: async (_w, s) => void (await onChart(s, 'regions', (el) => fireEvent.click(bar(el, 'East'), { shiftKey: true }))),
    givesReason: true,
    tells: ['"regions"', '"South"', '"East"'],
    // the chip names its chart only beside the selection it already had: the chip as a whole, label and new selection read as one text, is what the gesture put there
    drawn: { '"regions"': 'Orders by regionregion in {South, East}' },
    shows: { 'selection chips': ['"regions"', '"East"'] },
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', values: ['South', 'East'], intent: why }),
  },
  'exclude': {
    setup: pickSouth,
    person: async (w) => void (await w.store.setPolarity('regions', true)),
    givesReason: true,
    tells: ['"regions"', '"South"', '"exclude":true'],
    // the chip as a whole, label and flipped selection read as one text, is what the gesture put there
    drawn: { '"exclude":true': 'not in', '"regions"': 'Orders by regionregion not in {South}' },
    shows: { 'selection chips': ['"regions"', '"exclude":true'] },
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', values: ['South'], exclude: true, intent: why }),
  },
  'brush': {
    person: async (_w, s) => {
      const drag = await onChart(s, 'sizes', (el) => {
        fireEvent.pointerDown(scatter(el), { clientX: 100, pointerId: 1 });
        fireEvent.pointerMove(scatter(el), { clientX: 300, pointerId: 1 });
        fireEvent.pointerUp(scatter(el), { clientX: 300, pointerId: 1 });
      });
      dragged = need(drag.emissions[0], 'interval emission').rawValue;
    },
    givesReason: true,
    tells: ['"sizes"', '"units"'],
    shows: { 'chart sizes': [], 'selection chips': ['"sizes"', '"units"'] },
    agent: (w, why) => dispatch(w, { verb: 'filter', viewId: 'sizes', field: 'units', range: dragged, intent: why }),
  },
  'select-cell': {
    person: async (_w, s) => void (await onChart(s, 'grid', (el) => fireEvent.click(need(el.querySelector('rect.vzf-heatcell[data-cell="6|South"]'), 'cell')))),
    givesReason: true,
    tells: ['"grid"', '"South"', '[6,8]'],
    shows: { 'selection chips': ['"grid"', '"South"', '[6,8]'] },
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'grid', fields: ['price', 'region'], values: [[6, 8], 'South'], intent: why }),
  },
  'select-neighbourhood': {
    open: openNetwork,
    person: async (w) => void (await w.store.emit('net~edges' as never, { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } })),
    givesReason: true,
    tells: ['"net~edges"', '"flu"', '"cold"'],
    shows: { 'selection chips': ['"net~edges"', '"flu"'] },
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', intent: why }),
  },
  'clear': {
    setup: pickSouth,
    person: async (w) => void (await w.store.clear('regions' as never)),
    givesReason: true,
    tells: ['"regions"'],
    drawn: { '"regions"': 'region (cleared)' },
    shows: { 'selection chips': [], 'commit log': ['"regions"'] },
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', value: null, intent: why }),
  },
  'clear-all': {
    setup: twoSteps,
    person: async (w) => void (await w.store.clearAll()),
    givesReason: true,
    tells: ['"regions"', '"sizes"'],
    drawn: { '"regions"': 'region (cleared)', '"sizes"': 'units (cleared)' },
    shows: { 'selection chips': [], 'commit log': ['"regions"', '"sizes"'] },
    // the person's clears are one gesture (one id on each); the agent's host marks its two calls as one the same way
    agent: async (w, why) => {
      const oneGesture = { toolCallId: 'clear-all', correlationId: 'clear all' };
      await w.agent.call('viz.dispatch', { verb: 'select', viewId: 'regions', field: 'region', value: null, intent: why }, oneGesture);
      return w.agent.call('viz.dispatch', { verb: 'filter', viewId: 'sizes', field: 'units', range: null, intent: why }, oneGesture);
    },
  },

  // ── gestures a chart keeps to itself ──
  'vertical-drag': {
    open: async () => ({ ...await openWorld(), scatterBrushAxis: 'y' }),
    person: async (_w, s) => {
      const drag = await onChart(s, 'sizes', (el) => {
        fireEvent.pointerDown(scatter(el), { clientX: 200, clientY: 40, pointerId: 1 });
        fireEvent.pointerMove(scatter(el), { clientX: 200, clientY: 220, pointerId: 1 });
        fireEvent.pointerUp(scatter(el), { clientX: 200, clientY: 220, pointerId: 1 });
      });
      dragged = need(drag.emissions[0], 'vertical interval emission').rawValue;
    },
    givesReason: true,
    tells: ['"price"'],
    records: ['"price"'],
    holds: ['"kind":"interval","field":"price"'],
    // the act a drag down the plot asks for: a range on y, which the agent makes with the range filter
    agent: (w, why) => dispatch(w, { verb: 'filter', viewId: 'sizes', field: 'price', range: dragged, intent: why }),
  },
  'zoom-pan': {
    // a PERSON's zoom, by the keys: `+` on the plot's keyboard control halves the span about the middle of the plot.
    // The chart draws it at once and records ONE act when the keys rest (`WINDOW_SETTLE_MS`), through `navigate`.
    person: async (_w, s) => {
      await onChart(s, 'sizes', (el) => {
        fireEvent.keyDown(need(el.querySelector('.vzf-window-keys'), 'the window\'s keyboard control'), { key: '+' });
      });
      await new Promise((resolve) => setTimeout(resolve, WINDOW_SETTLE_MS + 20));
      await s.idle();
    },
    givesReason: true,
    tells: [ZOOMED_X],
    holds: [ZOOMED_X],
    shows: { 'chart sizes': [] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'sizes', window: ZOOMED, intent: why }),
  },
  'zoom-pan-host': {
    person: async (w) => void (await w.store.navigate('sizes', { x: [10, 20] })),
    givesReason: true,
    tells: ['[10,20]'],
    holds: ['[10,20]'],
    shows: { 'chart sizes': [] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'sizes', window: { x: [10, 20] }, intent: why }),
  },
  'view-sort': {
    person: async (w) => void (await w.store.setSort('products', [{ field: 'units', dir: 'desc', absent: 'last' }])),
    givesReason: true,
    tells: ['units'],
    shows: { 'chart products': [] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'products', sort: [{ field: 'units', dir: 'desc', absent: 'last' }], intent: why }),
  },
  'legend-click': {
    person: async (_w, s) => {
      const click = await onChart(s, 'grid', (el) => fireEvent.click(need(el.querySelector('.vzf-heat-legend rect'), 'legend swatch')));
      return `a click on the legend: ${said(click)}, and the chart ${click.moved ? 'changes' : 'does not change'}`;
    },
    givesReason: false,
    tells: ['legend'],
    missing: 'no door and no tool takes a pick from a legend',
  },
  'table-sort': {
    person: async (_w, s) => {
      const click = await onChart(s, 'products', (el) => fireEvent.click(need(el.querySelector('th[aria-label="sort by units"]'), 'units header')));
      return `a click on the units header: ${said(click)}, and the table ${click.moved ? 're-orders its rows' : 'does not change'}`;
    },
    givesReason: true,
    // The layout field is a string on the public wire. Require the entire serialized value.
    tells: [JSON.stringify(arrangementToLayoutValue('sort', [{ field: 'units', dir: 'asc' }])), 'sort'],
    shows: { 'chart products': [], 'commit log': ['sort'] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'layout:table:products', field: 'sort', value: arrangementToLayoutValue('sort', [{ field: 'units', dir: 'asc' }]), intent: why }),
  },
  'hover': {
    person: async (_w, s) => {
      const point = await onChart(s, 'sizes', (el) => {
        const dot = need(el.querySelector('circle.vzf-dot'), 'dot');
        fireEvent.pointerEnter(dot);
        fireEvent.pointerMove(dot, { clientX: 130, clientY: 240 });
        fireEvent.mouseOver(dot);
      });
      return `a pointer over a mark: the chart calls hover ${point.hovers === 1 ? 'once' : `${String(point.hovers)} times`} and ${said(point)}`;
    },
    givesReason: false,
    tells: ['hover'],
    missing: 'pointing is not an act a tool can make',
  },
  'export-rows': {
    setup: pickSouth,
    person: async (w) => {
      const delivered: string[] = [];
      const { container } = render(createElement(ExportRows, { data: sessionSheetData(w.session, { table: TABLE }), table: TABLE, onDeliver: (files) => delivered.push(...files.map((file) => file.name)) }));
      for (let turn = 0; turn < 20 && need(container.querySelector('[data-vzf="export-download"]'), 'export button').hasAttribute('disabled'); turn++) await settle();
      fireEvent.click(need(container.querySelector('[data-vzf="export-download"]'), 'export button'));
      for (let turn = 0; turn < 20 && delivered.length === 0; turn++) await settle();
      cleanup();
      return `the export hands over ${String(delivered.length)} files`;
    },
    givesReason: false,
    tells: ['export'],
    missing: 'no tool exports rows',
  },

  // ── the desk ──
  'sheet-sort': {
    person: async (w) => void (await w.store.setSheetSort('products', [{ field: 'units', dir: 'desc' }])),
    givesReason: true,
    tells: ['units', 'desc'],
    shows: { 'sheet arrangement': ['units', 'desc'] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: sheetLayoutViewId('products'), field: 'sort', value: arrangementToLayoutValue('sort', [{ field: 'units', dir: 'desc' }]), intent: why }),
  },
  'sheet-arrange': {
    person: async (w) => void (await w.store.setSheetArrangement('products', 'hidden', ['price'])),
    givesReason: true,
    tells: ['hidden', 'price'],
    shows: { 'sheet arrangement': ['hidden', 'price'] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: sheetLayoutViewId('products'), field: 'hidden', value: arrangementToLayoutValue('hidden', ['price']), intent: why }),
  },
  'layout': {
    person: async (w) => void (await w.store.setLayout({ preset: 'grid' })),
    givesReason: true,
    tells: ['preset', 'grid'],
    shows: { 'layout': [], 'commit log': ['preset', 'grid'] },
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', intent: why }),
  },

  // ── one drag, and what each kind of link makes the linked chart do ──
  'linked-filter': { open: linked('filter'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], shows: DRAG_SHOWS, agent: agentDrag },
  'linked-highlight': { open: linked('highlight'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], shows: DRAG_SHOWS, agent: agentDrag },
  'linked-navigate': { open: linked('navigate'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], shows: DRAG_SHOWS, agent: agentDrag },
  'linked-mirror': { open: linked('mirror'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], shows: DRAG_SHOWS, agent: agentDrag },
  'linked-none': { open: linked('none'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], shows: DRAG_SHOWS, agent: agentDrag },
  'linked-follow': {
    open: () => openWorld({ ...DEFINITION, links: [...DEFINITION.links, { source: 'sizes', kind: 'encoding', target: 'grid', response: 'follow' }] }),
    person: async (w) => void (await w.store.reencode('sizes', 'x', 'price')),
    givesReason: true,
    tells: ['"sizes"', '"x":"price"', '"grid"'],
    // the commit log names the chart it rebinds; the grid's editor says what the grid did with the binding it follows
    drawn: { '"x":"price"': 'x = price', '"sizes"': 'reencode sizes', '"grid"': 'refused to follow "price"' },
    shows: { 'chart sizes': [], 'commit log': ['"sizes"'], 'editor of grid': ['"grid"'] },
    agent: (w, why) => dispatch(w, { verb: 'reencode', viewId: 'sizes', channel: 'x', field: 'price', intent: why }),
  },
};
