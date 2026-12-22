/**
 * LAW 8: an edge may say which of its ends is the source and which the target.
 * Every refusal is followed here: the fix its sentence names is applied, and
 * the definition is accepted. A definition with no `end` says nothing new.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, defFeatures, validateDashboardDef } from './index.js';
import type { DashboardDef, EdgeEnd, RelationDecl } from './index.js';
import { declaredEnds, declaresDirection, neighbourhoodEndpoints, relationsFrom } from './relations.js';
import { vizAsTools } from '../agent/index.js';

/** A small bakery: each step turns one item into another, on one oven, checked by one baker. */
const bakery = (relations: readonly RelationDecl[]): DashboardDef => ({
  data: {
    items: { rows: [{ item: 'flour' }, { item: 'dough' }, { item: 'bread' }], key: 'item' },
    ovens: { rows: [{ oven: 'stone' }], key: 'oven' },
    steps: { rows: [{ uses: 'flour', makes: 'dough', also: null, from_oven: 'stone', to_oven: 'stone' }] },
    swaps: { rows: [{ uses: 'flour', makes: 'bread' }] },
  },
  actors: { v: { actor: 'user' } },
  defaultTable: 'items',
  relations,
});
const rel = (column: string, end?: EdgeEnd, table = 'items', edges = 'steps'): RelationDecl =>
  ({ from: { table: edges, column }, to: { table, column: table === 'items' ? 'item' : 'oven' }, ...(end !== undefined && { end }) });
const problemsOf = (...relations: RelationDecl[]): readonly string[] => validateDashboardDef(bakery(relations));

