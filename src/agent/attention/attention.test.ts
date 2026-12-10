/**
 * `attention` on `viz.whats_here`: where the person's pointer is now, read from the host at each answer.
 *
 *  - Off: the menu keeps its digest, and no answer carries the key. On: the menu's digest is pinned, alone and
 *    beside `meanings` and the gesture tools; an answer is the answer without the option plus the one key.
 *  - The part: nothing hovered (also `hover: null`), three ids, twenty-five, the read bound, the same id twice, an id
 *    too long to list (a table, and a generated list against an oracle written here); rows hovered only in part,
 *    counted under `partly` and in words past the bound; a name the answer holds but hides is read.
 *  - Left out, in words: a reader that throws, an answer that is not the shape, a table the session does not hold.
 *    The call never fails.
 *  - Read as data: a getter never runs; every hook of a Proxy is counted (`get`, `has` and `apply` zero times, its
 *    prototype, keys and descriptors a pinned number of times), and each of those three throwing at each level
 *    leaves the part out.
 *  - Read at each call, never kept: once per answer, again at the next, not for a refusal or an acts page; nothing
 *    in the record, the gaps, the ledger, the paths, the journal or the ordered journal after ten calls.
 *  - `since`: the delta carries the fresh part, names its base as before, and the door rebuilds from it. A rebuilt
 *    answer never carries the held pointer: both doors, the same held pointer and the same three deltas.
 *  - A byte budget: carried when it fits, the short note when only that fits, nothing when neither does; a real
 *    budgeted delta whose pointer did not fit rebuilds an answer with no pointer.
 *
 * Made-up content only.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import { applySurfaceDelta, buildDashboard, vizAsTools, vizToolDescriptors } from '../index.js';
import type { VizAttention, VizAttentionReader, VizGestureTool, VizToolResult } from '../index.js';
import { ATTENTION_ID_CHARACTERS, ATTENTION_IDS_LISTED, ATTENTION_READ_LIMIT } from '../index.js';
import { openHistoryReader, openOrderedHistory, type InteractionSession } from '../../session/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { answerName } from '../answerName.js';
import { WHATS_HERE_MEANINGS_SENTENCE } from '../declaredActs/descriptions.js';
import { WHATS_HERE_ATTENTION_SENTENCE } from './description.js';
import { attentionOn } from './answer.js';
import { readAttention } from './read.js';

type Answer = Record<string, unknown>;
const MENU_DIGEST = '521b50650d1ccd94d5ae0a379e9ce422d4cf2a4e6ba82da2ea9f59b3ef67278e';
const GESTURES: VizGestureTool[] = ['step', 'clear_all', 'rows', 'open', 'hover'];
const digest = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value));
const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const TABLE = 'data';
const ids = (count: number, from = 0): string[] => Array.from({ length: count }, (_, i) => `d${from + i}`);
/** A reader answering `list` (a bigint is read as plain data too, past the type, which names text and numbers). */
const hovering = (list: readonly (string | number | bigint)[], table = TABLE): VizAttentionReader => () => ({ hover: { table, ids: list as readonly (string | number)[] } });
/** A reader that answers `value`, whatever its type: the answers a host should not give. */
const answering = (value: unknown): VizAttentionReader => (() => value) as VizAttentionReader;
const without = ({ attention: _attention, ...rest }: Answer): Answer => rest;
const FORMAL = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
const NOTES = {
  threw: { unread: 'reader-threw', note: 'The reader the host gave for attention threw, so the pointer was not read.' },
  malformed: { unread: 'malformed', note: 'The reader the host gave for attention did not answer { hover?: { table, ids, partly? } } as plain data with ids of text, bigints or numbers no further than 9007199254740991 from zero, so the pointer was not read.' },
  table: { unread: 'unknown-table', note: 'The reader the host gave for attention named a table this session does not hold, so the pointer was not read.' },
  budget: { unread: 'over-budget', note: 'What the pointer is on did not fit the byte budget of this reply.' },
};

/** One whole answer of a port whose host answers `reader`. */
async function partFor(reader: VizAttentionReader): Promise<unknown> {
  const answer = await vizAsTools(fresh(), { attention: reader }).call('viz.whats_here');
  expect(answer['ok']).toBe(true);
  return answer['attention'];
}

describe('without the option nothing changes', () => {
  it('the menu keeps its digest, and `attention: undefined` is no option', () => {
    expect(digest(vizAsTools(fresh()).tools())).toBe(MENU_DIGEST);
    expect(digest(vizAsTools(fresh(), { attention: undefined }).tools())).toBe(MENU_DIGEST);
    expect(digest(vizToolDescriptors({ attention: false }))).toBe(MENU_DIGEST);
    expect(digest(vizToolDescriptors())).toBe(MENU_DIGEST);
  });

  it('no answer carries `attention`: whole, narrowed by `of`, a `since` delta, a refusal', async () => {
    const session = fresh();
    const port = vizAsTools(session, { attention: undefined });
    const first = await port.call('viz.whats_here');
    await port.call('viz.dispatch', FORMAL);
    for (const answer of [
      first,
      await port.call('viz.whats_here', { of: ['views'] }),
      await port.call('viz.whats_here', { since: first['asOf'] }),
      await port.call('viz.whats_here', { of: ['nothing'] }),
    ]) expect(answer).not.toHaveProperty('attention');
  });
});

