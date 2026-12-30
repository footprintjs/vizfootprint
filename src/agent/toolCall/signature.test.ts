/** AN AGENT SIGNS ITS WORDS AS AN AGENT: no signature lifts the rules for them, and none says that a person took them over. */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import type { InteractionSession } from '../../session/index.js';
import { vizAsTools } from '../index.js';

const fresh = (): InteractionSession => buildDashboard({
  data: { sales: { rows: [{ id: 1, day: 'Mon', sold: 4 }, { id: 2, day: 'Tue', sold: 9 }], key: 'id' } }, defaultTable: 'sales', actors: { days: { actor: 'user', label: 'Days' } },
}).createSession();
const words = (author: unknown, more: object = {}) => ({ verb: 'describe', viewId: 'days', slot: 'caption', record: { text: 'Sales fell because of the rain.', levels: ['causal'], author, basis: { filters: {} } }, ...more });

describe('words that an agent sends', () => {
  it.each([
    ['a person', { kind: 'human' }, 'author.kind "human"'],
    ['a person who edited them', { kind: 'humanEdited' }, 'author.kind "humanEdited"'],
    ['itself, taken over by a person', { kind: 'agent', acceptedBy: 'user' }, 'author.acceptedBy'],
    ['itself, for a proposal that a person accepted', { kind: 'agent', acceptedFrom: 's1' }, 'author.acceptedFrom'],
  ])('signed as %s are refused before anybody is asked, and nothing lands', async (_who, author, named) => {
    for (const more of [{}, { proposal: true }]) {
      const session = fresh(), port = vizAsTools(session);
      const prepared = await port.prepare('viz.dispatch', words(author, more));
      expect(prepared.status).toBe('refused');
      const said = await port.call('viz.dispatch', words(author, more));
      expect(said).toMatchObject({ ok: false });
      expect(JSON.stringify(said)).toContain(JSON.stringify(named).slice(1, -1));
      expect(session.log.records).toEqual([]);
    }
  });

  it('signed as an agent land, and keep the rule that an agent never states a cause', async () => {
    const session = fresh(), port = vizAsTools(session);
    expect(await port.call('viz.dispatch', words({ kind: 'agent', model: 'm' }))).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('claims a cause') as unknown } });
    const plain = words({ kind: 'agent', model: 'm' });
    expect(await port.call('viz.dispatch', { ...plain, record: { ...plain.record, text: '13 sold in two days.', levels: ['statistic'] } })).toMatchObject({ ok: true });
  });

  it('with no signature, or one that is no signature at all, are the session\'s to refuse', async () => {
    for (const author of [undefined, null, 'human', { kind: 'nobody' }]) expect(await vizAsTools(fresh()).call('viz.dispatch', words(author))).toMatchObject({ ok: false, gap: { code: 'guard-failed' } });
  });

  it('go back to the words of the dashboard with a null, which nobody signs', async () => {
    expect(await vizAsTools(fresh()).call('viz.dispatch', { ...words(null), record: null })).toMatchObject({ ok: true });
  });
});

it('a port of a person signs as a person, and a proposal that a person accepts says so', async () => {
  const session = fresh();
  expect(await vizAsTools(session, { as: 'user' }).call('viz.dispatch', words({ kind: 'human' }))).toMatchObject({ ok: true });
  const proposed = await vizAsTools(session).call('viz.dispatch', { ...words({ kind: 'agent' }), proposal: true, record: { text: 'Tuesday sold more.', levels: ['trend'], author: { kind: 'agent' }, basis: { filters: {} } } });
  expect(proposed).toMatchObject({ ok: true });
  const { id } = session.log.records.at(-1)!;
  expect(await session.dispatch({ verb: 'describe', viewId: 'days', slot: 'caption', accept: id, cause: { requestedBy: 'user', computedBy: 'user' } } as never)).toMatchObject({ ok: true });
  expect(session.log.records.at(-1)!.value).toMatchObject({ author: { kind: 'agent', acceptedFrom: id, acceptedBy: 'user' } });
});
