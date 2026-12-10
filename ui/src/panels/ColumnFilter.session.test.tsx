// @vitest-environment jsdom
/**
 * A CONDITION A PERSON SETS IS THE ACT A CHART OR AN AGENT LANDS.
 *
 * One real session per case. The control lands through the door a chart lands
 * through (`view.emit`), on a declared view address that draws no chart; the
 * same condition is landed again on a second session through the session's own
 * door (`dispatch`, the agent's verb). The two records are the same record, and
 * the session shows, says, clears and steps over the condition as any selection.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { actSentence, openOrderedHistory } from 'vizfootprint/session';
import { vizAsTools } from 'vizfootprint/agent';
import { createSessionView, sessionSource, type SessionView } from '../adapter/sessionView.js';
import { ColumnFilter } from './ColumnFilter.js';
import { SelectionChips, chipWords } from './SelectionChips.js';
import { CommitLog } from './CommitLog.js';
import { keepPredicate, selectionForView } from '../contract/selection.js';

afterEach(cleanup);

const ROWS = [
  { id: 'a', category: 'Formal', price: 50, day: '2026-01-05', sold: true, constructor: 'x' },
  { id: 'b', category: 'Work', price: 120, day: '2026-01-12', sold: false, constructor: 'y' },
  { id: 'c', category: 'Party', price: 200, day: '2026-02-01', sold: true, constructor: 'x' },
];

function dashboard() {
  return buildDashboard({
    meta: { title: 'conditions' },
    data: {
      d: {
        rows: ROWS,
        key: 'id',
        columns: {
          id: { type: 'string', role: 'identifier' },
          category: { type: 'string', label: 'Kind' },
          price: { type: 'number', label: 'Price', unit: 'USD' },
          day: { type: 'date', label: 'Day' },
          sold: { type: 'boolean' },
          constructor: { type: 'string' as const }, // named like an inherited member, so its literal is not read from the record's type
        },
      },
    },
    defaultTable: 'd',
    // `conditions` draws no chart: the session holds its selection as it holds any declared view's
    actors: { bar: { actor: 'user', label: 'Kinds' }, conditions: { actor: 'user', label: 'Conditions' } },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  }).createSession();
}

async function opened() {
  const session = dashboard();
  const history = openOrderedHistory(session, { stream: 'conditions', generation: 'one', dataRevision: 'rows' });
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  return { session, history, view };
}

/** Mount the control over the view, set its parts and press the button once. */
async function setCondition(view: SessionView, column: string, is: string, text?: string, to?: string, leaveOut: readonly ('low' | 'high')[] = []) {
  const mounted = render(<ColumnFilter columns={view.getState().columns['d']!} onEmit={(e) => view.emit('conditions', e)} />);
  const pick = (name: string | RegExp, value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
  pick('column', column);
  pick(/^comparison for /, is);
  if (text !== undefined) {
    const box = screen.queryByRole('textbox', { name: /^(value|values|low end) for / }) ?? screen.getByRole('combobox', { name: /^value for / });
    fireEvent.change(box, { target: { value: text } });
  }
  if (to !== undefined) fireEvent.change(screen.getByRole('textbox', { name: /^high end for / }), { target: { value: to } });
  for (const end of leaveOut) fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`^leave out the ${end} end for `) }));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'set condition' }));
  });
  await act(async () => {
    await view.refresh();
  });
  return mounted;
}

/** What a record says the act was, apart from its id, time and words. */
const actOf = (r: { readonly viewId?: string; readonly kind?: string; readonly field?: string; readonly value?: unknown; readonly cause?: { readonly requestedBy?: unknown } }) => ({
  viewId: r.viewId,
  kind: r.kind,
  field: r.field,
  value: r.value,
  by: r.cause?.requestedBy,
});

