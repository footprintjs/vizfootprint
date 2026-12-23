import type { Actor } from 'vizfootprint/cause';
import type { LinkEdgeView } from '../model/links.js';
import type { LayoutPreset } from '../model/layout.js';

export interface SessionViewOptions {
  /** The acting principal for UI-initiated commits. Default `'user'`. */
  readonly as?: Actor;
  /** Refresh after actions and watch supported native sessions for external changes. Set false to refresh manually. */
  readonly refreshOnAction?: boolean;
  /** Only for a polling host whose bookmark endpoint returns a dispatch result. */
  readonly bookmarkReplies?: boolean;
  /** The arrangement before any layout commit lands (a host's choice; default `'flow'`). A landed layout always wins. */
  readonly defaultLayout?: LayoutPreset;
}

/** One edge as the matrix hands it to the host (layer 4). */
export interface LinkEdit {
  readonly source: string;
  /** An emission kind, or `encoding` (the target follows the source's bindings). */
  readonly kind: LinkEdgeView['kind'];
  readonly target: string;
  /** null = back to the def's rule. */
  readonly response: LinkEdgeView['response'] | null;
  readonly mapping?: readonly { readonly from: string; readonly to: string }[];
  /** Encoding edges: which channels follow (absent = every channel both views share, written out on the edge). */
  readonly channels?: readonly { readonly from: string; readonly to: string }[];
  /** What the target does when the source clears (selection edges): leave | showAll | excludeAll. */
  readonly onClear?: 'leave' | 'showAll' | 'excludeAll';
  /** How the emission folds down to the target's rows — required when the edge crosses grains. */
  readonly fold?: string;
}

/**
 * What a gesture came back with: landed, or refused with the session's own
 * sentence. The SHARED answer shape — `describe`, the saved-picture doors and
 * `seek` all speak it, because "did it land, and what did it say" is one
 * question and a second type for it would be a second thing to keep in step.
 */
export type DescribeOutcome = { readonly ok: true } | RefusedOutcome;

/** What a gesture that did not report landing says. */
export interface RefusedOutcome {
  readonly ok: false;
  readonly sentence: string;
  /**
   * Present when the answer never came: the act may be on the record already, so
   * look at the refreshed state before asking again. Absent = it was refused.
   */
  readonly status?: 'unknown';
}

/**
 * THE ANSWER A DOOR GIVES WHEN NOTHING WAS REFUSED.
 *
 * `ok: true` on a gesture means exactly one thing — *the session refused
 * nothing* — and that is true both when an act landed and when a door had
 * nothing to ask of it (a `clear` on a view holding no clause, a `stepBack` at
 * the start of the log). Those no-ops are each door's own documented contract,
 * not a claim about a commit, and a third arm for them would be a second shape
 * for one question. The FALSE arm is the only one that ever carries a sentence,
 * and the sentence is always the session's own.
 */
export const NOTHING_REFUSED: DescribeOutcome = { ok: true };

/**
 * What applying a saved picture did. `ok: true` may STILL carry refusals — an
 * apply is honest per condition, and a picture that half-lands says which half
 * did not and why. A surface that shows only the failure arm hides that.
 */
export type ApplySavedOutcome =
  | {
      readonly ok: true;
      readonly name: string;
      /** How many conditions landed as ordinary commits. */
      readonly applied: number;
      /** How many live filters a `replace` cleared to make room. */
      readonly cleared: number;
      /** Every condition that could not land, with the session's sentence. */
      readonly refused: readonly { readonly viewId: string; readonly rejected: string }[];
    }
  | RefusedOutcome;
