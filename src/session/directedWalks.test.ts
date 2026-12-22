/**
 * THE TWO WALKS THAT FOLLOW THE EDGES: `'downstream'` is everything the seed
 * reaches along the edges, `'upstream'` everything that reaches the seed. The
 * generated maps below are judged against a plain reading of that sentence and
 * against the predicate a recorded walk lands.
 */
import { describe, expect, it } from 'vitest';
import type { DirectedDerivation, Row } from '../data/index.js';
import { clauseMatcher } from '../data/predicate.js';
import { makeRng } from '../fdr/index.js';
import { directedIds, walkNeighbourhood, walkRefusal } from './neighbourhood.js';
import { isDirectedWalk, isKnownWalk, walksOffered } from './walkNames.js';
import { probeClause } from './wire.js';

const ENDS = ['uses', 'makes'] as const;
/** flour and water make dough, dough makes bread and pizza, bread makes toast; jam is made of nothing here. */
const STEPS: readonly Row[] = [
  { uses: 'flour', makes: 'dough' },
  { uses: 'water', makes: 'dough' },
  { uses: 'dough', makes: 'bread' },
  { uses: 'dough', makes: 'pizza' },
  { uses: 'bread', makes: 'toast' },
];

describe('the directed walks on a small bakery', () => {
  it('upstream is what leads to the seed, downstream what the seed leads to: the seed first, then distance, then row order', () => {
    expect(directedIds(STEPS, ENDS, 'dough', 'upstream')).toEqual({ ids: ['dough', 'flour', 'water'], hops: 1 });
    expect(directedIds(STEPS, ENDS, 'dough', 'downstream')).toEqual({ ids: ['dough', 'bread', 'pizza', 'toast'], hops: 2 });
    expect(directedIds(STEPS, ENDS, 'toast', 'upstream')).toEqual({ ids: ['toast', 'bread', 'dough', 'flour', 'water'], hops: 3 });
    expect(directedIds(STEPS, ENDS, 'toast', 'downstream')).toEqual({ ids: ['toast'], hops: 0 });
    expect(directedIds(STEPS, ENDS, 'jam', 'upstream')).toEqual({ ids: ['jam'], hops: 0 });
  });

  it('goes round a circle once', () => {
    const circle = [{ uses: 'a', makes: 'b' }, { uses: 'b', makes: 'c' }, { uses: 'c', makes: 'a' }];
    expect(directedIds(circle, ENDS, 'a', 'downstream')).toEqual({ ids: ['a', 'b', 'c'], hops: 2 });
    expect(directedIds(circle, ENDS, 'a', 'upstream')).toEqual({ ids: ['a', 'c', 'b'], hops: 2 });
  });

  it('records the walk by its own name, in the key order of every walk, with no `to`', () => {
    const out = walkNeighbourhood(STEPS, ENDS, { seed: 'dough', derivation: 'downstream' }, ENDS);
    expect(JSON.stringify(out)).toBe('{"ok":true,"body":{"seed":"dough","derivation":"downstream","hops":2,"ids":["dough","bread","pizza","toast"]}}');
  });

  it('refuses what a component refuses, in the same words', () => {
    expect(walkRefusal({ seed: 'dough', derivation: 'upstream', hops: 2 })).toBe('select.walk.hops is only asked of an "ego" walk — an "upstream" walk answers its own distance, so it cannot also be told one');
    expect(walkRefusal({ seed: 'dough', derivation: 'downstream', to: 'toast' })).toBe('select.walk.to is only asked of a "path" walk — a "downstream" walk has no far end to name');
  });

  it('past two hops names the walk that goes further, each way; without a direction only the component can', () => {
    const far = { seed: 'dough', derivation: 'ego', hops: 3 as 1 | 2 } as const;
    const policy = 'select.walk.hops must be 1 or 2 — past two hops an ego set is most of any real graph (a policy of this build, not a limit of the walk); ';
    expect(walkNeighbourhood(STEPS, ENDS, far, ENDS)).toEqual({
      ok: false,
      rejected: `${policy}ask for "component" (everything joined to the seed, either way) instead, or, where the edge declares a direction, for "downstream" (everything the seed leads to) or "upstream" (everything that leads to it)`,
    });
    expect(walkNeighbourhood(STEPS, ENDS, far)).toEqual({ ok: false, rejected: `${policy}for everything the seed can reach, ask for the "component"` });
  });

  it('is refused over an edge that declares no direction, and never run as another walk', () => {
    expect(walkNeighbourhood(STEPS, ENDS, { seed: 'dough', derivation: 'upstream' })).toEqual({
      ok: false,
      rejected: 'select.walk.derivation "upstream" follows each edge from its source to its target, and the relations of "uses" and "makes" do not say which is which; declare end: "source" on the relation the edges start from and end: "target" on the other, or ask for the "component", which follows an edge either way',
    });
  });

  it('the door lists the names this edge can run when it refuses one nobody knows', () => {
    const lasso = { seed: 'dough', derivation: 'lasso' as 'ego' };
    expect(walkNeighbourhood(STEPS, ENDS, lasso, ENDS)).toMatchObject({ ok: false, rejected: expect.stringContaining('"component", "upstream", "downstream"') });
    expect(walkNeighbourhood(STEPS, ENDS, lasso)).toMatchObject({ ok: false, rejected: expect.not.stringContaining('upstream') });
  });

  it('names the walk when its answer is more than a commit records', () => {
    const fan = Array.from({ length: 10_000 }, (_, i) => ({ uses: 'flour', makes: `loaf ${i}` }));
    expect(walkNeighbourhood(fan, ENDS, { seed: 'flour', derivation: 'downstream' }, ENDS)).toEqual({
      ok: false,
      rejected: 'everything downstream of "flour" holds 10,001 nodes, past the 10,000 one commit records — filter the edges first, or select by a column instead',
    });
    expect(walkNeighbourhood(fan, ENDS, { seed: 'flour', derivation: 'upstream' }, ENDS)).toMatchObject({ ok: true, body: { hops: 0, ids: ['flour'] } });
  });
});

