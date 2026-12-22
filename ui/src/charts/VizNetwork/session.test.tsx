// @vitest-environment jsdom
/**
 * ONE REAL SESSION BEHIND THE NEW DRAWING, on text keys and on number keys: presses, walks, a step back in time, a
 * replay. The direction comes from the definition's relations, by the way a host hands it on.
 */
import { act, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { layered } from 'vizfootprint/analysis';
import { boxNode } from '../networkBox/boxNode.js';
import { autoLayout } from './autoLayout.js';
import { itemKey, openBakery, type BakeryOptions } from './session.coverage.helpers.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
const pages: { unmount(): void }[] = [];
afterEach(() => { for (const page of pages.splice(0)) act(() => page.unmount()); document.body.replaceChildren(); });

async function open(options: BakeryOptions = {}) {
  const el = document.body.appendChild(document.createElement('div'));
  const page = await openBakery(el, { ...options, within: act });
  pages.push(page);
  return { ...page, el, ...onPage(el, page, options.numbers) };
}

/** What a person does and sees on one drawing. A press lands at the mark's own place, as in a browser. */
function onPage(el: HTMLElement, { settle, session }: Pick<Awaited<ReturnType<typeof openBakery>>, 'settle' | 'session'>, numbers = false) {
  const svg = () => el.querySelector('svg')!;
  const node = (name: string) => el.querySelector(`[data-node="${itemKey(name, numbers)}"]`)!;
  const middleOf = (name: string) => { const [x, y] = /\((.*)\)/.exec(node(name).getAttribute('transform')!)![1]!.split(',').map(Number); return { clientX: x!, clientY: y! }; };
  const lines = () => [...el.querySelectorAll('[data-edge]')];
  /** The middle of a drawn line, from its own path. */
  const middleOfLine = (i: number) => {
    const at = lines()[i]!.querySelector('.vzf-net-edge path')!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number);
    let stops = Array.from({ length: at.length / 2 }, (_, k) => [at[2 * k]!, at[2 * k + 1]!] as const);
    while (stops.length > 1) stops = stops.slice(1).map((b, k) => [(stops[k]![0] + b[0]) / 2, (stops[k]![1] + b[1]) / 2] as const);
    return { clientX: stops[0]![0], clientY: stops[0]![1] };
  };
  const press = (at: { clientX: number; clientY: number }, keys = {}) => settle(() => {
    fireEvent.pointerDown(svg(), { ...at, ...keys, pointerId: 1, isPrimary: true, button: 0 });
    fireEvent.pointerUp(svg(), { ...at, ...keys, pointerId: 1, isPrimary: true, button: 0 });
  });
  const key = (name: string, keys = {}) => settle(() => { fireEvent.keyDown(svg(), { key: name, ...keys }); });
  return {
    svg, node, lines, middleOf, middleOfLine, press, key,
    last: () => session.log.records.at(-1)!,
    selected: () => [...el.querySelectorAll('.vzf-net-nodes .vzf-selected')].map((mark) => mark.closest('[data-node]')!.getAttribute('data-node')),
    selectedLines: () => lines().flatMap((line, i) => (line.querySelector('.vzf-selected') ? [i] : [])),
    faded: () => [...el.querySelectorAll('.vzf-net-nodes .vzf-dim')].map((mark) => mark.closest('[data-node]')!.getAttribute('data-node')),
  };
}

const EMPTY = { clientX: 3, clientY: 3 };

