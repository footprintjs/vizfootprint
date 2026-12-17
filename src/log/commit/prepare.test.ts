import { it, expect } from 'vitest';
import { CauseSelectionSession, replayLog, serializeLog, type CommitInput } from '../log.js';

it('a failed version stamp leaves the ID available for retry and replay', () => {
  const session = new CauseSelectionSession();
  const input: CommitInput = {
    id: 'click', parent: null, viewId: 'table', actorMeta: { actor: 'user' },
    cause: { requestedBy: 'user', computedBy: 'user', intent: 'select' },
    kind: 'point', field: 'region', value: 'east',
  };
  session.stampData = () => { throw new Error('unknown version'); };
  expect(() => session.commit(input)).toThrow('unknown version');
  expect(session.records).toHaveLength(0);
  session.stampData = () => ({ sales: 'v2' });
  session.commit(input);
  expect(replayLog(serializeLog(session.records)).records[0]?.data).toEqual({ sales: 'v2' });
});