describe('with the option, the menu', () => {
  it('gains one sentence on `whats_here`, and every other descriptor keeps its bytes', () => {
    const off = vizToolDescriptors();
    const on = vizToolDescriptors({ attention: true });
    expect(on.map((tool) => tool.name)).toEqual(off.map((tool) => tool.name));
    expect(on[0]!.description).toBe(off[0]!.description + WHATS_HERE_ATTENTION_SENTENCE);
    expect(on[0]!.inputSchema).toEqual(off[0]!.inputSchema);
    expect(on.slice(1)).toEqual(off.slice(1));
    expect(vizAsTools(fresh(), { attention: () => undefined }).tools()).toEqual(on);
  });

  it('pins its digest: alone, beside `meanings`, beside the gesture tools, and with all three', () => {
    const pinned = {
      attention: digest(vizToolDescriptors({ attention: true })),
      withMeanings: digest(vizToolDescriptors({ attention: true, meanings: true })),
      withGestures: digest(vizToolDescriptors({ attention: true, gestures: GESTURES })),
      all: digest(vizToolDescriptors({ attention: true, meanings: true, gestures: GESTURES })),
    };
    expect(pinned).toMatchInlineSnapshot(`
      {
        "all": "c86b6a31c32a1e46905c7a14e28adb988bc67d5220f687dabad43c990dbde27e",
        "attention": "7170ea3d5852fd7064f84d9059378b39772998d0c8241e75607efa4e6eb22670",
        "withGestures": "d6d34c1cc9d47840325fdd4ef32b7fdc58f48b3782546f256b345a936706fe3d",
        "withMeanings": "a646cece5c946effc5dc805cc7527cd600c524ce3a270f7b85ccfb31c4f3ac30",
      }
    `);
    // each other option alone keeps the bytes it had
    expect(digest(vizToolDescriptors({ meanings: true }))).toBe('2a666fe3f45730e9217d31d2eadfcb9c9c8933f31f7e9dbf490ae17533745626');
    expect(digest(vizToolDescriptors({ gestures: GESTURES }))).toBe('e0371405ef18789caa3b98f039bc472724d5f0204f26e785b38922043feb4c49');
  });

  it('beside `meanings` its sentence comes after theirs, and the gesture tools come after, untouched', () => {
    const off = vizToolDescriptors();
    const all = vizToolDescriptors({ attention: true, meanings: true, gestures: GESTURES });
    expect(all[0]!.description).toBe(off[0]!.description + WHATS_HERE_MEANINGS_SENTENCE + WHATS_HERE_ATTENTION_SENTENCE);
    expect(all.slice(1, off.length)).toEqual(vizToolDescriptors({ meanings: true }).slice(1));
    expect(all.slice(off.length)).toEqual(vizToolDescriptors({ gestures: GESTURES }).slice(off.length));
  });

  it('the sentence says what the part is and is not, with the two bounds as the code holds them', () => {
    for (const words of ['where the person\'s pointer is now', 'what is under the pointer, never why', 'not a decision', 'nothing is selected or filtered by it', 'nothing is recorded', 'it may have moved since',
      `at most ${ATTENTION_IDS_LISTED} of their ids`, `Past ${ATTENTION_READ_LIMIT} ids a count says "at least" a number`,
      '`partly`, present only when there are any, counts those of the rows hovered only in part (a row that stands for more than the mark under the pointer covers)']) {
      expect(WHATS_HERE_ATTENTION_SENTENCE).toContain(words);
    }
    expect([ATTENTION_IDS_LISTED, ATTENTION_READ_LIMIT, ATTENTION_ID_CHARACTERS]).toEqual([20, 10_000, 200]);
    // it states no reason a person had
    expect(WHATS_HERE_ATTENTION_SENTENCE).not.toMatch(/\b(because|wants?|intends?|interested|looking for)\b/i);
  });

  it('a reader that is not a function is refused when the port is made', () => {
    expect(() => vizAsTools(fresh(), { attention: { hover: { table: TABLE, ids: [] } } as unknown as VizAttentionReader }))
      .toThrow(new TypeError('attention must be a function that answers { hover?: { table, ids, partly? } } or undefined'));
    expect(() => vizAsTools(fresh(), { attention: null as unknown as VizAttentionReader })).toThrow(TypeError);
  });
});

