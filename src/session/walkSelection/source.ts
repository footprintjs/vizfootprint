import type { CauseSelectionSession, CommitRecord } from '../../log/index.js';
import { recordById } from '../../log/recordIndex.js';
import { NEIGHBOURHOOD_ID_CEILING } from '../neighbourhood.js';
import type { InteractionSession } from '../contract.js';
import { readWalkId } from './indexed.js';

interface WalkSource {
  readonly log: CauseSelectionSession;
  active(viewId: string): string | undefined;
}

const sources = new WeakMap<InteractionSession, WalkSource>();
const settled = new WeakMap<CommitRecord, WalkSource>();

/** Bind the concrete session to the original native log at construction. */
export function registerWalkSession(
  session: InteractionSession, log: CauseSelectionSession, active: WalkSource['active'],
): void {
  sources.set(session, { log, active });
}

export function activeWalkCommit(session: InteractionSession, viewId: string): string | undefined {
  return sources.get(session)?.active(viewId);
}

/** Called by the native walk invocation after its own fold and publication finish. */
export function settleWalk(session: InteractionSession, record: CommitRecord): void {
  const owner = sources.get(session);
  if (owner && recordById(owner.log, record.id) === record) settled.set(record, owner);
}

function ownedWalk(session: InteractionSession, commitId: string): CommitRecord | undefined {
  const owner = sources.get(session);
  if (!owner) return;
  const record = recordById(owner.log, commitId);
  return record && settled.get(record) === owner ? record : undefined;
}

export interface WalkAddress {
  readonly viewId: string;
  readonly commitId: string;
}

export interface SettledWalk {
  readonly record: CommitRecord;
  readonly count: number;
  readonly question: Readonly<{ seed: unknown; derivation: unknown; hops: unknown; to?: unknown }>;
  readId(index: number): unknown;
}

export function findSettledWalk(session: InteractionSession, address: WalkAddress): SettledWalk | undefined {
  const record = ownedWalk(session, address.commitId);
  if (!record || record.id !== address.commitId || record.kind !== 'neighbourhood' || record.viewId !== address.viewId) return;
  const body = record.value as SettledWalk['question'] & { readonly ids: readonly unknown[] };
  const { ids, seed, derivation, hops } = body;
  if (!Array.isArray(ids) || ids.length > NEIGHBOURHOOD_ID_CEILING) return;
  const question = { seed, derivation, hops, ...(Object.hasOwn(body, 'to') && { to: body.to }) };
  return { record, count: ids.length, question, readId: index => readWalkId(ids, index) };
}

export function isCurrentWalk(session: InteractionSession, address: WalkAddress, record: CommitRecord): boolean {
  return ownedWalk(session, address.commitId) === record;
}

/**
 * The QUESTION a view's live clause was landed with — its commit's own value.
 *
 * WHY it is READ and not held: a neighbourhood's clause carries the walked
 * ids (the answer) and not the seed it walked from (the question), and the
 * question is already on the record. A second copy beside the fold would be
 * one more thing to keep in step; the commit id is already there, so the
 * session projects rather than re-derives. Undefined for every other kind —
 * their clause IS their whole question.
 */
export function liveWalkQuestion(log: CauseSelectionSession, at: string | undefined): unknown {
  const rec = log.records.find((r) => r.id === at);
  /* v8 ignore next -- every live clause was landed by a door that records its commit beside it (the law `gatherConditions` states in its own arms); the guard keeps the type honest */
  if (rec === undefined) return undefined;
  return rec.value;
}
