/**
 * Which arguments `buildAction` reads for each `dispatch` verb, MEASURED: each
 * call below is handed through a Proxy that records every name read.
 *
 * `dispatch` has one schema over all ten verbs, and nothing in it says as data
 * which argument belongs to which verb. This table is that data, pinned to the
 * code, so the table in `../toolArguments/README.md` cannot go stale in
 * silence and the job "an argument its verb does not read is refused" starts
 * from a true list.
 *
 * `asOf` is not in the table: the port reads it after `buildAction`, for
 * `select` and `filter` only (`../vizAsTools.ts · callDispatch`).
 */
import { describe, expect, it } from 'vitest';
import { DISPATCH_VERBS } from '../../def/index.js';
import { DISPATCH_SCHEMA } from '../toolMenu/dispatchSchema.js';
import { actionBuilder } from './action.js';

type Arguments = Record<string, unknown>;

/** Every verb reads these two. */
const EVERY_VERB = ['verb', 'intent'];

/** One row per verb: the names it reads over all its forms, and one accepted call per form. */
const TABLE: Record<(typeof DISPATCH_VERBS)[number], { reads: string[]; forms: Arguments[] }> = {
  select: {
    reads: ['viewId', 'field', 'value', 'values', 'exclude', 'fields', 'seed', 'walk'],
    forms: [
      { viewId: 'bar', field: 'category', value: 'Formal' },
      { viewId: 'bar', field: 'category', values: ['Formal', 'Party'], exclude: true },
      { viewId: 'bar', fields: ['price', 'category'], values: [[100, 150], 'Formal'] },
      { viewId: 'bar', field: 'category', seed: 'Formal', walk: { derivation: 'ego', hops: 1 } },
    ],
  },
  filter: { reads: ['viewId', 'field', 'range'], forms: [{ viewId: 'bar', field: 'price', range: [100, null] }] },
  annotate: { reads: ['target', 'note'], forms: [{ target: 'bar', note: 'a note' }] },
  navigate: { reads: ['viewId', 'field', 'value'], forms: [{ viewId: 'bar', field: 'preset', value: 'focus' }] },
  analyze: { reads: ['analysisId'], forms: [{ analysisId: 'a1' }] },
  fork: { reads: ['fromCommitId'], forms: [{ fromCommitId: 'c1' }] },
  bookmark: { reads: ['label'], forms: [{ label: 'before the filter' }] },
  reencode: {
    reads: ['viewId', 'bindings', 'channel', 'field'],
    forms: [{ viewId: 'bar', channel: 'x', field: 'price' }, { viewId: 'bar', bindings: { x: 'price' } }],
  },
  describe: { reads: ['viewId', 'slot', 'record', 'proposal'], forms: [{ viewId: 'bar', slot: 'caption', record: null }] },
  link: {
    reads: ['source', 'kind', 'target', 'response', 'mapping', 'channels', 'onClear', 'fold'],
    forms: [{ source: 'bar', kind: 'point', target: 'scatter', response: 'filter' }],
  },
};

const buildAction = actionBuilder('agent');

/** The names `buildAction` reads from one call. */
function namesRead(args: Arguments): string[] {
  const read = new Set<string>();
  const built = buildAction(new Proxy(args, {
    get(target, name, receiver) {
      if (typeof name === 'string') read.add(name);
      return Reflect.get(target, name, receiver) as unknown;
    },
  }));
  expect(built, JSON.stringify(args)).not.toHaveProperty('error');
  return [...read];
}

describe('the arguments each dispatch verb reads', () => {
  it('has one row for every verb the schema offers', () => {
    expect(Object.keys(TABLE).sort()).toEqual([...DISPATCH_VERBS].sort());
  });

  it.each(DISPATCH_VERBS.map((verb) => ({ verb })))('$verb reads the names in its row, and no other', ({ verb }) => {
    const row = TABLE[verb];
    const read = new Set(row.forms.flatMap((form) => namesRead({ verb, ...form })));
    expect([...read].sort()).toEqual([...EVERY_VERB, ...row.reads].sort());
  });

  it('every name a verb reads is a name the dispatch schema lists', () => {
    const listed = Object.keys(DISPATCH_SCHEMA.properties);
    for (const verb of DISPATCH_VERBS) for (const name of [...EVERY_VERB, ...TABLE[verb].reads]) expect(listed, `${verb} ${name}`).toContain(name);
  });

  it('every name the dispatch schema lists is read by a verb, except asOf, which the port reads for select and filter', () => {
    const read = new Set([...EVERY_VERB, ...DISPATCH_VERBS.flatMap((verb) => TABLE[verb].reads)]);
    expect(Object.keys(DISPATCH_SCHEMA.properties).filter((name) => !read.has(name))).toEqual(['asOf']);
  });

  it('a name outside a verb\'s row changes nothing about the action that verb builds', () => {
    for (const verb of DISPATCH_VERBS) {
      const row = TABLE[verb];
      const others = Object.keys(DISPATCH_SCHEMA.properties).filter((name) => ![...EVERY_VERB, ...row.reads].includes(name));
      const form = { verb, ...row.forms[0] };
      const withOthers = { ...Object.fromEntries(others.map((name) => [name, 'not read'])), ...form };
      expect(buildAction(withOthers), verb).toEqual(buildAction(form));
    }
  });
});

describe('an end that leaves its value out is not in the agent\'s filter range', () => {
  // The session takes { exclusive: v } as a range end; the agent tool schema does not offer it yet,
  // so an object in `range` is refused in the sentence it always was.
  const said =
    'filter.range must be [lo, hi] — both numbers, both ISO date strings ("YYYY-MM-DD"), or one bound ' +
    'null for an open-ended range (e.g. [150, null] means "150 or more") — or null to clear';
  it.each([[[20, { exclusive: 30 }]], [[{ exclusive: 20 }, null]], [[null, { exclusive: '2026-02-01' }]]])('%j is refused as before', (range) => {
    expect(buildAction({ verb: 'filter', viewId: 'bar', field: 'price', range })).toEqual({ error: said });
  });
  it('and a cell side holding one is refused too', () => {
    expect(buildAction({ verb: 'select', viewId: 'bar', fields: ['price', 'category'], values: [[20, { exclusive: 30 }], 'Formal'] })).toHaveProperty('error');
  });
});
