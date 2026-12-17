import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VizBar } from 'vizfootprint/ui';
import { ReportTemplatePicker } from 'vizfootprint/studio/report';

const bars = renderToStaticMarkup(createElement(VizBar, {
  width: 560, height: 240, data: [{ category: 'Tea', count: 4 }, { category: 'Coffee', count: 7 }], onEmit() {},
}));
assert.match(bars, /Tea/);
assert.match(bars, /Coffee/);
const layout = renderToStaticMarkup(createElement(ReportTemplatePicker, { value: 'scroll', onChange() {} }));
assert.equal((layout.match(/type="radio"/g) || []).length, 3);
assert.match(layout, /Story layout/);

// A second bundled context would make lazily mounted charts invisible to the host.
const main = await import('vizfootprint/ui');
for (const [path, symbol] of Object.entries({
  session: 'createSessionView', theme: 'mergeTokens', layout: 'VizCockpit',
  time: 'TimeTravelBar', sheet: 'Sheet', primitives: 'Axis',
})) {
  const narrow = await import('vizfootprint/ui/' + path);
  assert.equal(typeof narrow[symbol], 'function', path);
  assert.equal(narrow[symbol], main[symbol], symbol);
}

const ctx = await import('vizfootprint/ui/context');
for (const key of ['createDashboardContext', 'DashboardContextProvider', 'useChartDescription']) {
  assert.equal(typeof ctx[key], 'function');
  assert.equal(ctx[key], main[key], key);
}
for (const name of ['Bar', 'Line', 'Map', 'Scatter', 'Table', 'Frame', 'Histogram', 'Heatmap', 'BoxPlot', 'Network']) {
  const entry = await import('vizfootprint/ui/' + name.toLowerCase());
  assert.equal(typeof entry.default, 'function', name);
  assert.equal(entry.default, main['Viz' + name], name);
}

// Optional chart entries stay out of the main import and compose through separate subpaths.
const { VizCandlestick } = await import('vizfootprint/ui/candlestick');
const { ReferenceLine } = await import('vizfootprint/ui/reference');
assert.equal(main.VizCandlestick, undefined);
assert.equal(main.ReferenceLine, undefined);
const quotes = renderToStaticMarkup(createElement(VizCandlestick, {
  viewId: 'prices', title: 'Prices', unit: 'USD', width: 480, height: 240,
  data: [{ period: 'Wed', low: 91, high: 103, open: 95, close: 96 }],
  guides: ({ width, height, y }) => createElement(ReferenceLine, {
    viewId: 'target', label: 'Goal', axis: 'y', unit: 'USD', width, height, domain: y, value: 100,
  }),
}));
assert.match(quotes, /data-period="Wed"/);
assert.match(quotes, /data-vzf-reference="target"/);
