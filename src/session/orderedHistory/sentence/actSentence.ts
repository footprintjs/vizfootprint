/**
 * ONE ACT OF THE ORDERED HISTORY, IN ONE PLAIN SENTENCE — `who: what`.
 *
 * The one owner of the words for every act `history.at()` projects and the
 * history reader delivers: a commit (its words are the commit log's chip words,
 * {@link commitWords}), a move, a path act, a bookmark, a recorded refusal, and
 * an act whose value the reader could not carry (a named omission). A person's
 * log, an agent's read and a test all print what this prints.
 *
 * A sentence holds only what the record holds: who, as recorded; what; and
 * counts only when the record holds them. Text that came from outside — a
 * column name, a value, a path or bookmark name, an id a replayed log brought —
 * goes through the one owner of caller text in a sentence (`../../../prose/quoted.ts`):
 * names quoted, everything else escaped and cut.
 *
 * Who approved an act, and who declined one, is said only when the record
 * holds it (`approvedBy` on a commit, `declinedBy` on a refused act): the host
 * stated it, and the sentence says no more than that. An act with neither
 * reads as it always did.
 */
import { chartWords, commitBody, laneWords, clearsOneColumn, type CommitWordsInput, type Text } from './commitWords.js';
import { appWords, sentenceId, sentenceName, SENTENCE_WORDS } from './text.js';
import { readOptions, type ReadOptions, type WordsOptions } from './options.js';
import { declaredAfterWords, keepsPlainly } from './declared.js';
import { COMMIT_VERBS } from '../../../branches/features.js';
import { isClearAll } from '../../../branches/fold.js';
import type { CommitRecord } from '../../../log/index.js';
import { clearedCount } from './clearAllWords.js';
import type { SIDE_ACT_KINDS } from '../types.js';

/** The record's own word for an act the reader stepped past, and why: `omitted: { value: 'too-large' }`. */
export const OMISSION_REASONS = Object.freeze(['too-large', 'unsupported-value'] as const);
export type OmissionReason = (typeof OMISSION_REASONS)[number];

/**
 * An act as `history.at()` projects it or a history reader delivers it. Every
 * field but `kind` is optional and read as `unknown`, because a delivered act
 * arrives as JSON from another process. A sentence never throws on any JSON:
 * `null`, a number, an array or an act whose `kind` is not text is said as an
 * act that cannot be said, with the reason.
 */
export interface ActToSay {
  readonly kind: string;
  readonly by?: unknown;
  readonly computedBy?: unknown;
  /** Who approved the commit, as the host stated it: there only when the record holds an approval. */
  readonly approvedBy?: unknown;
  /** Who declined the act, as the host stated it: there only on an act that was not done because it was declined. */
  readonly declinedBy?: unknown;
  /** Why it was declined, in the decliner's words: outside text, quoted and cut where it is said. */
  readonly reason?: unknown;
  /** What was declined when it was not one act: the tool and its steps, as the gap's sentence says it (`clear_all, 2 steps`). */
  readonly what?: unknown;
  readonly viewId?: unknown;
  readonly field?: unknown;
  readonly value?: unknown;
  readonly fields?: unknown;
  readonly to?: unknown;
  readonly name?: unknown;
  readonly from?: unknown;
  readonly kept?: unknown;
  readonly op?: unknown;
  readonly bookmark?: unknown;
  readonly code?: unknown;
  readonly target?: unknown;
  readonly omitted?: unknown;
  /** The record's label for the larger request this act is one step of — the same on every step (`groupedSentences`). */
  readonly correlationId?: unknown;
  /** What a clear of several selections in one commit cleared (`CommitRecord.clears`): there only on that act. */
  readonly clears?: unknown;
}

/** The sentence's words for outside text: escaped, cut and closed in an isolate when it could turn the words round (`./text.ts`). */
const sentenceText = SENTENCE_WORDS;
const text: Text = sentenceText.say;
const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
/** A step id or other library id as a sentence prints it: escaped and cut, without quotation marks. */
const step = sentenceId;
/** A path's or a bookmark's name: quoted, escaped, cut and closed in an isolate when it could turn the words round. */
const quoted = sentenceName;

