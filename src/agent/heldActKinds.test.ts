/**
 * EVERY KIND OF ACT AN AGENT SENDS, HELD FOR A PERSON'S YES ON THE HOST'S OWN SESSION. One rule for every row of
 * `heldActs.coverage.helpers.ts` (every form of `viz.dispatch`); the tools that land other acts (`declare_analysis`,
 * `propose_chart`, `clear_all`, `open`, a `paths` adopt) are the rows of `heldMenu.coverage.helpers.ts`, run in
 * `heldAnswer.test.ts`.
 *
 * | case                                   | what holds                                                                      |
 * |----------------------------------------|---------------------------------------------------------------------------------|
 * | held (prepared, not landed)            | nothing lands, no gap, no budget spent; the call has a place for a yes or a no  |
 * | a yes                                  | one commit, through the act door, carrying `approval: { by, approver }`; the history says `approved by user`; a replay of the log keeps it |
 * | a no                                   | no commit; one `declined` gap under the act's verb and target; one `refused` act that says who declined |
 * | a person acts while it is held         | the yes is refused (`POSITION_MOVED`, the session's `stale-offer`); nothing of the call lands; a no is still taken |
 * | two asks held at one position          | the first yes to reach its commit lands; the other is refused as moved          |
 * | a person acts, then seeks back to where it was read | not stale: the yes lands there, on a new branch beside the person's act |
 * | an act that spends the error budget    | held, declined or refused as moved: no test is counted; a yes counts one        |
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from './index.js';
import type { VizPrepared } from './index.js';
import { serializeLog } from '../log/index.js';
import { actSentence, type InteractionSession } from '../session/index.js';
import { ACTS, madeAct, personMoves } from './heldActs.coverage.helpers.js';
import { CHART } from './heldMenu.coverage.helpers.js';

type Ready = Extract<VizPrepared, { status: 'ready' }> & Required<Pick<Extract<VizPrepared, { status: 'ready' }>, 'stale' | 'decline'>>;
const ready = (p: VizPrepared): Ready => {
  if (p.status !== 'ready' || p.stale === undefined || p.decline === undefined) throw new Error(`expected a ready call with both host doors, got ${JSON.stringify(p)}`);
  return p as Ready;
};
const YES = { by: 'user', approver: 'reviewer-7' } as const;
const CALL = { toolCallId: 'call-9', runId: 'run-3' };
/** What must not move while a call is held, or when it lands nothing. */
const standing = (s: InteractionSession): string => JSON.stringify({ log: s.log.records, head: s.head, cursor: s.cursor(), paths: s.paths({ includeArchived: true }), revision: s.revision });
const tests = async (s: InteractionSession): Promise<number> => (await s.overview()).fdr.tests;
const held = async (s: InteractionSession, args: Record<string, unknown>): Promise<Ready> => ready(await vizAsTools(s).prepare('viz.dispatch', args, CALL));

