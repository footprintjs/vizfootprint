import { foldStateAt, PROSE_VIEW_PREFIX } from '../../branches/index.js';
import { isActor, type Actor } from '../../cause/index.js';
import { clauseFromWire } from '../../data/clauseFromWire.js';
import { clauseMatcher } from '../../data/predicate.js';
import { rowIdText } from '../../data/rowId.js';
import { cellOf } from '../../data/rowRecord.js';
import { isRejection, type DataProviderRejection, type EvaluateOptions, type EvaluateResult } from '../../data/types.js';
import { onBookmarkChange } from '../../def/bookmarkChanges.js';
import type { BookmarkStore } from '../../def/types.js';
import type { CommitRecord } from '../../log/index.js';
import { isNoteSubject, type ProseRecord } from '../../prose/index.js';
import { rowsAt, type DataReason, type TableData } from '../positionRows.js';
import { SAVED_ROWS_LIMIT, type SavedRowsPlace } from '../savedRows.js';
import { MAX_POLICY_REVISION_LENGTH, type SelectionHistoryGrant } from '../historyGrant.js';
import type { InteractionSession } from '../session.js';

/** A host must grant both the cited selection and the disclosure of row identities. */
export interface NoteCitationGrant extends SelectionHistoryGrant {
  allowsRows(viewId: string, table: string, key: string): boolean;
}

export interface NoteCitationAccess {
  readonly as: Actor;
  /** One immutable grant for the authorized reader. Replace on policy change or revocation. */
  currentGrant(): NoteCitationGrant | undefined;
}

type Reason = DataReason | 'not-authorized' | 'not-held' | 'no-ref' | 'no-position' | 'not-ancestor' |
  'unverified-source' | 'not-point' | 'ambiguous' | 'no-key' | 'too-many' | 'missing' | 'version-moved' | 'unavailable';
export type NoteCitationResult =
  | { readonly ok: false; readonly reason: Reason; readonly rejected: string }
  | {
    readonly ok: true;
    readonly noteCommitId: string;
    readonly refIndex: number;
    readonly span: readonly [number, number];
    readonly commitId: string;
    /** Full native address, including the layer when the chart is layered. */
    readonly viewId: string;
    readonly field: string;
    readonly table: string;
    readonly rowIds: readonly string[];
    /** Version stamped on the cited step. Inline tables have no separate source version. */
    readonly version: string | null;
    readonly extent?: number;
  };

interface Source {
  path(): readonly CommitRecord[];
  cursor(): string | null;
  bookmarkStore: BookmarkStore;
  bookmarks: InteractionSession['bookmarks'];
  place(address: string): SavedRowsPlace | undefined;
  key(table: string): string | undefined;
  data(table: string): TableData;
  read(table: string, query: EvaluateOptions, at: string): Promise<EvaluateResult | DataProviderRejection>;
}

// Only the session knows the table a layer reads and how to query a historical extent.
const sources = new WeakMap<InteractionSession, Source>();
export function registerCitationSource(session: InteractionSession, source: Source): void {
  sources.set(session, source);
}

/** Watch for added or removed bookmark targets across this dashboard. Returns an unsubscribe function for native sessions. */
export function observeNoteBookmarks(session: InteractionSession, changed: (id: string) => void): (() => void) | undefined {
  const source = sources.get(session);
  return source && onBookmarkChange(source.bookmarkStore, changed);
}

// The definition revision does not include a session's override of the default table.
// A replay must preserve this identity verbatim, never fill it in from the new reader.
export function pointSource(session: Pick<InteractionSession, 'revision' | 'defaultTable'>, table: string): string {
  return JSON.stringify([session.revision, session.defaultTable, table]);
}

const refuse = (reason: Reason, rejected: string) => ({ ok: false as const, reason, rejected });
const denied = () => refuse('not-authorized', 'The current grant does not allow this citation.');

/**
 * Check the host's current reader identity before displaying a finding.
 * The host controls access to the prose. Each reference still needs its own row and field permissions.
 */
export function currentNoteCitationGrant(
  session: Pick<InteractionSession, 'commits'>, access: NoteCitationAccess,
): NoteCitationGrant | undefined {
  try {
    const grant = access.currentGrant();
    const actor = access.as;
    if (!grant || !isActor(actor) || grant.session !== session || grant.reader !== actor) return undefined;
    const revision = grant.revision;
    if (typeof revision !== 'string' || !revision || revision.length > MAX_POLICY_REVISION_LENGTH) return undefined;
    return grant;
  } catch {
    return undefined;
  }
}

