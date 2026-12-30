/**
 * The agent reads and asks for a view's sort (`session/viewSort.ts`).
 *
 * | case                                                   | answer                                            |
 * |--------------------------------------------------------|---------------------------------------------------|
 * | `viz.dispatch`'s schema and description                | `sort` is a property; "filters nothing" said       |
 * | `viz.dispatch` navigate with `sort`                    | one commit; `viz.whats_here` shows the order       |
 * | a refused sort                                         | the session's sentence on `gap`                    |
 * | `prepare`, then the caller edits its arguments          | the sort prepare read is the one that lands       |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { sortDef } from '../session/viewSort.fixture.js';

type Answer = Record<string, unknown>;
type View = { readonly viewId: string; readonly sort?: unknown; readonly sortNote?: unknown };
const fresh = () => buildDashboard(sortDef()).createSession({ as: 'agent' });
const sortOn = async (port: ReturnType<typeof vizAsTools>, viewId: string): Promise<unknown> =>
  (((await port.call('viz.whats_here')) as Answer)['views'] as View[]).find((v) => v.viewId === viewId)!.sort;

describe('the dispatch tool offers a sort', () => {
  it('declares `sort` as a list of keys and says it filters nothing', () => {
    const tool = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.dispatch')!;
    const properties = (tool.inputSchema as { properties: Record<string, { type: string; description: string; items: { required: string[] } }> }).properties;
    expect(properties['sort']!.type).toBe('array');
    expect(properties['sort']!.items.required).toEqual(['field', 'dir']);
    expect(properties['sort']!.description).toContain('It filters nothing');
    expect(properties['sort']!.description).toContain('whats_here.views[].sort');
    expect(tool.description).toContain('with window or sort, set the range or the row order the view is asked to show, filtering nothing');
    const here = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.whats_here')!;
    expect(here.description).toContain('its `sort`');
  });
});

describe('an agent sorts a table', () => {
  it('lands one commit and reads the order back on the view', async () => {
    const session = fresh();
    const port = vizAsTools(session);
    expect(await sortOn(port, 'table')).toBeUndefined();
    const res = (await port.call('viz.dispatch', { verb: 'navigate', viewId: 'table', sort: [{ field: 'price', dir: 'desc' }], intent: 'most expensive first' })) as Answer;
    expect(res['ok']).toBe(true);
    expect(res['navigatedTo']).toBe('table');
    expect(session.log.records).toHaveLength(1);
    expect(session.log.records[0]!.cause.requestedBy).toBe('agent');
    expect(await sortOn(port, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
    await port.call('viz.dispatch', { verb: 'navigate', viewId: 'table', sort: [] });
    expect(await sortOn(port, 'table')).toBeUndefined();
  });

  it('a refused sort answers with the session’s sentence', async () => {
    const session = fresh();
    const res = (await vizAsTools(session).call('viz.dispatch', { verb: 'navigate', viewId: 'table', sort: [{ field: 'weight', dir: 'asc' }] })) as Answer;
    expect(res['ok']).toBe(false);
    expect((res['gap'] as { detail: string }).detail).toBe('view "table" has no column "weight" to sort by');
    expect(session.log.records).toHaveLength(0);
  });

  it('prepare holds the sort it read: an edit to the arguments after prepare lands nothing of it', async () => {
    const session = fresh();
    const port = vizAsTools(session);
    const args = { verb: 'navigate', viewId: 'table', sort: [{ field: 'price', dir: 'desc' }] };
    const prepared = await port.prepare('viz.dispatch', args);
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    args.sort[0]!.field = 'name';
    args.sort.push({ field: 'category', dir: 'asc' });
    expect(prepared.act).toEqual(expect.objectContaining({ verb: 'navigate', viewId: 'table', sort: [{ field: 'price', dir: 'desc' }] }));
    await prepared.land();
    expect(await sortOn(port, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
  });
});
