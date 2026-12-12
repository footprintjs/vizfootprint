import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VizBar } from 'vizfootprint-ui';
import { ReportTemplatePicker } from 'vizfootprint-studio/report';

const bars = renderToStaticMarkup(createElement(VizBar, {
  width: 560, height: 240, data: [{ category: 'Tea', count: 4 }, { category: 'Coffee', count: 7 }], onEmit() {},
}));
assert.match(bars, /Tea/);
assert.match(bars, /Coffee/);
const layout = renderToStaticMarkup(createElement(ReportTemplatePicker, { value: 'scroll', onChange() {} }));
assert.equal((layout.match(/type="radio"/g) || []).length, 3);
assert.match(layout, /Story layout/);
