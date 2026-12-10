// @vitest-environment jsdom
/**
 * A CONDITION ON ITS PANEL — `placementOf(act, views, panels)` for every form of condition act, written out by
 * hand, then generated and judged by an oracle apart from the pointer: the core's own rule
 * (`vizfootprint/session` · `conditionEmission`), asked whether any setting of the panel lands exactly that record,
 * and the panel itself (`<ColumnFilter>`, rendered), asked whether it holds the place the pointer names.
 *
 * `plot` is a scatter showing `score` on x; `other` shows `price` there; `conditions` draws no chart (the lookup
 * knows no such view). The panel lookup answers `#panel` for every view.
 *
 * | the act | on `plot` (shows the field) | on `other` (does not) | on `conditions` (no chart) |
 * |---|---|---|---|
 * | a range open at one end, each way, on a number or a date | the panel, highlighted | the panel | the panel |
 * | a range closed at both ends | the chart's drag, as before | the panel | the panel |
 * | equal to a number, a text, true/false | the chart's press, as before | the panel | the panel |
 * | not equal to one value; one of several values | the panel | the panel | the panel |
 * | a date's UTC day (a day kept, the next left out) | the chart's drag, as before | the panel | the panel |
 * | anything the panel cannot make (a time in a bound, a date's equal as a point, several values left out, a value of no kind the panel types, one of on true/false, an empty text) | the chart's answer | its `field-not-shown` | its `unknown-view` |
 * | any of these, with no panel lookup | every answer exactly as before |
 */
import { isDeepStrictEqual } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { conditionEmission, conditionsFor, conditionWords, rangeEndWords, rangeWords, type ConditionOperator, type DispatchAction } from 'vizfootprint/session';
import type { ChartEmission } from 'vizfootprint/selection';
import { locatePort } from '../contract/locate.js';
import { ColumnFilter } from '../panels/ColumnFilter.js';
import { madeOnPanel } from './conditionPlace.js';
import { comparisonWords } from './words.js';
import { placementOf, type PlacementAnswer, type ViewOnScreen } from './index.js';

afterEach(cleanup);

const cause = { requestedBy: 'agent', computedBy: 'agent' } as unknown as DispatchAction['cause'];
const act = (body: Record<string, unknown>): DispatchAction => ({ viewId: 'conditions', field: 'score', ...body, cause }) as unknown as DispatchAction;

const VIEWS: Readonly<Record<string, ViewOnScreen>> = {
  plot: { locate: locatePort(), element: '#plot', shows: { x: 'score' } },
  other: { locate: locatePort(), element: '#other', shows: { x: 'price' } },
};
const views = (id: string): ViewOnScreen | undefined => VIEWS[id];
const panels = (): string => '#panel';

const option = (type: string, is: string, field = 'score'): string => `option[data-field="${field}"][data-type="${type}"][data-conditions~="${is}"]`;
const onPanel = (words: string, ...ways: readonly (readonly [string, string])[]): PlacementAnswer => ({
  placed: true,
  placement: { target: { on: 'element', selector: `:is(#panel):has(${ways.map(([type, is]) => option(type, is)).join(', ')})`, name: 'the condition panel for "score"' }, gesture: 'point', words: `a condition on "score": ${words}` },
});

