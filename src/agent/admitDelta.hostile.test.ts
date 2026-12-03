/**
 * Cases s and t of the table in `admitDelta.test.ts`: values no port serves and a host can still hand the door.
 * s — a getter where the door reads data, or a Proxy that throws (whatever it throws): a sentence, never a throw, and no getter runs.
 *     Naming the held answer reads every part of it: a part that is a getter is run, and one that throws, a value that
 *     is not plain data (a function, a `Map`, a cycle: 4.0's canonical text refuses them), or an answer nested too deep
 *     to walk, is a sentence too.
 * t — text of any length and any number of rows: a sentence names at most five, each cut, with its control characters escaped.
 */
import { describe, it, expect, vi } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { act, auditWalk, basisOf, detailOf, here, refusedWith, text, BAND, PICK, type Answer } from './admitDelta.coverage.helpers.js';
import { LISTED_ITEMS, QUOTED_CHARACTERS, quoted, unquoted } from './quoted.js';

const PLAIN_DATA = 'Nothing was applied. Hand this door plain data, such as the parsed JSON of each answer.';
const STOPPED = 'This door stopped on an error while it read the reply and the answer you hold: a read that threw, a value that is not plain data ' +
  `(such as a function or a \`Map\`), or data nested too deep to walk. ${PLAIN_DATA}`;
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
      ['since.madeFrom', (g) => [b, { ...delta, since: g(delta['since'] as Answer, 'madeFrom') }]],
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

  it('a thrown value is never asked what it is: a revoked Proxy, a Proxy with a trap, `null` or a number, thrown from a trap or from a part, gets the same sentence', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    const trapped = new Proxy({}, { getPrototypeOf: () => { throw new Error('escaped the door'); } });
    for (const thrown of [revoked.proxy, trapped, null, undefined, 7, 'text'] as readonly unknown[]) {
      const trap = (): Answer => new Proxy({}, { getOwnPropertyDescriptor: () => { throw thrown; } });
      const part = (value: Answer, key: string): Answer =>
        Object.defineProperty({ ...value }, key, { enumerable: true, get: () => { throw thrown; } }) as Answer;
      const pairs: ReadonlyArray<readonly [Answer, Answer]> = [[b, trap()], [trap(), delta], [b, part(delta, 'views')], [part(b, 'filters'), delta]];
      for (const [held, reply] of pairs) expect(applySurfaceDelta(held, reply)).toEqual({ ok: false, detail: STOPPED });
    }
  });

  it('a field the reply only inherits is not read: the door reads own data, so such a reply is not an answer', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    refusedWith(applySurfaceDelta(b, Object.create(delta) as Answer), 'The reply is not an answer', 'Nothing was applied.');
    refusedWith(applySurfaceDelta(Object.create(b) as Answer, delta), 'Nothing was applied.');
  });

  it('plain objects nested too deep to walk are refused in that sentence, which names the case', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    let deep: unknown = 'the bottom';
    for (let level = 0; level < 20_000; level += 1) deep = { inner: deep };
    for (const part of ['views', 'filters', 'a part the held answer lacks']) {
      const result = applySurfaceDelta(b, { ...delta, [part]: deep });
      expect([part, result.ok, detailOf(result).slice(0, STOPPED.length)]).toEqual([part, false, STOPPED]);
    }
  });
});

