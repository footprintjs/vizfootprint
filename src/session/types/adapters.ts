import type { Actor } from '../../cause/index.js';
import type { EmissionKind } from '../../links/types.js';
import type { CauseClause, SelectionPort } from '../../selection/index.js';

// ── The R3 symmetric view adapter (over L2's emission types). ──────────────────

/** What a view can do — declared per adapter (R14: honest capability, typed rejection). */
export interface AdapterCapabilities {
  /** Can this view emit selections at all? `false` → every probe is a `guard-failed` gap. */
  readonly canProbe: boolean;
  /**
   * Which emission kinds it produces. Absent = every kind is allowed
   * (declare the list to narrow honestly — e.g. a heatmap is `['cell']`).
   * The mount-time twin of {@link CapabilityDecl.encodings}, and typed from
   * the same `EmissionKind` — as a literal union it had silently missed
   * `'match'` since SET-1, so an adapter could not declare the set voice its
   * own guard (`voiceOf`) already accepted.
   */
  readonly encodings?: readonly EmissionKind[];
  /** Which data fields it encodes (informational). */
  readonly fields?: readonly string[];
  /**
   * WHY this view is outside the selection grammar, in the adapter's own
   * words — the mount-time twin of {@link CapabilityDecl.silentBecause}, and
   * declarable only beside `canProbe: false` for the same reason.
   */
  readonly silentBecause?: string;
}

/**
 * WHY NO CLAUSE CAN BE ABOUT THIS VIEW — served whenever a view declares it
 * cannot probe, and absent for every view that has any voice at all.
 *
 * THE DISTINCTION IT MAKES AVAILABLE WITHOUT INFERENCE: *no clause can reach
 * me* (this key is present) against *a clause reached me and I could not judge
 * it* (this key is absent and the crossfilter has a reason of its own). A host
 * reading only `canProbe` / `selectionKinds` had to rebuild that sentence from
 * two booleans and word it itself, and the two sentences read the same way on a
 * screen while meaning opposite things — one is a declaration, the other a
 * fault.
 */
export interface ViewSilence {
  /**
   * WHAT PUT IT OUTSIDE THE GRAMMAR. `'declared'` — the DEF (or the mounted
   * adapter) declared `canProbe: false`, so this view emits no selection and
   * can be probed by none. `'picture'` — the view draws a declared picture
   * (`../../def/pictures.ts`): it has no rows, so no selection can be made on it,
   * whatever it declares. A discriminant rather than a boolean, so a cause
   * arrives without a second key.
   */
  readonly reason: 'declared' | 'picture';
  /**
   * The declaration's OWN words, echoed verbatim — absent when it wrote none.
   * The library carries the author's sentence and never authors one for a
   * reader's screen (the `label` precedent).
   */
  readonly words?: string;
}

/**
 * The symmetric adapter contract (R3) over L2's emission types. INBOUND: the
 * session hands a resolved cause-clause to `applyClause` so the view re-renders
 * under it (optional — a display-only sink). OUTBOUND is `dispatch` itself:
 * a view drives the session through the SAME semantic verbs, never a raw event.
 */
export interface ViewAdapter {
  readonly capabilities: AdapterCapabilities;
  applyClause?(clause: CauseClause): void;
}

// The L6 `why(target)` result types now live in `../../why` (promoted P3-L6); the
// session re-exports them from its barrel for family symmetry.

// ── Session construction + the whats_here projection. ──────────────────────────

export interface SessionOptions {
  /** Default acting principal for dispatches / the tool port. Default `'agent'`. */
  readonly as?: Actor;
  /**
   * The selection port every commit's clause is stood on — chosen by the host
   * that runs the engine, once, at session birth. Default: the built-in
   * (`builtinSelection()`); a Mosaic host hands in `mosaicSelection()` from
   * `vizfootprint/mosaic` and its live `Selection` sees every dispatched clause.
   */
  readonly selection?: SelectionPort;
  /** Layer 4 offers: require every select/filter to name a current asOf from whats_here (default false: an offer is accepted, not yet enforced). */
  readonly requireOffer?: boolean;
  /** Record the original chart source and cited bookmark positions for readNoteCitation. Off by default. */
  readonly recordNoteCitations?: boolean;
  /** Also bind saved conditions at the writing step and stamp range and set selections. Includes recordNoteCitations. */
  readonly recordNoteGroups?: boolean;
  /** Override the runtime default table. Must be a declared table. */
  readonly defaultTable?: string;
}
