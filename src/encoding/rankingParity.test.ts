/**
 * A COLUMN THAT DECLARES NONE OF `better`, `origin`, `group` RANKS EXACTLY AS
 * IT DID before the ranking read them: the same columns, in the same order,
 * with the same sentences, byte for byte, on every channel of every kind.
 *
 * The oracle is the main line itself: `rankingParity.fixture.ts` holds the
 * answers an untouched build gave for sixty seeded tables, written by a
 * script. The second half adds the three facts to those same tables at random
 * and checks each one moves only what its ruling says it moves.
 */
import { describe, expect, it } from 'vitest';
import { policyRecommender, whatFits } from './index.js';
import type { Fit, FitColumn } from './index.js';
import { RANKING_KINDS, answerOf, hashOf } from './rankingParity.coverage.helpers.js';
import { MAIN_RANKINGS, RANKING_TABLES } from './rankingParity.fixture.js';

const rankWith = (columns: readonly FitColumn[]) => (chartKind: string, channels: readonly string[]) =>
  whatFits({ columns, chartKind, channels, ports: { recommender: policyRecommender() } });

describe('a column that declares none of the three facts ranks as it did on the main line', () => {
  it.each(RANKING_TABLES.map((_, i) => [i] as const))('table %i', (i) => {
    expect(answerOf(rankWith(RANKING_TABLES[i]!))).toEqual(MAIN_RANKINGS[i]);
  });

  it('the tables reach every rule the policy shipped with before', () => {
    const said = new Set<string>();
    for (const columns of RANKING_TABLES) {
      for (const { chartKind, channels } of RANKING_KINDS) {
        const fits = rankWith(columns)(chartKind, channels);
        for (const channel of channels) for (const fit of fits[channel]!) if (fit.ok) said.add(fit.reason!.split(' — ')[0]!.replace(/"[^"]*"/g, '"·"'));
      }
    }
    // a sentence opening per rule, the default included; the coverage clause rides on several
    for (const opening of ['is a date and', 'is a declared measure', 'is named for the', 'is continuous', 'is a declared dimension', 'no rule in this policy names', 'is a declared identifier', 'holds the same one', 'is a declared note']) {
      expect([opening, [...said].some((s) => s.includes(opening))]).toEqual([opening, true]);
    }
  });

  it('the hash is a summary that sees a changed sentence', () => {
    expect(hashOf('a')).not.toBe(hashOf('b'));
  });
});

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same tables, each column given a random subset of the three facts. */
function withFacts(columns: readonly FitColumn[], seed: number): FitColumn[] {
  const r = mulberry32(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
  return columns.map((column) => {
    const better = pick([undefined, 'lower', 'higher'] as const);
    const origin = pick([undefined, 'measured', 'predicted', 'measured', 'predicted', 'derived'] as const);
    const group = pick([undefined, 'error', 'score']);
    return { ...column, ...(better === undefined ? {} : { better }), ...(origin === undefined ? {} : { origin }), ...(group === undefined ? {} : { group }) };
  });
}

/** The oracle's own reading clause, written from the ruling. */
const readingClause = (column: FitColumn): string => `${column.better} values of "${column.name}" are better, as declared — that says which way to read the chart, and it did not move the column`;
const SCATTER = new Set(['scatter', 'point']);

/** The oracle's own reading of "the pair exists": among the columns that fit, one that can be drawn (a value, not a note) declares each origin. */
const pairOn = (fits: readonly Fit[], byName: ReadonlyMap<string, FitColumn>): boolean => {
  const drawn = fits.filter((fit) => fit.ok).map((fit) => byName.get(fit.field)!).filter((c) => c.nonMissing !== 0 && c.role !== 'note');
  return drawn.some((c) => c.origin === 'predicted') && drawn.some((c) => c.origin === 'measured');
};

describe('each fact moves only what its ruling says', () => {
  it.each(RANKING_TABLES.map((_, i) => [i] as const))('table %i, with facts', (i) => {
    const plain = RANKING_TABLES[i]!;
    const declared = withFacts(plain, 9000 + i);
    const byName = new Map(declared.map((column) => [column.name, column] as const));
    for (const { chartKind, channels } of RANKING_KINDS) {
      const before = rankWith(plain)(chartKind, channels);
      const after = rankWith(declared)(chartKind, channels);
      for (const channel of channels) {
        const was = new Map(before[channel]!.map((fit) => [fit.field, fit] as const));
        // membership and every refusal never move
        expect(new Set(after[channel]!.map((fit) => `${fit.field}:${fit.ok}`))).toEqual(new Set(before[channel]!.map((fit) => `${fit.field}:${fit.ok}`)));
        // origin moves only a scatter's x and y, and only where the pair exists among the columns that fit
        const originSpeaks = SCATTER.has(chartKind) && (channel === 'x' || channel === 'y') && pairOn(after[channel]!, byName);
        if (!originSpeaks) {
          // `group` never moves anything, `better` never moves anything, and `origin` moves only where it speaks
          expect(after[channel]!.map((fit) => fit.field)).toEqual(before[channel]!.map((fit) => fit.field));
        }
        for (const fit of after[channel]!) {
          const column = byName.get(fit.field)!;
          if (!fit.ok) {
            expect(fit.reason).toBe(was.get(fit.field)!.reason);
            continue;
          }
          const said = fit.reason!;
          // `better` is said, on every channel, and only when declared
          expect(said.endsWith(readingClause(column))).toBe(column.better !== undefined);
          // `group` is never said
          if (column.group !== undefined) expect(said).not.toContain(column.group);
          if (!originSpeaks) {
            const bare = column.better === undefined ? said : said.slice(0, -(readingClause(column).length + 2));
            expect(bare).toBe(was.get(fit.field)!.reason);
          }
        }
      }
    }
  });
});

describe('origin, on a scatter: the observed-against-predicted plot', () => {
  it('the drawn facts give both one-sided tables and tables with the pair, so the oracle below is not vacuous', () => {
    const paired = RANKING_TABLES.map((plain, i) => {
      const declared = withFacts(plain, 9000 + i);
      return pairOn(rankWith(declared)('scatter', ['x'])['x']!, new Map(declared.map((c) => [c.name, c] as const)));
    });
    expect(paired.filter(Boolean).length).toBeGreaterThan(5);
    expect(paired.filter((p) => !p).length).toBeGreaterThan(5);
  });

  const ordered = (fits: readonly Fit[]): string[] => fits.filter((fit) => fit.ok).map((fit) => fit.field);

  it.each(RANKING_TABLES.map((_, i) => [i] as const))('table %i: a predicted column leads x, a measured one leads y, among the columns no earlier rule placed', (i) => {
    const declared = withFacts(RANKING_TABLES[i]!, 9000 + i);
    const byName = new Map(declared.map((column) => [column.name, column] as const));
    for (const chartKind of ['scatter', 'point']) {
      const fits = rankWith(declared)(chartKind, ['x', 'y']);
      for (const [channel, origin] of [['x', 'predicted'], ['y', 'measured']] as const) {
        if (!pairOn(fits[channel]!, byName)) continue;
        const offered = ordered(fits[channel]!);
        const column = (name: string): FitColumn => declared.find((c) => c.name === name)!;
        // the oracle: coverage first, then a demoted column at the end, then a date; what is left is ordered by origin
        const covers = (c: FitColumn): boolean => !(c.nonMissing === 0 || (c.nonMissing !== undefined && c.rows !== undefined && c.nonMissing < 0.5 * c.rows));
        const ends = (c: FitColumn): boolean => (c.cardinality === 1 && (c.nonMissing ?? 0) >= 2) || c.role === 'note';
        const eligible = offered.filter((name) => covers(column(name)) && !ends(column(name)) && column(name).type !== 'date');
        const firstOther = eligible.findIndex((name) => column(name).origin !== origin);
        const lastOfOrigin = eligible.map((name) => column(name).origin).lastIndexOf(origin);
        if (firstOther !== -1 && lastOfOrigin !== -1) expect([i, chartKind, channel, lastOfOrigin < firstOther]).toEqual([i, chartKind, channel, true]);
      }
    }
  });
});
