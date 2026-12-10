// @vitest-environment jsdom
/**
 * A CHART WITH NOTHING TO DRAW INVENTS NO SCALE, AND SAYS WHY (`./nothingDrawn.tsx`).
 *
 * Case | Asked | Answer
 * a mark drawn | any span | the axis is ticked; nothing is said
 * nothing drawn, no span given | — | no tick
 * nothing drawn, a span given | two finite numbers that differ, either order | ticked (the host's statement)
 * nothing drawn, a span given | not two finite numbers, or one point (`[5, 5]`) | no tick
 * nothing drawn, a log axis | a span reaching zero or below | no tick (a logarithm has no place there)
 * no rows | — | "nothing is drawn: no rows"
 * the host's count, all filtered | `undrawn.filtered` = every row | "nothing is drawn: every row is filtered out"
 * the host's count, mixed | `undrawn` | the door's own sentence (`undrawnWords`), with the kinds the axis takes
 * the chart's own count | `said` | in the one sentence (the chart leaves it out of its name when empty)
 * a count none of `said` covers | `unsaid` | in the one sentence
 * every case | — | the name is " — " and the very words drawn in the plot
 * rows handed, nothing counted | — | "N rows draw nothing"
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { EmptyNote, nothingDrawn, ticksOn, wrapWords } from './nothingDrawn.js';
import { TICK_CHAR_PX } from './scales.js';

afterEach(cleanup);

describe('ticksOn — an axis is ticked over data, or over a span the host gave', () => {
  it.each([
    [1, undefined, true],
    [3, [0, 1], true],
    [0, undefined, false],
    [0, [0, 10], true],
    [0, [NaN, 10], false],
    [0, [0, Infinity], false],
    [0, [5, 5], false],
    [0, [10, 0], true],
  ] as const)('drawn %i, given %j → %s', (drawn, given, ticked) => {
    expect(ticksOn(drawn, given as readonly [number, number] | undefined)).toBe(ticked);
  });
  it.each([
    [[1, 100], true],
    [[0, 100], false],
    [[-1, 10], false],
    [[100, 1], true],
    [[3, 3], false],
  ] as const)('on a logarithm, given %j → %s; a mark drawn ticks it whatever was given', (given, ticked) => {
    expect(ticksOn(0, given, 'log')).toBe(ticked);
    expect(ticksOn(0, given, 'linear')).toBe(given[0] !== given[1]);
    expect(ticksOn(1, given, 'log')).toBe(true);
  });
});

describe('nothingDrawn — why a chart is empty, in the words rows are counted in', () => {
  const none = { filtered: 0, noValue: 0, notANumber: 0, outside: 0 };

  it('says nothing while a mark is drawn', () => {
    expect(nothingDrawn({ drawn: 1, given: 4, undrawn: { ...none, filtered: 3 } })).toBeUndefined();
  });

  it('no rows', () => {
    expect(nothingDrawn({ drawn: 0, given: 0 })).toEqual({ name: ' — nothing is drawn: no rows', text: 'nothing is drawn: no rows' });
    // a host count of nothing is no reason
    expect(nothingDrawn({ drawn: 0, given: 0, undrawn: none })!.text).toBe('nothing is drawn: no rows');
  });

  it('every row filtered out, or the door’s own sentence for any other mix', () => {
    expect(nothingDrawn({ drawn: 0, given: 0, undrawn: { ...none, filtered: 5 } })!.name).toBe(' — nothing is drawn: every row is filtered out');
    expect(nothingDrawn({ drawn: 0, given: 0, undrawn: { ...none, filtered: 1, notANumber: 2 }, takes: 'number' })!.text)
      .toBe('nothing is drawn: 3 rows draw nothing: 1 is kept out by a selection, 2 hold a value that cannot be placed as a number');
    expect(nothingDrawn({ drawn: 0, given: 0, undrawn: { ...none, outside: 1 } })!.text).toBe('nothing is drawn: 1 row draws nothing: 1 lies outside the axis');
  });

  it('the chart’s own counts are in the one sentence, which the name says after its " — "', () => {
    const said = ' — 2 values are not drawn: a logarithmic axis has no place for zero or a negative number';
    expect(nothingDrawn({ drawn: 0, given: 2, said: [said, ''] })).toEqual({
      name: ' — nothing is drawn: 2 values are not drawn: a logarithmic axis has no place for zero or a negative number',
      text: 'nothing is drawn: 2 values are not drawn: a logarithmic axis has no place for zero or a negative number',
    });
    // a note given without its separator is said as it is
    expect(nothingDrawn({ drawn: 0, given: 2, said: ['two left out'] })!.text).toBe('nothing is drawn: two left out');
    // with the host's count, the host's first, then the chart's own, then what none of them covers
    expect(nothingDrawn({ drawn: 0, given: 2, said: [said], undrawn: { ...none, filtered: 3 }, unsaid: '1 row draws nothing: 1 holds a value that cannot be placed as a number' })).toEqual({
      name: ` — nothing is drawn: every row is filtered out; ${said.slice(3)}; 1 row draws nothing: 1 holds a value that cannot be placed as a number`,
      text: `nothing is drawn: every row is filtered out; ${said.slice(3)}; 1 row draws nothing: 1 holds a value that cannot be placed as a number`,
    });
  });

  it('a count the name does not carry is said in both; rows with no count at all are said as drawing nothing', () => {
    expect(nothingDrawn({ drawn: 0, given: 1, unsaid: '1 row draws nothing: 1 holds a value that cannot be placed as a number' })!.name)
      .toBe(' — nothing is drawn: 1 row draws nothing: 1 holds a value that cannot be placed as a number');
    expect(nothingDrawn({ drawn: 0, given: 1 })!.text).toBe('nothing is drawn: 1 row draws nothing');
    expect(nothingDrawn({ drawn: 0, given: 3 })!.text).toBe('nothing is drawn: 3 rows draw nothing');
  });
});

describe('wrapWords and the empty note', () => {
  it('every word is kept, in order, and no line of two or more words is longer than the room (300 generated)', () => {
    let seed = 7;
    const next = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let run = 0; run < 300; run++) {
      const words = Array.from({ length: 1 + Math.floor(next() * 30) }, () => 'w'.repeat(1 + Math.floor(next() * 12)));
      const room = 1 + Math.floor(next() * 400);
      const text = words.join(' ');
      const lines = wrapWords(text, room);
      expect(lines.join(' ')).toBe(text);
      const most = Math.max(1, Math.floor(room / TICK_CHAR_PX));
      for (const line of lines) if (line.includes(' ')) expect(line.length).toBeLessThanOrEqual(most);
    }
  });

  it('is centred in the plot, hidden from assistive technology, its whole sentence in a title', () => {
    const { container } = render(<svg><EmptyNote text="nothing is drawn: no rows" plot={{ left: 0, right: 400, top: 0, bottom: 200 }} /></svg>);
    const note = container.querySelector('text.vzf-empty-note')!;
    expect([note.getAttribute('x'), note.getAttribute('y'), note.getAttribute('aria-hidden'), note.getAttribute('text-anchor')]).toEqual(['200', '100', 'true', 'middle']);
    expect(note.querySelector('title')!.textContent).toBe('nothing is drawn: no rows');
    expect([...note.querySelectorAll('tspan')].map((t) => t.textContent)).toEqual(['nothing is drawn: no rows']);
  });

  it('a sentence longer than the plot holds is cut at the last line that fits, with "…"', () => {
    const text = 'nothing is drawn: 3 rows draw nothing: 1 is kept out by a selection, 2 have no value to draw';
    const { container } = render(<svg><EmptyNote text={text} plot={{ left: 0, right: 60, top: 0, bottom: 30 }} /></svg>);
    const lines = [...container.querySelectorAll('tspan')].map((t) => t.textContent);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);
    expect(container.querySelector('title')!.textContent).toBe(text);
    // the lines stand one under the other, the first raised by half the block
    expect(container.querySelector('text')!.getAttribute('y')).toBe('8');
    expect([...container.querySelectorAll('tspan')].map((t) => t.getAttribute('dy'))).toEqual(['0', '14']);
    cleanup();
    // a plot with no height still says its first line
    const flat = render(<svg><EmptyNote text="nothing is drawn: no rows" plot={{ left: 0, right: 400, top: 10, bottom: 10 }} /></svg>);
    expect(flat.container.querySelectorAll('tspan')).toHaveLength(1);
  });
});