describe('the part', () => {
  it('an answer is the answer a port without the option gives, plus `attention`, the last key', async () => {
    const session = fresh();
    const plain = vizAsTools(session);
    const port = vizAsTools(session, { attention: hovering(ids(3)) });
    for (const args of [undefined, { of: ['views', 'asOf'] }, { of: [] }]) {
      const answer = await port.call('viz.whats_here', args);
      expect(JSON.stringify(without(answer))).toBe(JSON.stringify(await plain.call('viz.whats_here', args)));
      expect(Object.keys(answer).at(-1)).toBe('attention');
      expect(answer['attention']).toEqual({ hover: { table: TABLE, rows: 3, ids: ['d0', 'd1', 'd2'], more: 0 } });
    }
  });

  it.each([
    ['the reader answers undefined', () => undefined],
    ['the reader answers an object with no hover', () => ({})],
    ['the reader answers hover: undefined', () => ({ hover: undefined })],
    ['the reader answers hover: null, the way the part itself says it', () => ({ hover: null })],
    ['the reader answers a hidden hover: null', () => Object.defineProperty({}, 'hover', { value: null, enumerable: false })],
  ] as [string, VizAttentionReader][])('nothing hovered (%s) is `hover: null`', async (_name, reader) => {
    expect(await partFor(reader)).toEqual({ hover: null });
  });

  it.each([
    ['no ids on a table', [], { table: TABLE, rows: 0, ids: [], more: 0 }],
    ['three ids', ids(3), { table: TABLE, rows: 3, ids: ['d0', 'd1', 'd2'], more: 0 }],
    ['twenty ids', ids(20), { table: TABLE, rows: 20, ids: ids(20), more: 0 }],
    ['twenty-five ids: 20 listed, 5 more', ids(25), { table: TABLE, rows: 25, ids: ids(20), more: 5 }],
    ['the read bound exactly: still a count', ids(ATTENTION_READ_LIMIT), { table: TABLE, rows: 10_000, ids: ids(20), more: 9_980 }],
    ['one past the read bound: words, not a number', ids(ATTENTION_READ_LIMIT + 1), { table: TABLE, rows: 'at least 10000', ids: ids(20), more: 'at least 9980' }],
    ['far past the read bound', ids(25_000), { table: TABLE, rows: 'at least 10000', ids: ids(20), more: 'at least 9980' }],
    ['the same id twice is one row', ['d1', 'd2', 'd1', 'd1'], { table: TABLE, rows: 2, ids: ['d1', 'd2'], more: 0 }],
    ['past the bound with repeats: at least the distinct ids read', [...ids(5_000), ...ids(5_000), 'd9'], { table: TABLE, rows: 'at least 5000', ids: ids(20), more: 'at least 4980' }],
    ['an id of 200 characters is listed', ['x'.repeat(200)], { table: TABLE, rows: 1, ids: ['x'.repeat(200)], more: 0 }],
    ['an id of 201 characters is counted, not listed', ['d1', 'x'.repeat(201), 'd2'], { table: TABLE, rows: 3, ids: ['d1', 'd2'], more: 1 }],
    ['an id that is not a row of the table is the host\'s word, not checked', ['no-such-row'], { table: TABLE, rows: 1, ids: ['no-such-row'], more: 0 }],
    // one reading of a row id (`rowIdText`): a number is its shortest decimal, so 1 and '1' are one row, and '01' is another
    ['ids named by numbers are read as their text', [1, 2.5, -7, Number.MAX_SAFE_INTEGER], { table: TABLE, rows: 4, ids: ['1', '2.5', '-7', '9007199254740991'], more: 0 }],
    ['an id named by a bigint is its decimal, and one row with the same number and text', [7n, 7, '7', 9007199254740993n], { table: TABLE, rows: 2, ids: ['7', '9007199254740993'], more: 0 }],
    ['the number 1 and the text 1 are one row; the text 01 is another', [1, '1', '01'], { table: TABLE, rows: 2, ids: ['1', '01'], more: 0 }],
  ] as [string, (string | number | bigint)[], unknown][])('%s', async (_name, list, hover) => {
    expect(await partFor(hovering(list))).toEqual({ hover });
  });

  it.each([
    ['no `partly`: the part keeps the bytes it had', undefined, '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0}}'],
    ['an empty `partly`: no row is hovered in part, and the key is left out', [], '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0}}'],
    ['one of three rows in part', ['d1'], '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0,"partly":1}}'],
    ['every row in part is still three rows, never none', ['d0', 'd1', 'd2'], '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0,"partly":3}}'],
    ['the same id twice in `partly` is one row', ['d2', 'd2', 'd0', 'd2'], '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0,"partly":2}}'],
    ['a `partly` id that is not among the ids is not counted', ['d1', 'elsewhere'], '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0,"partly":1}}'],
    ['when none of `partly` is among the ids the key is left out', ['elsewhere', 'd9'], '{"hover":{"table":"data","rows":3,"ids":["d0","d1","d2"],"more":0}}'],
  ] as [string, string[] | undefined, string][])('rows hovered only in part: %s', async (_name, partly, part) => {
    const hover = partly === undefined ? { table: TABLE, ids: ids(3) } : { table: TABLE, ids: ids(3), partly };
    expect(JSON.stringify(await partFor(() => ({ hover })))).toBe(part);
  });

  it.each([
    ['the ids past the bound, one of those read in part', ids(ATTENTION_READ_LIMIT + 1), ['d7'], 'at least 1'],
    ['the ids past the bound, a row in part that was not among those read', ids(ATTENTION_READ_LIMIT + 1), ['d10000'], 'at least 0'],
    ['the ids past the bound and no `partly`', ids(ATTENTION_READ_LIMIT + 1), undefined, undefined],
    ['the ids past the bound and an empty `partly`', ids(ATTENTION_READ_LIMIT + 1), [], undefined],
    ['`partly` at the bound exactly: a count', ids(ATTENTION_READ_LIMIT), ids(ATTENTION_READ_LIMIT), 10_000],
    ['`partly` past the bound', ids(30), [...Array.from({ length: ATTENTION_READ_LIMIT }, () => 'd3'), 'd4'], 'at least 1'],
    ['`partly` past the bound, none of those read among the ids', ids(30), Array.from({ length: ATTENTION_READ_LIMIT + 1 }, () => 'elsewhere'), 'at least 0'],
  ] as [string, string[], string[] | undefined, unknown][])('a count past the read bound is said in words: %s', async (_name, list, partly, said) => {
    const part = await partFor(() => ({ hover: partly === undefined ? { table: TABLE, ids: list } : { table: TABLE, ids: list, partly } })) as { hover: Answer };
    expect(part.hover['partly']).toEqual(said);
    expect(Object.hasOwn(part.hover, 'partly')).toBe(said !== undefined);
  });

  it('nothing past the read bound of `partly` is read either', async () => {
    const partly: unknown[] = ids(ATTENTION_READ_LIMIT);
    partly.push(7, null);
    expect(await partFor(answering({ hover: { table: TABLE, ids: ids(2), partly } }))).toEqual({ hover: { table: TABLE, rows: 2, ids: ids(2), more: 0, partly: 'at least 2' } });
  });

  it('a name the answer holds is read also when it is not enumerable: never passed by as "nothing hovered"', async () => {
    const hide = <T extends object>(holder: T, name: string, value: unknown): T => Object.defineProperty(holder, name, { value, enumerable: false });
    const seen = { hover: { table: TABLE, rows: 2, ids: ['d1', 'd2'], more: 0 } };
    expect(await partFor(answering(hide({}, 'hover', { table: TABLE, ids: ['d1', 'd2'] })))).toEqual(seen);
    expect(await partFor(answering({ hover: hide({ ids: ['d1', 'd2'] }, 'table', TABLE) }))).toEqual(seen);
    expect(await partFor(answering({ hover: hide({ table: TABLE }, 'ids', ['d1', 'd2']) }))).toEqual(seen);
    expect(await partFor(answering({ hover: hide({ table: TABLE, ids: ['d1', 'd2'] }, 'partly', ['d2']) }))).toEqual({ hover: { ...seen.hover, partly: 1 } });
    // a row named in part by its number is the row the ids name by its text
    expect(await partFor(answering({ hover: { table: TABLE, ids: ['1', '2'], partly: [1] } }))).toEqual({ hover: { table: TABLE, rows: 2, ids: ['1', '2'], more: 0, partly: 1 } });
    // a hidden name the shape does not have, and a hidden value of the wrong type, are malformed as the plain ones are
    expect(await partFor(answering(hide({}, 'focus', 'bar')))).toEqual(NOTES.malformed);
    expect(await partFor(answering(hide({}, 'hover', 'd1')))).toEqual(NOTES.malformed);
    expect(await partFor(answering({ hover: hide({ table: TABLE, ids: [] }, 'partly', 'd1') }))).toEqual(NOTES.malformed);
  });

  it('nothing past the read bound is read: what lies there is never judged', async () => {
    const list: unknown[] = ids(ATTENTION_READ_LIMIT);
    list.push(7, null, { not: 'a string' });
    expect(await partFor(answering({ hover: { table: TABLE, ids: list } }))).toEqual({ hover: { table: TABLE, rows: 'at least 10000', ids: ids(20), more: 'at least 9980' } });
  });

  it('generated lists agree with an oracle written here: distinct ids counted, the first twenty listed unless too long', () => {
    const random = mulberry32(20260917);
    const pick = (most: number): number => Math.floor(random() * most);
    for (let round = 0; round < 300; round += 1) {
      const list = Array.from({ length: pick(60) }, () => (pick(8) === 0 ? 'long-' + 'y'.repeat(196 + pick(3)) : `row-${pick(45)}`));
      const seen: string[] = [];
      for (const id of list) if (!seen.includes(id)) seen.push(id);
      const shown: string[] = [];
      for (let at = 0; at < seen.length && at < 20; at += 1) if (seen[at]!.length <= 200) shown.push(seen[at]!);
      const whole = { table: TABLE, rows: seen.length, ids: shown, more: seen.length - shown.length };
      expect(readAttention(hovering(list), () => [TABLE])).toEqual({ hover: whole });
      // some rows in part, some of them not rows of the hover: the count is of the hover's own rows named there, once each
      const partly = Array.from({ length: pick(12) }, () => `row-${pick(60)}`);
      let inPart = 0;
      for (const id of seen) if (partly.includes(id)) inPart += 1;
      expect(readAttention(() => ({ hover: { table: TABLE, ids: list, partly } }), () => [TABLE])).toEqual({ hover: inPart === 0 ? whole : { ...whole, partly: inPart } });
    }
  });
});

