// @vitest-environment jsdom
/** One real session whose edges have kinds: a press on the legend, a filter, a step back in time and a replay. Each line keeps its look. */
import { act, fireEvent } from '@testing-library/react';
import { matchEmission } from 'vizfootprint/selection';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { middleOfLine, openBakery, type BakeryOptions } from '../VizNetwork/session.coverage.helpers.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
const pages: { unmount(): void }[] = [];
afterEach(() => { for (const page of pages.splice(0)) act(() => page.unmount()); document.body.replaceChildren(); });

const HOW = ['machine', 'hand', null, 'oven', 'hand'];

async function open(options: BakeryOptions) {
  const el = document.body.appendChild(document.createElement('div'));
  const page = await openBakery(el, { how: HOW, ...options, within: act });
  pages.push(page);
  return { ...page, el };
}
const lines = (el: Element) => [...el.querySelectorAll('[data-edge] .vzf-net-edge')];
const looks = (el: Element) => lines(el).map((line) => [line.classList.contains('vzf-net-light'), line.querySelector('path')!.style.strokeDasharray]);
const selected = (el: Element) => lines(el).flatMap((line, i) => (line.classList.contains('vzf-selected') ? [i] : []));
const entry = (el: Element, name: string) => [...el.querySelectorAll('.vzf-net-kinds > g')].find((each) => each.querySelector('text')!.textContent === name)!;
const swatch = (el: Element, name: string) => { const line = entry(el, name).querySelector('line')!; return [line.classList.contains('vzf-net-light'), line.style.strokeDasharray]; };

it('selects a kind from the legend, and draws every line the same in time, in a filter and in a replay', async () => {
  const page = await open({ renderer: { kinds: { hand: { label: 'By hand', line: 'dashed', light: true } } } });
  const { el, session, settle, view } = page, before = looks(el);
  expect(before).toHaveLength(12);
  expect(before.map((look) => look.join(' '))).toEqual(before.map((_, i) => swatch(el, ['machine', 'By hand', 'no kind given', 'oven', 'By hand'][i % 5]!).join(' ')));

  await settle(() => { fireEvent.click(entry(el, 'By hand')); });
  expect(session.log.records.at(-1)).toMatchObject({ viewId: 'recipe~steps', kind: 'point', field: 'how', value: 'hand' });
  expect(selected(el)).toEqual([1, 4, 6, 9, 11]);
  expect([looks(el), entry(el, 'By hand').getAttribute('aria-pressed')]).toEqual([before, 'true']);
  const pressed = session.log.records.at(-1)!.id, drawn = el.innerHTML;

  // the rows that pass are fewer now, and no kind takes the line of another
  await settle(() => { fireEvent.click(entry(el, 'oven')); });
  expect([selected(el), looks(el)]).toEqual([[3, 8], before]);
  const last = el.innerHTML;

  await act(async () => { await view.seek(pressed); });
  await settle();
  expect(el.innerHTML).toBe(drawn);
  await act(async () => { await view.seek(session.log.records.at(-1)!.id); });
  await settle();
  expect(el.innerHTML).toBe(last);

  const again = page.dashboard.createSession({ as: 'user' });
  expect(await again.replay(JSON.parse(JSON.stringify(session.log.records)))).toMatchObject({ ok: true, landed: 2 });
  const replayed = await page.draw(document.body.appendChild(document.createElement('div')), again);
  pages.push(replayed);
  await replayed.settle();
  expect(document.body.lastElementChild!.innerHTML).toBe(last);

  // a second press lets go of the kind, and so does Delete on the drawing
  await settle(() => { fireEvent.click(entry(el, 'oven')); });
  expect(selected(el)).toEqual([]);
  await settle(() => { fireEvent.click(entry(el, 'machine')); });
  await settle(() => { act(() => el.querySelector('svg')!.focus()); fireEvent.keyDown(el.querySelector('svg')!, { key: 'Delete' }); });
  expect([selected(el), session.log.records.at(-1)]).toMatchObject([[], { viewId: 'recipe~steps', field: 'how', value: null }]);
});

