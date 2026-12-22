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
import { canZoomDays, daySpan, dayStep, dayZoom } from './instantWindow.js';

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
    expect(c.words()).toBe('');
    for (let i = 0; i < 12; i++) wheel();
    expect(c.words()).toMatch(/^showing x 2024-\d\d-\d\d – 2024-\d\d-\d\d; nothing is filtered$/);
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

  it('records nothing when it turns back to where it began', () => {
    const c = chart(TEN, { x: [dayAt(3), dayAt(7)] });
    const svg = c.root.querySelector('svg.vzf-line')!;
    for (const deltaY of [-1, 1]) fireEvent.wheel(svg, { ctrlKey: true, deltaY, ...c.at(0.5) });
    c.settle();
    expect(c.recorded).toEqual([]);
  });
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

it('keeps whole days inside a range a host cut in the middle of a day', () => {
  const full = [DAY / 2, 5 * DAY + 1] as const;
  expect(daySpan(full, full)).toBe(full);
  expect(daySpan([DAY / 2, 2 * DAY], full)).toEqual([DAY, 3 * DAY]);
  expect(daySpan([4 * DAY, 5 * DAY + 1], full)).toEqual([4 * DAY, 5 * DAY]);
  expect(dayStep(full, full, full, 1)).toBe(full);
  // a pointer in the middle of a day still leaves whole days
  expect(dayZoom([DAY, 3 * DAY + 2], [DAY, 3 * DAY], full)).toEqual([DAY, 4 * DAY]);
  expect(canZoomDays(full)).toBe(true);
  expect(canZoomDays([DAY / 2, 2.5 * DAY])).toBe(false);
  expect(canZoomDays([-1e15, 0])).toBe(false);
});
