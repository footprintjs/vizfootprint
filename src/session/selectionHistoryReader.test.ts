import { afterEach, describe, expect, it, vi } from 'vitest';
import * as canonical from '../log/log.js';
import { buildDashboard } from '../def/index.js';
import { CauseSelectionSession, replayLog, serializeLog, type CommitInput, type CommitRecord } from '../log/index.js';
import type { InteractionSession } from './session.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { createSelectionHistoryReader, MAX_POLICY_REVISION_LENGTH, type SelectionHistoryGrant } from './selectionHistoryReader.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { readCommittedWindow } from './committedWindow.js';

afterEach(() => vi.restoreAllMocks());

const cause = { requestedBy: 'user', computedBy: 'user', intent: 'private fixture intent' } as const;
function grantFor<T extends Pick<InteractionSession, 'log' | 'cursor'>>(session: T): SelectionHistoryGrant<T> {
  return { session, revision: 'r1', reader: 'agent', allows: (view, field) => view === 'bar' && field === 'category' };
}
const input = (id: string, parent: string | null, value: unknown): CommitInput =>
  ({ id, parent, viewId: 'bar', actorMeta: { actor: 'user', label: 'private label' }, kind: 'point', field: 'category', value, cause });
function fixture() {
  const log = new CauseSelectionSession();
  let cursor: string | null = null;
  const lookup = vi.spyOn(canonical, 'recordById');
  const source = { cursor: () => cursor, log };
  const grant = grantFor(source);
  let active: typeof grant | undefined = grant;
  const reader = createSelectionHistoryReader(source, () => active);
  const base = JSON.parse(reader.rebaseline()).baseline as string;
  let count = 0;
  function land(value: unknown, overrides: Partial<CommitInput> = {}) {
    const { record } = log.commit({ ...input('s' + (++count), cursor, value), ...overrides });
    cursor = record.id;
    return record;
  }
  return { log, reader, base, source, grant, land, visits: () => lookup.mock.calls.filter(([owner]) => owner === log).length, changeGrant(value?: typeof grant) { active = value; } };
}

