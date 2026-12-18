import type { Actor } from '../../cause/index.js';
import type { CommitRecord } from '../../log/index.js';
import type { ProseStatus, ProposalStatus } from '../../prose/index.js';
import type { SavedClause, SavedSelection, Bookmark } from '../../def/types.js';

/** One note on the dashboard: words with an author and refs, addressed `note:<id>` in the chart text layer. */
export interface NoteInfo {
  readonly id: string;
  readonly prose: readonly ProseStatus[];
  readonly proposals: readonly ProposalStatus[];
}

/** What bookmarking (or renaming, forgetting) came back with. */
export type BookmarkResult = { readonly ok: true; readonly bookmark: Bookmark } | { readonly ok: false; readonly rejected: string };

// ── Saved selections: saved LOGIC beside the log (see SavedSelection in def/types). ──

/** What to save: every live clause (the whole picture), one view's live clause, or explicit conditions. */
export type SaveSelectionSource = { readonly live: 'all' } | { readonly viewId: string } | { readonly conditions: readonly SavedClause[] };

export type SaveSelectionResult = { readonly ok: true; readonly saved: SavedSelection } | { readonly ok: false; readonly rejected: string };

/** How a saved selection lands: `replace` (the default) clears the other live filters first — the picture comes back; `layer` adds its conditions to what is selected now. */
export interface ApplySavedOptions {
  readonly mode?: 'replace' | 'layer';
  readonly as?: Actor;
}

/**
 * What applying did — honest per condition: the commits that landed (and the
 * clears a replace made), and every condition that could not land, with its
 * sentence (a view no longer on the dashboard, a field it no longer binds).
 * Never a silent partial apply.
 */
export type ApplySavedResult =
  | {
      readonly ok: true;
      readonly name: string;
      readonly correlationId: string;
      readonly applied: readonly CommitRecord[];
      readonly cleared: readonly CommitRecord[];
      readonly refused: readonly { readonly viewId: string; readonly rejected: string }[];
    }
  | { readonly ok: false; readonly rejected: string };