const CASES: readonly { readonly name: string; readonly column: string; readonly is: string; readonly text: string; readonly to?: string; readonly leaveOut?: readonly ('low' | 'high')[]; readonly own: Record<string, unknown>; readonly chip: string; readonly said: string }[] = [
  { name: 'at least', column: 'price', is: 'at-least', text: '150', own: { verb: 'filter', field: 'price', range: [150, null] }, chip: 'price at least 150', said: 'price = at least 150' },
  { name: 'at most', column: 'price', is: 'at-most', text: ' 90 ', own: { verb: 'filter', field: 'price', range: [null, 90] }, chip: 'price up to 90', said: 'price = up to 90' },
  { name: 'between', column: 'price', is: 'between', text: '60', to: '120', own: { verb: 'filter', field: 'price', range: [60, 120] }, chip: 'price 60 – 120', said: 'price = 60 – 120' },
  { name: 'more than', column: 'price', is: 'more-than', text: '120', own: { verb: 'filter', field: 'price', range: [{ exclusive: 120 }, null] }, chip: 'price more than 120', said: 'price = more than 120' },
  { name: 'a date before', column: 'day', is: 'less-than', text: '2026-01-12', own: { verb: 'filter', field: 'day', range: [null, { exclusive: '2026-01-12' }] }, chip: 'day before 2026-01-12', said: 'day = before 2026-01-12' },
  { name: 'between leaving out its high end', column: 'price', is: 'between', text: '50', to: '200', leaveOut: ['high'], own: { verb: 'filter', field: 'price', range: [50, { exclusive: 200 }] }, chip: 'price at least 50, less than 200', said: 'price = at least 50, less than 200' },
  { name: 'a date at least', column: 'day', is: 'at-least', text: '2026-01-10', own: { verb: 'filter', field: 'day', range: ['2026-01-10', null] }, chip: 'day at least 2026-01-10', said: 'day = at least 2026-01-10' },
  // a date-only bound is one moment, 00:00 UTC: where its bare day would read as the whole day, the chip, the log and the reader say the moment
  { name: 'a date at most', column: 'day', is: 'at-most', text: '2026-01-12', own: { verb: 'filter', field: 'day', range: [null, '2026-01-12'] }, chip: 'day up to 2026-01-12 00:00 UTC', said: 'day = up to 2026-01-12 00:00 UTC' },
  { name: 'a date after', column: 'day', is: 'more-than', text: '2026-01-10', own: { verb: 'filter', field: 'day', range: [{ exclusive: '2026-01-10' }, null] }, chip: 'day after 2026-01-10 00:00 UTC', said: 'day = after 2026-01-10 00:00 UTC' },
  { name: 'a date between', column: 'day', is: 'between', text: '2026-01-05', to: '2026-01-12', own: { verb: 'filter', field: 'day', range: ['2026-01-05', '2026-01-12'] }, chip: 'day 2026-01-05 – 2026-01-12 00:00 UTC', said: 'day = 2026-01-05 – 2026-01-12 00:00 UTC' },
  { name: 'equal to', column: 'category', is: 'equal', text: 'Formal', own: { verb: 'select', field: 'category', value: 'Formal' }, chip: 'category = Formal', said: 'category = Formal' },
  { name: 'not equal to', column: 'category', is: 'not-equal', text: 'Formal', own: { verb: 'select', field: 'category', values: ['Formal'], exclude: true }, chip: 'category not in {Formal}', said: 'category not in {Formal}' },
  { name: 'one of', column: 'category', is: 'one-of', text: 'Formal, Work', own: { verb: 'select', field: 'category', values: ['Formal', 'Work'] }, chip: 'category in {Formal, Work}', said: 'category in {Formal, Work}' },
  { name: 'a true/false equal to', column: 'sold', is: 'equal', text: 'false', own: { verb: 'select', field: 'sold', value: false }, chip: 'sold = false', said: 'sold = false' },
  { name: 'a column named constructor', column: 'constructor', is: 'equal', text: 'x', own: { verb: 'select', field: 'constructor', value: 'x' }, chip: 'constructor = x', said: 'constructor = x' },
  // a number compares by value, as text does; a date's equal is its UTC day, the range a date bound already is
  { name: 'a number equal to', column: 'price', is: 'equal', text: '120.0', own: { verb: 'select', field: 'price', value: 120 }, chip: 'price = 120', said: 'price = 120' },
  { name: 'a number not equal to', column: 'price', is: 'not-equal', text: '-0', own: { verb: 'select', field: 'price', values: [0], exclude: true }, chip: 'price not in {0}', said: 'price not in {0}' },
  { name: 'a number one of', column: 'price', is: 'one-of', text: '50, 2e2', own: { verb: 'select', field: 'price', values: [50, 200] }, chip: 'price in {50, 200}', said: 'price in {50, 200}' },
  { name: 'a date on the UTC day', column: 'day', is: 'equal', text: '2026-01-12', own: { verb: 'filter', field: 'day', range: ['2026-01-12', { exclusive: '2026-01-13' }] }, chip: 'day from 2026-01-12, before 2026-01-13', said: 'day = from 2026-01-12, before 2026-01-13' },
];

