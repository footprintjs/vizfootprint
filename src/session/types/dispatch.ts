import type { Actor } from '../../cause/index.js';
import type { LinkEdge } from '../../links/types.js';
import type { AgentCallIdentity, CommitRecord, StatedApproval } from '../../log/index.js';
import type { EncodingProblem } from '../../encoding/index.js';
import type { ProseStatus, ProposalStatus } from '../../prose/index.js';
import type { DispatchVerb, IntentClass } from '../../def/types.js';
import type { RefusalGap } from './gaps.js';
import type { BookmarkView } from './time.js';
import type { AnalysisCommit } from './analysis.js';

export type DispatchResult =
  | {
      readonly ok: true;
      readonly verb: DispatchVerb;
      readonly intent: IntentClass;
      readonly commit?: CommitRecord;
      readonly analysis?: AnalysisCommit;
      readonly bookmark?: BookmarkView;
      readonly annotated?: { readonly target: string; readonly note: string };
      readonly navigatedTo?: string;
      readonly reencoded?: { readonly viewId: string; readonly channel: string; readonly field: string } | { readonly viewId: string; readonly bindings: Readonly<Record<string, string>> };
      /** Encoding plane: the binding did not fit as asked and a named coercer took it — the sentence says what changed. Absent when nothing was coerced. */
      readonly coerced?: readonly EncodingProblem[];
      /** Layer 4: the edge as it now stands (an edited edge, or the base edge after an un-declare). */
      readonly linked?: LinkEdge;
      /** The chart text layer: the slot as it now stands at the cursor (null after a back-to-the-def that leaves no declared words). */
      readonly described?: ProseStatus | null;
      /** The chart text layer: the proposal as it now stands (after a propose, an accept, or a decline). */
      readonly proposed?: ProposalStatus;
    }
  | {
      readonly ok: false;
      readonly verb: DispatchVerb;
      readonly intent: IntentClass;
      readonly rejection: RefusalGap;
    };

/**
 * What a HOST states beside an act, at the act door. None of it is part of the
 * act, so nothing a model writes into an act can state any of it.
 */
export interface DispatchOptions {
  /** Acting principal (sets the cause's `requestedBy`). Default: the session default. */
  readonly as?: Actor;
  /** Host-runtime execution identity: the tool call the act was made in. */
  readonly agentCall?: AgentCallIdentity;
  /**
   * Who approved the act, as the host states it: `{ by, approver? }`, recorded on the commit the act lands
   * (`CommitRecord.approval`). The library verifies nobody. With `asOf` (the position the approver was shown, the
   * stamp `whats_here` serves) the act lands only while the session stands there (`stale-offer` otherwise); the
   * position is judged, never recorded. An approval that cannot be read, or one beside an act that lands no
   * commit, is refused (`guard-failed`) and nothing lands.
   */
  readonly approval?: StatedApproval;
}
