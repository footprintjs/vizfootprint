import { describe, expect, it } from 'vitest';
import { vizAsTools, type VizPrepared } from '../../agent/index.js';
import { joined } from '../madeUpList.coverage.helpers.js';
import { ALL_TOOLS, click, dashboard, DAY, HIDDEN, PAY, personPlays, tells } from './hidden.coverage.helpers.js';
import { HIDDEN_COLUMN, hiding, MAY_READ_HIDDEN } from './index.js';

/** Calls that name no hidden column, for each tool that tells what stands on the dashboard. */
const LOOKS = [
  ['whats_here', {}], ['whats_here', { since: 'o-s1' }], ['why', { target: { kind: 'selection', viewId: 'bars' } }], ['why', { target: { viewId: 'note:n1', slot: 'caption' } }], ['compare', { a: 's1', b: 's4' }],
  ['rows', { viewId: 'dots' }], ['rows', { table: 'sales' }], ['hover', { viewId: 'bars' }], ['chart_kinds', {}], ['paths', { action: 'list' }],
  ['note', { text: 'A finding.' }], ['step', { to: 'back' }], ['clear_all', {}],
] as const;

const played = async (hidden?: readonly string[]) => {
  const session = dashboard();
  const port = hiding(vizAsTools(session, { ...ALL_TOOLS, as: 'agent' }), session, hidden);
  await personPlays(session);
  return { session, port };
};

