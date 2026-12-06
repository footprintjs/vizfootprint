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
 */
import { afterEach, describe, expect, it } from 'vitest';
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
    expect(detailOf(report, 'hover')).toBe('no case was judged: "run" did not draw; "gap" names no hover — honestly skipped');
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
    await checkLayerAdapter(dots({ mount: () => { throw new Error('boom'); } }), CASES);
    await checkLayerAdapter(dots(), CASES);
    expect([console.warn, console.error, EventTarget.prototype.addEventListener, EventTarget.prototype.removeEventListener]).toEqual([warn, error, addEventListener, removeEventListener]);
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
    expect(detailOf(report, 'callbacks')).toBe('on one case, nothing acted while it was drawn or hovered, and a click on every element emitted nothing');
    expect(detailOf(report, 'words')).toBe('on one case, its description was words, the same each time, held every word the case asked for, and named its mount');
  });

  it('a whole-facts adapter with a declared extent passes', async () => {
    const report = await checkLayerAdapter(dots({ facts: () => ({ ...FACTS, extent: [{ x: [12] }] }) }), CASES);
    expect(report.steps.filter((one) => !one.ok)).toEqual([]);
  });
});
