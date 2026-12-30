/**
 * Which arguments `buildAction` reads for each `dispatch` verb, MEASURED: each
 * call below is handed through a Proxy that records every name read.
 *
 * `dispatch` has one schema over all ten verbs, and nothing in it says as data
 * which argument belongs to which verb. This table is that data, pinned to the
 * code, so the table in `../toolArguments/README.md` and the words an assistant
 * reads (`../toolMenu/descriptions.ts`) cannot go stale in silence, and the job
 * "an argument its verb does not read is refused" starts from a true list.
 *
 * `asOf` is not in the table: the port reads it after `buildAction`, for
 * `select` and `filter` only (`../vizAsTools.ts · dispatchAct`).
 */
import { describe, expect, it } from 'vitest';
import { DISPATCH_VERBS } from '../../def/index.js';
import { DISPATCH_DESCRIPTION } from '../toolMenu/descriptions.js';
import { dispatchSchema } from '../toolMenu/dispatchSchema.js';
import { buildDashboard } from '../../def/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { vizAsTools } from '../vizAsTools.js';
import { actionBuilder, CELL_VALUES_RULE, FILTER_RANGE_RULE } from './action.js';

type Arguments = Record<string, unknown>;

/** The arguments `dispatch` lists. The names are the same with and without the directed walks. */
const LISTED = dispatchSchema(false).properties;

/** The two verbs whose `asOf` the port reads. */
const TAKES_AS_OF: ReadonlySet<string> = new Set(['select', 'filter']);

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
  navigate: { reads: ['viewId', 'field', 'value', 'window', 'sort'], forms: [{ viewId: 'bar', field: 'preset', value: 'focus' }, { viewId: 'bar', window: { x: [1, 2] } }, { viewId: 'bar', sort: [{ field: 'price', dir: 'desc' }] }] },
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

  it.each(DISPATCH_VERBS.map((verb) => ({ verb })))('the line on $verb in the words of the tool names what $verb reads, and no other parameter', ({ verb }) => {
    const lines = DISPATCH_DESCRIPTION.split('\n').filter((line) => line.startsWith(`- ${verb} (`));
    expect(lines).toHaveLength(1);
    const inBrackets = lines[0]!.match(/\([^()]*\)/g)!.join(' ');
    const said = Object.keys(LISTED).filter((name) => new RegExp(`\\b${name}\\b`).test(inBrackets));
    expect(said.sort()).toEqual([...TABLE[verb].reads, ...(TAKES_AS_OF.has(verb) ? ['asOf'] : [])].sort());
  });

  it('every name a verb reads is a name the dispatch schema lists', () => {
    const listed = Object.keys(LISTED);
    for (const verb of DISPATCH_VERBS) for (const name of [...EVERY_VERB, ...TABLE[verb].reads]) expect(listed, `${verb} ${name}`).toContain(name);
  });

  it('every name the dispatch schema lists is read by a verb, except asOf, which the port reads for select and filter', () => {
    const read = new Set([...EVERY_VERB, ...DISPATCH_VERBS.flatMap((verb) => TABLE[verb].reads)]);
    expect(Object.keys(LISTED).filter((name) => !read.has(name))).toEqual(['asOf']);
  });

  it('a name outside a verb\'s row changes nothing about the action that verb builds', () => {
    for (const verb of DISPATCH_VERBS) {
      const row = TABLE[verb];
      const others = Object.keys(LISTED).filter((name) => ![...EVERY_VERB, ...row.reads].includes(name));
      const form = { verb, ...row.forms[0] };
      const withOthers = { ...Object.fromEntries(others.map((name) => [name, 'not read'])), ...form };
      expect(buildAction(withOthers), verb).toEqual(buildAction(form));
    }
  });
});

