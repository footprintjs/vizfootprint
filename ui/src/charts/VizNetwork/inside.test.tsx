// @vitest-environment jsdom
import { cleanup, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { ASKS, shopDef } from '../../adapter/shop.fixture.js';
import { drawShop } from './inside.fixture.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); document.body.innerHTML = ''; vi.restoreAllMocks(); });

const ALL = ['f1', 'f2', 'f3', 'f4', 'f5'];
/** What a step leaves behind: the acts so far, the way in, what is drawn, what is chosen, and the rows of the table that follows. */
const after = async (shop: Awaited<ReturnType<typeof drawShop>>) => [shop.steps(), shop.path(), shop.marks(), shop.chosen(), await shop.faults()];

describe('a walk through the shop, one act for each step', () => {
  const FIRST = ['front', 'back', 'van'], BACK = ['bakery', 'store', 'front', 'van'], BAKERY = ['oven', 'mixer', 'front', 'store'], STORE = ['shelf', 'front', 'bakery', 'van'];
  it('with a pointer: in twice, a node, a box beside, back in time, undone, and out', async () => {
    const shop = await drawShop();
    expect(await after(shop)).toEqual([0, ['All'], FIRST, [], ALL]);
    await shop.press('back');
    expect(await after(shop)).toEqual([1, ['All', 'back'], BACK, [], ['f1', 'f2', 'f4', 'f5']]);
    await shop.press('bakery');
    expect(await after(shop)).toEqual([2, ['All', 'back', 'bakery'], BAKERY, [], ['f1', 'f2', 'f5']]);
    await shop.press('oven');
    expect(await after(shop)).toEqual([3, ['All', 'back', 'bakery'], BAKERY, ['oven'], ['f1', 'f2']]);
    const chosen = shop.session.commits('path').at(-1)!.id;
    await shop.press('store');
    expect(await after(shop)).toEqual([4, ['All', 'back', 'store'], STORE, [], ['f4']]);
    const jumped = shop.session.commits('path').at(-1)!.id;
    await shop.settle(() => shop.view.seek(chosen));
    expect((await after(shop)).slice(1)).toEqual([['All', 'back', 'bakery'], BAKERY, ['oven'], ['f1', 'f2']]);
    await shop.settle(() => shop.view.returnToNow());
    await shop.settle(() => shop.view.undo(jumped));
    expect((await after(shop)).slice(1)).toEqual([['All', 'back', 'bakery'], BAKERY, ['oven'], ['f1', 'f2']]);
    const steps = shop.steps();
    await shop.pressStep('back');
    expect(await after(shop)).toEqual([steps + 1, ['All', 'back'], BACK, [], ['f1', 'f2', 'f4', 'f5']]);
    await shop.pressStep('All');
    expect(await after(shop)).toEqual([steps + 2, ['All'], FIRST, [], ALL]);
  });

  it('with keys only', async () => {
    const shop = await drawShop();
    const type = async (key: string, mods: object = {}) => { await shop.key(key, mods); return [shop.steps(), shop.ringed(), shop.said()]; };
    await shop.settle(() => shop.svg().focus());
    expect(shop.said()).toMatch(/^The first map\. 2 boxes and 1 node here, 2 lines\. .* Enter opens a box or selects, .* front, 2 inside, press to open\. 0 lines in, 1 out\.$/);
    expect(await type('ArrowRight')).toEqual([0, 'a line', 'front to back, stands for 2 lines.']);
    expect(await type('ArrowRight')).toEqual([0, 'back', 'back, 2 inside, press to open. 2 lines in, 0 out.']);
    expect(await type('Enter')).toEqual([1, 'bakery', 'back. 2 boxes here, 2 beside, 4 lines. bakery, 2 inside, press to open. 1 line in, 1 out.']);
    expect(await type('Enter')).toEqual([2, 'oven', 'back, bakery. 2 nodes here, 2 beside, 3 lines. oven. 2 lines in, 1 out.']);
    expect(await type('Enter')).toEqual([3, 'oven', 'oven. 2 lines in, 1 out. Selected.']);
    expect(await shop.faults()).toEqual(['f1', 'f2']);
    // along the line to the box beside, and into it
    expect(await type('End')).toEqual([3, 'store', 'store, beside this map, 1 inside, press to open. 1 line in, 0 out.']);
    expect(await type('Enter')).toEqual([4, 'shelf', 'back, store. 1 node here, 3 beside, 3 lines. shelf. 3 lines in, 0 out.']);
    expect(await shop.faults()).toEqual(['f4']);
    expect(await type('ArrowUp', { altKey: true })).toEqual([5, 'store', 'back. 2 boxes here, 2 beside, 4 lines. store, 1 inside, press to open. 3 lines in, 0 out.']);
    expect(await type('Delete')).toEqual([5, 'store', 'Nothing is selected here.']);
    expect(await type('ArrowUp', { altKey: true })).toEqual([6, 'back', 'The first map. 2 boxes and 1 node here, 2 lines. back, 2 inside, press to open. 2 lines in, 0 out.']);
    expect(await type('ArrowUp', { altKey: true })).toEqual([6, 'back', 'This is the first map.']);
    expect(await shop.faults()).toEqual(ALL);
    expect(document.activeElement).toBe(shop.svg());
  });

  it('by the assistant, with ordinary selects, and the focus stays where the person is', async () => {
    const shop = await drawShop();
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    const pick = async (field: string, value: unknown) => {
      await shop.pick(field, value);
      expect(document.activeElement).toBe(button);
      return [...await after(shop), shop.said()];
    };
    expect(await pick('area', 'back')).toEqual([1, ['All', 'back'], BACK, [], ['f1', 'f2', 'f4', 'f5'], 'back. 2 boxes here, 2 beside, 4 lines.']);
    expect(await pick('dept', 'bakery')).toEqual([2, ['All', 'back', 'bakery'], BAKERY, [], ['f1', 'f2', 'f5'], 'back, bakery. 2 nodes here, 2 beside, 3 lines.']);
    expect(await pick('place', 'oven')).toEqual([3, ['All', 'back', 'bakery'], BAKERY, ['oven'], ['f1', 'f2'], 'back, bakery. 2 nodes here, 2 beside, 3 lines.']);
    expect(await pick('dept', 'store')).toEqual([4, ['All', 'back', 'store'], STORE, [], ['f4'], 'back, store. 1 node here, 3 beside, 3 lines.']);
    expect(await pick('place', null)).toEqual([5, ['All'], FIRST, [], ALL, 'The first map. 2 boxes and 1 node here, 2 lines.']);
  });
});

describe('a step goes through the emit of its layer', () => {
  it('as the ordinary emission of a chart, whatever it is', async () => {
    const shop = await drawShop();
    const last = () => { const { address, emission: { rawValue, encoding } } = shop.sent.at(-1)!; return [shop.sent.length, address, rawValue, encoding]; };
    await shop.press('back');
    expect(last()).toEqual([1, 'map~places', 'back', { kind: 'point', field: 'area' }]);
    await shop.press('bakery');
    await shop.press('oven');
    expect(last()).toEqual([3, 'map~places', 'oven', { kind: 'point', field: 'place' }]);
    await shop.press('mixer', { shiftKey: true });
    expect(last()).toEqual([4, 'map~places', { values: ['oven', 'mixer'] }, { kind: 'match', field: 'place' }]);
    expect(shop.chosen()).toEqual(['oven', 'mixer']);
    const own = shop.map().edges.findIndex(({ rows }) => !rows);
    await shop.pressLine(own);
    expect(last()).toEqual([5, 'map~asks', 'ask3', { kind: 'point', field: 'ask' }]);
    // a press on nothing lets go of the line first, and then of the nodes. The map stays
    await shop.pressAt({ clientX: 1, clientY: 1 });
    expect(last()).toEqual([6, 'map~asks', null, { kind: 'point', field: 'ask' }]);
    await shop.pressAt({ clientX: 1, clientY: 1 });
    expect(last()).toEqual([7, 'map~places', 'bakery', { kind: 'point', field: 'dept' }]);
    await shop.pressStep('All');
    expect(last()).toEqual([8, 'map~places', null, { kind: 'point', field: 'dept' }]);
    expect([shop.steps(), shop.path()]).toEqual([8, ['All']]);
  });

  it('for a line without a key by its two ends, and back up from a set, a range and a walk', async () => {
    const asks = { rows: ASKS.map(({ from, to }) => ({ from, to })) };
    const shop = await drawShop({ def: shopDef({ asks }) });
    await shop.pick('dept', 'bakery');
    await shop.pressLine(shop.map().edges.findIndex(({ rows }) => !rows));
    expect(shop.sent.at(-1)).toEqual({ address: 'map~asks', emission: { rawValue: ['mixer', 'oven'], encoding: { kind: 'cell', fields: ['from', 'to'] } } });
    await shop.pressAt({ clientX: 1, clientY: 1 });
    expect(shop.sent.at(-1)).toEqual({ address: 'map~asks', emission: { rawValue: null, encoding: { kind: 'cell', fields: ['from', 'to'] } } });
    await shop.pick('place', ['oven', 'mixer']);
    await shop.pressStep('All');
    expect(shop.sent.at(-1)).toEqual({ address: 'map~places', emission: { rawValue: null, encoding: { kind: 'match', field: 'place' } } });
    await shop.settle(async () => {
      await shop.session.dispatch({ verb: 'filter', viewId: 'map~places', field: 'size', range: [2, 3], cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } });
      await shop.view.refresh();
    });
    expect(shop.chosen()).toEqual(['front', 'back']); // the till is in one, and the oven and the shelf in the other
    await shop.pressStep('All');
    expect(shop.sent.at(-1)).toEqual({ address: 'map~places', emission: { rawValue: null, encoding: { kind: 'interval', field: 'size' } } });
    expect(shop.path()).toEqual(['All']);
  });

  it('and what the host answers is said: a refusal by its words, on the map and beside the path', async () => {
    const shop = await drawShop({ answer: () => Promise.resolve({ ok: false, sentence: 'Ask the shop first.' }) });
    await shop.press('back');
    expect([shop.path(), shop.said()]).toEqual([['All'], 'Ask the shop first.']);
    const nameless = await drawShop({ answer: () => ({ ok: false }) });
    await nameless.press('back');
    expect(nameless.said()).toBe('This step was refused, and nobody said why.');
  });

  it('and nothing is claimed for a host that returns nothing: the map that opens speaks for itself', async () => {
    const shop = await drawShop({ answer: (emit) => { void emit(); } });
    await shop.settle(() => shop.svg().focus());
    await shop.press('back');
    expect([shop.steps(), shop.path(), shop.said()]).toEqual([1, ['All', 'back'], 'back. 2 boxes here, 2 beside, 4 lines.']);
    await shop.pressStep('All');
    expect([shop.steps(), shop.path(), shop.note()]).toEqual([2, ['All'], '']);
  });

  it('once for two presses in a row, and never for a map that opened between them', async () => {
    const shop = await drawShop();
    await shop.press('back');
    // the second press of a double click falls on what has opened under it
    await shop.press('bakery');
    const under = shop.placeOf('oven');
    expect(under).toEqual(shop.placeOf('oven'));
    await shop.pressAt(under, { quick: true });
    expect([shop.steps(), shop.chosen()]).toEqual([2, []]);
    await shop.settle(() => { for (const _ of [1, 2, 3]) fireEvent.click(shop.el.querySelectorAll('nav button')[1]!); });
    expect([shop.steps(), shop.path()]).toEqual([3, ['All', 'back']]);
  });

  it('and what the maps answer is the same object while nothing in it changed', async () => {
    const shop = await drawShop();
    const first = shop.maps.getState();
    expect(shop.maps.getState()).toBe(first);
    // a pick in another chart changes the view and not the map
    await shop.settle(async () => {
      await shop.session.dispatch({ verb: 'select', viewId: 'faults~rows', field: 'place', value: 'oven', cause: { requestedBy: 'user', computedBy: 'user', intent: 'test' } });
      await shop.view.refresh();
    });
    expect(shop.maps.getState()).toBe(first);
    await shop.press('back');
    expect(shop.maps.getState()).not.toBe(first);
  });

  it('and where a map has no answer, words say so once and nothing is sent', async () => {
    const shop = await drawShop();
    await shop.press('back', { altKey: true });
    expect(shop.said()).toBe('A walk cannot start on a map of boxes. Nothing was recorded.');
    await shop.pressLine(0);
    expect(shop.said()).toBe('This line stands for 2 lines from deeper inside, so it cannot be selected. Open a box it ends at to see where they go. Nothing was recorded.');
    expect([shop.sent, shop.steps(), shop.el.querySelector('select')]).toEqual([[], 0, null]);
  });
});
