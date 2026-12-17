import type { CheckStatus, NotCheckedReason, ProseClaim } from 'vizfootprint/prose';

/** One prose slot as the wire serves it (src/prose `ProseStatus`, the parts a cockpit renders). */
export interface ProseStatusView {
  readonly slot: 'title' | 'caption' | 'altShort' | 'altLong' | 'howToRead';
  readonly text: string;
  readonly status: 'current' | 'stale' | 'derived';
  /** For a stale slot: what moved. */
  readonly changed: readonly string[];
  readonly author: { readonly kind: 'human' | 'agent' | 'derived' | 'humanEdited'; readonly by?: string; readonly model?: string; readonly at?: string };
  readonly levels: readonly string[];
  /** What the words were written against (encodings, filters, columns, analysisId) — shown so a person can see why a slot went stale. */
  readonly basis?: Readonly<Record<string, unknown>>;
  /** Spans of the text that point at a saved interaction (a commit, a bookmark or a saved selection, each by its id) — each cited phrase is its own link (`PhraseLink`). Absent when there are none. */
  readonly refs?: readonly ProseRefView[];
}

/** A proposal as the wire serves it (src/prose `ProposalStatus`). */
/** One note on the dashboard (`describe` with viewId `'note:<id>'`): words with an author and refs, judged like the dashboard's. */
export interface NoteView {
  readonly id: string;
  readonly prose: readonly ProseStatusView[];
  readonly proposals: readonly ProposalView[];
}

/**
 * One slot of a note AS ITS COMMIT RECORDED IT: the words, who wrote them and
 * what they cite. Not judged at the cursor — no staleness and no check, because
 * words written after the step in view have nothing there to be judged against.
 */
export interface NoteWordsView {
  readonly slot: 'title' | 'caption';
  readonly text: string;
  /** The record's author, as stored: a person, the analyst (with its model when the record names one), or a person's edit of the analyst's words. */
  readonly author: ProseStatusView['author'];
  /** The spans that cite a commit, a bookmark or a saved selection, as stored (no `check`: that is a read at the cursor). Absent when there are none. */
  readonly refs?: readonly ProseRefView[];
  /** The commit that wrote these words. */
  readonly commitId: string;
}

/**
 * One note on the head's lineage, with the words it holds at the head
 * (`SessionViewState.notebook`) — whatever step is in view.
 */
export interface NotebookNote {
  readonly id: string;
  /** Its words, title first, as the commits recorded them. */
  readonly words: readonly NoteWordsView[];
  /** The commit that wrote the words listed: the later of its slots' commits on the head's lineage. */
  readonly at: string;
  /**
   * True when the step in view does not hold `at` — these words were written
   * after it. A note whose EARLIER words stand at the step in view is also in
   * `notes`, with those words and their judgement.
   */
  readonly afterCursor: boolean;
}

/** The dashboard's own words (`describe` with viewId `'dashboard'`): the same slots a view carries, judged the same way. */
export interface DashboardWordsView {
  readonly prose: readonly ProseStatusView[];
  readonly proposals: readonly ProposalView[];
}

export interface ProposalView {
  readonly slot: ProseStatusView['slot'];
  /** The proposing commit's id — what accept and decline name. */
  readonly proposal: string;
  readonly text: string;
  readonly status: 'open' | 'accepted' | 'declined';
  readonly author: ProseStatusView['author'];
  readonly levels: readonly string[];
  readonly basis?: Readonly<Record<string, unknown>>;
  readonly by?: string;
  readonly reason?: string;
}

export interface ProseRefView {
  readonly span: readonly [number, number];
  /** A commit by its id. */
  readonly commit?: string;
  /** A bookmark by its ID (`b1`, …), never its name — which is why renaming a bookmark leaves every note working. */
  readonly bookmark?: string;
  /** The target's name as it read when the link was made, shown in the phrase's tooltip (a later rename may leave it stale). */
  readonly label?: string;
  /**
   * The name the session holds NOW for the bookmark or saved selection this ref cites, joined from the same read's
   * own lists (`./proseRefs.ts` · `nameCitedTargets`). Absent for a commit ref, and when the session no longer holds
   * the target — the words then fall back to {@link ProseRefView.label}.
   */
  readonly named?: string;
  /** A saved selection by its ID (`p1`, …) — a click applies the saved logic, it never seeks. */
  readonly saved?: string;
  /** The number the ref's words state about the commit it cites (src/prose `ProseClaim`), as stored — read so an edit can keep it. Absent when the ref carries none, or the stored one is not a claim's shape. */
  readonly claim?: ProseClaim;
  /** What the read said about the ref (src/prose `ClaimCheck`), as served. Absent when the record carries no claim, or on an older wire: nothing is said about the record then. */
  readonly check?: ClaimCheckView;
}

/** A ref's check as the wire serves it, derived by the session at every read and never recomputed here. */
export interface ClaimCheckView {
  readonly status: CheckStatus;
  /** The count the record holds at `at` (`holds`, `differs`). */
  readonly recorded?: number;
  /** The commit the ref's position stands at. */
  readonly at?: string;
  /** Why the count was not read (`not-checked`). Absent when the wire sent a reason this build does not know. */
  readonly reason?: NotCheckedReason;
  /** A reason accompanied a not-checked result but was outside this reader's vocabulary. */
  readonly reasonUnstated?: true;
}
