import { PROSE_VIEW_PREFIX } from '../../branches/index.js';
import { isActor, type Actor } from '../../cause/index.js';
import { groupMatcher, pointSource, resolveGroup } from './group.js';
import { watchSaved } from './saved.js';
import { rowIdText } from '../../data/rowId.js';
import { cellOf } from '../../data/rowRecord.js';
import { isRejection, type DataProviderRejection, type EvaluateOptions, type EvaluateResult } from '../../data/types.js';
import { onBookmarkChange } from '../../def/bookmarkChanges.js';
import type { BookmarkStore, SavedStore } from '../../def/types.js';
import type { CommitRecord } from '../../log/index.js';
import { isNoteSubject, type ProseRecord } from '../../prose/index.js';
import { rowsAt, type DataReason, type TableData } from '../positionRows.js';
import { SAVED_ROWS_LIMIT, type SavedRowsPlace } from '../savedRows.js';
import { MAX_POLICY_REVISION_LENGTH, type SelectionHistoryGrant } from '../historyGrant.js';
import type { InteractionSession } from '../contract.js';

export { pointSource };

/** A host must grant both the cited selection and the disclosure of row identities. */
export interface NoteCitationGrant extends SelectionHistoryGrant {
  /** Allow one or more keyed rows, including bound saved conditions. Defaults to isolated, single-row points. */
  readonly allowGroups?: boolean;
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

export interface Source {
  savedStore: SavedStore;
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

/** A saved selection may be withdrawn on another session of the same dashboard. */
export function observeNoteSelections(session: InteractionSession, changed: (id: string) => void): (() => void) | undefined {
  const source = sources.get(session);
  return source && watchSaved(source.savedStore, changed);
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
    const prior = path.slice(0, index);
    const group = resolveGroup(source, grant, note, prior, ref);
    if (!group.ok) return group;
    const { step, conditions, primary: { viewId, field }, groups } = group;
    const fieldsAllowed = () => current() && (!groups || grant.allowGroups === true)
      && conditions.every(c => grant.allows(c.viewId, c.field) === true && current());
    if (!fieldsAllowed()) return denied();
    const table = source.place(viewId)?.table;
    if (!table || conditions.some(c => source.place(c.viewId)?.table !== table)) {
      return refuse('ambiguous', 'The cited conditions must resolve to one chart table.');
    }
    const key = source.key(table);
    if (!key) return refuse('no-key', 'The chart needs a declared row key.');
    const rowsAllowed = () => conditions.every(c => grant.allowsRows(c.viewId, table, key) === true && current());
    if (!rowsAllowed()) return denied();
    if (group.picks?.some(pick => prior.find(c => c.id === pick.commitId)?.pointSource !== pointSource(session, table))) {
      return refuse('unverified-source', 'The original chart source or bookmark position could not be verified.');
    }
    const matches = conditions.map(groupMatcher);
    if (matches.includes(undefined)) return refuse('ambiguous', 'The selected conditions could not be verified.');
    const before = source.data(table);
    const stood = rowsAt(step, table, before);
    if ('reason' in stood) return refuse(stood.reason, 'The cited table version is unavailable.');
    // Check keys across the complete bounded table, including rows outside the selection.
    // A duplicate on an unselected row would light that row too.
    // The explicit extent (including undefined) and commit also pin derived columns
    // and physical table slots to this step independently of the viewer's cursor.
    const answer = await source.read(table, {
      mode: 'rows', columns: [...new Set([...conditions.map(c => c.field), key])], extent: stood.extent, limit: SAVED_ROWS_LIMIT,
    }, step.id);
    if (!fieldsAllowed() || !rowsAllowed()) return denied();
    if (source.cursor() !== cursor || source.path().at(-1) !== path.at(-1) ||
        !group.current() || source.data(table).version !== before.version) {
      return refuse('version-moved', 'The session or source changed during the read.');
    }
    if (isRejection(answer) || !answer.rows) {
      return refuse('unavailable', 'The cited table could not be read at the checked version.');
    }
    if (answer.count > SAVED_ROWS_LIMIT || answer.count !== answer.rows.length) {
      return refuse('too-many', 'The whole key set must fit the saved rows limit.');
    }
    const ids = new Set<string>();
    const rowIds: string[] = [];
    for (const row of answer.rows) {
      const id = rowIdText(cellOf(row, key));
      if (!id || ids.has(id)) return refuse('ambiguous', 'A row key is missing, inexact or duplicated.');
      ids.add(id);
      if (matches.every(match => match!(row))) rowIds.push(id);
    }
    if (rowIds.length === 0) return refuse('missing', 'The cited point has no row.');
    if (!groups && rowIds.length !== 1) return refuse('ambiguous', 'The cited point has more than one row.');
    return { ok: true, noteCommitId, refIndex, span: [...ref.span], commitId: step.id, viewId, field, table, rowIds,
      version: step.data?.[table] ?? null, ...stood };
  } catch {
    return denied();
  }
}
