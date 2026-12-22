// @vitest-environment jsdom
/**
 * A BAR AND A LINE TELL ONE STORY ABOUT THE SAME SOURCE ROWS. Each rule is
 * pinned on the drawn chart (its name and its marks) and on what an assistant
 * reads (the chart context). The generated test at the end feeds both charts
 * the same random rows.
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { missingPosition } from 'vizfootprint/data';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizBar } from '../VizBar.js';
import { VizLine } from '../VizLine.js';
import type { RawBarProps } from './bar.js';
import type { RawLineProps } from './line.js';

polyfillPointerEvent();
afterEach(cleanup);

function read(chart: React.ReactNode) {
  const context = createDashboardContext();
  const { container } = render(<DashboardContextProvider context={context}>{chart}</DashboardContextProvider>);
  return {
    name: container.querySelector('svg')!.getAttribute('aria-label')!,
    svg: container,
    bars: [...container.querySelectorAll('.vzf-barrect')].map(el => el.getAttribute('aria-label')),
    tip: container.querySelector('.vzf-barrect title, .vzf-line-dot title')?.textContent,
    told: context.read().charts[0]!,
  };
}
const bar = (props: RawBarProps) => read(<VizBar {...props} />);
const line = (props: RawLineProps) => read(<VizLine {...props} />);

const HUGE = Number.MAX_VALUE;

describe('what is left out', () => {
  it('draws the sums that fit and says how many are too large for a number', () => {
    const data = [{ t: 1, v: HUGE }, { t: 1, v: HUGE }, { t: 2, v: 5 }];
    const b = bar({ data, x: 't', y: 'v', aggregate: 'sum' });
    expect(b.bars).toEqual(['select 2 (5)']);
    expect(b.name).toBe('sum v by t — 1 sum exceeds the numeric range');
    expect(b.told).toMatchObject({ marks: 1, omitted: 2 });
    const l = line({ data, x: 't', y: 'v', aggregate: 'sum' });
    expect(l.name).toBe('sum v over t — 1 sum exceeds the numeric range');
    expect(l.told).toMatchObject({ marks: 1, omitted: 2 });
    const none = bar({ data: data.slice(0, 2), x: 't', y: 'v', aggregate: 'sum' });
    expect(none.svg.textContent).toContain('nothing is drawn: 1 sum exceeds the numeric range');
    expect(none.told).toMatchObject({ marks: 0, omitted: 2 });
  });

  it('neither merges nor crashes on 1 beside "1"', () => {
    const data = [{ t: 1, k: 1, v: 2 }, { t: 1, k: '1', v: 3 }, { t: 1, k: 'a', v: 4 }, { t: 2, k: '1', v: 3 }];
    const why = '3 rows draw nothing: their label stands for more than one value';
    const b = bar({ data, x: 'k', y: 'v' });
    expect(b.bars).toEqual(['select a (4)']);
    expect(b.name).toBe(`mean v by k — ${why}`);
    expect(b.told).toMatchObject({ marks: 1, omitted: 3 });
    const l = line({ data, x: 't', y: 'v', seriesField: 'k' });
    expect(l.name).toBe(`mean v over t — ${why}`);
    expect(l.told).toMatchObject({ marks: 1, omitted: 3, details: { series: 1 } });
  });

  it('keeps the two dates of one second as two series', () => {
    const data = [1, 2].map(ms => ({ t: 1, k: new Date(ms), v: ms }));
    expect(line({ data, x: 't', y: 'v', seriesField: 'k' }).told).toMatchObject({ marks: 2, omitted: 0, details: { series: 2 } });
  });

  it('a row that draws nothing cannot break the run of another value with the same label', () => {
    const data = [{ t: 1, k: 1, v: 1 }, { t: 2, k: '1', v: null }, { t: 3, k: 1, v: 3 }];
    const l = line({ data, x: 't', y: 'v', seriesField: 'k' });
    expect(l.svg.querySelectorAll('.vzf-line-path')).toHaveLength(1);
    expect(l.name).toContain('1 row draws nothing: 1 has no value to draw');
    expect(l.told).toMatchObject({ marks: 2, omitted: 1 });
    // nor where the label is the short one of a date, which is only written in full beside its rival
    const d = new Date(1);
    const dated = line({ data: [{ t: 1, k: d, v: 1 }, { t: 2, k: String(d), v: null }, { t: 3, k: d, v: 3 }], x: 't', y: 'v', seriesField: 'k' });
    expect(dated.svg.querySelectorAll('.vzf-line-path')).toHaveLength(1);
    expect(dated.told).toMatchObject({ marks: 2, omitted: 1, details: { series: 1 } });
  });

  it('still names a series none of whose rows can be drawn', () => {
    const data = [{ t: 1, k: 'a', v: 1 }, { t: 2, k: 'b', v: null }, { t: 3, k: null, v: 1 }];
    const l = line({ data, x: 't', y: 'v', seriesField: 'k' });
    expect(l.told).toMatchObject({ marks: 1, omitted: 2, details: { series: 2 } });
    expect(l.svg.querySelector('.vzf-line-legend')!.textContent).toBe('ab');
  });

  it('tells a missing measurement from one that is not a number', () => {
    const data = [{ t: 1, v: 1 }, { t: 1, v: '7' }, { t: 1, v: Infinity }, { t: 1, v: null }, { t: null, v: 1 }];
    const why = '4 rows draw nothing: 2 have no value to draw, 2 hold a value that cannot be placed as a number';
    expect(bar({ data, x: 't', y: 'v' }).name).toBe(`mean v by t — ${why}`);
    expect(line({ data, x: 't', y: 'v' }).name).toBe(`mean v over t — ${why}`);
  });

  it('a line of numbers says which rows its axis has no place for, and draws none of them', () => {
    const day = new Date(Date.UTC(2026, 2, 1));
    const l = line({ data: [1, 2, 'soon', day, '2026-03-02', Infinity].map(t => ({ t, v: 1 })), x: 't', y: 'v' });
    expect(l.name).toContain('4 rows draw nothing: 4 hold a value that cannot be placed as a number');
    expect(l.told).toMatchObject({ marks: 2, omitted: 4, channels: { x: { domain: [1, 2] } } });
  });

  it('a number in a row with no series does not take the axis from the dates', () => {
    const data = [{ t: 7, k: null, v: 1 }, { t: '2026-03-01', k: 'a', v: 1 }, { t: '2026-03-02', k: 'a', v: 2 }];
    const l = line({ data, x: 't', y: 'v', seriesField: 'k' });
    expect(l.name).toBe('mean v over t — 1 row has no series');
    expect(l.told).toMatchObject({ marks: 2, omitted: 1, channels: { x: { scale: 'date' } } });
  });

  it('a number that no drawn row holds does not take the axis from the dates', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05'].map((t, v) => ({ t, k: 'a', v }));
    const unmeasured = line({ data: [...days.slice(0, 2), { t: 7, k: 'a', v: null }, ...days.slice(2)], x: 't', y: 'v' });
    expect(unmeasured.name).toContain('1 value is not drawn: it cannot be placed as a date');
    expect(unmeasured.told).toMatchObject({ marks: 5, omitted: 1, channels: { x: { scale: 'date' } } });
    expect(unmeasured.svg.querySelectorAll('.vzf-line-path')).toHaveLength(1);
    const unnamed = line({ data: [{ t: 7, k: 1, v: 1 }, ...days, { t: 8, k: '1', v: 1 }], x: 't', y: 'v', seriesField: 'k' });
    expect(unnamed.name).toContain('2 values are not drawn: they cannot be placed as a date');
    expect(unnamed.told).toMatchObject({ marks: 5, omitted: 2, channels: { x: { scale: 'date' } } });
  });

  it('rows that draw nothing choose the axis only where no row can be drawn', () => {
    const said = (data: readonly object[]) => line({ data, x: 't', y: 'v', seriesField: 'k' }).name;
    expect(said([{ t: 1, k: 1, v: 1 }, { t: 2, k: '1', v: 1 }])).toContain('2 rows draw nothing: their label stands for more than one value');
    expect(said([{ t: 1, k: 'a', v: null }])).toContain('1 row draws nothing: 1 has no value to draw');
    expect(said([{ t: 'soon', k: 'a', v: 1 }])).toContain('1 value is not drawn');
  });

  it('a line of dates says which rows hold no date', () => {
    const l = line({ data: ['2026-03-01', '2026-03-02', 'soon', Infinity].map(t => ({ t, k: 'a', v: 1 })), x: 't', y: 'v', seriesField: 'k' });
    expect(l.name).toContain('2 values are not drawn: they cannot be placed as a date');
    expect(l.told).toMatchObject({ marks: 2, omitted: 2 });
  });
});

describe('a line on a given category order', () => {
  const domain = { categories: ['1', '2026-03-01'] };
  const slots = (l: ReturnType<typeof read>) => [...l.svg.querySelectorAll('.vzf-line-dot title')].map(tip => tip.textContent);

  it('draws a number and a date in their own slots, joined, and leaves nothing out', () => {
    const l = line({ data: [{ t: 1, v: 1 }, { t: '2026-03-01', v: 2 }], x: 't', y: 'v', domain });
    expect(l.name).toBe('mean v over t');
    expect(slots(l)).toEqual([expect.stringMatching(/^1 /), expect.stringMatching(/^2026-03-01 /)]);
    expect(l.svg.querySelectorAll('.vzf-line-path')).toHaveLength(1);
    expect(l.told).toMatchObject({ marks: 2, omitted: 0 });
  });

  it('gives a category the order does not name its own slot after it', () => {
    const l = line({ data: [{ t: 'Mon', v: 1 }, { t: 'Tue', v: 2 }], x: 't', y: 'v', domain });
    expect(l.name).toBe('mean v over t');
    expect(slots(l)).toEqual([expect.stringMatching(/^Mon /), expect.stringMatching(/^Tue /)]);
    expect(l.told).toMatchObject({ marks: 2, omitted: 0 });
  });

  it('leaves out the rows of a slot that stands for two values, as a bar does, and keeps a missing position a gap', () => {
    const data = [{ t: 1, v: 1 }, { t: '1', v: 5 }, { t: 'Mon', v: 1 }, { t: null, v: 1 }, { t: 'Tue', v: 2 }, { t: 'Wed', v: null }, { t: 'Thu', v: '7' }];
    const l = line({ data, x: 't', y: 'v', domain: { categories: ['1', 'Mon', 'Tue'] } });
    const b = bar({ data, x: 't', y: 'v' });
    const why = '3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number. 2 rows draw nothing: their label stands for more than one value';
    expect([l.name, b.name]).toEqual([`mean v over t — ${why}`, `mean v by t — ${why}`]);
    expect(l.told).toMatchObject({ marks: 2, omitted: 5 });
    expect(l.svg.querySelectorAll('.vzf-line-path')).toHaveLength(0);
  });

  it('a row with no measurement does not take or break the slot of another value', () => {
    const data = [{ t: 'Mon', v: 1 }, { t: '1', v: null }, { t: 1, v: 2 }];
    const l = line({ data, x: 't', y: 'v', domain: { categories: ['Mon', '1'] } });
    expect(slots(l)).toHaveLength(2);
    expect(l.svg.querySelectorAll('.vzf-line-path')).toHaveLength(1);
    expect(l.told).toMatchObject({ marks: 2, omitted: 1 });
  });

  it('draws a cell that JavaScript cannot print, and one that prints as nothing, under a name', () => {
    const bare = Object.create(null) as object;
    const data = [{ t: bare, v: 1 }, { t: [], v: 2 }, { t: 'z', v: 3 }];
    const names = [/^\[object Object\] /, /^\[\] /, /^z /].map(name => expect.stringMatching(name) as string);
    const l = line({ data, x: 't', y: 'v', domain: { categories: ['q'] } });
    expect(slots(l)).toEqual(names);
    expect(l.told).toMatchObject({ marks: 3, omitted: 0 });
    const b = bar({ data, x: 't', y: 'v' });
    expect(b.name).toBe('mean v by t');
    expect(b.bars).toHaveLength(3);
    const series = line({ data: data.map(({ t, v }) => ({ s: t, t: '2026-03-01', v })), x: 't', y: 'v', seriesField: 's' });
    expect(series.name).toBe('mean v over t');
    expect(series.told).toMatchObject({ marks: 3, omitted: 0 });
  });

  it('gives each moment its own slot, however a kind of date writes itself', () => {
    class Day extends Date { override toISOString() { return 'some day'; } }
    const data = [{ t: new Day(0), v: 1 }, { t: new Day(1), v: 2 }];
    expect(slots(line({ data, x: 't', y: 'v', domain }))).toEqual([expect.stringMatching(/^1970-01-01T00:00:00.000Z /), expect.stringMatching(/^1970-01-01T00:00:00.001Z /)]);
  });

  it('writes a date as the text of its moment, whether a cell holds the text or the date', () => {
    const day = new Date(Date.UTC(2026, 2, 1));
    const data = [{ t: day, v: 1 }, { t: day.toISOString(), v: 3 }, { t: Infinity, v: 1 }];
    const l = line({ data, x: 't', y: 'v', domain: { categories: [day.toISOString()] } });
    expect(slots(l)).toEqual([expect.stringMatching(/2 rows/), expect.stringMatching(/^Infinity /)]);
    expect(l.told).toMatchObject({ marks: 2, omitted: 0 });
    // a press on the slot sends the cell, as a press on a bar does
    const onEmit = vi.fn();
    const svg = line({ data: [{ t: day, v: 1 }], x: 't', y: 'v', domain: { categories: [day.toISOString()] }, onEmit }).svg.querySelector('svg')!;
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 180, clientY: 60 });
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 180, clientY: 60 });
    expect(onEmit.mock.calls).toEqual([[{ encoding: { field: 't', kind: 'point' }, rawValue: day }]]);
  });
});

describe('the words of the measure', () => {
  const data = [{ t: 1, v: 1, w: 9 }, { t: 1, v: 2, w: 9 }];
  const fieldLabels = [{ field: 'v', label: 'Wait', unit: 'min' }];
  const labelOf = (chart: ReturnType<typeof read>) => chart.told.channels.y!.label;

  it.each(['mean', 'sum'] as const)('says the statistic %s with the caller’s own label, everywhere the measure is named', aggregate => {
    const own = `${aggregate} Minutes`;
    const b = bar({ data, x: 't', y: 'v', aggregate, measure: { field: 'v', label: 'Minutes', unit: 'min' } });
    expect(b.name).toBe(`${own} by t`);
    expect(b.told).toMatchObject({ title: `${own} by t`, channels: { y: { field: 'v', label: own, unit: 'min' } }, details: { aggregate } });
    expect(b.tip).toBe(`click to select 1 · ${own} ${aggregate === 'sum' ? 3 : 1.5} min`);
    const l = line({ data, x: 't', y: 'v', aggregate, yLabel: 'Minutes' });
    expect(l.name).toBe(`${own} over t`);
    expect(l.svg.querySelector('[data-vzf="axis-title"][data-field="v"]')!.textContent).toContain(own);
    expect(l.told).toMatchObject({ title: `${own} over t`, channels: { y: { field: 'v', label: own } }, details: { aggregate } });
    expect(l.tip).toBe(`1 · ${own} ${aggregate === 'sum' ? '3' : '1.5'} (2 rows)`);
  });

  it('titles both charts from the column’s declared label', () => {
    for (const lists of [{ fieldLabels }, { columns: fieldLabels.map(c => ({ ...c, type: 'number' as const })) }] as const) {
      for (const chart of [bar, line] as const) {
        expect(labelOf(chart({ data, x: 't', y: 'v', ...lists } as never))).toBe('mean Wait (min)');
        expect(labelOf(chart({ data, x: 't', y: 'v', aggregate: 'count', ...lists } as never))).toBe('count Wait');
      }
    }
  });

  it('names the caller’s own unit once, and no other', () => {
    const given = { data, x: 't', y: 'v', fieldLabels };
    const own = bar({ ...given, measure: { field: 'v', unit: 'h' } });
    expect(own.tip).toBe('click to select 1 · mean Wait 1.5 h');
    expect(own.told.channels.y).toMatchObject({ label: 'mean Wait', unit: 'h' });
    expect(bar({ ...given, measure: { field: 'v' } }).tip).toBe('click to select 1 · mean Wait (min) 1.5');
    expect(bar({ data, x: 't', y: 'v', measure: { field: 'v', unit: 'h' } }).tip).toBe('click to select 1 · mean v 1.5 h');
  });

  it('a count is never an amount in the column’s unit', () => {
    const b = bar({ data, x: 't', y: 'v', aggregate: 'count', measure: { field: 'v', label: 'Visits', unit: 'min' } });
    expect(b.tip).toBe('click to select 1 · Visits 2');
    expect(b.bars).toEqual(['select 1 (2)']);
    expect(b.told.channels.y!.unit).toBeUndefined();
  });

  it('keeps the caller’s label on a count, and one wording without it', () => {
    const measure = { field: 'v', label: 'Visits' };
    for (const y of ['v', undefined] as const) {
      const [b, l] = [bar({ data, x: 't', y, aggregate: 'count', measure }), line({ data, x: 't', y, aggregate: 'count', yLabel: 'Visits' })];
      expect([b.name, l.name]).toEqual(['Visits by t', 'Visits over t']);
      expect([labelOf(b), labelOf(l)]).toEqual(['Visits', 'Visits']);
      expect(l.tip).toBe('1 · Visits 2 (2 rows)');
      const plain = [bar({ data, x: 't', y, aggregate: 'count' }), line({ data, x: 't', y, aggregate: 'count' })];
      expect(plain.map(labelOf)).toEqual(y ? ['count v', 'count v'] : ['count', 'count']);
    }
  });

  it('a label with nothing to see names nothing, and neither does the label of another column', () => {
    expect(labelOf(bar({ data, x: 't', y: 'v', measure: { field: 'v', label: ' ' } }))).toBe('mean v');
    expect(labelOf(line({ data, x: 't', y: 'v', yLabel: ' ' }))).toBe('mean v');
    const moved = bar({ data, x: 't', y: 'v', encoding: { y: 'w' }, measure: { field: 'v', label: 'Minutes', unit: 'min' } });
    expect(moved.told.channels.y).toEqual(expect.objectContaining({ field: 'w', label: 'mean w' }));
    expect(moved.told.channels.y!.unit).toBeUndefined();
  });

  it('a count of rows names no column', () => {
    const l = line({ data, x: 't', onReencode: () => {} });
    expect(l.told.channels.y!.field).toBeUndefined();
    expect(l.svg.querySelector('[data-axis-channel="y"]')!.hasAttribute('data-field')).toBe(false);
    expect(l.svg.querySelector('[data-field="count"]')).toBeNull();
    expect(bar({ data, x: 't' }).told.channels.y!.field).toBeUndefined();
    // a column that is really called count is still named
    expect(line({ data: [{ t: 1, count: 4 }], x: 't', y: 'count' }).told.channels.y!.field).toBe('count');
  });
});

describe('the same random rows', () => {
  /** A small seeded generator (mulberry32): a failing seed runs again by its number. */
  function random(seed: number) {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const MISSING = [null, undefined, '', ' ', NaN, new Date(NaN)];
  const MIXED = [1, '1', 2, '2', true, 'true', 'a', 'b', 0, false, new Date(0), new Date(1), new Date(5000), String(new Date(5000))];
  const VALUES = [1, 2.5, -3, 0, HUGE, -HUGE, HUGE, HUGE, '7', Infinity, true];
  const DAYS = ['2026-03-01', '2026-03-02', '2026-03-03T10:00Z', new Date(Date.UTC(2026, 2, 4)), new Date(Date.UTC(2026, 2, 4))];
  const NUMBERS = [1, 2, 3, -4.5, 0];

  /** The counts a chart SAYS, read back from its accessible name. A line says "no series" where a bar says "no value". */
  function said(name: string) {
    const count = (words: RegExp) => Number(words.exec(name)?.[1] ?? 0);
    return {
      noValue: count(/(\d+) (?:has|have) no value to draw/) + count(/(\d+) rows? (?:has|have) no series/),
      notANumber: count(/(\d+) holds? a value that cannot be placed as a number/),
      ambiguous: count(/(\d+) rows draw nothing: their label/),
      overflow: count(/(\d+) sums? exceeds? the numeric range/),
    };
  }

  it('name one statistic, one measure and one set of left-out counts on both charts', () => {
    const seen = { noValue: 0, notANumber: 0, ambiguous: 0, overflow: 0 };
    for (let seed = 1; seed <= 240; seed++) {
      const next = random(seed);
      const pick = <T,>(from: readonly T[]): T => from[Math.floor(next() * from.length)]!;
      const cell = (from: readonly unknown[]) => pick(next() < 0.1 ? MISSING : from);
      const positions: readonly unknown[] = pick([DAYS, NUMBERS]);
      const data = Array.from({ length: 1 + Math.floor(next() * 24) }, (_, id) => ({ id, one: 1, k: cell(MIXED), t: cell(positions), v: cell(VALUES) }))
        // a missing position interrupts a line, which then takes the same x again after it: keep the interruption last
        .sort((a, b) => Number(missingPosition(a.t)) - Number(missingPosition(b.t)));
      const aggregate = pick(['sum', 'mean', 'count', undefined] as const);
      const y = aggregate === 'sum' || aggregate === 'mean' || next() < 0.7 ? 'v' : undefined;
      const label = next() < 0.3 ? 'Load' : undefined;
      const names = next() < 0.3 ? { fieldLabels: [{ field: 'v', label: 'Wait', unit: 'min' }] } : {};
      const common = { data, y, aggregate, ...names };
      const measure = label && { measure: { field: 'v', label } };
      // the bar's categories are once the line's series and once its positions
      for (const [x, place] of [['k', { x: 'one', seriesField: 'k' }], ['t', { x: 't' }]] as const) {
        const b = bar({ ...common, x, ...measure } as RawBarProps);
        const l = line({ ...common, ...place, ...(label && { yLabel: label }) } as RawLineProps);
        const at = `seed ${seed}, bars over ${x}`;
        expect(b.told.details!.aggregate, at).toBe(aggregate ?? (y ? 'mean' : 'count'));
        expect(l.told.details!.aggregate, at).toBe(b.told.details!.aggregate);
        expect(l.told.channels.y!.label, at).toBe(b.told.channels.y!.label);
        expect(l.told.channels.y!.field, at).toBe(b.told.channels.y!.field);
        expect(l.told.omitted, at).toBe(b.told.omitted);
        expect(l.told.marks, at).toBe(b.told.marks);
        const counts = said(b.name);
        expect(said(l.name), at).toEqual(counts);
        // every row left out is explained: with no sum too large, the counts add up to the rows
        if (counts.overflow === 0) expect(counts.noValue + counts.notANumber + counts.ambiguous, at).toBe(b.told.omitted);
        else expect(b.told.omitted, at).toBeGreaterThan(counts.noValue + counts.notANumber + counts.ambiguous);
        for (const why of Object.keys(seen) as (keyof typeof seen)[]) seen[why] += counts[why];
        // on a given order of categories every position is one, as on the bars
        const banded = line({ ...common, ...place, domain: { categories: ['a', '2'] }, ...(label && { yLabel: label }) } as RawLineProps);
        expect(said(banded.name), at).toEqual(counts);
        expect(banded.told.omitted, at).toBe(b.told.omitted);
        expect(banded.told.marks, at).toBe(b.told.marks);
        cleanup();
      }
    }
    // the rows reached every reason
    expect(Object.values(seen).every(count => count > 20), JSON.stringify(seen)).toBe(true);
  });
});