const own = async (session: ReturnType<typeof dashboard>, action: Record<string, unknown>) =>
  session.dispatch({ ...action, viewId: 'conditions', cause: { requestedBy: 'user', computedBy: 'user' } } as never, { as: 'user' });

describe('each condition lands the act the session’s own door lands', () => {
  it.each(CASES)('$name: the same record, and the chip, the log and the reader say it', async ({ column, is, text, to, leaveOut, own: action, chip, said }) => {
    const mine = await opened();
    await setCondition(mine.view, column, is, text, to, leaveOut);
    const theirs = await opened();
    expect((await own(theirs.session, action)).ok).toBe(true);
    await theirs.view.refresh();
    expect(mine.session.log.records).toHaveLength(theirs.session.log.records.length);
    expect(actOf(mine.session.log.records.at(-1)!)).toEqual(actOf(theirs.session.log.records.at(-1)!));
    expect(mine.view.getState().selections).toEqual(theirs.view.getState().selections);
    cleanup();
    // the chip (the chips' own spelling of an interval has no "="; the log's and the reader's has)
    const chips = render(<SelectionChips selections={mine.view.getState().selections} labels={{ conditions: 'Conditions' }} />);
    expect(chips.container.querySelector('[data-view="conditions"] .vzf-selchip-words')!.textContent).toBe(chip);
    const log = render(<CommitLog commits={mine.view.getState().commits} families={false} />);
    expect([...log.container.querySelectorAll('.vzf-chip-body')].at(-1)!.textContent!.trim()).toBe(said);
    expect(actSentence(mine.history.at(mine.history.length - 1) as never)).toBe(`user: ${said}`);
  });
});

describe('the agent tool lands the act a person\'s condition lands', () => {
  // the two doors a range comes through: the control (`view.emit`, a person) and the agent's `filter` tool
  it.each([
    ['price', 'more-than', '120', undefined, [], [{ exclusive: 120 }, null]],
    ['day', 'less-than', '2026-01-12', undefined, [], [null, { exclusive: '2026-01-12' }]],
    ['price', 'between', '50', '200', ['low'], [{ exclusive: 50 }, 200]],
    ['price', 'between', '60', '120', [], [60, 120]],
  ] as const)('%s %s %s: the same value, the same bytes, the same rows', async (column, is, text, to, leaveOut, range) => {
    const mine = await opened();
    await setCondition(mine.view, column, is, text, to, leaveOut);
    const theirs = await opened();
    const agent = vizAsTools(theirs.session, { as: 'agent' });
    expect(((await agent.call('viz.dispatch', { verb: 'filter', viewId: 'conditions', field: column, range })) as { ok: boolean }).ok).toBe(true);
    await theirs.view.refresh();
    const person = mine.session.log.records.at(-1)!;
    const tool = theirs.session.log.records.at(-1)!;
    expect(person.value).toEqual(range);
    expect(JSON.stringify([tool.viewId, tool.kind, tool.field, tool.value, tool.predicateSQL])).toBe(JSON.stringify([person.viewId, person.kind, person.field, person.value, person.predicateSQL]));
    expect([person.cause.requestedBy, tool.cause.requestedBy]).toEqual(['user', 'agent']);
    const kept = (v: SessionView) => ROWS.filter(keepPredicate(selectionForView(v.getState().selections, 'bar'))).map((row) => row.id);
    expect(kept(theirs.view)).toEqual(kept(mine.view));
  });
});