describe('every kind of act, held for a person\'s yes', () => {
  for (const row of ACTS) {
    it(`${row.what}: held, nothing lands and nothing is spent; the call has a place for a yes or a no`, async () => {
      const history = await madeAct(row);
      const s = history.session;
      const [before, gaps, counted, acts] = [standing(s), s.gaps().length, await tests(s), history.length];
      const call = await held(s, row.args);
      expect(call.approvable).toBe(true);
      expect(call.stale()).toBe(false);
      expect(standing(s)).toBe(before);
      expect(s.gaps()).toHaveLength(gaps);
      expect(await tests(s)).toBe(counted);
      expect(history.length).toBe(acts);
    });

    it(`${row.what}: a yes lands it once through the act door, and the record holds who approved; a replay reads it`, async () => {
      const history = await madeAct(row);
      const s = history.session;
      const [before, acts] = [s.log.records.length, history.length];
      const answer = await (await held(s, row.args)).land({ approval: YES });
      expect(answer).toMatchObject({ ok: true, verb: row.args['verb'] });
      const landed = s.log.records.slice(before);
      expect(landed).toHaveLength(1);
      expect(landed[0]).toMatchObject({ approval: YES, agentCall: CALL, cause: { requestedBy: 'agent' } });
      // the history a person and the agent read: who acted, and who said yes
      expect(history.length).toBe(acts + 1);
      const act = history.at(acts)!;
      expect(act).toMatchObject({ by: 'agent', approvedBy: 'user' });
      // an analysis is computed by the system, and its sentence says so before the yes
      expect(actSentence(act)).toMatch(/^agent( \(computed by system\))?, approved by user: /);
      // a rebuild of the same log keeps who approved, on the commit it was given to and on no other
      const cold = row.session();
      expect((await cold.replay(serializeLog(s.log.records))).ok).toBe(true);
      expect(cold.log.records.map((r) => r.approval)).toEqual(s.log.records.map((r) => r.approval));
    });

    it(`${row.what}: a no lands nothing, and the record says who declined it`, async () => {
      const history = await madeAct(row);
      const s = history.session;
      const [before, gaps, counted, acts] = [standing(s), s.gaps().length, await tests(s), history.length];
      const call = await held(s, row.args);
      expect(call.decline({ by: 'user', approver: 'reviewer-7', reason: 'not now' })).toEqual({ ok: false, reason: 'DECLINED', detail: 'declined by user: "not now"', declined: { by: 'user', reason: 'not now' } });
      expect(standing(s)).toBe(before);
      expect(await tests(s)).toBe(counted);
      expect(s.gaps().slice(gaps).map(({ code, op, target, detail }) => ({ code, op, target, detail }))).toEqual([
        { code: 'declined', op: row.op, target: row.target, detail: 'declined by user ("reviewer-7"): "not now"' },
      ]);
      expect(history.at(acts)).toMatchObject({ kind: 'refused', code: 'declined', op: row.op, by: 'agent', declinedBy: 'user', reason: 'not now' });
      expect(actSentence(history.at(acts)!)).toMatch(/^agent: was declined by user: .*, because "not now"$/);
      // the call is spent: a later land answers the no, and lands nothing
      expect(await call.land({ approval: YES })).toMatchObject({ ok: false, reason: 'DECLINED' });
      expect(standing(s)).toBe(before);
    });

    it(`${row.what}: a person acts while it is held — the yes is refused in the words of a moved position, nothing of it lands, and a no is still taken`, async () => {
      const history = await madeAct(row);
      const s = history.session;
      const call = await held(s, row.args);
      const counted = await tests(s);
      await personMoves(s);
      expect(call.stale()).toBe(true);
      const [before, gaps] = [standing(s), s.gaps().length];
      const answer = await call.land({ approval: YES });
      expect(answer).toMatchObject({ ok: false, reason: 'POSITION_MOVED', left: 1 });
      expect(String(answer['detail'])).toMatch(/^the session moved since this call was prepared .*so nothing was done — prepare the call again$/);
      expect(standing(s)).toBe(before);
      expect(await tests(s)).toBe(counted);
      expect(s.gaps().slice(gaps).map((gap) => gap.code)).toEqual(['stale-offer']);
      expect(JSON.stringify(s.log.records)).not.toContain('approval');
      // the yes landed nothing, so the person's no can still be recorded
      expect(call.decline({ by: 'user' })).toMatchObject({ ok: false, reason: 'DECLINED' });
      expect(s.gaps().at(-1)).toMatchObject({ code: 'declined', op: row.op, target: row.target });
    });

    it(`${row.what}: two asks held at one position — the first yes to reach its commit lands, the other is refused as moved`, async () => {
      const history = await madeAct(row);
      const s = history.session;
      const before = s.log.records.length;
      const one = await held(s, row.args);
      const other = await held(s, { verb: 'annotate', target: 'scatter', note: 'and this one' });
      const answers = await Promise.all([one.land({ approval: YES }), other.land({ approval: { by: 'user' } })]);
      expect(answers.filter((answer) => answer['ok'] === true)).toHaveLength(1);
      expect(answers.filter((answer) => answer['reason'] === 'POSITION_MOVED')).toHaveLength(1);
      const landed = s.log.records.slice(before);
      expect(landed).toHaveLength(1);
      expect(landed[0]!.approval).toBeDefined();
    });
  }
});

describe('the one move a yes is not refused for: the session seeks back to where the call was prepared', () => {
  for (const row of ACTS.filter((one) => one.setup !== undefined)) {
    it(`${row.what}: a person acts, then seeks back to the position the call was read at — the yes lands there, on a new branch`, async () => {
      const history = await madeAct(row);
      const s = history.session;
      const at = s.head!;
      const call = await held(s, row.args);
      await personMoves(s);
      const moved = s.head!;
      expect(call.stale()).toBe(true);
      expect(s.seek(at).ok).toBe(true);
      // the position is the cursor: back where the call was read, it is not stale, so the yes is judged there
      expect(call.stale()).toBe(false);
      expect(await call.land({ approval: YES })).toMatchObject({ ok: true });
      const landed = s.log.records.at(-1)!;
      expect(landed).toMatchObject({ parent: at, approval: YES });
      // the person's act stays, on the branch it was made on
      expect(s.log.records.some((record) => record.id === moved && record.parent === at)).toBe(true);
    });
  }
});

describe('an act that spends the error budget is spent only by a yes that lands', () => {
  const SPENDERS: readonly { readonly what: string; readonly tool: string; readonly args: Record<string, unknown> }[] = [
    { what: 'an analysis', tool: 'viz.dispatch', args: { verb: 'analyze', analysisId: 'correlation' } },
    { what: 'a declared analysis', tool: 'viz.declare_analysis', args: { analysisId: 'correlation' } },
    { what: 'a chart proposal', tool: 'viz.propose_chart', args: CHART },
  ];
  for (const spender of SPENDERS) {
    it(`${spender.what}: held, declined, or refused as moved, no test is counted; a yes counts one`, async () => {
      const history = await madeAct(ACTS[0]!);
      const s = history.session;
      const port = vizAsTools(s);
      const counted = await tests(s);
      expect(ready(await port.prepare(spender.tool, spender.args)).decline({ by: 'user' })).toMatchObject({ ok: false, reason: 'DECLINED' });
      const moved = ready(await port.prepare(spender.tool, spender.args));
      await personMoves(s);
      expect(await moved.land({ approval: YES })).toMatchObject({ reason: 'POSITION_MOVED' });
      expect(await tests(s)).toBe(counted);
      expect(await ready(await port.prepare(spender.tool, spender.args)).land({ approval: YES })).toMatchObject({ ok: true });
      expect(await tests(s)).toBe(counted + 1);
    });
  }
});
