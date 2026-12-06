// @vitest-environment jsdom
/**
 * THE CHECK ITSELF: it never throws for an adapter, puts back what it watches,
 * and says what it judged in words that are true for every count.
 *
 * | case                                                     | before | after                                                         |
 * |----------------------------------------------------------|--------|---------------------------------------------------------------|
 * | no case                                                  | —      | `draws` fails: pass at least one case; the rest not judged    |
 * | every case fails to draw                                 | —      | `draws` fails; each other step says it judged no case         |
 * | facts whose fields throw when read                       | —      | `draws` fails in words; the check returns a report            |
 * | a hook that throws, the console and listeners watched    | —      | the console and `addEventListener` are the page's own after   |
 * | listeners it adds and removes (bubble, capture, options) | —      | `lifecycle` holds                                             |
 * | a listener on the window, left                           | —      | `lifecycle` fails, naming the window                          |
 * | two cases it cannot draw, two with no hover              | —      | plural words: "were said", "name no hover"                    |
 * | a case with one row and no next rows                     | —      | updated to no rows                                            |
 * | a hostile adapter, list of cases or case (null, a Proxy, a throwing getter, wrong types) | threw | `draws` fails in words; the check returns a report |
 * | a click's debounced emit, an interval or frame loop stopped at unmount, a timer set and cleared | — | every step holds          |
 * | a clear of the page's own timer                          | —      | the page clears it                                            |
 * | a timer set before the check fires during it             | "on a pointer hover": guessed | an act the check could not tie to a phase       |
 * | the caller's test fakes the timers (`vi.useFakeTimers()`) | the check never finished | it finishes, judging as with real timers; no fake timer is left |
 * | a class adapter whose hooks read `this`                  | —      | every step holds                                              |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MarkDraw } from '../../markDraw.js';
import type { LayerAdapter } from '../types.js';
import { CASES, dots, FACTS } from './conformance.coverage.helpers.js';
import { checkLayerAdapter } from './index.js';
import type { LayerConformanceCase } from './types.js';

afterEach(() => {
  document.body.innerHTML = '';
});

const detailOf = (report: Awaited<ReturnType<typeof checkLayerAdapter>>, step: string): string => report.steps.find((one) => one.step === step)!.detail;

describe('the check never throws for an adapter', () => {
  it('with no case, says to pass one', async () => {
    const report = await checkLayerAdapter(dots(), []);
    expect(report.ok).toBe(false);
    expect(report.steps.map((one) => [one.step, one.ok, one.detail])).toEqual([
      ['draws', false, 'no case was given — pass at least one case to check the adapter on'],
      ...['callbacks', 'warnings', 'words', 'facts', 'hover', 'lifecycle'].map((step) => [step, true, 'no case was given — not judged']),
    ]);
  });

  it('when no case draws, every other step says it judged none', async () => {
    const report = await checkLayerAdapter(dots({ mount: () => { throw new Error('boom'); } }), CASES);
    expect(report.steps.filter((one) => !one.ok).map((one) => one.step)).toEqual(['draws']);
    expect(detailOf(report, 'callbacks')).toBe('no case was judged: "run", "gap" did not draw — honestly skipped');
    expect(detailOf(report, 'hover')).toBe('no case was judged: "run", "gap" did not draw — honestly skipped');
  });

  it('when its facts throw as they are read, says so in words', async () => {
    const hostile = new Proxy({}, { get: () => { throw new Error('no reading'); } });
    const report = await checkLayerAdapter(dots({ facts: () => hostile }), CASES.slice(0, 1));
    expect(report.ok).toBe(false);
    expect(detailOf(report, 'draws')).toContain('case "run": asking the dot adapter threw "no reading".');
    expect(detailOf(report, 'draws')).toContain('case "run": drawing it through the frame threw "no reading".');
  });

  it('puts the console and the page’s listeners back, even when a hook throws', async () => {
    const { warn, error } = console;
    const { addEventListener, removeEventListener } = EventTarget.prototype;
    const timers = [globalThis.setTimeout, globalThis.setInterval, globalThis.clearTimeout, globalThis.clearInterval];
    const frames = ['requestAnimationFrame', 'cancelAnimationFrame'].map((door) => Object.hasOwn(globalThis, door));
    await checkLayerAdapter(dots({ mount: () => { throw new Error('boom'); } }), CASES);
    await checkLayerAdapter(dots(), CASES);
    expect([console.warn, console.error, EventTarget.prototype.addEventListener, EventTarget.prototype.removeEventListener]).toEqual([warn, error, addEventListener, removeEventListener]);
    expect([globalThis.setTimeout, globalThis.setInterval, globalThis.clearTimeout, globalThis.clearInterval]).toEqual(timers);
    expect(['requestAnimationFrame', 'cancelAnimationFrame'].map((door) => Object.hasOwn(globalThis, door))).toEqual(frames);
  });
});

describe('listeners outside its <g>', () => {
  it.each([
    { name: 'bubbling', options: undefined },
    { name: 'capture as true', options: true },
    { name: 'capture in options', options: { capture: true } },
  ])('added at mount and removed at unmount ($name): nothing is left', async ({ options }) => {
    const listener = (): void => {};
    const adapter: LayerAdapter = dots({
      mount: () => document.addEventListener('keydown', listener, options),
      unmount: (g) => {
        // the other capture phase is a different listener: removing it leaves this one standing
        document.removeEventListener('keydown', listener, options === undefined ? true : false);
        document.removeEventListener('keydown', listener, options);
        g.replaceChildren();
      },
    });
    const report = await checkLayerAdapter(adapter, CASES);
    expect(report.steps.filter((one) => !one.ok)).toEqual([]);
  });

  it('a listener on the window, left, is named', async () => {
    const report = await checkLayerAdapter(dots({ mount: () => window.addEventListener('resize', () => {}) }), CASES.slice(0, 1));
    expect(detailOf(report, 'lifecycle')).toBe('case "run": unmount left a "resize" listener on the window.');
  });
});

describe('the words count what was judged', () => {
  const gaps: readonly LayerConformanceCase[] = [
    { ...CASES[1]!, name: 'first gap' },
    { ...CASES[1]!, name: 'second gap' },
  ];

  it('two cases it cannot draw were said; two cases name no hover', async () => {
    const report = await checkLayerAdapter(dots(), gaps);
    expect(report.ok).toBe(true);
    expect(detailOf(report, 'warnings')).toBe("on 2 cases, every report was a list of sentences, none went to the console or into its box, and the 2 cases holding a value it cannot draw were said in the frame's list");
    expect(detailOf(report, 'hover')).toBe('no case was judged: "first gap", "second gap" name no hover — honestly skipped');
  });

  it('a case with nothing it cannot draw is not judged on saying one', async () => {
    const report = await checkLayerAdapter(dots(), CASES.slice(0, 1));
    expect(detailOf(report, 'warnings')).toBe('on one case, every report was a list of sentences, none went to the console or into its box, and no case holds a value it cannot draw, so saying one is not judged');
  });

  it('a case of one row, with no next rows, is updated to none, and a click on nothing emits nothing', async () => {
    const report = await checkLayerAdapter(dots(), [{ name: 'one', spec: { kind: 'dot' }, rows: [{ x: 1, y: 1 }], encodings: { x: 'x', y: 'y' } }]);
    expect(report.ok).toBe(true);
    expect(detailOf(report, 'callbacks')).toBe('on one case, nothing acted while it was drawn, hovered or unmounted, nor from a timer, frame or microtask it set then, nor, until the check finished, from work it could not tie to a phase, and a click on every element emitted nothing');
    expect(detailOf(report, 'words')).toBe('on one case, its description was words, the same each time, held every word the case asked for, and named its mount');
  });

  it('a case naming its next rows, and saying it can draw them all, is updated to those rows', async () => {
    const report = await checkLayerAdapter(dots(), [{ ...CASES[0]!, nextRows: [{ x: 1, y: 1, id: 'z' }], cannotDraw: false }]);
    expect(report.steps.filter((one) => !one.ok)).toEqual([]);
  });

  it('where the page has no animation frames, it lends one while it watches, and takes it back', async () => {
    const held = ['requestAnimationFrame', 'cancelAnimationFrame'].map((door) => [door, Object.getOwnPropertyDescriptor(globalThis, door)] as const);
    for (const [door] of held) delete (globalThis as Record<string, unknown>)[door];
    try {
      const report = await checkLayerAdapter(dots({ paint: (g, d) => g.firstElementChild?.addEventListener('pointerover', () => requestAnimationFrame(() => d.callbacks.navigate({ x: [0, 1] }))) }), CASES.slice(0, 1));
      expect(detailOf(report, 'callbacks')).toBe('case "run": it called navigate from an animation frame it set on a pointer hover — an act is a reader\'s gesture, and a hover is never recorded.');
      expect(held.map(([door]) => Object.hasOwn(globalThis, door))).toEqual([false, false]);
    } finally {
      for (const [door, descriptor] of held) if (descriptor !== undefined) Object.defineProperty(globalThis, door, descriptor);
    }
  });

  it('a whole-facts adapter with a declared extent passes', async () => {
    const report = await checkLayerAdapter(dots({ facts: () => ({ ...FACTS, extent: [{ x: [12] }] }) }), CASES);
    expect(report.steps.filter((one) => !one.ok)).toEqual([]);
  });
});

const boom = (): never => {
  throw new Error('boom');
};
const hostile = new Proxy({}, { get: boom, ownKeys: boom, getPrototypeOf: boom });
const run = CASES[0]!;

describe('hostile inputs are answered in words, never thrown', () => {
  it.each([
    { name: 'a null adapter', adapter: null, says: 'the adapter is null, not an object with a kind and its hooks' },
    { name: 'a number', adapter: 42, says: 'the adapter is a number, not an object with a kind and its hooks' },
    { name: 'a Proxy that throws', adapter: hostile, says: 'reading the adapter threw "boom"' },
    { name: 'a kind getter that throws', adapter: { get kind(): string { return boom(); } }, says: 'reading the adapter threw "boom"' },
    { name: 'no kind', adapter: { ...dots(), kind: '' }, says: 'the adapter names no kind — give the chartKind it draws as text' },
    { name: 'a hook missing', adapter: { ...dots(), mount: undefined }, says: "the dot adapter's mount is not a function" },
    { name: 'two hooks wrong', adapter: { ...dots(), check: 1, seriesKey: 'x' }, says: "the dot adapter's check, seriesKey are not a function" },
  ])('the adapter: $name', async ({ adapter, says }) => {
    const report = await checkLayerAdapter(adapter as never, CASES);
    expect(report.ok).toBe(false);
    expect(report.steps.map((one) => [one.step, one.ok, one.detail])).toEqual([
      ['draws', false, says],
      ...['callbacks', 'warnings', 'words', 'facts', 'hover', 'lifecycle'].map((step) => [step, true, 'nothing was checked — not judged']),
    ]);
  });

  it.each([
    { name: 'null', cases: null, says: 'the cases are null, not a list' },
    { name: 'text', cases: 'run', says: 'the cases are a string, not a list' },
    { name: 'an object', cases: { run }, says: 'the cases are an object, not a list' },
    { name: 'a list whose reading throws', cases: new Proxy([], { get: boom }), says: 'reading the cases threw "boom"' },
  ])('the list of cases: $name', async ({ cases, says }) => {
    const report = await checkLayerAdapter(dots(), cases as never);
    expect(report.steps[0]).toEqual({ step: 'draws', ok: false, detail: says });
    expect(report.ok).toBe(false);
  });

  it.each([
    { name: 'null', c: null, says: 'case [1]: it is null, not a case.' },
    { name: 'a Proxy that throws', c: hostile, says: 'case [1]: reading it threw "boom".' },
    { name: 'a name getter that throws', c: { get name(): string { return boom(); } }, says: 'case [1]: reading it threw "boom".' },
    { name: 'no name', c: { ...run, name: 7 }, says: 'case [1]: its name is not text — name each case.' },
    { name: 'a rows getter that throws', c: { ...run, name: 'late', get rows(): never { return boom(); } }, says: 'case "late": reading it threw "boom".' },
    {
      name: 'every field of the wrong type',
      c: { name: 'odd', spec: null, rows: 'x', encodings: null, frame: 1, nextRows: 2, cannotDraw: 'yes', words: [1], hover: { keys: 'a', all: 1, some: 0 } },
      says: 'case "odd": its spec is not an object; its rows are not a list; its encodings are not an object; its frame is not an object; its nextRows are not a list; its cannotDraw is not true or false; its words are not a list of text; its hover is not { keys: a list of text, all: a count, some: a count }.',
    },
    { name: 'a hover that is not an object', c: { ...run, name: 'flat', hover: 5 }, says: 'case "flat": its hover is not { keys: a list of text, all: a count, some: a count }.' },
    { name: 'a hover count below zero', c: { ...run, name: 'less', hover: { keys: [], all: -1, some: 0 } }, says: 'case "less": its hover is not { keys: a list of text, all: a count, some: a count }.' },
  ])('one case: $name; the case beside it is still judged', async ({ c, says }) => {
    const report = await checkLayerAdapter(dots(), [run, c] as never);
    expect(report.steps.filter((one) => !one.ok).map((one) => [one.step, one.detail])).toEqual([['draws', says]]);
    expect(report.steps.find((one) => one.step === 'callbacks')!.detail).toContain('(not judged: ');
  });

  it('a case read once: a getter is asked once, and its later answers are never seen', async () => {
    let asked = 0;
    const once = { ...run, get rows() { asked += 1; return asked === 1 ? run.rows : boom(); } };
    const report = await checkLayerAdapter(dots(), [once]);
    expect(report.ok).toBe(true);
    expect(asked).toBe(1);
  });
});

describe('a layer a later draw fails is not judged on what it no longer draws', () => {
  it('an update that throws as the hover clears, with nodes left behind: draws and lifecycle fail, the hover is not blamed', async () => {
    let hovered = false;
    const adapter = dots({
      update: (d) => {
        if (hovered && d.hover === null) boom();
        hovered = d.hover !== null;
      },
      unmount: () => {},
    });
    const report = await checkLayerAdapter(adapter, CASES.slice(0, 1));
    expect(report.steps.filter((one) => !one.ok).map((one) => one.step)).toEqual(['draws', 'lifecycle']);
    expect(detailOf(report, 'hover')).toBe('no case was judged: "run" stopped drawing — honestly skipped');
  });
});

describe('deferred work a good adapter does', () => {
  it.each([
    { name: "a click's debounced emit", adapter: dots({ click: (d, r) => void setTimeout(() => d.callbacks.emit({ rawValue: r['x'], encoding: { kind: 'point', field: 'x' } }), 200) }) },
    {
      name: 'an interval and an animation loop, stopped at unmount',
      adapter: (() => {
        let interval: ReturnType<typeof setInterval> | undefined;
        let frame = 0;
        return dots({
          mount: () => {
            interval = setInterval(() => {}, 1000);
            const loop = (): void => void (frame = requestAnimationFrame(loop));
            loop();
          },
          unmount: (g) => {
            clearInterval(interval);
            cancelAnimationFrame(frame);
            g.replaceChildren();
          },
        });
      })(),
    },
    { name: 'a timer set and cleared in one hook', adapter: dots({ update: () => clearTimeout(setTimeout(boom, 0)) }) },
  ])('$name: every step holds', async ({ adapter }) => {
    const report = await checkLayerAdapter(adapter, CASES);
    expect(report.steps.filter((one) => !one.ok)).toEqual([]);
  });

  it("a clear of the page's own timer is the page's", async () => {
    let fired = false;
    const page = setTimeout(() => (fired = true), 0);
    const report = await checkLayerAdapter(dots({ mount: () => { clearTimeout(page); cancelAnimationFrame(-1); } }), CASES.slice(0, 1));
    expect(report.ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(fired).toBe(false);
  });

  it('a timer set before the check is never tied to a phase', async () => {
    let emit: MarkDraw['callbacks']['emit'] | undefined;
    const early = setTimeout(() => emit?.({ rawValue: 1, encoding: { kind: 'point', field: 'x' } }), 0);
    const report = await checkLayerAdapter(dots({ paint: (_g, d) => void (emit ??= d.callbacks.emit) }), CASES.slice(0, 1));
    clearTimeout(early);
    expect(detailOf(report, 'callbacks')).toBe("case \"run\": it called emit from deferred work the check could not tie to a phase (a promise, or a timer set outside its watch) — act in a reader's gesture, or from a timer, frame or microtask set in one.");
  });
});

describe('an adapter written as a class', () => {
  it('has its hooks called on itself, as the frame calls them', async () => {
    class Dots {
      readonly kind = 'dot';
      readonly inner = dots();
      check(spec: unknown) { return this.inner.check(spec as never); }
      facts(spec: unknown, rows: never, encodings: never) { return this.inner.facts(spec, rows, encodings); }
      describe(spec: unknown, rows: never, encodings: never) { return this.inner.describe(spec, rows, encodings); }
      mount(g: SVGGElement, draw: MarkDraw, spec: unknown, context: never) { return this.inner.mount(g, draw, spec, context); }
    }
    const report = await checkLayerAdapter(new Dots() as unknown as LayerAdapter, CASES);
    expect(report.steps.filter((one) => !one.ok)).toEqual([]);
  });
});

describe('under a caller\'s fake timers', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { name: 'a plain adapter', adapter: dots(), steps: [] },
    { name: "a click's debounced emit", adapter: dots({ click: (d, r) => void setTimeout(() => d.callbacks.emit({ rawValue: r['x'], encoding: { kind: 'point', field: 'x' } }), 200) }), steps: [] },
    { name: 'an emit from a hover timer', adapter: dots({ paint: (g, d) => g.firstElementChild?.addEventListener('pointerover', () => void setTimeout(() => d.callbacks.navigate({ x: [0, 1] }), 10)) }), steps: ['callbacks'] },
  ])('$name: the check finishes without advancing them, and judges as with real timers', async ({ adapter, steps }) => {
    vi.useFakeTimers();
    const report = await checkLayerAdapter(adapter, CASES);
    expect(report.steps.filter((one) => !one.ok).map((one) => one.step)).toEqual(steps);
    expect(vi.getTimerCount()).toBe(0);
  });
});
