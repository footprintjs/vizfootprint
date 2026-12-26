import { enroll, OriginRecorder } from './pathOrigin/state.js';
import { prepareOriginRestore, type OriginPointer } from './pathOrigin/restore.js';
import { earlierCheckpointRevision } from './earlierRevision.js';
import { validateBookmarkCounter } from './bookmarkAllocation.js';
import { serializeLog, deserializeLog } from '../../log/index.js';
import { recordById } from '../../log/log.js';
import { COMMIT_VERBS, verbOf } from '../../branches/features.js';
import { isClearedSelection } from '../../branches/fold.js';
import { isPairKind } from '../../data/index.js';
import type { InteractionSession } from '../contract.js';
import type { NotMadeAct } from '../types.js';
import { attach, complete, completeNative, hydrateNavigation, bookmarkCounter, type NativeNavigation } from './recording.js';
import { restoreNavigation } from './navigation.js';
import { declinedCallsPart, keepDeclinedCalls, keepMoveCalls, moveCallsPart, restoreDeclinedCalls, restoreMoveCalls } from './moveCalls.js';
import type { AgentCallIdentity } from '../../log/agentCall.js';
import { SIDE_ACT_KINDS, type Entry, type StreamIdentity } from './types.js';
import { nativeEntries, nativeHistoryOwners } from './nativeEntries.js';
import { ACTS_RECORDS } from '../formatNames.js';
import { nameHistory, refuseStatementOnNewHistory, RESTORE_REFUSALS, ruleReaderRecords, statementIn, type EarlierReaderRecordsStatement } from './readerRecords.js';

const CLEARED_KIND = 'clear';
const UNCLASSIFIED_COMMIT_KIND = 'commit';

/** Projected ordered-history kind names. Reader authority and value admission still apply to each act. */
export const ORDERED_ACT_KINDS = Object.freeze([
  ...COMMIT_VERBS, CLEARED_KIND, UNCLASSIFIED_COMMIT_KIND, ...SIDE_ACT_KINDS,
] as const);
export type OrderedActKind = (typeof ORDERED_ACT_KINDS)[number];