describe('s · the name check: `since.madeFrom` and the held answer it reads whole', () => {
  it('`since.madeFrom` that is a number, an object or 2,000,000 characters is not a name: refused in a short sentence', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const since = delta['since'] as Answer;
    const long = `a-${'7'.repeat(2_000_000)}`;
    for (const [madeFrom, printed] of [
      [7, 'a value that is not a string'], [{ toString: () => since['madeFrom'] }, 'a value that is not a string'], [[since['madeFrom']], 'a value that is not a string'],
      [long, `"${long.slice(0, QUOTED_CHARACTERS)}" (the first ${QUOTED_CHARACTERS} of 2000002 characters)`],
    ] as ReadonlyArray<readonly [unknown, string]>) {
      const result = applySurfaceDelta(b, { ...delta, since: { ...since, madeFrom } });
      refusedWith(result, `its \`since.madeFrom\` is ${printed}: not the name of the answer it was made from`, 'Nothing was applied. Ask again with no arguments');
      expect(detailOf(result).length).toBeLessThan(500);
    }
  });

  it('a part of the held answer that is a getter is run to name the answer and again to build it', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    expect(delta['omitted']).toContainEqual({ part: 'filters', reason: 'unchanged-since' });
    const honest = withGetter(b, 'filters', b['filters']);
    expect(text(applySurfaceDelta(honest.value, delta))).toBe(text({ ok: true, answer: await here(port) }));
    expect(honest.ran.mock.calls.length).toBe(2);
    // a live value that answers the first read one way and the next another way is named as one answer and built as
    // another: the README's "Hand the door plain data" is about this, and parsed JSON cannot do it
    let reads = 0;
    const live = Object.defineProperty({ ...b }, 'filters', { enumerable: true, get: () => ((reads += 1) === 1 ? b['filters'] : 'what it said the second time') }) as Answer;
    expect(applySurfaceDelta(live, delta)).toMatchObject({ ok: true, answer: { filters: 'what it said the second time' } });
  });

  it('a held answer nested 20,000 deep, in objects or in lists, cannot be named: the sentence says so, and nothing is thrown', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    let objects: unknown = 'the bottom';
    let lists: unknown = 'the bottom';
    for (let level = 0; level < 20_000; level += 1) [objects, lists] = [{ inner: objects }, [lists]];
    for (const [part, deep] of [['filters', objects], ['filters', lists], ['a part the reply does not speak of', objects], ['a part the reply does not speak of', lists]] as const) {
      expect(applySurfaceDelta({ ...b, [part]: deep }, delta)).toEqual({ ok: false, detail: STOPPED });
    }
    // the same values at a depth that can be walked are named, and are another answer
    refusedWith(applySurfaceDelta({ ...b, filters: { inner: { inner: 'the bottom' } } }, delta), 'its content gives another name');
  });

  it('a held answer holding a value that is not plain data (a function, a `Map`, a cycle) cannot be named: the same sentence, at both forms', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const cycle: Answer = { inner: 'the bottom' };
    cycle['self'] = cycle;
    // 3.x named a function as "[function f]" and a Map as {}, so such an answer had a name; the canonical text refuses them
    for (const value of [function f() { return 1; }, new Map([['k', 1]]), cycle, 1n, Symbol('s')]) {
      expect(applySurfaceDelta({ ...b, filters: value }, delta)).toEqual({ ok: false, detail: STOPPED });
    }
    // the advice, followed: the parsed JSON of the answer is plain data and is admitted
    expect(text(applySurfaceDelta(JSON.parse(text(b)) as Answer, delta))).toBe(text({ ok: true, answer: await here(port) }));
  });

  it('the budgeted form does not throw on such a held answer either: it answers in the same sentence', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
    const port = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    await act(port, 'viz.dispatch', PICK);
    const served = await here(port);
    await act(port, 'viz.dispatch', BAND);
    const delta = await here(port, { since: basisOf(served)['readPosition'] as string });
    expect(delta['since']).toMatchObject({ served: 'delta' });
    const budgeted = { budgetedOverview: true } as const;
    let objects: unknown = 'the bottom';
    let lists: unknown = 'the bottom';
    for (let level = 0; level < 20_000; level += 1) [objects, lists] = [{ inner: objects }, [lists]];
    for (const deep of [objects, lists]) {
      expect(applySurfaceDelta({ ...served, filters: deep }, delta, budgeted)).toEqual({ ok: false, detail: STOPPED });
    }
    for (const value of [function f() { return 1; }, new Map([['k', 1]])]) {
      expect(applySurfaceDelta({ ...served, filters: value }, delta, budgeted)).toEqual({ ok: false, detail: STOPPED });
    }
    // a part that throws when it is read
    const thrower = Object.defineProperty({ ...served }, 'filters', { enumerable: true, get: () => { throw new Error('a part that throws'); } }) as Answer;
    expect(applySurfaceDelta(thrower, delta, budgeted)).toEqual({ ok: false, detail: STOPPED });
    // the answer as it was served is admitted by the same call
    expect(applySurfaceDelta(served, delta, budgeted)).toMatchObject({ ok: true });
  });
});

describe('t · no sentence prints untrusted text whole, or a control character of it as itself', () => {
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
      [b, { ...delta, since: { ...(delta['since'] as Answer), requested: LONG } }],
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
      [b, { ...delta, since: { ...(delta['since'] as Answer), requested: sly } }],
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

  it('a control, format or separator character that JSON leaves alone is printed as an escape too, and every other character as it is', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const rows = delta['omitted'] as Answer[];
    const ESCAPED: ReadonlyArray<readonly [string, string]> = [
      ['\u007f', '\\u007f'], ['\u0085', '\\u0085'], ['\u009b', '\\u009b'], ['\u00ad', '\\u00ad'], ['\u200b', '\\u200b'],
      ['\u202e', '\\u202e'], ['\u2028', '\\u2028'], ['\u2029', '\\u2029'], ['\u2066', '\\u2066'], ['\ufeff', '\\ufeff'],
      ['\u{e0001}', '\\udb40\\udc01'],
    ];
    for (const [character, escape] of ESCAPED) {
      const part = `a${character}b`;
      const detail = detailOf(applySurfaceDelta(b, { ...delta, omitted: [...rows, { part, reason: 'not-asked' }] }));
      expect([escape, detail.includes(`"a${escape}b"`), detail.includes(character)]).toEqual([escape, true, false]);
      // what is printed is still the JSON of the name
      expect(JSON.parse(quoted(part))).toBe(part);
    }
    // the cut note is said for more than 60 units and not for exactly 60, quoted or not
    const [sixty, more] = ['x'.repeat(QUOTED_CHARACTERS), 'x'.repeat(QUOTED_CHARACTERS + 1)];
    expect([quoted(sixty), unquoted(sixty)]).toEqual([`"${sixty}"`, sixty]);
    expect([quoted(more), unquoted(more)]).toEqual([`"${sixty}" (the first 60 of 61 characters)`, `${sixty} (the first 60 of 61 characters)`]);
    const printed = 'é 日本 😀 \u0301';
    expect(quoted(printed)).toBe(`"${printed}"`);
    expect(quoted('a\\\u202eb')).toBe('"a\\\\\\u202eb"');
    // every such character of a name, not only the first
    expect(quoted('a\u202eb\u200bc\u202e')).toBe('"a\\u202eb\\u200bc\\u202e"');
  });
});
