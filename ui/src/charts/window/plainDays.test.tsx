// @vitest-environment jsdom
/**
 * A ZOOM ON A LINE OF PLAIN DATES stands on whole days: it starts and ends on
 * a day, is recorded in the axis's own spelling, moves at least one day per
 * arrow key, and shows both of its end days. A line with clock times keeps
 * its milliseconds.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizLine, type VizLineProps } from '../VizLine.js';
import { WINDOW_SETTLE_MS, type ChartWindow } from './index.js';
import { gestureSpan, sameSpan, type Span } from './gestureSpan.js';
import { canZoomDays, dayMove, daySpan, dayStep, dayZoom } from './instantWindow.js';

polyfillPointerEvent();
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const DAY = 86_400_000;
const START = Date.parse('2024-02-25');
const dayAt = (n: number) => new Date(START + n * DAY).toISOString().slice(0, 10);

/** A host that records every window it is handed and draws it back. */
function chart(dates: readonly string[], first?: ChartWindow, props: Partial<VizLineProps> = {}) {
  let window = first;
  const context = createDashboardContext();
  const recorded: ChartWindow[] = [];
  const draw = () => (
    <DashboardContextProvider context={context}>
      <VizLine {...props} data={dates.map((date, value) => ({ date, value }))} window={window} onWindow={next => {
        recorded.push(next);
        window = 'x' in next ? next : undefined;
      }} />
    </DashboardContextProvider>
  );
  const page = render(draw());
  const root = page.container;
  const control = () => root.querySelector('.vzf-window-keys');
  const settle = () => { act(() => { vi.advanceTimersByTime(WINDOW_SETTLE_MS); }); page.rerender(draw()); };
  const box = () => ({ left: Number(control()!.getAttribute('x')), top: Number(control()!.getAttribute('y')), width: Number(control()!.getAttribute('width')) });
  return {
    root, recorded, settle, control,
    window: () => window?.x,
    words: () => root.querySelector('.vzf-window-words')?.textContent ?? '',
    domain: () => context.read().charts[0]!.channels.x!.domain,
    press: (key: string) => { fireEvent.keyDown(control()!, { key }); settle(); },
    at: (share: number) => ({ clientX: box().left + share * box().width, clientY: box().top + 5 }),
    /** The dates whose dot stands inside the plot. */
    shown: () => [...root.querySelectorAll('.vzf-line-dot')].flatMap((dot, i) => {
      const x = Number(dot.getAttribute('cx'));
      return x >= box().left - 1e-6 && x <= box().left + box().width + 1e-6 ? [dates[i]!] : [];
    }),
  };
}

const TEN = Array.from({ length: 11 }, (_, n) => dayAt(n));

it('records a zoom as plain dates, and shows both days it names', () => {
  const c = chart(TEN);
  c.press('+');
  // half of ten days about the middle is 2.5 to 7.5: it stands on the nearest days
  expect(c.recorded).toEqual([{ x: ['2024-02-28', '2024-03-04'] }]);
  expect(c.shown()).toEqual(TEN.slice(3, 9));
  expect(c.words()).toBe('showing x 2024-02-28 – 2024-03-04; nothing is filtered');
  expect(c.domain()).toEqual([Date.parse('2024-02-28'), Date.parse('2024-03-04')]);
});

it('an arrow key moves a short window by one day, and stops at the end of the range', () => {
  const c = chart(TEN, { x: [dayAt(7), dayAt(9)] });
  c.press('ArrowRight');
  expect(c.window()).toEqual([dayAt(8), dayAt(10)]);
  c.press('ArrowRight');
  expect(c.recorded).toHaveLength(1);
  c.press('ArrowLeft');
  expect(c.window()).toEqual([dayAt(7), dayAt(9)]);
  // the narrowest window is one day long, with a point at each end
  c.press('+');
  expect(c.shown()).toHaveLength(2);
  c.press('+');
  expect(c.recorded).toHaveLength(3);
  c.press('ArrowLeft');
  expect(c.recorded).toHaveLength(4);
});

