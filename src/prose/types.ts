import type { ClaimCheck, ProseClaim } from './claim.js';

/**
 * The chart text layer (layer 4, fourth plane beside data, encoding and
 * arrangement): the words a view carries — title, caption, alt text, how to
 * read it — as declared DATA with a cause. Every slot is a record, never a
 * bare string: who wrote it (a person, an agent, or derived from the encoding
 * surface), what kind of claim it makes, and what it was written against, so
 * the library can say when it went stale instead of letting it lie.
 */

/** The slots a view may carry, each with its own job. */
export const PROSE_SLOTS = ['title', 'caption', 'altShort', 'altLong', 'howToRead'] as const;

/**
 * The one prose subject that is not a view: the DASHBOARD itself. `describe`
 * with this id sets the words for the whole cockpit — its `title`, its
 * `caption` (the summary of what the dashboard shows now), its `howToRead`.
 * It binds nothing, so a basis states filters, columns or an analysis, never
 * encodings; and no slot of it can be derived — there is no surface to derive
 * from. Declared in the def like any view's prose: `{ viewId: 'dashboard', slots }`.
 */
export const DASHBOARD_PROSE_ID = 'dashboard';

/**
 * NOTES — the chart text layer's other non-view subjects: a note is words on the
 * dashboard (the Text tool), addressed `note:<id>`, created by the first
 * `describe` on a fresh id and gone when its last slot goes back to nothing.
 * A note carries a `title` and a `caption` (the body) whose refs link words
 * to commits and bookmarks; like the dashboard it binds nothing, so nothing of it
 * is derived and its basis never states encodings.
 */
export const NOTE_PROSE_PREFIX = 'note:';

/** The shape of a note's id: letters, digits, `_`, `.`, `-` — never blank, never spaces. */
const NOTE_ID = /^[A-Za-z0-9_.-]+$/;

/** Is this prose subject a note (`note:<id>` with an id-shaped id)? */
export function isNoteSubject(viewId: string): boolean {
  return viewId.startsWith(NOTE_PROSE_PREFIX) && NOTE_ID.test(viewId.slice(NOTE_PROSE_PREFIX.length));
}
export type ProseSlot = (typeof PROSE_SLOTS)[number];

/**
 * The kind of claim a sentence makes (Lundgard & Satyanarayan's four levels):
 * construction = what the chart is (kind, channels, ranges); statistic = a
 * number the data holds; trend = a shape a reader perceives; causal = why —
 * a claim the data cannot carry.
 */
export const CLAIM_LEVELS = ['construction', 'statistic', 'trend', 'causal'] as const;
export type ClaimLevel = (typeof CLAIM_LEVELS)[number];

/** Who wrote the words: a person, an agent, the library from the encoding surface, or a person editing an agent's draft. */
export const AUTHOR_KINDS = ['human', 'agent', 'derived', 'humanEdited'] as const;
export type AuthorKind = (typeof AUTHOR_KINDS)[number];

export interface ProseAuthor {
  readonly kind: AuthorKind;
  /** Set when the words were ACCEPTED from a proposal: the proposing commit's id (that is how a proposal reads as accepted). */
  readonly acceptedFrom?: string;
  /** Who accepted them. */
  readonly acceptedBy?: string;
  /** A name or actor id, echoed verbatim. */
  readonly by?: string;
  /** The model that wrote (or drafted) it, when an agent did. */
  readonly model?: string;
  /** When, ISO 8601, echoed verbatim. */
  readonly at?: string;
  /** The commit the words were written at (a session-authored slot). */
  readonly commitId?: string;
}

/**
 * What the words were written AGAINST — structured, so the library can say
 * not just that a caption is stale but what moved. Agent-written prose must
 * state one: without a basis, a model's words are indistinguishable from
 * stated fact.
 */
export interface ProseBasis {
  /** The channel→field bindings the view showed. */
  readonly encodings?: Readonly<Record<string, string>>;
  /** The live selections the words counted on, viewId → the clause value as JSON-safe data. */
  readonly filters?: Readonly<Record<string, unknown>>;
  /** The columns the words name. */
  readonly columns?: readonly string[];
  /** The declared analysis the words quote, if any. */
  readonly analysisId?: string;
  /** The commit id the words were written at (informational; staleness is judged structurally). */
  readonly atCommit?: string | null;
  /** A person's edit of an agent's words keeps the agent's own basis here, as it was — the evidence the edit started from. */
  readonly editedFrom?: ProseBasis;
}