describe('the case table: each form of condition, by hand', () => {
  const ROWS: readonly (readonly [string, Record<string, unknown>, PlacementAnswer])[] = [
    ['at least a number', { verb: 'filter', range: [3, null] }, onPanel('at least 3, no upper end', ['number', 'at-least'])],
    ['more than a number', { verb: 'filter', range: [{ exclusive: 3 }, null] }, onPanel('more than 3, no upper end', ['number', 'more-than'])],
    ['at most a number', { verb: 'filter', range: [null, 3] }, onPanel('at most 3, no lower end', ['number', 'at-most'])],
    ['less than a number', { verb: 'filter', range: [null, { exclusive: 3 }] }, onPanel('less than 3, no lower end', ['number', 'less-than'])],
    ['after a day', { verb: 'filter', range: [{ exclusive: '2026-01-05' }, null] }, onPanel('after "2026-01-05" 00:00 UTC, no upper end', ['date', 'more-than'])],
    ['before a day', { verb: 'filter', range: [null, { exclusive: '2026-01-05' }] }, onPanel('before "2026-01-05", no lower end', ['date', 'less-than'])],
    ['at least a day', { verb: 'filter', range: ['2026-01-05', null] }, onPanel('at least "2026-01-05", no upper end', ['date', 'at-least'])],
    // a kept high end and a low end that leaves its value out are one moment, said as the record's words say it
    ['at most a day', { verb: 'filter', range: [null, '2026-05-31'] }, onPanel('at most "2026-05-31" 00:00 UTC, no lower end', ['date', 'at-most'])],
    ['between two equal days, both kept', { verb: 'filter', range: ['2026-01-05', '2026-01-05'] }, onPanel('between "2026-01-05" and "2026-01-05": one moment, "2026-01-05" 00:00 UTC', ['date', 'between'])],
    ['between a day left out and a day kept', { verb: 'filter', range: [{ exclusive: '2026-01-05' }, '2026-02-01'] }, onPanel('between "2026-01-05" 00:00 UTC and "2026-02-01" 00:00 UTC, leaving out the low end', ['date', 'between'])],
    ['between two numbers', { verb: 'filter', range: [3, 7] }, onPanel('between 3 and 7', ['number', 'between'])],
    ['between, leaving out the low end', { verb: 'filter', range: [{ exclusive: 3 }, 7] }, onPanel('between 3 and 7, leaving out the low end', ['number', 'between'])],
    ['between, leaving out the high end', { verb: 'filter', range: [3, { exclusive: 7 }] }, onPanel('between 3 and 7, leaving out the high end', ['number', 'between'])],
    ['between, leaving out both ends', { verb: 'filter', range: [{ exclusive: 3 }, { exclusive: 7 }] }, onPanel('between 3 and 7, leaving out both ends', ['number', 'between'])],
    ['between equal ends, both kept', { verb: 'filter', range: [3, 3] }, onPanel('between 3 and 3', ['number', 'between'])],
    ['between two days', { verb: 'filter', range: ['2026-01-05', '2026-02-01'] }, onPanel('between "2026-01-05" and "2026-02-01" 00:00 UTC', ['date', 'between'])],
    ['a date\'s UTC day', { verb: 'filter', range: ['2026-01-05', { exclusive: '2026-01-06' }] }, onPanel('on the UTC day "2026-01-05"', ['date', 'between'], ['date', 'equal'])],
    ['the last day of a year', { verb: 'filter', range: ['2025-12-31', { exclusive: '2026-01-01' }] }, onPanel('on the UTC day "2025-12-31"', ['date', 'between'], ['date', 'equal'])],
    ['equal to a number', { verb: 'select', value: 3 }, onPanel('equal to 3', ['number', 'equal'])],
    ['equal to a text', { verb: 'select', value: 'Formal' }, onPanel('equal to "Formal"', ['string', 'equal'])],
    ['equal to a text with spaces around it', { verb: 'select', value: ' Formal ' }, onPanel('equal to " Formal "', ['string', 'equal'])],
    ['equal to false', { verb: 'select', value: false }, onPanel('equal to false', ['boolean', 'equal'])],
    ['not equal to a number', { verb: 'select', values: [3], exclude: true }, onPanel('not equal to 3', ['number', 'not-equal'])],
    ['not equal to a text', { verb: 'select', values: ['Formal'], exclude: true }, onPanel('not equal to "Formal"', ['string', 'not-equal'])],
    ['not equal to true', { verb: 'select', values: [true], exclude: true }, onPanel('not equal to true', ['boolean', 'not-equal'])],
    ['one of two numbers', { verb: 'select', values: [1, 2] }, onPanel('one of 1, 2', ['number', 'one-of'])],
    ['one of two texts', { verb: 'select', values: ['Formal', 'Work'] }, onPanel('one of "Formal", "Work"', ['string', 'one-of'])],
    ['one of one text', { verb: 'select', values: ['Formal'], exclude: false }, onPanel('one of "Formal"', ['string', 'one-of'])],
  ];

  it.each(ROWS)('%s, on a view that draws no chart: the panel', (_name, body, answer) => {
    expect(placementOf(act(body), views, panels)).toEqual(answer);
  });

  it.each(ROWS)('%s, on a chart that does not show the field: the panel', (_name, body, answer) => {
    expect(placementOf(act({ ...body, viewId: 'other' }), views, panels)).toEqual(answer);
  });

  it('on a chart that shows the field: a closed range, a value and a day stay the chart\'s; an open range, a value left out and several values go to the panel', () => {
    const on = (body: Record<string, unknown>) => placementOf(act({ ...body, viewId: 'plot' }), views, panels);
    // the chart's own places, unchanged
    expect(on({ verb: 'filter', range: [3, 7] })).toEqual(placementOf(act({ verb: 'filter', viewId: 'plot', range: [3, 7] }), views));
    expect(on({ verb: 'filter', range: [3, 7] })).toMatchObject({ placed: true, placement: { gesture: 'drag', target: { on: 'chart' } } });
    expect(on({ verb: 'select', value: 3 })).toMatchObject({ placed: true, placement: { gesture: 'press', target: { on: 'chart' } } });
    expect(on({ verb: 'select', values: [3] })).toMatchObject({ placed: true, placement: { gesture: 'press', target: { on: 'chart' } } });
    // what the chart has no place for
    expect(on({ verb: 'filter', range: [null, { exclusive: 3 }] })).toEqual(onPanel('less than 3, no lower end', ['number', 'less-than']));
    expect(on({ verb: 'select', values: [3], exclude: true })).toEqual(onPanel('not equal to 3', ['number', 'not-equal']));
    expect(on({ verb: 'select', values: [1, 2] })).toEqual(onPanel('one of 1, 2', ['number', 'one-of']));
  });

  it('what the panel cannot make keeps the answer it had: the chart\'s, `field-not-shown`, `unknown-view`', () => {
    const CANNOT: readonly Record<string, unknown>[] = [
      { verb: 'filter', range: ['2026-01-05T10:00:00Z', null] }, // a time: the panel takes a day
      { verb: 'filter', range: ['Formal', null] }, // a text bound: no type takes it
      { verb: 'filter', range: ['2026-02-30', null] }, // a day that does not exist
      { verb: 'filter', range: [7, 3] }, // high first
      { verb: 'filter', range: [3, { exclusive: 3 }] }, // no room between ends that leave one out
      { verb: 'filter', range: [3, '2026-01-05'] }, // two kinds
      { verb: 'filter', range: [Number.NaN, null] },
      { verb: 'filter', range: [-0, null] }, // the panel lands -0 as 0
      { verb: 'filter', range: [true, null] },
      { verb: 'select', value: '' }, // an empty text is refused
      { verb: 'select', value: 'a\nb' }, // a text box drops a line break, so it cannot be typed
      { verb: 'select', value: 'a\rb' },
      { verb: 'select', values: ['a\nb'], exclude: true },
      { verb: 'select', values: ['a', 'b\r'] },
      { verb: 'select', value: { a: 1 } },
      { verb: 'select', values: [1, 2], exclude: true }, // not equal takes one value
      { verb: 'select', values: [true, false] }, // true/false is offered no one of
      { verb: 'select', values: ['a,b'] }, // a comma splits it
      { verb: 'select', values: [' a'] }, // an item is trimmed
      { verb: 'select', values: [1, 1] }, // each value once
      { verb: 'select', values: [1, 'a'] }, // one kind
      { verb: 'select', values: [] },
      { verb: 'select', fields: ['score', 'price'], values: [1, 2] },
      { verb: 'select', seed: 'a' },
      { verb: 'navigate', field: 'x', value: 1 },
    ];
    for (const viewId of ['plot', 'other', 'conditions']) {
      for (const body of CANNOT) expect(placementOf(act({ ...body, viewId }), views, panels), JSON.stringify(body)).toEqual(placementOf(act({ ...body, viewId }), views));
    }
  });

  it('with no panel lookup, or none for the view, every answer is as before', () => {
    expect(placementOf(act({ verb: 'filter', viewId: 'plot', range: [null, 3] }), views)).toEqual({ placed: false, reason: 'open-range', words: 'No placement: the range on "score" is open at one end, so it has no second edge to drag to.' });
    expect(placementOf(act({ verb: 'filter', viewId: 'plot', range: [null, 3] }), views, () => undefined)).toMatchObject({ placed: false, reason: 'open-range' });
    expect(placementOf(act({ verb: 'select', values: [1, 2] }), views, () => undefined)).toMatchObject({ placed: false, reason: 'many-values' });
    expect(placementOf(act({ verb: 'select', value: 1 }), views, () => undefined)).toMatchObject({ placed: false, reason: 'unknown-view' });
  });

  it('a clear is no condition: the panel makes none (the chip\'s press is its place)', () => {
    for (const body of [{ verb: 'filter', range: null }, { verb: 'select', value: null }, { verb: 'select', values: null }, { verb: 'select', clear: 'all' }]) expect(madeOnPanel(act(body))).toBeUndefined();
  });

  it('the panel lookup is asked only for a condition the chart has no place for, with the act\'s view', () => {
    const asked: string[] = [];
    const lookup = (id: string): string => (asked.push(id), '#panel');
    placementOf(act({ verb: 'filter', viewId: 'plot', range: [3, 7] }), views, lookup);
    placementOf(act({ verb: 'select', values: [1, 2], exclude: true }), views, lookup);
    placementOf({ step: 'back' }, views, lookup);
    placementOf({ seek: 'c1' }, views, lookup);
    placementOf({ look: { viewId: 'conditions', field: 'score', value: 1 } }, views, lookup);
    expect(asked).toEqual([]);
    placementOf(act({ verb: 'filter', range: [null, 3] }), views, lookup);
    expect(asked).toEqual(['conditions']);
  });

  it('a field is written into the selector by the CSS string rule (a browser reads it; the DOM these tests run on cannot read an escape inside `:has()`)', () => {
    const answer = placementOf(act({ verb: 'select', value: 1, field: 'a "b"\\c' }), views, panels);
    expect(answer).toMatchObject({ placed: true, placement: { target: { selector: ':is(#panel):has(option[data-field="a \\"b\\"\\\\c"][data-type="number"][data-conditions~="equal"])' } } });
  });

  it('the words name each comparison as the panel offers it, the core\'s words for every column type', () => {
    for (const type of ['number', 'date', 'string', 'boolean', 'unknown']) {
      for (const is of ['at-least', 'at-most', 'more-than', 'less-than', 'between', 'equal', 'not-equal', 'one-of'] as const) expect(comparisonWords(is, type), `${type} ${is}`).toBe(conditionWords(is, type));
    }
  });
});

