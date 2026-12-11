/**
 * The rail's keys, the WAI-ARIA slider pattern: Left and Down one step back,
 * Right and Up one step forward, Page Down and Page Up a page, Home and End
 * the ends; the ends do not wrap. Checked over every place on many rails
 * against an oracle written from the pattern's table.
 */
import { describe, expect, it } from 'vitest';
import { RAIL_PAGE, railKeyTarget, railTabStop } from './railKeys.js';

/** The pattern's table, written apart from the code: how far each key moves, before the ends stop it. */
const MOVES: Readonly<Record<string, (at: number, last: number) => number>> = {
  ArrowLeft: (at) => at - 1,
  ArrowDown: (at) => at - 1,
  ArrowRight: (at) => at + 1,
  ArrowUp: (at) => at + 1,
  PageDown: (at) => at - RAIL_PAGE,
  PageUp: (at) => at + RAIL_PAGE,
  Home: () => 0,
  End: (_at, last) => last,
};

describe('railKeyTarget — an index in, an index out', () => {
  it('every key, from every place, on rails of many lengths, lands where the pattern says, and never past an end', () => {
    for (const count of [1, 2, 3, 11, 40]) {
      for (let at = 0; at < count; at += 1) {
        for (const [key, move] of Object.entries(MOVES)) {
          expect(railKeyTarget(count, at, key), `${key} from ${String(at)} of ${String(count)}`).toBe(Math.min(count - 1, Math.max(0, move(at, count - 1))));
        }
      }
    }
  });

  it('a page is ten steps', () => {
    expect(RAIL_PAGE).toBe(10);
    expect(railKeyTarget(40, 5, 'PageUp')).toBe(15);
  });

  it('a key that is not the rail’s, an empty rail or a place that names no step: nothing', () => {
    for (const key of ['Enter', ' ', 'Tab', 'a', 'Escape']) expect(railKeyTarget(5, 2, key)).toBe(null);
    expect(railKeyTarget(0, 0, 'End')).toBe(null);
    expect(railKeyTarget(2.5, 0, 'End')).toBe(null);
    expect(railKeyTarget(5, -1, 'End')).toBe(null);
    expect(railKeyTarget(5, 5, 'Home')).toBe(null);
    expect(railKeyTarget(5, 1.5, 'Home')).toBe(null);
  });
});

describe('railTabStop — the one bar in the tab order of a host’s own button rail', () => {
  it('the focused bar while it is drawn, else the model’s stop', () => {
    expect(railTabStop(['a', 'b'], 'b', 'a')).toBe('b');
    expect(railTabStop(['a', 'b'], 'gone', 'a')).toBe('a');
    expect(railTabStop(['a', 'b'], null, 'a')).toBe('a');
    expect(railTabStop([], null, null)).toBe(null);
  });
});
