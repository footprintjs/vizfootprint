/**
 * How a chart's marks are cut into slices (`slices.ts`).
 *
 * | case                                         | answer                                                        |
 * |----------------------------------------------|---------------------------------------------------------------|
 * | no marks, no runs                            | no slice; not sliced                                          |
 * | one mark                                     | one slice of one mark                                         |
 * | marks up to `whole`                          | one slice a run that has marks; not sliced                    |
 * | one mark past `whole`                        | sliced: each run cut into slices of `size`, the last shorter  |
 * | more marks than `most` slices of `size` hold | the slices grow, their number does not; a run more, a slice more at most |
 * | a run with no mark among others              | it has no slice and its place says so                         |
 * | any runs, any options                        | the slices cover every mark once, in order, each in one run   |
 * | `whole: 0`                                   | every chart with a mark is sliced                             |
 * | an option that is not a count                | refused in a sentence                                         |
 * | which slice holds a mark                     | found; -1 before the first, past the last and with no slices  |
 * | the marks in the first n slices              | their sum; all of them past the last; none for 0              |
 * | a run's slices in the picture                | counted from the run's first; none before it; all after it    |
 */
import { describe, expect, it } from 'vitest';
import { MOST_SLICES, SLICE_MARKS, WHOLE_DRAW_MARKS, drawnOf, evenSlices, marksIn, runSlices, sliceOf } from './slices.js';

describe('evenSlices — the plan', () => {
  it('has no slice for no marks', () => {
    expect(evenSlices().plan([])).toEqual({ sliced: false, slices: [], runs: [], marks: 0 });
    expect(evenSlices().plan([0])).toEqual({ sliced: false, slices: [], runs: [{ first: 0, count: 0 }], marks: 0 });
  });

  it('draws one mark as one slice', () => {
    expect(evenSlices().plan([1])).toEqual({ sliced: false, slices: [{ from: 0, to: 1, run: 0 }], runs: [{ first: 0, count: 1 }], marks: 1 });
  });

  it('draws up to the whole-draw count in one pass, one slice a run', () => {
    const plan = evenSlices().plan([WHOLE_DRAW_MARKS - 4, 4]);
    expect(plan.sliced).toBe(false);
    expect(plan.slices).toEqual([{ from: 0, to: WHOLE_DRAW_MARKS - 4, run: 0 }, { from: WHOLE_DRAW_MARKS - 4, to: WHOLE_DRAW_MARKS, run: 1 }]);
  });

  it('slices one mark past the whole-draw count, the last slice shorter', () => {
    const plan = evenSlices().plan([WHOLE_DRAW_MARKS + 1]);
    expect(plan.sliced).toBe(true);
    expect(plan.slices).toHaveLength(WHOLE_DRAW_MARKS / SLICE_MARKS + 1);
    expect(plan.slices[0]).toEqual({ from: 0, to: SLICE_MARKS, run: 0 });
    expect(plan.slices.at(-1)).toEqual({ from: WHOLE_DRAW_MARKS, to: WHOLE_DRAW_MARKS + 1, run: 0 });
  });

  it('cuts into bigger slices, not more of them, past the most slices', () => {
    // up to 32,000 marks a slice holds 1,000
    expect(evenSlices().plan([MOST_SLICES * SLICE_MARKS]).slices).toHaveLength(MOST_SLICES);
    expect(evenSlices().plan([MOST_SLICES * SLICE_MARKS]).slices[0]).toEqual({ from: 0, to: SLICE_MARKS, run: 0 });
    // a million marks are 32 slices of 31,250
    const million = evenSlices().plan([1_000_000]);
    expect(million.slices).toHaveLength(MOST_SLICES);
    expect(million.slices[0]).toEqual({ from: 0, to: 31_250, run: 0 });
    expect(million.slices.at(-1)).toEqual({ from: 968_750, to: 1_000_000, run: 0 });
    // a slice never crosses runs, so three runs can take up to three slices more
    const runs = evenSlices({ whole: 0, size: 2, most: 4 }).plan([7, 7, 7]);
    expect(runs.slices.map((slice) => slice.to - slice.from)).toEqual([6, 1, 6, 1, 6, 1]);
    expect(evenSlices({ whole: 0, size: 2, most: 1 }).plan([7, 7]).slices).toHaveLength(2);
  });

  it('never joins two runs in a slice, and gives a run with no mark no slice', () => {
    const plan = evenSlices({ whole: 4, size: 3 }).plan([4, 0, 2]);
    expect(plan.slices).toEqual([{ from: 0, to: 3, run: 0 }, { from: 3, to: 4, run: 0 }, { from: 4, to: 6, run: 2 }]);
    expect(plan.runs).toEqual([{ first: 0, count: 2 }, { first: 2, count: 0 }, { first: 2, count: 1 }]);
    expect(plan.marks).toBe(6);
  });

  it('covers every mark exactly once, in order, each slice inside one run', () => {
    let seed = 7;
    const next = (below: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % below; };
    for (let round = 0; round < 200; round++) {
      const runs = Array.from({ length: next(5) }, () => next(40));
      const whole = next(60);
      const size = 1 + next(12);
      const most = 1 + next(40);
      const plan = evenSlices({ whole, size, most }).plan(runs);
      const marks = runs.reduce((sum, n) => sum + n, 0);
      const each = Math.max(size, Math.ceil(marks / most));
      if (plan.sliced) expect(plan.slices.length).toBeLessThanOrEqual(Math.max(most, Math.ceil(marks / size)) + runs.length);
      expect(plan.marks).toBe(marks);
      expect(plan.sliced).toBe(marks > whole);
      let at = 0;
      for (const slice of plan.slices) {
        expect(slice.from).toBe(at);
        expect(slice.to).toBeGreaterThan(slice.from);
        at = slice.to;
        const before = runs.slice(0, slice.run).reduce((sum, n) => sum + n, 0);
        expect(slice.from).toBeGreaterThanOrEqual(before);
        expect(slice.to).toBeLessThanOrEqual(before + runs[slice.run]!);
        if (plan.sliced) expect(slice.to - slice.from).toBeLessThanOrEqual(each);
      }
      expect(at).toBe(marks);
      runs.forEach((count, run) => {
        const place = plan.runs[run]!;
        expect(plan.slices.slice(place.first, place.first + place.count).every((slice) => slice.run === run)).toBe(true);
        expect(place.count === 0).toBe(count === 0);
        if (!plan.sliced) expect(place.count).toBe(count === 0 ? 0 : 1);
      });
    }
  });

  it('slices every chart that has a mark when the whole-draw count is 0', () => {
    expect(evenSlices({ whole: 0, size: 1 }).plan([2])).toMatchObject({ sliced: true, slices: [{ from: 0, to: 1 }, { from: 1, to: 2 }] });
    expect(evenSlices({ whole: 0 }).plan([0]).sliced).toBe(false);
  });

  it('is named, for a sentence', () => {
    expect(evenSlices().name).toBe('even slices');
  });

  it.each([[{ whole: -1 }, 'evenSlices: whole must be a whole number from 0 up, not -1'], [{ whole: 2.5 }, 'evenSlices: whole must be a whole number from 0 up, not 2.5'],
    [{ size: 0 }, 'evenSlices: size must be a whole number from 1 up, not 0'], [{ size: Number.NaN }, 'evenSlices: size must be a whole number from 1 up, not NaN'],
    [{ most: 0 }, 'evenSlices: most must be a whole number from 1 up, not 0'], [{ most: 1.5 }, 'evenSlices: most must be a whole number from 1 up, not 1.5']])('refuses %j', (options, words) => {
    expect(() => evenSlices(options)).toThrow(new RangeError(words));
  });
});