describe('law 8: an edge declares both of its ends or neither', () => {
  it('accepts a pair with a direction in either order, and a pair with none', () => {
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'))).toEqual([]);
    expect(problemsOf(rel('makes', 'target'), rel('uses', 'source'))).toEqual([]);
    expect(problemsOf(rel('uses'), rel('makes'))).toEqual([]);
    expect(problemsOf(rel('uses'))).toEqual([]); // a plain join is not an edge, and needs no end
  });

  it('refuses a word that is not an end, and says the two that are', () => {
    expect(problemsOf(rel('uses', 'start' as EdgeEnd), rel('makes', 'target'))).toEqual(['relations[0].end must be one of source|target']);
    for (const end of [null, '', 'Source', true]) {
      expect(problemsOf(rel('uses', end as EdgeEnd), rel('makes', 'target')), String(end)).toEqual(['relations[0].end must be one of source|target']);
    }
  });

  it('refuses one end of a pair, naming the other relation; either fix it names is accepted', () => {
    expect(problemsOf(rel('uses', 'source'), rel('makes'))).toEqual([
      'relations[1] declares no end, and relations[0] declares end "source" for the same edge; declare end: "target" on relations[1], or remove the end on relations[0]',
    ]);
    expect(problemsOf(rel('uses'), rel('makes', 'target'))).toEqual([
      'relations[0] declares no end, and relations[1] declares end "target" for the same edge; declare end: "source" on relations[0], or remove the end on relations[1]',
    ]);
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'))).toEqual([]);
    expect(problemsOf(rel('uses'), rel('makes'))).toEqual([]);
  });

  it('refuses the same end twice; changing either one is accepted', () => {
    for (const end of ['source', 'target'] as const) {
      const other = end === 'source' ? 'target' : 'source';
      expect(problemsOf(rel('uses', end), rel('makes', end))).toEqual([
        `relations[0] and relations[1] both declare end "${end}", and an edge has one source and one target; declare end: "${other}" on one of them`,
      ]);
      expect(problemsOf(rel('uses', other), rel('makes', end))).toEqual([]);
      expect(problemsOf(rel('uses', end), rel('makes', other))).toEqual([]);
    }
  });

  it('refuses an end with no other end; declaring the column at the other end, or removing it, is accepted', () => {
    expect(problemsOf(rel('uses', 'source'))).toEqual([
      'relations[0].end "source": no other relation points from "steps" at "items.item", and an edge has two ends; declare the column at its other end with end: "target", or remove this end',
    ]);
    // the two ends of an edge name ONE table: a column pointing at another table is not this edge's other end
    expect(problemsOf(rel('uses', 'source'), rel('from_oven', 'target', 'ovens'))).toHaveLength(2);
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'))).toEqual([]);
    expect(problemsOf(rel('uses'))).toEqual([]);
  });

  it('refuses a direction where three columns name one key; keeping two, or removing every end, is accepted', () => {
    const said = ['relations[1].end "source": "steps" points at "items.item" through 3 columns (also, uses, makes), and an edge has two ends; keep the two relations that are its ends, or remove every end'];
    expect(problemsOf(rel('also'), rel('uses', 'source'), rel('makes', 'target'))).toEqual(said);
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'))).toEqual([]);
    expect(problemsOf(rel('also'), rel('uses'), rel('makes'))).toEqual([]);
  });

  it('one column cannot be both ends: that is the same relation twice, which law 3 refuses', () => {
    expect(problemsOf(rel('uses', 'source'), rel('uses', 'target'))).toEqual([expect.stringContaining('repeats the edge')]);
  });

  it('judges two edges of one table one at a time', () => {
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'), rel('from_oven', 'source', 'ovens'), rel('to_oven', 'target', 'ovens'))).toEqual([]);
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'), rel('from_oven', undefined, 'ovens'), rel('to_oven', undefined, 'ovens'))).toEqual([]);
    const both = problemsOf(rel('uses', 'source'), rel('makes'), rel('from_oven', 'target', 'ovens'), rel('to_oven', 'target', 'ovens'));
    expect(both).toHaveLength(2);
    expect(both[0]).toContain('relations[1] declares no end');
    expect(both[1]).toContain('relations[2] and relations[3] both declare end "target"');
  });

  it('refuses the same two columns pointing two ways at two tables; swapping the ends of either pair is accepted', () => {
    const items = [rel('uses', 'source'), rel('makes', 'target')];
    const ovens = [rel('makes', 'source', 'ovens'), rel('uses', 'target', 'ovens')];
    expect(problemsOf(...items, ...ovens)).toEqual([
      'relations[2] declares end "source", and relations[1] declares end "target" for the same column "steps.makes"; the same two columns point one way at every table they name, so swap the ends of relations[2] and relations[3]',
    ]);
    expect(problemsOf(...ovens, ...items)).toEqual([
      'relations[2] declares end "source", and relations[1] declares end "target" for the same column "steps.uses"; the same two columns point one way at every table they name, so swap the ends of relations[2] and relations[3]',
    ]);
    expect(problemsOf(...items, rel('makes', 'target', 'ovens'), rel('uses', 'source', 'ovens'))).toEqual([]);
  });

  it('refuses two columns with ends at one table and none at another; declaring them there, or removing the ends it names, is accepted', () => {
    const said = (i: number, j: number, twin: number, end: EdgeEnd, other: EdgeEnd, column: string, ended: string) =>
      `relations[${i}] declares no end, and relations[${twin}] declares end "${end}" for the same column "steps.${column}"; the same two columns point one way at every table they name, so declare end: "${end}" on relations[${i}] and end: "${other}" on relations[${j}], or remove the ends on ${ended}`;
    const items = [rel('uses', 'source'), rel('makes', 'target')];
    const plain = [rel('makes', undefined, 'ovens'), rel('uses', undefined, 'ovens')];
    expect(problemsOf(...items, ...plain)).toEqual([said(2, 3, 1, 'target', 'source', 'makes', 'relations[0], relations[1]')]);
    expect(problemsOf(...plain, ...items)).toEqual([said(0, 1, 3, 'target', 'source', 'makes', 'relations[2], relations[3]')]);
    expect(problemsOf(...items, rel('makes', 'target', 'ovens'), rel('uses', 'source', 'ovens'))).toEqual([]);
    expect(problemsOf(rel('uses'), rel('makes'), ...plain)).toEqual([]);
  });

  it('two edge tables may use the same column names and point as they like, and one that says nothing hides no other', () => {
    const swaps = (uses?: EdgeEnd, makes?: EdgeEnd) => [rel('uses', uses, 'items', 'swaps'), rel('makes', makes, 'items', 'swaps')];
    const steps = [rel('uses', 'source'), rel('makes', 'target')];
    expect(problemsOf(...steps, ...swaps())).toEqual([]);
    expect(problemsOf(...steps, ...swaps('target', 'source'))).toEqual([]);
    // the first two columns judged declare nothing; the ones after them still disagree
    expect(problemsOf(...swaps(), ...steps, rel('uses', 'target', 'ovens'), rel('makes', 'source', 'ovens'))).toEqual([expect.stringContaining('swap the ends of relations[4] and relations[5]')]);
  });

  it('compares two edges only when each one stands on its own', () => {
    const half = [rel('uses', 'source'), rel('makes')];
    expect(problemsOf(...half, rel('uses', 'target', 'ovens'), rel('makes', 'source', 'ovens'))).toEqual([expect.stringContaining('relations[1] declares no end, and relations[0] declares end "source" for the same edge')]);
  });

  it('the same two columns walk one way in every order of declaration, and other columns may point as they like', () => {
    const four = [rel('uses', 'source'), rel('makes', 'target'), rel('uses', 'source', 'ovens'), rel('makes', 'target', 'ovens')];
    for (const [a, b, c, d] of [[0, 1, 2, 3], [3, 2, 1, 0], [2, 1, 0, 3], [1, 3, 0, 2]] as const) {
      const order = [four[a]!, four[b]!, four[c]!, four[d]!];
      expect(problemsOf(...order)).toEqual([]);
      for (const column of ['uses', 'makes']) expect(neighbourhoodEndpoints(order as never, 'steps', column)).toMatchObject({ directed: ['uses', 'makes'] });
    }
    // `makes` ends one edge and starts the next: two edges over different columns
    expect(problemsOf(rel('uses', 'source'), rel('makes', 'target'), rel('makes', 'source', 'ovens'), rel('also', 'target', 'ovens'))).toEqual([]);
  });

  it('judges the pair only when each relation stands on its own, so one mistake is one sentence', () => {
    expect(problemsOf(rel('uses', 'source'), { ...rel('makes'), kind: 'many' as never })).toEqual([expect.stringContaining('relations[1].kind must be one of')]);
  });
});