describe('a wheel', () => {
  /** One finished gesture: `steps` wheel events, then a rest. */
  const turn = (c: ReturnType<typeof chart>, deltaY: number, steps = 1, share = 0.5) => {
    const svg = c.root.querySelector('svg.vzf-line')!;
    for (let i = 0; i < steps; i++) fireEvent.wheel(svg, { ctrlKey: true, deltaY, ...c.at(share) });
    c.settle();
  };
  const length = (c: ReturnType<typeof chart>) => {
    const [lo, hi] = c.window() ?? [dayAt(0), dayAt(10)];
    return (Date.parse(hi as string) - Date.parse(lo as string)) / DAY;
  };

  it('adds its small steps up, draws whole days on the way and records them once', () => {
    const c = chart(TEN);
    const svg = c.root.querySelector('svg.vzf-line')!;
    const wheel = () => fireEvent.wheel(svg, { ctrlKey: true, deltaY: -1, ...c.at(0.5) });
    wheel();
    // the smallest turn is one day, and it is drawn at once
    expect(c.words()).toMatch(/^showing x 2024-02-2[56] – 2024-03-0[56]; nothing is filtered$/);
    for (let i = 0; i < 24; i++) wheel();
    expect(c.words()).toMatch(/^showing x 2024-02-2\d – 2024-03-0\d; nothing is filtered$/);
    expect(c.recorded).toEqual([]);
    c.settle();
    expect(c.recorded).toHaveLength(1);
  });

  it('moves one day when it stops inside one, however many steps it took, and never one more', () => {
    for (const steps of [1, 5, 16]) {
      const c = chart(TEN, { x: [dayAt(3), dayAt(7)] });
      turn(c, -1, steps);
      expect(length(c)).toBe(3);
      turn(c, 1, steps);
      turn(c, 1, steps);
      expect(length(c)).toBe(5);
      expect(c.recorded).toHaveLength(3);
      cleanup();
    }
  });

  it('moves the end that is further from the pointer', () => {
    for (const [share, closer, wider] of [[0, [3, 6], [3, 8]], [1, [4, 7], [2, 7]]] as const) {
      for (const [deltaY, days] of [[-1, closer], [1, wider]] as const) {
        const c = chart(TEN, { x: [dayAt(3), dayAt(7)] });
        turn(c, deltaY, 1, share);
        expect(c.recorded).toEqual([{ x: days.map(dayAt) }]);
        cleanup();
      }
    }
  });

  it('leaves a window of one day again, one notch at a time, also at the end of the range', () => {
    for (const first of [0, 5, 9]) {
      const c = chart(TEN, { x: [dayAt(first), dayAt(first + 1)] });
      for (const share of [0, 0.5, 1]) for (const deltaY of [-1, -100]) turn(c, deltaY, 1, share);
      expect(c.recorded).toEqual([]);
      for (let notch = 1; c.window(); notch++) {
        const before = length(c);
        turn(c, 1);
        expect(length(c), `notch ${notch} from day ${first}`).toBe(before + 1);
      }
      expect(c.recorded).toHaveLength(9);
      cleanup();
    }
  });

  /** One finished gesture of these wheel events. */
  const turns = (c: ReturnType<typeof chart>, deltas: readonly number[], share: number) => {
    for (const deltaY of deltas) fireEvent.wheel(c.root.querySelector('svg.vzf-line')!, { ctrlKey: true, deltaY, ...c.at(share) });
    c.settle();
  };

  it('records nothing when it turns back to where it began, wherever that is', () => {
    const clock = ['2024-02-28T04:48:00.000Z', '2024-03-02T19:12:00.000Z'] as const;
    for (const [length, x] of [[10, [dayAt(3), dayAt(7)]], [10, clock], [60, [dayAt(11), dayAt(40)]], [400, [dayAt(40), dayAt(200)]]] as const) {
      const c = chart(Array.from({ length: length + 1 }, (_, n) => dayAt(n)), { x });
      for (const share of [0, 0.1, 0.4, 0.7, 1]) for (const first of [-1, 1]) turns(c, [first, first, -first, -first], share);
      expect(c.recorded, x.join(' – ')).toEqual([]);
      expect(c.window()).toBe(x);
      cleanup();
    }
  });

  it('draws at every step what it would record there', () => {
    const c = chart(TEN, { x: [dayAt(2), dayAt(8)] });
    const svg = c.root.querySelector('svg.vzf-line')!;
    const drawn = [-1, -20, -20, 5, -30, 1].map(deltaY => {
      fireEvent.wheel(svg, { ctrlKey: true, deltaY, ...c.at(0.3) });
      return c.words();
    });
    expect(drawn[0]).toBe(`showing x ${dayAt(2)} – ${dayAt(7)}; nothing is filtered`);
    c.settle();
    expect(c.recorded).toHaveLength(1);
    expect(drawn.at(-1)).toBe(`showing x ${c.window()!.join(' – ')}; nothing is filtered`);
  });

  it('goes the way it is turned on a window recorded with clock times, and leaves one shorter than a day alone', () => {
    const days = (x: readonly unknown[]) => (Date.parse(x[1] as string) - Date.parse(x[0] as string)) / DAY;
    for (const [end, was] of [['2024-03-02T19:12:00.000Z', 3.6], ['2024-03-02T09:36:00.000Z', 3.2], ['2024-02-28T19:12:00.000Z', 0.6]] as const) {
      for (const share of [0, 0.5, 1]) for (const deltaY of [-1, 1]) {
        const c = chart(TEN, { x: ['2024-02-28T04:48:00.000Z', end] });
        expect(days(c.window()!)).toBeCloseTo(was);
        turn(c, deltaY, 1, share);
        const at = `${was} days, ${deltaY}, ${share}`;
        if (deltaY < 0 && was < 1) expect(c.recorded, at).toEqual([]);
        else if (deltaY < 0) expect(days(c.window()!), at).toBeLessThan(was);
        else expect(days(c.window()!), at).toBeGreaterThan(was);
        expect(Math.abs(days(c.window()!) - was), at).toBeLessThanOrEqual(1);
        cleanup();
      }
    }
  });

  it('never leaves a window of one day for the day beside it, however far it is turned in', () => {
    for (const share of [0, 0.5, 1]) {
      const c = chart(TEN, { x: [dayAt(5), dayAt(6)] });
      turn(c, -100, 6, share);
      expect(c.recorded, String(share)).toEqual([]);
      cleanup();
    }
  });

  it('goes on from a pan it is turned in the middle of', () => {
    for (const [x, from, to, after] of [
      [[dayAt(4), dayAt(8)], 0.5, 0.75, [dayAt(3), dayAt(6)]],
      // a window of one day gets no shorter, and keeps the day the pan brought it to
      [[dayAt(5), dayAt(6)], 0, 1, [dayAt(4), dayAt(5)]],
    ] as const) {
      const c = chart(TEN, { x });
      const svg = c.root.querySelector('svg.vzf-line')!;
      fireEvent.pointerDown(svg, { pointerId: 1, shiftKey: true, ...c.at(from) });
      fireEvent.pointerMove(svg, { pointerId: 1, ...c.at(to) });
      fireEvent.wheel(svg, { ctrlKey: true, deltaY: -1, ...c.at(0.2) });
      fireEvent.pointerUp(svg, { pointerId: 1, ...c.at(to) });
      c.settle();
      expect(c.recorded).toEqual([{ x: after }]);
      cleanup();
    }
  });
});

