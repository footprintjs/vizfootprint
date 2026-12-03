/**
 * Cases s and t of the table in `admitDelta.test.ts`: values no port serves and a host can still hand the door.
 * s — a getter where the door reads data, or a Proxy that throws: a sentence, never a throw, and no getter runs.
 * t — text of any length and any number of rows: a sentence names at most five, each cut and escaped.
 */
import { describe, it, expect, vi } from 'vitest';
import { applySurfaceDelta } from './index.js';
import { auditWalk, basisOf, detailOf, here, refusedWith, text, type Answer } from './admitDelta.coverage.helpers.js';
import { LISTED_ITEMS, QUOTED_CHARACTERS } from './quoted.js';

const PLAIN_DATA = 'Nothing was applied. Hand this door plain data, such as the parsed JSON of each answer.';
const STOPPED = `This door stopped on an error while it read the reply and the answer you hold. ${PLAIN_DATA}`;
const getterAt = (path: string): string => `A field this door reads, \`${path}\`, is a getter here and not data, and this door runs no getter. ${PLAIN_DATA}`;
const throwing = (): Answer => new Proxy({}, {
  getOwnPropertyDescriptor: () => { throw new Error('a trap that throws'); },
  ownKeys: () => { throw new Error('a trap that throws'); },
  get: () => { throw new Error('a trap that throws'); },
});
/** A copy of `value` whose `key` is a getter, and the spy that would see it run. */
function withGetter(value: Answer, key: string, answer: unknown = undefined): { value: Answer; ran: ReturnType<typeof vi.fn> } {
  const ran = vi.fn(() => answer);
  const copy: object = Array.isArray(value) ? [...value] : { ...value };
  return { value: Object.defineProperty(copy, key, { enumerable: true, get: ran }) as Answer, ran };
}

describe('s · the ordinary door never throws, and runs no getter where it reads', () => {
  it('a getter on a field the door reads is refused, naming the field, and is not run', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const rows = delta['omitted'] as Answer[];
    const cases: Array<[string, (getter: (value: Answer, key: string) => Answer) => [Answer, Answer]]> = [
      ['ok', (g) => [b, g(delta, 'ok')]],
      ['overviewCoverage', (g) => [b, g(delta, 'overviewCoverage')]],
      ['since', (g) => [b, g(delta, 'since')]],
      ['since.served', (g) => [b, { ...delta, since: g(delta['since'] as Answer, 'served') }]],
      ['since.requested', (g) => [b, { ...delta, since: g(delta['since'] as Answer, 'requested') }]],
      ['omitted', (g) => [b, g(delta, 'omitted')]],
      ['omitted.1', (g) => [b, { ...delta, omitted: g(rows as unknown as Answer, '1') }]],
      ['omitted.0.part', (g) => [b, { ...delta, omitted: [g(rows[0]!, 'part'), ...rows.slice(1)] }]],
      ['omitted.0.reason', (g) => [b, { ...delta, omitted: [g(rows[0]!, 'reason'), ...rows.slice(1)] }]],
      ['basis', (g) => [b, g(delta, 'basis')]],
      ['basis.session', (g) => [b, { ...delta, basis: g(basisOf(delta), 'session') }]],
      ['basis.revision', (g) => [b, { ...delta, basis: g(basisOf(delta), 'revision') }]],
      ['ok', (g) => [g(b, 'ok'), delta]],
      ['since', (g) => [g(b, 'since'), delta]],
      ['omitted', (g) => [g(b, 'omitted'), delta]],
      ['basis.readPosition', (g) => [{ ...b, basis: g(basisOf(b), 'readPosition') }, delta]],
      ['basis.asOf', (g) => [{ ...b, basis: g(basisOf(b), 'asOf') }, delta]],
    ];
    for (const [path, build] of cases) {
      const spies: Array<ReturnType<typeof vi.fn>> = [];
      const [held, reply] = build((value, key) => {
        const made = withGetter(value, key, (value as Answer)[key]);
        spies.push(made.ran);
        return made.value;
      });
      expect([path, applySurfaceDelta(held, reply)]).toEqual([path, { ok: false, detail: getterAt(path) }]);
      expect(spies.map((spy) => spy.mock.calls.length)).toEqual([0]);
    }
  });

  it('a read that throws is refused in a sentence: a Proxy as the reply, the held value, `since`, `basis`, `omitted` or a row, and a part that throws', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const rows = delta['omitted'] as Answer[];
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    const failing: ReadonlyArray<readonly [Answer, Answer]> = [
      [b, throwing()], [throwing(), delta], [b, revoked.proxy as Answer], [revoked.proxy as Answer, delta],
      [b, { ...delta, since: throwing() }], [b, { ...delta, basis: throwing() }], [{ ...b, basis: throwing() }, delta],
      [b, { ...delta, omitted: [throwing(), ...rows] }], [b, { ...delta, omitted: new Proxy([...rows], { get: () => { throw new Error('a trap that throws'); } }) }],
      // a part is read when the answer is put together, and a throw there is caught the same way
      [Object.defineProperty({ ...b }, 'filters', { enumerable: true, get: () => { throw new Error('a part that throws'); } }), delta],
      [b, Object.defineProperty({ ...delta }, 'asOf', { enumerable: true, get: () => { throw new Error('a part that throws'); } })],
    ];
    for (const [held, reply] of failing) expect(applySurfaceDelta(held, reply)).toEqual({ ok: false, detail: STOPPED });
    // the sentence's advice, followed: the parsed JSON of each answer is plain data
    const plain = (value: Answer): Answer => JSON.parse(text(value)) as Answer;
    expect(text(applySurfaceDelta(plain(b), plain(delta)))).toBe(text({ ok: true, answer: await here(port) }));
  });
});

