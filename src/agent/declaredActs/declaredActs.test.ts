/**
 * The app's meaning table on the agent port: the option and its check (C1, R1,
 * R2), the part `meanings` of `viz.whats_here` (C2, R3), the two description
 * sentences (C3) and `declared` on a landed selection (C4, R1, R4). Made-up
 * content only.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors } from '../index.js';
import type { VizToolsPort } from '../index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../../def/network.fixture.js';
import type { DashboardDef } from '../../def/types.js';
import type { InteractionSession } from '../../session/index.js';
import { MEANING_MAX_CHARACTERS, PHRASE_MAX_CHARACTERS, PHRASES_MAX, readMeanings, type ActMeaning, type Meanings } from '../../meaning/index.js';
import { DISPATCH_MEANINGS_SENTENCE, WHATS_HERE_MEANINGS_SENTENCE } from './descriptions.js';
import { withDeclared } from './answer.js';
import { allCalculations } from '../../calculations/index.js';

type Answer = Record<string, unknown>;
const MENU_DIGEST = 'c87819b33e80425b72b77f7dd58b40aa459ef9d3f5fb864ba2fdea8ee753aecb';
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fresh = (): InteractionSession => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession({ as: 'agent' });
const network = (): InteractionSession => buildDashboard(makeNetworkDef(undefined, {
  relations: NETWORK_RELATIONS,
  capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }],
}), { analyses: allCalculations }).createSession({ as: 'agent' });

/** The fixture's table: `bar` says every kind it makes, `scatter` says none, `cluster` one. */
const TABLE: readonly ActMeaning[] = [
  { viewId: 'bar', kind: 'point', means: 'Keeps only the rows of that category.', phrases: ['only formal ones', 'just the party wear'] },
  { viewId: 'bar', kind: 'interval', means: 'Keeps only the rows whose price falls in that span.' },
  { viewId: 'bar', kind: 'cell', means: 'Keeps only the rows of that category in that price span.' },
  { viewId: 'bar', kind: 'match', means: 'Keeps only the rows of the categories named.', phrases: ['formal or party'] },
  { viewId: 'cluster', kind: 'point', means: 'Keeps only the rows of that cluster.' },
];

async function meaningsFor(session: InteractionSession, table: readonly ActMeaning[] = TABLE): Promise<Meanings> {
  const read = readMeanings(table, (await session.overview()).views);
  if (!read.ok) throw new Error(read.problems.join('\n'));
  return read.meanings;
}

/** The part as the fixture's table makes it: every (view that can be acted on, kind), in view then kind order. */
const UNDECLARED = (viewId: string, kinds: readonly string[]) => kinds.map((kind) => ({ viewId, kind, declared: false }));
const EXPECTED = [
  ...UNDECLARED('scatter', ['point', 'interval', 'cell', 'match']),
  { viewId: 'bar', kind: 'point', means: TABLE[0]!.means, phrases: TABLE[0]!.phrases, from: 'app' },
  { viewId: 'bar', kind: 'interval', means: TABLE[1]!.means, from: 'app' },
  { viewId: 'bar', kind: 'cell', means: TABLE[2]!.means, from: 'app' },
  { viewId: 'bar', kind: 'match', means: TABLE[3]!.means, phrases: TABLE[3]!.phrases, from: 'app' },
  { viewId: 'cluster', kind: 'point', means: TABLE[4]!.means, from: 'app' },
  ...UNDECLARED('cluster', ['interval', 'cell', 'match']),
];

/** Every string anywhere in a value, keys excluded. */
function stringsIn(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) stringsIn(item, out);
  else if (value !== null && typeof value === 'object') for (const item of Object.values(value)) stringsIn(item, out);
  return out;
}

/** A counter of every operation a Proxy is asked, for "no caller code ran". */
function counted<T extends object>(target: T): { proxy: T; calls: () => number } {
  let n = 0;
  const handler = new Proxy({}, { get: (_handler, trap: string) => (...args: unknown[]) => { n++; return (Reflect as unknown as Record<string, (...a: unknown[]) => unknown>)[trap]!(...args); } });
  return { proxy: new Proxy(target, handler as ProxyHandler<T>), calls: () => n };
}