export interface Checkpoint { readonly body: string; readonly sha256: string }
export async function digest(body: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

export interface OrderedHistoryOptions { readonly nativeUndo?: true }
export interface OrderedHistoryOpenOptions extends OrderedHistoryOptions { readonly pathEventOrigins?: true }
export interface OrderedHistoryRestoreOptions extends OrderedHistoryOptions, EarlierReaderRecordsStatement { readonly pathEventOrigins?: OriginPointer }

function projectAct(log: InteractionSession['log'], row: Entry | undefined) {
  if (!row) return undefined;
  if (row.kind !== 'commit') {
    const { witness: _, pathOrigin: _private, ...act } = row as typeof row & { pathOrigin?: unknown };
    return act;
  }
  const r = recordById(log, row.id);
  if (!r) return undefined;
  const verb = verbOf(r);
  const projectedKind: OrderedActKind = (verb === 'select' || verb === 'filter') && isClearedSelection(r)
    ? CLEARED_KIND : verb ?? UNCLASSIFIED_COMMIT_KIND;
  // Keep the existing host-facing row type open to string discriminators.
  const kind: string = projectedKind;
  // A two-column kind (a cell, a neighbourhood) carries its pair: its `field` is only the joint label, and a
  // cell's two sides cannot be read without the two columns they are on. Every other commit keeps its shape.
  // A commit made as one step of a larger request (a batch, "clear all", one agent turn) keeps the record's own
  // `correlationId`. Absent when the record has none, so every other act keeps its shape.
  return { id:r.id, at:r.id, kind,
    viewId:r.viewId, field:r.field, value:r.value, ...(isPairKind(r.kind) && r.fields !== undefined ? { fields: r.fields } : {}),
    by:r.cause.requestedBy, computedBy:r.cause.computedBy,
    // who approved it, as the host stated it: there only when the record holds an approval, so every other act keeps its shape
    ...(r.approval !== undefined ? { approvedBy: r.approval.by } : {}),
    ...(r.correlationId !== undefined ? { correlationId: r.correlationId } : {}),
    // a clear of several selections as one act names every selection it cleared; absent on every other act
    ...(r.clears !== undefined ? { clears: r.clears } : {}) };
}

function open(session: InteractionSession, identity: StreamIdentity, rows: Entry[], lineage: string, nativeUndo: boolean, origins?: OriginRecorder,
  waiting = false, moveCalls = new Map<string, AgentCallIdentity>(), declinedCalls = new Map<string, AgentCallIdentity>(), notMade?: readonly NotMadeAct[]) {
  for (const key of ['stream', 'generation', 'dataRevision'] as const) {
    if (typeof identity[key] !== 'string' || !identity[key].length || identity[key].length > 256) throw new Error('invalid stream identity');
  }
  const scope = Object.freeze({stream:identity.stream, generation:identity.generation, dataRevision:identity.dataRevision});
  attach(session, rows, nativeUndo);
  keepMoveCalls(session, moveCalls);
  keepDeclinedCalls(session, declinedCalls);
  if (origins) enroll(session, origins);
  const log = session.log;
  const witness = (position: number) => position === 0 ? lineage : rows[position - 1]?.witness;
  const history = {
    session, identity:scope, lineage,
    get complete() { return complete(session); },
    witness,
    get length() { return rows.length; },
    /** Trusted host projection. Record references resolve through the canonical log index. */
    at(index: number) { return projectAct(session.log, rows[index]); },
    async checkpoint(): Promise<Checkpoint> {
      if (origins && !origins.eligible) throw new Error('path-origin recording is incomplete');
      if (!complete(session)) throw new Error('ordered history has a missing prefix');
      const records = session.log.records;
      const nav = restoreNavigation(rows, records, nativeUndo);
      if (nav.cursor !== session.cursor() || nav.head !== session.head) throw new Error('untracked session position');
      const bookmarks = session.bookmarks();
      const counter = validateBookmarkCounter((session as InteractionSession & NativeNavigation)[bookmarkCounter], rows, bookmarks);
      const profile = origins ? {version:4, originPrefix:origins.prefix, nativeUndo} : {version:nativeUndo ? 3 : 2};
      // A history that still waits for the host's statement writes the body it was restored from: no reader records named.
      const body = JSON.stringify({...profile, ...(waiting ? {} : {readerRecords:ACTS_RECORDS}), bookmarkCounter:counter, lineage, ...scope, dashboardRevision:session.revision, log:serializeLog(records),
        entries:origins ? origins.pairs.serialize(rows) : rows, ...moveCallsPart(session), ...declinedCallsPart(session), gaps:session.gaps(), bookmarks, head:nav.head, cursor:nav.cursor});
      const sha256 = await digest(body);
      if (origins && !origins.eligible) throw new Error('path-origin recording is incomplete');
      return {body, sha256};
    },
  };
  nameHistory(session, lineage, waiting);
  nativeEntries.set(history, rows);
  nativeHistoryOwners.set(history, Object.freeze({
    session, log, entries: rows, lineage, identity: scope, witness,
    get complete() { return completeNative(session, log); },
    get length() { return rows.length; },
    at(index: number) { return projectAct(log, rows[index]); },
  }));
  const opened: {
    /** What opening it could not make again although nothing failed (`ReplayResult.notMade`). Present only when there is something. */
    readonly notMade?: readonly NotMadeAct[];
  } = notMade === undefined ? {} : { notMade };
  return Object.assign(history, opened);
}
export type OrderedHistory = ReturnType<typeof open>;

export function openOrderedHistory(session: InteractionSession, identity: StreamIdentity, options?: OrderedHistoryOpenOptions): OrderedHistory {
  if (session.log.records.length || session.gaps().length || session.bookmarks().length || !(hydrateNavigation in session)) {
    throw new Error('ordered history requires a fresh native session');
  }
  refuseStatementOnNewHistory(options, 'The options of `openOrderedHistory` are');
  return open(session, identity, [], crypto.randomUUID(), options?.nativeUndo === true,
    options?.pathEventOrigins === true ? new OriginRecorder(0) : undefined);
}

/** An identity as the call names it. Opening a history waits, and the app may use its own object again meanwhile (`../../detach/README.md`). */
const named = ({ stream, generation, dataRevision }: StreamIdentity): StreamIdentity => ({ stream, generation, dataRevision });

/** The expected digest and identity come from the host's committed checkpoint pointer. */
export async function restoreOrderedHistory(create: () => InteractionSession, identity: StreamIdentity,
  body: string, trustedDigest: string, options?: OrderedHistoryRestoreOptions): Promise<OrderedHistory> {
  return restore(create, named(identity), body, trustedDigest, undefined, options?.nativeUndo === true, options?.pathEventOrigins,
    statementIn(options, 'The options of `restoreOrderedHistory` are'));
}

/** The column profile has already verified the only source/target data and definition delta. */
export function restoreVerifiedColumnHistory(create: () => InteractionSession, source: StreamIdentity,
  target: StreamIdentity, dashboardRevision: string, checkpoint: Checkpoint): Promise<OrderedHistory> {
  return restore(create, source, checkpoint.body, checkpoint.sha256, { identity: target, dashboardRevision });
}

async function restore(create: () => InteractionSession, identity: StreamIdentity, body: string, trustedDigest: string,
  successor?: { identity: StreamIdentity; dashboardRevision: string }, nativeUndo = false, pointer?: OriginPointer,
  statement?: unknown): Promise<OrderedHistory> {
  if (await digest(body) !== trustedDigest) throw new Error('checkpoint digest mismatch');
  const data = JSON.parse(body);
  if (data.version === 1) throw new Error('version 1 checkpoint lacks the dashboard bookmark allocation counter');
  // A revision written by 3.x is refused before anything compares it (`./earlierRevision.ts`)
  const earlier = earlierCheckpointRevision(data);
  if (earlier !== undefined) throw new Error(earlier);
  if ((data.version !== 2 && !(nativeUndo && data.version === 3) && !(pointer && data.version === 4)) || data.stream !== identity.stream || data.generation !== identity.generation ||
      data.dataRevision !== identity.dataRevision) throw new Error('checkpoint identity mismatch');
  const ruling = ruleReaderRecords(data, statement);
  if (ruling !== 'ready' && ruling !== 'waiting') throw new Error(RESTORE_REFUSALS[ruling]);
  const counter = validateBookmarkCounter(data.bookmarkCounter, data.entries, data.bookmarks);
  const records = deserializeLog(data.log);
  if (typeof data.lineage !== 'string' || data.lineage.length !== 36) throw new Error('checkpoint lineage missing');
  const origins = pointer === undefined ? undefined : prepareOriginRestore(data, pointer, nativeUndo);
  const rows = origins?.entries ?? data.entries;
  const nav = restoreNavigation(rows, records, data.version === 3 || (data.version === 4 && nativeUndo), origins);
  const moveCalls = restoreMoveCalls(data, rows);
  const declinedCalls = restoreDeclinedCalls(data, rows);
  if (nav.cursor !== data.cursor || nav.head !== data.head) throw new Error('checkpoint cursor mismatch');
  const session = create();
  if (!(hydrateNavigation in session) || session.log.records.length || session.gaps().length || session.bookmarks().length ||
      session.revision !== (successor?.dashboardRevision ?? data.dashboardRevision)) throw new Error('checkpoint needs a fresh matching dashboard');
  const replay = await session.replay(records);
  if (!replay.ok || session.gaps().length) {
    // the replay's own sentence rides with the refusal, in the message and as its `cause` — read off what
    // the session answered, which a host's own session shapes (a refusal it gave no words has none to carry)
    const said: unknown = !replay.ok ? (replay as { readonly gap?: { readonly detail?: unknown } }).gap?.detail : session.gaps()[0]?.detail;
    const why = typeof said === 'string' ? said : undefined;
    throw new Error(`native replay could not restore this checkpoint${why === undefined ? '' : `: ${why}`}`, why === undefined ? undefined : { cause: why });
  }
  const native = session as InteractionSession & NativeNavigation;
  native[hydrateNavigation](nav.refs, nav.head, nav.cursor, counter);
  for (const gap of data.gaps) session.gapLedger.file(gap.code, gap.op, gap.detail, gap.target);
  const restored = session.restoreBookmarks(data.bookmarks);
  if (restored.refused.length || restored.reidentified.length || restored.restored.length !== data.bookmarks.length) throw new Error('incomplete bookmark restore');
  return open(session, successor?.identity ?? identity, rows, data.lineage, nativeUndo, origins?.recorder, ruling === 'waiting', moveCalls, declinedCalls, replay.notMade);
}