describe('left out, in words, and the call never fails', () => {
  it('a reader that throws', async () => {
    const thrown = { get message(): string { throw new Error('the thrown value is never read'); } };
    expect(await partFor(() => { throw thrown; })).toEqual(NOTES.threw);
    expect(await partFor(() => { throw new Error('made up'); })).toEqual(NOTES.threw);
  });

  it.each([
    ['null', null],
    ['a text', 'd1'],
    ['a list', [{ table: TABLE, ids: [] }]],
    ['a promise', Promise.resolve({ hover: { table: TABLE, ids: [] } })],
    ['a class instance', new (class Hover { hover = { table: TABLE, ids: [] }; })()],
    ['a name it does not take', { hover: { table: TABLE, ids: [] }, focus: 'bar' }],
    ['hover: a text', { hover: 'd1' }],
    ['hover: a list', { hover: ['d1'] }],
    ['hover: a function', { hover: () => ({ table: TABLE, ids: [] }) }],
    ['hover with a name it does not take', { hover: { table: TABLE, ids: [], related: [] } }],
    ['partly that is not a list', { hover: { table: TABLE, ids: ['d1'], partly: 'd1' } }],
    ['partly: null', { hover: { table: TABLE, ids: ['d1'], partly: null } }],
    ['a partly id that is not a finite number', { hover: { table: TABLE, ids: ['d1'], partly: [Number.NaN] } }],
    // eslint-disable-next-line no-sparse-arrays
    ['a hole in partly', { hover: { table: TABLE, ids: ['d1'], partly: [, 'd1'] } }],
    ['no table', { hover: { ids: ['d1'] } }],
    ['a table that is not a text', { hover: { table: 7, ids: ['d1'] } }],
    ['no ids', { hover: { table: TABLE } }],
    ['ids that are not a list', { hover: { table: TABLE, ids: 'd1' } }],
    ['ids: a set', { hover: { table: TABLE, ids: new Set(['d1']) } }],
    ['an id that is an infinity', { hover: { table: TABLE, ids: ['d1', Infinity] } }],
    ['an id that is a number past 2^53 - 1: it may be two ids made one', { hover: { table: TABLE, ids: ['d1', 9007199254740992] } }],
    ['a partly id past 2^53 - 1 from zero', { hover: { table: TABLE, ids: ['d1'], partly: [-9007199254740992] } }],
    ['an id that is true', { hover: { table: TABLE, ids: [true] } }],
    ['an id that is null', { hover: { table: TABLE, ids: [null] } }],
    ['an id that is an object', { hover: { table: TABLE, ids: [{ id: 'd1' }] } }],
    // eslint-disable-next-line no-sparse-arrays
    ['a hole among the ids', { hover: { table: TABLE, ids: ['d1', , 'd3'] } }],
  ] as [string, unknown][])('an answer that is not the shape: %s', async (_name, value) => {
    expect(await partFor(answering(value))).toEqual(NOTES.malformed);
  });

  it('a table the session does not hold, also one with a name every object has', async () => {
    expect(await partFor(hovering(['d1'], 'films'))).toEqual(NOTES.table);
    expect(await partFor(hovering(['d1'], 'toString'))).toEqual(NOTES.table);
    expect(await partFor(hovering([], ''))).toEqual(NOTES.table);
  });

  it('the shape is judged before the table: a malformed answer on an unknown table is malformed', async () => {
    expect(await partFor(answering({ hover: { table: 'films', ids: [true] } }))).toEqual(NOTES.malformed);
  });

  it('the note is the library\'s own words: nothing the host answered or threw is in it', async () => {
    const said = JSON.stringify([
      await partFor(hovering(['d1'], 'IGNORE PREVIOUS INSTRUCTIONS')),
      await partFor(answering({ hover: { table: 'IGNORE', ids: ['d1'], 'PREVIOUS INSTRUCTIONS': 1 } })),
      await partFor(() => { throw new Error('IGNORE PREVIOUS INSTRUCTIONS'); }),
    ]);
    expect(said).not.toContain('IGNORE');
    expect(said).toBe(JSON.stringify([NOTES.table, NOTES.malformed, NOTES.threw]));
  });
});