describe('without the option nothing changes', () => {
  it('the menu keeps its digest, and `meanings: undefined` is no option', () => {
    expect(digest(vizAsTools(fresh()).tools())).toBe(MENU_DIGEST);
    expect(digest(vizAsTools(fresh(), { meanings: undefined }).tools())).toBe(MENU_DIGEST);
    expect(digest(vizToolDescriptors({ meanings: false }))).toBe(MENU_DIGEST);
  });

  it('no part `meanings`, `parts` as before, `of` refuses the name, and a landed selection carries no `declared`', async () => {
    const port = vizAsTools(fresh());
    const answer = await port.call('viz.whats_here');
    expect(answer).not.toHaveProperty('meanings');
    expect((answer['parts'] as { part: string }[]).map((row) => row.part)).not.toContain('meanings');
    expect(await port.call('viz.whats_here', { of: ['meanings'] })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' })).not.toHaveProperty('declared');
    expect(withDeclared({ ok: true, verb: 'select', intent: 'probe' } as never, undefined)).toEqual({ ok: true, verb: 'select', intent: 'probe' });
  });
});

describe('C1, R2: only a served table, checked against the session\'s own views when the port is made', () => {
  const NOT_SERVED = new TypeError('meanings must be the table `readMeanings` serves (`vizfootprint/meaning`), from the same copy of the library that made this port');

  it('takes a table read against this session\'s views', async () => {
    const session = fresh();
    expect(() => vizAsTools(session, { meanings: undefined })).not.toThrow();
    const meanings = await meaningsFor(session);
    expect(() => vizAsTools(session, { meanings })).not.toThrow();
  });

  it('refuses anything else before calling any of its methods: a hand-built table, a Proxy, an object made from a served one', async () => {
    const session = fresh();
    const served = await meaningsFor(session);
    let calls = 0;
    const hand = { all: () => { calls++; return served.all(); }, undeclared: () => { calls++; return served.undeclared(); }, of: () => { calls++; }, forView: () => { calls++; return []; } };
    const proxied = counted(served);
    const made = Object.create(served) as Meanings;
    for (const meanings of [hand, proxied.proxy, made, null, 'table', {}, served.all()]) {
      expect(() => vizAsTools(session, { meanings: meanings as Meanings })).toThrow(NOT_SERVED);
    }
    expect(calls).toBe(0);
    expect(proxied.calls()).toBe(0);
  });

  it('refuses a table read against another dashboard\'s views, naming each difference', async () => {
    const elsewhere = await meaningsFor(fresh(), []);
    const read = readMeanings([], [{ viewId: 'genres', selectionKinds: ['point'] }]);
    expect(() => vizAsTools(fresh(), { meanings: (read as { meanings: Meanings }).meanings })).toThrow(new TypeError(
      'meanings was read against other views than this session\'s: the table covers "point" on "genres", which this session\'s views do not offer; ' +
      'the view "scatter" offers "point", which the table was not read against; the view "scatter" offers "interval", which the table was not read against; ' +
      'and 10 more. Read the table against this session\'s overview().views.'));
    expect(() => vizAsTools(fresh(), { meanings: elsewhere })).not.toThrow();
  });

  it('refuses a table read against views that have since changed', async () => {
    const session = fresh();
    const views = (await session.overview()).views.map((view) => view.viewId === 'bar' ? { ...view, selectionKinds: ['point'] } : view);
    const read = readMeanings([], views);
    expect(() => vizAsTools(session, { meanings: (read as { meanings: Meanings }).meanings }))
      .toThrow(new TypeError('meanings was read against other views than this session\'s: the view "bar" offers "interval", which the table was not read against; the view "bar" offers "cell", which the table was not read against; the view "bar" offers "match", which the table was not read against. Read the table against this session\'s overview().views.'));
  });

  it('refuses a session the library did not build', async () => {
    const session = fresh();
    const served = await meaningsFor(session);
    const plain = { ...(Object.create(session) as InteractionSession), id: session.id } as unknown as InteractionSession;
    expect(() => vizAsTools(plain, { meanings: served })).toThrow(new TypeError('meanings requires a session the library built: it reads the session\'s own views'));
  });

  it('what readMeanings serves cannot be edited afterwards: its rows and lists are frozen', async () => {
    const session = fresh();
    const meanings = await meaningsFor(session);
    const port = vizAsTools(session, { meanings });
    const row = meanings.all()[0]!;
    expect(() => { (row as { means: string }).means = 'changed by the host'; }).toThrow(TypeError);
    expect(() => { (row.phrases as string[]).push('a phrase added later'); }).toThrow(TypeError);
    expect(() => { (meanings.all() as unknown[]).pop(); }).toThrow(TypeError);
    expect(() => { (meanings.undeclared() as unknown[]).push({ viewId: 'bar', kind: 'point' }); }).toThrow(TypeError);
    expect((await port.call('viz.whats_here', { of: ['meanings'] }))['meanings']).toEqual(EXPECTED);
  });
});

describe('R1: a meaning names the exact address an act lands on', () => {
  it('a row about a view whose acts land on its layers is refused, naming the view and its layers', async () => {
    const session = network();
    const meanings = await meaningsFor(session, [{ viewId: 'net', kind: 'neighbourhood', means: 'Keeps only the ties around that node.' }]);
    expect(() => vizAsTools(session, { meanings })).toThrow(new TypeError(
      'meanings declares a meaning for a view whose acts land on its layers: "net" (its acts land on "net~nodes", "net~edges"). A meaning cannot name a layer yet: remove the row.'));
  });

  it('its kinds are listed `declared: false`, and acts on its layers carry no `declared`', async () => {
    const session = network();
    const port = vizAsTools(session, { meanings: await meaningsFor(session, []) });
    expect((await port.call('viz.whats_here', { of: ['meanings'] }))['meanings']).toEqual(UNDECLARED('net', ['point', 'neighbourhood', 'match']));
    const walk = await port.call('viz.dispatch', { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu' });
    const pick = await port.call('viz.dispatch', { verb: 'select', viewId: 'net~nodes', field: 'id', value: 'flu' });
    for (const answer of [walk, pick]) {
      expect(answer['ok']).toBe(true);
      expect(answer).not.toHaveProperty('declared');
    }
  });
});

describe('C2, R3: the part `meanings`', () => {
  it('one entry per (view that can be acted on, kind), in view then kind order; an undeclared kind is listed, never left out', async () => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    const answer = await port.call('viz.whats_here');
    expect(answer['meanings']).toEqual(EXPECTED);
    // the last part, and its row in `parts`
    expect(Object.keys(answer).filter((key) => key !== 'ok' && key !== 'basis').at(-1)).toBe('meanings');
    // its policy is `views`'s: the entries follow each view's kinds at the answer
    const parts = answer['parts'] as { part: string }[];
    expect(parts.at(-1)).toEqual({ part: 'meanings', scope: 'turn', stability: 'volatile', cacheClass: 'volatile' });
    expect(parts.at(-1)).toEqual({ ...parts.find((row) => row.part === 'views'), part: 'meanings' });
    // `of` serves it alone, or leaves it out
    const only = await port.call('viz.whats_here', { of: ['meanings'] });
    expect(only['meanings']).toEqual(EXPECTED);
    expect(only).not.toHaveProperty('views');
    expect(await port.call('viz.whats_here', { of: ['columns'] })).not.toHaveProperty('meanings');
    expect(await port.call('viz.whats_here', { of: ['bogus'] })).toMatchObject({ ok: false, detail: expect.stringMatching(/the parts are .*, parts, meanings$/) });
  });

  it('`views` keeps its bytes with the option, and the only text added is the app\'s own or the fixed label', async () => {
    const session = fresh();
    const plain = await vizAsTools(fresh()).call('viz.whats_here', { of: ['views'] });
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    expect(JSON.stringify((await port.call('viz.whats_here', { of: ['views'] }))['views'])).toBe(JSON.stringify(plain['views']));
    const allowed = new Set([...TABLE.flatMap((row) => [row.viewId, row.kind, row.means, ...(row.phrases ?? [])]), 'app', 'scatter', 'interval', 'cell', 'match']);
    for (const text of stringsIn((await port.call('viz.whats_here', { of: ['meanings'] }))['meanings'])) expect(allowed.has(text)).toBe(true);
  });

  it('a view mounted again with other encodings changes the part, as its policy row says it may', async () => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    const first = await port.call('viz.whats_here');
    expect(session.mountView('bar', { capabilities: { canProbe: true, encodings: ['point'] } })).toEqual({ ok: true });
    const after = await port.call('viz.whats_here', { since: first['asOf'] });
    // a view that offers `point` also offers `match`; `interval` and `cell` are gone
    expect(after['meanings']).toEqual(EXPECTED.filter((entry) => entry.viewId !== 'bar' || entry.kind === 'point' || entry.kind === 'match'));
    expect(after['omitted'] ?? []).not.toContainEqual({ part: 'meanings', reason: 'unchanged-since' });
    expect((first['parts'] as { part: string; cacheClass: string }[]).at(-1)).toMatchObject({ part: 'meanings', cacheClass: 'volatile' });
  });

  it('one list of parts in every refusal: a budgeted port names `meanings` as the plain port does', async () => {
    const session = fresh();
    const meanings = await meaningsFor(session);
    const listsOf = async (port: VizToolsPort): Promise<string[]> => {
      const lists: string[] = [];
      for (const of of [['meaningz'], 'meanings', [7]]) {
        const refusal = await port.call('viz.whats_here', { of });
        expect(refusal['ok']).toBe(false);
        lists.push(String(refusal['detail']).replace(/^.*the parts are:? /i, '').replace(/\.$/, ''));
      }
      return lists;
    };
    const budget = (on: InteractionSession) => {
      const grant = Object.freeze({ session: on, reader: 'reader', revision: on.revision, overviewPartSizes: true });
      return { overviewMaxBytes: 65_536, readPosition: (() => grant) as never };
    };
    const plain = await listsOf(vizAsTools(session, { meanings }));
    const budgeted = await listsOf(vizAsTools(session, { meanings, ...budget(session) }));
    const paging = await listsOf(vizAsTools(session, { meanings, ...budget(session), pathEventPaging: true }));
    for (const list of [...plain, ...budgeted, ...paging]) expect(list).toBe(plain[0]);
    expect(plain[0]).toMatch(/, parts, meanings$/);
    // without the option neither names it
    const other = fresh();
    for (const list of [...await listsOf(vizAsTools(fresh())), ...await listsOf(vizAsTools(other, budget(other)))]) {
      expect(list).toMatch(/, parts$/);
    }
  });

  it('`since` leaves it out as unchanged once held', async () => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    const first = await port.call('viz.whats_here');
    await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const delta = await port.call('viz.whats_here', { since: first['asOf'] });
    expect(delta).not.toHaveProperty('meanings');
    expect(delta['omitted']).toContainEqual({ part: 'meanings', reason: 'unchanged-since' });
  });

  it('under a byte budget it is the first part left out: 120 views × 4 kinds at the bounds, 65,536 bytes', async () => {
    const ids = Array.from({ length: 120 }, (_, i) => `view${String(i).padStart(3, '0')}`);
    const def = {
      data: { films: { rows: [{ genre: 'Drama', year: 1994 }] } },
      defaultTable: 'films',
      actors: Object.fromEntries(ids.map((viewId) => [viewId, { actor: 'user' as const }])),
      capabilities: ids.map((viewId) => ({ viewId, canProbe: true, encodings: ['point', 'interval', 'cell', 'match'] as const })),
    } as unknown as DashboardDef;
    const session = buildDashboard(def, { analyses: allCalculations }).createSession({ as: 'agent' });
    const longest = (n: number, i: number) => `${String(i).padStart(4, '0')} ${'x'.repeat(n - 5)}`;
    const table: ActMeaning[] = ids.flatMap((viewId, v) => ['point', 'interval', 'cell', 'match'].map((kind, k) => ({
      viewId, kind, means: longest(MEANING_MAX_CHARACTERS, v * 4 + k),
      phrases: Array.from({ length: PHRASES_MAX }, (_, p) => longest(PHRASE_MAX_CHARACTERS, p)),
    })));
    const meanings = await meaningsFor(session, table);
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
    const port: VizToolsPort = vizAsTools(session, { overviewMaxBytes: 65_536, readPosition: (() => grant) as never, meanings });
    const reply = await port.call('viz.whats_here');
    expect(reply['ok']).toBe(true);
    expect((reply['views'] as unknown[]).length).toBe(120);
    expect(reply).not.toHaveProperty('meanings');
    expect((reply['omitted'] as { part: string; reason: string }[]).find((row) => row.part === 'meanings')).toMatchObject({ reason: 'over-budget' });
  });

  it('under a byte budget it is whole, or not at all', async () => {
    const session = fresh();
    const meanings = await meaningsFor(session);
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
    let whole = 0;
    let dropped = 0;
    for (const cap of [512, 1_024, 2_048, 4_096, 8_192, 16_384, 65_536, 131_072]) {
      const port: VizToolsPort = vizAsTools(session, { overviewMaxBytes: cap, readPosition: (() => grant) as never, meanings });
      const reply = await port.call('viz.whats_here', { of: ['views', 'meanings'] });
      if (reply['ok'] !== true) continue;
      if (reply['meanings'] === undefined) {
        dropped++;
        expect(JSON.stringify(reply['omitted'])).toContain('"meanings"');
        expect(JSON.stringify(reply)).not.toContain(TABLE[0]!.means);
      } else {
        whole++;
        expect(reply['meanings']).toEqual(EXPECTED);
      }
    }
    expect(whole).toBeGreaterThan(0);
    expect(dropped).toBeGreaterThan(0);
  });

  it('a port with path-event paging serves it too', async () => {
    const session = fresh();
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, pathEvents: true });
    const port = vizAsTools(session, { overviewMaxBytes: 131_072, readPosition: (() => grant) as never, pathEventPaging: true, meanings: await meaningsFor(session) });
    expect((await port.call('viz.whats_here', { of: ['meanings'] }))['meanings']).toEqual(EXPECTED);
    expect(await port.call('viz.whats_here', { of: ['bogus'] })).toMatchObject({ ok: false });
    port.pathEventPaging?.dispose();
  });
});