// ── generated: forms × values × where it landed, judged apart from the pointer ─────────────────────────────

const TYPES = ['number', 'date', 'string', 'boolean'] as const;
/** A field with a space: written into the selector as a CSS string (a quote in it is pinned above, by text, since the DOM this runs on cannot read an escape inside `:has()`). */
const FIELD = 'the score';

/** The act the session records for an emission landed on a view: an interval is a filter range, a point a select of one value, a match a select of values (pinned by `../panels/ColumnFilter.session.test.tsx`, which lands each through both doors). */
function actOfEmission(emission: ChartEmission): Record<string, unknown> {
  const { kind } = emission.encoding;
  if (kind === 'interval') return { verb: 'filter', field: FIELD, range: emission.rawValue };
  if (kind === 'point') return { verb: 'select', field: FIELD, value: emission.rawValue };
  const match = emission.rawValue as unknown as { readonly values: readonly unknown[]; readonly exclude?: boolean };
  return { verb: 'select', field: FIELD, values: match.values, exclude: match.exclude === true };
}

/** An act's condition, as compared: its verb, field and value parts, with no exclude spelled as false. */
function conditionOf(a: Record<string, unknown>): Record<string, unknown> {
  if (a['verb'] === 'filter') return { verb: 'filter', field: a['field'], range: a['range'] };
  if ('values' in a) return { verb: 'select', field: a['field'], values: a['values'], exclude: a['exclude'] === true };
  return { verb: 'select', field: a['field'], value: a['value'] };
}