/** An actor as recorded: `user`, `agent`, `system`, or `an unknown actor`. */
const actorName = (by: unknown): string => (by === 'user' || by === 'agent' || by === 'system' ? by : 'an unknown actor');

/**
 * Who did it, as recorded: `user`, `agent`, `system`, or `an unknown actor`; who computed it when that differs; and
 * who approved it when the record holds an approval (`agent, approved by user`).
 */
export function whoWords(act: Pick<ActToSay, 'by' | 'computedBy' | 'approvedBy'>): string {
  // a value that is not an object records no actor
  const { by: recorded, computedBy, approvedBy } = act !== null && typeof act === 'object' ? act : {} as Pick<ActToSay, 'by' | 'computedBy' | 'approvedBy'>;
  const by = actorName(recorded);
  const who = computedBy === undefined || computedBy === recorded ? by : `${by} (computed by ${actorName(computedBy)})`;
  return approvedBy === undefined ? who : `${who}, approved by ${actorName(approvedBy)}`;
}

const REASON_WORDS: Readonly<Record<OmissionReason, string>> = {
  'too-large': 'too large to deliver',
  'unsupported-value': 'a kind of value this reader does not carry',
};

/** The fields an act's `omitted` names, each with its reason in words. Anything unreadable is said as such, never dropped. */
function omissions(act: ActToSay): readonly (readonly [string, string])[] {
  const omitted = act.omitted;
  if (omitted === undefined) return [];
  if (omitted === null || typeof omitted !== 'object' || Array.isArray(omitted)) return [['part', 'for a reason this sentence cannot read']];
  return Object.entries(omitted).map(([key, reason]) =>
    [key, typeof reason === 'string' && Object.hasOwn(REASON_WORDS, reason) ? REASON_WORDS[reason as OmissionReason] : 'for a reason this sentence cannot read'] as const);
}

type SideKind = (typeof SIDE_ACT_KINDS)[number];

/** The words of each recordable side act. A kind missing here does not compile; the sentence table test reads the record's own list. */
const SIDE_WORDS: Readonly<Record<SideKind, (act: ActToSay) => string>> = {
  seek: (act) => `moved to step ${step(act.to)}`,
  fork: (act) => `went to step ${step(act.to)} to branch from it`,
  'switch-path': (act) => `switched to path ${quoted(act.name)} at step ${step(act.to)}`,
  'new-path': (act) => `made path ${quoted(act.name)} at step ${step(act.to)}`,
  'rename-path': (act) => `renamed path ${quoted(act.from)} to ${quoted(act.name)}`,
  archive: (act) => `archived path ${quoted(act.name)}`,
  restore: (act) => `restored path ${quoted(act.name)}`,
  discard: (act) => `moved path ${quoted(act.name)} back to step ${step(act.to)} and kept the rest as archived path ${quoted(act.kept)}`,
  bookmark: (act) => {
    switch (act.op) {
      case 'create': return `bookmarked ${quoted(act.name)}`;
      case 'rename': return `renamed bookmark ${step(act.bookmark)} to ${quoted(act.name)}`;
      case 'describe': return `described bookmark ${quoted(act.name)}`;
      case 'forget': return `forgot bookmark ${quoted(act.name)}`;
      default: return `changed bookmark ${quoted(act.name)}`;
    }
  },
  refused: (act) => {
    const what = `${step(act.op)}${act.declinedBy === undefined ? ` (${step(act.code)})` : ''}${act.target === undefined ? '' : ` on ${step(act.target)}`}`;
    if (act.declinedBy === undefined) return `was refused: ${what}`;
    // not done because someone declined it: who asked is the sentence's who, then who declined, what, and why in their
    // words. A call that was not one act is said as the gap row says it, by the tool and its steps: its `op` is only
    // the verb of its first step
    const declined = act.what === undefined ? what : step(act.what);
    return `was declined by ${actorName(act.declinedBy)}: ${declined}${typeof act.reason === 'string' ? `, because ${appWords(act.reason)}` : ''}`;
  },
};

