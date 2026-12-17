// Run from the installed app. Both components are compiled directly from the packed READMEs.
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FirstChart } from './chart.js';
import { ChooseLayout } from './layout.js';

const chart = renderToStaticMarkup(createElement(FirstChart));
assert.match(chart, /Tea/);
assert.match(chart, /Coffee/);
const layout = renderToStaticMarkup(createElement(ChooseLayout));
assert.equal((layout.match(/type="radio"/g) || []).length, 3);
assert.match(layout, /Story layout/);
