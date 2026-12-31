/**
 * A STEP THAT IS BROUGHT TO ANOTHER PATH KEEPS ITS DECLARER, whoever brings it, whatever
 * the session has under its id, and in the log of one path alone.
 */
import { describe, expect, it } from 'vitest';
import type { InteractionSession } from '../index.js';
import { actOf, agentTakes, by, code, column, declares, last, notes, opened, pathOf, record, session, times } from './acts.fixture.js';

/** A record and then code under one id, both by `who`; a path that has the record alone, and an empty one, where the session stands. */
async function recordThenCode(who: 'user' | 'agent'): Promise<{ s: InteractionSession; step: string }> {
  const s = session();
  await notes(s);
  const start = last(s).id;
  await declares(who, record(2))(s);
  const step = last(s).id;
  await declares(who, code(4, 'w'))(s);
  s.newPathAt(step, 'recorded');
  s.newPathAt(start, 'empty');
  return { s, step };
}

describe('a record that code took the place of, where that code is not here', () => {
  it.each(['user', 'agent'] as const)('a person brings it over, of %s, and it declares nothing here', async (who) => {
    const { s, step } = await recordThenCode(who);
    for (const bring of [(t: InteractionSession) => t.bringOver(step, { as: 'user' }), (t: InteractionSession) => t.adoptPath('recorded', { as: 'user' })]) {
      const t = await opened(s.log.records);
      t.newPathAt(step, 'recorded');
      t.newPathAt(s.log.records[0]!.id, 'empty');
      expect(await bring(t)).toMatchObject({ ok: true });
      expect(await column(t)).toEqual(times(2));
      expect(actOf(t)).toMatchObject({ declares: false, declaredBy: who });
      expect([t.hasAnalysis('K'), await agentTakes(t, 'other')]).toEqual([false, who === 'agent']);
      expect(await column(await opened(t.log.records))).toEqual(times(who === 'agent' ? 9 : 2));
    }
  });
  it('an agent brings over what is all an agent’s, and nothing that a person declared since', async () => {
    for (const who of ['user', 'agent'] as const) {
      const { s, step } = await recordThenCode(who);
      const t = await opened(s.log.records);
      t.newPathAt(s.log.records[0]!.id, 'empty');
      const answer = await t.bringOver(step, { as: 'agent' });
      expect(answer.ok).toBe(who === 'agent');
      if (who === 'user') expect(JSON.stringify(answer)).toContain('this step ran another declaration than the last one under \\"K\\", which a user\'s act declared');
    }
  });
});

describe('the log of the path that it was brought to, alone', () => {
  it('opens where a person took an agent’s record as their own there', async () => {
    const s = session();
    await notes(s);
    s.newPathAt(last(s).id, 'side');
    await declares('agent', record(2))(s);
    s.switchPath('main', 'user');
    await declares('user', record(2))(s);
    expect(actOf(s).adopts).toBe(true);
    const t = await opened(pathOf(s));
    expect([await column(t), await agentTakes(t, 'other')]).toEqual([times(2), false]);
  });
  it('has the agent’s record no more, after a step of a person’s code that was brought there', async () => {
    const s = session();
    await notes(s);
    const start = last(s).id;
    await declares('user', code(4))(s);
    const step = last(s).id;
    s.newPathAt(start, 'side');
    await declares('agent', record(2, 'w'), 'K')(s); // refused: the id is a person's
    await declares('agent', record(2, 'w'), 'A')(s);
    expect(await s.bringOver(step, { as: 'user' })).toMatchObject({ ok: true });
    expect(actOf(s)).toMatchObject({ declaredBy: 'user' });
    const t = await opened(pathOf(s), { K: code(4) });
    expect([await column(t), await agentTakes(t, 'other'), await agentTakes(t, 'A', 'w')]).toEqual([times(4), false, true]);
  });
});

describe('two paths with the same step are the same, however it stands to what else was declared and landed there', () => {
  const same = { ok: true, changed: [], onlyA: [], onlyB: [] };
  it.each([['a record', record(2)], ['code', code(2)]])('where a person brought an agent’s step over: %s', async (_, slot) => {
    const s = session();
    await notes(s);
    const start = last(s).id;
    await declares('agent', slot)(s);
    const step = last(s).id;
    s.newPathAt(start, 'mine');
    await s.bringOver(step, { as: 'user' });
    expect([actOf(s, step).declaredBy, actOf(s).declaredBy]).toEqual(['agent', 'agent']);
    expect(await s.compare('main', 'mine')).toMatchObject(same);
  });
  it('where a person took the record as their own, and then ran it on the other path', async () => {
    const s = session();
    await notes(s);
    s.newPathAt(last(s).id, 'side');
    await declares('agent', record(2))(s);
    await declares('user', record(2))(s);
    const taken = actOf(s);
    s.switchPath('main', 'user');
    await declares('user', record(2))(s);
    expect([taken.adopts, actOf(s).adopts]).toEqual([true, undefined]);
    expect(await s.compare('main', 'side')).toMatchObject(same);
  });
  it('where it took an agent’s column on one of them', async () => {
    const s = session();
    await notes(s);
    s.newPathAt(last(s).id, 'side');
    await declares('agent', record(5), 'P')(s);
    await declares('user', record(2))(s);
    expect(actOf(s).supersedes).toEqual([{ kind: 'column', name: 'z', table: 'rides', heldBy: 'P' }]);
    s.switchPath('main', 'user');
    await declares('user', record(2))(s);
    expect(actOf(s).supersedes).toBeUndefined();
    expect(await s.compare('main', 'side')).toMatchObject({ ok: true, changed: [], onlyA: [], onlyB: [{}] });
  });
});

it('code that is not here is nothing to run, and its id is still its declarer’s', async () => {
  const s = session();
  await declares('user', code(2))(s);
  const t = await opened(s.log.records);
  await expect(t.declareAnalysis('K', { cause: by('agent') })).rejects.toThrow('unknown analysis "K"');
  expect((await t.declareAnalysis('K', { def: record(9, 'other'), cause: by('agent') })).gap?.detail).toContain('user');
  expect((await t.declareAnalysis('k', { def: record(9, 'other'), cause: by('agent') })).gap?.detail).toContain('which reads like analysis "K", which is declared, which a user\'s act declared');
  await declares('user', code(2))(t);
  expect(await column(t)).toEqual(times(2));
});
