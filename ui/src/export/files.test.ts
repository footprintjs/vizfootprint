// @vitest-environment jsdom
import { beforeAll, afterEach, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { readViewExport, type ChartProvenance } from '../index.js';
import { captureDrawing } from './file.js';
import { hostBasis } from './provenance.js';

let basis: ChartProvenance;
beforeAll(async () => {
  const session = buildDashboard({ defaultTable: 'rows', actors: { chart: { actor: 'user' } },
    data: { rows: { rows: [{ value: 8 }] } } }).createSession();
  basis = { overview: await session.overview(), viewId: 'chart', revision: session.revision };
});
afterEach(() => { document.body.replaceChildren(); });

function mount(inside: string, box = '0 0 320 200') {
  const el = document.createElement('main');
  el.innerHTML = `<svg viewBox="${box}">${inside}</svg>`;
  document.body.append(el);
  return el;
}
const save = (element: Element, caption = true) => captureDrawing(element, hostBasis(basis.viewId, basis))(caption);
const parse = (file: string) => new DOMParser().parseFromString(file, 'image/svg+xml');

it('retains separate layer warnings, a partial hover, a historical count gap and versioned resource even with the caption off', () => {
  const element = mount('<circle><title>one of two rows hovered</title></circle>');
  element.insertAdjacentHTML('beforeend', '<ul class="vzf-frame-warnings"><li>East — 2 outside</li><li>West — 3 outside</li></ul>');
  const overview = { ...basis.overview, time: { ...basis.overview.time, notJudged: [{ table: 'rows', reason: 'data-replaced' as const }] },
    resources: { map: { version: 'map-edition', format: 'bytes' as const, via: 'inline' as const, bytes: 9, retrievedAt: '', at: 'location never exported' } } };
  const warnings = ['East — 2 outside', 'West — 3 outside', 'rows: not judged (data-replaced)', 'Host warning <&>'];
  const input = { ...basis, overview, warnings: [warnings[3]!] };
  const file = captureDrawing(element, hostBasis(input.viewId, input))(false);
  const doc = parse(file);
  expect([...doc.documentElement.children].filter((n) => n.localName === 'text').map((n) => n.textContent)).toEqual(warnings);
  expect(doc.querySelector('circle title')?.textContent).toBe('one of two rows hovered');
  const record = readViewExport(file);
  expect(record).toMatchObject({ commit: null, resources: { map: 'map-edition' }, warnings });
  expect(new Date(record.exportedAt).toISOString()).toBe(record.exportedAt);
  expect(file).not.toContain('location never exported');
  expect(parse(captureDrawing(element, hostBasis(input.viewId, input))(true)).querySelector('svg > text')?.textContent).toContain(basis.revision);
});

it('keeps a nonzero viewBox origin, a plot-local paint definition and the measured aspect ratio', () => {
  const el = mount('<defs><linearGradient id="ink"><stop offset="0"/></linearGradient></defs><rect width="20" height="10" fill="url(#ink)"/>', '2 3 20 10');
  const svg = el.querySelector('svg')!;
  svg.getBoundingClientRect = () => new DOMRect(0, 0, 80, 60);
  // Direct plot entry, for a drawing with no notices outside its SVG.
  const doc = parse(save(svg, false));
  expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 80 60');
  expect(doc.querySelector('svg svg')?.getAttribute('viewBox')).toBe('2 3 20 10');
  expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('url(#ink)');
  expect(doc.getElementById('ink')).toBeTruthy();
});

it('wraps the entire warning beneath a narrow plot', () => {
  const element = mount('<text class="vzf-zero-note">The zero tick falls outside the current bounds.</text>', '0 0 80 50');
  const doc = parse(save(element, false));
  const lines = [...doc.documentElement.children].filter((n) => n.localName === 'text');
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.map((n) => n.textContent).join('')).toBe(element.textContent);
});

