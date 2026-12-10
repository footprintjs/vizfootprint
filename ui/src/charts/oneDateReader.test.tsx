// @vitest-environment jsdom
/**
 * WHAT A CHART DRAWS, COUNTS AND SELECTS IS ONE READING OF A DATE, in every
 * zone. Every chart places a date cell by the library's one reader of a date
 * cell (`momentOf`, the rule a range compares its ends by), through `epochOf`.
 *
 * Each zone test renders its chart under three process zones (UTC, Los Angeles,
 * Kolkata) and asks for equal answers; the first test checks the zone really
 * moves, by the lenient reader the charts used before.
 *
 * The oracle for what a range keeps is the record library's own row test
 * (`matchesClause`), never the chart.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { equalWidthBins, matchesClause, momentOf, type IntervalClause } from 'vizfootprint/data';
import { VizLine, type LinePoint } from './VizLine.js';
import { VizHistogram } from './VizHistogram.js';
import { dateValue } from './locate/dateValue.js';
import { windowRefusal, windowSpan } from './window/windowSpan.js';
import { dayOf, epochOf, noValueNote, undatedNote } from '../primitives/scales.js';
import { histogramMarks, lineMarks, undrawnWords } from '../contract/marks/index.js';
import { lineData } from '../contract/lineData.js';
import { dateTextOf } from '../contract/marks/walk.js';

beforeAll(() => {
  if (typeof window.PointerEvent === 'undefined') {
    class PE extends MouseEvent {
      pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
      }
    }
    (window as unknown as { PointerEvent: typeof PE }).PointerEvent = PE;
  }
});

const ZONES = ['UTC', 'America/Los_Angeles', 'Asia/Kolkata'] as const;
const startZone = process.env['TZ'];
afterEach(() => {
  cleanup();
  if (startZone === undefined) delete process.env['TZ'];
  else process.env['TZ'] = startZone;
});

/** The answer of `ask` in each of the three zones, each render cleaned up before the next zone. */
function inZones<T>(ask: () => T): T[] {
  return ZONES.map((zone) => {
    process.env['TZ'] = zone;
    const answer = ask();
    cleanup();
    return answer;
  });
}

/** One answer, the same in every zone. */
function sameInEveryZone<T>(ask: () => T): T {
  const [first, ...rest] = inZones(ask);
  for (const other of rest) expect(other).toEqual(first);
  return first!;
}

const keptBy = (range: unknown, cells: readonly unknown[]): unknown[] =>
  cells.filter((d) => matchesClause({ d }, { kind: 'interval', field: 'd', value: range as IntervalClause['value'] }));

function drag(svg: Element, from: number, to: number): void {
  fireEvent.pointerDown(svg, { clientX: from, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: to, pointerId: 1 });
  fireEvent.pointerUp(svg, { clientX: to, pointerId: 1 });
}

describe('the one reader, at the chart side', () => {
  it('the zone really moves between the three runs: the lenient reader answers three moments for one zone-less date-time', () => {
    expect(new Set(inZones(() => Date.parse('2020-01-05T10:00'))).size).toBe(3);
  });

  it.each([
    ['2020-01-05', Date.UTC(2020, 0, 5), '2020-01-05'],
    ['2020-01-05T10:00', Date.UTC(2020, 0, 5, 10), '2020-01-05'],
    ['2020-01-05T23:00:00-05:00', Date.UTC(2020, 0, 6, 4), '2020-01-06'],
    ['2020-01-05T02:00:00+05:30', Date.UTC(2020, 0, 4, 20, 30), '2020-01-04'],
    ['Jan 5 2020', null, 'Jan 5 2020'],
    ['2024-02-30', null, '2024-02-30'],
    ['2026/01/04', null, '2026/01/04'],
  ] as const)('%s: placed at its moment and labelled by its UTC day, in every zone (text with none is said as written)', (text, epoch, day) => {
    expect(sameInEveryZone(() => [epochOf(text), dayOf(text), dateValue(text)])).toEqual([epoch, day, epoch]);
    expect(epochOf(text)).toBe(momentOf(text));
  });

  it('a number asked of a date axis is its epoch, as the scale holds it', () => {
    expect(dateValue(1_578_182_400_000)).toBe(1_578_182_400_000);
  });

  it('a Date names a moment only inside the years a range reads; its text is its ISO instant', () => {
    expect(dateTextOf(new Date(Date.UTC(2020, 0, 5, 10)))).toBe('2020-01-05T10:00:00.000Z');
    expect(dateTextOf(new Date(Date.UTC(10000, 0, 1)))).toBeNull();
    expect(dateTextOf(new Date(Number.NaN))).toBeNull();
    expect(dateTextOf('Jan 5 2020')).toBeNull();
  });

  it('the words for a date the axis cannot place: counted, in the words a row door says it in', () => {
    expect(undatedNote(0)).toBe('');
    expect(undatedNote(1)).toBe(' — 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)');
    expect(undatedNote(2)).toBe(' — 2 values are not drawn: they cannot be placed as a date (an ISO 8601 date such as 2020-01-05)');
    expect(undrawnWords({ filtered: 0, noValue: 0, notANumber: 1, outside: 0 }, { takes: 'date' })).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a date');
  });

  it('a window over zone-less date-times is a span of UTC moments in every zone; a bound no range reads is no date', () => {
    expect(sameInEveryZone(() => windowSpan(['2020-01-05T22:00', '2020-01-06T02:00'], 'dates'))).toEqual([Date.UTC(2020, 0, 5, 22), Date.UTC(2020, 0, 6, 2)]);
    expect(windowRefusal(['Jan 5 2020', '2020-01-06'], 'dates')).toBe('its axis places dates, and the two bounds are not both dates');
    expect(windowRefusal(['2020-01-05', '2024-02-30'], 'dates')).toBe('its axis places dates, and the two bounds are not both dates');
  });
});