/** The texts a person would type for the values an act holds: a value as it is written, an end that leaves its value out by its value. */
function typedTexts(a: Record<string, unknown>): string[] {
  const write = (v: unknown): string => (typeof v === 'object' && v !== null && 'exclusive' in v ? write((v as { exclusive: unknown }).exclusive) : String(v));
  if (Array.isArray(a['range'])) return (a['range'] as unknown[]).filter((v) => v !== null).map(write);
  if (Array.isArray(a['values'])) return [(a['values'] as unknown[]).map(write).join(', '), ...(a['values'] as unknown[]).map(write)];
  return [write(a['value'])];
}

/** What a text box holds when a text is typed or pasted into it: the text with every line feed and carriage return dropped. */
const boxed = (text: string): string => text.replace(/[\r\n]/g, '');

/** THE ORACLE: whether some setting of a panel with a column of this type lands exactly this record, by the core's rule. */
function panelMakes(a: Record<string, unknown>, type: string): boolean {
  const want = conditionOf(a);
  const texts = typedTexts(a);
  for (const is of conditionsFor(type) as readonly ConditionOperator[]) {
    for (const text of texts) {
      for (const to of is === 'between' ? texts : ['']) {
        for (const [leavesOutLow, leavesOutHigh] of is === 'between' ? [[false, false], [true, false], [false, true], [true, true]] : [[false, false]]) {
          // a text box holds what was typed with its line breaks dropped (the HTML value sanitization of `<input type=text>`)
          const answer = conditionEmission({ column: { field: FIELD, type }, is, text: boxed(text), to: boxed(to), leavesOutLow: leavesOutLow!, leavesOutHigh: leavesOutHigh! });
          if (answer.ok && isDeepStrictEqual(conditionOf(actOfEmission(answer.emission)), want)) return true;
        }
      }
    }
  }
  return false;
}

