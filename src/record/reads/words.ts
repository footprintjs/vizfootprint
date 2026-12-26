import { PROSE_VIEW_PREFIX } from '../../branches/fold.js';
import { analysisKey, encodingKey, proseKey, selectionKey } from '../../branches/keys.js';
import { clauseFromWire } from '../../data/clauseFromWire.js';
import type { CommitRecord } from '../../log/index.js';
import { sameData } from '../../prose/status.js';
import { DASHBOARD_PROSE_ID, PROPOSAL_LANE, isNoteSubject, type ProseBasis, type ProseProposal, type ProseRecord } from '../../prose/types.js';
import { bookmarkOpen, chartNotHere, leavesNothing, neverRan, notOnPath, otherAxis, otherPick, otherWords, overwritten, savedSelection } from '../unknown.js';
import type { Used } from './used.js';

/**
 * WHAT WORDS USED: the steps they name, and what they say they were written against. A record leads back by keys, so a step
 * that words name is followed only while it is the last one that wrote its key. Else a sentence says that it is not.
 */
export function readWords(used: Used, { viewId, field, value, bookmarkTargets }: CommitRecord): void {
  const subject = viewId.slice(PROSE_VIEW_PREFIX.length);
  if (subject !== DASHBOARD_PROSE_ID && !isNoteSubject(subject) && !used.dashboard.holds(subject)) return used.open(chartNotHere(subject));
  if (value === null) return;
  const proposal = field.endsWith(PROPOSAL_LANE) ? (value as ProseProposal) : undefined;
  const slot = proposal === undefined ? field : field.slice(0, -PROPOSAL_LANE.length);
  const { author, basis, refs = [] } = proposal?.record ?? (value as ProseRecord);
  for (const answered of [proposal?.proposal, author.acceptedFrom]) if (answered !== undefined) followStep(used, answered);
  for (const { commit, bookmark, saved } of refs) {
    if (commit !== undefined) followStep(used, commit);
    const marked = bookmark === undefined ? undefined : bookmarkTargets?.[bookmark];
    if (marked !== undefined) followStep(used, marked);
    else if (bookmark !== undefined) used.open(bookmarkOpen(bookmark), 'silent');
    if (saved !== undefined) used.open(savedSelection(saved), 'silent');
  }
  if (basis !== undefined) readBasis(used, subject, basis);
  if (author.kind === 'humanEdited') readEdit(used, proseKey(subject, slot), basis?.editedFrom);
}

/** A step that something names. */
export function followStep(used: Used, commitId: string): void {
  const keys = used.standing.keysOf(commitId);
  if (keys === undefined) return used.open(notOnPath(commitId), 'silent');
  const key = keys.find((one) => used.standing.wroteLast(commitId, one));
  if (key !== undefined) return used.key(key);
  used.open(keys.length === 0 ? leavesNothing(commitId) : overwritten(commitId), 'silent');
}

/** …and what the words themselves say they were written against. It counts while the same still stands there. */
function readBasis(used: Used, subject: string, { filters = {}, encodings = {}, columns = [], analysisId }: ProseBasis): void {
  for (const [viewId, stated] of Object.entries(filters)) {
    const pick = used.standing.at(selectionKey(viewId));
    if (pick?.kind === 'selection' && sameData(stated, clauseFromWire(pick.clause.kind, pick.clause.field, pick.clause.value, pick.clause.fields))) used.key(selectionKey(viewId));
    else if (!sameData(stated, {})) used.open(otherPick(viewId), 'silent');
  }
  for (const [channel, column] of Object.entries(encodings)) {
    const axis = used.standing.at(encodingKey(subject, channel));
    if (axis?.kind === 'encoding' && axis.field === column) used.key(encodingKey(subject, channel));
    else used.open(otherAxis(channel, column), 'silent');
  }
  for (const name of columns) used.required(used.dashboard.tableAt(subject), name);
  if (analysisId !== undefined) {
    if (used.standing.at(analysisKey(analysisId)) !== undefined) used.key(analysisKey(analysisId));
    else used.open(neverRan(analysisId), 'silent');
  }
}

/** The words that a person edited. An edit keeps the basis of the assistant's words that it began with, and so does an edit of that edit: they count while words of that basis stand there. */
function readEdit(used: Used, key: string, kept: ProseBasis | undefined): void {
  const there = used.standing.at(key);
  const basis = there?.kind === 'prose' ? (there.record as { readonly basis?: ProseBasis }).basis : undefined;
  if (kept !== undefined && sameData(kept, basis?.editedFrom ?? basis)) used.key(key);
  else used.open(otherWords, 'silent');
}
