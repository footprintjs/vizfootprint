import { foldStateAt } from '../../branches/index.js';
import { clauseFromWire } from '../../data/clauseFromWire.js';
import { clauseMatcher } from '../../data/predicate.js';
import type { SavedClause } from '../../def/types.js';
import type { CommitRecord } from '../../log/index.js';
import type { ProseRef } from '../../prose/index.js';
import { savedDigest, savedLifetime } from './saved.js';
import type { NoteCitationGrant, Source } from './read.js';

const refuse = (reason: 'no-position' | 'unverified-source' | 'not-ancestor' | 'ambiguous' | 'not-point', rejected: string) =>
  ({ ok: false as const, reason, rejected });
const changed = () => refuse('unverified-source', 'The original chart source or saved reference could not be verified.');

// The definition revision does not include a session's override of the default table.
export function pointSource(session: Pick<NoteCitationGrant['session'], 'revision' | 'defaultTable'>, table: string): string {
  return JSON.stringify([session.revision, session.defaultTable, table]);
}

/** A saved condition has no position of its own. Only an enrolled note gives it one. */
export function resolveGroup(
  source: Source, grant: NoteCitationGrant, note: CommitRecord, prior: readonly CommitRecord[], ref: ProseRef,
) {
  const { session } = grant;
  const groups = grant.allowGroups === true;
  const savedId = ref.saved;
  if (savedId !== undefined) {
    const digest = note.savedSources?.[savedId];
    if (!groups || !digest) return refuse('no-position', 'Saved conditions have no fixed position.');
    const find = () => source.savedStore.list.find(item => item.id === savedId);
    const saved = find();
    if (!saved || !saved.conditions.length || saved.on?.table !== session.defaultTable ||
        saved.on.version !== (note.data?.[session.defaultTable] ?? null)) return changed();
    const alive = savedLifetime(source.savedStore, savedId);
    const current = () => {
      const item = find();
      return alive() && item !== undefined && savedDigest(session, item) === digest;
    };
    if (!current()) return changed();
    const conditions = structuredClone(saved.conditions);
    return { ok: true as const, step: note, conditions, primary: conditions[0]!, current, groups };
  }

  const position = () => ref.commit ?? source.bookmarks().find(b => b.id === ref.bookmark)?.commitId;
  const target = position();
  const step = prior.find(c => c.id === target);
  if (!step) return refuse('not-ancestor', 'The cited position is absent from the history of this note.');
  if (step.value == null || step.kind !== 'point' && !groups) return refuse('not-point', 'The cited step must pick a point on a chart.');
  const picks = Array.from(foldStateAt(prior, step.id).values()).filter(entry => entry.kind === 'selection');
  if (!groups && picks.length !== 1) return refuse('ambiguous', 'The citation needs one isolated selection.');
  if (!picks.some(pick => pick.commitId === step.id)) return refuse('not-point', 'The cited step must pick a point on a chart.');
  if (ref.bookmark !== undefined && note.bookmarkTargets?.[ref.bookmark] !== step.id) {
    return refuse('unverified-source', 'The original chart source or bookmark position could not be verified.');
  }
  const conditions = picks.map(pick => ({ viewId: pick.viewId, ...pick.clause }));
  const current = () => position() === step.id;
  return { ok: true as const, step, conditions, primary: step, current, groups, picks };
}

/** Never promote a missing or unsupported clause into a predicate matching all rows. */
export function groupMatcher({ kind, field, value }: SavedClause) {
  if (kind !== 'point' && kind !== 'interval' && kind !== 'match') return;
  const clause = clauseFromWire(kind, field, value);
  if (!clause || (clause.kind === 'interval' && clause.value === null) ||
      (clause.kind === 'point' && clause.value === undefined)) return;
  return clauseMatcher(clause);
}