describe('C3: two sentences, only with the option', () => {
  it('whats_here and dispatch end with their sentence; every other descriptor keeps its bytes', async () => {
    const session = fresh();
    const plain = vizAsTools(fresh()).tools();
    const tools = vizAsTools(session, { meanings: await meaningsFor(session) }).tools();
    expect(tools).toEqual(vizToolDescriptors({ meanings: true }));
    for (const [i, tool] of tools.entries()) {
      const before = plain[i]!;
      const added = tool.name === 'viz.whats_here' ? WHATS_HERE_MEANINGS_SENTENCE : tool.name === 'viz.dispatch' ? DISPATCH_MEANINGS_SENTENCE : '';
      expect(tool).toEqual({ ...before, description: before.description + added });
    }
  });

  it('the sentences name the part and the app as the source, say nothing of `acts`, and state no reason a person had', () => {
    for (const sentence of [WHATS_HERE_MEANINGS_SENTENCE, DISPATCH_MEANINGS_SENTENCE]) {
      expect(sentence).toContain('`meanings`');
      expect(sentence).toContain('from: app');
      expect(sentence).not.toContain('`acts`');
      expect(sentence).not.toMatch(/\b(because|why|wants?|wanted|intends?|in order to|so that|reason|motive)\b/i);
    }
  });
});