describe('two refusals the verb table does not reach', () => {
  it('reencode without a string viewId is refused', () => {
    expect(buildAction({ verb: 'reencode', channel: 'x', field: 'price' })).toEqual({ error: 'reencode requires a string viewId' });
  });

  it('describe without a viewId and slot, or with a record that is not an object, is refused', () => {
    expect(buildAction({ verb: 'describe', viewId: 'bar' })).toEqual({ error: 'describe requires a string viewId and slot' });
    for (const record of [['a'], 'a', 1]) {
      expect(buildAction({ verb: 'describe', viewId: 'bar', slot: 'title', record })).toEqual({ error: "describe.record must be an object, or null to go back to the def's words" });
    }
  });

  it('link channels that are not a list of { from, to } names are refused', () => {
    for (const channels of ['x', [null], [{ from: 'x' }], [{ from: 'x', to: 1 }]]) {
      expect(buildAction({ verb: 'link', source: 'a', target: 'b', kind: 'point', response: 'filter', channels })).toEqual({ error: 'link.channels, if given, must be an array of { from, to } channel names' });
    }
  });

  it('a link with response null lands null, falling back to the def\'s rule', () => {
    expect(buildAction({ verb: 'link', source: 'a', target: 'b', kind: 'point', response: null, channels: [{ from: 'x', to: 'y' }] })).toMatchObject({ response: null, channels: [{ from: 'x', to: 'y' }] });
  });

  it('reencode bindings that are not a map of channel to column name are refused', () => {
    for (const bindings of [null, ['x'], 'x', { x: 1 }]) {
      expect(buildAction({ verb: 'reencode', viewId: 'bar', bindings })).toEqual({ error: 'reencode bindings must be an object mapping channel -> column name' });
    }
  });

  it('a link response outside its kind\'s list is refused, naming the list', () => {
    expect(buildAction({ verb: 'link', source: 'a', target: 'b', kind: 'encoding', response: 'filter' })).toEqual({ error: "link.response must be follow | none, or null to fall back to the def's rule" });
    expect(buildAction({ verb: 'link', source: 'a', target: 'b', kind: 'point', response: 'follow' })).toEqual({ error: "link.response must be filter | highlight | navigate | mirror | none, or null to fall back to the def's rule" });
  });
});

