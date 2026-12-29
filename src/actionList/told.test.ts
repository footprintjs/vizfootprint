import { expect, it } from 'vitest';
import { toldOf } from './told.js';

it('says of a no whether something was done all the same', () => {
  const [no, part, cleared] = [{ ok: false, reason: 'GONE' }, { ok: false, landed: ['s1'] }, { ok: false, cleared: ['s1'], landed: [] }];
  expect(toldOf({ ok: true, landed: ['s1'] })).toEqual({ changes: {}, say: { ok: true, landed: ['s1'] } });
  expect(toldOf(no)).toEqual({ refused: 'GONE', say: no });
  expect([toldOf(part), toldOf(cleared)]).toEqual([part, cleared].map((say) => ({ changes: {}, failed: 'Only a part of it was done.', say })));
});

it('says one word for the reason, also where it stands on the gap or nowhere', () => {
  const refusedOf = (more: object) => toldOf({ ok: false, ...more }).refused;
  expect([refusedOf({ gap: { code: 'needs-column', detail: 'no column "patient"' } }), refusedOf({}), refusedOf({ reason: '' }), refusedOf({ reason: 7 })]).toEqual(['needs-column', 'refused', 'refused', 'refused']);
});