const BOUNDS: readonly unknown[] = [3, 7, 1e23, -0, Number.NaN, Number.POSITIVE_INFINITY, '2026-01-05', '2026-01-06', '2026-02-30', '0000-01-01', '9999-12-31', '2026-01-05T00:00:00Z', 'Formal', true];
const ENDS: readonly unknown[] = [null, ...BOUNDS, ...BOUNDS.map((exclusive) => ({ exclusive }))];
const ONE: readonly unknown[] = [3, -2.5, 0, -0, 1e23, Number.NaN, 'Formal', '', ' a ', 'a,b', 'a\nb', 'a\r', '2026-01-05', true, false, null, { a: 1 }];
const POOL: readonly unknown[] = [3, 7, 'Formal', 'Work', '', ' a', 'a,b', 'a\nb', true, false, -0, null];

function generatedActs(): Record<string, unknown>[] {
  const acts: Record<string, unknown>[] = [];
  for (const lo of ENDS) for (const hi of ENDS) acts.push({ verb: 'filter', field: FIELD, range: [lo, hi] });
  for (const value of ONE) acts.push({ verb: 'select', field: FIELD, value });
  const lists: unknown[][] = [[], ...POOL.map((v) => [v]), ...POOL.flatMap((a) => POOL.map((b) => [a, b])), [3, 7, 3], ['Formal', 'Work', 'Party']];
  for (const values of lists) for (const exclude of [true, false, undefined]) acts.push({ verb: 'select', field: FIELD, values, ...(exclude === undefined ? {} : { exclude }) });
  return acts;
}

