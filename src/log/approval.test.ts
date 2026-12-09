/**
 * WHO APPROVED A COMMIT, AS THE HOST STATED IT — the one reader, and the log's three doors.
 *
 * | case                                             | expected                                              |
 * |--------------------------------------------------|-------------------------------------------------------|
 * | no approval on a commit                          | no `approval` key: the bytes a commit always had      |
 * | an approval on a commit                          | kept as a frozen copy, after `agentCall`              |
 * | serialize, then deserialize                      | the approval comes back exactly                       |
 * | `replayLog` (a rebuild of the same log)          | the approval is kept                                  |
 * | a stored approval that is not one                | the log is refused, in a sentence naming the commit   |
 * | a bad approval handed to `commit`                | throws before anything moves                          |
 * | every way an approval cannot be read (table)     | a refusal value with its sentence; no getter is run   |
 */
import { describe, expect, it } from 'vitest';
import { parseApproval, identifier } from './approval.js';
import { CauseSelectionSession, deserializeLog, parseCommitLog, replayLog, serializeLog, type CommitInput } from './log.js';

const commit = (id: string, extra: Partial<CommitInput> = {}): CommitInput => ({
  id, parent: null, viewId: 'bar', actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'B',
  cause: { requestedBy: 'agent', computedBy: 'agent' }, ...extra,
});

describe('parseApproval: the one reader', () => {
  it('reads who approved, and the label when there is one, as a frozen copy', () => {
    for (const by of ['user', 'agent', 'system'] as const) {
      expect(parseApproval({ by })).toEqual({ ok: true, approval: { by } });
    }
    const given = { by: 'user', approver: 'reviewer-7' };
    const read = parseApproval(given);
    expect(read).toEqual({ ok: true, approval: { by: 'user', approver: 'reviewer-7' } });
    if (!read.ok) throw new Error('unreachable');
    expect(read.approval).not.toBe(given);
    expect(Object.isFrozen(read.approval)).toBe(true);
    // the key order of what is kept is fixed, whatever order the host wrote
    expect(JSON.stringify(parseApproval({ approver: 'a', by: 'user' }))).toBe('{"ok":true,"approval":{"by":"user","approver":"a"}}');
  });

  it('a label is 1 to 256 characters; an own `approver` of undefined is no label', () => {
    expect(identifier('a')).toBe(true);
    expect(identifier('x'.repeat(256))).toBe(true);
    expect(identifier('')).toBe(false);
    expect(identifier('x'.repeat(257))).toBe(false);
    expect(identifier(7)).toBe(false);
    expect(parseApproval({ by: 'user', approver: 'x'.repeat(256) }).ok).toBe(true);
    expect(parseApproval({ by: 'user', approver: undefined })).toEqual({ ok: true, approval: { by: 'user' } });
  });

  it('`undefined` is none only where the door says an approval is optional', () => {
    expect(parseApproval(undefined, { optional: true })).toEqual({ ok: true, approval: undefined });
    expect(parseApproval(undefined)).toEqual({ ok: false, detail: 'approval must be an object that names who approved: { by, approver? }' });
  });

  it('the position is read only at a door that takes one, and is never part of what is kept', () => {
    expect(parseApproval({ by: 'user', asOf: 'o-s1' }, { position: true })).toEqual({ ok: true, approval: { by: 'user' }, asOf: 'o-s1' });
    expect(parseApproval({ by: 'user', asOf: 'o-s1' })).toEqual({ ok: false, detail: 'approval carries an unknown key' });
    for (const asOf of ['', 7, null, {}]) {
      expect(parseApproval({ by: 'user', asOf }, { position: true })).toEqual({ ok: false, detail: 'approval.asOf, if present, must be the position stamp the approver was shown' });
    }
  });

  it('every other shape is a refusal value with its sentence, and no getter is run', () => {
    let ran = 0;
    const withGetter = (key: string) => Object.defineProperty({ by: 'user' }, key, { enumerable: true, get() { ran++; return 'user'; } });
    const throwing = new Proxy({}, { ownKeys() { throw new Error('trap'); } });
    const vanishing = new Proxy({}, { ownKeys: () => ['by'], getOwnPropertyDescriptor: () => undefined });
    const notAnObject = 'approval must be an object that names who approved: { by, approver? }';
    const cases: readonly (readonly [unknown, string])[] = [
      [null, notAnObject], ['user', notAnObject], [7, notAnObject], [[{ by: 'user' }], notAnObject],
      [{}, 'approval.by must be one of user|agent|system'],
      [{ by: 'nobody' }, 'approval.by must be one of user|agent|system'],
      [{ by: 'User' }, 'approval.by must be one of user|agent|system'],
      [{ by: 'user', approver: '' }, 'approval.approver, if present, must be text of 1 to 256 characters'],
      [{ by: 'user', approver: 'x'.repeat(257) }, 'approval.approver, if present, must be text of 1 to 256 characters'],
      [{ by: 'user', approver: 7 }, 'approval.approver, if present, must be text of 1 to 256 characters'],
      [{ by: 'user', approver: null }, 'approval.approver, if present, must be text of 1 to 256 characters'],
      [{ by: 'user', reason: 'because' }, 'approval carries an unknown key'],
      [{ by: 'user', [Symbol('s')]: 1 }, 'approval carries an unknown key'],
      [withGetter('by'), 'approval.by must be plain data, not a getter'],
      [withGetter('approver'), 'approval.approver must be plain data, not a getter'],
      [throwing, 'approval could not be read as plain data'],
      [vanishing, 'approval.by must be plain data, not a getter'],
    ];
    for (const [raw, detail] of cases) expect(parseApproval(raw, { optional: true })).toEqual({ ok: false, detail });
    expect(ran).toBe(0);
  });
});