it.each([
  ['<image/>', 'drawing element'], ['<g href="#part"/>', 'linked resources'],
  ['<g xlink:href="#part"/>', 'linked resources'],
  ['<path fill="url(https://example.invalid/font)"/>', 'local SVG paint'],
  ['<path fill="url(#absent)"/>', 'reference inside the plot'],
  ['<path fill="url(#a) url(#b)"/>', 'local SVG paint'],
])('declines an unsupported drawing instead of returning an incomplete file: %s', (markup, reason) => {
  expect(() => save(mount(markup!))).toThrow(reason);
});
it.each(['0 0 0 1', '0 0 5 -1', '0 0 nope 3', '1 2'])('refuses an unusable viewBox %s', box => {
  expect(() => save(mount('', box))).toThrow('viewBox');
});

it('refuses absent, detached and multiple plots; nested SVG belongs to its parent plot', () => {
  const element = mount('<svg><text>nested plot label</text></svg>');
  expect(save(element)).toContain('nested plot label');
  element.remove();
  expect(() => save(element)).toThrow('mounted');
  document.body.append(element);
  element.insertAdjacentHTML('beforeend', '<svg/>');
  expect(() => save(element)).toThrow('one mounted SVG');
  element.replaceChildren();
  expect(() => save(element)).toThrow('one mounted SVG');
});

it('takes an SVG of nothing but notices for no plot, wherever it stands, and writes its words once beneath the plot', () => {
  const words = 'Not drawn: 2 points with no place.';
  const notes = `<svg><g><text class="vzf-zero-note">${words}</text></g></svg>`;
  for (const where of ['afterbegin', 'beforeend'] as const) {
    const element = mount('<circle/>');
    element.insertAdjacentHTML(where, notes);
    const doc = parse(save(element, false));
    expect([doc.querySelectorAll('circle').length, [...doc.querySelectorAll('text')].map((line) => line.textContent).join('')]).toEqual([1, words]);
    expect(readViewExport(save(element)).warnings).toEqual([words]);
    // two plots are two, also with notices between them
    element.insertAdjacentHTML(where, '<svg viewBox="0 0 9 9"><circle/></svg>');
    expect(() => save(element)).toThrow('Chart export requires one mounted SVG plot in the supplied view.');
    element.remove();
  }
  const mixed = mount('<circle/>');
  mixed.insertAdjacentHTML('beforeend', `<svg><text class="vzf-zero-note">${words}</text><circle/></svg>`);
  expect(() => save(mixed)).toThrow('one mounted SVG');
  mixed.remove();
  // a chart with nothing left but its notice is still that chart
  expect(readViewExport(save(mount(`<text class="vzf-zero-note">${words}</text>`))).warnings).toEqual([words]);
});

it('refuses an unknown view, missing revision, and missing viewBox', () => {
  const element = mount('');
  expect(() => hostBasis('absent', { ...basis, viewId: 'absent' })).toThrow('painted overview');
  expect(() => hostBasis(basis.viewId, { ...basis, revision: '' })).toThrow('revision');
  element.querySelector('svg')!.removeAttribute('viewBox');
  expect(() => save(element)).toThrow('viewBox');
});

it('keeps the full caption in a single title on a wide chart and beside the shortened narrow caption', () => {
  for (const width of [960, 120]) {
    const el = mount('', `0 0 ${width} 80`);
    const root = parse(save(el)).documentElement;
    expect(root.getAttribute('width')).toBe(String(Math.max(width, 144)));
    const line = root.querySelector('text')!;
    expect(line.firstChild?.textContent).toMatch(/^Host provenance/);
    expect(line.querySelector('title')?.textContent).toContain(basis.revision);
    expect(line.firstChild?.textContent?.endsWith('…')).toBe(width === 120);
  }
});

it('refuses a drawing marked as still in progress', () => {
  const element = mount('<circle/>');
  element.querySelector('svg')!.setAttribute('aria-busy', 'true');
  expect(() => save(element)).toThrow('still drawing');
});
