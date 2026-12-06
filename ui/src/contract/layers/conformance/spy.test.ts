// @vitest-environment jsdom
/**
 * THE SPY ON ITS OWN: the doors the checker drives it through, before and
 * after a mount.
 *
 * | case                                 | before | after                                              |
 * |--------------------------------------|--------|----------------------------------------------------|
 * | watched before any mount             | —      | the call runs, and nothing is recorded             |
 * | stopped before any mount             | —      | nothing to stop; no throw                          |
 * | mounted twice                        | —      | one observer, watching against the newest `<g>`    |
 * | a watched call inside a watched call | —      | watched once: a listener is recorded once          |
 */
import { describe, expect, it } from 'vitest';
import type { MarkDraw } from '../../markDraw.js';
import type { LayerContext } from '../types.js';
import { dots, SVG } from './conformance.coverage.helpers.js';
import { spyOn } from './spy.js';

const draw = { rows: [], encodings: {}, hover: null, callbacks: { emit: () => {}, hover: () => {}, navigate: () => {}, reencodeRequest: () => {} } } as unknown as MarkDraw;
const context: LayerContext = { report: () => {} };

describe('the spy before and after a mount', () => {
  it('watched before any mount, the call runs and nothing is recorded; stopped, nothing throws', () => {
    const spy = spyOn(dots());
    expect(spy.watch(() => document.body.setAttribute('data-early', 'yes'))).toBeUndefined();
    expect(spy.record.outside).toEqual([]);
    expect(() => spy.stop()).not.toThrow();
    document.body.removeAttribute('data-early');
  });

  it('a watched call inside a watched call is watched once: its listener is recorded once, and removed once', () => {
    const spy = spyOn(dots());
    const svg = document.createElementNS(SVG, 'svg');
    const g = document.createElementNS(SVG, 'g');
    svg.append(g);
    document.body.append(svg);
    spy.adapter.mount(g, draw, {}, context);
    const listener = (): void => {};
    spy.watch(() => spy.watch(() => document.addEventListener('keydown', listener)));
    expect(spy.record.listeners.map((one) => one.type)).toEqual(['keydown']);
    spy.watch(() => spy.watch(() => document.removeEventListener('keydown', listener)));
    expect(spy.record.listeners).toEqual([]);
    spy.stop();
    document.body.replaceChildren();
  });

  it('mounted twice, it watches against the newest <g>', () => {
    const spy = spyOn(dots());
    const [first, second] = [0, 1].map(() => {
      const svg = document.createElementNS(SVG, 'svg');
      const g = document.createElementNS(SVG, 'g');
      svg.append(g);
      document.body.append(svg);
      return g;
    });
    spy.adapter.mount(first!, draw, {}, context).unmount();
    spy.adapter.mount(second!, draw, {}, context);
    spy.watch(() => first!.setAttribute('data-old', 'yes'));
    expect(spy.record.g).toBe(second);
    expect(spy.record.outside).toEqual(['the attribute "data-old" of <g>']);
    spy.stop();
    document.body.replaceChildren();
  });
});
