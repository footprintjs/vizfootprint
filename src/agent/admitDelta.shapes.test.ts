/** Case n of the table in `admitDelta.test.ts`: replies whose `omitted`, `since` or `basis` is not what the door reads. */
import { describe, it, expect } from 'vitest';
import { applySurfaceDelta } from './index.js';
import { auditWalk, basisOf, here, refusedWith, text } from './admitDelta.coverage.helpers.js';

describe('the ordinary door: the reply’s own shape', () => {
  it('n · a reply whose `omitted`, `since.requested` or `basis` is not what the door reads is refused, naming the field', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const whole = await here(port);
    const rows = delta['omitted'] as unknown[];
    const holed = [...rows];
    holed.length = rows.length + 100_000;
    for (const omitted of ['views', undefined, [...rows, 'views'], [...rows, { part: 7, reason: 'unchanged-since' }], [...rows, { part: 'views' }], [...rows, null], holed]) {
      refusedWith(applySurfaceDelta(b, { ...delta, omitted }), 'The reply’s `omitted` is not', 'Ask again with no arguments');
      refusedWith(applySurfaceDelta(b, { ...whole, omitted }), 'The reply’s `omitted` is not');
    }
    // the first entry that is not a row ends the read: the door touches the list a few times per row, whatever its length says
    let touches = 0;
    const touch = <T>(answer: T): T => { touches += 1; return answer; };
    const counted = new Proxy(holed, {
      get: (list, key, self) => touch(Reflect.get(list, key, self) as unknown),
      has: (list, key) => touch(Reflect.has(list, key)),
      getOwnPropertyDescriptor: (list, key) => touch(Reflect.getOwnPropertyDescriptor(list, key)),
    });
    refusedWith(applySurfaceDelta(b, { ...delta, omitted: counted }), 'The reply’s `omitted` is not');
    expect(touches).toBeLessThan(4 * (rows.length + 2));
    refusedWith(applySurfaceDelta(b, { ...delta, since: { served: 'delta' } }), 'The reply’s `since.requested` is not');
    const { session: _session, ...noSession } = basisOf(delta);
    const { revision: _revision, ...noRevision } = basisOf(delta);
    for (const basis of [undefined, noSession, noRevision]) {
      refusedWith(applySurfaceDelta(b, { ...delta, basis }), 'The reply’s `basis` is not');
    }
    // any reason but `unchanged-since` is a part whose value is not known, like `not-asked`
    refusedWith(applySurfaceDelta(b, { ...delta, omitted: [...rows, { part: 'views', reason: 'over-budget' }] }), '"views" ("over-budget")');
    // `unchanged-since` on a reply that is not a delta has nothing to be unchanged since
    refusedWith(applySurfaceDelta(b, { ...whole, omitted: [{ part: 'views', reason: 'unchanged-since' }] }), '"views" ("unchanged-since")');
    // an empty list omits nothing
    expect(applySurfaceDelta(b, { ...whole, omitted: [] })).toEqual({ ok: true, answer: whole });
    expect(text(applySurfaceDelta(whole, { ...whole, since: 'not a disclosure' }))).toBe(text({ ok: true, answer: whole }));
  });
});
