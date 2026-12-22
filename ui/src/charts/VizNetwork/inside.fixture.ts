/** The chart of the small shop in jsdom: its marks, its path and what is said, and a person who presses and types. */
import { act, createEvent, fireEvent } from '@testing-library/react';
import { expect, vi } from 'vitest';
import type { NetworkMap } from 'vizfootprint/interaction';
import { mountShop, type ShopChartOptions } from './inside.coverage.helpers.js';

const inAct = async (change: () => Promise<void>) => { await act(change); };
const numbers = (text: string) => text.match(/-?[\d.]+/g)!.map(Number);

export async function drawShop(options: ShopChartOptions = {}, el = document.body.appendChild(document.createElement('div'))) {
  const answers: Promise<unknown>[] = [];
  const { answer = (emit) => emit() } = options;
  const shop = await mountShop(el, { ...options, within: inAct, answer: (emit) => {
    const said = answer(() => { const landed = emit(); answers.push(landed); return landed; });
    answers.push(Promise.resolve(said));
    return said;
  } });
  const { session, view, maps } = shop;

  /** Do it, and wait until every step has landed, its rows are read and the page shows them. */
  async function settle(change: () => unknown = () => undefined) {
    await act(async () => {
      await change();
      for (let seen = -1; seen !== answers.length;) {
        seen = answers.length;
        await new Promise((done) => { setTimeout(done, 0); });
        await Promise.allSettled(answers);
      }
      await vi.waitFor(() => { expect(maps.getState().status).not.toBe('loading'); }, { interval: 1 });
    });
  }
  await settle();
  const svg = () => el.querySelector<SVGSVGElement>('svg.vzf-net-picture')!;
  const markOf = (id: string) => el.querySelector(`[data-node="${id}"]`)!;
  const placeOf = (id: string) => { const [clientX, clientY] = numbers(markOf(id).getAttribute('transform')!) as [number, number]; return { clientX, clientY }; };
  const pointer = { pointerId: 1, isPrimary: true, button: 0 };
  let clock = 0; // a person who presses slowly: two presses are a double click only when a test says so
  /** A press that waits for nothing. */
  const tap = (at: object, { quick = false, ...mods }: { readonly quick?: boolean } = {}) => {
    clock += quick ? 100 : 1000;
    for (const type of ['pointerDown', 'pointerUp'] as const) fireEvent(svg(), Object.defineProperty(createEvent[type](svg(), { ...at, ...mods, ...pointer }), 'timeStamp', { value: clock }));
  };
  const pressAt = (at: object, how: { readonly quick?: boolean } = {}) => settle(() => { tap(at, how); });
  const middleOf = (at: number) => { const [x, y, ...rest] = numbers(el.querySelectorAll('[data-edge]')[at]!.querySelector('path')!.getAttribute('d')!) as [number, number]; const [toX, toY] = rest.slice(-2) as unknown as [number, number]; return { clientX: (x + toX) / 2, clientY: (y + toY) / 2 }; };
  return {
    ...shop, el, svg, settle, markOf, placeOf, tap, pressAt, middleOf,
    /** Every node and box that is drawn, by its id. */
    marks: () => [...el.querySelectorAll('[data-node]')].map((mark) => mark.getAttribute('data-node')!),
    lines: () => el.querySelectorAll('[data-edge]').length,
    dim: () => [...el.querySelectorAll('[data-node]')].filter((mark) => mark.querySelector('.vzf-dim')).map((mark) => mark.getAttribute('data-node')!),
    chosen: () => [...el.querySelectorAll('[data-node]')].filter((mark) => mark.querySelector('.vzf-selected')).map((mark) => mark.getAttribute('data-node')!),
    ringed: () => { const mark = el.querySelector('.vzf-net-ring')?.closest('[data-node], [data-edge]'); return mark && (mark.getAttribute('data-node') ?? 'a line'); },
    path: () => [...el.querySelectorAll('nav button')].map((step) => step.textContent),
    steps: () => session.commits('path').length,
    map: () => (maps.getState() as { readonly map: NetworkMap }).map,
    press: (id: string, mods: object = {}) => pressAt(placeOf(id), mods),
    pressLine: (at: number, mods: object = {}) => pressAt(middleOf(at), mods),
    pressStep: (name: string) => settle(() => fireEvent.click([...el.querySelectorAll('nav button')].find((step) => step.textContent === name)!)),
    key: (key: string, mods: object = {}) => settle(() => fireEvent.keyDown(svg(), { key, ...mods })),
    over: (at: object) => { fireEvent.pointerMove(svg(), { ...at, ...pointer }); return el.querySelector('g > title')?.textContent; },
    /** The words of the live region now. */
    said: () => document.querySelector('.vzf-live-region')?.textContent,
    note: () => el.querySelector('nav [role="status"]')!.textContent,
    faults: async () => { const answer = await session.viewQuery({ viewId: 'faults~rows' }); return (answer as unknown as { readonly rows: readonly { readonly fault: string }[] }).rows.map(({ fault }) => fault); },
    async pick(field: string, value: unknown) {
      await settle(async () => {
        expect(await session.dispatch({ verb: 'select', viewId: 'map~places', field, ...(Array.isArray(value) ? { values: value } : { value }), cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } } as never)).toMatchObject({ ok: true });
        await view.refresh();
      });
    },
  };
}