describe('bounded committed selection history', () => {
  it('shares one frozen canonical record on append and replay and leaves no index entry on refusal', () => {
    const log = new CauseSelectionSession(), one = input('s1', null, 'Casual');
    log.stampData = () => { throw Error('unavailable stamp'); };
    expect(() => log.commit(one)).toThrow('unavailable stamp');
    expect(canonical.recordById(log, 's1')).toBeUndefined();
    log.stampData = undefined;
    const { record } = log.commit(one);
    expect(canonical.recordById(log, 's1')).toBe(record);
    expect(log.records[0]).toBe(record);
    expect(Object.isFrozen(record.cause)).toBe(true);
    expect(() => log.commit({ ...one, value: 'different' })).toThrow(/already on this log/);
    expect(canonical.recordById(log, 's1')).toBe(record);
    const fresh = replayLog(serializeLog(log.records));
    expect(canonical.recordById(fresh, 's1')).toBe(fresh.records[0]);
    expect(canonical.recordById(fresh, 's1')?.cause.replayed).toBe(true);
  });

  it('reads the settled session cursor, orders equal values, and uses recorded actors to identify other acts', async () => {
    const s = buildDashboard(makeDashboardDef()).createSession();
    const grant = grantFor(s);
    const port = createSelectionHistoryReader(s, () => grant);
    const first = JSON.parse(port.rebaseline()).baseline;
    for (const actor of ['user','agent'] as const) {
      const result = await s.dispatch({verb:'select', viewId:'bar', field:'category', value:'Casual',
        cause:{...cause,requestedBy:actor,computedBy:actor}});
      expect(result.ok).toBe(true);
    }
    const result = JSON.parse(port.changes(first));
    expect(result.entries.map((e: {value: string})=>e.value)).toEqual(['Casual','Casual']);
    const [a,b] = result.entries;
    expect([a.commitId,b.parentCommitId,b.commitId]).toEqual(['s1','s1','s2']);
    expect(result.changedByOthers).toEqual(['s1']);
    expect(Object.keys(a)).toEqual(['commitId','parentCommitId','viewId','kind','field','value','requestedBy','computedBy']);
    expect(port.changes(first)).not.toContain(cause.intent);
    const full = serializeLog(s.log.records);
    expect((await s.seek('s1')).ok).toBe(true);
    expect(JSON.parse(port.changes(result.to)).reason).toBe('not-ancestor');
    expect(JSON.parse(port.changes(first)).entries.map((e:{commitId:string})=>e.commitId)).toEqual(['s1']);
    expect((await s.dispatch({verb:'select',viewId:'bar',field:'category',value:'Formal',cause})).ok).toBe(true);
    expect(JSON.parse(port.changes(result.to)).reason).toBe('not-ancestor');
    const fresh = buildDashboard(makeDashboardDef()).createSession();
    expect((await fresh.replay(full)).ok).toBe(true);
    const restoredGrant = grantFor(fresh);
    const restored = createSelectionHistoryReader(fresh, () => restoredGrant);
    expect(JSON.parse(restored.changes(first)).reason).toBe('baseline-unavailable');
    expect(JSON.parse(restored.changes()).entries).toEqual(result.entries);
  });

  it('reads the landed cursor from the publication callback and leaves a refused replay empty', async () => {
    const s = buildDashboard(makeDashboardDef()).createSession();
    const grant = grantFor(s);
    const reader = createSelectionHistoryReader(s, () => grant);
    const observations: unknown[] = [];
    s.log.port.listen(() => {
      const cursor = s.cursor();
      const last = JSON.parse(reader.changes()).entries.at(-1);
      observations.push([cursor, cursor && canonical.recordById(s.log, cursor)?.value, last?.commitId]);
    });
    expect((await s.dispatch({verb:'select',viewId:'bar',field:'category',value:'Formal',cause})).ok).toBe(true);
    expect(observations).toEqual([['s1','Formal','s1']]);
    const fresh = buildDashboard(makeDashboardDef()).createSession();
    expect((await fresh.replay([{...s.log.records[0]!,parent:'absent'}])).ok).toBe(false);
    expect(canonical.recordById(fresh.log, 's1')).toBeUndefined();
    expect(fresh.cursor()).toBeNull();
  });

  it('opens every reply with the plain schema name and, in its own field, version 1', () => {
    const f = fixture();
    f.land('Formal');
    const ready = f.reader.changes(f.base);
    const rebaselined = f.reader.rebaseline();
    const unavailable = f.reader.changes('not-a-baseline');
    const head = '{\n "schema": "viz.selection-changes",\n "version": 1,\n "status": ';
    expect(ready.startsWith(head + '"ready"')).toBe(true);
    expect(rebaselined.startsWith(head + '"rebaselined"')).toBe(true);
    expect(unavailable.startsWith(head + '"unavailable"')).toBe(true);
  });

  it('walks the index only, retains eight port-local handles and requires a current host grant', () => {
    const f = fixture();
    Object.defineProperty(f.log, 'records', {get() { throw Error('whole-log copy'); }});
    f.land('Formal');
    const first = JSON.parse(f.reader.changes(f.base));
    expect(first.entries).toHaveLength(1);
    const visits = f.visits();
    for(let i=0;i<8;i++) f.reader.rebaseline();
    expect(JSON.parse(f.reader.changes(first.to)).reason).toBe('baseline-unavailable');
    const foreign = fixture().base;
    expect(JSON.parse(f.reader.changes(foreign)).reason).toBe('baseline-unavailable');
    const bad = 'a'.repeat(100000);
    expect(f.reader.changes(bad)).not.toContain(bad);
    expect(JSON.parse(f.reader.changes(bad)).reason).toBe('invalid-baseline');
    expect(f.visits()).toBe(visits);
    f.changeGrant({...f.grant,revision:'r2'});
    expect(JSON.parse(f.reader.changes()).reason).toBe('history-not-authorized');
    f.changeGrant(f.grant);
    expect(JSON.parse(f.reader.rebaseline()).reason).toBe('history-not-authorized');
    const noGrant = createSelectionHistoryReader(f.source, () => undefined);
    expect(JSON.parse(noGrant.changes()).reason).toBe('history-not-authorized');
    const tracked = createSelectionHistoryReader(f.source, () => f.grant);
    tracked.dispose();
    expect(JSON.parse(tracked.changes()).reason).toBe('history-not-authorized');
  });

  it('admits the library\'s own name as a policy revision: `session.revision` (73 units), any revision up to the cap, and not one unit more', () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    expect(session.revision).toMatch(/^r-sha256:[0-9a-f]{64}$/);
    expect(MAX_POLICY_REVISION_LENGTH).toBe(128);
    // the host supplies one immutable grant object while permission lasts
    const granted = Object.freeze({ ...grantFor(session), revision: session.revision });
    const own = createSelectionHistoryReader(session, () => granted);
    expect(JSON.parse(own.rebaseline()).status).toBe('rebaselined');
    // the same through the port a host registers
    const port = vizAsTools(session, { as: 'agent', selectionHistory: () => granted });
    expect(JSON.parse(port.selectionHistory!.read({ mode: 'rebaseline' })).status).toBe('rebaselined');
    const f = fixture();
    const at = (revision: string) => {
      const grant = { ...f.grant, revision };
      return JSON.parse(createSelectionHistoryReader(f.source, () => grant).rebaseline());
    };
    expect(at('x'.repeat(MAX_POLICY_REVISION_LENGTH)).status).toBe('rebaselined');
    // one unit past the cap is refused with the reader's existing reply, and so is an empty revision
    for (const revision of ['x'.repeat(MAX_POLICY_REVISION_LENGTH + 1), '']) {
      expect(at(revision)).toEqual({ schema: 'viz.selection-changes', version: 1, status: 'unavailable', scope: 'committed-selections', reason: 'history-not-authorized', rebaselineAvailable: false });
    }
  });

  it('withholds all rows when host permission is lost or fails during a read', () => {
    const f = fixture();
    f.land('Casual');
    let live: typeof f.grant | undefined = { ...f.grant, allows() { live = undefined; return true; } };
    const revoked = createSelectionHistoryReader(f.source, () => live);
    const refused = JSON.parse(revoked.changes());
    expect(refused.reason).toBe('history-not-authorized');
    expect(refused.entries).toBeUndefined();
    const failed = () => { throw Error('private host error'); };
    const brokenGrant = { ...f.grant, allows: failed };
    for (const read of [() => brokenGrant, failed]) {
      const body = createSelectionHistoryReader(f.source, read).changes();
      expect(JSON.parse(body).reason).toBe('history-not-authorized');
      expect(body).not.toContain('private host error');
    }
  });

  it('withholds the whole window on an ungranted field or unsupported interval', () => {
    const f=fixture();
    f.land('Formal');f.land('hidden',{field:'other'});
    const denied=JSON.parse(f.reader.changes(f.base));
    expect(denied.reason).toBe('history-not-authorized');expect(denied.entries).toBeUndefined();
    const other=fixture();
    other.land([1,2],{kind:'interval'});
    expect(JSON.parse(other.reader.changes()).reason).toBe('unsupported-value');
  });

  it('preserves scalar types and refuses numbers JSON cannot round-trip', () => {
    const f=fixture();
    for (const value of [null,false,12.25,'12.25']) f.land(value);
    expect(JSON.parse(f.reader.changes()).entries.map((e:{value:unknown})=>e.value)).toEqual([null,false,12.25,'12.25']);
    const original=canonical.recordById(f.log, 's1')!;
    const source = { cursor: () => original.id, log: f.log };
    const grant = grantFor(source);
    const reader = createSelectionHistoryReader(source, () => grant);
    for(const value of [-0,Infinity,NaN,{},['Formal']]){
      vi.spyOn(canonical, 'recordById').mockReturnValueOnce({...original, value});
      expect(JSON.parse(reader.changes()).reason).toBe('unsupported-value');
    }
  });

  it.each([1,20])('admits %i full entries at 8192 UTF-8 bytes and refuses one byte more', n => {
    function make(last:string){
      const f=fixture();for(let i=0;i<n;i++)f.land(i===n-1?last:'Formal');
      return f.reader.changes(f.base);
    }
    const room=8192-Buffer.byteLength(make(''));
    const value='漢'.repeat(Math.floor(room/3))+'x'.repeat(room%3);
    const exact=make(value);
    expect(Buffer.byteLength(exact)).toBe(8192);
    expect(JSON.parse(exact).entries.at(-1).value).toBe(value);
    expect(JSON.parse(make(value+'x')).reason).toBe('byte-limit');
  });

  it('rejects a large single value and accounts for string work across the complete window', () => {
    const big=fixture();big.land('x'.repeat(1048576));
    expect(JSON.parse(big.reader.changes()).reason).toBe('byte-limit');
    const many=fixture();for(let i=0;i<5;i++)many.land('x'.repeat(7500));
    expect(JSON.parse(many.reader.changes()).reason).toBe('data-work-limit');
  });

  it('stops at 21 same-value entries and at 256 total visits, and resets only on request', () => {
    for(const annotations of [false,true]){
      const f=fixture();const n=annotations?257:21;
      for(let i=0;i<n;i++) f.land('same',annotations?{viewId:'annotation:user',field:'__annotation__'}:{});
      const overflow=JSON.parse(f.reader.changes(f.base));expect(overflow.reason).toBe(annotations?'history-not-authorized':'entry-limit');
      expect(overflow.entries).toBeUndefined();expect(overflow.to).toBeUndefined();
      const visits=f.visits();expect(visits).toBe(annotations?256:21);
      const reset=JSON.parse(f.reader.rebaseline());expect(reset.pastHistoryRead).toBe(false);expect(f.visits()).toBe(visits);
      f.land('next');expect(JSON.parse(f.reader.changes(reset.baseline)).entries).toHaveLength(1);
    }
  });

  it('fails closed on missing, mismatched, cyclic and oversized parent pointers', () => {
    const f=fixture(),record=f.land('Formal');
    for(const candidate of [undefined,{...record,id:'else'},{...record,parent:record.id},{...record,parent:'p'.repeat(129)}]){
      const lookup=()=>candidate as CommitRecord|undefined;
      expect(readCommittedWindow(lookup,record.id,null,()=>'include')).toEqual({ok:false,reason:'source-unavailable'});
    }
  });

  it('reports an unavailable cursor for history and reset after a host read error', () => {
    const f = fixture();
    vi.spyOn(f.source, 'cursor').mockImplementation(() => { throw Error('cursor unavailable'); });
    for (const result of [f.reader.changes(f.base), f.reader.rebaseline()]) {
      expect(JSON.parse(result)).toMatchObject({
        status: 'unavailable', reason: 'source-unavailable', rebaselineAvailable: false,
      });
    }
  });

  it('requires a bounded field before requesting permission for a committed value', () => {
    const f = fixture();
    f.land('hidden', { field: 'x'.repeat(129) });
    const allows = vi.fn(() => true);
    const permission = { ...f.grant, allows };
    const reader = createSelectionHistoryReader(f.source, () => permission);
    const reply = JSON.parse(reader.changes());
    expect(reply).toMatchObject({ status: 'unavailable', reason: 'history-not-authorized' });
    expect(reply).not.toHaveProperty('entries');
    expect(allows).not.toHaveBeenCalled();
  });

  it('withholds the selection when its committed actors cannot be identified', () => {
    const f = fixture();
    const original = f.land('Casual');
    for (const invalidCause of [null, { ...cause, computedBy: 'unknown' }]) {
      vi.mocked(canonical.recordById).mockReturnValueOnce({
        ...original, cause: invalidCause as unknown as CommitRecord['cause'],
      });
      const reply = JSON.parse(f.reader.changes(f.base));
      expect(reply).toMatchObject({ status: 'unavailable', reason: 'unsupported-value' });
      expect(reply).not.toHaveProperty('entries');
    }
  });

  it('withholds a prepared reply when the host revokes the grant before publication', () => {
    const f = fixture();
    f.land('Casual');
    const nextHandle = crypto.randomUUID();
    vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(() => {
      f.changeGrant();
      return nextHandle;
    });
    const reply = JSON.parse(f.reader.changes(f.base));
    expect(reply).toMatchObject({
      status: 'unavailable', reason: 'history-not-authorized', rebaselineAvailable: false,
    });
    expect(reply).not.toHaveProperty('entries');
    expect(reply).not.toHaveProperty('to');
  });
});
