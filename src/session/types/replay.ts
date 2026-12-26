import type { FdrStep, LedgerRowDifference, UnreadableTest } from '../../fdr/index.js';
import type { LandedName } from '../names/rule.js';
import type { RewrittenPlacement } from '../rowPlacement.js';
import type { GapRow } from './gaps.js';
import type { Overview } from './overview.js';

/** A carried test whose row, computed by the replaying session, is not the row the test recorded. */
export interface RejudgedTest {
  readonly commitId: string;
  /** The row the test got where it was made. */
  readonly recorded: FdrStep;
  /** The row this session computed, and holds in its ledger. */
  readonly computed: FdrStep;
  /** Never empty. */
  readonly differs: readonly LedgerRowDifference[];
}

/** What a replay found of the placements its log records. See `ReplayResult.placements`. */
export interface ReplayedPlacements {
  readonly rewritten: readonly RewrittenPlacement[];
}

/** An act that a replay did not make again although nothing failed. See `ReplayResult.notMade`. */
export interface NotMadeAct {
  readonly commitId: string;
  readonly analysisId: string;
  /** What the act landed where it was made, and what is not here. */
  readonly names: readonly LandedName[];
  /**
   * - `rows-given`: the app handed the rows in, and no log carries rows;
   * - `reads-not-made`: it read what another act of this list landed (`because`). An analysis
   *   written in code counts as reading every column that its rows had.
   */
  readonly reason: 'rows-given' | 'reads-not-made';
  /** The commit of that other act. Present only for `reads-not-made`. */
  readonly because?: string;
  /** The same, in one sentence. */
  readonly words: string;
}

/** What a replay did with the tests its log holds. See `ReplayResult`. */
export interface ReplayedTests {
  readonly carried: number;
  readonly unreadable: readonly UnreadableTest[];
  readonly rejudged: readonly RejudgedTest[];
  /** Commit ids of readable tests that carry no readable ledger row. */
  readonly unchecked: readonly string[];
}

/**
 * What {@link InteractionSession.replay} did: the whole log landed, the acts
 * that could be re-performed re-performed, and the fold at the tip.
 *
 * All-or-nothing on the RECORDS (a refusal lands none of them, and the session
 * is exactly as it was); honest per ACT about what a re-performance could not
 * rebuild. The counts are the short version of that; the gap ledger has the
 * sentences.
 */
export type ReplayResult =
  | {
      readonly ok: true;
      /** How many records landed. Every record handed in, or the call refused. */
      readonly landed: number;
      /**
       * How many analyses were RE-PERFORMED so their columns exist again. The
       * log records that an analysis ran; the column values it wrote live in
       * the provider store, which no log carries. An analysis that produced no
       * column — a statistic, a fit, a summary table — is never re-run: nothing
       * of it lives outside the log.
       */
      readonly reran: number;
      /**
       * The error budget carried from the log. Every test the log holds was fed
       * through this session's budget in the order it arrived, WITHOUT being run
       * again, so the session, in the dashboard that made the log, stands where
       * the one that made it stood.
       *
       * The carried rows are computed by THIS session's procedure and settings
       * from the recorded p-values, and each is CHECKED against the row the
       * test recorded for itself when it was made:
       *
       * - `rejudged` lists every test whose computed row is not the recorded
       *   one, with both rows and what differs. The session's ledger holds the
       *   computed row (its procedure is the one that goes on judging); the
       *   recorded row is what the test really got. Empty when the log is
       *   replayed whole into a dashboard configured as the one that made it.
       * - `unchecked` lists the readable tests that carry no readable row: a
       *   log written before rows were recorded. Nothing says their carried
       *   rows are the original ones.
       *
       * `unreadable` lists the test commits whose result could not be read. Each
       * was entered at p = 1 — it costs what a test costs and can never be a
       * discovery — and is counted in `carried`. Under LORD++ that is the
       * cautious side; under alpha-investing it is not guaranteed to be. A
       * consumer that states an error rate over a replayed session must say how
       * many of these there are.
       */
      readonly tests: ReplayedTests;
      /**
       * The acts this replay re-performed whose values LANDED, but not as their
       * record says: `rewritten` lists each one, with why, what the record says,
       * how this replay placed the values and one sentence
       * ({@link RewrittenPlacement}). A log saved before records named the table
       * a run over another table landed on wrote by row position, and is placed
       * by row key now (`recorded-by-position`); a record whose counts are not
       * the ones this replay met says the rows have changed since (`counts-differ`).
       * These are not gaps: a gap is a refusal, and here something was written —
       * an act whose write was refused is on the gap list only, never here.
       * Empty when every placement agrees with its record.
       */
      readonly placements: ReplayedPlacements;
      /**
       * The acts whose columns or tables are not here although nothing failed, in log
       * order. The app handed the rows in, and no log carries rows; or the act read what
       * such an act landed, or may have, as code does. Nothing stands under those names on
       * their path, and never an older column of the same name. These are not gaps: a gap
       * says that something went wrong. Present only when there is one. A log written before
       * commits said that their rows were handed in cannot tell: such an act is made again
       * over the table.
       */
      readonly notMade?: readonly NotMadeAct[];
      /** How many gaps this replay filed — one per act it could not re-perform. */
      readonly filed: number;
      /** The fold at the tip the replayed log ends on — detached, like every fold this library hands out. */
      readonly overview: Overview;
    }
  | { readonly ok: false; readonly gap: GapRow };