describe('the names', () => {
  it('the two directed names are offered only where a direction is declared, and are always known', () => {
    expect(walksOffered(false)).toEqual(['ego', 'path', 'component']);
    expect(walksOffered(true)).toEqual(['ego', 'path', 'component', 'upstream', 'downstream']);
    for (const name of walksOffered(true)) expect(isKnownWalk(name)).toBe(true);
    expect(walksOffered(true).filter(isDirectedWalk)).toEqual(['upstream', 'downstream']);
    for (const not of ['lasso', 'constructor', '', null, undefined, 1, ['upstream']]) expect([isKnownWalk(not), isDirectedWalk(not)]).toEqual([false, false]);
    expect(walkRefusal({ seed: 'a', derivation: 'lasso' as 'ego' }, true)).toBe('select.walk.derivation must be one of "ego", "path", "component", "upstream", "downstream" — "lasso" is not a walk this build knows how to run');
  });
});

describe('generated maps', () => {
  type Edge = { readonly from: string; readonly to: string };
  /** Distances by relaxing every edge until nothing moves: a second way to say "reaches", sharing no code with the walk. */
  function distances(edges: readonly Edge[], seed: string): Map<string, number> {
    const far = new Map([[seed, 0]]);
    for (let moved = true; moved; ) {
      moved = false;
      for (const { from, to } of edges) {
        const through = (far.get(from) ?? Infinity) + 1;
        if (through < (far.get(to) ?? Infinity)) {
          far.set(to, through);
          moved = true;
        }
      }
    }
    return far;
  }

  it('a directed walk records what it reaches, and keeps exactly the edge rows it walked', () => {
    const rng = makeRng(8128);
    const met = { circles: 0, selfEdges: 0, repeats: 0, missingEnds: 0, loneSeeds: 0, kept: 0, dropped: 0 };
    for (let map = 0; map < 500; map++) {
      const names = Array.from({ length: 1 + Math.floor(rng.next() * 9) }, (_, i) => `n${i}`);
      const name = (): string | null => (rng.next() < 0.07 ? null : names[Math.floor(rng.next() * names.length)]!);
      const rows = Array.from({ length: Math.floor(rng.next() * 16) }, (_, row) => ({ row, uses: name(), makes: name() }));
      const seed = names[Math.floor(rng.next() * names.length)]!;
      const whole = rows.filter((r): r is typeof r & { uses: string; makes: string } => r.uses !== null && r.makes !== null);
      met.missingEnds += rows.length - whole.length;
      met.selfEdges += whole.filter((r) => r.uses === r.makes).length;
      met.repeats += whole.length - new Set(whole.map((r) => `${r.uses}>${r.makes}`)).size;
      if (!whole.some((r) => r.uses === seed || r.makes === seed)) met.loneSeeds += 1;

      const walks: readonly (readonly [DirectedDerivation, readonly Edge[]])[] = [
        ['downstream', whole.map((r) => ({ from: r.uses, to: r.makes }))],
        ['upstream', whole.map((r) => ({ from: r.makes, to: r.uses }))],
      ];
      for (const [derivation, edges] of walks) {
        const far = distances(edges, seed);
        const out = walkNeighbourhood(rows, ENDS, { seed, derivation }, ENDS);
        if (!out.ok) throw new Error(out.rejected);
        const ids = out.body.ids as readonly string[];
        // what it records: every node reached, each once, the seed first and the nearer before the farther
        expect([...ids].sort()).toEqual([...far.keys()].sort());
        expect(ids[0]).toBe(seed);
        const steps = ids.map((id) => far.get(id)!);
        expect(steps).toEqual([...steps].sort((a, b) => a - b));
        expect(out.body.hops).toBe(Math.max(...far.values()));

        // what its clause keeps: the edges that start at a node reached, which are the edges the walk could take
        const walked = whole.filter((_, i) => far.has(edges[i]!.from)).map((r) => r.row);
        const keeps = clauseMatcher(probeClause('neighbourhood', 'uses ↔ makes', out.body, ENDS));
        expect(rows.filter(keeps).map((r) => r.row)).toEqual(walked);
        met.kept += walked.length;
        met.dropped += rows.length - walked.length;
        if (whole.some((_, i) => far.has(edges[i]!.from) && edges[i]!.to === seed && edges[i]!.from !== seed)) met.circles += 1;
      }
    }
    // the maps really held every shape the law is about
    for (const [shape, count] of Object.entries(met)) expect(count, shape).toBeGreaterThan(50);
  });
});
