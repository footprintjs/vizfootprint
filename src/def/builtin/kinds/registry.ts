import { isFrozenToTheBottom } from '../../../detach/index.js';
import type { CalculationKind } from '../brought/contract.js';
import { judgeBrought } from '../brought/judge.js';
import { judgeBroughtRecord } from '../brought/judgeRecord.js';
import { readOnly } from '../brought/readOnly.js';
import type { KindFacts } from '../kind.js';
import { BUILTIN_ANALYSES } from '../names.js';
import { BUILT_IN } from './builtIn.js';

/** WHICH KINDS OF CALCULATION THERE ARE for one dashboard: those of the library, and those that its page brought. */
export interface Kinds {
  /** Every name a record may have, for the sentence that refuses another one. */
  readonly names: readonly string[];
  /** The kind of a name, or `undefined` where there is none. */
  named(name: string): KindFacts | undefined;
  /**
   * The kind of a record. One read as JSON may be of a kind that nobody here knows, and that one has nothing to say. Neither has
   * a kind that the page brought, for a record that it does not take: so it is asked only about its own.
   */
  of(record: { readonly builtin: string }): KindFacts;
  /** The kind that the page brought under this name. It says itself how it is made. */
  brought(name: string): CalculationKind | undefined;
}

/** A kind that nobody here knows, as a log of a later version may name it. */
const UNKNOWN = { reads: () => ({ own: [] }) } as Partial<KindFacts> as KindFacts;

/** The kinds of the library, and these beside them. One with the name of a kind of the library takes its place. */
export function kindsWith(analyses: readonly CalculationKind[]): Kinds {
  const brought = new Map(analyses.map((kind) => [kind.builtin, readOnly(kind)]));
  const byName = new Map<string, KindFacts>([...Object.entries(BUILT_IN), ...(brought as unknown as ReadonlyMap<string, KindFacts>)]);
  const takes = remembered(taken);
  return {
    names: [...new Set([...BUILTIN_ANALYSES, ...brought.keys()])],
    named: (name) => byName.get(name),
    of(record) {
      const kind = brought.get(record.builtin);
      return kind !== undefined && !takes(kind, record) ? UNKNOWN : (byName.get(record.builtin) ?? UNKNOWN);
    },
    brought: (name) => brought.get(name),
  };
}

type Takes = (kind: CalculationKind, record: object) => boolean;

/** Does a kind take this record? */
const taken: Takes = (kind, record) => {
  const problems: string[] = [];
  judgeBroughtRecord(kind, record as Record<string, unknown>, 'record', problems);
  return problems.length === 0;
};

/** …asked once for a record that nobody can change any more, as every record in force is. */
function remembered(takes: Takes): Takes {
  const known = new WeakSet<object>();
  return (kind, record) => {
    if (known.has(record)) return true;
    if (!takes(kind, record)) return false;
    if (isFrozenToTheBottom(record)) known.add(record);
    return true;
  };
}

/** The kinds of the library alone. */
export const BUILT_IN_KINDS: Kinds = kindsWith([]);

/** The kinds for a page that hands in these, or the sentences that say why it cannot be so. */
export function kindsFrom(analyses: readonly CalculationKind[] | undefined, problems: string[]): Kinds {
  if (analyses === undefined) return BUILT_IN_KINDS;
  const before = problems.length;
  judgeBrought(analyses, problems);
  return problems.length > before ? BUILT_IN_KINDS : kindsWith(analyses);
}

/** The kinds of a dashboard. A runtime made by hand may not say them. */
export const kindsIn = ({ kinds = BUILT_IN_KINDS }: { readonly kinds?: Kinds }): Kinds => kinds;