describe('a range that a host cuts in the middle of a day', () => {
  const at = (n: number) => START + n * DAY;
  const turn = (c: ReturnType<typeof chart>, deltaY: number) => {
    fireEvent.wheel(c.root.querySelector('svg.vzf-line')!, { ctrlKey: true, deltaY, ...c.at(0.5) });
    c.settle();
  };

  it('leaves its whole days with the smallest turn in, and comes back with the smallest turn out', () => {
    // from noon to noon, and a range with one whole day less inside than its length has room for
    for (const [first, last, inside] of [[0.5, 4.5, [1, 4]], [0.5, 3.7, [1, 3]], [0.5, 11.5, [1, 11]]] as const) {
      const c = chart(TEN, undefined, { domain: { x: [at(first), at(last)] } });
      turn(c, -1);
      expect(c.recorded, `${first} to ${last}`).toEqual([{ x: inside.map(dayAt) }]);
      turn(c, 1);
      expect(c.window()).toBeUndefined();
      cleanup();
    }
  });

  it('keeps the longest window of whole days under an arrow key, as there is nowhere to go', () => {
    const x = [dayAt(1), dayAt(4)] as const;
    const c = chart(TEN, { x }, { domain: { x: [at(0.5), at(4.5)] } });
    c.press('ArrowRight');
    c.press('ArrowLeft');
    expect(c.recorded).toEqual([]);
    expect(c.window()).toBe(x);
  });
});

