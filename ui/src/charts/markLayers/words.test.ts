/**
 * What a chart says about its own drawing (`words.ts`).
 *
 * | case                         | words                                                         |
 * |------------------------------|---------------------------------------------------------------|
 * | while it draws               | `drawing: 40,000 of 120,000 points`                           |
 * | a chart of one mark          | `… of 1 point`                                                |
 * | a draw that failed           | `the drawing failed at 3,000 of 120,000 points: <why>`        |
 * | a draw that was cancelled    | `the drawing was cancelled at …: <why>`                       |
 * | said once at the start, end  | `drawing 120,000 points`, `all 120,000 points are drawn`      |
 * | another noun                 | used in every sentence                                        |
 */
import { describe, expect, it } from 'vitest';
import { POINTS, counted, drawingWords, finishedWords, startedWords, stoppedWords } from './words.js';

describe('the words of a draw', () => {
  it('counts with thousands separated', () => {
    expect(counted(1234567)).toBe('1,234,567');
    expect(counted(999)).toBe('999');
  });

  it('says how far a draw has come', () => {
    expect(drawingWords(40_000, 120_000)).toBe('drawing: 40,000 of 120,000 points');
    expect(drawingWords(0, 1)).toBe('drawing: 0 of 1 point');
  });

  it('says where a draw stopped, and why', () => {
    expect(stoppedWords('failed', 3_000, 120_000, 'job 3 failed: the step threw.')).toBe('the drawing failed at 3,000 of 120,000 points: job 3 failed: the step threw.');
    expect(stoppedWords('cancelled', 3_000, 120_000, 'replaced by job 4.')).toBe('the drawing was cancelled at 3,000 of 120,000 points: replaced by job 4.');
  });

  it('says the start and the end once', () => {
    expect(startedWords(120_000)).toBe('drawing 120,000 points');
    expect(finishedWords(120_000)).toBe('all 120,000 points are drawn');
  });

  it('uses the noun it is given', () => {
    const bars = ['bar', 'bars'] as const;
    expect(POINTS).toEqual(['point', 'points']);
    expect(drawingWords(1, 2, bars)).toBe('drawing: 1 of 2 bars');
    expect(stoppedWords('failed', 0, 1, 'why', bars)).toBe('the drawing failed at 0 of 1 bar: why');
    expect(startedWords(2, bars)).toBe('drawing 2 bars');
    expect(finishedWords(2, bars)).toBe('all 2 bars are drawn');
  });
});
