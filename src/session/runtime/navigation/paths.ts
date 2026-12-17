import type { Actor } from '../../../cause/index.js';
import type { CommitRecord } from '../../../log/index.js';
import { namedMove } from '../../orderedHistory/pathOrigin/move.js';
import { side } from '../../orderedHistory/recording.js';
import { listSessionPaths, pathToRewind } from '../../pathQueries.js';
import { slugForCommit, uniqueSlug } from '../../../branches/index.js';
import type {
  ArchivePathResult,
  BranchInfo,
  DiscardResult,
  GapOp,
  GapRow,
  NewPathResult,
  PathInfo,
  PathsListOptions,
  RenamePathResult,
  RestorePathResult,
  SwitchPathResult,
} from '../../types.js';
import type { LiveSession } from '../state.js';
import { seekTo } from './move.js';
import { movedSince } from '../changes/guards.js';
import { branchPath } from './lineage.js';
import { recordAt } from './lookups.js';
import { noteRefused } from '../changes/refusal.js';

export function branches(session: LiveSession): readonly BranchInfo[] {
  const records = session.log.records;
  if (records.length === 0) return [];
  const childCount = new Map<string, number>();
  for (const r of records) {
    if (r.parent !== null) childCount.set(r.parent, (childCount.get(r.parent) ?? 0) + 1);
  }
  return records
    .filter((r) => (childCount.get(r.id) ?? 0) === 0) // a leaf (no children) is a branch tip
    .map((leaf) => ({
      tip: leaf.id,
      length: branchPath(session, leaf.id).length,
      actor: leaf.cause.requestedBy,
      active: leaf.id === session._head,
    }));
}

// ── named paths (BR-1: refs + HEAD beside the log; journaled ref-events) ────

export function paths(session: LiveSession, opts: PathsListOptions = {}): readonly PathInfo[] {
  return listSessionPaths(session.refs, session.log.records, id => branchPath(session, id), opts);
}

export function switchPath(session: LiveSession, name: string, actor?: Actor): SwitchPathResult {
  const result = namedMove(session, session.refs, session._cursor, name, actor, tip => {
    seekTo(session, tip);
    session._head = tip;
  });
  return result.ok ? result : lifecycleGap(session, 'switchPath', result.detail, name, actor);
}

export function renamePath(session: LiveSession, from: string, to: string, actor?: Actor): RenamePathResult {
  const res = session.refs.rename(from, to);
  if (!res.ok) {
    return lifecycleGap(session, 'renamePath', res.detail, from, actor);
  }
  side(session, actor, { kind: 'rename-path', from, name: to });
  return { ok: true, name: to };
}

export function newPathAt(session: LiveSession, commitId: string, name?: string, actor?: Actor): NewPathResult {
  const record = recordAt(session, commitId);
  if (!record) {
    return lifecycleGap(session, 'newPathAt', `no commit "${commitId}" to start a path at`, commitId, actor);
  }
  const chosen = name ?? uniqueSlug(slugForCommit(record), (n) => session.refs.has(n));
  const res = session.refs.createAt(chosen, commitId);
  if (!res.ok) {
    return lifecycleGap(session, 'newPathAt', res.detail, chosen, actor);
  }
  side(session, actor, { kind: 'new-path', name: res.name, to: commitId });
  // The new path is the active lineage: the next act extends its tip.
  seekTo(session, commitId);
  session._head = commitId;
  return { ok: true, name: res.name, cursor: commitId };
}

// ── the trail lifecycle (TL-1: refs move, commits are forever) ─────────────

/** An approval names a position the session no longer stands at: the one refusal of a moved position (`stale-offer`), for a door that is not `dispatch`. */
export function refusedElsewhere(session: LiveSession, op: GapOp, asOf: string, target: string, actor: Actor): { ok: false; gap: GapRow } {
  const gap = session.gapLedger.file('stale-offer', op, movedSince(session, asOf), target);
  noteRefused(session, actor, gap);
  return { ok: false, gap };
}

/** File a lifecycle rejection as a typed gap (R14) — never a silent no-op. */
export function lifecycleGap(session: LiveSession, op: GapOp, detail: string, target: string, actor?: Actor): { ok: false; gap: GapRow } {
  const gap = session.gapLedger.file('guard-failed', op, detail, target);
  noteRefused(session, actor, gap);
  return { ok: false, gap };
}

export function archivePath(session: LiveSession, name: string, opts: { as?: Actor } = {}): ArchivePathResult {
  const res = session.refs.archive(name, opts.as ?? session.defaultActor);
  if (!res.ok) return lifecycleGap(session, 'archivePath', res.detail, name, opts.as ?? session.defaultActor);
  // The cursor does NOT move: hiding a path is a change of VIEW, not of
  // position — you are still standing exactly where you were standing.
  side(session, opts.as ?? session.defaultActor, { kind: 'archive', name });
  return { ok: true, name, tip: res.tip, detached: res.detached };
}

export function restorePath(session: LiveSession, name: string, opts: { as?: Actor } = {}): RestorePathResult {
  const res = session.refs.restore(name, opts.as ?? session.defaultActor);
  if (!res.ok) return lifecycleGap(session, 'restorePath', res.detail, name, opts.as ?? session.defaultActor);
  side(session, opts.as ?? session.defaultActor, { kind: 'restore', name });
  return { ok: true, name, tip: res.tip };
}

export function discardFromHere(session: LiveSession, opts: { at?: string; as?: Actor } = {}): DiscardResult {
  const at = opts.at ?? session._cursor;
  if (at === null) return lifecycleGap(session, 'discardFromHere', 'there are no steps yet — nothing to discard', '', opts.as ?? session.defaultActor);
  if (!session.log.records.some((r) => r.id === at)) {
    return lifecycleGap(session, 'discardFromHere', `no commit "${at}" to discard from`, at, opts.as ?? session.defaultActor);
  }
  const target = pathToRewind(session.refs, id => branchPath(session, id), at);
  if ('detail' in target) return lifecycleGap(session, 'discardFromHere', target.detail, at, opts.as ?? session.defaultActor);

  // The abandoned future is NAMED from the tip it ends at, so it reads back as
  // itself in the archived list ("discarded-premium-focus"), and is unique.
  const tipRecord = recordAt(session, target.tip) as CommitRecord;
  const keepAs = uniqueSlug(`discarded-${slugForCommit(tipRecord)}`, (n) => session.refs.has(n));
  const res = session.refs.discardTo(target.name, at, keepAs, opts.as ?? session.defaultActor);
  /* v8 ignore next 2 -- refs.discardTo re-checks what pathToRewind + uniqueSlug already guarantee: a live, non-archived ref whose tip differs from `at` (the attached arm can only name a ref HEAD rides, and the frozen-ref rule keeps HEAD off archived refs — refs.ts's `_archived ⊆ _branches` + rename-refuses-archived invariants, both pinned in src/branches/lifecycle.test.ts; the detached arm draws heirs from `branches()`, visible only), and a free, valid keepAs. The arm is a belt on the ref layer's own contract, unreachable through this method. */
  if (!res.ok) return lifecycleGap(session, 'discardFromHere', res.detail, target.name, opts.as ?? session.defaultActor);

  side(session, opts.as ?? session.defaultActor, { kind: 'discard', name: target.name, to: at, kept: keepAs });
  // The path now ends here: head AND cursor sit at `at`, fold rebuilt there.
  session._head = at;
  seekTo(session, at);
  const steps = branchPath(session, target.tip).length - branchPath(session, at).length;
  return { ok: true, path: target.name, at, kept: res.kept, keptTip: res.from, steps };
}