describe('a window recorded with clock times', () => {
  const x = ['2024-02-28T04:48:00.000Z', '2024-03-02T19:12:00.000Z'] as const;
  const words = `showing x ${x.join(' – ')}; nothing is filtered`;

  it('is left as it was by a pan and a pinch that come back to where they began', () => {
    const c = chart(TEN, { x });
    const svg = c.root.querySelector('svg.vzf-line')!;
    fireEvent.pointerDown(svg, { pointerId: 1, shiftKey: true, ...c.at(0.5) });
    fireEvent.pointerMove(svg, { pointerId: 1, ...c.at(0.8) });
    expect(c.words()).toBe('showing x 2024-02-27 – 2024-03-02; nothing is filtered');
    fireEvent.pointerMove(svg, { pointerId: 1, ...c.at(0.5) });
    expect(c.words()).toBe(words);
    fireEvent.pointerUp(svg, { pointerId: 1, ...c.at(0.5) });
    c.settle();

    const finger = (pointerId: number, share: number) => ({ pointerId, pointerType: 'touch', ...c.at(share) });
    fireEvent.pointerDown(svg, finger(2, 0.3));
    fireEvent.pointerDown(svg, finger(3, 0.6));
    fireEvent.pointerMove(svg, finger(3, 0.9));
    expect(c.words()).not.toBe(words);
    fireEvent.pointerMove(svg, finger(3, 0.6));
    expect(c.words()).toBe(words);
    fireEvent.pointerUp(svg, finger(3, 0.6));
    fireEvent.pointerUp(svg, finger(2, 0.3));
    c.settle();
    expect(c.recorded).toEqual([]);
  });

  it('is never named by one day twice while a key that changes nothing rests', () => {
    for (const short of [
      ['2024-02-28T04:48:00.000Z', '2024-02-28T19:12:00.000Z'],
      ['2024-02-28T00:00:00.000Z', '2024-02-28T19:12:00.000Z'],
      ['2024-02-28T04:48:00.000Z', '2024-02-29T00:00:00.000Z'],
    ] as const) {
      const c = chart(TEN, { x: short });
      fireEvent.keyDown(c.control()!, { key: '+' });
      expect(c.words()).toContain(`showing x ${short.join(' – ')};`);
      c.settle();
      expect(c.recorded).toEqual([]);
      cleanup();
    }
  });
});

it('the zoom keys go the way they say on a window shorter than a day', () => {
  const x = ['2024-02-28T04:48:00.000Z', '2024-02-28T19:12:00.000Z'] as const;
  const c = chart(TEN, { x });
  c.press('+');
  expect(c.recorded).toEqual([]);
  c.press('-');
  expect(c.window()).toEqual([dayAt(3), dayAt(4)]);
});

it('an arrow toward the end a window of clock times already touches records nothing', () => {
  const c = chart(TEN, { x: ['2024-02-25T04:48:00.000Z', dayAt(10)] });
  c.press('ArrowRight');
  expect(c.recorded).toEqual([]);
  c.press('ArrowLeft');
  expect(c.recorded).toHaveLength(1);
});

it('wraps the words of a window of days where the chart is narrow, and keeps them on one line where it is not', () => {
  const x = [dayAt(3), dayAt(8)] as const;
  const lines = (width: number) => {
    const c = chart(TEN, { x }, { width });
    const texts = [...c.root.querySelectorAll('.vzf-window-words tspan')].map(line => line.textContent);
    expect(c.words()).toBe(`showing x ${x.join(' – ')}; nothing is filtered`);
    cleanup();
    return texts.length;
  };
  expect(lines(240)).toBeGreaterThan(1);
  expect(lines(300)).toBeGreaterThan(1);
  expect(lines(900)).toBe(0);
});

it('a wheel turned far past one day stops at one day', () => {
  const c = chart(TEN);
  for (let i = 0; i < 20; i++) fireEvent.wheel(c.root.querySelector('svg.vzf-line')!, { ctrlKey: true, deltaY: -100, ...c.at(0.5) });
  c.settle();
  expect(c.window()).toEqual([dayAt(5), dayAt(6)]);
});

