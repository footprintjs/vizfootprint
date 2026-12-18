// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addResult, createConversationDashboard, type ConversationResult } from 'vizfootprint/conversation';
import { ConversationDashboard } from './ConversationDashboard.js';
import { captureConversationPlot } from './capturePlot.js';

const base = {
  conversation: 'c', revision: 1, resultId: 'waits', title: 'Title outside the plot',
  subject: 'Tickets', scope: 'Departures', window: 'First shift', statistic: 'Mean', unit: 'min', grain: 'aggregate',
} as const;
const charts: ConversationResult[] = [
  { ...base, intent: 'compare', fields: ['desk', 'wait'], rows: [{ desk: 1, wait: 2 }, { desk: 2, wait: 3 }] },
  { ...base, intent: 'trend', fields: ['day', 'wait'], rows: [{ day: '2026-04-06', wait: 2 }, { day: '2026-04-13', wait: 4 }] },
  { ...base, intent: 'relationship', xUnit: 'people', fields: ['traffic', 'wait'], rows: [{ traffic: 2, wait: 1 }, { traffic: 3, wait: 5 }] },
  { ...base, intent: 'distribution', grain: 'observation', statistic: 'Observed', fields: ['wait'], rows: [{ wait: 0 }, { wait: 2 }, { wait: 5 }] },
];
const pairs: ConversationResult = {
  ...base, intent: 'matrix', fields: ['desk', 'shift', 'wait'],
  rows: [{ desk: 1, shift: 'A', wait: 0 }, { desk: 1, shift: 'B', wait: 5 }, { desk: 2, shift: 'A', wait: 8 }],
};
function mount(result = charts[0]!) {
  const state = addResult(createConversationDashboard('c'), result);
  return render(createElement(ConversationDashboard, { conversation: 'c', state, resolve: () => result })).getByRole('article');
}