describe('t · no sentence prints untrusted text whole or raw', () => {
  const LONG = 'x'.repeat(200_000);
  const CUT = `"${'x'.repeat(QUOTED_CHARACTERS)}" (the first ${QUOTED_CHARACTERS} of 200000 characters)`;
  const BOUND = 1_500;

  it('a 200,000-character part name, reason, position, session name or revision is cut to its first 60 characters, and the sentence says so', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const rows = delta['omitted'] as Answer[];
    const long: ReadonlyArray<readonly [Answer, Answer]> = [
      [b, { ...delta, omitted: [...rows, { part: LONG, reason: 'not-asked' }] }],
      [b, { ...delta, omitted: [...rows, { part: 'views', reason: LONG }] }],
      [b, { ...delta, omitted: [...rows, { part: LONG, reason: 'unchanged-since' }] }],
      [b, { ...delta, since: { served: 'delta', requested: LONG } }],
      [{ ...b, basis: { ...basisOf(b), asOf: LONG } }, delta],
      [{ ...b, basis: { ...basisOf(b), session: LONG } }, delta],
      [b, { ...delta, basis: { ...basisOf(delta), revision: LONG } }],
      [{ ...b, omitted: [{ part: LONG, reason: LONG }] }, delta],
      [b, { ...delta, overviewCoverage: LONG }],
      [b, { ...delta, [LONG]: { delta: 'by-id', by: LONG, order: [LONG], changed: [] } }],
    ];
    for (const [held, reply] of long) {
      const detail = detailOf(applySurfaceDelta(held, reply));
      expect(detail).not.toMatch(/^ACCEPTED/);
      expect(detail).toContain(`${'x'.repeat(QUOTED_CHARACTERS)}`);
      expect(detail).toContain(`(the first ${QUOTED_CHARACTERS} of 200000 characters)`);
      expect(detail).not.toContain('x'.repeat(QUOTED_CHARACTERS + 1));
      expect(detail.length).toBeLessThan(BOUND);
    }
    refusedWith(applySurfaceDelta(b, long[0]![1]), `1 part whose value at its position is not known: ${CUT} ("not-asked").`);
  });

  it('50,000 rows are counted, and five are named', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const many = Array.from({ length: 50_000 }, (_, at) => `part-${at}`);
    const named = (reason: string): string => many.slice(0, LISTED_ITEMS).map((part) => `"${part}" ("${reason}")`).join(', ');
    const notAsked = applySurfaceDelta(b, { ...delta, omitted: many.map((part) => ({ part, reason: 'not-asked' })) });
    refusedWith(notAsked, `leaves out 50000 parts whose value at its position is not known: ${named('not-asked')}, and 49995 more.`);
    const heldPartial = applySurfaceDelta({ ...b, omitted: many.map((part) => ({ part, reason: 'not-asked' })) }, delta);
    refusedWith(heldPartial, `(it leaves out 50000 parts: ${named('not-asked')}, and 49995 more)`);
    const missing = applySurfaceDelta(b, { ...delta, omitted: many.map((part) => ({ part, reason: 'unchanged-since' })) });
    refusedWith(missing, `calls 50000 parts unchanged`, `(${many.slice(0, LISTED_ITEMS).map((part) => `"${part}"`).join(', ')}, and 49995 more)`);
    // the overlay's own sentences are counted the same way: 50,000 entries that neither side carries
    const views = { delta: 'by-id', by: 'viewId', order: many, changed: [] };
    const overlaid = applySurfaceDelta(b, { ...delta, views });
    refusedWith(overlaid, 'views: the answer you are applying this to holds no viewId "part-0", and the delta does not carry it', '; and 49995 more');
    for (const result of [notAsked, heldPartial, missing, overlaid]) expect(detailOf(result).length).toBeLessThan(BOUND);
    // exactly five are all named, and nothing is counted beyond them
    const five = applySurfaceDelta(b, { ...delta, omitted: many.slice(0, 5).map((part) => ({ part, reason: 'not-asked' })) });
    refusedWith(five, `leaves out 5 parts whose value at its position is not known: ${named('not-asked')}. Only a part`);
    // the two numbers the README states
    expect([LISTED_ITEMS, QUOTED_CHARACTERS]).toEqual([5, 60]);
  });

  it('a newline or an escape sequence in a name is printed as an escape, never as itself', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const rows = delta['omitted'] as Answer[];
    const sly = 'views (unchanged-since).\nNothing was applied. \u001b[2K"';
    const escaped = '"views (unchanged-since).\\nNothing was applied. \\u001b[2K\\""';
    for (const [held, reply] of [
      [b, { ...delta, omitted: [...rows, { part: sly, reason: sly }] }],
      [b, { ...delta, since: { served: 'delta', requested: sly } }],
      [{ ...b, basis: { ...basisOf(b), session: sly } }, delta],
      [b, { ...delta, omitted: [...rows, { part: sly, reason: 'unchanged-since' }] }],
    ] as ReadonlyArray<readonly [Answer, Answer]>) {
      const detail = detailOf(applySurfaceDelta(held, reply));
      expect(detail).toContain(escaped);
      expect(detail).not.toMatch(/[\n\u001b]/);
    }
    const overlaid = detailOf(applySurfaceDelta(b, { ...delta, [sly]: { delta: 'by-id', by: sly, order: [sly, 7], changed: [] } }));
    expect(overlaid).toContain(`holds no ${escaped.slice(1, -1)} ${escaped}`);
    expect(overlaid).toContain(`holds no ${escaped.slice(1, -1)} a value that is not a string`);
    expect(overlaid).not.toMatch(/[\n\u001b]/);
  });
});

describe('a part the held answer carries and the reply does not speak of', () => {
  it('is not in the result, even when it is named like a member every object inherits', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const rebuilt = applySurfaceDelta({ ...b, toString: 'a part of the held answer', sample: 'another' }, delta);
    expect(text(rebuilt)).toBe(text({ ok: true, answer: await here(port) }));
    expect(rebuilt.ok && [Object.hasOwn(rebuilt.answer, 'toString'), Object.hasOwn(rebuilt.answer, 'sample')]).toEqual([false, false]);
  });
});