it('a drag with Shift moves the window by whole days', () => {
  const c = chart(TEN, { x: [dayAt(4), dayAt(8)] });
  const svg = c.root.querySelector('svg.vzf-line')!;
  fireEvent.pointerDown(svg, { pointerId: 1, shiftKey: true, ...c.at(0.5) });
  fireEvent.pointerMove(svg, { pointerId: 1, ...c.at(0.55) });
  expect(c.words()).toContain(`${dayAt(4)} – ${dayAt(8)}`);
  fireEvent.pointerMove(svg, { pointerId: 1, ...c.at(0.9) });
  fireEvent.pointerUp(svg, { pointerId: 1, ...c.at(0.9) });
  expect(c.recorded).toEqual([{ x: [dayAt(2), dayAt(6)] }]);
});

it('draws a window recorded with clock times as it was written, until a gesture moves it', () => {
  const old = ['2024-02-28T04:48:00.000Z', '2024-03-02T19:12:00.000Z'] as const;
  const c = chart(TEN, { x: old });
  expect(c.words()).toContain(old.join(' – '));
  expect(c.domain()).toEqual(old.map(Date.parse));
  expect(c.shown()).toEqual(TEN.slice(4, 7));
  c.press('ArrowLeft');
  expect(c.window()).toEqual(['2024-02-27', '2024-03-02']);
});

it('one clock time on the axis keeps the milliseconds of every zoom', () => {
  const c = chart(['2024-03-01', '2024-03-02T12:00Z', '2024-03-03', '2024-03-04']);
  c.press('+');
  expect(c.window()).toEqual(['2024-03-01T18:00:00.000Z', '2024-03-03T06:00:00.000Z']);
  cleanup();
  // also where it happens to land on midnight
  const even = chart(['2024-03-01', '2024-03-02T12:00Z', '2024-03-05']);
  even.press('+');
  expect(even.window()).toEqual(['2024-03-02T00:00:00.000Z', '2024-03-04T00:00:00.000Z']);
});

it('offers no zoom over two neighbouring days, which hold no shorter window', () => {
  expect(chart(TEN.slice(0, 2)).control()).toBeNull();
  expect(chart(TEN.slice(0, 3)).control()).not.toBeNull();
});

describe('any plain dates, any keys', () => {
  function random(seed: number) {
    let state = seed;
    return (below: number) => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return Math.floor((state / 0x80000000) * below);
    };
  }

  it('leave a window on whole days that shows both of its ends, and an arrow never stands still inside the range', () => {
    let arrows = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const next = random(seed);
      const length = 2 + next([4, 30, 3000][seed % 3]!);
      const dates = [...new Set([0, ...Array.from({ length: 5 }, () => next(length)), length])].map(dayAt).sort();
      const c = chart(dates);
      for (let press = 0; press < 8; press++) {
        const before = c.window() ?? [dayAt(0), dayAt(length)];
        const key = ['+', '+', '-', 'ArrowLeft', 'ArrowRight'][next(5)]!;
        c.press(key);
        const at = `seed ${seed}, press ${press} of ${key}`;
        const after = c.window() ?? [dayAt(0), dayAt(length)];
        for (const end of after) expect(end, at).toMatch(/^\d{4}-\d\d-\d\d$/);
        const [lo, hi] = after as [string, string];
        expect(lo < hi && lo >= dayAt(0) && hi <= dayAt(length), at).toBe(true);
        expect(c.shown(), at).toEqual(dates.filter(date => date >= lo && date <= hi));
        const days = (pair: readonly unknown[]) => (Date.parse(pair[1] as string) - Date.parse(pair[0] as string)) / DAY;
        if (key.startsWith('Arrow')) {
          const right = key === 'ArrowRight';
          const atEnd = right ? before[1] === dayAt(length) : before[0] === dayAt(0);
          expect(days(after), at).toBe(days(before));
          if (atEnd) expect(after, at).toEqual(before);
          else {
            arrows++;
            expect(right ? lo > before[0]! : lo < before[0]!, at).toBe(true);
          }
        } else if (key === '-') expect(days(after), at).toBe(Math.min(length, days(before) * 2));
        else expect(days(after), at).toBeLessThanOrEqual(Math.max(1, days(before)));
      }
      cleanup();
    }
    expect(arrows).toBeGreaterThan(50);
  });
});

