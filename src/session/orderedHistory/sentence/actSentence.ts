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
 */
import { quoted, unquoted } from '../../../prose/quoted.js';
import { commitWords, analysisLaneWords, type CommitWordsInput, type Text } from './commitWords.js';
import { COMMIT_VERBS } from '../../../branches/features.js';
import type { SIDE_ACT_KINDS } from '../types.js';

/** The record's own word for an act the reader stepped past, and why: `omitted: { value: 'too-large' }`. */
export const OMISSION_REASONS = Object.freeze(['too-large', 'unsupported-value'] as const);
export type OmissionReason = (typeof OMISSION_REASONS)[number];

/**
 * An act as `history.at()` projects it or a history reader delivers it. Every
 * field but `kind` is optional and read as `unknown`, because a delivered act
 * arrives as JSON from another process and a sentence never throws on it.
 */
export interface ActToSay {
  readonly kind: string;
  readonly by?: unknown;
  readonly computedBy?: unknown;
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
  /** The gesture this act is one step of — the same id on every step (`gestureSentences`). */
  readonly gesture?: unknown;
}

const text: Text = unquoted;
const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
/** A step id or other library id as a sentence prints it: escaped and cut, without quotation marks. */
const step = (value: unknown): string => (typeof value === 'string' ? unquoted(value) : quoted(value));

/** Who did it, as recorded: `user`, `agent`, `system`, or `an unknown actor`; and who computed it when that differs. */
export function whoWords(act: Pick<ActToSay, 'by' | 'computedBy'>): string {
  const name = (by: unknown): string => (by === 'user' || by === 'agent' || by === 'system' ? by : 'an unknown actor');
  const by = name(act.by);
  return act.computedBy === undefined || act.computedBy === act.by ? by : `${by} (computed by ${name(act.computedBy)})`;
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
  refused: (act) => `was refused: ${text(String(act.op))} (${text(String(act.code))})${act.target === undefined ? '' : ` on ${step(act.target)}`}`,
};

const COMMIT_KINDS: ReadonlySet<string> = new Set<string>([...COMMIT_VERBS, 'clear', 'commit']);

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

function commitActWords(act: ActToSay, left: ReadonlySet<string>): string {
  const field = str(act.field);
  const viewId = str(act.viewId) ?? '';
  if (field === undefined) return `a ${text(act.kind)} act`;
  if (left.has('value')) return analysisLaneWords(field, viewId, text) ?? text(field);
  if (act.fields === undefined) return commitWords({ viewId, kind: clauseKindOf(act), field, value: act.value }, text);
  // a pair that is not two column names is not a cell to read: said in general words, never as "(cleared)"
  if (!Array.isArray(act.fields) || act.fields.length !== 2 || !act.fields.every((f) => typeof f === 'string')) return `a ${text(act.kind)} act`;
  return commitWords({ viewId, kind: clauseKindOf(act), field, value: act.value, fields: act.fields as [string, string] }, text);
}

/** What the act did, without who: a commit's chip words, or a side act's own phrase. */
export function actWords(act: ActToSay): string {
  const notShown = omissions(act);
  const left = new Set(notShown.map(([key]) => key));
  let words: string;
  if (COMMIT_KINDS.has(act.kind)) words = commitActWords(act, left);
  else if (Object.hasOwn(SIDE_WORDS, act.kind) && left.size === 0) words = SIDE_WORDS[act.kind as SideKind](act);
  else words = `a ${text(act.kind)} act`;
  for (const [key, why] of notShown) words += ` (its ${text(key)} is not shown: ${why})`;
  return words;
}

/** One act in one sentence: `who: what` — "user: price = 100", "agent: moved to step c3". */
export function actSentence(act: ActToSay): string {
  return `${whoWords(act)}: ${actWords(act)}`;
}

/**
 * ONE GESTURE, ONE SENTENCE. Acts in history order, said as a person would:
 * consecutive acts that carry the same `gesture` and the same actor are one
 * act ("user: cleared 3 selections"); every other act is its own sentence
 * (`actSentence`). A gesture of clears says how many selections it cleared;
 * any other gesture says its steps in order, one clause each. Grouping is by
 * position only — steps another act came between are said as two gestures —
 * so a caller handing acts page by page keeps a gesture whole by handing the
 * pages together.
 */
export function gestureSentences(acts: readonly ActToSay[]): string[] {
  const said: string[] = [];
  for (let i = 0; i < acts.length; ) {
    const first = acts[i]!;
    let end = i + 1;
    const gesture = str(first.gesture);
    if (gesture !== undefined) {
      while (end < acts.length && acts[end]!.gesture === gesture && whoWords(acts[end]!) === whoWords(first)) end++;
    }
    const steps = acts.slice(i, end);
    said.push(steps.length === 1 ? actSentence(first) : `${whoWords(first)}: ${gestureWords(steps)}`);
    i = end;
  }
  return said;
}

function gestureWords(steps: readonly ActToSay[]): string {
  if (steps.every((act) => act.kind === 'clear')) return `cleared ${steps.length} selections`;
  return `${steps.length} acts in one gesture: ${steps.map(actWords).join('; ')}`;
}