describe('the log keeps an approval, and only when the host stated one', () => {
  it('a commit nobody approved has no `approval` key: its bytes are the bytes it always had', () => {
    const log = new CauseSelectionSession();
    const { record } = log.commit(commit('c1'));
    expect('approval' in record).toBe(false);
    // the literal is what the build before this field existed serialized for the same commit
    expect(serializeLog(log.records)).toBe(
      '[{"id":"c1","parent":null,"viewId":"bar","actorMeta":{"actor":"user"},"kind":"point","field":"category","value":"B","clientViewIds":["bar"],"predicateSQL":"(\\"category\\" IN (\'B\'))","cause":{"requestedBy":"agent","computedBy":"agent"},"ts":0}]',
    );
  });

  it('an approval lands after `agentCall`, copied and frozen, and adds only its own key', () => {
    const given = { by: 'user' as const, approver: 'reviewer-7' };
    const log = new CauseSelectionSession();
    const plain = new CauseSelectionSession().commit(commit('c1', { agentCall: { toolCallId: 't1' } })).record;
    const { record } = log.commit(commit('c1', { agentCall: { toolCallId: 't1' }, approval: given }));
    expect(record.approval).toEqual({ by: 'user', approver: 'reviewer-7' });
    expect(record.approval).not.toBe(given);
    expect(Object.isFrozen(record.approval)).toBe(true);
    expect(Object.keys(record)).toEqual(['id', 'parent', 'agentCall', 'approval', 'viewId', 'actorMeta', 'kind', 'field', 'value', 'clientViewIds', 'predicateSQL', 'cause', 'ts']);
    const { approval: _stated, ...rest } = record;
    expect(JSON.stringify(rest)).toBe(JSON.stringify(plain));
  });

  it('a bad approval is refused by `commit` before anything moves', () => {
    const log = new CauseSelectionSession();
    expect(() => log.commit(commit('c1', { approval: { by: 'nobody' } as never }))).toThrow('vizfootprint log: approval.by must be one of user|agent|system');
    expect(() => log.commit(commit('c1', { approval: { by: 'user', asOf: 'o-root' } as never }))).toThrow('vizfootprint log: approval carries an unknown key');
    expect(log.records).toHaveLength(0);
    expect(log.registry.has('bar')).toBe(false);
  });

  it('serialize → deserialize and `replayLog` keep it exactly; a commit without one stays without', () => {
    const log = new CauseSelectionSession();
    log.commit(commit('c1', { approval: { by: 'user', approver: 'reviewer-7' } }));
    log.commit(commit('c2', { parent: 'c1' }));
    const back = deserializeLog(serializeLog(log.records));
    expect(back.map((r) => r.approval)).toEqual([{ by: 'user', approver: 'reviewer-7' }, undefined]);
    expect('approval' in back[1]!).toBe(false);
    expect(Object.isFrozen(back[0]!.approval)).toBe(true);
    const replayed = replayLog(serializeLog(log.records)).records;
    expect(replayed.map((r) => r.approval)).toEqual([{ by: 'user', approver: 'reviewer-7' }, undefined]);
    expect(replayed[0]!.cause.replayed).toBe(true);
  });

  it('a stored approval that is not one refuses the log, naming the commit', () => {
    const [stored] = JSON.parse(serializeLog([new CauseSelectionSession().commit(commit('c1')).record])) as Record<string, unknown>[];
    const refusal = (approval: unknown) => parseCommitLog([{ ...stored, approval }]);
    expect(refusal({ by: 'nobody' })).toEqual({ ok: false, problems: ['commit #0 "c1": approval.by must be one of user|agent|system'] });
    expect(refusal({ by: 'user', note: 'x' })).toEqual({ ok: false, problems: ['commit #0 "c1": approval carries an unknown key'] });
    expect(refusal({ by: 'user', asOf: 'o-root' })).toEqual({ ok: false, problems: ['commit #0 "c1": approval carries an unknown key'] });
    expect(refusal(undefined)).toEqual({ ok: false, problems: ['commit #0 "c1": approval must be an object that names who approved: { by, approver? }'] });
    const kept = parseCommitLog([{ ...stored, approval: { by: 'system' } }]);
    expect(kept.ok && kept.records[0]!.approval).toEqual({ by: 'system' });
  });
});