describe('generated: every form, value and landing, against the core\'s rule and the rendered panel', () => {
  const ON: Readonly<Record<string, ViewOnScreen>> = {
    shows: { locate: locatePort(), element: '#shows', shows: { x: FIELD } },
    elsewhere: { locate: locatePort(), element: '#elsewhere', shows: { x: 'price' } },
  };
  const onScreenNow = (id: string): ViewOnScreen | undefined => ON[id];
  const ACTS = generatedActs();

  it(`${String(ACTS.length)} acts × 3 landings: the panel only when the chart has no place and a panel makes exactly the record; the panel that makes it is the one the selector finds`, () => {
    // one rendered panel per column type, each with the field and one other column
    render(
      <>
        {TYPES.map((type) => (
          <div key={type} id={`panel-${type}`}>
            <ColumnFilter columns={[{ field: 'other', type: 'number' }, { field: FIELD, type }]} onEmit={() => undefined} />
          </div>
        ))}
      </>,
    );
    let toPanel = 0;
    let kept = 0;
    for (const body of ACTS) {
      const makers = TYPES.filter((type) => panelMakes(body, type));
      for (const viewId of ['shows', 'elsewhere', 'nowhere']) {
        const recorded = act({ ...body, viewId });
        const before = placementOf(recorded, onScreenNow);
        const answer = placementOf(recorded, onScreenNow, () => '#panel');
        const label = `${JSON.stringify(body)} on ${viewId}`;
        if (before.placed || makers.length === 0) {
          // the chart placed it, or no panel makes it: the answer it always had
          expect(answer, label).toEqual(before);
          kept++;
          continue;
        }
        expect(answer, label).toMatchObject({ placed: true, placement: { gesture: 'point', target: { on: 'element' } } });
        toPanel++;
        // the rendered panels: the selector finds the panel of each type that makes it, and no other
        for (const type of TYPES) {
          const selector = (placementOf(recorded, onScreenNow, () => `#panel-${type}`) as { placement: { target: { selector: string } } }).placement.target.selector;
          expect(document.querySelector(selector) !== null, `${label}, a ${type} column`).toBe(makers.includes(type));
        }
      }
    }
    // both sides are reached, so neither half of the rule is judged on nothing
    expect(toPanel).toBeGreaterThan(200);
    expect(kept).toBeGreaterThan(1000);
  });

  it('every condition the rendered panel lands, for every type and comparison it offers, is placed on that panel', () => {
    const TEXTS: Readonly<Record<string, readonly (readonly [string, string?])[]>> = {
      number: [['3', '7'], ['-2.5', '-2.5'], ['1e23', '2e23'], ['1, 2, 3']],
      date: [['2026-01-05', '2026-01-06'], ['2025-12-31', '2026-03-01']],
      string: [['Formal'], [' a b '], ['Formal, Work']],
      boolean: [['true'], ['false']],
    };
    for (const type of TYPES) {
      cleanup();
      render(
        <div id="panel">
          <ColumnFilter columns={[{ field: FIELD, type }]} onEmit={() => undefined} />
        </div>,
      );
      let landed = 0;
      for (const is of conditionsFor(type) as readonly ConditionOperator[]) {
        for (const [text, to] of TEXTS[type]!) {
          for (const [leavesOutLow, leavesOutHigh] of is === 'between' ? [[false, false], [true, false], [false, true], [true, true]] : [[false, false]]) {
            const answer = conditionEmission({ column: { field: FIELD, type }, is, text, ...(to !== undefined ? { to } : {}), leavesOutLow: leavesOutLow!, leavesOutHigh: leavesOutHigh! });
            if (!answer.ok) continue;
            landed++;
            const place = placementOf(act(actOfEmission(answer.emission)), () => undefined, () => '#panel');
            expect(place.placed, `${type} ${is} ${text}`).toBe(true);
            const { selector } = (place as { placement: { target: { selector: string } } }).placement.target;
            expect(document.querySelector(selector), `${type} ${is} ${text}: ${selector}`).toBe(document.getElementById('panel'));
          }
        }
      }
      expect(landed, type).toBeGreaterThan(1);
    }
  });
});

