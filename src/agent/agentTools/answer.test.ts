/** What an assistant gets back, whatever it sends and whatever breaks: one answer for each call, in the order of the calls. */
import { describe, expect, it, vi } from 'vitest';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import type { InteractionSession } from '../../session/index.js';
import { buildDashboard, vizAsTools } from '../index.js';
import { vizAgentTools, type ToolCall, type VizAgentToolsOptions } from './index.js';

const PICK = { name: 'viz.dispatch', input: { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' } };
const LOOK = { name: 'viz.whats_here' };
const BROKE = { ok: false, reason: 'BROKE_OFF', detail: 'The call broke off. Look how the dashboard stands before you repeat it.' };

function open(options?: VizAgentToolsOptions, change: (session: InteractionSession) => void = () => {}) {
  const session = buildDashboard(makeDashboardDef()).createSession();
  change(session);
  return { session, tools: vizAgentTools(session, options) };
}

describe('the calls of one turn', () => {
  it('are done one after the other, and each has its answer in its place', async () => {
    const { session, tools } = open();
    const [picked, seen, none] = await tools.turn([PICK, LOOK, { name: 'viz.shout' }]);
    expect(picked).toMatchObject({ ok: true, commit: { id: 's1' } });
    expect(seen).toMatchObject({ ok: true, activeSelections: [{ viewId: 'bar' }] }); // the look saw what the pick had done
    expect(none).toMatchObject({ ok: false, reason: 'UNKNOWN_TOOL' });
    expect(session.log.records).toHaveLength(1);
    expect(await tools.turn([])).toStrictEqual([]);
  });

  const NOT_BEGUN = { ok: false, reason: 'NOT_DONE', detail: 'Nobody waited for this call any more, so it was not begun.' };

  it('are not begun when nobody waits any more, and one that is at work goes on to its end', async () => {
    const waits = new AbortController();
    const { session, tools } = open({}, (its) => {
      const dispatch = its.dispatch.bind(its);
      its.dispatch = async (...args) => { waits.abort(); return dispatch(...args); };
    });
    const [first, second] = await tools.turn([PICK, PICK], waits.signal);
    expect(first).toMatchObject({ ok: true });
    expect(second).toStrictEqual(NOT_BEGUN);
    expect(session.log.records).toHaveLength(1);
  });

  it('are not begun either when that happens while the app looks for the run', async () => {
    const waits = new AbortController();
    const { session, tools } = open({ context: async () => { waits.abort(); return undefined; } });
    expect(await tools.turn([PICK, PICK], waits.signal)).toStrictEqual([NOT_BEGUN, NOT_BEGUN]);
    expect(session.log.records).toEqual([]);
  });

  it.each<[string, unknown]>([['nothing', undefined], ['null', null], ['no name', { input: {} }], ['a number for a name', { name: 7 }], ['a text', 'viz.dispatch']])('%s in place of a call is answered, and nothing lands', async (_what, sent) => {
    const { session, tools } = open();
    const [answer] = await tools.turn([sent as ToolCall]);
    expect(answer).toMatchObject({ ok: false });
    expect(tools.isError(answer)).toBe(true);
    expect(session.log.records).toEqual([]);
  });

  it('a call without an input asks for nothing special', async () => {
    const { tools } = open();
    expect((await tools.turn([LOOK]))[0]).toMatchObject({ ok: true, defaultTable: 'data' });
  });
});

describe('an answer', () => {
  it('is what JSON writes of the answer of vizAsTools', async () => {
    const { session, tools } = open();
    const asked = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, null] };
    const [answer] = await tools.turn([{ name: 'viz.dispatch', input: asked }]);
    const native = await vizAsTools(buildDashboard(makeDashboardDef()).createSession()).call('viz.dispatch', asked);
    expect(answer).toStrictEqual(JSON.parse(JSON.stringify(native)));
    expect(session.log.records).toHaveLength(1);
  });

  it('is there also when JSON cannot write what the dashboard answered', async () => {
    const onFault = vi.fn();
    const { tools } = open({ onFault }, (session) => { session.compare = async () => ({ ok: true, rows: 7n }) as never; });
    expect(await tools.turn([{ name: 'viz.compare', input: { a: 'main', b: 'main' } }])).toStrictEqual([BROKE]);
    expect(onFault).toHaveBeenCalledExactlyOnceWith(expect.any(TypeError));
  });
});

describe('a call that breaks off', () => {
  const boom = new Error('password=hunter2');
  const breaks = (session: InteractionSession) => { session.log.stampData = () => { throw boom; }; };

  it('says only that it did, the app hears why, and the next call goes on', async () => {
    const onFault = vi.fn();
    const { session, tools } = open({ onFault }, breaks);
    const [broken, seen] = await tools.turn([PICK, LOOK]);
    expect(broken).toStrictEqual(BROKE);
    expect(seen).toMatchObject({ ok: true });
    expect(onFault).toHaveBeenCalledExactlyOnceWith(boom);
    expect(session.log.records).toHaveLength(0); // the act did not half happen
  });

  it.each<[string, VizAgentToolsOptions]>([
    ['an app that does not ask for the fault', {}],
    ['an app whose own ear breaks', { onFault: () => { throw new Error('its own trouble'); } }],
  ])('is answered all the same: %s', async (_what, options) => {
    expect(await open(options, breaks).tools.turn([PICK])).toStrictEqual([BROKE]);
  });

  it.each<[string, () => never | Promise<never>]>([
    ['throws', () => { throw boom; }],
    ['rejects', () => Promise.reject(boom)],
  ])('an app that %s when it is asked for the run: nothing lands', async (_how, context) => {
    const onFault = vi.fn();
    const { session, tools } = open({ context, onFault });
    expect(await tools.turn([PICK])).toStrictEqual([BROKE]);
    expect(onFault).toHaveBeenCalledExactlyOnceWith(boom);
    expect(session.log.records).toHaveLength(0);
  });

  it('is not one whose act happened: a chart that cannot draw it is a gap', async () => {
    const { session, tools } = open({}, (its) => its.mountView('bar', { capabilities: { canProbe: true }, applyClause: () => { throw boom; } }));
    expect(await tools.turn([PICK])).toMatchObject([{ ok: true }]);
    expect(session.gaps().at(-1)).toMatchObject({ code: 'effect-failed', target: 'bar' });
  });
});

describe('isError', () => {
  it('is for a call that went wrong as a call, and not for a refusal', async () => {
    const { tools } = open();
    const [refused] = await tools.turn([{ name: 'viz.dispatch', input: { ...PICK.input, viewId: 'nowhere' } }]);
    expect(refused).toMatchObject({ ok: false });
    const [notBegun] = await tools.turn([PICK], AbortSignal.abort());
    expect([BROKE, { ok: false, reason: 'UNKNOWN_TOOL' }, notBegun, refused, { ok: true }, undefined, null].map(tools.isError)).toStrictEqual([true, true, true, false, false, false, false]);
  });
});