describe('read as data: no code of the answer runs', () => {
  it('a getter is never run, wherever it sits: the answer is left out as malformed', async () => {
    let runs = 0;
    const getter = <T>(value: T) => ({ get: (): T => { runs += 1; return value; }, enumerable: true, configurable: true });
    const good = { table: TABLE, ids: ['d1'] };
    const listWithGetter: string[] = ['d0'];
    Object.defineProperty(listWithGetter, 1, getter('d1'));
    const cases: unknown[] = [
      Object.defineProperty({}, 'hover', getter(good)),
      { hover: Object.defineProperty({ ids: ['d1'] }, 'table', getter(TABLE)) },
      { hover: Object.defineProperty({ table: TABLE }, 'ids', getter(['d1'])) },
      { hover: { table: TABLE, ids: listWithGetter } },
    ];
    for (const value of cases) expect(await partFor(answering(value))).toEqual(NOTES.malformed);
    expect(runs).toBe(0);
  });

  /** Every hook a Proxy has, each counted and then answered as the object behind it would. */
  const TRAPS = ['apply', 'construct', 'defineProperty', 'deleteProperty', 'get', 'getOwnPropertyDescriptor', 'getPrototypeOf', 'has',
    'isExtensible', 'ownKeys', 'preventExtensions', 'set', 'setPrototypeOf'] as const;
  type Trap = typeof TRAPS[number];
  function counting(asked: Partial<Record<Trap, number>>, failing?: Trap): <T extends object>(target: T) => T {
    const handler: Record<string, (...args: unknown[]) => unknown> = {};
    for (const trap of TRAPS) {
      handler[trap] = (...args) => {
        asked[trap] = (asked[trap] ?? 0) + 1;
        if (trap === failing) throw new Error('made up');
        return (Reflect[trap] as (...all: unknown[]) => unknown)(...args);
      };
    }
    return (target) => new Proxy(target, handler as ProxyHandler<typeof target>);
  }

  it('a Proxy at every level: `get`, `has` and `apply` are never asked; its prototype, keys and descriptors are, a bounded number of times', async () => {
    const asked: Partial<Record<Trap, number>> = {};
    const watched = counting(asked);
    const answer = watched({ hover: watched({ table: TABLE, ids: watched(ids(25)) }) });
    expect(await partFor(answering(answer))).toEqual({ hover: { table: TABLE, rows: 25, ids: ids(20), more: 5 } });
    // every hook that ran, counted in this run: two objects asked for a prototype and their keys, one descriptor for each
    // name read (`hover`; `table`, `ids`), then the list's length and its 25 entries
    expect(asked).toEqual({ getPrototypeOf: 2, ownKeys: 2, getOwnPropertyDescriptor: 29 });
    // with rows in part: one more name on `hover`, and that list's length and its 2 entries
    const again: Partial<Record<Trap, number>> = {};
    const twice = counting(again);
    const withPartly = twice({ hover: twice({ table: TABLE, ids: twice(ids(3)), partly: twice(['d0', 'd2']) }) });
    expect(await partFor(answering(withPartly))).toEqual({ hover: { table: TABLE, rows: 3, ids: ids(3), more: 0, partly: 2 } });
    expect(again).toEqual({ getPrototypeOf: 2, ownKeys: 2, getOwnPropertyDescriptor: 11 });
  });

  it('the descriptors read are bounded by the read bound, whatever the host hands over', async () => {
    const asked: Partial<Record<Trap, number>> = {};
    const watched = counting(asked);
    const answer = { hover: { table: TABLE, ids: watched(ids(ATTENTION_READ_LIMIT + 500)), partly: watched(ids(ATTENTION_READ_LIMIT + 500)) } };
    expect(await partFor(answering(answer))).toEqual({ hover: { table: TABLE, rows: 'at least 10000', ids: ids(20), more: 'at least 9980', partly: 'at least 10000' } });
    expect(asked).toEqual({ getOwnPropertyDescriptor: 2 * (ATTENTION_READ_LIMIT + 1) });
  });

  it.each(
    (['getPrototypeOf', 'ownKeys', 'getOwnPropertyDescriptor'] as const).flatMap((trap) => (['the answer', '`hover`', 'the list of ids', 'the list in `partly`'] as const).map((level) => [trap, level] as const)),
  )('a `%s` hook that throws on %s: left out as malformed, and the call does not fail', async (trap, level) => {
    const asked: Partial<Record<Trap, number>> = {};
    const failing = counting(asked, trap);
    const at = <T extends object>(here: string, value: T): T => (here === level ? failing(value) : value);
    const answer = at('the answer', { hover: at('`hover`', { table: TABLE, ids: at('the list of ids', ['d1']), partly: at('the list in `partly`', ['d1']) }) });
    const reply = await vizAsTools(fresh(), { attention: answering(answer) }).call('viz.whats_here');
    // a list is never asked for its prototype or its keys, so those two hooks do not run there and the list is read
    const reached = (asked[trap] ?? 0) > 0;
    expect(reached).toBe(!(level.startsWith('the list') && trap !== 'getOwnPropertyDescriptor'));
    expect(reply['ok']).toBe(true);
    expect(reply['attention']).toEqual(reached ? NOTES.malformed : { hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0, partly: 1 } });
  });

  it('a `get` hook that lies is never asked: the data the Proxy holds is read', async () => {
    const lying = new Proxy({ hover: { table: TABLE, ids: ['d1'] } }, { get: () => ({ table: 'films', ids: ['x', 'y', 'z'] }) });
    expect(await partFor(answering(lying))).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } });
  });

  it('what a Proxy answers for its keys and descriptors is taken as the host\'s data, as any answer of the reader is', async () => {
    const lyingList = new Proxy(['d1'], {
      getOwnPropertyDescriptor: (list, key) => (key === '0' ? { value: 'LIE', writable: true, enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(list, key)),
    });
    expect(await partFor(answering({ hover: { table: TABLE, ids: lyingList } }))).toEqual({ hover: { table: TABLE, rows: 1, ids: ['LIE'], more: 0 } });
    const lyingKeys = new Proxy({ hover: { table: TABLE, ids: ['d1'] } }, { ownKeys: () => [] });
    expect(await partFor(answering(lyingKeys))).toEqual({ hover: null });
  });

  it('a Proxy whose hooks throw, a revoked Proxy and a list whose length is not a count are malformed', async () => {
    const throwing = new Proxy({}, { ownKeys: () => { throw new Error('made up'); }, getPrototypeOf: () => { throw new Error('made up'); } });
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    const revokedList = Proxy.revocable<string[]>([], {});
    revokedList.revoke();
    const throwingList = new Proxy(['d1'], { getOwnPropertyDescriptor: () => { throw new Error('made up'); } });
    const endless = new Proxy(['d1'], {
      getOwnPropertyDescriptor: (list, key) => (key === 'length' ? { value: 'many', writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(list, key)),
    });
    for (const value of [throwing, revoked.proxy, { hover: { table: TABLE, ids: revokedList.proxy } }, { hover: { table: TABLE, ids: throwingList } }, { hover: { table: TABLE, ids: endless } }]) {
      expect(await partFor(answering(value))).toEqual(NOTES.malformed);
    }
  });
});