describe.each([['a kind selected', false], ['a kind left out', true]])('with %s, a press on an edge', (_state, exclude) => {
  /** The bakery with that selection in force, and its first straight edge by hand (s1) in hand. */
  async function ready() {
    const page = await open({ renderer: { edgeKeyField: 'step' } });
    const { el, view, settle, session } = page, svg = el.querySelector('svg')!;
    await settle(() => (exclude ? view.emit('recipe~steps', matchEmission('how', ['hand'], true)) : fireEvent.click(entry(el, 'hand'))));
    expect(session.log.records.at(-1)).toMatchObject({ field: 'how' });
    const press = (i: number, keys: object) => settle(() => { for (const what of ['pointerDown', 'pointerUp'] as const) fireEvent[what](svg, { ...middleOfLine(el.querySelectorAll('[data-edge]')[i]!), ...keys, pointerId: 1, isPrimary: true, button: 0 }); });
    return { ...page, svg, press, last: () => session.log.records.at(-1)! };
  }

  it('sends its own key and nothing of the kind, by pointer', async () => {
    const { press, last, el } = await ready();
    await press(4, { shiftKey: true });
    expect(last()).toMatchObject({ viewId: 'recipe~steps', kind: 'match', field: 'step', value: { values: ['s4'] } });
    expect(last().value).not.toHaveProperty('exclude');
    expect(selected(el)).toEqual([4]);
    await press(4, { shiftKey: true });
    expect(last()).toMatchObject({ field: 'step', value: null });
  });

  it('is a plain point without Shift', async () => {
    const { press, last } = await ready();
    await press(4, {});
    expect(last()).toMatchObject({ kind: 'point', field: 'step', value: 's4' });
  });

  it('is the same from the keyboard', async () => {
    const { svg, settle, last } = await ready();
    await settle(() => { act(() => svg.focus()); });
    for (const key of ['Home', 'ArrowRight']) await settle(() => { fireEvent.keyDown(svg, { key }); });
    await settle(() => { fireEvent.keyDown(svg, { key: 'Enter', shiftKey: true }); });
    const { value } = last();
    expect(last()).toMatchObject({ kind: 'match', field: 'step' });
    expect(value).toEqual({ values: [expect.stringMatching(/^s\d+$/)] });
    await settle(() => { fireEvent.keyDown(svg, { key: 'Enter', shiftKey: true }); });
    expect(last()).toMatchObject({ field: 'step', value: null });
  });
});

it('shows a kind that is a date as selected, also in a session read back from text', async () => {
  const days = [new Date(Date.UTC(2026, 2, 1)), new Date(Date.UTC(2026, 2, 2))];
  const { el, session, settle, dashboard, draw } = await open({ how: days });
  await settle(() => { fireEvent.click(entry(el, '2026-03-02')); });
  expect([entry(el, '2026-03-02').getAttribute('aria-pressed'), selected(el)]).toEqual(['true', [1, 3, 5, 7, 9, 11]]);
  const again = dashboard.createSession({ as: 'user' });
  await again.replay(JSON.parse(JSON.stringify(session.log.records)));
  const into = document.body.appendChild(document.createElement('div')), replayed = await draw(into, again);
  pages.push(replayed);
  await replayed.settle();
  expect([entry(into, '2026-03-02'), entry(into, '2026-03-01')].map((each) => each.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
  await replayed.settle(() => { fireEvent.click(entry(into, '2026-03-02')); });
  expect(again.log.records.at(-1)).toMatchObject({ field: 'how', value: null });
});

it('counts a kind by its value, so a number is selected as a number', async () => {
  const { el, session, settle } = await open({ how: [1, 2, 2] });
  await settle(() => { fireEvent.click(entry(el, '2')); });
  expect(session.log.records.at(-1)).toMatchObject({ field: 'how', value: 2 });
  expect(selected(el)).toEqual([1, 2, 4, 5, 7, 8, 10, 11]);
});

it('captions the edge in hand from the column its layer binds, or every edge', async () => {
  const captions = (el: Element) => [...el.querySelectorAll('.vzf-net-edge-label')].map((caption) => caption.textContent);
  const { el, settle } = await open({ caption: 'step' });
  expect(captions(el)).toEqual([]);
  await settle(() => { fireEvent.click(entry(el, 'oven')); });
  expect(captions(el)).toEqual(['s3', 's8']);
  const all = await open({ caption: 'step', renderer: { edgeLabels: 'all' } });
  expect(captions(all.el)).toHaveLength(12);
});
