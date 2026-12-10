/**
 * Which slots are checked, in which order, against which lineage
 * (./subjects.ts). The order decides which claims the per-read limit reaches,
 * so it must not depend on the order the words were written in.
 */
import { describe, expect, it } from 'vitest';
import type { CommitRecord } from '../../log/index.js';
import type { ProseRecord, ProseSlot } from '../../prose/index.js';
import { claimKey } from './checkClaims.js';
import { claimSubjectsAt } from './subjects.js';

const claimed: ProseRecord = { text: '1', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 1 } }] };
const plain: ProseRecord = { text: '1', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: 's1' }] };
const uncited: ProseRecord = { text: '1', author: { kind: 'human' } };
const emptyRefs: ProseRecord = { text: '1', author: { kind: 'human' }, refs: [] };
const record = (id: string, parent: string | null, viewId = 'bar', field = 'category', value: unknown = 'A'): CommitRecord => ({ id, parent, viewId, field, value, kind: 'point' }) as unknown as CommitRecord;

describe('claimSubjectsAt', () => {
  it('takes only slots that cite anything (a claim, or any ref: one may no longer reach its target), ordered by subject name and then slot order, whatever order they were written in', () => {
    const prose = new Map<string, Map<ProseSlot, ProseRecord>>([
      ['note:b', new Map<ProseSlot, ProseRecord>([['caption', claimed], ['title', claimed]])],
      ['note:a', new Map<ProseSlot, ProseRecord>([['caption', claimed], ['title', plain]])],
      ['note:c', new Map<ProseSlot, ProseRecord>([['caption', uncited], ['title', emptyRefs]])],
      ['dashboard', new Map<ProseSlot, ProseRecord>([['title', claimed]])],
    ]);
    expect(claimSubjectsAt([], null, prose).map((s) => s.key)).toEqual([claimKey('dashboard', 'title'), claimKey('note:a', 'title'), claimKey('note:a', 'caption'), claimKey('note:b', 'title'), claimKey('note:b', 'caption')]);
  });

  it('the lineage of words a describe landed is root→that commit; declared words stand at the cursor', () => {
    const records = [record('s1', null), record('s2', 's1', 'prose:note:n1', 'caption', claimed), record('s3', 's2')];
    const prose = new Map<string, Map<ProseSlot, ProseRecord>>([
      ['note:n1', new Map<ProseSlot, ProseRecord>([['caption', claimed]])],
      ['dashboard', new Map<ProseSlot, ProseRecord>([['title', claimed]])],
    ]);
    const [dashboard, note] = claimSubjectsAt(records, 's3', prose);
    expect([...note!.lineage]).toEqual(['s1', 's2']);
    expect([...dashboard!.lineage]).toEqual(['s1', 's2', 's3']);
  });

  it('nothing cited: no subjects, and the log is not read', () => {
    const prose = new Map<string, Map<ProseSlot, ProseRecord>>([['note:a', new Map<ProseSlot, ProseRecord>([['caption', uncited], ['title', emptyRefs]])]]);
    expect(claimSubjectsAt(new Proxy([], { get: () => { throw new Error('read'); } }), 's1', prose)).toEqual([]);
  });
});
