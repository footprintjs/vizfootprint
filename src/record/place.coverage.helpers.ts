/**
 * WHERE EVERY STEP OF A RANDOM SESSION WAS MADE, for the checks that ask the session itself what a step names, or whether a sentence
 * about it is so. A step is seen from outside here: what the session shows before it, and what it shows after it.
 */
import { encodingKey, linkKey, proseKey } from '../branches/keys.js';
import type { CommitRecord } from '../log/index.js';
import { sameData } from '../prose/status.js';
import type { ProseBasis, ProseProposal, ProseRecord, ProseSlot } from '../prose/types.js';
import { columnsGoneAt, derivedAt, tablesGoneAt } from '../session/runtime/read/derived.js';
import type { LiveSession } from '../session/runtime/state.js';
import { isOlderCode } from './checks.coverage.helpers.js';
import { columnKey, sessionRecord, tableKey } from './index.js';
import type { RandomSession, Session } from './sessions.coverage.helpers.js';
import { TABLES, shownBy, stepsOf, type StepOfSession } from './shown.coverage.helpers.js';

export interface Place {
  readonly one: RandomSession;
  readonly step: StepOfSession;
  /** The steps of its path before it. */
  readonly before: readonly CommitRecord[];
  /** An open session that stands where the step was made. */
  readonly at: LiveSession;
  /** What every step of the log touched, by its commit. */
  readonly touched: ReadonlyMap<string, ReadonlySet<string>>;
}

const live = (session: Session): LiveSession => session as unknown as LiveSession;

/** Every step of a session at its place. The session goes on to the next one, so a place is good until the next is asked for. */
export function* placesOf(one: RandomSession, recordOf = sessionRecord): Generator<Place> {
  const commits = new Map(one.session.log.records.map((commit) => [commit.id, commit]));
  const touched = touchedIn(one);
  for (const step of stepsOf(one, recordOf)) {
    const { commit: { parent }, made, at } = step;
    if (parent !== null) one.session.seek(parent, 'user');
    const before = made.record.commitLog.slice(0, at).map(({ runtimeStageId }) => commits.get(made.commitOf.get(runtimeStageId)!)!);
    yield { one, step, before, touched, at: live(parent === null ? one.again() : one.session) };
  }
}

export const hasStep = ({ before }: Place, id: string): boolean => before.some((commit) => commit.id === id);

/** What a step before this place touched, and no step between the two has touched again. */
export function stillStandingOf({ before, touched }: Place, id: string): readonly string[] {
  const later = before.slice(before.findIndex((commit) => commit.id === id) + 1);
  return [...touched.get(id)!].filter((key) => !later.some((commit) => touched.get(commit.id)!.has(key)));
}

/** The columns that steps before this place made on a table, those among them that the session lost when it was opened. */
export const madeBySteps = ({ at }: Place, table: string): readonly string[] => [...derivedAt(at, table).keys(), ...columnsGoneAt(at, table).keys()];

/** The words of a commit, also where they are a draft, and what they say they were written against. */
export const wordsOf = ({ field, value }: CommitRecord): ProseRecord => (field.endsWith(':proposal') ? (value as ProseProposal).record : (value as ProseRecord));
export const basisOf = (commit: CommitRecord): ProseBasis => wordsOf(commit).basis ?? {};

/** These words are a person's edit of others… */
export const isEdit = (commit: CommitRecord): boolean => wordsOf(commit).author.kind === 'humanEdited';
/** …and those that the session shows there have the basis that it keeps: an assistant's, or an edit that keeps the same one. */
export function editsWordsThere({ at, step: { commit } }: Place): boolean {
  const there = at.activeProse.get(commit.viewId.slice('prose:'.length))?.get(commit.field.replace(':proposal', '') as ProseSlot)?.basis;
  const { editedFrom } = basisOf(commit);
  return editedFrom !== undefined && [there, there?.editedFrom].some((basis) => sameData(basis, editedFrom));
}

/** The steps that words name: the draft that they answer or were accepted from, and those that they cite. */
export const citedBy = (commit: CommitRecord): readonly string[] =>
  [(commit.value as { readonly proposal?: string }).proposal, wordsOf(commit).author.acceptedFrom, ...(wordsOf(commit).refs ?? []).map((ref) => ref.commit)].filter((id) => id !== undefined);

/** What a session shows, and who set it: two steps that write the same words, or put the same column on an axis, are two steps. What it lost was made all the same. */
function marksOf(session: Session): ReadonlyMap<string, string> {
  const at = live(session);
  const marks = new Map(shownBy(session));
  // the session keeps the words as the very value of their commit, and those that the definition declares have none
  for (const [viewId, slots] of at.activeProse) for (const [slot, record] of slots) marks.set(proseKey(viewId, slot), session.log.records.find(({ value }) => value === record)?.id ?? 'declared');
  for (const [viewId, slots] of at.activeProposals) for (const [slot, { proposal, status }] of slots) marks.set(proseKey(viewId, `${slot}:proposal`), `${proposal} ${status}`);
  for (const [viewId, axes] of at.activeEncodingCommits) for (const [channel, commitId] of Object.entries(axes)) marks.set(encodingKey(viewId, channel), commitId);
  for (const [edgeId, commitId] of at.activeLinkCommits) marks.set(linkKey(edgeId), commitId);
  for (const { name, commitId } of tablesGoneAt(at).values()) marks.set(tableKey(name), commitId);
  for (const table of TABLES) for (const { name, commitId } of columnsGoneAt(at, table).values()) marks.set(columnKey(table, name), commitId);
  return marks;
}

/**
 * What each step of the log touched, seen in an open session before it and after it. The last run of a calculation is in no one place
 * there, so that key is added. And which columns older code made is in no commit, so those are left out.
 */
function touchedIn({ session, again }: RandomSession): ReadonlyMap<string, ReadonlySet<string>> {
  const marks = new Map<string | null, ReadonlyMap<string, string>>([[null, marksOf(again())]]);
  const touched = new Map<string, ReadonlySet<string>>();
  for (const commit of session.log.records) {
    const { id, parent, viewId } = commit;
    session.seek(id, 'user');
    const [before, after] = [marks.get(parent)!, marksOf(session)];
    marks.set(id, after);
    touched.set(id, new Set([...(viewId.startsWith('analysis:') ? [viewId] : []), ...[...before.keys(), ...after.keys()].filter((key) => before.get(key) !== after.get(key) && !(isOlderCode(commit) && key.startsWith('column:')))]));
  }
  return touched;
}