it('any turn of the wheel leaves a window of days that is shorter after a turn in, longer after a turn out, and the same after neither', () => {
  let state = 7;
  const random = () => (state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff) / 0x80000000;
  const days = ([lo, hi]: Span) => (hi - lo) / DAY;
  const seen = { in: 0, out: 0, back: 0, still: 0 };
  for (let round = 0; round < 3000; round++) {
    const length = 2 + Math.floor(random() * [5, 60, 3000][round % 3]!);
    // every fifth range is one a host cut inside a day, with up to a day more at both ends than the whole days in it
    const more = () => (round % 5 === 0 ? Math.ceil(random() * (DAY - 1)) : 0);
    const full: Span = [START - more(), START + length * DAY + more()];
    const clock = round % 2 === 1;
    const place = () => (clock ? full[0] + Math.round(random() * (full[1] - full[0])) : START + Math.floor(random() * (length + 1)) * DAY);
    const [a, b] = [place(), place()];
    const start: Span = a === b ? full : [Math.min(a, b), Math.max(a, b)];
    const share = random();
    // half of the turns go in and back out again by the same steps
    const ks = Array.from({ length: 1 + Math.floor(random() * 6) }, () => 2 ** (random() - 0.5));
    let exact = start;
    for (const k of round % 4 < 2 ? ks : [...ks, ...ks.map(k => 1 / k).reverse()]) exact = gestureSpan(exact, full, undefined, { from: share, to: share, k });
    const after = dayZoom(exact, start, full);
    const at = `round ${round}: ${days(start)} days, now ${days(exact)}`;
    if (after !== start && after !== full) for (const end of after) expect((end - START) % DAY, at).toBe(0);
    expect(after[0] >= full[0] && after[1] <= full[1] && after[1] > after[0], at).toBe(true);
    const turned = days(exact) - days(start);
    if (sameSpan(exact, start, full, undefined)) {
      seen.back++;
      expect(after, at).toBe(start);
    } else if (Math.abs(turned) < 1e-6) seen.still++;
    else if (turned < 0) {
      seen.in++;
      if (days(start) <= 1) expect(after, at).toBe(start);
      else expect(days(after), at).toBeLessThan(days(start));
      // whole days stay inside what they were cut from (a turn out held back at an end of the range moves the way back in)
      if (!clock && exact[0] >= start[0] && exact[1] <= start[1]) expect(after[0] >= start[0] && after[1] <= start[1], at).toBe(true);
    } else {
      seen.out++;
      expect(days(after), at).toBeGreaterThan(days(start));
      if (!clock && exact[0] <= start[0] && exact[1] >= start[1]) expect(after[0] <= start[0] && after[1] >= start[1], at).toBe(true);
    }
  }
  expect(seen.in).toBeGreaterThan(500);
  expect(seen.out).toBeGreaterThan(300);
  expect(seen.back).toBeGreaterThan(300);
});

it('keeps whole days inside a range a host cut in the middle of a day', () => {
  const full = [DAY / 2, 5 * DAY + 1] as const;
  expect(daySpan(full, full)).toBe(full);
  expect(daySpan([DAY / 2, 2 * DAY], full)).toEqual([DAY, 3 * DAY]);
  expect(daySpan([4 * DAY, 5 * DAY + 1], full)).toEqual([4 * DAY, 5 * DAY]);
  expect(dayStep(full, full, full, 1)).toBe(full);
  // two fingers turned about their middle come back to it but for the last bits of a float
  const old = [1.2 * DAY, 3.7 * DAY] as const;
  expect(dayMove([old[0] - 0.01, old[1]], old, full)).toBe(old);
  expect(dayMove([1.4 * DAY, 3.9 * DAY], old, full)).toEqual([DAY, 4 * DAY]);
  // a pointer in the middle of a day still leaves whole days
  expect(dayZoom([DAY, 3 * DAY + 2], [DAY, 3 * DAY], full)).toEqual([DAY, 4 * DAY]);
  // from the longest window of whole days, a turn out shows the whole range
  expect(dayZoom([0.9 * DAY, 5 * DAY], [DAY, 5 * DAY], full)).toBe(full);
  // turned in at one place and out at another: as long as it was, and moved
  expect(dayZoom([2.7 * DAY, 3.7 * DAY], [DAY, 2 * DAY], full)).toEqual([3 * DAY, 4 * DAY]);
  expect(canZoomDays(full)).toBe(true);
  expect(canZoomDays([DAY / 2, 2.5 * DAY])).toBe(false);
  expect(canZoomDays([-1e15, 0])).toBe(false);
});
