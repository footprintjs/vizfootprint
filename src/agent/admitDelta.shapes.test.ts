/** Case n of the table in `admitDelta.test.ts`: replies that are not shaped as an ordinary port serves them. */
import { describe, it, expect } from 'vitest';
import { applySurfaceDelta } from './index.js';
import { auditWalk, basisOf, here, refusedWith, text } from './admitDelta.coverage.helpers.js';

describe('the ordinary door: only an ordinary port’s reply', () => {
  it('n · a reply whose `omitted`, `since.requested` or `basis` is not what an ordinary port serves is refused, naming the field', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const whole = await here(port);
    const rows = delta['omitted'] as unknown[];
    for (const omitted of ['views', [...rows, 'views'], [...rows, { part: 7, reason: 'unchanged-since' }], [...rows, { part: 'views' }], [...rows, null]]) {
      refusedWith(applySurfaceDelta(b, { ...delta, omitted }), 'The reply’s `omitted` is not', 'Ask again with no arguments');
      refusedWith(applySurfaceDelta(b, { ...whole, omitted }), 'The reply’s `omitted` is not');
    }
    refusedWith(applySurfaceDelta(b, { ...delta, since: { served: 'delta' } }), 'The reply’s `since.requested` is not');
    const { session: _session, ...noSession } = basisOf(delta);
    const { revision: _revision, ...noRevision } = basisOf(delta);
    for (const basis of [undefined, noSession, noRevision]) {
      refusedWith(applySurfaceDelta(b, { ...delta, basis }), 'The reply’s `basis` is not');
    }
    // a reason no ordinary port gives is a part whose value is not known, like `not-asked`
    refusedWith(applySurfaceDelta(b, { ...delta, omitted: [...rows, { part: 'views', reason: 'over-budget' }] }), 'views (over-budget)');
    // `unchanged-since` on a reply that is not a delta has nothing to be unchanged since
    refusedWith(applySurfaceDelta(b, { ...whole, omitted: [{ part: 'views', reason: 'unchanged-since' }] }), 'views (unchanged-since)');
    // an empty list omits nothing
    expect(applySurfaceDelta(b, { ...whole, omitted: [] })).toEqual({ ok: true, answer: whole });
    expect(text(applySurfaceDelta(whole, { ...whole, since: 'not a disclosure' }))).toBe(text({ ok: true, answer: whole }));
  });
});
