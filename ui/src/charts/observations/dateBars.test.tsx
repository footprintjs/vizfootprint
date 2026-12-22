// @vitest-environment jsdom
/** Date cells from raw rows: drawn once per moment, and a press finds the rows behind the bar. */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { clauseFromWire, matchesClause } from 'vizfootprint/data';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { selectionForView } from '../../contract/selection.js';
import { VizBar } from '../VizBar.js';
import { DATE_OUT_OF_RANGE, SEVERAL_DATES } from './dateBars.js';

afterEach(cleanup);

const DAY = 86_400_000;
const day = (n: number) => new Date(n * DAY);
const drawn = () => [...document.querySelectorAll('.vzf-barrect')];
const said = () => document.querySelector('.vzf-live-region')!.textContent!.trim();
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
  it('records the moment, outlines the bar and clears on a second press', async () => {
    const { press, last, found, pressed } = await shop(ROWS);
    await press(0);
    expect(last()).toMatchObject({ kind: 'interval', field: 'day', value: [day(0).toISOString(), day(0).toISOString()] });
    expect(found()).toEqual(['a', 'b']);
    expect(pressed()).toEqual(['true', 'false', 'false']);
    await press(1);
    expect(found()).toEqual(['c']);
    expect(pressed()).toEqual(['false', 'true', 'false']);
    await press(1);
    expect(last().value).toBeNull();
    expect(pressed()).toEqual(['false', 'false', 'false']);
  });

  it('holds one date at a time: adding a second, or dragging over several, says so and records nothing', async () => {
    const { session, press, found, pressed } = await shop(ROWS);
    await press(0, { shiftKey: true });
    expect(found()).toEqual(['a', 'b']);
    const before = session.log.records.length;
    await press(1, { shiftKey: true });
    expect(said()).toBe(SEVERAL_DATES);
    const svg = document.querySelector('svg')!;
    fireEvent.pointerDown(drawn()[0]!);
    fireEvent(svg, new window.MouseEvent('pointermove', { clientX: 340, bubbles: true }));
    fireEvent.pointerUp(svg);
    expect(said()).toBe(SEVERAL_DATES);
    expect(session.log.records).toHaveLength(before);
    expect(pressed()).toEqual(['true', 'false', 'false']);
    // the way out the sentence names
    await press(1);
    expect(found()).toEqual(['c']);
    await press(1, { shiftKey: true });
    expect(session.log.records.at(-1)!.value).toBeNull();
  });

  it('says a date no range can name cannot be selected', async () => {
    const { session, press } = await shop([{ id: 'a', day: new Date(Date.UTC(12000, 0, 1)), sold: 1 }]);
    await press(0);
    expect(said()).toBe(DATE_OUT_OF_RANGE);
    expect(session.log.records).toHaveLength(0);
  });

  it('outlines the bar of a range written in another spelling, and a press on it clears', () => {
    const sent: unknown[] = [];
    for (const value of [['1970-01-02', '1970-01-02'], ['1970-01-02T00:00Z', day(1)]]) {
      render(<VizBar viewId="bar" data={ROWS} x="day" y="sold" onEmit={e => sent.push(e.rawValue)}
        selection={selectionForView([{ viewId: 'bar', field: 'day', kind: 'interval', value }], 'bar')} />);
      expect(drawn().map(bar => bar.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
      fireEvent.click(drawn()[1]!);
      cleanup();
    }
    expect(sent).toEqual([null, null]);
  });

  it('leaves a range on another field, or over several moments, without an outline', () => {
    const at = day(0).toISOString();
    for (const [field, value] of [['closed', [at, at]], ['day', [at, day(1).toISOString()]]] as const) {
      render(<VizBar viewId="bar" data={ROWS} x="day" y="sold" selection={selectionForView([{ viewId: 'bar', field, kind: 'interval', value }], 'bar')} />);
      expect(drawn().map(bar => bar.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);
      cleanup();
    }
  });

  it('keeps the selected prop above the selection', () => {
    const at = day(0).toISOString();
    render(<VizBar viewId="bar" data={ROWS} x="day" y="sold" selected={null} selection={selectionForView([{ viewId: 'bar', field: 'day', kind: 'interval', value: [at, at] }], 'bar')} />);
    expect(drawn()[0]!.getAttribute('aria-pressed')).toBe('false');
  });

  it('finds exactly the rows of every generated bar', async () => {
    let state = 11;
    const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const rows = Array.from({ length: 60 }, (_, id) => ({ id, sold: 1, day: new Date(Math.floor(next() * 12) * 250 - 1000) }));
    const { press, found } = await shop(rows);
    const moments = [...new Set(rows.map(row => row.day.getTime()))];
    expect(drawn()).toHaveLength(moments.length);
    for (const [at, moment] of moments.entries()) {
      await press(at);
      expect(found()).toEqual(rows.filter(row => row.day.getTime() === moment).map(row => row.id));
    }
  });
});
