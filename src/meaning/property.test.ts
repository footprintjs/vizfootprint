/**
 * The meaning table's laws over generated dashboards and tables, against an
 * independent oracle: a naive restatement of the laws over a Map keyed
 * `viewId + '\u0000' + kind`, built here and never by a call into the code
 * under test. Seeded (`../fdr/rng.ts`, mulberry32), so a failure names its
 * seed and runs again the same.
 *
 * Properties:
 *   P1 every declared row is found by `of`, labelled as the app's;
 *   P2 `forView` covers exactly the kinds the view offers, in its order;
 *   P3 `undeclared` and the declared rows are disjoint and together are every (view, kind) offered;
 *   P4 the order of the rows never changes any answer; `all()` is in view order then kind order;
 *   P5 a table with invalid rows is refused, and the rows named are exactly the rows the oracle faults.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../fdr/rng.js';
import { readMeanings, type ActMeaning, type Meanings, type ViewActs } from './index.js';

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

const VIEW_IDS = ['genres', 'years', 'ratings', 'studios', 'decades', 'runtimes', 'languages'] as const;
const KINDS = ['point', 'interval', 'cell', 'match', 'neighbourhood'] as const;
const CASES = 300;

const key = (viewId: string, kind: string): string => `${viewId}\u0000${kind}`;

/** Views with distinct ids, each with some kinds in a random order, each actable or not. */
function views(random: Random): ViewActs[] {
  return shuffled(random, VIEW_IDS)
    .slice(0, below(random, VIEW_IDS.length + 1))
    .map((viewId) => {
      const kinds = shuffled(random, KINDS).slice(0, below(random, KINDS.length + 1));
      const probe = below(random, 4);
      return probe === 0 ? { viewId, selectionKinds: kinds, canProbe: false } : probe === 1 ? { viewId, selectionKinds: kinds } : { viewId, selectionKinds: kinds, canProbe: true };
    });
}

/** The oracle's offer: every (view, kind) a person can act on, in view order then kind order. */
const offered = (dashboard: readonly ViewActs[]): { viewId: string; kind: string }[] =>
  dashboard.filter((view) => view.canProbe !== false).flatMap((view) => view.selectionKinds.map((kind) => ({ viewId: view.viewId, kind })));

/** A valid table: some of the offered acts, each with its own words. */
function validTable(random: Random, dashboard: readonly ViewActs[]): ActMeaning[] {
  const rows = offered(dashboard)
    .filter(() => random() < 0.6)
    .map(({ viewId, kind }, i): ActMeaning => {
      const means = `Keeps the films the ${kind} picks on ${viewId}, number ${String(i)}.`;
      return random() < 0.5 ? { viewId, kind, means } : { viewId, kind, means, phrases: [`${kind} on ${viewId}`, `films by ${viewId}`].slice(0, 1 + below(random, 2)) };
    });
  return shuffled(random, rows);
}

/** Every answer a served table gives, for deep comparison. */
const answers = (meanings: Meanings, dashboard: readonly ViewActs[]) => ({
  all: meanings.all(),
  undeclared: meanings.undeclared(),
  views: dashboard.map((view) => meanings.forView(view.viewId)),
});

describe('the meaning table over generated dashboards', () => {
  it('P1–P4 hold for every valid table', () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const random = mulberry32(seed);
      const dashboard = views(random);
      const table = validTable(random, dashboard);
      const oracle = new Map(table.map((row) => [key(row.viewId, row.kind), row]));
      const result = readMeanings(table, dashboard);
      if (!result.ok) throw new Error(`seed ${String(seed)}: refused ${result.problems.join('; ')}`);
      const { meanings } = result;

      // P1
      for (const row of table) expect(meanings.of(row.viewId, row.kind), `seed ${String(seed)}`).toEqual({ ...row, from: 'app' });
      // P2
      for (const view of dashboard) {
        const expected = view.canProbe === false ? [] : view.selectionKinds;
        expect(meanings.forView(view.viewId).map((entry) => entry.kind), `seed ${String(seed)}`).toEqual(expected);
        for (const entry of meanings.forView(view.viewId)) expect(entry.declared, `seed ${String(seed)}`).toBe(oracle.has(key(view.viewId, entry.kind)));
      }
      // P3
      const declared = meanings.all().map((row) => key(row.viewId, row.kind));
      const undeclared = meanings.undeclared().map((act) => key(act.viewId, act.kind));
      expect(declared.filter((k) => undeclared.includes(k)), `seed ${String(seed)}`).toEqual([]);
      expect(new Set([...declared, ...undeclared]), `seed ${String(seed)}`).toEqual(new Set(offered(dashboard).map((act) => key(act.viewId, act.kind))));
      expect(undeclared, `seed ${String(seed)}`).toEqual(offered(dashboard).map((act) => key(act.viewId, act.kind)).filter((k) => !oracle.has(k)));
      // P4
      expect(declared, `seed ${String(seed)}`).toEqual(offered(dashboard).map((act) => key(act.viewId, act.kind)).filter((k) => oracle.has(k)));
      const again = readMeanings(shuffled(random, table), dashboard);
      expect(again.ok && answers(again.meanings, dashboard), `seed ${String(seed)}`).toEqual(answers(meanings, dashboard));
    }
  });

  it('P5 a table with invalid rows names exactly the rows the oracle faults', () => {
    for (let seed = 1; seed <= CASES; seed++) {
      const random = mulberry32(seed + 10_000);
      const dashboard = views(random);
      const rows: ActMeaning[] = validTable(random, dashboard);
      const ids = dashboard.map((view) => view.viewId);
      const invalid = 1 + below(random, 3);
      for (let n = 0; n < invalid; n++) {
        const pick = below(random, 5);
        const view = dashboard[below(random, Math.max(1, dashboard.length))];
        const row: ActMeaning =
          pick === 0 || view === undefined
            ? { viewId: 'directors', kind: 'point', means: 'Keeps the films of one director.' }
            : pick === 1
              ? { viewId: view.viewId, kind: 'zoom', means: 'Shows a closer span.' }
              : pick === 2 && rows.length > 0
                ? { ...rows[below(random, rows.length)]!, means: 'Says the same act again.' }
                : { viewId: view.viewId, kind: view.selectionKinds[0] ?? 'point', means: '  ' };
        rows.splice(below(random, rows.length + 1), 0, row);
      }

      // The oracle: the laws restated naively, row by row.
      const known = new Map(dashboard.map((view) => [view.viewId, view]));
      const seen = new Set<string>();
      const faulted = new Set<number>();
      rows.forEach((row, index) => {
        const view = known.get(row.viewId);
        if (row.means.trim() === '') faulted.add(index);
        if (view === undefined || view.canProbe === false || !view.selectionKinds.includes(row.kind)) faulted.add(index);
        else if (seen.has(key(row.viewId, row.kind))) faulted.add(index);
        else seen.add(key(row.viewId, row.kind));
      });

      const result = readMeanings(rows, dashboard);
      expect(result.ok, `seed ${String(seed)}`).toBe(false);
      const named = new Set((result.ok ? [] : result.problems).map((problem) => Number(/^table\[(\d+)\]/.exec(problem)![1])));
      expect(named, `seed ${String(seed)} over ${ids.join(',')}`).toEqual(faulted);
    }
  });
});
