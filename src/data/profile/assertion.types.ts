/**
 * THE SHAPE OF ONE CLAIM: one subject, one predicate, one value, an epoch, a
 * stratum, a provenance.
 *
 * `profileStatisticAssertion` (`./assertion.ts`) projects one computed profile
 * statistic into it, so that a host can hold a claim against the statistic. The
 * comparison is the host's own: this library ships no comparator.
 *
 * Three sentences the shape rests on. Serving is asserting and history is
 * quotation (`stratum`). A key is (subject, predicate, epoch), and only
 * `asserted` facts can contradict. A value that is an unknown never takes part
 * in a comparison: the consumer owns what an absence means.
 */

/** WHO a claim is about — a stamped identity, read off the record, never inferred. `kind` is open by design. */
export interface AssertionSubject {
  readonly kind: string;
  readonly id: string;
}

/** The strata rule as a type: only `asserted` facts can contradict; `quoted` history never fires a check. */
export type AssertionStratum = 'asserted' | 'quoted';

/** One typed claim about one subject. */
export interface ProfileAssertion {
  readonly subject: AssertionSubject;
  /** The relation this asserts — for a profile statistic, the statistic's own name over the field. */
  readonly predicate: string;
  /** The claimed value: a plain value, or an unknown that never participates in a comparison. */
  readonly value: unknown;
  /** The version this was asserted UNDER — the host's own counter; absent means the current, unversioned world. */
  readonly epoch?: number;
  readonly stratum: AssertionStratum;
  /** Where this came from — a sentence or a serialised receipt. */
  readonly provenance: string;
  /** The universal join key into commit logs and recordings, when known. */
  readonly runtimeStageId?: string;
  /** A consumer's canary marker; this library never sets it. */
  readonly synthetic?: true;
}