describe('a column that mixes ISO cells and `Jan 5 2020`: drawn, counted, selected and said agree', () => {
  const CELLS = ['2020-01-01', '2020-01-03', 'Jan 5 2020', '2020-01-07T12:00', '2020-01-09'];

  it('a line draws the four cells with a moment, says the fifth, and its full brush keeps exactly the four', () => {
    const answer = sameInEveryZone(() => {
      const onEmit = vi.fn();
      const data: LinePoint[] = CELLS.map((date, i) => ({ date, value: i + 1 }));
      const { container } = render(<VizLine data={data} onEmit={onEmit} width={520} />);
      const svg = container.querySelector('svg.vzf-line')!;
      drag(svg, 0, 520);
      const range = onEmit.mock.calls[0]![0].rawValue as unknown;
      return {
        drawn: container.querySelectorAll('circle.vzf-line-dot').length,
        said: [...container.querySelectorAll('.vzf-undated-note')].map((n) => n.textContent),
        name: svg.getAttribute('aria-label'),
        range,
        kept: keptBy(range, CELLS),
      };
    });
    expect(answer.drawn).toBe(4);
    expect(answer.said).toEqual(['1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)']);
    expect(answer.name).toContain(undatedNote(1));
    expect(answer.range).toEqual(['2020-01-01', '2020-01-09']);
    expect(answer.kept).toEqual(['2020-01-01', '2020-01-03', '2020-01-07T12:00', '2020-01-09']);
  });

  it('the histogram door counts the four in its bins, says the fifth, and a range over every bin keeps exactly the four', () => {
    const rows = CELLS.map((d, i) => ({ d, id: `r${String(i)}` }));
    const answer = sameInEveryZone(() => {
      const out = histogramMarks({ rows, encodings: { x: 'd' }, buckets: 4 });
      const last = out.marks[out.marks.length - 1]!;
      return { counts: out.marks.map((m) => m.count), drawn: out.drawn, words: undrawnWords(out.undrawn, { takes: 'date' }), kept: keptBy([out.marks[0]!.x0, last.x1], CELLS) };
    });
    expect(answer.counts.reduce((a, b) => a + b, 0)).toBe(4);
    expect(answer.drawn).toBe(4);
    expect(answer.words).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a date');
    expect(answer.kept).toEqual(['2020-01-01', '2020-01-03', '2020-01-07T12:00', '2020-01-09']);
  });

  it('a line handed real Dates places them at their own instants, not at the machine\'s words for them', () => {
    const rows = [{ day: new Date(Date.UTC(2020, 0, 5, 23)), v: 1 }, { day: new Date(Date.UTC(2020, 0, 6, 1)), v: 2 }];
    const { data } = lineData({ rows, encodings: { x: 'day', y: 'v' }, domain: {}, callbacks: { emit: () => {}, hover: () => {}, reencodeRequest: () => {} }, layerId: undefined } as never, undefined);
    expect(data.map((p) => ('date' in p ? p.date : null))).toEqual(['2020-01-05T23:00:00.000Z', '2020-01-06T01:00:00.000Z']);
    const bad = lineData({ rows: [{ day: 'Jan 5 2020', v: 1 }], encodings: { x: 'day', y: 'v' }, domain: {}, callbacks: { emit: () => {}, hover: () => {}, reencodeRequest: () => {} }, layerId: undefined } as never, undefined);
    expect(bad.data.map((p) => ('date' in p ? p.date : null))).toEqual(['Jan 5 2020']);
  });

  it('a missing x is said as missing, in the doors\' words — never counted as a date the line cannot read', () => {
    const rows = [{ day: '2020-01-01', v: 1 }, { day: null, v: 2 }, { day: undefined, v: 3 }, { day: 'Jan 5 2020', v: 4 }, { day: '2020-01-09', v: 5 }];
    const { data } = lineData({ rows, encodings: { x: 'day', y: 'v' }, domain: {}, callbacks: { emit: () => {}, hover: () => {}, reencodeRequest: () => {} }, layerId: undefined } as never, undefined);
    // a missing cell becomes no text: never "null" or "undefined"
    expect(data.map((p) => ('date' in p ? p.date : null))).toEqual(['2020-01-01', '', '', 'Jan 5 2020', '2020-01-09']);
    const { container } = render(<VizLine data={data} width={520} />);
    const svg = container.querySelector('svg.vzf-line')!;
    expect(container.querySelectorAll('circle.vzf-line-dot')).toHaveLength(2);
    expect([...container.querySelectorAll('.vzf-undated-note')].map((n) => n.textContent)).toEqual([
      '2 points are not drawn: they have no value to draw',
      '1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)',
    ]);
    expect(svg.getAttribute('aria-label')).toContain(`${noValueNote(2)}${undatedNote(1)}`);
    // the line door says the same rows the same way
    const door = undrawnWords(lineMarks({ rows: rows.map((r, i) => ({ ...r, id: `r${String(i)}` })), encodings: { x: 'day', y: 'v' } }).undrawn, { takes: 'date' });
    expect(door).toBe('3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a date');
  });

  it('the words for a missing x', () => {
    expect(noValueNote(0)).toBe('');
    expect(noValueNote(1)).toBe(' — 1 point is not drawn: it has no value to draw');
  });
});

