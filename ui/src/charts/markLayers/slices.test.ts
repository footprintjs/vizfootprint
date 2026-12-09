/**
 * How a chart's marks are cut into slices (`slices.ts`).
 *
 * | case                                         | answer                                                        |
 * |----------------------------------------------|---------------------------------------------------------------|
 * | no marks, no runs                            | no slice; not sliced                                          |
 * | one mark                                     | one slice of one mark                                         |
 * | marks up to `whole`                          | one slice a run that has marks; not sliced                    |
 * | one mark past `whole`                        | sliced: batches of `size` marks, the last shorter             |
 * | more marks than `most` batches of `size` hold | the batches grow, their number does not                      |
 * | many short runs (2,000 of 6 marks)           | a slice a run, a few more where a batch ends inside a run; 12 batches, not 2,000 |
 * | a long run after a short one                 | a slice ends where its batch does and where its run does      |
 * | a run with no mark among others              | it has no slice and its place says so                         |
 * | any runs, any options                        | the slices cover every mark once, in order, each in one run   |
 * | `whole: 0`                                   | every chart with a mark is sliced                             |
 * | an option that is not a count                | refused in a sentence                                         |
 * | which slice holds a mark                     | found; -1 before the first, past the last and with no slices  |
 * | the marks in the first n slices              | their sum; all of them past the last; none for 0              |
 * | a run's slices in the picture                | counted from the run's first; none before it; all after it    |
 */
import { describe, expect, it } from 'vitest';
import { BATCH_MARKS, MOST_BATCHES, WHOLE_DRAW_MARKS, drawnOf, evenSlices, marksIn, nextBatch, runSlices, sliceOf } from './slices.js';