const COMMIT_KINDS: ReadonlySet<string> = new Set<string>([...COMMIT_VERBS, 'clear', 'commit']);
/** The act kinds a `null` value can clear: the two selection verbs, and `clear`, which the ordered history projects them as. */
const SELECTION_ACTS: ReadonlySet<string> = new Set<string>(['select', 'filter', 'clear']);

/** A plain object that may hold a match body (`{ values: [...] }`). */
const isMatchBody = (value: unknown): boolean =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && Array.isArray((value as { values?: unknown }).values);

/**
 * The clause kind a commit act was recorded with, read off what the act holds:
 * a pair of `fields` is a two-column kind (an array value or a cleared one is a
 * cell, a walk body a neighbourhood), a filter is an interval, a select of a
 * match body a match, and everything else a point.
 */
function clauseKindOf(act: ActToSay): CommitWordsInput['kind'] {
  if (act.fields !== undefined) return act.value === null || Array.isArray(act.value) ? 'cell' : 'neighbourhood';
  if (act.kind === 'filter') return 'interval';
  if (act.kind === 'select' && isMatchBody(act.value)) return 'match';
  return 'point';
}

/** A commit act's words: the commit's own (`commitBody`, the chip's words), then the chart it was made on when the host labelled it. */
function commitActWords(act: ActToSay, left: ReadonlySet<string>, options: ReadOptions): string {
  const field = str(act.field);
  const viewId = str(act.viewId) ?? '';
  if (field === undefined) return `a ${text(act.kind)} act`;
  if (left.has('value')) return `${laneWords(field, viewId, text) ?? text(field)}${chartWords(viewId, sentenceText, options)}`;
  if (act.fields === undefined) {
    // a clear of several selections carries what it cleared: its words are the commit's (`commitBody`), one owner
    const commit: CommitWordsInput = { viewId, kind: clauseKindOf(act), field, value: act.value, ...(act.clears !== undefined ? { clears: act.clears as CommitWordsInput['clears'] } : {}) };
    // only a selection act clears: a null value on any other act (its view id gone) is the blank value, as the record says it
    const said = !SELECTION_ACTS.has(act.kind) && clearsOneColumn(commit) ? `${text(field)} = ∅` : commitBody(commit, viewId, sentenceText, options);
    return `${said}${chartWords(viewId, sentenceText, options)}`;
  }
  // a pair that is not two column names is not a cell to read: said in general words, never as "(cleared)"
  if (!Array.isArray(act.fields) || act.fields.length !== 2 || !act.fields.every((f) => typeof f === 'string')) return `a ${text(act.kind)} act`;
  return `${commitBody({ viewId, kind: clauseKindOf(act), field, value: act.value, fields: act.fields }, viewId, sentenceText, options)}${chartWords(viewId, sentenceText, options)}`;
}

/** Why an act that arrived as JSON cannot be said, or `undefined` when it can. */
function unsayable(act: unknown): string | undefined {
  if (act === null || typeof act !== 'object' || Array.isArray(act)) return 'it is not an object';
  if (typeof (act as { kind?: unknown }).kind !== 'string') return 'its kind is not text';
  return undefined;
}

/**
 * What the act did, without who: a commit's chip words, or a side act's own
 * phrase. `options` (`./options.ts`) name the chart a commit was made on by the
 * host's label and set how many values a list names; without them every act
 * reads as it always did.
 */
export function actWords(act: ActToSay, options?: WordsOptions): string {
  return wordsOf(act, readOptions(options));
}

function wordsOf(act: ActToSay, options: ReadOptions): string {
  const cannot = unsayable(act);
  if (cannot !== undefined) return `an act that cannot be said: ${cannot}`;
  const notShown = omissions(act);
  const left = new Set(notShown.map(([key]) => key));
  let words: string;
  if (COMMIT_KINDS.has(act.kind)) words = commitActWords(act, left, options);
  else if (Object.hasOwn(SIDE_WORDS, act.kind) && left.size === 0) words = SIDE_WORDS[act.kind as SideKind](act);
  else words = `a ${text(act.kind)} act`;
  for (const [key, why] of notShown) words += ` (its ${text(key)} is not shown: ${why})`;
  return words;
}

