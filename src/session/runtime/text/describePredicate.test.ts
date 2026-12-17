import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../../../agent/index.js';
import { buildDashboard } from '../../../def/index.js';
import { deserializeLog, replayLog, serializeLog } from '../../../log/index.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';

const person = { requestedBy: 'user', computedBy: 'user' } as const;
const text = 'The selected group has eight rows.';
const cases = [
  ['user', 'note:n1', 'session dispatch'],
  ['user', 'bar', 'session dispatch'],
  ['agent', 'note:n1', 'note tool'],
  ['agent', 'bar', 'dispatch tool'],
] as const;

describe('a description records words without a selection predicate', () => {
  it.each(cases)('%s writes to %s through the %s', async (actor, viewId, door) => {
    const dashboard = buildDashboard(makeDashboardDef());
    const session = dashboard.createSession();
    const pick = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: person });
    expect(pick).toMatchObject({ ok: true, commit: { predicateSQL: `("category" IN ('Formal'))` } });
    const selections = session.log.port.clauses();
    const count = await session.countRows({ viewId: 'scatter' });
    expect(count).toMatchObject({ rows: 8 });

    const record = actor === 'agent'
      ? { text, author: { kind: 'agent' as const }, basis: {} }
      : { text, author: { kind: 'human' as const } };
    const describe = { verb: 'describe', viewId, slot: 'caption', record } as const;
    const tools = vizAsTools(session, { as: 'agent', notes: true });
    const result = door === 'note tool' ? await tools.call('viz.note', { text })
      : door === 'dispatch tool' ? await tools.call('viz.dispatch', describe)
      : await session.dispatch({ ...describe, cause: person });

    expect(result).toMatchObject({ ok: true, described: { text } });
    expect(session.log.records).toHaveLength(2);
    expect(session.log.records[1]).toMatchObject({
      viewId: `prose:${viewId}`, field: 'caption', value: record, cause: { requestedBy: actor },
    });
    expect(session.log.records[1]?.predicateSQL).toBe('null');
    expect(session.log.port.clauses()).toEqual(selections);
    expect(await session.countRows({ viewId: 'scatter' })).toEqual(count);
  });

  it('reads an older descriptor and rebuilds only the prose without a predicate', async () => {
    const dashboard = buildDashboard(makeDashboardDef());
    const original = dashboard.createSession();
    const wrote = await original.dispatch({
      verb: 'describe', viewId: 'note:n1', slot: 'caption', cause: person, record: { text, author: { kind: 'human' } },
    });
    expect(wrote.ok).toBe(true);
    const historicalSQL = '("caption" IN ([object Object]))';
    const saved = serializeLog([{ ...original.log.records[0]!, predicateSQL: historicalSQL }]);
    expect(deserializeLog(saved)[0]?.predicateSQL).toBe(historicalSQL);

    const lightReplay = replayLog(saved);
    expect(lightReplay.records[0]?.predicateSQL).toBe('null');
    expect(lightReplay.port.clauses()).toEqual([]);

    const reopened = dashboard.createSession();
    expect(await reopened.replay(saved)).toMatchObject({ ok: true });
    expect(reopened.log.records[0]).toMatchObject({ predicateSQL: 'null', value: { text } });
    expect((await reopened.overview()).notes[0]?.prose[0]?.text).toBe(text);
  });
});