describe('the agent tool takes the comparisons a number and a date are offered', () => {
  // the person's control (`view.emit`) and the agent's `select` / `filter` tool land one record and keep one set of rows
  it.each([
    ['price', 'equal', '120.0', { verb: 'select', value: 120 }, ['b']],
    ['price', 'not-equal', '120', { verb: 'select', values: [120], exclude: true }, ['a', 'c']],
    ['price', 'one-of', '50, 200', { verb: 'select', values: [50, 200] }, ['a', 'c']],
    ['day', 'equal', '2026-01-12', { verb: 'filter', range: ['2026-01-12', { exclusive: '2026-01-13' }] }, ['b']],
  ] as const)('%s %s %s', async (column, is, text, call, rows) => {
    const mine = await opened();
    await setCondition(mine.view, column, is, text);
    const theirs = await opened();
    const agent = vizAsTools(theirs.session, { as: 'agent' });
    expect(((await agent.call('viz.dispatch', { ...call, viewId: 'conditions', field: column })) as { ok: boolean }).ok).toBe(true);
    await theirs.view.refresh();
    const person = mine.session.log.records.at(-1)!;
    const tool = theirs.session.log.records.at(-1)!;
    expect(JSON.stringify([tool.viewId, tool.kind, tool.field, tool.value, tool.predicateSQL])).toBe(JSON.stringify([person.viewId, person.kind, person.field, person.value, person.predicateSQL]));
    const kept = (v: SessionView) => ROWS.filter(keepPredicate(selectionForView(v.getState().selections, 'bar'))).map((row) => row.id);
    expect(kept(mine.view)).toEqual(rows);
    expect(kept(theirs.view)).toEqual(rows);
  });
});

describe('the control says what is in force, and clears it', () => {
  it('the words are the history reader\'s; the clear lands the clear a chip lands', async () => {
    const { session, history, view } = await opened();
    await setCondition(view, 'price', 'one-of', '50, 200');
    cleanup();
    const held = () => view.getState().selections.find((s) => s.viewId === 'conditions');
    render(<ColumnFilter columns={view.getState().columns['d']!} onEmit={(e) => view.emit('conditions', e)} selection={held()} onClear={() => void view.clear('conditions')} />);
    const said = document.querySelector('[data-vzf="column-filter-in-force"]')!.textContent;
    expect(said).toBe('in force: price in {50, 200}');
    expect(actSentence(history.at(history.length - 1) as never)).toBe(`user: ${said!.slice('in force: '.length)}`);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'clear the condition price in {50, 200}' }));
    });
    await act(async () => {
      await view.refresh();
    });
    expect(held()).toBeUndefined();
    expect(actOf(session.log.records.at(-1)!)).toEqual({ viewId: 'conditions', kind: 'match', field: 'price', value: null, by: 'user' });
  });
});

describe('a point landed with null on the address clears it, so nothing is in force', () => {
  it('the session lists no selection there, and the record is the clear', async () => {
    const { session, view } = await opened();
    await setCondition(view, 'price', 'equal', '120');
    await act(async () => {
      await view.emit('conditions', { rawValue: null, encoding: { kind: 'point', field: 'price' } });
    });
    await act(async () => {
      await view.refresh();
    });
    const held = view.getState().selections.find((s) => s.viewId === 'conditions');
    expect(held).toBeUndefined();
    expect(actOf(session.log.records.at(-1)!)).toEqual({ viewId: 'conditions', kind: 'point', field: 'price', value: null, by: 'user' });
    cleanup();
    render(<ColumnFilter columns={view.getState().columns['d']!} selection={held} onClear={() => undefined} />);
    expect(document.querySelector('[data-vzf="column-filter-in-force"]')).toBeNull();
  });
});

