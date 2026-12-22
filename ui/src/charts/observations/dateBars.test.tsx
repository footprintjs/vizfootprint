// @vitest-environment jsdom
/** Date cells from raw rows: drawn once per moment, and a press finds the rows behind the bar. */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { clauseFromWire, matchesClause } from 'vizfootprint/data';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { selectionForView } from '../../contract/selection.js';
import { VizBar } from '../VizBar.js';

afterEach(cleanup);

const DAY = 86_400_000;
const day = (n: number) => new Date(n * DAY);
const drawn = () => [...document.querySelectorAll('.vzf-barrect')];
const bars = () => drawn().map(bar => bar.getAttribute('aria-label')!);

async function shop(rows: readonly Record<string, unknown>[]) {
  const session = buildDashboard({
    data: { sales: { rows: [...rows], key: 'id' } },
    defaultTable: 'sales',
    actors: { bar: { actor: 'user', label: 'Sales by day' } },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'day', y: 'sold' } }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const draw = () => <VizBar viewId="bar" data={rows} x="day" y="sold" aggregate="sum"
    selection={selectionForView(view.getState().selections, 'bar')} onEmit={e => void view.emit('bar', e)} />;
  const mounted = render(draw());
  const settle = async () => {
    await act(async () => view.refresh());
    mounted.rerender(draw());
  };
  const press = async (at: number, init?: MouseEventInit) => {
    await act(async () => { fireEvent.click(drawn()[at]!, init); });
    await settle();
  };
  const last = () => session.log.records.at(-1)!;
  const found = () => rows.filter(row => matchesClause(row, clauseFromWire(last().kind, last().field, last().value, last().fields))).map(row => row['id']);
  const pressed = () => drawn().map(bar => bar.getAttribute('aria-pressed'));
  return { session, press, settle, last, found, pressed, view };
}

const ROWS = [
  { id: 'a', day: day(0), sold: 1 }, { id: 'b', day: day(0), sold: 2 },
  { id: 'c', day: day(1), sold: 4 }, { id: 'd', day: day(2), sold: 8 },
];

describe('one bar per moment', () => {
  it('draws two Date objects for one instant as one bar', () => {
    render(<VizBar data={[{ d: new Date(0), v: 1 }, { d: new Date(0), v: 2 }]} x="d" y="v" aggregate="sum" />);
    expect(bars()).toHaveLength(1);
    expect(bars()[0]).toBe(`select ${String(new Date(0))} (3)`);
  });

  it('omits an invalid date with the other missing positions', () => {
    render(<VizBar data={[{ d: new Date(0), v: 1 }, { d: new Date(NaN), v: 2 }]} x="d" y="v" />);
    expect(bars()).toHaveLength(1);
  });
});

describe('a pressed date finds the rows behind its bar', () => {
  it('records the date, outlines the bar and clears on a second press', async () => {
    const { press, last, found, pressed } = await shop(ROWS);
    await press(0);
    expect(last()).toMatchObject({ kind: 'point', field: 'day' });
    expect(JSON.stringify(last().value)).toBe(JSON.stringify(day(0)));
    expect(found()).toEqual(['a', 'b']);
    expect(pressed()).toEqual(['true', 'false', 'false']);
    await press(1);
    expect(found()).toEqual(['c']);
    expect(pressed()).toEqual(['false', 'true', 'false']);
    await press(1);
    expect(last().value).toBeNull();
    expect(pressed()).toEqual(['false', 'false', 'false']);
  });

  it('adds and removes a date with Shift, and takes every date of a drag', async () => {
    const { press, settle, found, pressed } = await shop(ROWS);
    await press(0);
    await press(2, { shiftKey: true });
    expect(found()).toEqual(['a', 'b', 'd']);
    expect(pressed()).toEqual(['true', 'false', 'true']);
    await press(0, { shiftKey: true });
    expect(found()).toEqual(['d']);
    const svg = document.querySelector('svg')!;
    await act(async () => {
      fireEvent.pointerDown(drawn()[0]!);
      fireEvent(svg, new window.MouseEvent('pointermove', { clientX: 240, bubbles: true }));
      fireEvent.pointerUp(svg);
    });
    await settle();
    expect(found()).toEqual(['a', 'b', 'c']);
    expect(pressed()).toEqual(['true', 'true', 'false']);
  });

  it('writes the acts 11.1.0 wrote, byte for byte', async () => {
    const { press, session } = await shop(ROWS);
    await press(0);
    await press(1, { shiftKey: true });
    expect(session.log.records.map(({ kind, field, value }) => JSON.stringify({ kind, field, value }))).toEqual([
      '{"kind":"point","field":"day","value":"1970-01-01T00:00:00.000Z"}',
      '{"kind":"match","field":"day","value":{"values":["1970-01-01T00:00:00.000Z","1970-01-02T00:00:00.000Z"]}}',
    ]);
  });

  it('selects a date no range can name', async () => {
    const { press, found, pressed } = await shop([{ id: 'a', day: new Date(Date.UTC(12000, 0, 1)), sold: 1 }, { id: 'b', day: day(0), sold: 1 }]);
    await press(0);
    expect(found()).toEqual(['a']);
    expect(pressed()).toEqual(['true', 'false']);
  });

  it('finds exactly the rows of every generated bar, several to a second', async () => {
    let state = 11;
    const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const rows = Array.from({ length: 60 }, (_, id) => ({ id, sold: 1, day: new Date(Math.floor(next() * 12) * 250 - 1000) }));
    const { press, found, pressed } = await shop(rows);
    const moments = [...new Set(rows.map(row => row.day.getTime()))];
    const of = (...at: number[]) => rows.filter(row => at.some(i => row.day.getTime() === moments[i])).map(row => row.id);
    expect(drawn()).toHaveLength(moments.length);
    for (const at of moments.keys()) {
      await press(at);
      expect(found()).toEqual(of(at));
      expect(pressed()).toEqual(moments.map((_, i) => String(i === at)));
    }
    // neighbours inside one second are two values to Shift and to a second press
    await press(0);
    for (const at of moments.keys()) if (at > 0) await press(at, { shiftKey: true });
    expect(found()).toEqual(rows.map(row => row.id));
    await press(1, { shiftKey: true });
    expect(pressed()).toEqual(moments.map((_, i) => String(i !== 1)));
  });
});