/** Resolve one saved note span. Never seek, dispatch, run a model or apply a saved selection. */
export async function readNoteCitation(
  session: InteractionSession, noteCommitId: string, refIndex: number, access: NoteCitationAccess,
): Promise<NoteCitationResult> {
  const source = sources.get(session);
  try {
    const grant = currentNoteCitationGrant(session, access);
    if (!source || !grant) return denied();
    const revision = grant.revision;
    const reader = grant.reader;
    const current = () => currentNoteCitationGrant(session, access) === grant &&
      grant.reader === reader && grant.revision === revision;
    if (!current()) return denied();

    const cursor = source.cursor();
    const path = source.path();
    const index = path.findIndex(step => step.id === noteCommitId);
    const note = path[index];
    if (!note || (note.field !== 'caption' && note.field !== 'title') || !note.viewId.startsWith(PROSE_VIEW_PREFIX) ||
        !isNoteSubject(note.viewId.slice(PROSE_VIEW_PREFIX.length))) return refuse('not-held', 'No such note on this path.');
    const record = note.value as ProseRecord | null;
    const ref = Number.isSafeInteger(refIndex) && refIndex >= 0 ? record?.refs?.[refIndex] : undefined;
    if (!ref) return refuse('no-ref', 'No such reference on this note.');
    if (ref.saved !== undefined) return refuse('no-position', 'Saved conditions have no fixed position.');
    const position = () => ref.commit ?? source.bookmarks().find(b => b.id === ref.bookmark)?.commitId;
    const target = position();
    const step = path.slice(0, index).find(c => c.id === target);
    if (!step) return refuse('not-ancestor', 'The cited position is absent from the history of this note.');
    const { viewId, field } = step;
    if (grant.allows(viewId, field) !== true || !current()) return denied();
    const place = source.place(viewId);
    if (!place || step.kind !== 'point' || step.value == null) return refuse('not-point', 'The cited step must pick a point on a chart.');
    const table = place.table;
    const key = source.key(table);
    if (!key) return refuse('no-key', 'The chart needs a declared row key.');
    const rowsAllowed = () => grant.allowsRows(viewId, table, key) === true && current();
    if (!rowsAllowed()) return denied();
    if (step.pointSource !== pointSource(session, table) ||
        (ref.bookmark !== undefined && note.bookmarkTargets?.[ref.bookmark] !== target)) {
      return refuse('unverified-source', 'The original chart source or bookmark position could not be verified.');
    }
    // No other filters may silently drop out or start applying at the current cursor.
    const picks = Array.from(foldStateAt(path, step.id).values()).filter(entry => entry.kind === 'selection');
    if (picks.length !== 1 || picks[0]!.commitId !== step.id) return refuse('ambiguous', 'The citation needs one isolated selection.');
    const before = source.data(table);
    const stood = rowsAt(step, table, before);
    if ('reason' in stood) return refuse(stood.reason, 'The cited table version is unavailable.');
    // Check keys across the complete bounded table, including rows outside the selection.
    // A duplicate on an unselected row would light that row too.
    // The explicit extent (including undefined) and commit also pin derived columns
    // and physical table slots to this step independently of the viewer's cursor.
    const answer = await source.read(table, {
      mode: 'rows', columns: [...new Set([field, key])], extent: stood.extent, limit: SAVED_ROWS_LIMIT,
    }, step.id);
    if (!current() || grant.allows(viewId, field) !== true || !rowsAllowed()) return denied();
    if (source.cursor() !== cursor || source.path().at(-1) !== path.at(-1) ||
        position() !== target || source.data(table).version !== before.version) {
      return refuse('version-moved', 'The session or source changed during the read.');
    }
    if (isRejection(answer) || !answer.rows) {
      return refuse('unavailable', 'The cited table could not be read at the checked version.');
    }
    if (answer.count > SAVED_ROWS_LIMIT || answer.count !== answer.rows.length) {
      return refuse('too-many', 'The whole key set must fit the saved rows limit.');
    }
    const match = clauseMatcher(clauseFromWire(step.kind, field, step.value));
    const ids = new Set<string>();
    const rowIds: string[] = [];
    for (const row of answer.rows) {
      const id = rowIdText(cellOf(row, key));
      if (!id || ids.has(id)) return refuse('ambiguous', 'A row key is missing, inexact or duplicated.');
      ids.add(id);
      if (match(row)) rowIds.push(id);
    }
    if (rowIds.length === 0) return refuse('missing', 'The cited point has no row.');
    if (rowIds.length !== 1) return refuse('ambiguous', 'The cited point has more than one row.');
    return { ok: true, noteCommitId, refIndex, span: [...ref.span], commitId: step.id, viewId, field, table, rowIds,
      version: step.data?.[table] ?? null, ...stood };
  } catch {
    return denied();
  }
}
