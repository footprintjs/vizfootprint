import { describe, expect, expectTypeOf, it } from 'vitest';
import { CauseSelectionSession, type CommitInput } from '../log/index.js';
import * as logEntry from '../log/index.js';
import { createSelectionHistoryReader, type SelectionHistoryGrant } from './selectionHistoryReader.js';

function scene() {
  const log = new CauseSelectionSession();
  let cursor: string | null = null;
  let sequence = 0;
  let checks = 0;
  let revokeOnCheck = false;
  const source = { log, cursor: () => cursor };
  let current: SelectionHistoryGrant<typeof source> | undefined = {
    session: source, revision: 'v1', reader: 'agent',
    allows(view, field) {
      checks++;
      if (revokeOnCheck) current = undefined;
      return view === 'bar' && field === 'category';
    },
  };
  const reader = createSelectionHistoryReader(source, () => current);
  const marker = JSON.parse(reader.rebaseline()).baseline;
  function add(field = 'category', value: unknown = 'Casual', overrides: Partial<CommitInput> = {}) {
    const { record } = log.commit({
      id: 's' + (++sequence), parent: cursor, viewId: 'bar', field, kind: 'point', value,
      actorMeta: { actor: 'user', label: 'category' },
      cause: { requestedBy: 'user', computedBy: 'user', intent: 'select' }, ...overrides,
    });
    cursor = record.id;
  }
  return { reader, add, marker, checks: () => checks, revokeOnCheck: () => { revokeOnCheck = true; },
    invalidCursor: () => { cursor = 'x'.repeat(129); }, revoke: () => { current = undefined; } };
}

describe('authority for the complete requested history window', () => {
  it('gives the same body for 20 or 21 ungranted selections', () => {
    const s = scene();
    for (let i=0; i<20; i++) s.add('private');
    const twenty = s.reader.changes(s.marker);
    expect(JSON.parse(twenty)).toMatchObject({ reason: 'history-not-authorized', rebaselineAvailable: true });
    s.add('private');
    expect(s.reader.changes(s.marker)).toBe(twenty);
    expect(JSON.parse(s.reader.rebaseline()).pastHistoryRead).toBe(false);
  });

  it('reports overflow only after checking all 21 known authorized fields', () => {
    const s = scene();
    for (let i=0; i<20; i++) s.add();
    expect(JSON.parse(s.reader.changes(s.marker)).entries).toHaveLength(20);
    const before = s.checks();
    s.add();
    expect(JSON.parse(s.reader.changes(s.marker)).reason).toBe('entry-limit');
    expect(s.checks() - before).toBe(21);
  });

  it('checks older fields past the twenty-first match and before projecting earlier values', () => {
    const s = scene();
    s.add('private');
    for (let i=0; i<25; i++) s.add();
    expect(JSON.parse(s.reader.changes(s.marker)).reason).toBe('history-not-authorized');
    const large = scene();
    large.add('category', 'x'.repeat(8193));
    large.add('private');
    expect(JSON.parse(large.reader.changes(large.marker)).reason).toBe('history-not-authorized');

    const interval = scene();
    interval.add('category', [1, 2], { kind: 'interval' });
    interval.add('private');
    expect(JSON.parse(interval.reader.changes(interval.marker)).reason).toBe('history-not-authorized');
  });

  it('cannot identify overflow from a suffix, even when all visible fields pass', () => {
    const outputs: string[] = [];
    for (const oldestField of ['private','category']) {
      for (const selectedSuffix of [false,true]) {
        const s=scene();s.add(oldestField);
        for (let i=0;i<256;i++) {
          if (selectedSuffix) s.add();
          else s.add('__annotation__','note',{viewId:'annotation:user'});
        }
        outputs.push(s.reader.changes(s.marker));
        expect(s.checks()).toBe(selectedSuffix ? 256 : 0);
      }
    }
    const denied=scene();denied.add('private');
    expect(outputs).toEqual(Array(4).fill(denied.reader.changes(denied.marker)));
  });

  it('uses the same refusal when an address cannot be checked within the identifier bound', () => {
    const denied = scene();
    denied.add('private');
    const expected = denied.reader.changes(denied.marker);
    for (const overrides of [{ viewId: 'v'.repeat(129) }, { parent: 'p'.repeat(129) }]) {
      const s = scene();
      s.add('private', 'hidden', overrides);
      expect(s.reader.changes(s.marker)).toBe(expected);
    }
  });

  it('reports an authorized overflow when the 256th lookup reaches the exact marker', () => {
    const s=scene(); s.add('private');
    const from=JSON.parse(s.reader.rebaseline()).baseline;
    for (let i=0;i<256;i++) s.add();
    expect(JSON.parse(s.reader.changes(from)).reason).toBe('entry-limit');
    expect(s.checks()).toBe(256);
    expect(JSON.parse(s.reader.changes()).reason).toBe('history-not-authorized');
  });

  it('rechecks current authority before returning an overflow', () => {
    const s=scene();for(let i=0;i<21;i++)s.add();s.revokeOnCheck();
    expect(JSON.parse(s.reader.changes(s.marker))).toMatchObject({reason:'history-not-authorized',rebaselineAvailable:false});
  });

  it('advertises a reset exactly when the current registration can take one', () => {
    for (const end of ['dispose','revoke','invalid cursor']) {
      const s=scene();
      if (end==='dispose') s.reader.dispose();
      else if (end==='revoke') s.revoke();
      else s.invalidCursor();
      for (const body of [s.reader.changes(), s.reader.changes('invalid'), s.reader.rebaseline()]) {
        expect(JSON.parse(body)).toMatchObject({status:'unavailable',rebaselineAvailable:false});
      }
    }
    const s=scene();
    expect(JSON.parse(s.reader.changes('invalid')).rebaselineAvailable).toBe(true);
    expect(JSON.parse(s.reader.rebaseline()).status).toBe('rebaselined');
  });

  it('keeps direct record lookup off the shipped log class and its entry module', () => {
    expectTypeOf<'recordById' extends keyof CauseSelectionSession ? true : false>().toEqualTypeOf<false>();
    expect('recordById' in new CauseSelectionSession()).toBe(false);
    expect('recordById' in logEntry).toBe(false);
  });
});