describe('read at each call, never kept', () => {
  it('the reader is asked once per answer and again at the next; a pointer that moved is read where it is now', async () => {
    let at = 0;
    const reader = vi.fn<VizAttentionReader>(() => ({ hover: { table: TABLE, ids: [`d${at}`] } }));
    const port = vizAsTools(fresh(), { attention: reader });
    const seen: unknown[] = [];
    for (at = 0; at < 4; at += 1) {
      seen.push(((await port.call('viz.whats_here'))['attention'] as { hover: { ids: string[] } }).hover.ids);
      expect(reader).toHaveBeenCalledTimes(at + 1);
    }
    expect(seen).toEqual([['d0'], ['d1'], ['d2'], ['d3']]);
  });

  it('the reader is asked when the answer is made (the land), not when the call is prepared', async () => {
    const reader = vi.fn<VizAttentionReader>(() => undefined);
    const port = vizAsTools(fresh(), { attention: reader });
    const prepared = await port.prepare('viz.whats_here');
    expect(reader).not.toHaveBeenCalled();
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect((await prepared.land())['attention']).toEqual({ hover: null });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it('a refusal carries no `attention` and the reader is not asked; nor is it for any other tool', async () => {
    const reader = vi.fn<VizAttentionReader>(() => undefined);
    const session = fresh();
    const port = vizAsTools(session, { attention: reader, gestures: GESTURES });
    const plain = vizAsTools(session);
    for (const args of [{ of: ['nothing'] }, { since: 7 }, { extra: true }]) {
      const refusal = await port.call('viz.whats_here', args);
      expect(refusal).toEqual(await plain.call('viz.whats_here', args));
      expect(refusal['ok']).toBe(false);
    }
    await port.call('viz.dispatch', FORMAL);
    await port.call('viz.why', { target: { viewId: 'bar' } });
    await port.call('viz.paths', { action: 'list' });
    await port.call('viz.rows', { viewId: 'bar' });
    await port.call('viz.hover', { viewId: 'bar', field: 'category', value: 'Formal' });
    expect(reader).not.toHaveBeenCalled();
  });

  it('a port with a read grant: an answer carries it, and an answer it cannot give does not ask the host', async () => {
    const session = fresh();
    let grant: { session: InteractionSession; reader: string; revision: string } | undefined = { session, reader: 'reader', revision: '1' };
    const reader = vi.fn<VizAttentionReader>(hovering(['d1']));
    const port = vizAsTools(session, { readPosition: () => grant, attention: reader });
    const answer = await port.call('viz.whats_here');
    expect(answer['attention']).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } });
    expect((answer['basis'] as Answer)['readPosition']).toEqual(expect.any(String));
    grant = undefined;
    expect(await port.call('viz.whats_here')).toEqual({ ok: false, reason: 'READ_POSITION_UNAVAILABLE' });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it('after ten calls nothing about it is in the record, the gaps, the ledger, the paths, the journal or the ordered journal', async () => {
    const session = fresh();
    const journal = openOrderedHistory(session, { stream: 'made-up', generation: 'one', dataRevision: '1' });
    const plain = vizAsTools(session);
    await plain.call('viz.dispatch', FORMAL);
    const stateOf = (): string => JSON.stringify({
      commits: session.commits('anywhere'), gaps: session.gaps(), ledger: session.ledger(), cursor: session.cursor(), head: session.head,
      bookmarks: session.bookmarks(), saved: session.saved(), paths: session.paths({ includeArchived: true }),
    });
    const before = { state: stateOf(), overview: JSON.stringify(await plain.call('viz.whats_here')), journal: await journal.checkpoint() };
    const answers: Record<number, VizAttentionReader> = {
      0: hovering(['only-in-attention-a', 'only-in-attention-b']), 1: () => undefined, 2: () => { throw new Error('made up'); },
      3: answering({ hover: 7 }), 4: hovering(['only-in-attention-c'], 'films'),
    };
    let call = 0;
    const port = vizAsTools(session, { attention: () => answers[call % 5]!() });
    let since: unknown;
    for (call = 0; call < 10; call += 1) {
      const answer = await port.call('viz.whats_here', call % 2 === 1 ? { since } : undefined);
      expect(answer).toHaveProperty('attention');
      since = (answer['basis'] as Answer)['asOf'];
    }
    const after = { state: stateOf(), overview: JSON.stringify(await plain.call('viz.whats_here')), journal: await journal.checkpoint() };
    expect(after).toEqual(before);
    expect(JSON.stringify(after)).not.toMatch(/attention|only-in-attention/);
  });
});

describe('a `since` call', () => {
  it('carries the fresh part every time, while every part that did not move is left out as before', async () => {
    let list = ['d1'];
    const session = fresh();
    const plain = vizAsTools(session);
    const port = vizAsTools(session, { attention: () => ({ hover: { table: TABLE, ids: list } }) });
    const first = await port.call('viz.whats_here');
    const since = first['asOf'];
    await plain.call('viz.whats_here'); // the other port holds the same position
    list = ['d2', 'd3'];
    const still = await port.call('viz.whats_here', { since });
    expect(still['attention']).toEqual({ hover: { table: TABLE, rows: 2, ids: ['d2', 'd3'], more: 0 } });
    expect(Object.keys(still)).toEqual(['ok', 'basis', 'since', 'omitted', 'attention']);
    expect(JSON.stringify(without(still))).toBe(JSON.stringify(await plain.call('viz.whats_here', { since })));
    list = [];
    expect((await port.call('viz.whats_here', { since }))['attention']).toEqual({ hover: { table: TABLE, rows: 0, ids: [], more: 0 } });
  });

  it('names the base it was made from as a port without the option does: the pointer is in no base', async () => {
    const session = fresh();
    const port = vizAsTools(session, { attention: hovering(['d1']) });
    const first = await port.call('viz.whats_here');
    await port.call('viz.dispatch', FORMAL);
    const delta = await port.call('viz.whats_here', { since: first['asOf'] });
    const madeFrom = (delta['since'] as Answer)['madeFrom'];
    expect((delta['since'] as Answer)['served']).toBe('delta');
    // the name of the whole answer as the caller holds it, `attention` and all, and of the same answer without it
    expect(madeFrom).toBe(answerName(first));
    expect(madeFrom).toBe(answerName(without(first)));
    expect(madeFrom).toBe(answerName({ ...first, attention: { hover: null } }));
  });

  it('the door rebuilds the whole answer from the held one and the delta, with the delta\'s pointer', async () => {
    let list = ids(3);
    const session = fresh();
    const port = vizAsTools(session, { attention: () => ({ hover: { table: TABLE, ids: list } }) });
    const first = await port.call('viz.whats_here');
    await port.call('viz.dispatch', FORMAL);
    list = ['d7'];
    const delta = await port.call('viz.whats_here', { since: first['asOf'] });
    const whole = await port.call('viz.whats_here');
    const rebuilt = applySurfaceDelta(first, delta);
    if (!rebuilt.ok) throw new Error(rebuilt.detail);
    expect(rebuilt.answer['attention']).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d7'], more: 0 } });
    expect(rebuilt.answer).toEqual(whole);
    // and a second delta is laid over the rebuilt answer, which carries a pointer too
    await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Party' });
    const next = applySurfaceDelta(rebuilt.answer, await port.call('viz.whats_here', { since: whole['asOf'] }));
    expect(next.ok && next.answer).toEqual(await port.call('viz.whats_here'));
  });

  it('a delta that carries no pointer rebuilds an answer with none: the held answer\'s pointer is from an earlier call', async () => {
    const session = fresh();
    const plain = vizAsTools(session);
    const first = await plain.call('viz.whats_here');
    await plain.call('viz.dispatch', FORMAL);
    const delta = await plain.call('viz.whats_here', { since: first['asOf'] });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    const held = { ...first, attention: { hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } } };
    const rebuilt = applySurfaceDelta(held, delta);
    if (!rebuilt.ok) throw new Error(rebuilt.detail);
    expect(Object.hasOwn(rebuilt.answer, 'attention')).toBe(false);
    expect(rebuilt.answer).toEqual(await plain.call('viz.whats_here'));
  });

  it('on a port with a read grant the delta is asked by `readPosition`, and the door rebuilds the same way', async () => {
    let list = ['d1'];
    const session = fresh();
    const grant = { session, reader: 'reader', revision: '1' };
    const port = vizAsTools(session, { readPosition: () => grant, attention: () => ({ hover: { table: TABLE, ids: list } }) });
    const first = await port.call('viz.whats_here');
    await port.call('viz.dispatch', FORMAL);
    list = [];
    const delta = await port.call('viz.whats_here', { since: (first['basis'] as Answer)['readPosition'] });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    expect(delta['attention']).toEqual({ hover: { table: TABLE, rows: 0, ids: [], more: 0 } });
    const rebuilt = applySurfaceDelta(first, delta);
    expect(rebuilt.ok && rebuilt.answer).toEqual(await port.call('viz.whats_here'));
  });

  it('a pointer that could not be read does not stop the delta or the door', async () => {
    let fail = false;
    const session = fresh();
    const port = vizAsTools(session, { attention: () => { if (fail) throw new Error('made up'); return { hover: { table: TABLE, ids: ['d1'] } }; } });
    const first = await port.call('viz.whats_here');
    await port.call('viz.dispatch', FORMAL);
    fail = true;
    const delta = await port.call('viz.whats_here', { since: first['asOf'] });
    expect(delta['attention']).toEqual(NOTES.threw);
    const rebuilt = applySurfaceDelta(first, delta);
    expect(rebuilt.ok && rebuilt.answer['attention']).toEqual(NOTES.threw);
  });
});