describe('the agent\'s filter range takes an end that leaves its value out', () => {
  // CHANGED ON PURPOSE: part one pinned the old sentence and refused every object in `range`. The
  // rule now offers { "exclusive": v }, and each refusal says what is wrong before the rule.
  const rule =
    'filter.range must be [lo, hi] — both numbers, both ISO date strings ("YYYY-MM-DD"), or one bound ' +
    'null for an open-ended range (e.g. [150, null] means "150 or more"); write a bound as {"exclusive": v} ' +
    'to leave v itself out (e.g. [{"exclusive": 150}, null] means "more than 150") — or null to clear';
  const filter = (range: unknown) => buildAction({ verb: 'filter', viewId: 'bar', field: 'price', range });

  it('the rule the model is told is the one exported sentence', () => {
    expect(FILTER_RANGE_RULE).toBe(rule);
  });

  it.each([
    [[20, { exclusive: 30 }]],
    [[{ exclusive: 20 }, null]],
    [[null, { exclusive: '2026-02-01' }]],
    [[{ exclusive: 20 }, { exclusive: 30 }]],
    [['2026-01-01', { exclusive: '2026-02-01' }]],
    // a range with no marker keeps its exact value
    [[20, 30]],
    [[150, null]],
    [[null, '2026-05-31']],
  ])('%j lands as the filter it says', (range) => {
    expect(filter(range)).toEqual({ verb: 'filter', viewId: 'bar', field: 'price', range, cause: { requestedBy: 'agent', computedBy: 'agent' } });
  });

  it.each([
    // the end's own faults are the library's door rule (`endIssue`), named by the end
    // CHANGED ON PURPOSE (range-ends, fix 1): each end fault says what the end is instead (`— got …`), the one owner's wording (`endFault`)
    [[20, { exclusive: 30, x: 1 }], 'the high end: an end that leaves its value out is { exclusive: value } with no other key — got a record'],
    [[{ inclusive: 20 }, 30], 'the low end: each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out — got a record'],
    [[{ exclusive: null }, 30], 'the low end: an end that leaves its value out holds one value, never null — send null alone for no bound on that side — got a record'],
    [[20, { exclusive: { at: 30 } }], 'the high end: an end that leaves its value out holds one plain value (a string, number, boolean or date) — got a record'],
    [[20, { exclusive: [30] }], 'the high end: an end that leaves its value out holds one plain value (a string, number, boolean or date) — got a record'],
    [[[20], 30], 'the low end: each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out — got an array'],
    // the kinds a range holds: a number or a date string, one kind for both ends
    [[{ exclusive: true }, null], 'the low end holds true, which is neither a number nor an ISO date string'],
    [[null, false], 'the high end holds false, which is neither a number nor an ISO date string'],
    [[new Date(0), null], 'the low end holds a date object, which is neither a number nor an ISO date string'],
    [[null, { exclusive: new Date(0) }], 'the high end holds a date object, which is neither a number nor an ISO date string'],
    // the library's one rule for two ends (`src/data/rangeEnd.ts`): finite, documented, in order
    [[Number.NaN, 30], 'the low end is not a number (NaN) — an end is a finite number, or null for no bound on that side'],
    [[20, Number.POSITIVE_INFINITY], 'the high end is infinite (Infinity) — a bound is a finite number, with null for no bound on that side: [20, null] reads "at least 20"'],
    [['Jan 5 2020', null], 'the low end is "Jan 5 2020", which is not a date this library reads — write it in ISO 8601, for example "2020-01-05" or "2020-01-05T10:30:00Z"'],
    [[30, 20], 'the low end (30) is above the high end (20) — a range runs from its low end up to its high end; swap them'],
    [[1, { exclusive: '2026-01-01' }], 'one end is a number and the other a date string'],
    [[1, '2026-01-01'], 'one end is a number and the other a date string'],
    [[null, null], 'both ends are null'],
    [[{ exclusive: 1 }, null, 2], 'it is not a pair of two ends'],
    [150, 'it is not a pair of two ends'],
    [{ exclusive: 150 }, 'it is not a pair of two ends'],
  ])('%j is refused: %s', (range, issue) => {
    expect(filter(range)).toEqual({ error: `filter.range refused — ${issue}. ${rule}` });
  });

  it('a refusal through viz.dispatch says the fault before the rule', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const agent = vizAsTools(session, { as: 'agent' });
    const refused = await agent.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [{ exclusive: 5, inclusive: true }, null] });
    const said = JSON.stringify(refused);
    const fault = said.indexOf('an end that leaves its value out is { exclusive: value } with no other key');
    const ruleAt = said.indexOf('filter.range must be [lo, hi]');
    expect(fault).toBeGreaterThan(-1);
    expect(ruleAt).toBeGreaterThan(-1);
    expect(fault).toBeLessThan(ruleAt);
  });

  it('a cell side holds the same range, one rule for both', () => {
    const cell = (side: unknown) => buildAction({ verb: 'select', viewId: 'bar', fields: ['price', 'category'], values: [side, 'Formal'] });
    expect(cell([20, { exclusive: 30 }])).toMatchObject({ values: [[20, { exclusive: 30 }], 'Formal'] });
  });

  // CHANGED ON PURPOSE: the cell refusal said only the rule, "(one bound may be null; never both)".
  // It now names the side and its fault first, in the range rule's own words, then the rule.
  const cellRule =
    'cell select requires values: the two sides matching fields — each a plain value or a [lo, hi] interval (one bound may be null, ' +
    'never both; a bound may be {"exclusive": v} to leave v out) — or values: null to clear the cell';
  const cellValues = (values: unknown) => buildAction({ verb: 'select', viewId: 'bar', fields: ['price', 'category'], values });

  it('the cell rule the model is told is the one exported sentence', () => {
    expect(CELL_VALUES_RULE).toBe(cellRule);
  });

  it.each([
    [[[20, { exclusive: null }], 'Formal'], 'the x side: the high end: an end that leaves its value out holds one value, never null — send null alone for no bound on that side — got a record'],
    [[[null, null], 'Formal'], 'the x side: both ends are null'],
    [[[1, { exclusive: '2026-01-01' }], 'Formal'], 'the x side: one end is a number and the other a date string'],
    [[[true, null], 'Formal'], 'the x side: the low end holds true, which is neither a number nor an ISO date string'],
    [[20, [5, 'a']], 'the y side: one end is a number and the other a date string'],
    [[20, { at: 5 }], 'the y side is neither a plain value nor a [lo, hi] pair of range ends'],
    [[20], 'values is not a pair of two sides'],
    ['Formal', 'values is not a pair of two sides'],
  ])('cell values %j are refused: %s', (values, issue) => {
    expect(cellValues(values)).toEqual({ error: `cell select refused — ${issue}. ${cellRule}` });
  });

  it('a refused cell side says its fault before the rule', () => {
    const said = (cellValues([[true, null], 'Formal']) as { error: string }).error;
    expect(said.indexOf('the low end holds true')).toBeGreaterThan(-1);
    expect(said.indexOf('the low end holds true')).toBeLessThan(said.indexOf('cell select requires values'));
  });
});

describe('what the agent is handed back for a range that leaves an end out', () => {
  // No agent tool says a range in words: the dispatch answer and whats_here hand back the pair as the
  // commit recorded it, the marker included, and the SQL the session ran — never the range widened.
  it('the dispatch answer and whats_here carry the pair as recorded', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const agent = vizAsTools(session, { as: 'agent' });
    const landed = (await agent.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [{ exclusive: 60 }, null] })) as { ok: boolean; commit: { value: unknown; predicateSQL: string } };
    expect(landed.ok).toBe(true);
    expect(landed.commit.value).toEqual([{ exclusive: 60 }, null]);
    expect(landed.commit.predicateSQL).toBe('("price" > 60)');
    const here = (await agent.call('viz.whats_here')) as { filters: Record<string, unknown>; activeSelections: { value: unknown }[] };
    expect(here.filters['scatter']).toEqual({ kind: 'interval', field: 'price', value: [{ exclusive: 60 }, null] });
    expect(here.activeSelections.map((s) => s.value)).toEqual([[{ exclusive: 60 }, null]]);
  });
});
