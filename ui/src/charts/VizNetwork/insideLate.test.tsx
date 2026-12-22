// @vitest-environment jsdom
/**
 * A STEP BACK IN TIME WHILE THE ANSWER IS STILL ON ITS WAY. `view.emit` answers after a whole refresh, so a person may
 * have gone elsewhere by then. Nothing is recorded after that step back, and the keyboard goes to no map that they did
 * not open.
 */
import { act, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { networkPicture } from 'vizfootprint/interaction';
import { ASKS, openShop, shopDef } from '../../adapter/shop.fixture.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { drawShop } from './inside.fixture.js';
import type { ShopChartOptions } from './inside.coverage.helpers.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

type Shop = Awaited<ReturnType<typeof drawShop>>;
const twice = (key: string) => (shop: Shop) => { for (const _ of [1, 2]) fireEvent.keyDown(shop.svg(), { key }); };

describe('a step back before the answer', () => {
  it.each([
    ['a box', 'area', 'back', 'Enter'], ['a node', 'dept', 'bakery', 'Enter'], ['letting go of a node', 'place', 'oven', 'Delete'],
  ])('records nothing more, at any moment after the act landed: two quick keys on %s', async (_, field, value, key) => {
    let late = 0;
    const said = new Set<unknown>();
    for (let ticks = 0; ticks < 60; ticks += 1) {
      const shop = await drawShop();
      const before = shop.steps();
      await shop.pick(field, value);
      const from = shop.session.commits('path').at(-1)!.id;
      await shop.settle(() => shop.svg().focus());
      let then = Infinity;
      await shop.settle(async () => {
        twice(key)(shop);
        for (let tick = 0; tick < ticks; tick += 1) await undefined;
        if (shop.steps() === before + 1) return; // the first of the two has yet to land
        shop.session.seek(from);
        then = shop.session.commits('anywhere').length;
        void shop.view.refresh();
      });
      if (then !== Infinity) {
        late += 1;
        said.add(shop.said());
        expect([ticks, shop.session.commits('anywhere').length]).toEqual([ticks, then]);
      }
      cleanup();
    }
    expect(late).toBeGreaterThan(0);
    expect([...said]).toContain('The dashboard went to another step before this one was sent, so it was not recorded.');
  }, 60_000);

  it('takes the keyboard to no map that somebody else opens then', async () => {
    const rings = new Set<unknown>();
    for (let ticks = 0; ticks < 60; ticks += 1) {
      const shop = await drawShop();
      await shop.pick('area', 'back');
      const from = shop.session.commits('path').at(-1)!.id;
      await shop.settle(() => shop.svg().focus());
      for (let step = 0; step < 6 && shop.ringed() !== 'bakery'; step += 1) await shop.key('ArrowRight');
      expect(shop.ringed()).toBe('bakery');
      let landed = false;
      await shop.settle(async () => {
        fireEvent.keyDown(shop.svg(), { key: 'Enter' });
        for (let tick = 0; tick < ticks; tick += 1) await undefined;
        landed = shop.steps() === 2;
        if (landed) shop.session.seek(from);
        void shop.view.refresh();
      });
      if (landed) {
        expect([ticks, shop.path()]).toEqual([ticks, ['All', 'back']]);
        await shop.pick('area', 'front'); // the assistant's step
        expect(shop.path()).toEqual(['All', 'front']);
        rings.add(shop.ringed() ?? 'nowhere');
      }
      cleanup();
    }
    expect([...rings]).toEqual(['nowhere']); // the bakery is not drawn there
  }, 60_000);

  it('holds back a key that waited while somebody else took a step, also when its own first step was refused', async () => {
    const said: (() => void)[] = [];
    const shop = await drawShop({ answer: (emit) => (said.length ? emit() : new Promise((answer) => { said.push(() => answer({ ok: false, sentence: 'Not now.' })); })) });
    await shop.settle(() => shop.svg().focus());
    for (let step = 0; step < 6 && shop.ringed() !== 'back'; step += 1) fireEvent.keyDown(shop.svg(), { key: 'ArrowRight' });
    fireEvent.keyDown(shop.svg(), { key: 'Enter' });
    fireEvent.keyDown(shop.svg(), { key: 'Enter' });
    await vi.waitFor(() => { expect(said).toHaveLength(1); });
    await shop.session.dispatch({ verb: 'select', viewId: 'map~places', field: 'area', value: 'front', cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } });
    await shop.view.refresh();
    said[0]!();
    await shop.settle();
    expect([shop.sent.length, shop.steps(), shop.said()]).toEqual([1, 1, 'The dashboard went to another step before this one was sent, so it was not recorded.']);
  });

  type Host = 'says what became of it' | 'refuses' | 'loses it';
  /**
   * A press on the back whose answer waits for `tell`. Its step has landed and is drawn, unless the host refuses it, or
   * loses it and says nothing. `unread` landed just before it, and the page had not read that yet.
   */
  async function waiting({ host = 'says what became of it', on, unread }: { readonly host?: Host; readonly on?: ShopChartOptions['on']; readonly unread?: object } = {}) {
    let tell!: () => void;
    const told = new Promise<void>((done) => { tell = done; });
    let first = true;
    const shop = await drawShop({ ...(on && { on }), answer: async (emit) => {
      if (!first) return emit();
      first = false;
      const landed = host === 'refuses' ? { ok: false, sentence: 'Not now.' } : host === 'loses it' ? undefined : await emit();
      await told;
      return landed;
    } });
    const { session, view, svg } = shop;
    for (const value of ['till', 'shelf']) await session.dispatch({ ...FAULT, value });
    const [earlier, start] = session.commits('path').map(({ id }) => id) as [string, string];
    await act(async () => { await view.refresh(); svg().focus(); });
    for (let step = 0; step < 6 && shop.ringed() !== 'back'; step += 1) fireEvent.keyDown(svg(), { key: 'ArrowRight' });
    if (unread) expect(await session.dispatch(unread as never)).toMatchObject({ ok: true });
    fireEvent.keyDown(svg(), { key: 'Enter' });
    if (host === 'says what became of it') await act(async () => { await vi.waitFor(() => { expect(shop.ringed()).toBe('bakery'); }); });
    return { ...shop, earlier, start, tell, again: () => { fireEvent.keyDown(svg(), { key: 'Enter' }); } };
  }
  type Waiting = Awaited<ReturnType<typeof waiting>>;
  const CAUSE = { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } as const;
  const FAULT = { verb: 'select', viewId: 'faults~rows', field: 'place', value: 'oven', cause: CAUSE } as const;
  const land = (change: object) => async ({ session }: Waiting) => { expect(await session.dispatch(change as never)).toMatchObject({ ok: true }); };
  const back = ({ session, start }: Waiting) => { session.seek(start); };
  const further = ({ session, earlier }: Waiting) => { session.seek(earlier); };
  const inTurn = (...steps: readonly ((shop: Waiting) => unknown)[]) => async (shop: Waiting) => { for (const step of steps) await step(shop); };

  it('sends a press that was made after a pick in another chart, while the step before it has no answer', async () => {
    const shop = await waiting();
    await land(FAULT)(shop);
    await act(async () => { await shop.view.refresh(); });
    shop.again();
    shop.tell();
    await shop.settle();
    expect([shop.sent.length, shop.path()]).toEqual([2, ['All', 'back', 'bakery']]);
  });

  it('reads a step that does not say its family, as an older server sends it, as an ordinary one', async () => {
    const { session, view } = openShop();
    const plain = new WeakMap<object, ReturnType<typeof view.getState>>();
    const getState = () => {
      const state = view.getState();
      if (!plain.has(state)) plain.set(state, { ...state, commits: state.commits.map(({ family: _family, ...step }) => step) });
      return plain.get(state)!;
    };
    const shop = await waiting({ on: { session, view: { ...view, getState } } });
    shop.again();
    await land(FAULT)(shop);
    await act(async () => { await shop.view.refresh(); });
    shop.tell();
    await shop.settle();
    expect(shop.sent.length).toBe(2);
  });

  const clear = (...views: readonly string[]) => ({ verb: 'select', viewId: 'selections:clear', clear: views, cause: CAUSE });
  const FRONT = { ...FAULT, viewId: 'map~places', field: 'area', value: 'front' };
  it.each(([
    ['nothing', true, () => undefined],
    ['a pick in another chart', true, land(FAULT)],
    ['several steps in other charts, and a clear of them all', true, inTurn(land(FAULT), land({ ...FAULT, value: 'mixer' }), land(clear('faults~rows')))],
    ['a clear that takes the pick of this map with it', false, inTurn(land(FAULT), land(clear('faults~rows', 'map~places')))],
    ['somebody else\'s step on this map', false, land(FRONT)],
    ['somebody else\'s step on its lines', false, land({ ...FAULT, viewId: 'map~asks', field: 'ask', value: 'ask3' })],
    ['another column on the chart', false, land({ verb: 'reencode', viewId: 'map', channel: 'x', field: 'size', cause: CAUSE })],
    ['a step back in time', false, back],
    ['a step back in time, and a pick in another chart from there', false, inTurn(back, land(FAULT))],
    ['a step back in time, and somebody else\'s step on this map from there', false, inTurn(back, land(FRONT))],
    ['a step further back', false, further],
    ['a pick in another chart, after a refusal', true, land(FAULT), { host: 'refuses' }],
    ['a step back in time, after a refusal', false, further, { host: 'refuses' }],
    ['somebody else\'s step on this map, when the host lost the first and said nothing', false, land(FRONT), { host: 'loses it' }],
    ['the same, with the very value of the first in another column', false, land({ ...FRONT, field: 'dept', value: 'back' }), { host: 'loses it' }],
    ['a pick in another chart, when the host lost the first and said nothing', true, land(FAULT), { host: 'loses it' }],
    ['a pick in another chart that landed before it, and that nobody had read', true, () => undefined, { unread: FAULT }],
    ['somebody else\'s step on this map that landed before it, and that nobody had read', false, () => undefined, { unread: FRONT }],
    ['the same, and a step back to that one', false, ({ session }) => { session.seek(session.commits('path').at(-2)!.id); }, { unread: FRONT }],
  ] satisfies readonly (readonly [string, boolean, (shop: Waiting) => unknown, Parameters<typeof waiting>[0]?])[]).map(([what, goes, change, before]) => ({ what, goes, change, before })))('a key that waits is sent only when the map stands as its own step left it: $what', async ({ goes, change, before }) => {
    const shop = await waiting(before);
    shop.again();
    await change(shop);
    await act(async () => { await shop.view.refresh(); });
    shop.tell();
    await shop.settle();
    expect(shop.sent.length).toBe(goes ? 2 : 1);
    if (!goes) expect(shop.said()).toBe('The dashboard went to another step before this one was sent, so it was not recorded.');
  });

  // the step before is known by what it says, so the record has to say each kind of step as the chart sent it
  const key = (name: string, mods: object = {}) => (shop: Shop) => { fireEvent.keyDown(shop.svg(), { key: name, ...mods }); };
  const ownLine = (shop: Shop) => shop.middleOf(shop.map().edges.findIndex(({ rows }) => !rows));
  const landed = (change: object) => (shop: Shop) => shop.settle(async () => { await land(change)(shop as Waiting); await shop.view.refresh(); });
  const RANGE = { verb: 'filter', viewId: 'map~places', field: 'size', range: [1, 2], cause: CAUSE };
  it.each<[string, (shop: Shop) => unknown, (shop: Shop) => void]>([
    ['point', () => undefined, (shop) => { shop.tap(shop.placeOf('back')); }],
    ['point, let go of', (shop) => shop.pick('area', 'back'), key('ArrowUp', { altKey: true })],
    ['match', (shop) => shop.pick('place', 'oven'), (shop) => { shop.tap(shop.placeOf('mixer'), { shiftKey: true } as object); }],
    ['match, let go of', (shop) => shop.pick('place', ['oven', 'till']), key('Delete')],
    ['cell', (shop) => shop.pick('dept', 'bakery'), (shop) => { shop.tap(ownLine(shop)); }],
    ['cell, let go of', async (shop) => { await shop.pick('dept', 'bakery'); await shop.pressAt(ownLine(shop)); }, key('Delete')],
    ['interval, let go of', landed(RANGE), key('Delete')],
    ['neighbourhood, let go of', landed({ verb: 'select', viewId: 'map~asks', field: 'from', seed: 'oven', cause: CAUSE }), key('Delete')],
  ])('knows its own step again in the record, so a key that waited for it is sent: a %s', async (what, before, first) => {
    let landed = 0, hold: Promise<void> | undefined, tell!: () => void;
    const shop = await drawShop({ def: shopDef({ asks: { rows: ASKS.map(({ from, to }) => ({ from, to })) } }), answer: async (emit) => { const said = await emit(); landed += 1; await hold; return said; } });
    await before(shop);
    await shop.settle(() => shop.svg().focus());
    const [sent, steps, answered] = [shop.sent.length, shop.steps(), landed];
    hold = new Promise((done) => { tell = done; });
    await act(async () => { first(shop); await vi.waitFor(() => { expect(landed).toBe(answered + 1); }); });
    const { kind, value } = shop.session.commits('path').at(-1)!;
    expect(`${kind}${value === null ? ', let go of' : ''}`).toBe(what);
    key('Enter')(shop); // while the first has no answer
    tell();
    await shop.settle();
    expect([shop.sent.length - sent, shop.steps() - steps, shop.said()]).toEqual([2, 2, expect.not.stringContaining('not recorded')]);
  });

  it('does not take somebody else\'s letting go of a range for its own letting go of a pick, when the host lost that and said nothing', async () => {
    let lost: Promise<void> | undefined, tell!: () => void;
    const shop = await drawShop({ answer: async (emit) => { if (!lost) return emit(); await lost; return undefined; } });
    await shop.pick('size', 2);
    await shop.settle(() => shop.svg().focus());
    const sent = shop.sent.length;
    lost = new Promise((done) => { tell = done; });
    key('Delete')(shop);
    key('Enter')(shop);
    await land({ ...RANGE, range: null })(shop as Waiting);
    await act(async () => { await shop.view.refresh(); });
    tell();
    await shop.settle();
    expect([shop.sent.length - sent, shop.said()]).toEqual([1, 'The dashboard went to another step before this one was sent, so it was not recorded.']);
  });

  it('sends keys that no JSON text can hold, as an engine hands over a large whole number', async () => {
    const { maps } = await drawShop(), keys = [2n ** 60n, 2n ** 60n + 1n], sent: unknown[] = [];
    const picture = networkPicture({ directed: true, nodes: keys.map((each, row) => ({ key: each, row })), edges: [] }, [{ x: 0, y: 0, r: 5 }, { x: 50, y: 0, r: 5 }]);
    const press = maps.getState().drawing.bind({ key: 'place', source: 'from', target: 'to' }, false, () => ({ nodes: ({ rawValue }) => { sent.push(rawValue); } }));
    await Promise.all(keys.map((_, node) => press({ kind: 'press', mark: { node } }, picture)));
    expect(sent).toEqual(keys);
  });

  it('holds back no key after a step that was refused, or that the host said nothing about', async () => {
    let asked = 0;
    const refusing = await drawShop({ answer: (emit) => ((asked += 1) === 1 ? Promise.resolve({ ok: false, sentence: 'Not now.' }) : emit()) });
    const silent = await drawShop({ answer: (emit) => { void emit(); } });
    for (const shop of [refusing, silent]) {
      await shop.settle(() => shop.svg().focus());
      for (let step = 0; step < 6 && shop.ringed() !== 'back'; step += 1) await shop.key('ArrowRight');
      await shop.settle(() => twice('Enter')(shop));
      expect([shop.sent.length, shop.steps(), shop.path()]).toEqual([2, 1, ['All', 'back']]);
    }
  });
});