describe.each([['text', false], ['number', true]])('a network with a declared direction, on %s keys', (_kind, numbers) => {
  const key = (name: string) => itemKey(name, numbers);

  it('presses, walks, goes back in time, and draws the same after a replay', async () => {
    const page = await open({ numbers, renderer: { edgeKeyField: 'step' } });
    expect(page.svg().getAttribute('role')).toBe('application');
    expect(page.lines()).toHaveLength(12);
    expect(page.el.querySelectorAll('.vzf-net-edge polygon')).toHaveLength(12);

    await page.press(page.middleOf('dough'));
    expect(page.last()).toMatchObject({ viewId: 'recipe~items', kind: 'point', field: 'item', value: key('dough') });
    expect(page.selected()).toEqual([String(key('dough'))]);
    await page.press(page.middleOf('flour'), { shiftKey: true });
    expect(page.last()).toMatchObject({ viewId: 'recipe~items', kind: 'match', value: { values: [key('dough'), key('flour')] } });
    expect(page.selected()).toEqual([String(key('flour')), String(key('dough'))]);

    // the two lines from butter to croissant are told apart by their keys
    const [ninth, tenth] = [page.middleOfLine(9), page.middleOfLine(10)];
    expect(ninth).not.toEqual(tenth);
    await page.press(tenth);
    expect(page.last()).toMatchObject({ viewId: 'recipe~steps', kind: 'point', field: 'step', value: numbers ? 110 : 's10' });
    expect(page.selectedLines()).toEqual([10]);
    const pressed = page.last().id, drawn = page.el.innerHTML;

    await page.press(page.middleOf('dough'), { altKey: true });
    expect(page.last()).toMatchObject({ viewId: 'recipe~steps', kind: 'neighbourhood', value: { seed: key('dough') } });
    expect(page.faded()).toEqual(['butter', 'salt', 'toast'].map((name) => String(key(name))));
    const walked = page.el.innerHTML;

    await act(async () => { await page.view.seek(pressed); });
    await page.settle();
    expect(page.el.innerHTML).toBe(drawn);
    await act(async () => { await page.view.seek(page.session.log.records.at(-1)!.id); });
    await page.settle();
    expect(page.el.innerHTML).toBe(walked);

    const again = page.dashboard.createSession({ as: 'user' });
    expect(await again.replay(JSON.parse(JSON.stringify(page.session.log.records)))).toMatchObject({ ok: true, landed: 4 });
    const el = document.body.appendChild(document.createElement('div'));
    const replayed = await page.draw(el, again);
    pages.push(replayed);
    await replayed.settle();
    expect(el.innerHTML).toBe(walked);
  });

  it('does all of it from the keyboard, and empty space lets go of both layers', async () => {
    const page = await open({ numbers, renderer: { edgeKeyField: 'step' } });
    await page.settle(() => { act(() => page.svg().focus()); });
    await page.key('Home');
    await page.key('Enter');
    const [first] = page.selected();
    expect(page.last().value).toBe(numbers ? Number(first) : first);
    await page.key('ArrowRight');
    await page.key('Enter');
    expect(page.selectedLines()).toHaveLength(1);
    expect(page.last()).toMatchObject({ viewId: 'recipe~steps', kind: 'point' });
    await page.key('Delete');
    expect([page.selected(), page.selectedLines()]).toEqual([[], []]);
    expect(page.session.log.records).toHaveLength(4);

    // a set is let go of whole, and so is a walk
    for (const name of ['dough', 'bread']) await page.press(page.middleOf(name), { shiftKey: true });
    await page.press(page.middleOf('dough'), { altKey: true });
    expect(page.faded()).not.toEqual([]);
    await page.press(EMPTY);
    expect([page.selected(), page.selectedLines(), page.faded()]).toEqual([[], [], []]);
    const landed = page.session.log.records.length;
    await page.press(EMPTY);
    expect(page.session.log.records).toHaveLength(landed);
    expect(document.querySelector('.vzf-live-region')!.textContent).toContain('Nothing is selected here.');
  });
});

describe.each([['text'], ['number'], ['date']] as const)('a tree, where an edge is keyed by the item it ends at, on %s keys', (tree) => {
  it('records the key the row holds, adds a second one, and draws both as selected', async () => {
    const page = await open({ tree, renderer: { edgeKeyField: 'makes' } });
    const made = page.steps.map(({ makes }) => makes);
    expect(page.lines()).toHaveLength(5);
    await page.press(page.middleOfLine(3));
    expect(page.last()).toMatchObject({ viewId: 'recipe~steps', kind: 'point', field: 'makes', value: made[3] });
    expect(typeof page.last().value).toBe({ text: 'string', number: 'number', date: 'object' }[tree]);
    expect(page.selectedLines()).toEqual([3]);
    await page.press(page.middleOfLine(2), { shiftKey: true });
    expect(page.last()).toMatchObject({ kind: 'match', value: { values: [made[3], made[2]] } });
    expect(page.selectedLines()).toEqual([2, 3]);
    // the same press again takes it out
    await page.press(page.middleOfLine(2), { shiftKey: true });
    expect(page.selectedLines()).toEqual([3]);
  });
});