// jsdom provides no drawing surface. Check every raster input at the browser boundary.
const png = 'data:image/png;base64,iVBORw0KGgo=';
let source = '';
const strokes: string[] = [], labels: string[] = [], backgrounds: string[] = [];
const brush = {
  scale: vi.fn(), drawImage: vi.fn(), strokeStyle: '', fillStyle: '',
  strokeRect() { strokes.push(this.strokeStyle); },
  fillRect() { backgrounds.push(this.fillStyle); },
  fillText(label: string) { labels.push(label); },
  measureText(label: string) { return { width: label.length * 8 }; },
};
const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode');
beforeEach(() => {
  labels.length = strokes.length = backgrounds.length = 0;
  source = '';
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(260);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(png);
  HTMLImageElement.prototype.decode = async function () {
    expect(this.src).toMatch(/^data:image\/svg\+xml/);
    source = decodeURIComponent(this.src.slice(this.src.indexOf(',') + 1));
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (decode) Object.defineProperty(HTMLImageElement.prototype, 'decode', decode);
  else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
});

it('keeps each Studio SVG, inlines marks and omits incidental labels, handlers and controls', async () => {
  for (const result of charts) {
    const card = mount(result);
    const svg = card.querySelector('svg')!;
    svg.setAttribute('onclick', 'doNotCopy()');
    svg.style.fontFamily = 'system-ui';
    card.style.backgroundColor = '#282828';
    expect(await captureConversationPlot(card)).toBe(png);
    expect(backgrounds.at(-1)).toBe(card.style.backgroundColor);
    expect(source).not.toMatch(/doNotCopy|Title outside the plot|aria-label|<title|Departures/);
    const copy = new DOMParser().parseFromString(source, 'image/svg+xml');
    for (const kind of ['path', 'circle', 'rect', 'line', 'text']) {
      expect(copy.querySelectorAll(kind).length).toBe(svg.querySelectorAll(kind).length);
    }
    cleanup();
  }
});

it('captures a linked mark and a point brush without changing the original selection', async () => {
  const card = mount();
  const svg = card.querySelector('svg')!;
  Object.assign(svg, { getBBox: () => ({ x: -10, y: -12, width: 600, height: 300 }) });
  const bar = card.querySelector('.vzf-barrect')!;
  svg.insertAdjacentHTML('beforeend', '<rect class="vzf-brush" data-brush="in-force" x="50" y="60" width="0" height="0" />' +
    '<text style="display:none">Small &amp; large</text>');
  const before = svg.outerHTML;
  await captureConversationPlot(card, { highlighted: el => el === bar, highlightColor: '#441144' });
  const plot = new DOMParser().parseFromString(source, 'image/svg+xml');
  expect(plot.querySelector('[stroke="#441144"]')).toBeTruthy();
  expect(plot.querySelector('[display="none"]')!.textContent).toBe('');
  expect(plot.querySelector('rect[x="40"][y="50"][width="20"][height="20"][rx="10"]')).toBeTruthy();
  expect(plot.documentElement.getAttribute('viewBox')).toBe('-16 -18 612 312');
  expect(svg.outerHTML).toBe(before);
});

it('includes the complete matrix, blank and zero cells, direct and linked selections', async () => {
  const card = mount(pairs);
  const table = card.querySelector('table')!;
  const cells = Array.from(table.querySelectorAll('td'));
  const zero = cells.find(cell => cell.textContent === '0')!;
  zero.style.backgroundColor = '#baddfe';
  zero.style.fontFamily = 'Arial';
  const other = cells.find(cell => cell.textContent === '8')!;
  other.style.border = '2px solid #778899';
  expect(await captureConversationPlot(card, { highlighted: cell => cell === zero || cell.textContent === '5' })).toBe(png);
  expect(labels).toEqual(Array.from(table.querySelectorAll('caption,th,td'), node => node.textContent));
  expect(labels).toContain('No measurement');
  expect(backgrounds).toContain(zero.style.backgroundColor);
  expect(strokes.filter(s => s === '#15cdb8')).toHaveLength(2);
  expect(strokes).toContain(getComputedStyle(other).borderTopColor);
  expect(source).toBe('');
});

it('refuses absent, malformed, interactive and oversized matrices', async () => {
  const card = mount(pairs);
  const table = card.querySelector('table')!;
  const cell = table.querySelector('td')!;
  cell.append(document.createElement('button'));
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  cell.textContent = 'x'.repeat(256);
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  cell.textContent = 'x'.repeat(257);
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  table.rows[1]!.deleteCell(-1);
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  table.replaceChildren();
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
});

it('refuses foreign markup, paint servers, missing marks and incomplete frames before decode', async () => {
  const card = mount();
  const svg = card.querySelector('svg')!;
  const mark = svg.querySelector('.vzf-barrect')!;
  await expect(captureConversationPlot(card, { highlightColor: 'red' })).rejects.toThrow('Cannot capture');
  const foreign = document.createElementNS(svg.namespaceURI, 'foreignObject');
  svg.append(foreign);
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  foreign.remove();
  svg.insertAdjacentHTML('beforeend', '<svg></svg>');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  svg.lastChild!.remove();
  mark.setAttribute('fill', 'url(#outside)');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  mark.removeAttribute('fill');
  mark.setAttribute('style', 'stroke:url(#paint)');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  mark.removeAttribute('style');
  svg.setAttribute('aria-busy', 'true');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  svg.removeAttribute('aria-busy');
  svg.setAttribute('viewBox', '0 0 999999 200');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  svg.removeAttribute('viewBox');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  svg.remove();
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  expect(source).toBe('');
});

it('bounds labels and the serialized picture before handing anything to a browser decoder', async () => {
  const card = mount();
  const svg = card.querySelector('svg')!;
  svg.prepend(document.createTextNode('ignored'));
  const text = svg.querySelector('text')!;
  text.textContent = 'x'.repeat(4_000_001);
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  text.textContent = 'x';
  vi.spyOn(XMLSerializer.prototype, 'serializeToString').mockReturnValue('x'.repeat(6_000_001));
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  expect(source).toBe('');
});

it('refuses missing, failed and oversized canvas output', async () => {
  const card = mount();
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce(null);
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  vi.mocked(HTMLCanvasElement.prototype.toDataURL).mockReturnValueOnce('data:,')
    .mockReturnValueOnce(png + 'A'.repeat(8_000_000));
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
});

it('honours cancellation before and during decode, and rejects retired plots', async () => {
  const card = mount();
  const controller = new AbortController();
  const pending = captureConversationPlot(card, { signal: controller.signal });
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  await expect(captureConversationPlot(card, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  HTMLImageElement.prototype.decode = async () => { throw new Error('decode failed'); };
  await expect(captureConversationPlot(card)).rejects.toThrow('decode failed');
  HTMLImageElement.prototype.decode = async () => { card.replaceChildren(); };
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
  card.remove();
  await expect(captureConversationPlot(card)).rejects.toThrow('Cannot capture');
});
