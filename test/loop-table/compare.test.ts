/**
 * THE AGENT COLUMN'S ONE STANDARD, read against four small records. The agent's side is `yes`
 * when it holds everything the person's side holds, who acted and when aside; it may hold more
 * only of the fields in `AGENT_ONLY` (today `basis`, `agentCall` and `declaredBy`); a field the person's side holds that the
 * agent's lacks makes it `no`, named; any other extra field has no answer and throws.
 *
 * | # | case                                  | answer                                  |
 * |---|---------------------------------------|-----------------------------------------|
 * | 1 | the same record, who and when aside   | yes                                     |
 * | 2 | the agent's adds `basis`              | yes, and the evidence shows both records |
 * | 3 | the agent's adds another field        | throws: the rule has no answer          |
 * | 4 | the agent's lacks a field             | no, naming the field                    |
 */
import { describe, expect, it } from 'vitest';
import { compareRecords, masked } from './compare.js';
import { judgeAgentCan } from './judge.js';

const CALL = [{ name: 'viz.dispatch describe' }];
const person = { notes: [{ text: 'Coffee sells in bigger orders.', author: { kind: 'human', by: 'the analyst' }, at: '2026-12-03T10:00:00Z' }], commits: [{ id: 's1', cause: { requestedBy: 'user', replayedFrom: 's0' } }] };
const agentWith = (change: (record: { text: string; author: unknown; at: string } & Record<string, unknown>, cause: Record<string, unknown>) => void): Record<string, unknown> => {
  const note: { text: string; author: unknown; at: string } & Record<string, unknown> = { text: 'Coffee sells in bigger orders.', author: { kind: 'agent' }, at: '2026-12-03T11:30:00Z' };
  const cause: Record<string, unknown> = { requestedBy: 'agent', replayedFrom: 's0' };
  change(note, cause);
  return { notes: [note], commits: [{ id: 's1', cause }] };
};
const judge = (agent: Record<string, unknown>) => judgeAgentCan(CALL, undefined, masked(person) as Record<string, unknown>, masked(agent) as Record<string, unknown>, [], ['agent']);

describe('the agent column compares the two records whole', () => {
  it('1 · the same record, who acted and when aside: yes', () => {
    expect(judge(agentWith(() => {}))).toEqual({ is: 'yes', evidence: "1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent" });
  });

  it('2 · the agent adds `basis`, which the library demands of an agent only: yes, with the two records shown', () => {
    const got = judge(agentWith((note) => { note['basis'] = { columns: ['units'] }; }));
    expect(got.is).toBe('yes');
    expect(got.evidence).toContain('it also leaves basis');
    expect(got.evidence).toContain('notes is {"text":"Coffee sells in bigger orders.","author":"who","at":"when"} for the person and {"text":"Coffee sells in bigger orders.","author":"who","at":"when","basis":{"columns":["units"]}} for the agent');
  });

  it('3 · the agent adds any other field: the rule has no answer, so the measurement fails', () => {
    expect(() => judge(agentWith((note) => { note['levels'] = ['trend']; }))).toThrow(/leave all the person's gesture leaves, and more: notes\.levels\. .*AGENT_ONLY/);
  });

  it('4 · the agent lacks a field the person leaves: no, naming it', () => {
    expect(judge(agentWith((_note, cause) => { delete cause['replayedFrom']; }))).toEqual({ is: 'no', evidence: "1 call (viz.dispatch describe) is accepted and does not leave what the person's gesture leaves in: commits (cause.replayedFrom)" });
  });

  it('who acted is compared by presence: a who the agent leaves out is missing', () => {
    expect(compareRecords(masked(person), masked(agentWith((_note, cause) => { delete cause['requestedBy']; }))).missing).toEqual(['commits.cause.requestedBy']);
  });

  it('a correlationId label is compared by which steps share one, never by its value', () => {
    const steps = (a: string, b: string) => ({ commits: [{ id: 's1' }, { id: 's2', correlationId: a }, { id: 's3', correlationId: b }] });
    expect(compareRecords(masked(steps('gesture:x', 'gesture:x')), masked(steps('clear all', 'clear all')))).toMatchObject({ missing: [], extra: [] });
    expect(compareRecords(masked(steps('gesture:x', 'gesture:x')), masked(steps('one', 'two'))).missing).toEqual(['commits.correlationId']);
    expect(compareRecords(masked({ commits: [{ correlationId: 'g' }] }), masked({ commits: [{}] })).missing).toEqual(['commits.correlationId']);
  });
});
