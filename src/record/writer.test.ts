import { stateAt } from 'foottrace';
import { describe, expect, it } from 'vitest';
import { SessionRecordError, type StartEntry } from './types.js';
import { RecordWriter } from './writer.js';

const axis = (field: string): StartEntry => ({ kind: 'encoding', viewId: 'bars', channel: 'x', field });
const START = new Map([['encoding:bars:x', axis('day')]]);
const step = { id: 'reencode#1', verb: 'reencode', name: 'field-cups', reads: [], marks: new Set<never>(), changes: [] };

describe('the writer of a record', () => {
  it('writes one entry for a step, with what it used beside what it changed', () => {
    const writer = new RecordWriter(START);
    writer.step({ ...step, reads: ['column:sales:twice', 'table:sales'], changes: [['encoding:bars:x', axis('twice')], ['selection:bars', undefined]] });
    const { commitLog, initialState } = writer.record;
    expect(commitLog).toMatchObject([{ idx: 0, stage: 'field-cups', stageId: 'reencode', runtimeStageId: 'reencode#1' }]);
    expect(commitLog[0]!.trace[0]).toMatchObject({ path: 'encoding:bars:x', verb: 'set', readKeys: ['column:sales:twice', 'table:sales'] });
    expect(commitLog[0]!.untrackedSources).toBeUndefined();
    expect(initialState).toEqual({ 'encoding:bars:x': axis('day') });
    expect(stateAt(writer.record, 0).state).toEqual({ 'encoding:bars:x': axis('twice') });
  });

  it('writes an entry also for a step that changes nothing, and marks one whose keys may not be all', () => {
    const writer = new RecordWriter(new Map());
    writer.step({ ...step, marks: new Set(['silent', 'args'] as const) });
    expect(writer.record.commitLog).toMatchObject([{ runtimeStageId: 'reencode#1', trace: [] }]);
    expect(new Set(writer.record.commitLog[0]!.untrackedSources)).toEqual(new Set(['silent', 'args']));
  });

  it('refuses a key that foottrace could not find again', () => {
    const words = new SessionRecordError('the name behind "selection:a\\u001fb" holds a character (U+001F) that a record cannot carry in a key');
    expect(() => new RecordWriter(new Map([['selection:a\u001fb', axis('day')]]))).toThrow(words);
    expect(() => new RecordWriter(START).step({ ...step, changes: [['selection:a\u001fb', axis('day')]] })).toThrow(words);
  });
});