/** One act in one sentence: `who: what` — "user: price = 100", "agent: moved to step c3". An act that is not an
 * object has no who to read: its sentence is only why it cannot be said. */
export function actSentence(act: ActToSay, options?: WordsOptions): string {
  return sentenceOf(act, readOptions(options));
}

function sentenceOf(act: ActToSay, options: ReadOptions): string {
  if (unsayable(act) === 'it is not an object') return wordsOf(act, options);
  return `${whoWords(act)}: ${saidWithMeaning(act, options)}`;
}

/**
 * An act's words, followed right after by the app's meaning of it when the
 * record holds a selection whole (a `select` or `filter` with a value, a
 * column and a view, nothing left out) in its plain keeping form
 * (`keepsPlainly`). The meaning is looked up at the exact address the act
 * landed on, under the kind this folder reads off the act ({@link clauseKindOf}).
 */
function saidWithMeaning(act: ActToSay, options: ReadOptions): string {
  const words = wordsOf(act, options);
  if (unsayable(act) !== undefined || (act.kind !== 'select' && act.kind !== 'filter') || act.value === null || act.value === undefined ||
    act.omitted !== undefined || typeof act.field !== 'string' || typeof act.viewId !== 'string') return words;
  const kind = clauseKindOf(act);
  if (!keepsPlainly(kind, act.value)) return words;
  return `${words}${declaredAfterWords(words, options.meaningOf(act.viewId, kind))}`;
}

/** The record's label on an act that can be said, when it is text. */
const labelOf = (act: ActToSay): string | undefined => (unsayable(act) === undefined ? str(act.correlationId) : undefined);

/**
 * STEPS OF ONE REQUEST, ONE SENTENCE. Acts in history order, said as a person
 * would: consecutive acts that carry the same `correlationId` and the same
 * actor are one sentence ("user: cleared 3 selections"); every other act is its
 * own sentence (`actSentence`). Steps that are all clears say how many
 * selections they cleared; any others say their steps in order, one clause
 * each ("agent: 2 acts together: …"). The label is the record's: a screen's
 * "clear all", a host's batch, or every call of one agent turn. Grouping is by
 * position only — steps another act came between are said apart — so a caller
 * handing acts page by page keeps them together by handing the pages together.
 * A value that is not a list is said as acts that cannot be said.
 */
export function groupedSentences(acts: readonly ActToSay[], options?: WordsOptions): string[] {
  if (!Array.isArray(acts)) return ['acts that cannot be said: they are not a list'];
  const read = readOptions(options);
  const said: string[] = [];
  for (let i = 0; i < acts.length; ) {
    const first = acts[i]!;
    let end = i + 1;
    const label = labelOf(first);
    if (label !== undefined) {
      while (end < acts.length && labelOf(acts[end]!) === label && whoWords(acts[end]!) === whoWords(first)) end++;
    }
    const steps = acts.slice(i, end);
    said.push(steps.length === 1 ? sentenceOf(first, read) : `${whoWords(first)}: ${togetherWords(steps, read)}`);
    i = end;
  }
  return said;
}

/** The record's clear, as the ordered history projects it: an act of kind `clear` whose value is `null`, nothing left out. */
const isClear = (act: ActToSay): boolean => act.kind === 'clear' && act.value === null && act.omitted === undefined;

/** How many selections one clear act cleared: one, or what a clear of several names; `undefined` when it names nothing these words can count. */
const selectionsCleared = (act: ActToSay): number | undefined => (isClearAll({ viewId: act.viewId as string, clears: act.clears as CommitRecord['clears'] }) ? clearedCount(act.clears) : 1);

function togetherWords(steps: readonly ActToSay[], options: ReadOptions): string {
  const counts = steps.every(isClear) ? steps.map(selectionsCleared) : [undefined];
  if (counts.every((n): n is number => n !== undefined)) return `cleared ${counts.reduce((a, b) => a + b, 0)} selections`;
  return `${steps.length} acts together: ${steps.map((step) => saidWithMeaning(step, options)).join('; ')}`;
}