describe('C4, R4: a landed selection answers the app\'s meaning of the act just made', () => {
  const ACTS = [
    ['point', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' }],
    ['interval', { verb: 'filter', viewId: 'bar', field: 'price', range: [60, 120] }],
    ['cell', { verb: 'select', viewId: 'bar', fields: ['price', 'category'], values: [[60, 120], 'Formal'] }],
    ['match', { verb: 'select', viewId: 'bar', field: 'category', values: ['Formal', 'Party'] }],
  ] as const;

  it.each(ACTS)('%s on a view with a declared meaning', async (kind, act) => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    const plain = await vizAsTools(fresh()).call('viz.dispatch', act);
    const answer = await port.call('viz.dispatch', act);
    expect((answer['commit'] as { kind: string }).kind).toBe(kind);
    expect(answer['declared']).toEqual({ means: TABLE.find((row) => row.viewId === 'bar' && row.kind === kind)!.means, from: 'app' });
    const { declared: _declared, ...facts } = answer;
    expect(Object.keys(facts)).toEqual(Object.keys(plain));
  });

  it.each(ACTS)('%s on a view with no declared meaning answers no `declared`', async (_kind, act) => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    const answer = await port.call('viz.dispatch', { ...act, viewId: 'scatter' });
    expect(answer['ok']).toBe(true);
    expect(answer).not.toHaveProperty('declared');
  });

  it('R4: a match that excludes, or names no value, answers no `declared`', async () => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    for (const act of [
      { verb: 'select', viewId: 'bar', field: 'category', values: ['Formal'], exclude: true },
      { verb: 'select', viewId: 'bar', field: 'category', values: [] },
    ]) {
      const answer = await port.call('viz.dispatch', act);
      expect(answer['ok']).toBe(true);
      expect((answer['commit'] as { kind: string }).kind).toBe('match');
      expect(answer).not.toHaveProperty('declared');
    }
  });

  it('a clear, a refusal and any other verb answer no `declared`', async () => {
    const session = fresh();
    const port = vizAsTools(session, { meanings: await meaningsFor(session) });
    await port.call('viz.dispatch', ACTS[0][1]);
    const cleared = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: null });
    expect(cleared['ok']).toBe(true);
    expect(cleared).not.toHaveProperty('declared');
    const refused = await port.call('viz.dispatch', { verb: 'select', viewId: 'display', field: 'category', value: 'Formal' });
    expect(refused['ok']).toBe(false);
    expect(refused).not.toHaveProperty('declared');
    expect(await port.call('viz.dispatch', { verb: 'annotate', target: 'bar', note: 'a made-up note' })).not.toHaveProperty('declared');
    expect(await port.call('viz.dispatch', { verb: 'navigate', viewId: 'bar' })).not.toHaveProperty('declared');
  });
});
