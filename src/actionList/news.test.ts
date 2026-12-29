import { expect, it } from 'vitest';
import type { InteractionSession } from '../session/index.js';
import { OpenCalls } from './calls.js';
import { dashboard, click, madeUpList, pick } from './madeUpList.coverage.helpers.js';
import { followLog } from './news.js';
import type { Changes } from './types.js';

it('keeps the order of the log when a click and what a call landed are found in one look', async () => {
  const from = dashboard().createSession();
  await from.dispatch(click('Mon'));
  await from.dispatch({ ...click('Tue'), ...pick('Tue') }, { agentCall: { toolCallId: 'c1' } });
  await from.dispatch(click('Mon', 'dots'));
  let log: ReturnType<typeof from.commits> = [];
  const [calls, { list, entries }] = [new OpenCalls(), madeUpList()];
  const news = followLog(list, { session: { log: {}, commits: () => log, cursor: () => log.at(-1)?.id ?? null } as unknown as InteractionSession, calls, action: 'viz.dispatch', prefix: 'viz' });
  calls.begin({ toolCallId: 'c1' }, { landed: (changes) => entries.push({ action: 'own', by: { kind: 'agent' }, input: {}, changes }) });

  log = from.commits('anywhere');
  news.handOver();

  expect(entries.map(({ action, changes }) => [action, changes['viz:commit']])).toEqual([['viz.dispatch', 's1'], ['own', 's2'], ['viz.dispatch', 's3']]);
});

it('gives up when the list does not look', async () => {
  const session = dashboard().createSession();
  let asked = 0;
  const list = { add: () => ({ remove() {} }), begin: () => ({ done() {} }), listen: () => ({ heard: () => void asked++, stop() {} }) };
  const news = followLog(list, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' });
  await session.dispatch(click('Mon'));
  asked = 0;
  news.handOver();
  expect(asked).toBe(1);
});

it('tells a commit once when the list looks again from inside a step', async () => {
  const session = dashboard().createSession();
  const calls = new OpenCalls();
  const { list, entries } = madeUpList();
  const news = followLog(list, { session, calls, action: 'viz.dispatch', prefix: 'viz' });
  calls.begin({ toolCallId: 'c1' }, {
    landed(changes) {
      entries.push({ action: 'own', by: { kind: 'agent' }, input: {}, changes });
      news.handOver();
    },
  });
  await session.dispatch(click('Mon'), { agentCall: { toolCallId: 'c1' } });
  expect(entries.map(({ action }) => action)).toEqual(['own']);
});

it('leaves nothing in the list when the session cannot be listened to', () => {
  const session = dashboard().createSession();
  const { list, listens } = madeUpList();
  Object.defineProperty(session, 'onSessionChange', { value: () => { throw new Error('closed'); } });
  expect(() => followLog(list, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' })).toThrow('closed');
  expect(listens()).toBe(false);
});

it('tells two commits of one call once each when the page looks again while the first is told', async () => {
  const from = dashboard().createSession();
  const call = { agentCall: { toolCallId: 'c1' } };
  await from.dispatch(click('Mon'), call);
  await from.dispatch(click('Tue', 'dots'), call);
  await from.dispatch(click('Tue'));
  const all = from.commits('anywhere');
  let log: typeof all = [];
  const [calls, { list, entries }] = [new OpenCalls(), madeUpList()];
  const news = followLog(list, { session: { log: {}, commits: () => log, cursor: () => log.at(-1)?.id ?? null } as unknown as InteractionSession, calls, action: 'viz.dispatch', prefix: 'viz' });
  const landed = (changes: Changes): void => {
    entries.push({ action: 'own', by: { kind: 'agent' }, input: {}, changes });
    news.handOver();
  };
  calls.begin({ toolCallId: 'c1' }, { landed });

  for (log of [all.slice(0, 2), all]) news.handOver();

  expect(entries.map(({ by, changes }) => [by.kind, changes['viz:commit']])).toEqual([['agent', 's1'], ['agent', 's2'], ['user', 's3']]);
});

it('tells a commit again when the list broke before its line had begun, and once when it broke later', async () => {
  const session = dashboard().createSession();
  const { list, entries } = madeUpList();
  let breaks: 'at once' | 'later' | undefined = 'at once';
  const begin: typeof list.begin = (action, news) => {
    if (breaks === 'at once') throw new Error('list broke');
    const line = list.begin(action, news);
    return { done: (changes) => { line.done(changes); if (breaks === 'later') throw new Error('list broke'); } };
  };
  const news = followLog({ ...list, begin }, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' });
  await session.dispatch(click('Mon'));
  expect(entries).toEqual([]);
  breaks = 'later';
  news.handOver();
  breaks = undefined;
  news.handOver();
  expect(entries.map(({ changes }) => changes)).toEqual([{ 'viz:commit': 's1', 'viz:selection:bars': 's1' }]);
});

it('tells a commit once when the list looks again before its line has begun', async () => {
  const session = dashboard().createSession();
  const { list, entries } = madeUpList();
  let looks = 0;
  const begin: typeof list.begin = (action, told) => {
    if (++looks < 9) news.handOver(); // a list that wants to know everything before it writes a line
    return list.begin(action, told);
  };
  const news = followLog({ ...list, begin }, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' });
  await session.dispatch(click('Mon'));
  expect(entries.map(({ changes }) => changes['viz:commit'])).toEqual(['s1']);
});

/** Brings a chart to the front, which lands at once. */
const toFront = { verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 'bars', cause: click('Mon').cause } as const;

it.each(['begin', 'done', 'landed'] as const)('tells what a page lands from inside "%s" in its turn, and says of nobody that they went somewhere', async (from) => {
  const session = dashboard().createSession(), calls = new OpenCalls();
  const { list, entries } = madeUpList();
  let answers = 1;
  const answer = (at: string): void => {
    if (at === from && answers-- > 0) void session.dispatch(toFront);
  };
  const begin: typeof list.begin = (action, news) => {
    const line = list.begin(action, news);
    answer('begin');
    return { done: (changes) => { line.done(changes); answer('done'); } };
  };
  followLog({ ...list, begin }, { session, calls, action: 'viz.dispatch', prefix: 'viz' });
  if (from === 'landed') calls.begin({ toolCallId: 'c1' }, { landed: (changes) => { entries.push({ action: 'own', by: { kind: 'agent' }, input: {}, changes }); answer('landed'); } });
  await session.dispatch(click('Mon'), { agentCall: { toolCallId: 'c1' } });
  await Promise.resolve();
  expect(entries.map(({ changes }) => changes['viz:commit'])).toEqual(['s1', 's2']);
  expect(entries.map(({ by }) => by.kind)).not.toContain('unknown');
});

it('says of each line what it stands on: a commit on the one before it, a way to another place on nothing', async () => {
  const session = dashboard().createSession();
  const { list } = madeUpList(), reads: unknown[] = [];
  followLog({ ...list, begin: (_, news) => (reads.push(news.reads), { done() {} }) }, { session, calls: new OpenCalls(), action: 'viz.dispatch', prefix: 'viz' });
  await session.dispatch(click('Mon'));
  await session.dispatch(click('Tue'));
  session.seek('s1');
  await Promise.resolve();
  expect(reads).toEqual([['viz:commit'], ['viz:commit'], []]);
});