/**
 * A REF: a span of the text that points at a saved interaction — a commit, a
 * bookmark or a saved selection, each by its id — so a reader can see the act
 * and click to go there, and an agent's summary carries the position each sentence was
 * computed at. In the UI the cited phrase is its own link (`PhraseLink`).
 */
export interface ProseRef {
  /** Character span `[start, end)` within `text`. */
  readonly span: readonly [number, number];
  /** A commit by its id. */
  readonly commit?: string;
  /** A bookmark by its ID (`b1`, …), never its name — that is what lets a bookmark be renamed without touching a word of the prose. */
  readonly bookmark?: string;
  /** A saved selection by its ID (`p1`, …) — clicking it APPLIES the condition (an ordinary act), it does not seek. Renaming the picture leaves this ref pointing at it. */
  readonly saved?: string;
  /** Words for the anchor, echoed verbatim — the name as it read when the link was made, which a later rename may leave stale. */
  readonly label?: string;
  /** The number the span states about the cited COMMIT (only on a commit ref: never a bookmark, a name that can move, nor a saved selection, which has no position). Stored; its check is derived at every read. */
  readonly claim?: ProseClaim;
}

/** A ref as a read serves it: as stored, plus the check derived at that read when its record carries a claim. */
export interface ServedRef extends ProseRef {
  readonly check?: ClaimCheck;
}

export interface ProseRecord {
  /** The words. May be absent only for a `derived` author (the library renders the construction line itself). */
  readonly text?: string;
  /** The kinds of claim the words make. Default: none stated. */
  readonly levels?: readonly ClaimLevel[];
  readonly author: ProseAuthor;
  readonly basis?: ProseBasis;
  /** `decorative` lets a chart with nothing to say leave its alt empty on purpose. Default `informative`. */
  readonly role?: 'informative' | 'decorative';
  /** Spans of the text that point at a saved interaction. */
  readonly refs?: readonly ProseRef[];
}

/**
 * A PROPOSAL on the table for one slot: an agent's (or anyone's) draft that a
 * person accepts or declines. It lives in its own lane of the log — the
 * proposing commit under `prose:<view>` with field `<slot>:proposal` — so it
 * can never become the live words by last-wins. Accepting lands the words on
 * the slot with `author.acceptedFrom` = the proposing commit; declining lands
 * a `declined` value with its reason. Both stay on the record.
 */
export interface ProseProposal {
  readonly record: ProseRecord;
  readonly status: 'open' | 'declined';
  /** For a decline: the proposing commit it answers. */
  readonly proposal?: string;
  /** Who proposed (or declined) — the session stamps it from the cause. */
  readonly by: string;
  readonly reason?: string;
}

/** A proposal as the wire serves it at the cursor, its status derived: accepted when the slot's live words came from it. */
export interface ProposalStatus {
  readonly slot: ProseSlot;
  /** The proposing commit's id. */
  readonly proposal: string;
  readonly record: ProseRecord;
  readonly status: 'open' | 'accepted' | 'declined';
  /** Who proposed it (or, after a decline, who declined). */
  readonly by: string;
  readonly reason?: string;
}

/** The suffix a proposal lane carries in the commit's field: `<slot>:proposal`. */
export const PROPOSAL_LANE = ':proposal';

/** A view's declared prose: the def's `prose[]` entry. */
export interface ProseDecl {
  readonly viewId: string;
  readonly slots: Readonly<Partial<Record<ProseSlot, ProseRecord>>>;
}

/** What a slot looks like AT THE CURSOR: the record, plus whether its basis still matches what is on screen. */
export interface ProseStatus {
  readonly slot: ProseSlot;
  readonly record: ProseRecord;
  /** `derived` slots are recomputed every read and can never go stale. */
  readonly status: 'current' | 'stale' | 'derived';
  /** For a stale slot: which parts of the basis moved (`encodings`, `filters`, `columns`, `analysis`). */
  readonly changed: readonly string[];
  /** The rendered words: the record's text, or the derived construction line. */
  readonly text: string;
  /** The record's refs, as declared (a derived slot has none) — each with its `check` when the record carries a claim. */
  readonly refs: readonly ServedRef[];
}

/** A refusal of a prose record — the same sentence at the def door, at dispatch, and in a lint list. */
export interface ProseProblem {
  readonly viewId: string;
  readonly slot: ProseSlot | string;
  readonly rule: string;
  readonly sentence: string;
}

/** The surface a derived construction line reads (structurally the def's ViewEncodingDecl). */
export interface ProseSurface {
  readonly viewId: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
}