describe('reading a plan', () => {
  const plan = evenSlices({ whole: 0, size: 3 }).plan([7, 2]);

  it('finds the slice that holds a mark', () => {
    expect([0, 2, 3, 6, 7, 8].map((mark) => sliceOf(plan, mark))).toEqual([0, 0, 1, 2, 3, 3]);
    expect(sliceOf(plan, -1)).toBe(-1);
    expect(sliceOf(plan, 9)).toBe(-1);
    expect(sliceOf(evenSlices().plan([]), 0)).toBe(-1);
  });

  it('counts the marks in the first slices', () => {
    expect([0, 1, 2, 3, 4, 9].map((slices) => marksIn(plan, slices))).toEqual([0, 3, 6, 7, 9, 9]);
  });

  it("counts a run's own slices in the picture", () => {
    // run 0 holds slices 0..2, run 1 holds slice 3
    expect([0, 1, 3, 4].map((drawn) => drawnOf(plan, 0, drawn))).toEqual([0, 1, 3, 3]);
    expect([0, 3, 4, 9].map((drawn) => drawnOf(plan, 1, drawn))).toEqual([0, 0, 1, 1]);
    expect(drawnOf(plan, 5, 4)).toBe(0);
  });

  it("hands a run's first slices", () => {
    expect(runSlices(plan, 0, 2)).toEqual([{ from: 0, to: 3, run: 0 }, { from: 3, to: 6, run: 0 }]);
    expect(runSlices(plan, 1, 1)).toEqual([{ from: 7, to: 9, run: 1 }]);
    expect(runSlices(plan, 1, 0)).toEqual([]);
    expect(runSlices(plan, 5, 0)).toEqual([]);
  });
});