describe('the direction is the one the relations declare', () => {
  const tips = (el: HTMLElement) => [...el.querySelectorAll('.vzf-net-edge polygon')].map((head) => head.getAttribute('points')!.split(' ')[0]);

  it('whichever way round the layer binds its two channels, and also when it binds neither', async () => {
    const [plain, reversed, unbound] = [await open(), await open({ bound: 'reversed' }), await open({ bound: 'not at all' })];
    expect(tips(plain.el)).toHaveLength(12);
    expect(tips(reversed.el)).toEqual(tips(plain.el));
    expect(tips(unbound.el)).toEqual(tips(plain.el));
    // a walk lands the same act from each of them
    for (const page of [plain, reversed, unbound]) {
      await page.press(page.middleOf('bread'), { altKey: true });
      expect(page.last()).toMatchObject({ kind: 'neighbourhood', value: { seed: 'bread', ids: ['bread', 'dough', 'toast'] } });
      expect(page.last()).toEqual({ ...plain.last(), id: page.last().id, ts: page.last().ts });
    }
  });

  it('gives the directed walks in plain words, and only then', async () => {
    const choices = (el: HTMLElement) => [...el.querySelectorAll('option')].map((option) => option.textContent);
    const page = await open();
    expect(choices(page.el)).toEqual(['neighbours', 'two hops', 'component', 'path', 'what leads here', 'what this reaches']);
    for (const [pick, ids] of [['4', ['flour', 'water', 'starter', 'dough']], ['5', ['starter', 'dough', 'bread', 'croissant', 'toast']]] as const) {
      act(() => { fireEvent.change(page.el.querySelector('select')!, { target: { value: pick } }); });
      await page.press(page.middleOf('dough'), { altKey: true });
      expect([...(page.last().value as { ids: string[] }).ids].sort()).toEqual([...ids].sort());
      await page.press(EMPTY);
    }
    const none = await open({ ends: 'none' });
    expect(choices(none.el)).toEqual(['neighbours', 'two hops', 'component', 'path']);
    expect([none.svg().getAttribute('role'), tips(none.el)]).toEqual(['group', []]); // the classic chart
  });

  it('leaves an edge without a press unless its key was named, also when the layer binds a `key` channel', async () => {
    const page = await open();
    await page.press(page.middleOfLine(10));
    expect(page.sent).toEqual([]);
    expect(document.querySelector('.vzf-live-region')!.textContent).toContain('This drawing has no edge layer to select in.');
    const undirected = await open({ ends: 'none', renderer: { edgeKeyField: 'step' } });
    expect(undirected.el.querySelectorAll('polygon')).toHaveLength(0);
    await undirected.press(undirected.middleOfLine(10));
    expect(undirected.selectedLines()).toEqual([10]);
  });
});

describe.each([['text', false], ['number', true]])('boxes on two plain tables with no position in them, on %s keys', (_kind, numbers) => {
  const key = (name: string) => itemKey(name, numbers);
  const open2 = () => open({ numbers, boxes: true, renderer: { node: boxNode(), layout: autoLayout(layered), edgeKeyField: 'step' } });

  it('are placed by the chart, pressed, and drawn the same after a step back and a replay, with nothing about places in the record', async () => {
    const page = await open2();
    expect(page.session.log.records).toEqual([]);
    expect(page.el.querySelectorAll('.vzf-net-box')).toHaveLength(9);
    expect(page.node('flour').querySelector('.vzf-net-box-name')!.textContent).toBe('flour');
    expect(page.lines()).toHaveLength(12);
    // from top to bottom, as the steps point
    const y = (name: string) => page.middleOf(name).clientY;
    expect(y('flour')).toBeLessThan(y('bread'));
    expect(y('bread')).toBeLessThan(y('toast'));
    const map = () => [...page.el.querySelectorAll('[data-node], .vzf-net-edge path')].map((mark) => mark.getAttribute('transform') ?? mark.getAttribute('d'));
    const places = map();

    await page.press(page.middleOf('dough'));
    expect(page.last()).toMatchObject({ viewId: 'recipe~items', kind: 'point', field: 'item', value: key('dough') });
    expect(page.selected()).toEqual([String(key('dough'))]);
    await page.press(page.middleOfLine(11));
    expect(page.last()).toMatchObject({ viewId: 'recipe~steps', kind: 'point', field: 'step', value: numbers ? 111 : 's11' });
    expect(page.selectedLines()).toEqual([11]);
    const pressed = page.last().id, drawn = page.el.innerHTML;
    await page.press(page.middleOf('dough'), { altKey: true });
    const walked = page.el.innerHTML;
    expect(map()).toEqual(places);

    await act(async () => { await page.view.seek(pressed); });
    await page.settle();
    expect(page.el.innerHTML).toBe(drawn);
    const again = page.dashboard.createSession({ as: 'user' });
    expect(await again.replay(JSON.parse(JSON.stringify(page.session.log.records)))).toMatchObject({ ok: true, landed: 3 });
    const el = document.body.appendChild(document.createElement('div'));
    const replayed = await page.draw(el, again);
    pages.push(replayed);
    await replayed.settle();
    expect(el.innerHTML).toBe(walked);
    expect(new Set(page.session.log.records.map(({ kind }) => kind))).toEqual(new Set(['point', 'neighbourhood']));
  });

  it('say all of themselves to the keyboard, and only their names at the ends of a line', async () => {
    const page = await open2();
    await page.settle(() => { act(() => page.svg().focus()); });
    await page.key('Home');
    const said = () => document.querySelector('.vzf-live-region')!.textContent!;
    expect(said()).toContain('flour · rye and wheat from the mill by the river · in stock (good) · 12. 0 edges in, 2 out.');
    await page.key('ArrowRight');
    expect(said()).toMatch(/Edge from flour to (starter|dough)\.$/);
  });
});
