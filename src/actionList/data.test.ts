/** New rows under the charts: what a list hears of them, in which order, and what it is never told. */
import { expect, it } from 'vitest';
import { buildDashboardAsync } from '../def/index.js';
import type { SourceAdapter } from '../source/index.js';
import { OpenCalls } from './calls.js';
import { joinActionList } from './joinActionList.js';
import { click, joined, KIM, madeUpList, pick } from './madeUpList.coverage.helpers.js';
import { followLog } from './news.js';

/** Two tables from a source that the test moves on, and one that stands in the definition. */
async function sourced() {
  const at: Record<string, string> = { sales: 'v1', staff: 'v1' };
  const adapter: SourceAdapter = {
    via: 'http',
    open: async ({ at: url }: { at?: string }) => {
      const table = String(url).split('/').at(-1)!;
      return {
        capabilities: { live: false, pushdown: false as const },
        snapshot: async () => ({ rows: [{ id: 'a', day: 'Mon', cups: at[table] === 'v1' ? 3 : 300 }], version: at[table]!, retrievedAt: 'now' }),
        close: async () => {},
      };
    },
  } as unknown as SourceAdapter;
  const from = (table: string) => ({ source: { format: 'rows' as const, via: 'http' as const, at: `https://viz.example/${table}` }, key: 'id' });
  const board = await buildDashboardAsync({
    data: { sales: from('sales'), staff: from('staff'), fixed: { rows: [{ id: 'x' }] } },
    defaultTable: 'sales',
    actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
    encodings: ['bars', 'dots'].map((viewId) => ({ viewId, chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'day', y: 'cups' } })),
  }, { sources: [adapter] });
  const brings = async (version: string, ...tables: string[]) => {
    for (const table of tables) at[table] = version;
    await board.refresh(tables);
    await Promise.resolve();
  };
  return { session: board.createSession(), brings };
}
const REFRESH = { action: 'viz.dispatch', by: { kind: 'unknown' } };

it('tells new rows once, by the tables that have them, and says that nobody knows who brought them', async () => {
  const { session, brings } = await sourced();
  const { entries } = joined({}, session);
  await brings('v2', 'sales');
  await brings('v2', 'sales', 'staff');
  await brings('v2', 'sales', 'staff', 'fixed'); // nothing new anywhere
  expect(entries).toEqual([
    { ...REFRESH, input: { verb: 'refresh', tables: ['sales'] }, changes: { 'viz:data:sales': 'v2' } },
    { ...REFRESH, input: { verb: 'refresh', tables: ['staff'] }, changes: { 'viz:data:staff': 'v2' } },
  ]);
  expect(JSON.stringify(entries)).not.toContain('300');
});

it('says in its first line which rows are there, in its last one that they are gone, and nothing of any after that', async () => {
  const { session, brings } = await sourced();
  await brings('v2', 'sales');
  const { entries, ends, leave, list } = joined({ namespace: 'west' }, session);
  leave();
  await brings('v3', 'sales');
  joinActionList(session, list);
  expect(ends.map(({ action, changes }) => [action, changes])).toStrictEqual([
    ['joined', { 'west:commit': undefined, 'west:data:sales': 'v2', 'west:data:staff': 'v1' }],
    ['left', { 'west:commit': undefined, 'west:data:sales': undefined, 'west:data:staff': undefined }],
    ['joined', { 'viz:commit': undefined, 'viz:data:sales': 'v3', 'viz:data:staff': 'v1' }],
  ]);
  expect(entries).toEqual([]);
});

it('tells the new rows before a commit that was made on them, also when both are found in one look', async () => {
  const { session, brings } = await sourced();
  const { list, entries } = madeUpList();
  Object.defineProperty(session, 'onSessionChange', { value: undefined }); // so that the list hears of all three at once
  const news = followLog(list, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' });
  news.handOver();
  await session.dispatch(click('Mon'));
  await brings('v2', 'sales');
  await session.dispatch(click('Mon', 'dots'));
  news.handOver();
  expect(entries.map(({ changes }) => Object.values(changes)[0])).toEqual(['s1', 'v2', 's2']);
});

it('never says that old rows came back, where a commit that began on them lands after the new ones', async () => {
  const { session, brings } = await sourced();
  const { list, entries } = madeUpList();
  const news = followLog(list, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' });
  news.handOver();
  await brings('v2', 'sales');
  await session.dispatch(click('Mon'));
  const late = { ...session.commits('anywhere')[0]!, id: 's9', parent: 's1', data: { sales: 'v1', staff: 'v1' } };
  const all = [...session.commits('anywhere'), late];
  Object.defineProperty(session, 'commits', { value: () => all });
  news.handOver();
  expect(entries.flatMap(({ changes }) => Object.entries(changes)).filter(([name]) => name.includes(':data:'))).toEqual([['viz:data:sales', 'v2']]);
});

it('leaves it to the page whether a yes for the old rows still counts: Viz takes it, as the dashboard stands where it stood', async () => {
  const { session, brings } = await sourced();
  const { ask, hold, entries } = joined({}, session);
  const held = await hold('viz.dispatch', pick('Mon'));
  await brings('v2', 'sales');
  expect(entries.at(-1)!.changes).toEqual({ 'viz:data:sales': 'v2' }); // a rule of the page can put this into its question
  expect(await ask('viz.dispatch', held, {}, KIM)).toMatchObject({ say: { ok: true } });
});