describe('a bar knows the date a selection holds, however it is written', () => {
  const drawWith = (selection: readonly Record<string, unknown>[], props: Record<string, unknown> = {}) => {
    const sent: unknown[] = [];
    render(<VizBar viewId="bar" data={ROWS} x="day" y="sold" onEmit={e => sent.push(e.rawValue)} {...props}
      selection={selectionForView(selection.map(one => ({ viewId: 'bar', field: 'day', ...one })) as never, 'bar')} />);
    return sent;
  };
  const pressed = () => drawn().map(bar => bar.getAttribute('aria-pressed'));

  it.each([
    ['another Date object', day(1)], ['ISO text, as a saved record holds it', day(1).toISOString()], ['a plain day', '1970-01-02'],
    ['another time zone', '1970-01-02T02:00:00+02:00'],
  ])('%s: outlined, and a press on it clears', (_name, value) => {
    const sent = drawWith([{ kind: 'point', value }]);
    expect(pressed()).toEqual(['false', 'true', 'false']);
    fireEvent.click(drawn()[1]!);
    expect(sent).toEqual([null]);
  });

  it('keeps the held spellings it does not touch', () => {
    const sent = drawWith([{ kind: 'match', value: { values: ['1970-01-01', '1970-01-02', '1980-01-01'] } }]);
    expect(pressed()).toEqual(['true', 'true', 'false']);
    fireEvent.click(drawn()[1]!, { shiftKey: true });
    expect(sent).toEqual([{ values: ['1970-01-01', '1980-01-01'] }]);
  });

  it('marks a left-out date as excluded, and a press on it brings it back', () => {
    const sent = drawWith([{ kind: 'match', value: { values: ['1970-01-01', '1970-01-02'], exclude: true } }]);
    expect(drawn().map(bar => /excluded/.test(bar.getAttribute('class')!))).toEqual([true, true, false]);
    fireEvent.click(drawn()[0]!);
    expect(sent).toEqual([{ values: ['1970-01-02'], exclude: true }]);
  });

  it('outlines nothing for a moment no bar stands at, in the same second or not', () => {
    for (const value of [new Date(1), new Date(1).toISOString(), '1970-01-09']) {
      drawWith([{ kind: 'point', value }]);
      expect(pressed()).toEqual(['false', 'false', 'false']);
      cleanup();
    }
  });

  it('keeps the selected prop above the selection, by the label it always took', () => {
    drawWith([{ kind: 'point', value: day(1) }], { selected: null });
    expect(pressed()).toEqual(['false', 'false', 'false']);
    cleanup();
    const sent = drawWith([], { selected: String(day(2)) });
    expect(pressed()).toEqual(['false', 'false', 'true']);
    fireEvent.click(drawn()[2]!);
    expect(sent).toEqual([null]);
  });

  it('works the same for prepared bars, whatever they are labelled', () => {
    const sent: unknown[] = [];
    // two rows of one bar hold the date in two objects, as `barMarks` hands them over
    render(<VizBar viewId="bar" field="day" onEmit={e => sent.push(e.rawValue)}
      data={[{ category: '1 January', cell: day(0), cells: [day(0), day(0)], count: 2 }, { category: '2 January', cell: day(1), count: 1 }]}
      selection={selectionForView([{ viewId: 'bar', field: 'day', kind: 'point', value: '1970-01-02' }], 'bar')} />);
    expect(pressed()).toEqual(['false', 'true']);
    fireEvent.click(drawn()[1]!);
    fireEvent.click(drawn()[0]!);
    expect(sent).toEqual([null, day(0)]);
  });
});