describe('evenSlices — the plan', () => {
  it('has no slice for no marks', () => {
    expect(evenSlices().plan([])).toEqual({ sliced: false, slices: [], runs: [], marks: 0, batches: [] });
    expect(evenSlices().plan([0])).toEqual({ sliced: false, slices: [], runs: [{ first: 0, count: 0 }], marks: 0, batches: [] });
  });

  it('draws one mark as one slice', () => {
    expect(evenSlices().plan([1])).toEqual({ sliced: false, slices: [{ from: 0, to: 1, run: 0 }], runs: [{ first: 0, count: 1 }], marks: 1, batches: [1] });
  });

  it('draws up to the whole-draw count in one pass, one slice a run', () => {
    const plan = evenSlices().plan([WHOLE_DRAW_MARKS - 4, 4]);
    expect(plan.sliced).toBe(false);
    expect(plan.slices).toEqual([{ from: 0, to: WHOLE_DRAW_MARKS - 4, run: 0 }, { from: WHOLE_DRAW_MARKS - 4, to: WHOLE_DRAW_MARKS, run: 1 }]);
    // one pass is one batch of every slice
    expect(plan.batches).toEqual([2]);
  });

  it('slices one mark past the whole-draw count, the last slice shorter', () => {
    const plan = evenSlices().plan([WHOLE_DRAW_MARKS + 1]);
    expect(plan.sliced).toBe(true);
    expect(plan.slices).toHaveLength(WHOLE_DRAW_MARKS / BATCH_MARKS + 1);
    expect(plan.slices[0]).toEqual({ from: 0, to: BATCH_MARKS, run: 0 });
    expect(plan.slices.at(-1)).toEqual({ from: WHOLE_DRAW_MARKS, to: WHOLE_DRAW_MARKS + 1, run: 0 });
    // one run: a slice a batch
    expect(plan.batches).toEqual(plan.slices.map((_, at) => at + 1));
  });

  it('cuts into bigger batches, not more of them, past the most batches', () => {
    // up to 32,000 marks a batch holds 1,000
    expect(evenSlices().plan([MOST_BATCHES * BATCH_MARKS]).batches).toHaveLength(MOST_BATCHES);
    expect(evenSlices().plan([MOST_BATCHES * BATCH_MARKS]).slices[0]).toEqual({ from: 0, to: BATCH_MARKS, run: 0 });
    // a million marks are 32 batches of 31,250
    const million = evenSlices().plan([1_000_000]);
    expect(million.batches).toHaveLength(MOST_BATCHES);
    expect(million.slices[0]).toEqual({ from: 0, to: 31_250, run: 0 });
    expect(million.slices.at(-1)).toEqual({ from: 968_750, to: 1_000_000, run: 0 });
    expect(evenSlices({ whole: 0, size: 2, most: 1 }).plan([7, 7])).toMatchObject({ slices: [{ from: 0, to: 7, run: 0 }, { from: 7, to: 14, run: 1 }], batches: [2] });
  });

  it('draws many short runs in a few batches: the batches do not grow with the runs', () => {
    // 2,000 series of 6 points: 12 batches of 1,000 marks, where 2,000 commits were
    const short = evenSlices().plan(Array.from({ length: 2_000 }, () => 6));
    expect(short.sliced).toBe(true);
    expect(short.batches).toHaveLength(12);
    // a slice a run, and one more for each batch that ends inside a run (1,000 is no multiple of 6; 3,000 is)
    expect(short.slices).toHaveLength(2_000 + 8);
    expect(marksIn(short, short.batches[0]!)).toBe(1_000);
    expect(short.batches.at(-1)).toBe(short.slices.length);
    // 500 series of 30 points: 15 batches
    expect(evenSlices().plan(Array.from({ length: 500 }, () => 30)).batches).toHaveLength(15);
    // 200,000 series of 5 points: still 32
    expect(evenSlices().plan(Array.from({ length: 200_000 }, () => 5)).batches).toHaveLength(MOST_BATCHES);
  });

  it('ends a slice where its batch ends and where its run ends', () => {
    // three runs of 7 in batches of 6
    const plan = evenSlices({ whole: 0, size: 2, most: 4 }).plan([7, 7, 7]);
    expect(plan.slices.map((slice) => `${String(slice.run)}:${String(slice.from)}-${String(slice.to)}`)).toEqual(['0:0-6', '0:6-7', '1:7-12', '1:12-14', '2:14-18', '2:18-21']);
    // the first batch is one slice, the next three hold two each (the end of one run and the start of the next)
    expect(plan.batches).toEqual([1, 3, 5, 6]);
    expect(plan.runs).toEqual([{ first: 0, count: 2 }, { first: 2, count: 2 }, { first: 4, count: 2 }]);
  });

  it('never joins two runs in a slice, and gives a run with no mark no slice', () => {
    const plan = evenSlices({ whole: 4, size: 3 }).plan([4, 0, 2]);
    expect(plan.slices).toEqual([{ from: 0, to: 3, run: 0 }, { from: 3, to: 4, run: 0 }, { from: 4, to: 6, run: 2 }]);
    expect(plan.runs).toEqual([{ first: 0, count: 2 }, { first: 2, count: 0 }, { first: 2, count: 1 }]);
    expect(plan.batches).toEqual([1, 3]);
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
      // the batches rise to every slice, and their number does not grow with the runs
      expect(plan.batches.every((batch, at) => batch > (plan.batches[at - 1] ?? 0))).toBe(true);
      expect(plan.batches.at(-1) ?? 0).toBe(plan.slices.length);
      if (plan.sliced) {
        expect(plan.batches.length).toBe(Math.ceil(marks / each));
        expect(plan.batches.length).toBeLessThanOrEqual(most);
        expect(plan.slices.length).toBeLessThan(plan.batches.length + runs.length);
        // no batch holds more than its share of the marks
        plan.batches.forEach((batch, at) => expect(marksIn(plan, batch) - marksIn(plan, plan.batches[at - 1] ?? 0)).toBeLessThanOrEqual(each));
      } else expect(plan.batches).toEqual(marks === 0 ? [] : [plan.slices.length]);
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

  it('steps from batch to batch', () => {
    // [7, 2] in batches of 3: slices 0-3, 3-6, 6-7 and 7-9; the third batch holds the last two
    expect(plan.batches).toEqual([1, 2, 4]);
    expect([0, 1, 2, 3, 4, 9].map((slices) => nextBatch(plan, slices))).toEqual([1, 2, 4, 4, 4, 4]);
    // a plan with no batch of its own is drawn at once
    expect(nextBatch({ ...plan, batches: [] }, 0)).toBe(4);
  });

  it("hands a run's first slices", () => {
    expect(runSlices(plan, 0, 2)).toEqual([{ from: 0, to: 3, run: 0 }, { from: 3, to: 6, run: 0 }]);
    expect(runSlices(plan, 1, 1)).toEqual([{ from: 7, to: 9, run: 1 }]);
    expect(runSlices(plan, 1, 0)).toEqual([]);
    expect(runSlices(plan, 5, 0)).toEqual([]);
  });
});
