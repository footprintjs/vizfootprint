/**
 * The log's bound.
 *
 * | case                         | answer                                                              |
 * |------------------------------|---------------------------------------------------------------------|
 * | fewer lines than the limit   | every line, oldest first, `dropped` 0                               |
 * | more lines than the limit    | the newest `LOG_LIMIT`, and `dropped` counts the ones let go        |
 * | what is read                 | frozen, a copy: a reader cannot change the log                      |
 * | through the scheduler        | 200 jobs of one step write 600 lines; the log keeps 200, says 400   |
 */
import { describe, expect, it } from 'vitest';
import { createLogBook } from './log.js';
import { LOG_LIMIT, createScheduler, manual } from './index.js';

const line = (at: number) => ({ kind: 'port' as const, at, words: `line ${at}` });

describe('the log', () => {
  it('keeps every line under its limit, oldest first', () => {
    const book = createLogBook(3);
    book.write(line(1));
    book.write(line(2));
    expect(book.read()).toEqual({ entries: [line(1), line(2)], dropped: 0 });
  });

  it('lets the oldest line go past its limit, and counts it', () => {
    const book = createLogBook(3);
    for (let at = 1; at <= 5; at += 1) book.write(line(at));
    expect(book.read()).toEqual({ entries: [line(3), line(4), line(5)], dropped: 2 });
  });

  it('hands out a frozen copy', () => {
    const book = createLogBook();
    book.write(line(1));
    const read = book.read();
    book.write(line(2));
    expect(read.entries).toHaveLength(1);
    expect(Object.isFrozen(read)).toBe(true);
    expect(Object.isFrozen(read.entries)).toBe(true);
    expect(Object.isFrozen(read.entries[0])).toBe(true);
  });

  it('holds LOG_LIMIT lines of a busy scheduler and says how many it let go', () => {
    expect(LOG_LIMIT).toBe(200);
    const frames = manual();
    const scheduler = createScheduler({ frames });
    for (let i = 0; i < 200; i += 1) scheduler.startJob(new AbortController().signal, () => 1, { priority: 'hover' });
    while (frames.runSlice()) {
      // every job is one step; the slices run until none is asked for
    }
    const { entries, dropped } = scheduler.log();
    expect(entries).toHaveLength(LOG_LIMIT);
    expect(dropped).toBe(400);
    expect(entries.at(-1)?.words).toBe('job 200 is done.');
  });
});