describe('a column that the page keeps from assistants', () => {
  it('tells none of its values in any answer, and without the option they are there', async () => {
    const [open, hid] = [await played(), await played(HIDDEN)];
    const told: string[] = [];
    for (const [tool, input] of LOOKS) {
      if (tells(await open.port.call(`viz.${tool}`, input))) told.push(tool);
      expect(tells(await hid.port.call(`viz.${tool}`, input)), tool).toBe(false);
    }
    expect(new Set(told)).toEqual(new Set(['whats_here', 'compare', 'rows', 'note']));
  });

  it('keeps the name, so an assistant knows that something is picked there', async () => {
    const { port } = await played(HIDDEN);
    const { activeSelections } = await port.call('viz.whats_here') as { activeSelections: { viewId: string }[] };
    expect(activeSelections.find(({ viewId }) => viewId === 'dots')).toMatchObject({ viewId: 'dots', field: 'pay', value: 'REDACTED' });
    const { rows } = await port.call('viz.rows', { table: 'sales' }) as { rows: object[] };
    expect(rows[0]).toMatchObject({ id: 'd0', day: 'REDACTED', pay: 'REDACTED', cups: 40 });
  });

  it.each([
    ['a guess, to count the rows', 'dispatch', { verb: 'select', viewId: 'bars', field: 'day', value: DAY }],
    ['the same in other letters', 'dispatch', { verb: 'select', viewId: 'bars', field: 'DAY', value: DAY }],
    ['one of two columns', 'dispatch', { verb: 'select', viewId: 'bars', fields: ['cups', 'pay'], values: [[40, 44], [PAY, PAY]] }],
    ['the order of the rows', 'rows', { table: 'sales', sort: { field: 'pay', order: 'asc' } }],
    ['a copy under another name', 'declare_analysis', { analysisId: 'copy', def: { builtin: 'formula', table: 'sales', name: 'copy', expression: 'cups*0+pay' } }],
    ['the same in quotes', 'declare_analysis', { analysisId: 'copy', def: { builtin: 'formula', table: 'sales', name: 'copy', expression: '"pay" * 1' } }],
    ['a chart of its own', 'propose_chart', { id: 'c1', rationale: 'a look', spec: { mark: 'bar', encoding: { x: { field: 'day', type: 'nominal' } } } }],
    ['a mark on a chart', 'hover', { viewId: 'bars', field: 'day', value: DAY }],
  ])('refuses %s, and nothing has happened', async (_what, tool, input) => {
    const { session, port } = await played(HIDDEN);
    const [commits, gaps] = [session.commits('anywhere').length, session.gaps().length];
    expect(await port.call(`viz.${tool}`, input)).toBe(HIDDEN_COLUMN);
    expect(await port.prepare(`viz.${tool}`, input)).toEqual({ status: 'refused', result: HIDDEN_COLUMN });
    expect([session.commits('anywhere').length, session.gaps().length]).toEqual([commits, gaps]);
  });

  it('lets a call through that has the word in a sentence, in an id or in a value', async () => {
    const { port } = await played(HIDDEN);
    expect(await port.call('viz.note', { text: 'The day with the best pay.' })).toMatchObject({ ok: true });
    expect(await port.call('viz.bookmark', { label: 'pay' })).toMatchObject({ ok: true });
    expect(await port.call('viz.declare_analysis', { analysisId: 'pay', def: { builtin: 'formula', table: 'sales', name: 'payday', expression: 'cups * 2' } })).toMatchObject({ ok: true });
  });

  it('runs a calculation that an assistant declared, and none of the page or a person: with one row picked, a mean is the value of that row', async () => {
    const { session, port } = await played(HIDDEN);
    session.registerAnalysis('means', { builtin: 'groupBy', by: 'cups', measure: 'pay' });
    for (const analysisId of ['means', 'groups']) {
      expect(await port.call('viz.dispatch', { verb: 'analyze', analysisId }), analysisId).toBe(MAY_READ_HIDDEN);
      expect(await port.call('viz.declare_analysis', { analysisId }), analysisId).toBe(MAY_READ_HIDDEN);
    }
    expect(await port.call('viz.paths', { action: 'adopt', name: 'main' })).toBe(MAY_READ_HIDDEN);
    expect(await port.call('viz.declare_analysis', { analysisId: 'mine', def: { builtin: 'groupBy', by: 'id', measure: 'cups' } })).toMatchObject({ ok: true });
    expect(await port.call('viz.dispatch', { verb: 'analyze', analysisId: 'mine' })).toMatchObject({ ok: true });
    expect(await port.call('viz.declare_analysis', { analysisId: 'mine', def: { builtin: 'groupBy', by: 'id', measure: 'cups', name: 'other' } })).toMatchObject({ ok: true });
    expect(await port.call('viz.dispatch', { verb: 'analyze', analysisId: 'gone' })).toMatchObject({ ok: false, gap: { target: 'gone' } });
  });

  it('covers the history of picks at its own door too, and hands out no door that nobody looked at', async () => {
    const session = dashboard();
    const grant = { session, revision: 'v1', reader: 'agent' as const, allows: () => true };
    const port = vizAsTools(session, { ...ALL_TOOLS, as: 'agent', selectionHistory: () => grant });
    const hid = hiding({ ...port, later: () => DAY } as typeof port, session, HIDDEN);
    await session.dispatch(click('day', DAY));
    expect(JSON.parse(port.selectionHistory.read())).toMatchObject({ entries: [{ field: 'day', value: DAY }] });
    expect(JSON.parse(hid.selectionHistory!.read())).toMatchObject({ status: 'ready', entries: [{ commitId: 's1', field: 'day', value: 'REDACTED', requestedBy: 'user' }] });
    expect(tells(await hid.call('viz.selection_changes'))).toBe(false);
    expect(Object.keys(hid)).toEqual(['tools', 'call', 'prepare', 'selectionHistory']);
    expect(hid.tools()).toEqual(port.tools());
  });

  it('covers what a held call answers, in both ways it can end, and the page sees the act as it is', async () => {
    const answer = { ok: false, field: 'pay', value: PAY };
    const act = { verb: 'step', field: 'pay', value: PAY };
    const portOf = (held: object) => hiding({ ...vizAsTools(dashboard()), prepare: () => Promise.resolve(held as VizPrepared) }, dashboard(), HIDDEN);
    const held = await portOf({ status: 'ready', act, land: (given: unknown) => Promise.resolve({ ...answer, approval: given }) }).prepare('viz.step', {});
    expect(held).toMatchObject({ status: 'ready', act });
    const approval = { by: 'user' } as const;
    expect(held.status === 'ready' && await held.land({ approval })).toEqual({ ok: false, field: 'pay', value: 'REDACTED', approval: { approval } });
    expect(await portOf({ status: 'refused', result: answer }).prepare('viz.step', {})).toEqual({ status: 'refused', result: { ...answer, value: 'REDACTED' } });
  });

  it('reads a call once: one that looks otherwise a second time does not get past it', async () => {
    const { session, port } = await played(HIDDEN);
    let reads = 0;
    const call = { verb: 'select', viewId: 'bars', field: 'cups', value: 40 };
    const shifty = new Proxy(call, { getOwnPropertyDescriptor: (of, name) => ({ ...Reflect.getOwnPropertyDescriptor(of, name)!, ...(name === 'field' && { value: reads++ === 0 ? 'cups' : 'day' }) }), get: (of, name) => (name === 'field' ? (reads++ === 0 ? 'cups' : 'day') : Reflect.get(of, name)) });
    expect(await port.call('viz.dispatch', shifty)).toMatchObject({ ok: true });
    expect(session.commits('anywhere').at(-1)).toMatchObject({ field: 'cups' });
  });

  it('is an option of the joined list, for the answers through it and for its port', async () => {
    const { ask, port, session } = joined({ hidden: HIDDEN, ...ALL_TOOLS }, dashboard());
    await personPlays(session);
    expect(await ask('viz.dispatch', { verb: 'select', viewId: 'bars', field: 'day', value: DAY })).toEqual({ refused: 'HIDDEN_COLUMN', say: HIDDEN_COLUMN });
    expect(tells(await ask('viz.clear_all', {}))).toBe(false);
    expect(tells(await port.call('viz.whats_here'))).toBe(false);
  });

  it('is the port itself where nothing is hidden, and takes names only', () => {
    const session = dashboard();
    const port = vizAsTools(session);
    expect(hiding(port, session)).toBe(port);
    for (const wrong of ['pay', [''], [1]]) expect(() => hiding(port, session, wrong as never)).toThrow('takes the names of columns');
  });
});