describe('the session holds it as any selection', () => {
  it('the chip clears it, as a commit the log and the reader say', async () => {
    const { session, history, view } = await opened();
    await setCondition(view, 'price', 'at-least', '150');
    cleanup();
    render(<SelectionChips selections={view.getState().selections} onClear={(id) => void view.clear(id)} labels={{ conditions: 'Conditions' }} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'clear the Conditions selection' }));
    });
    await act(async () => {
      await view.refresh();
    });
    expect(view.getState().selections.find((s) => s.viewId === 'conditions')).toBeUndefined();
    expect(actOf(session.log.records.at(-1)!)).toEqual({ viewId: 'conditions', kind: 'interval', field: 'price', value: null, by: 'user' });
    expect(actSentence(history.at(history.length - 1) as never)).toBe('user: price (cleared)');
  });

  it('it steps back and forward like any act', async () => {
    const { view } = await opened();
    await act(async () => {
      await view.emit('bar', { rawValue: 'Party', encoding: { kind: 'point', field: 'category' } });
    });
    await setCondition(view, 'price', 'at-least', '150');
    const held = () => view.getState().selections.map((s) => s.viewId);
    expect(held()).toEqual(['bar', 'conditions']);
    await act(async () => {
      await view.stepBack();
    });
    expect(held()).toEqual(['bar']);
    await act(async () => {
      await view.stepForward();
    });
    expect(held()).toEqual(['bar', 'conditions']);
  });

  it('a second condition on the same address replaces the first, as a second brush does', async () => {
    const { view } = await opened();
    await setCondition(view, 'price', 'at-least', '150');
    cleanup();
    await setCondition(view, 'category', 'equal', 'Work');
    expect(view.getState().selections.map((s) => [s.viewId, s.field, s.value])).toEqual([['conditions', 'category', 'Work']]);
  });
});

describe('refusals', () => {
  it('a word typed for a number is refused in a sentence quoting it, and nothing lands', async () => {
    const { session, view } = await opened();
    const before = session.log.records.length;
    await setCondition(view, 'price', 'at-least', 'cheap');
    expect(screen.getByRole('status').textContent).toBe('"cheap" is not a number, so it cannot bound Price (USD)');
    expect(session.log.records).toHaveLength(before);
  });

  it('a day that does not exist is refused, and nothing lands', async () => {
    const { session, view } = await opened();
    const before = session.log.records.length;
    await setCondition(view, 'day', 'at-most', '2026-02-30');
    expect(screen.getByRole('status').textContent).toBe('"2026-02-30" is not a day written YYYY-MM-DD that exists, so it cannot bound Day');
    expect(session.log.records).toHaveLength(before);
  });

  it('a refusal the session makes is said in the control', async () => {
    const session = buildDashboard({
      data: { d: { rows: ROWS, key: 'id', columns: { id: { type: 'string' }, price: { type: 'number' } } } },
      defaultTable: 'd',
      actors: { conditions: { actor: 'user' } },
      capabilities: [{ viewId: 'conditions', canProbe: false }],
    }).createSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await setCondition(view, 'price', 'at-least', '5');
    expect(screen.getByRole('status').textContent).toBe('view "conditions" declares no-probe capability');
  });
});

describe('a date bound is one moment, and its sentence says so', () => {
  // The session compares a date bound as the moment it names, and a day alone is 00:00 UTC of that day. So
  // "at most 2026-01-05" keeps the first moment of the 5th and leaves out a time later that day. The form
  // takes a day; the landed act's words say the moment, so they cannot be read as the whole of the 5th.
  it('on a column holding times, "at most 2026-01-05" leaves out 2026-01-05T10:00Z and reads "up to 2026-01-05 00:00 UTC"', async () => {
    const rows = [
      { id: 'a', at: '2026-01-04T23:00Z' },
      { id: 'b', at: '2026-01-05' },
      { id: 'c', at: '2026-01-05T10:00Z' },
    ];
    const session = buildDashboard({
      data: {
        d: {
          rows,
          key: 'id',
          columns: { id: { type: 'string', role: 'identifier' }, at: { type: 'date', label: 'At' } },
        },
      },
      defaultTable: 'd',
      actors: { bar: { actor: 'user' }, conditions: { actor: 'user' } },
      encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'id' } }],
    }).createSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    await setCondition(view, 'at', 'at-most', '2026-01-05');
    const state = view.getState();
    expect(state.selections.map((s) => [s.viewId, s.field, s.value])).toEqual([['conditions', 'at', [null, '2026-01-05']]]);
    const keep = keepPredicate(selectionForView(state.selections, 'bar'));
    expect(rows.filter(keep).map((row) => row.id)).toEqual(['a', 'b']);
    cleanup();
    const chips = render(<SelectionChips selections={state.selections} labels={{ conditions: 'Conditions' }} />);
    expect(chips.container.querySelector('[data-view="conditions"] .vzf-selchip-words')!.textContent).toBe('at up to 2026-01-05 00:00 UTC');
  });
});
