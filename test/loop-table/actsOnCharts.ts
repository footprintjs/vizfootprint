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
import { DEFINITION, TABLE, openWorld } from './world.js';

/** The range the person's drag emitted, kept so the agent's call can name the same one. */
let dragged: unknown = null;

const scatter = (el: HTMLElement): Element => need(el.querySelector('svg.vzf-scatter'), 'scatter');

export const CHART_ACTS: Readonly<Record<string, Performance>> = {
  // ── picking marks ──
  'select': {
    person: async (_w, s) => void (await onChart(s, 'regions', (el) => fireEvent.click(bar(el, 'South')))),
    givesReason: true,
    tells: ['"regions"', '"South"'],
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', value: 'South', intent: why }),
  },
  'select-many': {
    setup: pickSouth,
    person: async (_w, s) => void (await onChart(s, 'regions', (el) => fireEvent.click(bar(el, 'East'), { shiftKey: true }))),
    givesReason: true,
    tells: ['"regions"', '"South"', '"East"'],
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', values: ['South', 'East'], intent: why }),
  },
  'exclude': {
    setup: pickSouth,
    person: async (w) => void (await w.store.setPolarity('regions', true)),
    givesReason: true,
    tells: ['"regions"', '"South"', '"exclude":true'],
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
    shows: ['chart sizes'],
    agent: (w, why) => dispatch(w, { verb: 'filter', viewId: 'sizes', field: 'units', range: dragged, intent: why }),
  },
  'select-cell': {
    person: async (_w, s) => void (await onChart(s, 'grid', (el) => fireEvent.click(need(el.querySelector('rect.vzf-heatcell[data-cell="6|South"]'), 'cell')))),
    givesReason: true,
    tells: ['"grid"', '"South"', '[6,8]'],
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'grid', fields: ['price', 'region'], values: [[6, 8], 'South'], intent: why }),
  },
  'select-neighbourhood': {
    open: openNetwork,
    person: async (w) => void (await w.store.emit('net~edges' as never, { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } })),
    givesReason: true,
    tells: ['"net~edges"', '"flu"', '"cold"'],
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', intent: why }),
  },
  'clear': {
    setup: pickSouth,
    person: async (w) => void (await w.store.clear('regions' as never)),
    givesReason: true,
    tells: ['"regions"'],
    agent: (w, why) => dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', value: null, intent: why }),
  },
  'clear-all': {
    setup: twoSteps,
    person: async (w) => void (await w.store.clearAll()),
    givesReason: true,
    tells: ['"regions"', '"sizes"'],
    agent: async (w, why) => {
      await dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', value: null, intent: why });
      return dispatch(w, { verb: 'filter', viewId: 'sizes', field: 'units', range: null, intent: why });
    },
  },

  // ── gestures a chart keeps to itself ──
  'vertical-drag': {
    person: async (_w, s) => {
      const drag = await onChart(s, 'sizes', (el) => {
        fireEvent.pointerDown(scatter(el), { clientX: 200, clientY: 40, pointerId: 1 });
        fireEvent.pointerMove(scatter(el), { clientX: 200, clientY: 220, pointerId: 1 });
        fireEvent.pointerUp(scatter(el), { clientX: 200, clientY: 220, pointerId: 1 });
      });
      return `a drag down the plot is read as a click: ${said(drag)}`;
    },
    givesReason: true,
    tells: ['"price"'],
    records: ['"price"'],
  },
  'zoom-pan': {
    person: async (_w, s) => {
      let refused: string | undefined;
      const zoom = await onChart(s, 'sizes', (_el, chart) => {
        const answer = chart.bound.navigate({ x: [10, 20] });
        if (!answer.ok) refused = answer.gap.code;
      });
      return refused === undefined ? `the chart took the zoom and ${zoom.moved ? 'changes' : 'does not change'}` : `the chart refuses to zoom (${refused})`;
    },
    givesReason: true,
    tells: ['[10,20]'],
  },
  'zoom-pan-host': {
    person: async (w) => void (await w.store.navigate('sizes', { x: [10, 20] })),
    givesReason: true,
    tells: ['[10,20]'],
    holds: ['[10,20]'],
    shows: ['chart sizes'],
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'sizes', intent: why }),
  },
  'legend-click': {
    person: async (_w, s) => {
      const click = await onChart(s, 'grid', (el) => fireEvent.click(need(el.querySelector('.vzf-heat-legend rect'), 'legend swatch')));
      return `a click on the legend: ${said(click)}, and the chart ${click.moved ? 'changes' : 'does not change'}`;
    },
    givesReason: false,
    tells: ['legend'],
  },
  'table-sort': {
    person: async (_w, s) => {
      const click = await onChart(s, 'products', (el) => fireEvent.click(need(el.querySelector('th[aria-label="sort by units"]'), 'units header')));
      return `a click on the units header: ${said(click)}, and the table ${click.moved ? 're-orders its rows' : 'does not change'}`;
    },
    givesReason: false,
    tells: ['"units"', 'sort'],
  },
  'hover': {
    person: async (_w, s) => {
      const point = await onChart(s, 'sizes', (el) => {
        const dot = need(el.querySelector('circle.vzf-dot'), 'dot');
        fireEvent.pointerEnter(dot);
        fireEvent.pointerMove(dot, { clientX: 130, clientY: 240 });
        fireEvent.mouseOver(dot);
      });
      return `a pointer over a mark: the chart calls hover ${String(point.hovers)} times and ${said(point)}`;
    },
    givesReason: false,
    tells: ['hover'],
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
  },

  // ── the desk ──
  'sheet-sort': {
    person: async (w) => void (await w.store.setSheetSort('products', [{ field: 'units', dir: 'desc' }])),
    givesReason: true,
    tells: ['units', 'desc'],
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: sheetLayoutViewId('products'), field: 'sort', value: arrangementToLayoutValue('sort', [{ field: 'units', dir: 'desc' }]), intent: why }),
  },
  'sheet-arrange': {
    person: async (w) => void (await w.store.setSheetArrangement('products', 'hidden', ['price'])),
    givesReason: true,
    tells: ['hidden', 'price'],
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: sheetLayoutViewId('products'), field: 'hidden', value: arrangementToLayoutValue('hidden', ['price']), intent: why }),
  },
  'layout': {
    person: async (w) => void (await w.store.setLayout({ preset: 'grid' })),
    givesReason: true,
    tells: ['preset', 'grid'],
    agent: (w, why) => dispatch(w, { verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', intent: why }),
  },

  // ── one drag, and what each kind of link makes the linked chart do ──
  'linked-filter': { open: linked('filter'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], agent: agentDrag },
  'linked-highlight': { open: linked('highlight'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], agent: agentDrag },
  'linked-navigate': { open: linked('navigate'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], agent: agentDrag },
  'linked-mirror': { open: linked('mirror'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], agent: agentDrag },
  'linked-none': { open: linked('none'), person: async (w) => void (await dragSizes(w)), givesReason: true, tells: ['"sizes"', '[20,40]'], agent: agentDrag },
  'linked-follow': {
    open: () => openWorld({ ...DEFINITION, links: [...DEFINITION.links, { source: 'sizes', kind: 'encoding', target: 'grid', response: 'follow' }] }),
    person: async (w) => void (await w.store.reencode('sizes', 'x', 'price')),
    givesReason: true,
    tells: ['"sizes"', '"x":"price"', '"grid"'],
    agent: (w, why) => dispatch(w, { verb: 'reencode', viewId: 'sizes', channel: 'x', field: 'price', intent: why }),
  },
};