describe('the review round', () => {
  it('a date bound says the moment exactly where the record\'s words say it (`rangeWords`), over every pair of day ends', () => {
    const DAYS = ['2026-01-05', '2026-01-06', '2026-02-01'];
    const ENDS_OF_DAYS: readonly unknown[] = [null, ...DAYS, ...DAYS.map((exclusive) => ({ exclusive }))];
    let judged = 0;
    for (const lo of ENDS_OF_DAYS) {
      for (const hi of ENDS_OF_DAYS) {
        const range = [lo, hi];
        const answer = placementOf(act({ verb: 'filter', range }), views, panels);
        if (!answer.placed) continue;
        const words = answer.placement.words!;
        const record = rangeWords(range, String)!;
        for (const at of [0, 1] as const) {
          const end = range[at];
          if (end === null) continue;
          const day = typeof end === 'object' ? (end as { exclusive: string }).exclusive : (end as string);
          const recordSaysMoment = rangeEndWords(range, at, String)!.endsWith(`${day} 00:00 UTC`);
          expect(words.includes(`"${day}" 00:00 UTC`), `${JSON.stringify(range)} end ${String(at)}: ${words} / ${record}`).toBe(recordSaysMoment);
          judged++;
        }
        // no moment where the record says none
        if (!record.includes('00:00 UTC')) expect(words, JSON.stringify(range)).not.toContain('00:00 UTC');
      }
    }
    expect(judged).toBeGreaterThan(20);
  });

  it('a host selector list is one panel: `:is()` keeps `:has()` on every member', () => {
    render(
      <>
        <div id="a"><ColumnFilter columns={[{ field: 'price', type: 'number' }]} onEmit={() => undefined} /></div>
        <div id="b"><ColumnFilter columns={[{ field: 'kind', type: 'string' }]} onEmit={() => undefined} /></div>
      </>,
    );
    const answer = placementOf(act({ verb: 'filter', range: [null, 3] }), views, () => '#a, #b');
    const { selector } = (answer as { placement: { target: { selector: string } } }).placement.target;
    // neither panel offers `score`: no element matches, so nothing is highlighted
    expect(document.querySelector(selector)).toBeNull();
  });

  it('a panel nobody can land on (read-only, or no `onEmit`) carries no place: the pointer finds nothing there', () => {
    render(
      <>
        <div id="read-only"><ColumnFilter columns={[{ field: 'score', type: 'number' }]} onEmit={() => undefined} readOnly /></div>
        <div id="no-land"><ColumnFilter columns={[{ field: 'score', type: 'number' }]} /></div>
        <div id="live"><ColumnFilter columns={[{ field: 'score', type: 'number' }]} onEmit={() => undefined} /></div>
      </>,
    );
    const at = (panel: string) => (placementOf(act({ verb: 'filter', range: [null, 3] }), views, () => panel) as { placement: { target: { selector: string } } }).placement.target.selector;
    expect(document.querySelector(at('#read-only'))).toBeNull();
    expect(document.querySelector(at('#no-land'))).toBeNull();
    expect(document.querySelector(at('#live'))).toBe(document.getElementById('live'));
  });

  it('a lookup that answers an empty selector names no panel: the answer is the one without it', () => {
    for (const empty of ['', '  ']) {
      expect(placementOf(act({ verb: 'filter', range: [null, 3] }), views, () => empty)).toEqual(placementOf(act({ verb: 'filter', range: [null, 3] }), views));
    }
  });
});