describe('zone-less date-times beside zoned ones: the same picture, the same selection, in every zone', () => {
  // with no zone these are UTC clock times; read in the machine's zone they would slide past the zoned ones
  const CELLS = ['2026-04-01T22:00', '2026-04-02T03:00:00Z', '2026-04-01T23:30', '2026-04-02T00:30', '2026-04-02T05:00', '2026-04-02T12:00'];

  it('a brush on the line: the dots stand where they stand, the bounds are the same, and the rows kept are the rows the brush covers', () => {
    const answer = sameInEveryZone(() => {
      const onEmit = vi.fn();
      const data: LinePoint[] = CELLS.map((date, i) => ({ date, value: i + 1 }));
      const { container } = render(<VizLine data={data} onEmit={onEmit} width={520} />);
      const dots = [...container.querySelectorAll('circle.vzf-line-dot')].map((dot) => ({ x: Number(dot.getAttribute('cx')), title: dot.querySelector('title')!.textContent }));
      drag(container.querySelector('svg.vzf-line')!, 160, 420);
      const range = onEmit.mock.calls[0]![0].rawValue as readonly [string, string];
      return { dots, range, kept: keptBy(range, CELLS) };
    });
    // drawn left to right in time order, a zoned cell among the zone-less ones
    expect(answer.dots.map((d) => d.x)).toEqual([...answer.dots.map((d) => d.x)].sort((a, b) => a - b));
    // the brush covers the dots from its low bound's to its high bound's (it snaps to the data's own dates)
    const covered = CELLS.filter((c) => momentOf(c)! >= momentOf(answer.range[0])! && momentOf(c)! <= momentOf(answer.range[1])!);
    expect(answer.kept).toEqual(covered);
    expect(answer.kept.length).toBeGreaterThan(0);
  });

  it('a pressed histogram bar selects exactly the rows it counts, bar by bar', () => {
    const answer = sameInEveryZone(() => {
      const bins = equalWidthBins(CELLS, { buckets: 3 });
      const data = bins.bins.map((b) => ({ ...b }));
      return data.map((bar, i) => {
        const onEmit = vi.fn();
        const { container } = render(<VizHistogram data={data} field="d" onEmit={onEmit} />);
        const hit = container.querySelectorAll('rect.vzf-histbar')[i]!;
        const x = Number(hit.getAttribute('x')) + Number(hit.getAttribute('width')) / 2;
        drag(container.querySelector('svg.vzf-histogram')!, x, x);
        const range = onEmit.mock.calls.at(-1)![0].rawValue as unknown;
        cleanup();
        return { count: bar.count, range, kept: keptBy(range, CELLS) };
      });
    });
    expect(answer.map((bar) => bar.count)).toEqual([3, 2, 1]);
    for (const bar of answer) expect(bar.kept.length).toBe(bar.count);
  });

  it('the line labels its dates by the UTC day of each moment', () => {
    const labels = sameInEveryZone(() => {
      const { container } = render(<VizLine data={[{ date: '2020-01-05T23:00:00-05:00', value: 1 }, { date: '2020-01-04T10:00', value: 2 }]} width={520} />);
      return [...container.querySelectorAll('text.vzf-tick')].map((t) => t.textContent).filter((t) => t!.startsWith('2020'));
    });
    expect(labels).toEqual(['2020-01-04', '2020-01-06']);
  });
});