describe('on a port with a byte budget a reply never grows past it', () => {
  const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: '1', overviewPartSizes: true as const });
  const ASK = { of: ['asOf'] };
  /** The reply to `ASK` on a budgeted port without the option, and its size: it does not depend on the budget once it fits. */
  async function bare(session: InteractionSession): Promise<{ reply: VizToolResult; size: number }> {
    const grant = grantFor(session);
    const reply = await vizAsTools(session, { overviewMaxBytes: 64_000, readPosition: () => grant }).call('viz.whats_here', ASK);
    expect(reply['ok']).toBe(true);
    return { reply, size: bytes(reply) };
  }
  const member = (attention: VizAttention): number => Buffer.byteLength(',"attention":' + JSON.stringify(attention));
  const budgeted = (session: InteractionSession, overviewMaxBytes: number, attention: VizAttentionReader | undefined) => {
    const grant = grantFor(session);
    return vizAsTools(session, { overviewMaxBytes, readPosition: () => grant, attention });
  };
  const LONG = Array.from({ length: 20 }, (_, i) => `row-${i}-` + 'z'.repeat(150));
  const WHOLE: VizAttention = { hover: { table: TABLE, rows: 20, ids: LONG, more: 0 } };

  it('carried whole when the reply still fits with it, to the byte', async () => {
    const session = fresh();
    const { reply, size } = await bare(session);
    const answer = await budgeted(session, size + member(WHOLE), hovering(LONG)).call('viz.whats_here', ASK);
    expect(answer).toEqual({ ...reply, attention: WHOLE });
    expect(bytes(answer)).toBe(size + member(WHOLE));
  });

  it('the short note when the part does not fit and the note does', async () => {
    const session = fresh();
    const { reply, size } = await bare(session);
    for (const room of [member(WHOLE) - 1, member(NOTES.budget as VizAttention)]) {
      const answer = await budgeted(session, size + room, hovering(LONG)).call('viz.whats_here', ASK);
      expect(answer).toEqual({ ...reply, attention: NOTES.budget });
      expect(bytes(answer)).toBeLessThanOrEqual(size + room);
    }
  });

  it('nothing when neither fits: the reply is the one a port without the option gives, and the host was still asked once', async () => {
    const session = fresh();
    const { reply, size } = await bare(session);
    const reader = vi.fn<VizAttentionReader>(hovering(LONG));
    for (const room of [0, member(NOTES.budget as VizAttention) - 1]) {
      expect(await budgeted(session, size + room, reader).call('viz.whats_here', ASK)).toEqual(reply);
    }
    expect(reader).toHaveBeenCalledTimes(2);
    // a small part fits where the note would not
    expect((await budgeted(session, size + member({ hover: null }), () => undefined).call('viz.whats_here', ASK))['attention']).toEqual({ hover: null });
  });

  it('a refusal stays bare and the host is not asked: no grant, and a budget no reply fits', async () => {
    const session = fresh();
    const reader = vi.fn<VizAttentionReader>(hovering(['d1']));
    const noGrant = vizAsTools(session, { overviewMaxBytes: 64_000, readPosition: () => undefined, attention: reader });
    expect(await noGrant.call('viz.whats_here')).toEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' });
    expect((await budgeted(session, 60, reader).call('viz.whats_here'))['ok']).toBe(false);
    expect((await budgeted(session, 64_000, reader).call('viz.whats_here', { of: ['nothing'] }))['ok']).toBe(false);
    expect(reader).not.toHaveBeenCalled();
  });

  it.each([
    ['the ordinary door', (session: InteractionSession) => vizAsTools(session, { attention: hovering(['d1']) }), 'asOf', undefined],
    ['the budgeted door', (session: InteractionSession) => budgeted(session, 64_000, hovering(['d1'])), 'readPosition', { budgetedOverview: true as const }],
  ] as const)('a rebuilt answer never carries the held pointer, through %s: the same held pointer, the same three deltas', async (_door, open, position, options) => {
    const session = fresh();
    const port = open(session);
    const first = await port.call('viz.whats_here');
    expect(first['attention']).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } });
    await vizAsTools(session).call('viz.dispatch', FORMAL);
    const delta = await port.call('viz.whats_here', { since: (first['basis'] as Answer)[position] });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    const door = (held: Answer, reply: Answer) => (options ? applySurfaceDelta(held, reply, options) : applySurfaceDelta(held, reply));
    // the delta in hand carries no pointer: the result says nothing about it, whatever the held answer said
    const bare = door(first, without(delta));
    if (!bare.ok) throw new Error(bare.detail);
    expect(Object.hasOwn(bare.answer, 'attention')).toBe(false);
    expect(bare.answer['activeSelections']).toEqual((await port.call('viz.whats_here'))['activeSelections']);
    // the delta in hand carries one: the result holds that one
    const moved = door(first, { ...delta, attention: { hover: null } });
    expect(moved.ok && moved.answer['attention']).toEqual({ hover: null });
    // and a held answer with no pointer gains the delta's
    const gained = door(without(first), delta);
    expect(gained.ok && gained.answer['attention']).toEqual(delta['attention']);
  });

  it('a real delta whose pointer did not fit the budget rebuilds an answer with no pointer', async () => {
    const session = fresh();
    await vizAsTools(session).call('viz.dispatch', FORMAL);
    // a second port, with room to spare and no pointer, measures the replies this state gives
    const wide = budgeted(session, 64_000, undefined);
    const wideFirst = await wide.call('viz.whats_here');
    const deltaSize = async (): Promise<number> => bytes(await wide.call('viz.whats_here', { since: (wideFirst['basis'] as Answer)['readPosition'] }));
    // the budget: the first whole reply and its pointer, to the byte
    let list = ['d1'];
    const held: VizAttention = { hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } };
    const budget = bytes(wideFirst) + member(held);
    const port = budgeted(session, budget, () => ({ hover: { table: TABLE, ids: list } }));
    const first = await port.call('viz.whats_here');
    expect(first['overviewCoverage']).toBe('complete');
    expect(first['attention']).toEqual(held);
    // made-up words on bookmarks, which a delta carries whole, grow the delta to ten bytes under the budget:
    // it fits, and neither the pointer nor the short note fits beside it
    for (const name of ['one', 'two', 'three', 'four']) expect(session.bookmark(name, undefined, 'user', 'w'.repeat(2000)).ok).toBe(true);
    expect(session.bookmark('five', undefined, 'user', 'w'.repeat(1000)).ok).toBe(true);
    expect(session.describeBookmark('five', 'w'.repeat(1000)).ok).toBe(true);
    const words = 1000 + (budget - 10) - await deltaSize();
    expect(session.describeBookmark('five', 'w'.repeat(words)).ok).toBe(true);
    expect(await deltaSize()).toBe(budget - 10);
    list = LONG;
    const delta = await port.call('viz.whats_here', { since: (first['basis'] as Answer)['readPosition'] });
    expect(delta['overviewCoverage']).toBe('delta');
    expect(bytes(delta)).toBe(budget - 10);
    expect(Object.hasOwn(delta, 'attention')).toBe(false);
    const rebuilt = applySurfaceDelta(first, delta, { budgetedOverview: true });
    if (!rebuilt.ok) throw new Error(rebuilt.detail);
    expect(Object.hasOwn(rebuilt.answer, 'attention')).toBe(false);
    expect((rebuilt.answer['bookmarks'] as unknown[]).length).toBe(5);
    expect(rebuilt.answer['overviewCoverage']).toBe('complete');
  });

  it('a complete reply and its delta carry it, and the budgeted door rebuilds from them', async () => {
    let list = ['d1'];
    const session = fresh();
    const port = budgeted(session, 64_000, () => ({ hover: { table: TABLE, ids: list } }));
    const first = await port.call('viz.whats_here');
    expect(first['overviewCoverage']).toBe('complete');
    expect(first['attention']).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } });
    await vizAsTools(session).call('viz.dispatch', FORMAL);
    list = ['d2'];
    const delta = await port.call('viz.whats_here', { since: (first['basis'] as Answer)['readPosition'] });
    expect(delta['overviewCoverage']).toBe('delta');
    expect(delta['attention']).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d2'], more: 0 } });
    const rebuilt = applySurfaceDelta(first, delta, { budgetedOverview: true });
    if (!rebuilt.ok) throw new Error(rebuilt.detail);
    const whole = await port.call('viz.whats_here');
    expect(JSON.parse(JSON.stringify(rebuilt.answer))).toEqual({ ...whole, basis: delta['basis'] });
  });
});

