/**
 * The part `meanings` of `viz.whats_here` over generated dashboards and tables, against an
 * independent oracle: the generated table itself, keyed `viewId + U+0000 +
 * kind`, and each view's kinds as the session's own `overview()` states them.
 * Seeded (`../../fdr/rng.ts`, mulberry32), so a failure names its seed and runs
 * again the same. Made-up content only.
 *
 *   P1 the part has one entry per (view that can be acted on, kind), in view order, then the view's kind order;
 *   P2 each declared kind equals its table row, labelled as the app's;
 *   P3 each other kind is `{ viewId, kind, declared: false }`, never left out;
 *   P4 a landed point select answers its row's meaning, or nothing when the app declared none;
 *   P5 a match that excludes, or names no value, answers no meaning.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import { buildDashboard, vizAsTools } from '../index.js';
import type { DashboardDef } from '../../def/types.js';
import { readMeanings, type ActMeaning } from '../../meaning/index.js';

type Random = () => number;
const below = (random: Random, n: number): number => Math.floor(random() * n);
const shuffled = <T>(random: Random, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(random, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

const VIEW_IDS = ['genres', 'years', 'ratings', 'studios', 'decades', 'runtimes'] as const;
const KINDS = ['point', 'interval', 'cell', 'match'] as const;
const CASES = 60;
const key = (viewId: string, kind: string): string => `${viewId}\u0000${kind}`;
const FILMS = [
  { genre: 'Drama', year: 1994, rating: 8 },
  { genre: 'Comedy', year: 2001, rating: 6 },
  { genre: 'Drama', year: 2010, rating: 7 },
];

/** A dashboard of one to six views: each declares some kinds, none (the default voice), or cannot be acted on. */
function dashboard(random: Random): DashboardDef {
  const ids = shuffled(random, VIEW_IDS).slice(0, 1 + below(random, VIEW_IDS.length));
  const capabilities = ids.flatMap((viewId) => {
    const shape = below(random, 4);
    if (shape === 0) return [];
    if (shape === 1) return [{ viewId, canProbe: false }];
    return [{ viewId, canProbe: true, encodings: shuffled(random, KINDS).slice(0, 1 + below(random, KINDS.length)) }];
  });
  return {
    data: { films: { rows: FILMS } },
    defaultTable: 'films',
    actors: Object.fromEntries(ids.map((viewId) => [viewId, { actor: 'user' as const, label: `Films by ${viewId}` }])),
    capabilities,
  } as DashboardDef;
}

describe('the part `meanings` over generated dashboards', () => {
  it('P1–P4 hold for every generated table', async () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const random = mulberry32(seed);
      const session = buildDashboard(dashboard(random)).createSession({ as: 'agent' });
      const views = (await session.overview()).views;
      const table: ActMeaning[] = views
        .filter((view) => view.canProbe !== false)
        .flatMap((view) => view.selectionKinds.map((kind) => ({ viewId: view.viewId, kind })))
        .filter(() => random() < 0.5)
        .map(({ viewId, kind }, i) => {
          const means = `Keeps only the films that ${kind} names on ${viewId}, row ${String(i)}.`;
          return random() < 0.5 ? { viewId, kind, means } : { viewId, kind, means, phrases: [`films by ${viewId}`, `${kind} of films`].slice(0, 1 + below(random, 2)) };
        });
      const oracle = new Map(table.map((row) => [key(row.viewId, row.kind), row]));
      const read = readMeanings(shuffled(random, table), views);
      if (!read.ok) throw new Error(`seed ${String(seed)}: refused ${read.problems.join('; ')}`);
      const port = vizAsTools(session, { meanings: read.meanings });

      const served = (await port.call('viz.whats_here', { of: ['meanings'] }))['meanings'] as Record<string, unknown>[];
      const expected = views.filter((view) => view.canProbe !== false).flatMap((view) => view.selectionKinds.map((kind) => {
        const row = oracle.get(key(view.viewId, kind));
        // P2 and P3
        return row === undefined ? { viewId: view.viewId, kind, declared: false }
          : { viewId: view.viewId, kind, means: row.means, ...(row.phrases ? { phrases: row.phrases } : {}), from: 'app' };
      }));
      // P1, P2, P3
      expect(served, `seed ${String(seed)}`).toEqual(expected);

      // P4: a point on one view that can make it
      const pointer = views.find((view) => view.canProbe !== false && view.selectionKinds.includes('point'));
      if (pointer !== undefined) {
        const answer = await port.call('viz.dispatch', { verb: 'select', viewId: pointer.viewId, field: 'genre', value: 'Drama' });
        const row = oracle.get(key(pointer.viewId, 'point'));
        expect(answer['ok'], `seed ${String(seed)}`).toBe(true);
        expect(answer['declared'], `seed ${String(seed)}`).toEqual(row === undefined ? undefined : { means: row.means, from: 'app' });
      }
      // P5: the opposite of a match, and a match of nothing, on a view that can make one
      const matcher = views.find((view) => view.canProbe !== false && view.selectionKinds.includes('match'));
      if (matcher !== undefined) {
        const values = random() < 0.5 ? { values: ['Drama'], exclude: true } : { values: [] };
        const answer = await port.call('viz.dispatch', { verb: 'select', viewId: matcher.viewId, field: 'genre', ...values });
        expect(answer['ok'], `seed ${String(seed)}`).toBe(true);
        expect(answer, `seed ${String(seed)}`).not.toHaveProperty('declared');
      }
    }
  });
});