describe('a declared direction, read back', () => {
  const directed = [{ ...rel('makes', 'target'), label: 'makes' }, { ...rel('uses', 'source'), label: 'uses' }];

  it('stands beside the label in the overview and in what an assistant reads', async () => {
    const session = buildDashboard(bakery(directed)).createSession({ as: 'agent' });
    const served = [
      { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, kind: 'many-to-one', label: 'makes', end: 'target' },
      { from: { table: 'steps', column: 'uses' }, to: { table: 'items', column: 'item' }, kind: 'many-to-one', label: 'uses', end: 'source' },
    ];
    expect((await session.overview()).relations).toEqual(served);
    expect(await vizAsTools(session, { as: 'agent' }).call('viz.whats_here', { of: ['relations'] })).toMatchObject({ relations: served });
  });

  it('is on the card that says what a dashboard can do, and absent there when undeclared', () => {
    const ends = (...relations: RelationDecl[]) => defFeatures(buildDashboard(bakery(relations))).relations;
    expect(ends(...directed).map((r) => r.end)).toEqual(['target', 'source']);
    for (const relation of ends(rel('uses'), rel('makes'))) expect(relation).not.toHaveProperty('end');
  });

  it('is part of the definition: declaring it moves the revision', () => {
    expect(buildDashboard(bakery(directed)).revision).not.toBe(buildDashboard(bakery([rel('makes'), rel('uses')])).revision);
  });

  it('puts the source column first, whichever was declared first and whichever the gesture names', async () => {
    const relationsOf = (...r: RelationDecl[]) => buildDashboard(bakery(r)).createSession().overview().then((o) => o.relations);
    const targetFirst = await relationsOf(...directed);
    const sourceFirst = await relationsOf(directed[1]!, directed[0]!);
    for (const column of ['uses', 'makes']) {
      expect(neighbourhoodEndpoints(targetFirst, 'steps', column)).toEqual({ fields: ['makes', 'uses'], directed: ['uses', 'makes'] });
      expect(neighbourhoodEndpoints(sourceFirst, 'steps', column)).toEqual({ fields: ['uses', 'makes'], directed: ['uses', 'makes'] });
    }
    expect(relationsFrom(targetFirst, 'steps', 'items')).toHaveLength(2);
    expect(declaresDirection(targetFirst)).toBe(true);
    expect(declaresDirection(await relationsOf(rel('uses'), rel('makes')))).toBe(false);
    expect(declaresDirection([])).toBe(false);
  });
});

describe('three edges over three columns', () => {
  const edge = (from: string, to: string, table: string) => [from, to].map((column) => ({ kind: 'many-to-one' as const, from: { table: 'moves', column }, to: { table, column: 'id' } }));
  const named = (relations: ReturnType<typeof edge>, columns: readonly string[]) => columns.map((column) => (neighbourhoodEndpoints(relations, 'moves', column) as { fields: readonly string[] }).fields);

  it('no column names the edge declared last, and a column of its own does', () => {
    const first = [...edge('s', 't', 'shops'), ...edge('t', 'u', 'depots')];
    expect(named([...first, ...edge('s', 'u', 'farms')], ['s', 't', 'u'])).toEqual([['s', 't'], ['s', 't'], ['t', 'u']]);
    expect(named([...first, ...edge('s', 'own', 'farms')], ['own'])).toEqual([['s', 'own']]);
  });
});

describe('the declared ends of an edge, for whoever names both tables', () => {
  it('names the two columns whichever was declared first, and what the relations call them', () => {
    const ends = [{ ...rel('makes', 'target'), label: 'result' }, { ...rel('uses', 'source'), label: '' }, rel('from_oven', 'source', 'ovens'), rel('to_oven', 'target', 'ovens')];
    expect(declaredEnds(ends, 'steps', 'items')).toEqual({ source: 'uses', target: 'makes', labels: { target: 'result' } });
    expect(declaredEnds([{ ...rel('uses', 'source'), label: 'ingredient' }, rel('makes', 'target')], 'steps', 'items')).toEqual({ source: 'uses', target: 'makes', labels: { source: 'ingredient' } });
    expect(declaredEnds(ends, 'steps', 'ovens')).toEqual({ source: 'from_oven', target: 'to_oven' });
  });

  it('answers nothing where no direction is declared between these two tables', () => {
    expect(declaredEnds([rel('uses'), rel('makes')], 'steps', 'items')).toBeUndefined();
    expect(declaredEnds([rel('uses', 'source'), rel('makes', 'target')], 'swaps', 'items')).toBeUndefined();
    expect(declaredEnds([rel('uses', 'source')], 'steps', 'items')).toBeUndefined(); // no definition holds one end alone, but a wire may
    expect(declaredEnds([rel('makes', 'target')], 'steps', 'items')).toBeUndefined();
  });
});