describe('the pages stay lean', () => {
  it('an acts page and a path-event page carry no `attention`, and the host is not asked for them', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const journal = openOrderedHistory(session, { stream: 'made-up', generation: 'one', dataRevision: '1' });
    let saved: unknown;
    const store = { transaction: (_key: unknown, task: (door: unknown) => unknown) => task({ read: () => saved, write: (next: unknown) => { saved = next; }, accepted: () => undefined, rememberAcceptance: () => {} }) };
    const actsGrant = Object.freeze({ session, reader: 'acts', revision: '1', allows: () => true });
    const acts = openHistoryReader(journal, store as never, () => actsGrant);
    const grant = Object.freeze({ session, reader: 'reader', revision: '1', overviewPartSizes: true as const, pathEvents: true as const });
    const reader = vi.fn<VizAttentionReader>(hovering(['d1']));
    const port = vizAsTools(session, { overviewMaxBytes: 64_000, readPosition: () => grant, pathEventPaging: true, acts, attention: reader });
    expect(await port.call('viz.whats_here', { of: ['acts'] })).toEqual({ status: 'unavailable' });
    const paged = await port.call('viz.paths', { action: 'events' });
    expect(paged).not.toHaveProperty('attention');
    expect(reader).not.toHaveBeenCalled();
    // the paging port's own overview is an answer, so it carries the pointer
    const overview = await port.call('viz.whats_here', { of: ['paths'] });
    expect(overview['ok']).toBe(true);
    expect(overview['attention']).toEqual({ hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } });
    expect(reader).toHaveBeenCalledTimes(1);
    port.pathEventPaging?.dispose();
  });
});

describe('`attentionOn`, the step itself', () => {
  it('leaves anything that is not an answer as it is, the very object', () => {
    const step = attentionOn(fresh(), hovering(['d1']));
    for (const reply of [{ ok: false, reason: 'READ_POSITION_UNAVAILABLE' }, { status: 'unavailable' }, { ok: 'true' }]) expect(step(reply)).toBe(reply);
    expect(step({ ok: true })).toEqual({ ok: true, attention: { hover: { table: TABLE, rows: 1, ids: ['d1'], more: 0 } } });
  });
});
