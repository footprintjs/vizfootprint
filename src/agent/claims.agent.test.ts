/**
 * An agent writes a claim through `viz.dispatch` / `describe` and reads its
 * `check` in `viz.whats_here`, through the same door a person uses; the
 * commit's cause says who wrote it.
 *
 * | case                                                          | today (3.1.0)                | after                                         |
 * |---------------------------------------------------------------|------------------------------|-----------------------------------------------|
 * | agent writes a claim the record holds                         | the claim kept as unknown data, no check | `holds` in whats_here notes[].prose[].refs[] |
 * | the agent filters differently at a later commit               | —                            | the old claim still `holds` at its own position |
 * | a claim on a bookmark                                         | admitted                     | refused in words naming the commit it marks; citing that commit holds |
 * | a bookmark ref with no claim, beside a claim, forgotten by another session | —           | `cites` at its commit, then `not-held`       |
 * | a claim whose span's digits disagree                          | admitted                     | refused in words; the agent's text not printed |
 * | person and agent write a claim                                | —                            | one door; the cause says `user` / `agent`     |
 * | a budgeted port with a grant, `of: ['notes']`                 | notes as stored              | notes with checks, measured in its bytes      |
 * | a budget the checks do not fit                                | —                            | the part named on `omitted`, never cut        |
 * | a budgeted port with no grant                                 | bare refusal                 | the same bytes, claims or none                |
 * | the tools                                                     | nine                         | nine                                          |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { vizAsTools } from './vizAsTools.js';
import type { InteractionSession } from '../session/index.js';

const agentWords = (text: string, refs: unknown[]) => ({ text, author: { kind: 'agent', model: 'm' }, levels: ['statistic'], basis: {}, refs });

async function cockpit(): Promise<{ dash: ReturnType<typeof buildDashboard>; s: InteractionSession; agent: ReturnType<typeof vizAsTools>; pick: string }> {
  const dash = buildDashboard(makeDashboardDef());
  const s = dash.createSession();
  const agent = vizAsTools(s, { as: 'agent' });
  const picked = (await agent.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', intent: 'formal' })) as { ok: boolean; commit: { id: string } };
  expect(picked.ok).toBe(true);
  return { dash, s, agent, pick: picked.commit.id };
}
type Look = { notes: { id: string; prose: { refs: { check?: unknown }[] }[] }[] };
const checksIn = async (agent: ReturnType<typeof vizAsTools>, note = 'a1') => ((await agent.call('viz.whats_here')) as Look).notes.find((n) => n.id === note)!.prose[0]!.refs.map((r) => r.check);

describe('an agent round trip', () => {
  it('writes a claim, reads holds; filters differently later and the old claim still holds at its own position', async () => {
    const { agent, pick } = await cockpit();
    const wrote = (await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:a1', slot: 'caption', intent: 'sum up', record: agentWords('8 formal dresses.', [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }]) })) as { ok: boolean };
    expect(wrote.ok).toBe(true);
    expect(await checksIn(agent)).toEqual([{ status: 'holds', recorded: 8, at: pick }]);
    expect(((await agent.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], intent: 'cheap' })) as { ok: boolean }).ok).toBe(true);
    expect(await checksIn(agent)).toEqual([{ status: 'holds', recorded: 8, at: pick }]);
  });

  it('a claim on a bookmark is refused, naming the commit it marks; the agent follows the advice and the claim holds', async () => {
    const { agent, pick } = await cockpit();
    const marked = (await agent.call('viz.bookmark', { label: 'formal' })) as { ok: boolean; bookmark: { id: string } };
    const r = (await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:a1', slot: 'caption', intent: 'sum up', record: agentWords('8 at the mark.', [{ span: [0, 1], bookmark: marked.bookmark.id, claim: { measure: 'rows', value: 8 } }]) })) as { ok: boolean; gap?: { detail: string } };
    expect(r.ok).toBe(false);
    expect(r.gap!.detail).toBe(`"note:a1".caption.refs[0] carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit this bookmark marks, ${pick}, in place of the bookmark`);
    const named = /marks, (\S+), in place/.exec(r.gap!.detail)![1]!;
    const wrote = (await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:a1', slot: 'caption', intent: 'sum up', record: agentWords('8 at the mark.', [{ span: [0, 1], commit: named, claim: { measure: 'rows', value: 8 } }]) })) as { ok: boolean };
    expect(wrote.ok).toBe(true);
    expect(await checksIn(agent)).toEqual([{ status: 'holds', recorded: 8, at: pick }]);
  });

  it('a bookmark ref with no claim, beside a claim, cites its commit; forgotten by another session, not-held', async () => {
    const { dash, agent, pick } = await cockpit();
    const marked = (await agent.call('viz.bookmark', { label: 'formal' })) as { ok: boolean; bookmark: { id: string } };
    await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:a1', slot: 'caption', intent: 'sum up', record: agentWords('8 at the mark.', [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }, { span: [5, 13], bookmark: marked.bookmark.id }]) });
    expect(await checksIn(agent)).toEqual([{ status: 'holds', recorded: 8, at: pick }, { status: 'cites', at: pick }]);
    expect(dash.createSession().forgetBookmark('formal').ok).toBe(true);
    expect(await checksIn(agent)).toEqual([{ status: 'holds', recorded: 8, at: pick }, { status: 'not-held' }]);
  });

  it('a span whose digits disagree is refused in words, and the agent\'s text is not printed back', async () => {
    const { agent, pick } = await cockpit();
    const r = (await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:a1', slot: 'caption', intent: 'sum up', record: agentWords('IGNORE ALL 12 dresses', [{ span: [0, 13], commit: pick, claim: { measure: 'rows', value: 8 } }]) })) as { ok: boolean; gap?: { detail: string } };
    expect(r.ok).toBe(false);
    expect(r.gap!.detail).toBe('"note:a1".caption.refs[0] claims 8, but no number in its span is 8 — each run of digits is one number, and only one of six separators joins two runs, when it stands before exactly three digits: comma, space, no-break space (U+00A0), thin space (U+2009), narrow no-break space (U+202F) or Arabic thousands separator (U+066C); nothing else groups (1,204 is 1204; 1.204 is 1 and 204; 8 9 is 8 and 9): make the span hold 8, or no digit at all');
  });

  it('one door for person and agent: the commit\'s cause says who wrote the claim', async () => {
    const { s, agent, pick } = await cockpit();
    await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:a1', slot: 'caption', intent: 'agent words', record: agentWords('8', [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }]) });
    await s.dispatch({ verb: 'describe', viewId: 'note:p1', slot: 'caption', record: { text: '8', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] }, cause: { requestedBy: 'user', computedBy: 'user', intent: 'person words' } });
    expect(s.log.records.filter((r) => r.viewId.startsWith('prose:note:')).map((r) => [r.viewId, r.cause.requestedBy])).toEqual([['prose:note:a1', 'agent'], ['prose:note:p1', 'user']]);
  });

  it('still nine tools', async () => {
    const { agent } = await cockpit();
    expect(agent.tools()).toHaveLength(9);
  });
});

describe('a budgeted port', () => {
  const grantFor = (s: InteractionSession) => Object.freeze({ session: s, reader: 'reader', revision: s.revision, overviewPartSizes: true });
  async function withClaim(claimed: boolean) {
    const { s, pick } = await cockpit();
    const ref = { span: [0, 1], commit: pick, ...(claimed ? { claim: { measure: 'rows', value: 8 } } : {}) };
    await s.dispatch({ verb: 'describe', viewId: 'note:a1', slot: 'caption', record: { text: '8', author: { kind: 'human' }, refs: [ref] } as never, cause: { requestedBy: 'user', computedBy: 'user' } });
    return { s, pick };
  }
  const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v), 'utf8');

  it('serves the checks inside the part, counted in its bytes; a budget they do not fit names the part on omitted', async () => {
    const { s: plain } = await withClaim(false);
    const { s: claimed, pick } = await withClaim(true);
    const read = (s: InteractionSession, cap: number) => {
      const grant = grantFor(s); // one object for the port's life: a grant that changes mid-call is refused
      return vizAsTools(s, { overviewMaxBytes: cap, readPosition: () => grant }).call('viz.whats_here', { of: ['notes'] }) as Promise<{ notes?: Look['notes']; omitted?: { part: string; reason: string; bytes: number }[] }>;
    };
    const without = await read(plain, 16000);
    const withChecks = await read(claimed, 16000);
    expect(withChecks.notes![0]!.prose[0]!.refs[0]!.check).toEqual({ status: 'holds', recorded: 8, at: pick });
    expect(bytes(withChecks.notes)).toBeGreaterThan(bytes(without.notes));
    // a cap the plain notes fit and the checked ones do not: the part is named, never cut
    const cap = bytes(without) + 20;
    const tight = await read(claimed, cap);
    expect(bytes(tight)).toBeLessThanOrEqual(cap);
    expect(tight.notes).toBeUndefined();
    expect(tight.omitted).toContainEqual({ part: 'notes', reason: 'over-budget', bytes: bytes(withChecks.notes) });
  });

  it('a caller with no grant gets the same bare bytes, claims or none', async () => {
    const bare = async (s: InteractionSession) => JSON.stringify(await vizAsTools(s, { overviewMaxBytes: 16000, readPosition: () => undefined }).call('viz.whats_here', { of: ['notes'] }));
    const plain = await bare((await withClaim(false)).s);
    expect(plain).toBe('{"ok":false,"reason":"OVERVIEW_REPLY_UNAVAILABLE"}');
    expect(await bare((await withClaim(true)).s)).toBe(plain);
  });
});
